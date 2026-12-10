
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createHash } from "node:crypto";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

import { compareDiagnostics } from "./lint-regression.mjs";

const inspector = fileURLToPath(
  new URL("./lint-regression.mjs", import.meta.url)
);

const filename = "ui/src/example.ts";
const secondFile = "ui/src/second.ts";

function diagnostic(overrides = {}) {
  return {
    ruleId: "@typescript-eslint/no-explicit-any",
    messageId: "unexpectedAny",
    message: "Unexpected any.",
    nodeType: "TSAnyKeyword",
    severity: 2,
    line: 1,
    column: 1,
    endLine: 1,
    endColumn: 4,
    ...overrides,
  };
}

function atLine(line, overrides = {}) {
  return diagnostic({
    line,
    endLine: line,
    ...overrides,
  });
}

function record(source, messages = [], file = filename) {
  return {
    path: file,
    source: messages.length ? source : null,
    messages,
  };
}

function authorization(operations = [], added = [], removed = []) {
  return {
    patch: "TEST-PATCH",
    operations,
    lintCoverage: {
      added,
      removed,
    },
  };
}

function expectPass(result) {
  assert.equal(result.status, 0);
  assert.equal(result.regressions.length, 0);
  assert.equal(result.uncertain.length, 0);
}

function expectRegression(result, reason) {
  assert.equal(result.status, 1);

  assert.ok(
    result.regressions.some(
      (finding) => finding.reason === reason
    )
  );
}

test("Accepts unchanged historical diagnostics", () => {
  const files = [
    record("bad code", [diagnostic()]),
  ];

  const result = compareDiagnostics(files, files);

  expectPass(result);
  assert.equal(result.matched, 1);
});

test("Accepts removal of an existing diagnostic", () => {
  const before = [
    record("bad code", [diagnostic()]),
  ];

  const after = [
    record("corrected code"),
  ];

  const result = compareDiagnostics(before, after);

  expectPass(result);
  assert.equal(result.afterCount, 0);
});

test("Rejects a new diagnostic in a previously clean file", () => {
  const before = [record("clean code")];

  const after = [
    record("bad code", [diagnostic()]),
  ];

  expectRegression(
    compareDiagnostics(before, after),
    "NEW"
  );
});

test("Rejects a different violation despite equal totals", () => {
  const before = [
    record("bad code", [diagnostic()]),
  ];

  const after = [
    record("bad code", [
      diagnostic({
        ruleId: "prefer-const",
        messageId: "useConst",
        message: "Use const instead.",
      }),
    ]),
  ];

  const result = compareDiagnostics(before, after);

  assert.equal(result.beforeCount, result.afterCount);
  expectRegression(result, "NEW");
});

test("Rejects the same rule violation at a new location", () => {
  const source = "bad first\nbad second";

  const before = [
    record(source, [atLine(1)]),
  ];

  const after = [
    record(source, [atLine(2)]),
  ];

  expectRegression(
    compareDiagnostics(before, after),
    "NEW"
  );
});

test("Rejects an additional occurrence of an existing violation", () => {
  const source = "bad first\nbad second";

  const before = [
    record(source, [atLine(1)]),
  ];

  const after = [
    record(source, [atLine(1), atLine(2)]),
  ];

  const result = compareDiagnostics(before, after);

  expectRegression(result, "NEW");
  assert.equal(result.matched, 1);
});

test("Accepts an existing diagnostic shifted down by inserted lines", () => {
  const before = [
    record(
      "start\nbad code\nfinish",
      [atLine(2)]
    ),
  ];

  const after = [
    record(
      "start\nnew code\nmore code\nbad code\nfinish",
      [atLine(4)]
    ),
  ];

  expectPass(compareDiagnostics(before, after));
});

test("Accepts an unchanged multiline diagnostic shifted down", () => {
  const before = [
    record(
      "start\nbad code\nsecond line\nfinish",
      [atLine(2, { endLine: 3 })]
    ),
  ];

  const after = [
    record(
      "start\nnew code\nbad code\nsecond line\nfinish",
      [atLine(3, { endLine: 4 })]
    ),
  ];

  expectPass(compareDiagnostics(before, after));
});

test("Rejects an existing warning becoming an error", () => {
  const before = [
    record("bad code", [
      diagnostic({ severity: 1 }),
    ]),
  ];

  const after = [
    record("bad code", [
      diagnostic({ severity: 2 }),
    ]),
  ];

  expectRegression(
    compareDiagnostics(before, after),
    "WORSENED"
  );
});

test("Accepts an error reduced to a warning", () => {
  const before = [
    record("bad code", [
      diagnostic({ severity: 2 }),
    ]),
  ];

  const after = [
    record("bad code", [
      diagnostic({ severity: 1 }),
    ]),
  ];

  expectPass(compareDiagnostics(before, after));
});

test("Rejects a newly introduced warning", () => {
  const before = [record("clean code")];

  const after = [
    record("bad code", [
      diagnostic({ severity: 1 }),
    ]),
  ];

  expectRegression(
    compareDiagnostics(before, after),
    "NEW"
  );
});

test("Blocks an uncertain diagnostic on a changed source line", () => {
  const before = [
    record("bad original", [diagnostic()]),
  ];

  const after = [
    record("bad replacement", [diagnostic()]),
  ];

  const result = compareDiagnostics(before, after);

  assert.equal(result.status, 2);
  assert.equal(result.uncertain.length, 1);
});

test("Blocks ambiguous matches between duplicate source lines", () => {
  const before = [
    record("bad code", [diagnostic()]),
  ];

  const after = [
    record(
      "bad code\nbad code",
      [atLine(1), atLine(2)]
    ),
  ];

  const result = compareDiagnostics(before, after);

  assert.equal(result.status, 2);
  assert.ok(result.uncertain.length > 0);
});

test("Blocks unexpected additions to lint coverage", () => {
  const before = [record("clean code")];

  const after = [
    record("clean code"),
    record("new clean code", [], secondFile),
  ];

  assert.throws(
    () => compareDiagnostics(before, after),
    /Unexpected lint coverage change/
  );
});

test("Blocks unexpected removals from lint coverage", () => {
  const before = [
    record("clean code"),
    record("other code", [], secondFile),
  ];

  const after = [record("clean code")];

  assert.throws(
    () => compareDiagnostics(before, after),
    /Unexpected lint coverage change/
  );
});

test("Accepts an authorized new clean file", () => {
  const before = [record("clean code")];

  const after = [
    record("clean code"),
    record("new clean code", [], secondFile),
  ];

  const auth = authorization(
    [{ operation: "create", path: secondFile }],
    [secondFile]
  );

  expectPass(compareDiagnostics(before, after, auth));
});

test("Rejects diagnostics in an authorized new file", () => {
  const before = [record("clean code")];

  const after = [
    record("clean code"),
    record("bad code", [diagnostic()], secondFile),
  ];

  const auth = authorization(
    [{ operation: "create", path: secondFile }],
    [secondFile]
  );

  expectRegression(
    compareDiagnostics(before, after, auth),
    "NEW"
  );
});

test("Accepts authorized removal from lint coverage", () => {
  const before = [
    record("clean code"),
    record("bad code", [diagnostic()], secondFile),
  ];

  const after = [record("clean code")];

  const auth = authorization(
    [{ operation: "delete", path: secondFile }],
    [],
    [secondFile]
  );

  expectPass(compareDiagnostics(before, after, auth));
});

test("Preserves historical diagnostics across an authorized rename", () => {
  const before = [
    record("bad code", [diagnostic()]),
  ];

  const after = [
    record("bad code", [diagnostic()], secondFile),
  ];

  const auth = authorization(
    [{
      operation: "rename",
      from: filename,
      to: secondFile,
    }],
    [secondFile],
    [filename]
  );

  expectPass(compareDiagnostics(before, after, auth));
});

test("Rejects lint coverage declarations without file authorization", () => {
  const files = [record("clean code")];

  const auth = authorization([], [secondFile]);

  assert.throws(
    () => compareDiagnostics(files, files, auth),
    /Unauthorized lint coverage change/
  );
});

test("Blocks diagnostics missing their source context", () => {
  const files = [{
    path: filename,
    source: null,
    messages: [diagnostic()],
  }];

  assert.throws(
    () => compareDiagnostics(files, files),
    /Missing source context/
  );
});

test("Blocks fatal lint diagnostics", () => {
  const files = [
    record("bad code", [
      diagnostic({ fatal: true }),
    ]),
  ];

  assert.throws(
    () => compareDiagnostics(files, files),
    /Invalid or unsupported diagnostic/
  );
});

test("Blocks invalid diagnostic locations", () => {
  const files = [
    record("bad code", [atLine(100)]),
  ];

  assert.throws(
    () => compareDiagnostics(files, files),
    /Invalid or unsupported diagnostic/
  );
});

test("Blocks empty lint results", () => {
  assert.throws(
    () => compareDiagnostics([], []),
    /Missing or empty lint results/
  );
});

test("Blocks duplicate lint file records", () => {
  const files = [
    record("clean code"),
    record("duplicate file"),
  ];

  assert.throws(
    () => compareDiagnostics(files, files),
    /Invalid lint file record/
  );
});

function largeSourceLines() {
  return Array.from(
    { length: 6321 },
    (_, index) => `source line ${index + 1}`
  );
}

test("Accepts historical diagnostics after a large-file insertion", () => {
  const before = largeSourceLines();
  const after = [...before];

  after.splice(100, 0, "inserted line");

  const result = compareDiagnostics(
    [record(before.join("\n"), [atLine(5000)])],
    [record(after.join("\n"), [atLine(5001)])]
  );

  expectPass(result);
  assert.equal(result.matched, 1);
});

test("Accepts historical diagnostics after a large-file deletion", () => {
  const before = largeSourceLines();
  const after = [...before];

  after.splice(100, 1);

  const result = compareDiagnostics(
    [record(before.join("\n"), [atLine(5000)])],
    [record(after.join("\n"), [atLine(4999)])]
  );

  expectPass(result);
  assert.equal(result.matched, 1);
});

test("Blocks ambiguous duplicate insertions in large files", () => {
  const before = largeSourceLines();
  const after = [...before];

  after.splice(4999, 0, before[4999]);

  const result = compareDiagnostics(
    [record(before.join("\n"), [atLine(5000)])],
    [record(after.join("\n"), [atLine(5000)])]
  );

  assert.equal(result.status, 2);
  assert.equal(result.uncertain.length, 1);
});

test("Blocks ambiguous duplicate deletions in large files", () => {
  const after = largeSourceLines();
  const before = [...after];

  before.splice(4999, 0, after[4999]);

  const result = compareDiagnostics(
    [record(before.join("\n"), [atLine(5000)])],
    [record(after.join("\n"), [atLine(5000)])]
  );

  assert.equal(result.status, 2);
  assert.equal(result.uncertain.length, 1);
});

test("Rejects relocated diagnostics despite equal totals in large files", () => {
  const before = largeSourceLines();
  const after = [...before];

  after.splice(100, 0, "inserted line");

  const result = compareDiagnostics(
    [record(before.join("\n"), [atLine(5000)])],
    [record(after.join("\n"), [atLine(5002)])]
  );

  expectRegression(result, "NEW");
});

test("Blocks unproven diagnostics on inserted lines in large files", () => {
  const before = largeSourceLines();
  const after = [...before];

  after.splice(100, 0, "inserted line");

  const result = compareDiagnostics(
    [record(before.join("\n"), [atLine(5000)])],
    [record(after.join("\n"), [atLine(101)])]
  );

  assert.equal(result.status, 2);
  assert.equal(result.uncertain.length, 1);
});

test("Rejects worsened historical diagnostics in large files", () => {
  const before = largeSourceLines();
  const after = [...before];

  after.splice(100, 0, "inserted line");

  const result = compareDiagnostics(
    [
      record(before.join("\n"), [
        atLine(5000, { severity: 1 }),
      ]),
    ],
    [
      record(after.join("\n"), [
        atLine(5001, { severity: 2 }),
      ]),
    ]
  );

  expectRegression(result, "WORSENED");
});

test("Accepts historical diagnostics after large mixed source edits", () => {
  const before = largeSourceLines().slice(0, 2800);
  const after = [...before];

  after[100] = "replacement line";
  after.splice(200, 0, "inserted line");

  const result = compareDiagnostics(
    [record(before.join("\n"), [atLine(2500)])],
    [record(after.join("\n"), [atLine(2501)])]
  );

  assert.equal(result.status, 0);
  assert.equal(result.matched, 1);
  assert.equal(result.regressions.length, 0);
  assert.equal(result.uncertain.length, 0);
});

test("Blocks changed diagnostic lines within expanded capacity", () => {
  const before = largeSourceLines().slice(0, 2800);
  const after = [...before];

  after[100] = "replacement line";

  const result = compareDiagnostics(
    [record(before.join("\n"), [atLine(101)])],
    [record(after.join("\n"), [atLine(101)])]
  );

  assert.equal(result.status, 2);
  assert.equal(result.uncertain.length, 1);
});

test("Blocks ambiguous diagnostic matches within expanded capacity", () => {
  const before = largeSourceLines().slice(0, 2800);

  before[2499] = before[2500];

  const after = [...before];

  after[100] = "replacement line";
  after.splice(2499, 1);

  const result = compareDiagnostics(
    [record(before.join("\n"), [atLine(2500)])],
    [record(after.join("\n"), [atLine(2500)])]
  );

  assert.equal(result.status, 2);
  assert.equal(result.uncertain.length, 1);
});

test("Rejects worsened diagnostics within expanded capacity", () => {
  const before = largeSourceLines().slice(0, 2800);
  const after = [...before];

  after[100] = "replacement line";

  const result = compareDiagnostics(
    [
      record(before.join("\n"), [
        atLine(2500, { severity: 1 }),
      ]),
    ],
    [
      record(after.join("\n"), [
        atLine(2500, { severity: 2 }),
      ]),
    ]
  );

  expectRegression(result, "WORSENED");
});

test("Preserves the safety limit for unsupported large-file comparisons", () => {
  const before = largeSourceLines();
  const after = [...before];

  after[100] = "replacement line";

  assert.throws(
    () =>
      compareDiagnostics(
        [record(before.join("\n"), [atLine(5000)])],
        [record(after.join("\n"), [atLine(5000)])]
      ),
    /Source comparison exceeds safe comparison limits/
  );
});

function fingerprint(filename) {
  return createHash("sha256")
    .update(fs.readFileSync(filename))
    .digest("hex");
}

function createFixture(t) {
  const directory = fs.mkdtempSync(
    path.join(os.tmpdir(), "lint-regression-test-")
  );

  t.after(() => {
    fs.rmSync(directory, {
      recursive: true,
      force: true,
    });
  });

  const root = path.join(directory, "repository");

  fs.mkdirSync(root);

  const initialized = spawnSync(
    "git",
    ["init", "-b", "main"],
    { cwd: root, encoding: "utf8" }
  );

  assert.ifError(initialized.error);
  assert.equal(initialized.status, 0, initialized.stderr);

  const authFile = path.join(directory, "authorization.json");
  const baselineFile = path.join(directory, "baseline.json");

  fs.writeFileSync(
    authFile,
    JSON.stringify(authorization())
  );

  fs.writeFileSync(
    baselineFile,
    JSON.stringify({ version: 1 })
  );

  const authHash = fingerprint(authFile);
  const baselineHash = fingerprint(baselineFile);

  function run(...args) {
    const result = spawnSync(
      process.execPath,
      [inspector, ...args],
      { cwd: root, encoding: "utf8" }
    );

    assert.ifError(result.error);
    assert.equal(result.signal, null);

    return {
      status: result.status,
      output: `${result.stdout}\n${result.stderr}`,
    };
  }

  return {
    authFile,
    baselineFile,
    run,

    verify() {
      return run(
        "verify",
        authFile,
        authHash,
        baselineFile,
        baselineHash
      );
    },
  };
}

function expectBlocked(result, message) {
  assert.equal(result.status, 2, result.output);
  assert.match(result.output, message);
}

test("Blocks execution without required instructions", (t) => {
  const fixture = createFixture(t);

  expectBlocked(fixture.run(), /BLOCKED.*Usage/);
});

test("Blocks altered authorization records", (t) => {
  const fixture = createFixture(t);

  fs.appendFileSync(fixture.authFile, "\n");

  expectBlocked(
    fixture.verify(),
    /fingerprint mismatch/
  );
});

test("Blocks altered lint baseline records", (t) => {
  const fixture = createFixture(t);

  fs.appendFileSync(fixture.baselineFile, "\n");

  expectBlocked(
    fixture.verify(),
    /fingerprint mismatch/
  );
});

test("Blocks verification when the lint baseline is missing", (t) => {
  const fixture = createFixture(t);

  fs.unlinkSync(fixture.baselineFile);

  expectBlocked(fixture.verify(), /BLOCKED/);
});
