import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

import {
  deriveVerificationRequirements,
  validateVerificationPlan,
} from "./verification-policy.mjs";

import {
  sha256,
  createVerificationPlan,
  loadPlanRecords,
} from "./verification-evidence.mjs";

import {
  capturePatchBaselines,
  loadControllerRecords,
  verifyPatch,
} from "./unified-verification.mjs";

const SOURCE_ROOT = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  ".."
);

// Create an isolated repository for controlled tests.
function createFixture(t) {
  const temporary = fs.mkdtempSync(
    path.join(os.tmpdir(), "HDS-Unified-Test-")
  );

  t.after(() => {
    fs.rmSync(temporary, {
      recursive: true,
      force: true,
    });
  });

  const root = path.join(temporary, "repository");
  const directory = path.join(temporary, "records");

  fs.mkdirSync(path.join(root, "scripts"), {
    recursive: true,
  });

  fs.mkdirSync(path.join(root, "ui"));
  fs.mkdirSync(directory);

  function git(args) {
    const execution = spawnSync("git", args, {
      cwd: root,
      encoding: "utf8",
      shell: false,
      timeout: 30_000,
    });

    assert.ifError(execution.error);
    assert.equal(execution.status, 0, execution.stderr);
  }

  git(["init", "-b", "main"]);

  git([
    "-c", "user.name=Test Verifier",
    "-c", "user.email=test@example.invalid",
    "-c", "commit.gpgsign=false",
    "commit",
    "--allow-empty",
    "-m", "Unified verification test fixture",
  ]);

  for (const name of [
    "file-authorization.mjs",
    "verification-policy.mjs",
    "verification-evidence.mjs",
    "unified-verification.mjs",
  ]) {
    fs.copyFileSync(
      path.join(SOURCE_ROOT, "scripts", name),
      path.join(root, "scripts", name)
    );
  }

  fs.writeFileSync(
    path.join(root, "ui/README.md"),
    "Original authorized document"
  );

  fs.writeFileSync(
    path.join(root, "FREEZE.md"),
    "Original protected document"
  );

  return {
    temporary,
    root,
    directory,
  };
}

function writeFixtureRecord(fixture, name, content) {
  const data = JSON.stringify(content, null, 2);

  fs.writeFileSync(
    path.join(fixture.directory, name),
    data,
    {
      encoding: "utf8",
      flag: "wx",
    }
  );

  return sha256(data);
}

function documentationAuthorization() {
  return {
    patch: "UNIFIED-VERIFICATION-TEST",
    operations: [
      {
        operation: "modify",
        path: "ui/README.md",
      },
    ],
  };
}

function documentationInstructions() {
  return {
    classifications: ["PC-01"],
    additionalChecks: [],
    manualChecks: [],
  };
}

function preparePlan(
  fixture,
  instructions = documentationInstructions(),
  authorization = documentationAuthorization()
) {
  const authorizationHash = writeFixtureRecord(
    fixture,
    "authorization.json",
    authorization
  );

  const created = createVerificationPlan(
    fixture.root,
    fixture.directory,
    authorizationHash,
    instructions
  );

  return {
    authorization,
    plan: created.plan,
    pins: {
      authorizationHash,
      planHash: created.digest,
    },
  };
}

function prepareCapture(
  fixture,
  instructions = documentationInstructions()
) {
  const prepared = preparePlan(fixture, instructions);

  const captured = capturePatchBaselines(
    fixture.root,
    fixture.directory,
    prepared.pins
  );

  return {
    ...prepared,
    receipt: captured.receipt,
    pins: captured.pins,
  };
}

function getCheck(report, id) {
  const check = report.checks.find(
    (item) => item.id === id
  );

  assert.ok(check, `Missing verification check: ${id}`);

  return check;
}

function assertOutcome(report, expected) {
  assert.equal(report.overall, expected);

  assert.equal(
    report.exitCode,
    expected === "PASS"
      ? 0
      : expected === "FAIL"
        ? 1
        : 2
  );

  assert.equal(report.ownerAcceptance, "PENDING");
}

// ========================================
// SECTION 01
// AUTHORIZATION AND TEST FOUNDATION
// ========================================

test("UVT-01: Valid authorization and plan accepted", (t) => {
  const fixture = createFixture(t);
  const prepared = preparePlan(fixture);

  const loaded = loadPlanRecords(
    fixture.root,
    fixture.directory,
    prepared.pins
  );

  assert.deepEqual(
    loaded.authorization,
    prepared.authorization
  );

  assert.deepEqual(
    loaded.plan,
    prepared.plan
  );

  assert.deepEqual(
    loaded.policy.requiredChecks,
    [
      "file-authorization-initial",
      "file-authorization-final",
    ]
  );
});

test("UVT-01: Authorized documentation patch passes verification", (t) => {
  const fixture = createFixture(t);
  const prepared = prepareCapture(fixture);

  loadControllerRecords(
    fixture.root,
    fixture.directory,
    prepared.pins
  );

  fs.writeFileSync(
    path.join(fixture.root, "ui/README.md"),
    "Approved document modification"
  );

  const report = verifyPatch(
    fixture.root,
    fixture.directory,
    prepared.pins
  );

  assertOutcome(report, "PASS");

  assert.equal(
    getCheck(report, "file-authorization-initial").status,
    "PASS"
  );

  assert.equal(
    getCheck(report, "file-authorization-final").status,
    "PASS"
  );

  assert.equal(report.repositoryState.status, "PASS");

  assert.equal(
    report.repositoryState.before.fingerprint,
    report.repositoryState.afterFinal.fingerprint
  );
});

test("UVT-02: Invalid authorization fingerprint blocks verification", (t) => {
  const fixture = createFixture(t);
  const prepared = prepareCapture(fixture);

  const report = verifyPatch(
    fixture.root,
    fixture.directory,
    {
      ...prepared.pins,
      authorizationHash: "0".repeat(64),
    }
  );

  assertOutcome(report, "BLOCKED");

  assert.equal(
    report.recordValidation.status,
    "BLOCKED"
  );

  assert.equal(
    report.executionIntegrity.status,
    "NOT RUN"
  );

  assert.equal(
    getCheck(report, "file-authorization-initial").status,
    "NOT RUN"
  );

  assert.equal(
    getCheck(report, "file-authorization-final").status,
    "BLOCKED"
  );
});

test("UVT-02: Altered authorization record blocks verification", (t) => {
  const fixture = createFixture(t);
  const prepared = prepareCapture(fixture);

  const altered = {
    ...prepared.authorization,
    operations: [
      ...prepared.authorization.operations,
      {
        operation: "modify",
        path: "FREEZE.md",
      },
    ],
  };

  fs.writeFileSync(
    path.join(fixture.directory, "authorization.json"),
    JSON.stringify(altered, null, 2)
  );

  const report = verifyPatch(
    fixture.root,
    fixture.directory,
    prepared.pins
  );

  assertOutcome(report, "BLOCKED");

  assert.equal(
    report.recordValidation.status,
    "BLOCKED"
  );

  assert.equal(
    report.executionIntegrity.status,
    "NOT RUN"
  );
});


// ========================================
// SECTION 02
// VERIFICATION POLICY ENFORCEMENT
// ========================================

test("UVT-03: Incorrect patch classification rejected", (t) => {
  const fixture = createFixture(t);

  assert.throws(() =>
    preparePlan(fixture, {
      ...documentationInstructions(),
      classifications: ["PC-02"],
    })
  );

  assert.equal(
    fs.existsSync(
      path.join(
        fixture.directory,
        "verification-plan.json"
      )
    ),
    false
  );
});

test("UVT-03: Unknown authorized path cannot bypass classification", () => {
  const authorization = {
    patch: "UNKNOWN-PATH-TEST",
    operations: [
      {
        operation: "create",
        path: "unrecognized-scope/unknown.mjs",
      },
    ],
  };

  assert.throws(() =>
    deriveVerificationRequirements(
      authorization,
      ["PC-01"],
      []
    )
  );
});

test("UVT-04: Combined classifications preserve mandatory requirements", () => {
  const authorization = {
    patch: "COMBINED-SCOPE-TEST",
    operations: [
      {
        operation: "modify",
        path: "ui/README.md",
      },
      {
        operation: "modify",
        path: "ui/src/components/ProcedureResult.tsx",
      },
      {
        operation: "modify",
        path: "ui/src/core/parse.ts",
      },
    ],
  };

  const requirements =
    deriveVerificationRequirements(
      authorization,
      ["PC-01", "PC-02", "PC-04"],
      []
    );

  for (const id of [
    "file-authorization-initial",
    "dependency-readiness",
    "lint-regression",
    "scenario-tests",
    "presentation-tests",
    "architecture-integrity",
    "production-build",
    "manual-verification",
    "file-authorization-final",
  ]) {
    assert.ok(
      requirements.requiredChecks.includes(id),
      `Missing mandatory requirement: ${id}`
    );
  }

  assert.equal(
    new Set(requirements.requiredChecks).size,
    requirements.requiredChecks.length
  );
});

test("UVT-04: Additional inspections include required dependencies", (t) => {
  const fixture = createFixture(t);

  const prepared = preparePlan(fixture, {
    ...documentationInstructions(),
    additionalChecks: ["scenario-tests"],
  });

  for (const id of [
    "file-authorization-initial",
    "dependency-readiness",
    "scenario-tests",
    "file-authorization-final",
  ]) {
    assert.ok(
      prepared.plan.requiredChecks.includes(id),
      `Missing required inspection: ${id}`
    );
  }
});

test("UVT-05: Mandatory file inspections cannot be removed", (t) => {
  const fixture = createFixture(t);
  const prepared = preparePlan(fixture);

  for (const removed of [
    "file-authorization-initial",
    "file-authorization-final",
  ]) {
    const alteredPlan = {
      ...prepared.plan,
      requiredChecks:
        prepared.plan.requiredChecks.filter(
          (id) => id !== removed
        ),
    };

    assert.throws(() =>
      validateVerificationPlan(
        prepared.authorization,
        alteredPlan
      )
    );
  }
});

test("UVT-05: Approved additional checks cannot be silently removed", (t) => {
  const fixture = createFixture(t);

  const prepared = preparePlan(fixture, {
    ...documentationInstructions(),
    additionalChecks: ["scenario-tests"],
  });

  for (const removed of [
    "scenario-tests",
    "dependency-readiness",
  ]) {
    const alteredPlan = {
      ...prepared.plan,
      requiredChecks:
        prepared.plan.requiredChecks.filter(
          (id) => id !== removed
        ),
    };

    assert.throws(() =>
      validateVerificationPlan(
        prepared.authorization,
        alteredPlan
      )
    );
  }
});


// ========================================
// SECTION 03
// BASELINE AND EVIDENCE INTEGRITY
// ========================================

function assertBlockedBeforeInspection(report) {
  assertOutcome(report, "BLOCKED");

  assert.equal(
    report.recordValidation.status,
    "BLOCKED"
  );

  assert.equal(
    report.executionIntegrity.status,
    "NOT RUN"
  );

  assert.equal(
    getCheck(report, "file-authorization-initial").status,
    "NOT RUN"
  );

  assert.equal(
    getCheck(report, "file-authorization-final").status,
    "BLOCKED"
  );

  assert.equal(
    report.repositoryState.before,
    null
  );
}

// Provide a controlled lint baseline for record
// integrity tests without installing dependencies.
function installLintCaptureFixture(fixture) {
  const filename = path.join(
    fixture.root,
    "scripts/lint-regression.mjs"
  );

  fs.writeFileSync(
    filename,
    `
import fs from "node:fs";
import { createHash } from "node:crypto";

const [command, authFile, authHash, destination] =
  process.argv.slice(2);

if (command !== "capture") {
  process.exit(2);
}

const authorization = JSON.parse(
  fs.readFileSync(authFile, "utf8")
);

const baseline = {
  version: 1,
  root: fs.realpathSync(process.cwd()),
  patch: authorization.patch,
  authorizationHash: authHash,
  eslintVersion: "9.39.4",
  files: []
};

const data = JSON.stringify(baseline, null, 2);

fs.writeFileSync(destination, data, {
  flag: "wx"
});

const digest = createHash("sha256")
  .update(data)
  .digest("hex");

console.log("LINT BASELINE CAPTURED");
console.log("Baseline SHA-256: " + digest);
`,
    { flag: "wx" }
  );
}

test("UVT-06: Missing repository baseline blocks verification", (t) => {
  const fixture = createFixture(t);
  const prepared = prepareCapture(fixture);

  fs.unlinkSync(
    path.join(
      fixture.directory,
      "repository-baseline.json"
    )
  );

  const report = verifyPatch(
    fixture.root,
    fixture.directory,
    prepared.pins
  );

  assertBlockedBeforeInspection(report);
});

test("UVT-06: Altered repository baseline blocks verification", (t) => {
  const fixture = createFixture(t);
  const prepared = prepareCapture(fixture);

  fs.appendFileSync(
    path.join(
      fixture.directory,
      "repository-baseline.json"
    ),
    "\n",
    "utf8"
  );

  const report = verifyPatch(
    fixture.root,
    fixture.directory,
    prepared.pins
  );

  assertBlockedBeforeInspection(report);

  assert.match(
    report.recordValidation.reason,
    /Fingerprint mismatch/
  );
});

test("UVT-06: Missing capture receipt blocks verification", (t) => {
  const fixture = createFixture(t);
  const prepared = prepareCapture(fixture);

  fs.unlinkSync(
    path.join(
      fixture.directory,
      "capture-receipt.json"
    )
  );

  const report = verifyPatch(
    fixture.root,
    fixture.directory,
    prepared.pins
  );

  assertBlockedBeforeInspection(report);
});

test("UVT-06: Altered verification plan blocks verification", (t) => {
  const fixture = createFixture(t);
  const prepared = prepareCapture(fixture);

  fs.appendFileSync(
    path.join(
      fixture.directory,
      "verification-plan.json"
    ),
    "\n",
    "utf8"
  );

  const report = verifyPatch(
    fixture.root,
    fixture.directory,
    prepared.pins
  );

  assertBlockedBeforeInspection(report);

  assert.match(
    report.recordValidation.reason,
    /Fingerprint mismatch/
  );
});

test("UVT-06: Missing required lint baseline blocks verification", (t) => {
  const fixture = createFixture(t);

  installLintCaptureFixture(fixture);

  const prepared = prepareCapture(
    fixture,
    {
      ...documentationInstructions(),
      additionalChecks: ["lint-regression"],
    }
  );

  assert.match(
    prepared.pins.lintBaselineHash,
    /^[a-f0-9]{64}$/
  );

  fs.unlinkSync(
    path.join(
      fixture.directory,
      "lint-baseline.json"
    )
  );

  const report = verifyPatch(
    fixture.root,
    fixture.directory,
    prepared.pins
  );

  assertBlockedBeforeInspection(report);
});

test("UVT-06: Altered lint baseline blocks verification", (t) => {
  const fixture = createFixture(t);

  installLintCaptureFixture(fixture);

  const prepared = prepareCapture(
    fixture,
    {
      ...documentationInstructions(),
      additionalChecks: ["lint-regression"],
    }
  );

  fs.appendFileSync(
    path.join(
      fixture.directory,
      "lint-baseline.json"
    ),
    "\n",
    "utf8"
  );

  const report = verifyPatch(
    fixture.root,
    fixture.directory,
    prepared.pins
  );

  assertBlockedBeforeInspection(report);

  assert.match(
    report.recordValidation.reason,
    /Fingerprint mismatch/
  );
});

test("UVT-17: Replacement baseline and receipt cannot bypass independent fingerprint", (t) => {
  const fixture = createFixture(t);
  const prepared = prepareCapture(fixture);

  const baselinePath = path.join(
    fixture.directory,
    "repository-baseline.json"
  );

  const receiptPath = path.join(
    fixture.directory,
    "capture-receipt.json"
  );

  const originalBaseline = JSON.parse(
    fs.readFileSync(baselinePath, "utf8")
  );

  assert.ok(originalBaseline.files.length > 0);

  // Simulate replacement of the original baseline.
  const replacement = {
    ...originalBaseline,
    files: originalBaseline.files.slice(1),
  };

  const replacementData = JSON.stringify(
    replacement,
    null,
    2
  );

  const replacementHash = sha256(replacementData);

  assert.notEqual(
    replacementHash,
    prepared.pins.repositoryBaselineHash
  );

  fs.writeFileSync(
    baselinePath,
    replacementData,
    "utf8"
  );

  // Simulate a receipt updated to match
  // the unauthorized replacement baseline.
  const replacementReceipt = {
    ...prepared.receipt,
    repositoryBaselineHash: replacementHash,
  };

  const receiptData = JSON.stringify(
    replacementReceipt,
    null,
    2
  );

  fs.writeFileSync(
    receiptPath,
    receiptData,
    "utf8"
  );

  // Even if the replacement receipt fingerprint
  // is supplied, retain the independent original
  // repository baseline fingerprint.
  const report = verifyPatch(
    fixture.root,
    fixture.directory,
    {
      ...prepared.pins,
      receiptHash: sha256(receiptData),
    }
  );

  assertBlockedBeforeInspection(report);

  assert.match(
    report.recordValidation.reason,
    /Repository baseline fingerprint does not match the independent record/
  );
});


// ========================================
// SECTION 04
// VERIFICATION EXECUTION AND SEQUENCING
// ========================================

function installProtectionSuiteFixtures(
  fixture,
  failing = false
) {
  const passingSuite = `
import test from "node:test";
import assert from "node:assert/strict";

test("Controlled successful inspection", () => {
  assert.equal(1, 1);
});
`;

  const failingSuite = `
import test from "node:test";
import assert from "node:assert/strict";

test("Controlled failed inspection", () => {
  assert.fail("Intentional fixture failure");
});
`;

  for (const name of [
    "file-authorization.test.mjs",
    "lint-regression.test.mjs",
    "unified-verification.test.mjs",
  ]) {
    fs.writeFileSync(
      path.join(fixture.root, "scripts", name),
      failing && name === "file-authorization.test.mjs"
        ? failingSuite
        : passingSuite,
      { flag: "wx" }
    );
  }
}

// Simulate lint execution outcomes without
// changing the actual lint inspector.
function installLintExecutionFixture(fixture, mode) {
  installLintCaptureFixture(fixture);

  const scripts = path.join(
    fixture.root,
    "scripts"
  );

  fs.renameSync(
    path.join(scripts, "lint-regression.mjs"),
    path.join(scripts, "fixture-lint-capture.mjs")
  );

  const eslint = path.join(
    fixture.root,
    "ui/node_modules/eslint/bin/eslint.js"
  );

  fs.mkdirSync(path.dirname(eslint), {
    recursive: true,
  });

  fs.writeFileSync(
    eslint,
    'console.log("v9.39.4");',
    { flag: "wx" }
  );

  fs.writeFileSync(
    path.join(scripts, "lint-regression.mjs"),
    `
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const mode = ${JSON.stringify(mode)};
const args = process.argv.slice(2);

if (args[0] === "verify") {
  if (mode === "regression") {
    console.log("Original diagnostics: 0");
    console.log("Current diagnostics: 1");
    console.log("Matched existing diagnostics: 0");
    console.log("New or worsened diagnostics: 1");
    console.log("Uncertain diagnostics: 0");

    console.error(
      "FAIL \\u2014 Lint regression detected."
    );

    process.exit(1);
  }

  if (mode === "unexpected-exit") {
    console.error("Controlled execution interruption");
    process.exit(7);
  }

  if (mode === "invalid-success") {
    console.log("Inspection finished.");
    process.exit(0);
  }
}

const result = spawnSync(
  process.execPath,
  [
    fileURLToPath(
      new URL("./fixture-lint-capture.mjs", import.meta.url)
    ),
    ...args
  ],
  {
    cwd: process.cwd(),
    stdio: "inherit",
    shell: false
  }
);

process.exitCode = result.status ?? 2;
`,
    { flag: "wx" }
  );
}

test("UVT-07: Unauthorized modification stops downstream verification", (t) => {
  const fixture = createFixture(t);

  const prepared = prepareCapture(fixture, {
    ...documentationInstructions(),
    additionalChecks: ["protection-tests"],
  });

  const protectedFile = path.join(
    fixture.root,
    "FREEZE.md"
  );

  fs.writeFileSync(
    protectedFile,
    "Unauthorized modification"
  );

  const report = verifyPatch(
    fixture.root,
    fixture.directory,
    prepared.pins
  );

  assertOutcome(report, "FAIL");

  assert.equal(
    report.recordValidation.status,
    "PASS"
  );

  assert.equal(
    getCheck(report, "file-authorization-initial").status,
    "FAIL"
  );

  assert.equal(
    getCheck(report, "protection-tests").status,
    "NOT RUN"
  );

  assert.equal(
    getCheck(report, "dependency-readiness").status,
    "NOT RUN"
  );

  assert.equal(
    getCheck(report, "file-authorization-final").status,
    "FAIL"
  );

  assert.equal(
    report.repositoryState.before,
    null
  );

  assert.equal(
    fs.readFileSync(protectedFile, "utf8"),
    "Unauthorized modification"
  );
});

test("UVT-08: Missing dependencies block required inspections", (t) => {
  const fixture = createFixture(t);

  const prepared = prepareCapture(fixture, {
    ...documentationInstructions(),
    additionalChecks: ["scenario-tests"],
  });

  // This isolated repository deliberately
  // has no installed TSX dependency.
  const report = verifyPatch(
    fixture.root,
    fixture.directory,
    prepared.pins
  );

  assertOutcome(report, "BLOCKED");

  assert.equal(
    getCheck(report, "file-authorization-initial").status,
    "PASS"
  );

  assert.equal(
    getCheck(report, "dependency-readiness").status,
    "BLOCKED"
  );

  assert.equal(
    getCheck(report, "scenario-tests").status,
    "NOT RUN"
  );

  assert.equal(
    getCheck(report, "file-authorization-final").status,
    "PASS"
  );

  assert.equal(
    fs.existsSync(
      path.join(fixture.root, "node_modules")
    ),
    false
  );
});

test("UVT-09: Confirmed lint regression prevents overall PASS", (t) => {
  const fixture = createFixture(t);

  installLintExecutionFixture(
    fixture,
    "regression"
  );

  const prepared = prepareCapture(fixture, {
    ...documentationInstructions(),
    additionalChecks: ["lint-regression"],
  });

  const report = verifyPatch(
    fixture.root,
    fixture.directory,
    prepared.pins
  );

  assertOutcome(report, "FAIL");

  assert.equal(
    getCheck(report, "dependency-readiness").status,
    "PASS"
  );

  assert.equal(
    getCheck(report, "lint-regression").status,
    "FAIL"
  );

  assert.equal(
    report.repositoryState.status,
    "PASS"
  );

  assert.equal(
    getCheck(report, "file-authorization-final").status,
    "PASS"
  );
});

// Allow independent test execution inside isolated fixtures.
// Preserve and restore the parent Node.js test context.
function verifyNestedFixturePatch(...args) {
  const originalContext = process.env.NODE_TEST_CONTEXT;

  try {
    delete process.env.NODE_TEST_CONTEXT;

    return verifyPatch(...args);
  } finally {
    if (originalContext === undefined) {
      delete process.env.NODE_TEST_CONTEXT;
    } else {
      process.env.NODE_TEST_CONTEXT = originalContext;
    }
  }
}

test("UVT-10: Failed automated protection test prevents overall PASS", (t) => {
  const fixture = createFixture(t);

  installProtectionSuiteFixtures(
    fixture,
    true
  );

  const prepared = prepareCapture(fixture, {
    ...documentationInstructions(),
    additionalChecks: ["protection-tests"],
  });

  const report = verifyNestedFixturePatch(
    fixture.root,
    fixture.directory,
    prepared.pins
  );

  assertOutcome(report, "FAIL");

  assert.equal(
    getCheck(report, "dependency-readiness").status,
    "PASS"
  );

  assert.equal(
    getCheck(report, "protection-tests").status,
    "FAIL"
  );

  assert.equal(
    report.repositoryState.status,
    "PASS"
  );

  assert.equal(
    getCheck(report, "file-authorization-final").status,
    "PASS"
  );
});

test("UVT-11: Missing mandatory manual evidence blocks verification", (t) => {
  const fixture = createFixture(t);

  const prepared = prepareCapture(fixture, {
    ...documentationInstructions(),
    additionalChecks: ["manual-verification"],
    manualChecks: [
      {
        id: "FV-TEST-01",
        requirement: "Review authorized document",
        expected: "Approved content confirmed.",
      },
    ],
  });

  const report = verifyPatch(
    fixture.root,
    fixture.directory,
    prepared.pins,
    null
  );

  assertOutcome(report, "BLOCKED");

  assert.equal(
    getCheck(report, "manual-verification").required,
    true
  );

  assert.equal(
    getCheck(report, "manual-verification").status,
    "BLOCKED"
  );

  assert.equal(
    getCheck(report, "file-authorization-final").status,
    "PASS"
  );

  assert.equal(
    report.repositoryState.status,
    "PASS"
  );
});

for (const mode of [
  "unexpected-exit",
  "invalid-success",
]) {
  test(`UVT-12: Unexpected lint execution blocked - ${mode}`, (t) => {
    const fixture = createFixture(t);

    installLintExecutionFixture(
      fixture,
      mode
    );

    const prepared = prepareCapture(fixture, {
      ...documentationInstructions(),
      additionalChecks: ["lint-regression"],
    });

    const report = verifyPatch(
      fixture.root,
      fixture.directory,
      prepared.pins
    );

    assertOutcome(report, "BLOCKED");

    assert.equal(
      getCheck(report, "dependency-readiness").status,
      "PASS"
    );

    assert.equal(
      getCheck(report, "lint-regression").status,
      "BLOCKED"
    );

    assert.equal(
      getCheck(report, "file-authorization-final").status,
      "PASS"
    );

    assert.equal(
      report.repositoryState.status,
      "PASS"
    );
  });
}


// ========================================
// SECTION 05
// FINAL INSPECTION AND REPOSITORY INTEGRITY
// ========================================

// Intercept final inspection exclusively within
// an isolated test repository.
function installFinalInspectionFixture(
  fixture,
  mode
) {
  const scripts = path.join(
    fixture.root,
    "scripts"
  );

  fs.renameSync(
    path.join(scripts, "file-authorization.mjs"),
    path.join(scripts, "fixture-file-authorization.mjs")
  );

  fs.writeFileSync(
    path.join(scripts, "file-authorization.mjs"),
    `
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const mode = ${JSON.stringify(mode)};
const args = process.argv.slice(2);
const root = process.cwd();

const records = path.join(
  root,
  "..",
  "records"
);

const initialMarker = path.join(
  records,
  "fixture-initial-inspection.marker"
);

const finalMarker = path.join(
  records,
  "fixture-final-inspection.marker"
);

let finalInspection = false;

if (args[0] === "verify") {
  if (fs.existsSync(initialMarker)) {
    finalInspection = true;

    fs.writeFileSync(
      finalMarker,
      "Final inspection reached"
    );
  } else {
    fs.writeFileSync(
      initialMarker,
      "Initial inspection reached"
    );
  }
}

if (finalInspection) {
  if (mode === "final-failure") {
    fs.appendFileSync(
      path.join(root, "FREEZE.md"),
      "Unauthorized final inspection modification"
    );
  }

  if (mode === "final-blocked") {
    console.error(
      "Controlled final inspection interruption"
    );

    process.exit(2);
  }
}

if (
  args[0] === "capture" &&
  mode === "post-final-capture-blocked" &&
  fs.existsSync(finalMarker)
) {
  console.error(
    "Controlled final fingerprint capture interruption"
  );

  process.exit(2);
}

const result = spawnSync(
  process.execPath,
  [
    fileURLToPath(
      new URL(
        "./fixture-file-authorization.mjs",
        import.meta.url
      )
    ),
    ...args
  ],
  {
    cwd: root,
    stdio: "inherit",
    shell: false
  }
);

if (
  finalInspection &&
  result.status === 0 &&
  mode === "post-final-mutation"
) {
  fs.appendFileSync(
    path.join(root, "ui/README.md"),
    "Authorized file changed after final inspection"
  );
}

process.exitCode = result.status ?? 2;
`,
    { flag: "wx" }
  );
}

test("UVT-13: Authorized file mutation during verification invalidates results", (t) => {
  const fixture = createFixture(t);

  installProtectionSuiteFixtures(fixture);

  fs.appendFileSync(
    path.join(
      fixture.root,
      "scripts/file-authorization.test.mjs"
    ),
    `
import fs from "node:fs";

test("Controlled mutation during verification", () => {
  fs.appendFileSync(
    new URL("../ui/README.md", import.meta.url),
    "Authorized document changed during verification"
  );
});
`
  );

  const prepared = prepareCapture(fixture, {
    ...documentationInstructions(),
    additionalChecks: ["protection-tests"],
  });

  const report = verifyNestedFixturePatch(
    fixture.root,
    fixture.directory,
    prepared.pins
  );

  assertOutcome(report, "FAIL");

  assert.equal(
    getCheck(report, "file-authorization-initial").status,
    "PASS"
  );

  assert.equal(
    getCheck(report, "protection-tests").status,
    "PASS"
  );

  assert.equal(
    getCheck(report, "file-authorization-final").status,
    "PASS"
  );

  assert.equal(
    report.repositoryState.status,
    "FAIL"
  );

  assert.notEqual(
    report.repositoryState.before.fingerprint,
    report.repositoryState.beforeManual.fingerprint
  );

  assert.match(
    fs.readFileSync(
      path.join(fixture.root, "ui/README.md"),
      "utf8"
    ),
    /changed during verification/
  );
});

test("UVT-14: Final file authorization failure prevents overall PASS", (t) => {
  const fixture = createFixture(t);

  installFinalInspectionFixture(
    fixture,
    "final-failure"
  );

  const prepared = prepareCapture(fixture);

  const report = verifyPatch(
    fixture.root,
    fixture.directory,
    prepared.pins
  );

  assertOutcome(report, "FAIL");

  assert.equal(
    getCheck(report, "file-authorization-initial").status,
    "PASS"
  );

  assert.equal(
    getCheck(report, "file-authorization-final").status,
    "FAIL"
  );

  assert.match(
    fs.readFileSync(
      path.join(fixture.root, "FREEZE.md"),
      "utf8"
    ),
    /Unauthorized final inspection modification/
  );
});

test("UVT-14: Unavailable final inspection blocks overall PASS", (t) => {
  const fixture = createFixture(t);

  installFinalInspectionFixture(
    fixture,
    "final-blocked"
  );

  const prepared = prepareCapture(fixture);

  const report = verifyPatch(
    fixture.root,
    fixture.directory,
    prepared.pins
  );

  assertOutcome(report, "BLOCKED");

  assert.equal(
    getCheck(report, "file-authorization-initial").status,
    "PASS"
  );

  assert.equal(
    getCheck(report, "file-authorization-final").required,
    true
  );

  assert.equal(
    getCheck(report, "file-authorization-final").status,
    "BLOCKED"
  );

  assert.equal(
    report.finalRecordValidation.status,
    "PASS"
  );
});

test("UVT-13: Mutation after final inspection is detected by final fingerprint", (t) => {
  const fixture = createFixture(t);

  installFinalInspectionFixture(
    fixture,
    "post-final-mutation"
  );

  const prepared = prepareCapture(fixture);

  const report = verifyPatch(
    fixture.root,
    fixture.directory,
    prepared.pins
  );

  assertOutcome(report, "FAIL");

  assert.equal(
    getCheck(report, "file-authorization-initial").status,
    "PASS"
  );

  assert.equal(
    getCheck(report, "file-authorization-final").status,
    "PASS"
  );

  assert.equal(
    report.repositoryState.status,
    "FAIL"
  );

  assert.equal(
    report.repositoryState.before.fingerprint,
    report.repositoryState.after.fingerprint
  );

  assert.notEqual(
    report.repositoryState.after.fingerprint,
    report.repositoryState.afterFinal.fingerprint
  );
});

test("UVT-14: Unavailable final fingerprint prevents overall PASS", (t) => {
  const fixture = createFixture(t);

  installFinalInspectionFixture(
    fixture,
    "post-final-capture-blocked"
  );

  const prepared = prepareCapture(fixture);

  const report = verifyPatch(
    fixture.root,
    fixture.directory,
    prepared.pins
  );

  assertOutcome(report, "BLOCKED");

  assert.equal(
    getCheck(report, "file-authorization-initial").status,
    "PASS"
  );

  assert.equal(
    getCheck(report, "file-authorization-final").status,
    "PASS"
  );

  assert.equal(
    report.repositoryState.status,
    "BLOCKED"
  );

  assert.equal(
    report.repositoryState.afterFinal,
    null
  );
});


// ========================================
// SECTION 06
// REPORTING, CLI AND OWNER AUTHORITY
// ========================================

import {
  formatVerificationReport,
} from "./verification-evidence.mjs";

function runFixtureCLI(fixture, args, input) {
  const environment = { ...process.env };

  delete environment.NODE_TEST_CONTEXT;

  const execution = spawnSync(
    process.execPath,
    [
      path.join(
        fixture.root,
        "scripts/unified-verification.mjs"
      ),
      ...args
    ],
    {
      cwd: fixture.root,
      encoding: "utf8",
      shell: false,
      env: environment,
      input,
      timeout: 120_000,
      maxBuffer: 32 * 1024 * 1024,
    }
  );

  assert.ifError(execution.error);
  assert.equal(execution.signal, null);

  return execution;
}

function fixtureVerifyArguments(
  fixture,
  pins,
  reportDirectory,
  manualEvidenceHash = null
) {
  return [
    "verify",
    fixture.directory,
    pins.authorizationHash,
    pins.planHash,
    pins.repositoryBaselineHash,
    pins.lintBaselineHash ?? "-",
    pins.receiptHash,
    manualEvidenceHash ?? "-",
    reportDirectory,
  ];
}

function fixtureManualInstructions(
  additionalChecks = []
) {
  return {
    ...documentationInstructions(),
    additionalChecks: [
      ...additionalChecks,
      "manual-verification",
    ],
    manualChecks: [
      {
        id: "FV-TEST-01",
        requirement: "Review authorized document",
        expected: "Approved content confirmed.",
      },
    ],
  };
}

// Evidence below is exclusively for a controlled
// test fixture, never actual project acceptance.
function fixtureManualEvidence(
  fixture,
  prepared,
  report
) {
  const actual = fs.readFileSync(
    path.join(fixture.root, "ui/README.md"),
    "utf8"
  );

  assert.equal(
    actual,
    "Original authorized document"
  );

  const manual = prepared.plan.manualChecks[0];

  return {
    version: 1,
    patch: prepared.plan.patch,
    authorizationHash:
      prepared.pins.authorizationHash,
    planHash:
      prepared.pins.planHash,
    repositoryStateHash:
      report.repositoryState.before.fingerprint,
    checks: [
      {
        id: manual.id,
        requirement: manual.requirement,
        expected: manual.expected,
        actual: "Approved content confirmed.",
        verifiedBy: "Controlled fixture test",
        evidence:
          "Verified fixture document content: " + actual,
        result: "PASS",
      },
    ],
  };
}

test("UVT-15: All mandatory inspections must pass before overall PASS", (t) => {
  const fixture = createFixture(t);

  installProtectionSuiteFixtures(fixture);

  const prepared = prepareCapture(
    fixture,
    fixtureManualInstructions([
      "protection-tests",
    ])
  );

  // First verify that missing manual evidence
  // prevents otherwise successful verification.
  const incomplete = verifyNestedFixturePatch(
    fixture.root,
    fixture.directory,
    prepared.pins
  );

  assertOutcome(incomplete, "BLOCKED");

  assert.equal(
    getCheck(
      incomplete,
      "protection-tests"
    ).status,
    "PASS"
  );

  assert.equal(
    getCheck(
      incomplete,
      "manual-verification"
    ).status,
    "BLOCKED"
  );

  const evidence = fixtureManualEvidence(
    fixture,
    prepared,
    incomplete
  );

  const manualEvidenceHash = writeFixtureRecord(
    fixture,
    "manual-evidence.json",
    evidence
  );

  const report = verifyNestedFixturePatch(
    fixture.root,
    fixture.directory,
    prepared.pins,
    manualEvidenceHash
  );

  assertOutcome(report, "PASS");

  for (const check of report.checks) {
    assert.equal(
      check.status,
      check.required
        ? "PASS"
        : "NOT REQUIRED",
      check.id
    );
  }

  for (const id of [
    "recordValidation",
    "finalRecordValidation",
    "executionIntegrity",
    "repositoryState",
  ]) {
    assert.equal(
      report[id].status,
      "PASS",
      id
    );
  }

  assert.equal(
    report.ownerAcceptance,
    "PENDING"
  );
});

for (const expected of [
  "PASS",
  "FAIL",
  "BLOCKED",
]) {
  test(`UVT-16: CLI reports and exit codes accurately represent ${expected}`, (t) => {
    const fixture = createFixture(t);
    const prepared = prepareCapture(fixture);

    let pins = { ...prepared.pins };

    if (expected === "FAIL") {
      fs.appendFileSync(
        path.join(fixture.root, "FREEZE.md"),
        "Unauthorized fixture modification"
      );
    }

    if (expected === "BLOCKED") {
      pins.authorizationHash = "0".repeat(64);
    }

    const reportDirectory = path.join(
      fixture.temporary,
      "reports"
    );

    fs.mkdirSync(reportDirectory);

    const execution = runFixtureCLI(
      fixture,
      fixtureVerifyArguments(
        fixture,
        pins,
        reportDirectory
      )
    );

    assert.equal(
      execution.status,
      expected === "PASS"
        ? 0
        : expected === "FAIL"
          ? 1
          : 2,
      execution.stderr
    );

    const json = fs.readFileSync(
      path.join(
        reportDirectory,
        "verification-report.json"
      ),
      "utf8"
    );

    const text = fs.readFileSync(
      path.join(
        reportDirectory,
        "verification-report.txt"
      ),
      "utf8"
    );

    const report = JSON.parse(json);

    assertOutcome(report, expected);

    assert.equal(
      text.trim(),
      formatVerificationReport(report).trim()
    );

    assert.match(
      execution.stdout,
      /STORED VERIFICATION REPORTS/
    );

    assert.ok(
      execution.stdout.includes(sha256(json))
    );

    assert.ok(
      execution.stdout.includes(sha256(text))
    );
  });
}

test("UVT-16: Existing reports cannot be overwritten", (t) => {
  const fixture = createFixture(t);
  const prepared = prepareCapture(fixture);

  const reportDirectory = path.join(
    fixture.temporary,
    "reports"
  );

  fs.mkdirSync(reportDirectory);

  const args = fixtureVerifyArguments(
    fixture,
    prepared.pins,
    reportDirectory
  );

  const first = runFixtureCLI(fixture, args);

  assert.equal(
    first.status,
    0,
    first.stderr
  );

  const filenames = [
    "verification-report.json",
    "verification-report.txt",
  ];

  const original = filenames.map(
    (name) => fs.readFileSync(
      path.join(reportDirectory, name)
    )
  );

  const second = runFixtureCLI(fixture, args);

  assert.equal(second.status, 2);

  assert.match(
    second.stderr,
    /Verification report storage unsuccessful/
  );

  for (let i = 0; i < filenames.length; i++) {
    assert.deepEqual(
      fs.readFileSync(
        path.join(
          reportDirectory,
          filenames[i]
        )
      ),
      original[i]
    );
  }
});

test("UVT-18: Arbitrary commands and execution overrides are rejected", (t) => {
  const fixture = createFixture(t);

  const authorizationHash = writeFixtureRecord(
    fixture,
    "authorization.json",
    documentationAuthorization()
  );

  const arbitraryCommand = runFixtureCLI(
    fixture,
    ["execute", "unapproved-command"]
  );

  assert.equal(arbitraryCommand.status, 2);

  const overrideInstructions = {
    ...documentationInstructions(),
    commands: [
      "unapproved-command",
    ],
  };

  const overriddenPlan = runFixtureCLI(
    fixture,
    [
      "plan",
      fixture.directory,
      authorizationHash,
    ],
    JSON.stringify(overrideInstructions)
  );

  assert.equal(overriddenPlan.status, 2);

  assert.equal(
    fs.existsSync(
      path.join(
        fixture.directory,
        "verification-plan.json"
      )
    ),
    false
  );

  assert.equal(
    fs.existsSync(
      path.join(
        fixture.directory,
        "capture-receipt.json"
      )
    ),
    false
  );
});

test("UVT-19: Manual evidence cannot grant owner acceptance", (t) => {
  const fixture = createFixture(t);

  const prepared = prepareCapture(
    fixture,
    fixtureManualInstructions()
  );

  const incomplete = verifyPatch(
    fixture.root,
    fixture.directory,
    prepared.pins
  );

  assertOutcome(incomplete, "BLOCKED");

  const evidence = fixtureManualEvidence(
    fixture,
    prepared,
    incomplete
  );

  // Attempt to exceed the permitted
  // authority of a verification record.
  evidence.ownerAcceptance = "APPROVED";

  const manualEvidenceHash = writeFixtureRecord(
    fixture,
    "manual-evidence.json",
    evidence
  );

  const report = verifyPatch(
    fixture.root,
    fixture.directory,
    prepared.pins,
    manualEvidenceHash
  );

  assertOutcome(report, "BLOCKED");

  assert.equal(
    getCheck(report, "manual-verification").status,
    "BLOCKED"
  );

  assert.equal(
    getCheck(
      report,
      "file-authorization-final"
    ).status,
    "PASS"
  );

  assert.equal(
    report.ownerAcceptance,
    "PENDING"
  );
});


// EX-02-P03-C01: GAP-07 acceptance tests.

import { test as c01Test } from "node:test";
import { strict as c01Assert } from "node:assert";
import {
  evaluateArchitectureReport as c01Evaluate
} from "./unified-verification.mjs";

const C01_AREAS = [
  "Commands",
  "Execution Plans",
  "Execute Handlers",
  "Scenario IDs",
  "Scenario Registry",
  "Scenario Previews",
  "Scenario Facts",
  "Completion Wiring",
  "Command Aliases",
  "Command Reachability",
  "Procedures",
  "Scenario Completeness",
  "Golden Path",
  "Wrong Order",
  "State Mutation",
  "Repeat Behavior",
  "Restart Reset",
  "Scenario Isolation",
  "Mode Integrity",
  "Playlist Integrity",
  "History Integrity",
  "Score Integrity",
  "Decision Coverage",
];

function c01ArchitectureReport(severity = null) {
  const errors = severity === "ERROR" ? 1 : 0;
  const warnings = severity === "WARNING" ? 1 : 0;
  const info = severity === "INFO" ? 1 : 0;

  return [
    "========================================",
    "ARCHITECTURE INTEGRITY REPORT",
    "========================================",
    "",
    "Checks Run: 23",
    "Errors: " + errors,
    "Warnings: " + warnings,
    "Info: " + info,
    "",
    "Overall: " + (errors ? "FAIL" : "PASS"),
    "",
    "AREAS",
    "----------------------------------------",
    ...C01_AREAS.map((area, index) =>
      area + ": " +
      (index === 0 && errors ? "FAIL" : "PASS") +
      " | Checks: 1 | Errors: " +
      (index === 0 ? errors : 0) +
      " | Warnings: " +
      (index === 0 ? warnings : 0)
    ),
    "",
    "FINDINGS",
    "----------------------------------------",
    ...(severity
      ? [
          "[" + severity + "] C01-TEST",
          "  Source: Controlled test fixture",
          "  Message: Controlled architecture finding",
        ]
      : ["No architecture findings."]),
  ].join("\n");
}

function c01ExpectBlocked(report, reason) {
  const result = c01Evaluate(report);

  c01Assert.equal(
    result.status,
    "BLOCKED",
    JSON.stringify(result)
  );

  if (reason) {
    c01Assert.match(result.reason, reason);
  }
}

c01Test("C01 AT-01: Valid architecture report passes", () => {
  const report = c01ArchitectureReport();

  c01Assert.equal(c01Evaluate(report).status, "PASS");

  c01Assert.equal(
    c01Evaluate(report.replace(/\n/g, "\r\n")).status,
    "PASS"
  );
});

c01Test("C01 AT-02: Warnings do not cause failure", () => {
  c01Assert.equal(
    c01Evaluate(c01ArchitectureReport("WARNING")).status,
    "PASS"
  );
});

c01Test("C01 AT-03: Informational findings are accepted", () => {
  c01Assert.equal(
    c01Evaluate(c01ArchitectureReport("INFO")).status,
    "PASS"
  );
});

c01Test("C01 AT-04: Valid architecture errors fail", () => {
  c01Assert.equal(
    c01Evaluate(c01ArchitectureReport("ERROR")).status,
    "FAIL"
  );
});

c01Test("C01 AT-05: Inconsistent check totals blocked", () => {
  c01ExpectBlocked(
    c01ArchitectureReport().replace(
      "Commands: PASS | Checks: 1",
      "Commands: PASS | Checks: 2"
    ),
    /check totals/i
  );
});

c01Test("C01 AT-06: Inconsistent error totals blocked", () => {
  c01ExpectBlocked(
    c01ArchitectureReport("ERROR").replace(
      "\nErrors: 1\n",
      "\nErrors: 2\n"
    ),
    /error totals/i
  );
});

c01Test("C01 AT-07: Inconsistent warning totals blocked", () => {
  c01ExpectBlocked(
    c01ArchitectureReport("WARNING").replace(
      "\nWarnings: 1\n",
      "\nWarnings: 2\n"
    ),
    /warning totals/i
  );
});

c01Test("C01 AT-08: Contradictory area status blocked", () => {
  c01ExpectBlocked(
    c01ArchitectureReport("ERROR").replace(
      "Commands: FAIL",
      "Commands: PASS"
    ),
    /area status/i
  );

  c01ExpectBlocked(
    c01ArchitectureReport().replace(
      "Commands: PASS",
      "Commands: FAIL"
    ),
    /area status/i
  );
});

c01Test("C01 AT-09: Contradictory overall status blocked", () => {
  c01ExpectBlocked(
    c01ArchitectureReport("ERROR").replace(
      "Overall: FAIL",
      "Overall: PASS"
    ),
    /overall architecture status/i
  );

  c01ExpectBlocked(
    c01ArchitectureReport().replace(
      "Overall: PASS",
      "Overall: FAIL"
    ),
    /overall architecture status/i
  );
});

for (const [id, severity] of [
  ["AT-10", "ERROR"],
  ["AT-11", "WARNING"],
  ["AT-12", "INFO"],
]) {
  c01Test(
    "C01 " + id + ": Inconsistent " + severity +
    " finding totals blocked",
    () => {
      const report = c01ArchitectureReport(severity);

      const inconsistent = report.replace(
        /\[(ERROR|WARNING|INFO)\] C01-TEST[\s\S]*$/,
        "No architecture findings."
      );

      c01ExpectBlocked(
        inconsistent,
        /findings disagree/i
      );
    }
  );
}

c01Test("C01 AT-13: Malformed reports blocked", () => {
  const valid = c01ArchitectureReport();

  const invalidReports = [
    valid.replace("\nFINDINGS\n", "\nMISSING\n"),
    valid.replace(
      "FINDINGS\n----------------------------------------",
      "FINDINGS\nINVALID"
    ),
    valid.replace(
      "No architecture findings.",
      "Unrecognized finding"
    ),
    valid + "\nFINDINGS\n----------------------------------------",
    c01ArchitectureReport("WARNING").replace(
      "  Message: Controlled architecture finding",
      ""
    ),
    valid.replace("Commands: PASS", "Unknown Area: PASS"),
    valid.replace("Commands: PASS", "Execution Plans: PASS"),
    valid.replace(
      "Commands: PASS | Checks: 1",
      "Commands: NOT CHECKED | Checks: 0"
    ),
    valid.replace(/^Commands:.*\n/m, ""),
  ];

  for (const report of invalidReports) {
    c01ExpectBlocked(report);
  }
});

c01Test("C01 AT-14: Internally inconsistent architecture report blocks unified verification", (t) => {
  const fixture = createFixture(t);
  const ui = path.join(fixture.root, "ui");

  fs.writeFileSync(
    path.join(ui, "package.json"),
    JSON.stringify({
      name: "at14-fixture",
      scripts: {
        build: "tsc -b && vite build",
      },
    }, null, 2),
    { flag: "wx" }
  );

  fs.writeFileSync(
    path.join(ui, "tsconfig.json"),
    JSON.stringify({ compilerOptions: { noEmit: true } }, null, 2),
    { flag: "wx" }
  );

  fs.writeFileSync(
    path.join(ui, "vite.config.ts"),
    "export default {};\n",
    { flag: "wx" }
  );

  const typescript = path.join(
    ui,
    "node_modules",
    "typescript",
    "bin",
    "tsc"
  );

  fs.mkdirSync(path.dirname(typescript), { recursive: true });

  fs.writeFileSync(
    typescript,
    `console.log("v5.9.3");\nprocess.exit(0);\n`,
    { flag: "wx" }
  );

  const contradictoryReport = [
    "========================================",
    "ARCHITECTURE INTEGRITY REPORT",
    "========================================",
    "",
    "Checks Run: 23",
    "Errors: 1",
    "Warnings: 0",
    "Info: 0",
    "",
    "Overall: FAIL",
    "",
    "AREAS",
    "----------------------------------------",
    ...C01_AREAS.map((area, index) =>
      area + ": " +
      (index < 2 ? "FAIL" : "PASS") +
      " | Checks: 1 | Errors: " +
      (index < 2 ? 1 : 0) +
      " | Warnings: 0"
    ),
    "",
    "FINDINGS",
    "----------------------------------------",
    "[ERROR] C14-TEST",
    "  Source: Controlled test fixture",
    "  Message: Contradictory architecture totals",
  ].join("\n");

  const vite = path.join(
    ui,
    "node_modules",
    "vite",
    "bin",
    "vite.js"
  );

  fs.mkdirSync(path.dirname(vite), { recursive: true });

  fs.writeFileSync(
    vite,
    `
const args = process.argv.slice(2);
if (args[0] === "build") {
  process.stdout.write(${JSON.stringify(contradictoryReport)});
  process.exit(0);
}
console.log("v5.0.0");
process.exit(0);
`,
    { flag: "wx" }
  );

  const prepared = prepareCapture(fixture, {
    classifications: ["PC-01"],
    additionalChecks: [
      "architecture-integrity",
      "production-build",
    ],
    manualChecks: [],
  });

  const report = verifyNestedFixturePatch(
    fixture.root,
    fixture.directory,
    prepared.pins
  );

  assertOutcome(report, "BLOCKED");

  assert.equal(
    getCheck(report, "architecture-integrity").status,
    "BLOCKED"
  );

  assert.match(
    getCheck(report, "architecture-integrity").details.reason,
    /error totals/i
  );

  assert.equal(
    getCheck(report, "production-build").status,
    "BLOCKED"
  );

  assert.equal(
    getCheck(report, "file-authorization-final").status,
    "PASS"
  );

  assert.equal(report.ownerAcceptance, "PENDING");
  assert.notEqual(report.overall, "PASS");
});
