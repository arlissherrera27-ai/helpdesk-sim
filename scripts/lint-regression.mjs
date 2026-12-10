
import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import { spawnSync } from "node:child_process";
import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";

const hash = (data) =>
  createHash("sha256").update(data).digest("hex");

function requireCondition(condition, message) {
  if (!condition) throw new Error(message);
}

function repositoryRoot() {
  const result = spawnSync(
    "git",
    ["--no-optional-locks", "rev-parse", "--show-toplevel"],
    { encoding: "utf8" }
  );

  requireCondition(
    !result.error && result.status === 0,
    "Unable to identify Git repository."
  );

  return fs.realpathSync(result.stdout.trim());
}

function outsideRepository(root, filename, creating = false) {
  const absolute = path.resolve(filename);

  const resolved = creating
    ? path.join(
        fs.realpathSync(path.dirname(absolute)),
        path.basename(absolute)
      )
    : fs.realpathSync(absolute);

  const relative = path.relative(root, resolved);

  requireCondition(
    relative === ".." ||
      relative.startsWith(`..${path.sep}`) ||
      path.isAbsolute(relative),
    "Protection records must remain outside the repository."
  );

  return resolved;
}

function readRecord(root, filename, expectedHash) {
  requireCondition(
    /^[a-f0-9]{64}$/i.test(expectedHash ?? ""),
    "A valid expected SHA-256 fingerprint is required."
  );

  const location = outsideRepository(root, filename);

  requireCondition(
    fs.statSync(location).isFile(),
    "Protection record must be a regular file."
  );

  const data = fs.readFileSync(location);
  const digest = hash(data);

  requireCondition(
    digest === expectedHash.toLowerCase(),
    `Protection record fingerprint mismatch: ${filename}`
  );

  return {
    digest,
    content: JSON.parse(
      data.toString("utf8").replace(/^\uFEFF/, "")
    ),
  };
}

function validPath(filename) {
  return (
    typeof filename === "string" &&
    filename.startsWith("ui/") &&
    filename.split("/").every(
      (part) =>
        part.length > 0 &&
        part !== "." &&
        part !== ".." &&
        part.toLowerCase() !== ".git" &&
        !/[<>:"\\|?*\x00-\x1f]/.test(part)
    )
  );
}

function validateAuthorization(auth) {
  requireCondition(
    auth &&
      typeof auth.patch === "string" &&
      auth.patch.trim().length > 0 &&
      Array.isArray(auth.operations),
    "Invalid authorization record."
  );

  const coverage = auth.lintCoverage ?? {
    added: [],
    removed: [],
  };

  for (const type of ["added", "removed"]) {
    const entries = coverage[type];

    requireCondition(
      Array.isArray(entries) &&
        entries.every(validPath) &&
        new Set(entries).size === entries.length,
      "Invalid approved lint coverage."
    );

    for (const filename of entries) {
      const allowed = auth.operations.some((operation) =>
        type === "added"
          ? (operation.operation === "create" &&
              operation.path === filename) ||
            (operation.operation === "rename" &&
              operation.to === filename)
          : (operation.operation === "delete" &&
              operation.path === filename) ||
            (operation.operation === "rename" &&
              operation.from === filename)
      );

      requireCondition(
        allowed,
        `Unauthorized lint coverage change: ${filename}`
      );
    }
  }

  requireCondition(
    !coverage.added.some(
      (filename) => coverage.removed.includes(filename)
    ),
    "Conflicting lint coverage authorization."
  );

  return coverage;
}

function sourceLines(source) {
  return source.split(/\r\n|\n|\r/);
}

function diagnosticIdentity(message) {
  return JSON.stringify([
    message.ruleId,
    message.messageId ?? null,
    message.message,
    message.nodeType ?? null,
  ]);
}

function validateRecords(records) {
  requireCondition(
    Array.isArray(records) && records.length > 0,
    "Missing or empty lint results."
  );

  const paths = new Set();

  for (const record of records) {
    requireCondition(
      record &&
        validPath(record.path) &&
        !paths.has(record.path) &&
        Array.isArray(record.messages),
      "Invalid lint file record."
    );

    paths.add(record.path);

    if (record.messages.length === 0) continue;

    requireCondition(
      typeof record.source === "string",
      `Missing source context: ${record.path}`
    );

    const lines = sourceLines(record.source);

    for (const message of record.messages) {
      const endLine = message.endLine ?? message.line;
      const endColumn = message.endColumn ?? message.column;

      requireCondition(
        !message.fatal &&
          typeof message.ruleId === "string" &&
          message.ruleId.length > 0 &&
          typeof message.message === "string" &&
          [1, 2].includes(message.severity) &&
          Number.isInteger(message.line) &&
          message.line >= 1 &&
          message.line <= lines.length &&
          Number.isInteger(message.column) &&
          message.column >= 1 &&
          message.column <= lines[message.line - 1].length + 1 &&
          Number.isInteger(endLine) &&
          endLine >= message.line &&
          endLine <= lines.length &&
          Number.isInteger(endColumn) &&
          endColumn >= 1 &&
          endColumn <= lines[endLine - 1].length + 1 &&
          (endLine !== message.line ||
            endColumn >= message.column),
        `Invalid or unsupported diagnostic: ${record.path}`
      );
    }
  }
}

async function collectLint(root) {
  const ui = path.join(root, "ui");

  const require = createRequire(
    path.join(ui, "package.json")
  );

  const { ESLint } = require("eslint");

  const eslint = new ESLint({
    cwd: ui,
    fix: false,
  });

  const results = await eslint.lintFiles(["."]);

  const records = results.map((result) => {
    const filename = path
      .relative(root, result.filePath)
      .split(path.sep)
      .join("/");

    requireCondition(
      result.fatalErrorCount === 0,
      `Fatal lint error: ${filename}`
    );

    const errors = result.messages.filter(
      (message) => message.severity === 2
    ).length;

    const warnings = result.messages.filter(
      (message) => message.severity === 1
    ).length;

    requireCondition(
      errors === result.errorCount &&
        warnings === result.warningCount,
      `Inconsistent lint results: ${filename}`
    );

    return {
      path: filename,
      source: result.messages.length
        ? result.source ??
          fs.readFileSync(result.filePath, "utf8")
            .replace(/^\uFEFF/, "")
        : null,
      messages: result.messages,
    };
  });

  validateRecords(records);

  return {
    eslintVersion: ESLint.version,
    files: records.sort(
      (a, b) => a.path.localeCompare(b.path)
    ),
  };
}

// Efficiently match pure line insertions or deletions.
// Accept only matches shared by every valid alignment.
function createSubsequenceMatcher(before, after) {
  const insertion = before.length <= after.length;
  const shorter = insertion ? before : after;
  const longer = insertion ? after : before;

  const earliest = new Int32Array(shorter.length);
  const latest = new Int32Array(shorter.length);

  let cursor = 0;

  for (let i = 0; i < shorter.length; i++) {
    while (
      cursor < longer.length &&
      longer[cursor] !== shorter[i]
    ) {
      cursor++;
    }

    if (cursor === longer.length) {
      return null;
    }

    earliest[i] = cursor;
    cursor++;
  }

  cursor = longer.length - 1;

  for (let i = shorter.length - 1; i >= 0; i--) {
    while (longer[cursor] !== shorter[i]) {
      cursor--;
    }

    latest[i] = cursor;
    cursor--;
  }

  const mapping = new Map();

  for (let i = 0; i < shorter.length; i++) {
    if (earliest[i] !== latest[i]) {
      continue;
    }

    if (insertion) {
      mapping.set(earliest[i] + 1, i + 1);
    } else {
      mapping.set(i + 1, earliest[i] + 1);
    }
  }

  return (line) => mapping.get(line) ?? null;
}

// Match unchanged source lines between two versions.
// Ambiguous matches are deliberately not accepted.
function createLineMatcher(beforeSource, afterSource) {
  const before = sourceLines(beforeSource);
  const after = sourceLines(afterSource);

  if (beforeSource === afterSource) {
    return (line) => line;
  }

  const efficientMatcher = createSubsequenceMatcher(
    before,
    after
  );

  if (efficientMatcher) {
    return efficientMatcher;
  }

  const n = before.length;
  const m = after.length;
  const width = m + 1;
  const cells = (n + 1) * width;

  // Preserve the existing memory budget while supporting
  // larger source comparisons. Under this cell limit,
  // alignment lengths safely fit within 16-bit integers.
  requireCondition(
    cells <= 8_000_000,
    "Source comparison exceeds safe comparison limits."
  );

  const prefix = new Uint16Array(cells);
  const suffix = new Uint16Array(cells);

  const index = (i, j) => i * width + j;

  for (let i = 1; i <= n; i++) {
    for (let j = 1; j <= m; j++) {
      prefix[index(i, j)] =
        before[i - 1] === after[j - 1]
          ? prefix[index(i - 1, j - 1)] + 1
          : Math.max(
              prefix[index(i - 1, j)],
              prefix[index(i, j - 1)]
            );
    }
  }

  for (let i = n - 1; i >= 0; i--) {
    for (let j = m - 1; j >= 0; j--) {
      suffix[index(i, j)] =
        before[i] === after[j]
          ? suffix[index(i + 1, j + 1)] + 1
          : Math.max(
              suffix[index(i + 1, j)],
              suffix[index(i, j + 1)]
            );
    }
  }

  const best = prefix[index(n, m)];
  const cache = new Map();

  return (line) => {
    if (cache.has(line)) return cache.get(line);

    const j = line - 1;
    let match = null;

    // Could this line be omitted from an equally
    // valid source alignment?
    for (let i = 0; i <= n; i++) {
      if (
        prefix[index(i, j)] +
          suffix[index(i, j + 1)] === best
      ) {
        cache.set(line, null);
        return null;
      }
    }

    // Accept only one possible matching source line.
    for (let i = 0; i < n; i++) {
      if (
        before[i] === after[j] &&
        prefix[index(i, j)] +
          1 +
          suffix[index(i + 1, j + 1)] === best
      ) {
        if (match !== null) {
          cache.set(line, null);
          return null;
        }

        match = i + 1;
      }
    }

    cache.set(line, match);
    return match;
  };
}

function sameList(a, b) {
  return JSON.stringify([...a].sort()) ===
    JSON.stringify([...b].sort());
}

function diagnosticCount(files) {
  return files.reduce(
    (count, file) => count + file.messages.length,
    0
  );
}

export function compareDiagnostics(
  before,
  after,
  authorization = {
    patch: "COMPARISON",
    operations: [],
  }
) {
  validateRecords(before);
  validateRecords(after);

  const coverage = validateAuthorization(authorization);

  const oldFiles = new Map(
    before.map((file) => [file.path, file])
  );

  const newFiles = new Map(
    after.map((file) => [file.path, file])
  );

  const added = [...newFiles.keys()].filter(
    (filename) => !oldFiles.has(filename)
  );

  const removed = [...oldFiles.keys()].filter(
    (filename) => !newFiles.has(filename)
  );

  requireCondition(
    sameList(added, coverage.added) &&
      sameList(removed, coverage.removed),
    `Unexpected lint coverage change. Added: ${
      added.join(", ") || "none"
    }. Removed: ${removed.join(", ") || "none"}.`
  );

  const regressions = [];
  const uncertain = [];
  let matched = 0;

  for (const current of after) {
    const rename = authorization.operations.find(
      (operation) =>
        operation.operation === "rename" &&
        operation.to === current.path &&
        added.includes(current.path) &&
        removed.includes(operation.from)
    );

    const previous = oldFiles.get(
      rename?.from ?? current.path
    );

    const oldMessages = previous?.messages ?? [];
    const used = new Set();

    let matchLine;

    const messages = [...current.messages].sort(
      (a, b) => b.severity - a.severity
    );

    for (const message of messages) {
      const identity = diagnosticIdentity(message);

      const candidates = oldMessages
        .map((old, index) => ({ old, index }))
        .filter(
          ({ old, index }) =>
            !used.has(index) &&
            diagnosticIdentity(old) === identity
        );

      const finding = {
        file: current.path,
        rule: message.ruleId,
        line: message.line,
        column: message.column,
        severity: message.severity,
        message: message.message,
      };

      if (candidates.length === 0) {
        regressions.push({
          ...finding,
          reason: "NEW",
        });

        continue;
      }

      matchLine ??= createLineMatcher(
        previous.source,
        current.source
      );

      const oldLine = matchLine(message.line);
      const endLine = message.endLine ?? message.line;

      let proven = oldLine !== null;

      if (proven) {
        for (
          let line = message.line;
          line <= endLine;
          line++
        ) {
          if (
            matchLine(line) !==
            oldLine + line - message.line
          ) {
            proven = false;
            break;
          }
        }
      }

      if (!proven) {
        uncertain.push({
          ...finding,
          reason: "Unable to prove diagnostic existed before",
        });

        continue;
      }

      const sameLocation = candidates.filter(
        ({ old }) =>
          old.line === oldLine &&
          old.column === message.column &&
          (old.endLine ?? old.line) ===
            oldLine + endLine - message.line &&
          (old.endColumn ?? old.column) ===
            (message.endColumn ?? message.column)
      );

      const existing = sameLocation
        .filter(
          ({ old }) =>
            old.severity >= message.severity
        )
        .sort(
          (a, b) =>
            a.old.severity - b.old.severity
        )[0];

      if (existing) {
        used.add(existing.index);
        matched++;
        continue;
      }

      if (sameLocation.length > 0) {
        used.add(sameLocation[0].index);

        regressions.push({
          ...finding,
          reason: "WORSENED",
        });
      } else {
        regressions.push({
          ...finding,
          reason: "NEW",
        });
      }
    }
  }

  return {
    status: uncertain.length
      ? 2
      : regressions.length
        ? 1
        : 0,
    beforeCount: diagnosticCount(before),
    afterCount: diagnosticCount(after),
    matched,
    regressions,
    uncertain,
  };
}

async function main() {
  const [
    command,
    authFile,
    authHash,
    baselineFile,
    baselineHash,
  ] = process.argv.slice(2);

  requireCondition(
    ["capture", "verify"].includes(command) &&
      authFile &&
      authHash &&
      baselineFile &&
      process.argv.length ===
        (command === "capture" ? 6 : 7),
    "Usage: capture <authorization> <authorizationHash> <baseline> | verify <authorization> <authorizationHash> <baseline> <baselineHash>"
  );

  const root = repositoryRoot();

  const auth = readRecord(root, authFile, authHash);

  validateAuthorization(auth.content);

  if (command === "capture") {
    const destination = outsideRepository(
      root,
      baselineFile,
      true
    );

    const baseline = {
      version: 1,
      root,
      patch: auth.content.patch,
      authorizationHash: auth.digest,
      ...await collectLint(root),
    };

    const data = JSON.stringify(baseline, null, 2);

    fs.writeFileSync(destination, data, {
      flag: "wx",
    });

    console.log("LINT BASELINE CAPTURED");
    console.log(`Patch: ${baseline.patch}`);
    console.log(`Files inspected: ${baseline.files.length}`);
    console.log(
      `Existing diagnostics: ${diagnosticCount(baseline.files)}`
    );
    console.log(`Baseline SHA-256: ${hash(data)}`);

    return;
  }

  const baseline = readRecord(
    root,
    baselineFile,
    baselineHash
  ).content;

  requireCondition(
    baseline &&
      baseline.version === 1 &&
      baseline.root === root &&
      baseline.patch === auth.content.patch &&
      baseline.authorizationHash === auth.digest &&
      typeof baseline.eslintVersion === "string",
    "Lint baseline does not match the approved patch."
  );

  validateRecords(baseline.files);

  const current = await collectLint(root);

  requireCondition(
    current.eslintVersion === baseline.eslintVersion,
    "ESLint version changed during implementation."
  );

  const report = compareDiagnostics(
    baseline.files,
    current.files,
    auth.content
  );

  console.log(`Original diagnostics: ${report.beforeCount}`);
  console.log(`Current diagnostics: ${report.afterCount}`);
  console.log(`Matched existing diagnostics: ${report.matched}`);
  console.log(`New or worsened diagnostics: ${report.regressions.length}`);
  console.log(`Uncertain diagnostics: ${report.uncertain.length}`);

  for (const finding of [
    ...report.regressions,
    ...report.uncertain,
  ]) {
    console.error(
      `${finding.reason}: ${finding.file}:${finding.line}:${finding.column} | ${finding.rule} | ${finding.message}`
    );
  }

  if (report.status === 0) {
    console.log("PASS — No lint regressions.");
  } else if (report.status === 1) {
    console.error("FAIL — Lint regression detected.");
  } else {
    console.error("BLOCKED — Diagnostic review required.");
  }

  process.exitCode = report.status;
}

if (
  process.argv[1] &&
  pathToFileURL(
    fs.realpathSync(process.argv[1])
  ).href === import.meta.url
) {
  main().catch((error) => {
    console.error(`BLOCKED — ${error.message}`);
    process.exitCode = 2;
  });
}
