
import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import { spawnSync } from "node:child_process";

const hash = (data) =>
  createHash("sha256").update(data).digest("hex");

function requireCondition(condition, message) {
  if (!condition) throw new Error(message);
}

function git(args, cwd = process.cwd()) {
  const result = spawnSync(
    "git",
    ["--no-optional-locks", ...args],
    { cwd, maxBuffer: 32 * 1024 * 1024 }
  );

  requireCondition(
    !result.error && result.status === 0,
    `Git command failed: ${args.join(" ")}`
  );

  return new TextDecoder("utf-8", {
    fatal: true,
    ignoreBOM: true,
  }).decode(result.stdout);
}

function validPath(value) {
  requireCondition(
    typeof value === "string" &&
      value.length > 0 &&
      value.split("/").every(
        (part) =>
          part.length > 0 &&
          part !== "." &&
          part !== ".." &&
          part.toLowerCase() !== ".git" &&
          !/[<>:"\\|?*\x00-\x1f]/.test(part) &&
          !/[. ]$/.test(part)
      ),
    `Invalid repository path: ${value}`
  );

  return value;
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

function validateAuthorization(authorization) {
  requireCondition(
    authorization &&
      typeof authorization.patch === "string" &&
      authorization.patch.trim().length > 0 &&
      Array.isArray(authorization.operations),
    "Invalid authorization record."
  );

  const usedPaths = new Set();

  for (const entry of authorization.operations) {
    requireCondition(
      entry &&
        ["modify", "create", "delete", "rename"].includes(
          entry.operation
        ),
      "Invalid authorized operation."
    );

    const paths = entry.operation === "rename"
      ? [validPath(entry.from), validPath(entry.to)]
      : [validPath(entry.path)];

    for (const file of paths) {
      requireCondition(
        !usedPaths.has(file),
        `Duplicate or conflicting authorization: ${file}`
      );

      usedPaths.add(file);
    }
  }
}

function inspectFile(root, filename) {
  let location = root;
  const actualParts = [];
  const parts = validPath(filename).split("/");

  for (let i = 0; i < parts.length; i++) {
    const entries = fs.readdirSync(location);
    let actual = entries.find((name) => name === parts[i]);

    if (!actual && process.platform === "win32") {
      const matches = entries.filter(
        (name) => name.toLowerCase() === parts[i].toLowerCase()
      );

      requireCondition(
        matches.length <= 1,
        `Ambiguous filename: ${filename}`
      );

      actual = matches[0];
    }

    if (!actual) return null;

    actualParts.push(actual);
    location = path.join(location, actual);

    const stat = fs.lstatSync(location);

    requireCondition(
      !stat.isSymbolicLink(),
      `Unsupported symbolic link: ${filename}`
    );

    if (i < parts.length - 1) {
      if (!stat.isDirectory()) return null;
    } else {
      if (stat.isDirectory()) return null;

      requireCondition(
        stat.isFile(),
        `Unsupported file type: ${filename}`
      );

      return {
        path: validPath(actualParts.join("/")),
        sha256: hash(fs.readFileSync(location)),
        executable:
          process.platform !== "win32" &&
          Boolean(stat.mode & 0o111),
      };
    }
  }

  return null;
}

function captureRepository(root, additionalPaths = []) {
  const branch = git(["branch", "--show-current"], root).trim();

  requireCondition(branch, "No active Git branch.");

  const commit = git(["rev-parse", "HEAD"], root).trim();

  const listed = git(
    ["ls-files", "--cached", "--others", "--exclude-standard", "-z"],
    root
  ).split("\0").filter(Boolean);

  const files = new Map();

  for (const filename of new Set([...listed, ...additionalPaths])) {
    const record = inspectFile(root, filename);

    if (record) {
      files.set(record.path, record);
    }
  }

  return {
    root,
    branch,
    commit,
    index: git(["ls-files", "--stage", "-z"], root),
    indexFlags: git(["ls-files", "-v", "-z"], root),
    files: [...files.values()].sort(
      (a, b) => a.path.localeCompare(b.path)
    ),
  };
}

function validateBaseline(baseline) {
  requireCondition(
    baseline &&
      baseline.version === 1 &&
      typeof baseline.root === "string" &&
      typeof baseline.branch === "string" &&
      typeof baseline.commit === "string" &&
      typeof baseline.index === "string" &&
      typeof baseline.indexFlags === "string" &&
      Array.isArray(baseline.files),
    "Invalid repository baseline."
  );

  const paths = new Set();

  for (const file of baseline.files) {
    validPath(file.path);

    requireCondition(
      !paths.has(file.path) &&
        /^[a-f0-9]{64}$/.test(file.sha256) &&
        typeof file.executable === "boolean",
      "Invalid baseline file fingerprint."
    );

    paths.add(file.path);
  }
}

function sameFile(a, b) {
  return (
    a.sha256 === b.sha256 &&
    a.executable === b.executable
  );
}

function detectOperations(before, after) {
  const oldFiles = new Map(
    before.files.map((file) => [file.path, file])
  );

  const newFiles = new Map(
    after.files.map((file) => [file.path, file])
  );

  const operations = [];
  const deleted = [];
  const created = [];

  for (const [filename, file] of oldFiles) {
    if (!newFiles.has(filename)) {
      deleted.push(file);
    } else if (!sameFile(file, newFiles.get(filename))) {
      operations.push({ operation: "modify", path: filename });
    }
  }

  for (const [filename, file] of newFiles) {
    if (!oldFiles.has(filename)) {
      created.push(file);
    }
  }

  const renamedFrom = new Set();
  const renamedTo = new Set();

  for (const oldFile of deleted) {
    const matches = created.filter(
      (newFile) => sameFile(oldFile, newFile)
    );

    if (
      matches.length === 1 &&
      deleted.filter(
        (file) => sameFile(file, matches[0])
      ).length === 1
    ) {
      const newFile = matches[0];

      operations.push({
        operation: "rename",
        from: oldFile.path,
        to: newFile.path,
      });

      renamedFrom.add(oldFile.path);
      renamedTo.add(newFile.path);
    }
  }

  for (const file of deleted) {
    if (!renamedFrom.has(file.path)) {
      operations.push({ operation: "delete", path: file.path });
    }
  }

  for (const file of created) {
    if (!renamedTo.has(file.path)) {
      operations.push({ operation: "create", path: file.path });
    }
  }

  return operations;
}

function isAuthorized(detected, authorization) {
  return authorization.operations.some((allowed) => {
    if (allowed.operation !== detected.operation) return false;

    return detected.operation === "rename"
      ? allowed.from === detected.from &&
          allowed.to === detected.to
      : allowed.path === detected.path;
  });
}

function describe(operation) {
  return operation.operation === "rename"
    ? `RENAME: ${operation.from} -> ${operation.to}`
    : `${operation.operation.toUpperCase()}: ${operation.path}`;
}

function main() {
  const [command, authFile, authHash, baselineFile, baselineHash] =
    process.argv.slice(2);

  requireCondition(
    ["capture", "verify"].includes(command) &&
      authFile &&
      authHash &&
      baselineFile &&
      process.argv.length === (command === "capture" ? 6 : 7),
    "Usage: capture <authorization> <authorizationHash> <baseline> | verify <authorization> <authorizationHash> <baseline> <baselineHash>"
  );

  const root = fs.realpathSync(
    git(["rev-parse", "--show-toplevel"]).trim()
  );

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
      patch: auth.content.patch,
      authorizationHash: auth.digest,
      ...captureRepository(root),
    };

    const data = JSON.stringify(baseline, null, 2);

    fs.writeFileSync(destination, data, { flag: "wx" });

    console.log("BASELINE CAPTURED");
    console.log(`Patch: ${baseline.patch}`);
    console.log(`Files: ${baseline.files.length}`);
    console.log(`Baseline SHA-256: ${hash(data)}`);
    return;
  }

  const baseline = readRecord(
    root,
    baselineFile,
    baselineHash
  ).content;

  validateBaseline(baseline);

  requireCondition(
    baseline.root === root &&
      baseline.patch === auth.content.patch &&
      baseline.authorizationHash === auth.digest,
    "Baseline does not match the approved patch or repository."
  );

  const current = captureRepository(
    root,
    baseline.files.map((file) => file.path)
  );

  requireCondition(
    current.branch === baseline.branch &&
      current.commit === baseline.commit,
    "Git branch or commit changed during implementation."
  );

  requireCondition(
    current.index === baseline.index &&
      current.indexFlags === baseline.indexFlags,
    "Unexpected Git staging or index changes."
  );

  const operations = detectOperations(baseline, current);
  const violations = operations.filter(
    (operation) => !isAuthorized(operation, auth.content)
  );

  for (const operation of operations) {
    const status = isAuthorized(operation, auth.content)
      ? "AUTHORIZED"
      : "UNAUTHORIZED";

    console.log(`${status} — ${describe(operation)}`);
  }

  console.log(`Detected operations: ${operations.length}`);
  console.log(`Violations: ${violations.length}`);

  if (violations.length > 0) {
    console.error("FAIL — Patch progression blocked.");
    process.exitCode = 1;
  } else {
    console.log("PASS — File authorization satisfied.");
  }
}

try {
  main();
} catch (error) {
  console.error(`BLOCKED — ${error.message}`);
  process.exitCode = 2;
}
