
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

import {
  CHECKS,
} from "./verification-policy.mjs";

import {
  sha256,
  readPinnedRecord,
  loadPlanRecords,
  loadVerificationRecords,
  makeCaptureReceipt,
  verifyManualEvidence,
  writeNewRecord,
  createVerificationPlan,
  formatVerificationReport,
  writeVerificationReports,
} from "./verification-evidence.mjs";

const REPOSITORY_ROOT = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  ".."
);

const PROCESS_TIMEOUT = 600_000;
const MAX_OUTPUT = 32 * 1024 * 1024;

function requireCondition(condition, message) {
  if (!condition) {
    throw new Error(message);
  }
}

function normalizeHash(value) {
  requireCondition(
    typeof value === "string" &&
      /^[a-fA-F0-9]{64}$/.test(value),
    "Invalid independently supplied fingerprint."
  );

  return value.toLowerCase();
}

// Execute Node-based verification tools without
// accepting arbitrary shell commands.
function runNode(root, args, cwd = root) {
  const execution = spawnSync(
    process.execPath,
    args,
    {
      cwd,
      encoding: "utf8",
      shell: false,
      windowsHide: true,
      timeout: PROCESS_TIMEOUT,
      maxBuffer: MAX_OUTPUT,
    }
  );

  return {
    exitCode: execution.status,
    signal: execution.signal ?? null,
    error: execution.error?.message ?? null,
    stdout: execution.stdout ?? "",
    stderr: execution.stderr ?? "",
  };
}

function executionCompleted(execution) {
  return (
    execution.error === null &&
    execution.signal === null &&
    Number.isInteger(execution.exitCode)
  );
}

// Validate the approved records against
// independently retained fingerprints.
export function loadControllerRecords(
  root,
  directory,
  pins
) {
  const records = loadVerificationRecords(
    root,
    directory,
    pins
  );

  requireCondition(
    records.repositoryBaseline.digest ===
      normalizeHash(pins.repositoryBaselineHash),
    "Repository baseline fingerprint does not match the independent record."
  );

  if (records.lintBaseline) {
    requireCondition(
      records.lintBaseline.digest ===
        normalizeHash(pins.lintBaselineHash),
      "Lint baseline fingerprint does not match the independent record."
    );
  } else {
    requireCondition(
      pins.lintBaselineHash === null,
      "Unexpected lint baseline fingerprint."
    );
  }

  return records;
}

// Reuse the existing File Authorization Inspector.
export function checkFileAuthorization(records) {
  const execution = runNode(
    records.root,
    [
      path.join(
        records.root,
        "scripts",
        "file-authorization.mjs"
      ),
      "verify",
      path.join(
        records.directory,
        "authorization.json"
      ),
      records.authorizationHash,
      records.repositoryBaseline.path,
      records.repositoryBaseline.digest,
    ]
  );

  let status = "BLOCKED";

  if (executionCompleted(execution)) {
    if (
      execution.exitCode === 0 &&
      /^Violations: 0\r?$/m.test(
        execution.stdout
      ) &&
      execution.stdout.includes(
        "File authorization satisfied."
      )
    ) {
      status = "PASS";
    } else if (
      execution.exitCode === 1 &&
      /^Violations: [1-9][0-9]*\r?$/m.test(
        execution.stdout
      )
    ) {
      status = "FAIL";
    }
  }

  return {
    status,
    execution,
  };
}

// Determine which previously recorded or
// authorized paths must remain observable.
function collectProtectedPaths(records) {
  const paths = new Set(
    records.repositoryBaseline.content.files.map(
      (file) => file.path
    )
  );

  for (const operation of
    records.authorization.operations
  ) {
    if (operation.operation === "rename") {
      paths.add(operation.from);
      paths.add(operation.to);
    } else {
      paths.add(operation.path);
    }
  }

  return paths;
}

function repositoryPath(root, filename) {
  requireCondition(
    typeof filename === "string" &&
      filename.length > 0 &&
      !filename.includes("\\") &&
      !filename.includes("\0") &&
      !path.isAbsolute(filename) &&
      filename.split("/").every(
        (segment) =>
          segment !== "" &&
          segment !== "." &&
          segment !== ".."
      ),
    "Unsafe repository path."
  );

  const destination = path.resolve(
    root,
    filename
  );

  const relative = path.relative(
    root,
    destination
  );

  requireCondition(
    relative !== "" &&
      relative !== ".." &&
      !relative.startsWith(".." + path.sep) &&
      !path.isAbsolute(relative),
    "Repository path escaped its authorized location."
  );

  return destination;
}

function pathExists(filename) {
  try {
    fs.lstatSync(filename);
    return true;
  } catch (error) {
    if (error.code === "ENOENT") {
      return false;
    }

    throw error;
  }
}

// Refuse to trust a snapshot if an existing
// protected path was omitted from it.
function verifySnapshotCoverage(
  records,
  snapshot
) {
  const capturedPaths = new Set();

  for (const file of snapshot.files) {
    repositoryPath(records.root, file.path);

    requireCondition(
      !capturedPaths.has(file.path) &&
        typeof file.sha256 === "string" &&
        /^[a-f0-9]{64}$/.test(file.sha256),
      "Invalid or duplicate snapshot file record."
    );

    capturedPaths.add(file.path);
  }

  for (const filename of
    collectProtectedPaths(records)
  ) {
    const location = repositoryPath(
      records.root,
      filename
    );

    requireCondition(
      capturedPaths.has(filename) ||
        !pathExists(location),
      `Existing protected path omitted from snapshot: ${filename}`
    );
  }
}

// Obtain a current repository fingerprint
// through the existing inspector's capture command.
export function captureRepositoryState(records) {
  const temporaryDirectory = fs.mkdtempSync(
    path.join(records.directory, "state-")
  );

  const destination = path.join(
    temporaryDirectory,
    "repository-state.json"
  );

  try {
    const execution = runNode(
      records.root,
      [
        path.join(
          records.root,
          "scripts",
          "file-authorization.mjs"
        ),
        "capture",
        path.join(
          records.directory,
          "authorization.json"
        ),
        records.authorizationHash,
        destination,
      ]
    );

    requireCondition(
      executionCompleted(execution) &&
        execution.exitCode === 0 &&
        execution.stdout.includes(
          "BASELINE CAPTURED"
        ),
      "Current repository snapshot could not be captured."
    );

    const bytes = fs.readFileSync(destination);
    const fingerprint = sha256(bytes);

    const snapshot = JSON.parse(
      bytes.toString("utf8")
    );

    requireCondition(
      snapshot.version === 1 &&
        snapshot.root === records.root &&
        snapshot.patch === records.plan.patch &&
        snapshot.authorizationHash ===
          records.authorizationHash &&
        Array.isArray(snapshot.files),
      "Current snapshot does not match the approved patch."
    );

    requireCondition(
      execution.stdout.includes(
        `Baseline SHA-256: ${fingerprint}`
      ),
      "Snapshot fingerprint verification failed."
    );

    const baseline =
      records.repositoryBaseline.content;

    requireCondition(
      snapshot.branch === baseline.branch &&
        snapshot.commit === baseline.commit &&
        snapshot.index === baseline.index &&
        snapshot.indexFlags ===
          baseline.indexFlags,
      "Repository branch, commit or index changed."
    );

    verifySnapshotCoverage(
      records,
      snapshot
    );

    return {
      fingerprint,
      fileCount: snapshot.files.length,
    };
  } finally {
    fs.rmSync(temporaryDirectory, {
      recursive: true,
      force: true,
    });
  }
}

// Reuse the existing Lint Regression Inspector.
export function checkLintRegression(records) {
  if (
    !records.policy.requiredChecks.includes(
      "lint-regression"
    )
  ) {
    return {
      status: "NOT REQUIRED",
      execution: null,
    };
  }

  if (!records.lintBaseline) {
    return {
      status: "BLOCKED",
      execution: null,
      reason: "Required lint baseline is missing.",
    };
  }

  const execution = runNode(
    records.root,
    [
      path.join(
        records.root,
        "scripts",
        "lint-regression.mjs"
      ),
      "verify",
      path.join(
        records.directory,
        "authorization.json"
      ),
      records.authorizationHash,
      records.lintBaseline.path,
      records.lintBaseline.digest,
    ]
  );

  let status = "BLOCKED";

  if (executionCompleted(execution)) {
    if (
      execution.exitCode === 0 &&
      /^New or worsened diagnostics: 0\r?$/m.test(
        execution.stdout
      ) &&
      /^Uncertain diagnostics: 0\r?$/m.test(
        execution.stdout
      ) &&
      execution.stdout.includes(
        "No lint regressions."
      )
    ) {
      status = "PASS";
    } else if (
      execution.exitCode === 1 &&
      /^New or worsened diagnostics: [1-9][0-9]*\r?$/m.test(
        execution.stdout
      ) &&
      execution.stderr.includes(
        "Lint regression detected."
      )
    ) {
      status = "FAIL";
    }
  }

  return {
    status,
    execution,
  };
}

// Locate npm beside the installed Node executable.
function resolveNpmCli() {
  return path.join(
    path.dirname(process.execPath),
    "node_modules",
    "npm",
    "bin",
    "npm-cli.js"
  );
}

// Verify that a required tool exists and
// responds successfully to a version request.
function probeTool(root, name, executable, cwd) {
  try {
    if (executable) {
      requireCondition(
        fs.statSync(executable).isFile(),
        `Required executable unavailable: ${name}`
      );
    }

    const args = executable
      ? [executable, "--version"]
      : ["--version"];

    const execution = runNode(
      root,
      args,
      cwd
    );

    const output = execution.stdout.trim();

    const available =
      executionCompleted(execution) &&
      execution.exitCode === 0 &&
      /\bv?\d+\.\d+\.\d+\b/i.test(output);

    return {
      name,
      status: available ? "PASS" : "BLOCKED",
      version: available ? output : null,
      execution,
    };
  } catch (error) {
    return {
      name,
      status: "BLOCKED",
      reason: error.message,
      execution: null,
    };
  }
}

// Establish whether the tools required by
// the approved verification plan are ready.
export function checkDependencyReadiness(records) {
  const required = new Set(
    records.policy.requiredChecks
  );

  if (!required.has("dependency-readiness")) {
    return {
      status: "NOT REQUIRED",
      tools: [],
    };
  }

  const root = records.root;
  const ui = path.join(root, "ui");

  const tools = [
    {
      name: "Node.js",
      executable: null,
      cwd: root,
    },
    {
      name: "npm",
      executable: resolveNpmCli(),
      cwd: root,
    },
  ];

  if (required.has("lint-regression")) {
    tools.push({
      name: "ESLint",
      executable: path.join(
        ui,
        "node_modules",
        "eslint",
        "bin",
        "eslint.js"
      ),
      cwd: ui,
    });
  }

  if (
    required.has("scenario-tests") ||
    required.has("presentation-tests")
  ) {
    tools.push({
      name: "TSX",
      executable: path.join(
        root,
        "node_modules",
        "tsx",
        "dist",
        "cli.mjs"
      ),
      cwd: ui,
    });
  }

  if (
    required.has("production-build") ||
    required.has("architecture-integrity")
  ) {
    tools.push(
      {
        name: "TypeScript",
        executable: path.join(
          ui,
          "node_modules",
          "typescript",
          "bin",
          "tsc"
        ),
        cwd: ui,
      },
      {
        name: "Vite",
        executable: path.join(
          ui,
          "node_modules",
          "vite",
          "bin",
          "vite.js"
        ),
        cwd: ui,
      }
    );
  }

  const results = tools.map(
    (tool) => probeTool(
      root,
      tool.name,
      tool.executable,
      tool.cwd
    )
  );

  return {
    status: results.every(
      (tool) => tool.status === "PASS"
    )
      ? "PASS"
      : "BLOCKED",
    tools: results,
  };
}

// Dependency declaration categories that
// must agree between manifest and lockfile.
const DEPENDENCY_FIELDS = [
  "dependencies",
  "devDependencies",
  "optionalDependencies",
  "peerDependencies",
];

function readJsonObject(filename) {
  const content = JSON.parse(
    fs.readFileSync(filename, "utf8")
  );

  requireCondition(
    content !== null &&
      typeof content === "object" &&
      !Array.isArray(content),
    `Invalid JSON object: ${filename}`
  );

  return content;
}

// Normalize dependency declarations so
// property ordering does not affect comparison.
function normalizeDeclarations(record, field) {
  const declarations = Object.hasOwn(
    record,
    field
  )
    ? record[field]
    : {};

  requireCondition(
    declarations !== null &&
      typeof declarations === "object" &&
      !Array.isArray(declarations),
    `Invalid dependency declarations: ${field}`
  );

  const entries = Object.entries(declarations);

  requireCondition(
    entries.every(
      ([name, version]) =>
        name.trim().length > 0 &&
        typeof version === "string" &&
        version.trim().length > 0
    ),
    `Invalid dependency declaration: ${field}`
  );

  return entries.sort(
    ([a], [b]) => a.localeCompare(b)
  );
}

// Compare manifest declarations with
// the root package entry in its lockfile.
function inspectManifestConsistency(directory) {
  try {
    const manifest = readJsonObject(
      path.join(directory, "package.json")
    );

    const lockfile = readJsonObject(
      path.join(directory, "package-lock.json")
    );

    requireCondition(
      [2, 3].includes(lockfile.lockfileVersion),
      "Unsupported package lockfile version."
    );

    const lockedPackage = lockfile.packages?.[""];

    requireCondition(
      lockedPackage !== null &&
        typeof lockedPackage === "object" &&
        !Array.isArray(lockedPackage),
      "Missing root package entry in lockfile."
    );

    const fields = DEPENDENCY_FIELDS.map(
      (field) => {
        const declared = normalizeDeclarations(
          manifest,
          field
        );

        const locked = normalizeDeclarations(
          lockedPackage,
          field
        );

        const matches =
          JSON.stringify(declared) ===
          JSON.stringify(locked);

        return {
          field,
          status: matches ? "PASS" : "BLOCKED",
          declared,
          locked,
        };
      }
    );

    return {
      status: fields.every(
        (field) => field.status === "PASS"
      )
        ? "PASS"
        : "BLOCKED",
      fields,
    };
  } catch (error) {
    return {
      status: "BLOCKED",
      reason: error.message,
      fields: [],
    };
  }
}

// Inspect the complete installed dependency tree
// without installation, repair or network access.
function inspectInstalledDependencies(
  root,
  directory
) {
  const execution = runNode(
    root,
    [
      resolveNpmCli(),
      "ls",
      "--all",
      "--json",
      "--offline",
    ],
    directory
  );

  const warnings = [];
  const problems = [];

  try {
    requireCondition(
      executionCompleted(execution),
      "Dependency inspection could not complete."
    );

    const report = JSON.parse(
      execution.stdout
    );

    requireCondition(
      report !== null &&
        typeof report === "object" &&
        !Array.isArray(report),
      "Invalid npm dependency report."
    );

    const findings = Object.hasOwn(
      report,
      "problems"
    )
      ? report.problems
      : [];

    requireCondition(
      Array.isArray(findings) &&
        findings.every(
          (finding) =>
            typeof finding === "string" &&
            finding.trim().length > 0
        ),
      "Invalid npm dependency findings."
    );

    for (const finding of findings) {
      if (finding.startsWith("extraneous:")) {
        warnings.push(finding);
      } else {
        problems.push(finding);
      }
    }

    const passed =
      execution.exitCode === 0 &&
      problems.length === 0 &&
      !report.error;

    return {
      status: passed ? "PASS" : "BLOCKED",
      directEntries: Object.keys(
        report.dependencies ?? {}
      ).length,
      warnings,
      problems,
      execution,
    };
  } catch (error) {
    return {
      status: "BLOCKED",
      reason: error.message,
      warnings,
      problems,
      execution,
    };
  }
}

// Verify dependency consistency across
// both application environments.
export function checkDependencyVerification(
  records
) {
  if (
    !records.policy.requiredChecks.includes(
      "dependency-verification"
    )
  ) {
    return {
      status: "NOT REQUIRED",
      environments: [],
    };
  }

  const root = records.root;

  const environments = [
    {
      name: "ROOT",
      directory: root,
    },
    {
      name: "UI",
      directory: path.join(root, "ui"),
    },
  ].map((environment) => {
    const manifest = inspectManifestConsistency(
      environment.directory
    );

    const installed = inspectInstalledDependencies(
      root,
      environment.directory
    );

    return {
      ...environment,
      status:
        manifest.status === "PASS" &&
        installed.status === "PASS"
          ? "PASS"
          : "BLOCKED",
      manifest,
      installed,
    };
  });

  return {
    status: environments.every(
      (environment) =>
        environment.status === "PASS"
    )
      ? "PASS"
      : "BLOCKED",
    environments,
  };
}

// Established scenario and parser test files.
const SCENARIO_TEST_FILES = Object.freeze([
  "src/core/activeDirectoryLockoutScenario.test.ts",
  "src/core/activeNetworkConnectionsScenario.test.ts",
  "src/core/computerRunningSlowlyScenario.test.ts",
  "src/core/dhcpScenario.test.ts",
  "src/core/dnsLookupScenario.test.ts",
  "src/core/networkPrinterScenario.test.ts",
  "src/core/parse.test.ts",
  "src/core/tcpPortScenario.test.ts",
]);

function requireFile(filename) {
  requireCondition(
    fs.statSync(filename).isFile(),
    `Required file unavailable: ${filename}`
  );
}

// Execute an established TypeScript test
// using the existing UI TypeScript configuration.
function executeTypeScriptTest(root, filename) {
  try {
    const ui = path.join(root, "ui");

    const runner = path.join(
      root,
      "node_modules",
      "tsx",
      "dist",
      "cli.mjs"
    );

    const config = path.join(
      ui,
      "tsconfig.app.json"
    );

    const testFile = repositoryPath(
      ui,
      filename
    );

    requireFile(runner);
    requireFile(config);
    requireFile(testFile);

    const execution = runNode(
      root,
      [
        runner,
        "--tsconfig",
        config,
        testFile,
      ],
      ui
    );

    let status = "BLOCKED";

    if (executionCompleted(execution)) {
      if (execution.exitCode === 0) {
        status = "PASS";
      } else if (execution.exitCode === 1) {
        status = "FAIL";
      }
    }

    return {
      file: filename,
      status,
      execution,
    };
  } catch (error) {
    return {
      file: filename,
      status: "BLOCKED",
      reason: error.message,
      execution: null,
    };
  }
}

// Combine required test results without
// allowing incomplete testing to become PASS.
function summarizeTestResults(results) {
  if (
    results.some(
      (result) => result.status === "FAIL"
    )
  ) {
    return "FAIL";
  }

  if (
    results.length > 0 &&
    results.every(
      (result) => result.status === "PASS"
    )
  ) {
    return "PASS";
  }

  return "BLOCKED";
}

// Execute all established scenario tests
// when required by the verification policy.
export function checkScenarioTests(records) {
  if (
    !records.policy.requiredChecks.includes(
      "scenario-tests"
    )
  ) {
    return {
      status: "NOT REQUIRED",
      tests: [],
    };
  }

  const tests = SCENARIO_TEST_FILES.map(
    (filename) => executeTypeScriptTest(
      records.root,
      filename
    )
  );

  return {
    status: summarizeTestResults(tests),
    tests,
  };
}

// Established presentation test files.
const PRESENTATION_TEST_FILES = Object.freeze([
  "src/components/ProcedureResult.test.tsx",
]);

// Execute required presentation tests using
// the existing TypeScript execution mechanism.
export function checkPresentationTests(records) {
  if (
    !records.policy.requiredChecks.includes(
      "presentation-tests"
    )
  ) {
    return {
      status: "NOT REQUIRED",
      tests: [],
    };
  }

  const tests = PRESENTATION_TEST_FILES.map(
    (filename) => executeTypeScriptTest(
      records.root,
      filename
    )
  );

  return {
    status: summarizeTestResults(tests),
    tests,
  };
}

// Mandatory protection test suites.
const PROTECTION_TEST_FILES = Object.freeze([
  "scripts/file-authorization.test.mjs",
  "scripts/lint-regression.test.mjs",
  "scripts/unified-verification.test.mjs",
]);

// Read an individual count from the
// Node.js TAP test summary.
function readTestCount(output, name) {
  const expression = new RegExp(
    `^# ${name} (\\d+)\\r?$`,
    "gm"
  );

  const matches = [
    ...output.matchAll(expression)
  ];

  requireCondition(
    matches.length === 1,
    `Missing or ambiguous test summary: ${name}`
  );

  const count = Number(matches[0][1]);

  requireCondition(
    Number.isSafeInteger(count),
    `Invalid test count: ${name}`
  );

  return count;
}

// Interpret the native Node.js test report.
function parseProtectionTestSummary(output) {
  const summary = {
    tests: readTestCount(output, "tests"),
    passed: readTestCount(output, "pass"),
    failed: readTestCount(output, "fail"),
    cancelled: readTestCount(output, "cancelled"),
    skipped: readTestCount(output, "skipped"),
    todo: readTestCount(output, "todo"),
  };

  requireCondition(
    summary.tests > 0 &&
      summary.tests ===
        summary.passed +
        summary.failed +
        summary.cancelled +
        summary.skipped +
        summary.todo,
    "Incomplete or inconsistent protection test summary."
  );

  return summary;
}

// Execute one established protection test suite.
function executeProtectionTest(root, filename) {
  let execution = null;

  try {
    const testFile = repositoryPath(
      root,
      filename
    );

    requireFile(testFile);

    execution = runNode(
      root,
      [
        "--test",
        "--test-reporter=tap",
        testFile,
      ]
    );

    requireCondition(
      executionCompleted(execution),
      "Protection test execution did not complete."
    );

    const summary = parseProtectionTestSummary(
      execution.stdout
    );

    let status = "BLOCKED";

    if (
      execution.exitCode === 0 &&
      summary.passed === summary.tests &&
      summary.failed === 0 &&
      summary.cancelled === 0 &&
      summary.skipped === 0 &&
      summary.todo === 0
    ) {
      status = "PASS";
    } else if (
      execution.exitCode === 1 &&
      summary.failed > 0
    ) {
      status = "FAIL";
    }

    return {
      file: filename,
      status,
      summary,
      execution,
    };
  } catch (error) {
    return {
      file: filename,
      status: "BLOCKED",
      reason: error.message,
      summary: null,
      execution,
    };
  }
}

// Execute all required protection suites.
export function checkProtectionTests(records) {
  if (
    !records.policy.requiredChecks.includes(
      "protection-tests"
    )
  ) {
    return {
      status: "NOT REQUIRED",
      tests: [],
    };
  }

  const tests = PROTECTION_TEST_FILES.map(
    (filename) => executeProtectionTest(
      records.root,
      filename
    )
  );

  return {
    status: summarizeTestResults(tests),
    tests,
  };
}

// Established architecture integrity areas.
const ARCHITECTURE_AREAS = Object.freeze([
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
]);

// Read a required architecture report field.
function readArchitectureField(output, field) {
  const expression = new RegExp(
    `^${field}: (\\d+)\\r?$`,
    "gm"
  );

  const matches = [
    ...output.matchAll(expression)
  ];

  requireCondition(
    matches.length === 1,
    `Missing or ambiguous architecture field: ${field}`
  );

  const value = Number(matches[0][1]);

  requireCondition(
    Number.isSafeInteger(value),
    `Invalid architecture field: ${field}`
  );

  return value;
}

// Evaluate the existing architecture report
// without executing the architecture runner again.
export function evaluateArchitectureReport(output) {
  try {
    const clean = output.replace(
      /\x1b\[[0-?]*[ -/]*[@-~]/g,
      ""
    );

    const headers = [
      ...clean.matchAll(
        /^ARCHITECTURE INTEGRITY REPORT\r?$/gm
      )
    ];

    requireCondition(
      headers.length === 1,
      "Missing or ambiguous architecture report."
    );

    const report = clean.slice(
      headers[0].index
    );

    const checkedCount = readArchitectureField(
      report,
      "Checks Run"
    );

    const errorCount = readArchitectureField(
      report,
      "Errors"
    );

    const warningCount = readArchitectureField(
      report,
      "Warnings"
    );

    const infoCount = readArchitectureField(
      report,
      "Info"
    );

    const overallMatches = [
      ...report.matchAll(
        /^Overall: (PASS|FAIL)\r?$/gm
      )
    ];

    requireCondition(
      overallMatches.length === 1,
      "Missing or ambiguous architecture result."
    );

    requireCondition(
      checkedCount === ARCHITECTURE_AREAS.length,
      "Unexpected architecture check count."
    );

    const areaMatches = [
      ...report.matchAll(
        /^(.+): (PASS|FAIL|NOT CHECKED) \| Checks: (\d+) \| Errors: (\d+) \| Warnings: (\d+)\r?$/gm
      )
    ];

    requireCondition(
      areaMatches.length === ARCHITECTURE_AREAS.length,
      "Incomplete architecture area coverage."
    );

    const areas = areaMatches.map(
      (match) => ({
        name: match[1],
        status: match[2],
        checks: Number(match[3]),
        errors: Number(match[4]),
        warnings: Number(match[5]),
      })
    );

    requireCondition(
      new Set(
        areas.map((area) => area.name)
      ).size === ARCHITECTURE_AREAS.length &&
        ARCHITECTURE_AREAS.every(
          (name) => areas.some(
            (area) => area.name === name
          )
        ),
      "Unexpected or duplicate architecture areas."
    );

    requireCondition(
      areas.every(
        (area) =>
          Number.isSafeInteger(area.checks) &&
          Number.isSafeInteger(area.errors) &&
          Number.isSafeInteger(area.warnings) &&
          area.checks > 0 &&
          area.status !== "NOT CHECKED"
      ),
      "One or more architecture areas were not checked."
    );

    const overall = overallMatches[0][1];

    // GAP-07: Reconcile architecture report totals.
    const totals = areas.reduce(
      (sum, area) => ({
        checks: sum.checks + area.checks,
        errors: sum.errors + area.errors,
        warnings: sum.warnings + area.warnings,
      }),
      { checks: 0, errors: 0, warnings: 0 }
    );

    requireCondition(
      totals.checks === checkedCount,
      "Architecture check totals are inconsistent."
    );

    requireCondition(
      totals.errors === errorCount,
      "Architecture error totals are inconsistent."
    );

    requireCondition(
      totals.warnings === warningCount,
      "Architecture warning totals are inconsistent."
    );

    requireCondition(
      areas.every(
        (area) =>
          area.status ===
          (area.errors === 0 ? "PASS" : "FAIL")
      ),
      "Architecture area status contradicts its error count."
    );

    requireCondition(
      overall === (errorCount === 0 ? "PASS" : "FAIL"),
      "Overall architecture status contradicts the reported errors."
    );

    // Reconcile detailed findings with the summary.
    const findingsHeaders = [
      ...report.matchAll(/^FINDINGS\r?$/gm),
    ];

    requireCondition(
      findingsHeaders.length === 1 &&
        findingsHeaders[0].index >
          areaMatches.at(-1).index,
      "Missing, misplaced or ambiguous architecture findings section."
    );

    const findingLines = report
      .slice(findingsHeaders[0].index)
      .split(/\r?\n/);

    requireCondition(
      findingLines[1] ===
        "----------------------------------------",
      "Malformed architecture findings section."
    );

    const severityTotals = {
      ERROR: 0,
      WARNING: 0,
      INFO: 0,
    };

    let cursor = 2;

    if (
      findingLines[cursor] ===
      "No architecture findings."
    ) {
      cursor++;
    } else {
      while (cursor < findingLines.length) {
        const heading =
          /^\[(ERROR|WARNING|INFO)\] \S.*$/.exec(
            findingLines[cursor]
          );

        if (!heading) break;

        severityTotals[heading[1]]++;
        cursor++;

        const details = [];

        while (
          cursor < findingLines.length &&
          findingLines[cursor].startsWith("  ")
        ) {
          details.push(findingLines[cursor]);
          cursor++;
        }

        requireCondition(
          details.some(
            (line) => /^  Source: \S/.test(line)
          ) &&
          details.some(
            (line) => /^  Message: \S/.test(line)
          ),
          "Incomplete architecture finding details."
        );

        while (
          cursor < findingLines.length &&
          findingLines[cursor].trim() === ""
        ) {
          cursor++;
        }
      }

      requireCondition(
        Object.values(severityTotals).some(
          (count) => count > 0
        ),
        "Missing or malformed architecture findings."
      );
    }

    requireCondition(
      !findingLines.slice(cursor).some(
        (line) =>
          /^\[[A-Z]+\](?:\s|$)/.test(line) ||
          line === "No architecture findings."
      ),
      "Unexpected or malformed additional architecture findings."
    );

    requireCondition(
      severityTotals.ERROR === errorCount &&
        severityTotals.WARNING === warningCount &&
        severityTotals.INFO === infoCount,
      "Detailed architecture findings disagree with summary totals."
    );


    const allAreasPassed = areas.every(
      (area) =>
        area.status === "PASS" &&
        area.errors === 0
    );

    let status = "BLOCKED";

    if (
      overall === "PASS" &&
      errorCount === 0 &&
      allAreasPassed
    ) {
      status = "PASS";
    } else if (
      overall === "FAIL" &&
      (
        errorCount > 0 ||
        areas.some(
          (area) => area.status === "FAIL"
        )
      )
    ) {
      status = "FAIL";
    }

    return {
      status,
      checkedCount,
      errorCount,
      warningCount,
      infoCount,
      areas,
    };
  } catch (error) {
    return {
      status: "BLOCKED",
      reason: error.message,
    };
  }
}

function evaluateBuildExecution(execution) {
  if (!executionCompleted(execution)) {
    return "BLOCKED";
  }

  if (execution.exitCode === 0) {
    return "PASS";
  }

  if (
    execution.exitCode === 1 ||
    execution.exitCode === 2
  ) {
    return "FAIL";
  }

  return "BLOCKED";
}

// Execute the existing compilation and build
// sequence while reporting architecture separately.
export function checkArchitectureAndBuild(records) {
  const required = new Set(
    records.policy.requiredChecks
  );

  const architectureRequired =
    required.has("architecture-integrity");

  const buildRequired =
    required.has("production-build");

  if (!architectureRequired && !buildRequired) {
    return {
      architecture: {
        status: "NOT REQUIRED",
      },
      productionBuild: {
        status: "NOT REQUIRED",
      },
    };
  }

  let compilation = null;
  let build = null;

  try {
    requireCondition(
      architectureRequired && buildRequired,
      "Architecture and production build requirements must remain paired."
    );

    const root = records.root;
    const ui = path.join(root, "ui");

    const manifest = readJsonObject(
      path.join(ui, "package.json")
    );

    requireCondition(
      manifest.scripts?.build ===
        "tsc -b && vite build",
      "Existing production build instructions changed."
    );

    const compiler = path.join(
      ui,
      "node_modules",
      "typescript",
      "bin",
      "tsc"
    );

    const vite = path.join(
      ui,
      "node_modules",
      "vite",
      "bin",
      "vite.js"
    );

    requireFile(compiler);
    requireFile(vite);

    requireFile(
      path.join(ui, "tsconfig.json")
    );

    requireFile(
      path.join(ui, "vite.config.ts")
    );

    // Preserve the existing TypeScript stage.
    compilation = runNode(
      root,
      [compiler, "-b"],
      ui
    );

    const compilationStatus =
      evaluateBuildExecution(compilation);

    if (compilationStatus !== "PASS") {
      return {
        architecture: {
          status: "BLOCKED",
          reason:
            "Production build did not reach architecture verification.",
        },
        productionBuild: {
          status: compilationStatus,
          compilation,
          build: null,
          reason:
            "TypeScript compilation did not succeed.",
        },
      };
    }

    // Preserve the existing Vite build stage.
    // The architecture plugin executes here.
    build = runNode(
      root,
      [vite, "build"],
      ui
    );

    const buildStatus =
      evaluateBuildExecution(build);

    const architecture =
      executionCompleted(build)
        ? evaluateArchitectureReport(
            build.stdout
          )
        : {
            status: "BLOCKED",
            reason:
              "Architecture execution could not be verified.",
          };

    let productionStatus = "BLOCKED";

    if (buildStatus === "FAIL") {
      productionStatus = "FAIL";
    } else if (
      buildStatus === "PASS" &&
      architecture.status === "PASS"
    ) {
      productionStatus = "PASS";
    }

    return {
      architecture,
      productionBuild: {
        status: productionStatus,
        compilation,
        build,
      },
    };
  } catch (error) {
    return {
      architecture: {
        status: "BLOCKED",
        reason: error.message,
      },
      productionBuild: {
        status: "BLOCKED",
        reason: error.message,
        compilation,
        build,
      },
    };
  }
}

// Initialize a complete verification record.
// No inspection receives PASS by default.
function createVerificationResult() {
  return {
    version: 1,
    patch: null,
    fingerprints: null,

    recordValidation: {
      status: "NOT RUN",
    },

    finalRecordValidation: {
      status: "NOT RUN",
    },

    executionIntegrity: {
      status: "NOT RUN",
    },

    repositoryState: {
      status: "NOT RUN",
      before: null,
      beforeManual: null,
      after: null,
      afterFinal: null,
      reasons: [],
    },

    checks: CHECKS.map((id) => ({
      id,
      required: null,
      status: "NOT RUN",
      details: null,
    })),

    overall: "BLOCKED",
    exitCode: 2,
    ownerAcceptance: "PENDING",
  };
}

// Establish required and non-required checks
// using the independently validated policy.
function initializeRequiredChecks(report, records) {
  const required = new Set(
    records.policy.requiredChecks
  );

  for (const check of report.checks) {
    check.required = required.has(check.id);

    check.status = check.required
      ? "NOT RUN"
      : "NOT REQUIRED";
  }
}

function getVerificationCheck(report, id) {
  const check = report.checks.find(
    (item) => item.id === id
  );

  requireCondition(
    check,
    `Unknown verification check: ${id}`
  );

  return check;
}

// Record a result without allowing an invalid
// response to become a successful inspection.
function recordCheckResult(report, id, result) {
  const check = getVerificationCheck(
    report,
    id
  );

  if (
    !result ||
    !["PASS", "FAIL", "BLOCKED"].includes(
      result.status
    )
  ) {
    check.status = "BLOCKED";

    check.details = {
      reason:
        "Unexpected or invalid verification result.",
      received: result ?? null,
    };

    return check.status;
  }

  check.status = result.status;
  check.details = result;

  return check.status;
}

// Execute a required inspection and contain
// unexpected execution errors.
function performRequiredCheck(
  report,
  id,
  operation
) {
  const check = getVerificationCheck(
    report,
    id
  );

  if (check.required !== true) {
    return check.status;
  }

  try {
    return recordCheckResult(
      report,
      id,
      operation()
    );
  } catch (error) {
    return recordCheckResult(
      report,
      id,
      {
        status: "BLOCKED",
        reason: error.message,
      }
    );
  }
}

// Preserve the strongest repository-state finding.
function recordStateProblem(
  report,
  status,
  reason
) {
  if (
    report.repositoryState.status !== "FAIL"
  ) {
    report.repositoryState.status = status;
  }

  report.repositoryState.reasons.push(
    reason
  );
}

// Determine the overall result.
// A confirmed failure takes precedence.
// PASS requires every mandatory inspection.
function finishVerification(report) {
  const integrityResults = [
    report.recordValidation.status,
    report.finalRecordValidation.status,
    report.executionIntegrity.status,
    report.repositoryState.status,
  ];

  const failed =
    integrityResults.includes("FAIL") ||
    report.checks.some(
      (check) => check.status === "FAIL"
    );

  const complete =
    integrityResults.every(
      (status) => status === "PASS"
    ) &&
    report.checks.every(
      (check) =>
        (
          check.required === true &&
          check.status === "PASS"
        ) ||
        (
          check.required === false &&
          check.status === "NOT REQUIRED"
        )
    );

  report.overall = failed
    ? "FAIL"
    : complete
      ? "PASS"
      : "BLOCKED";

  report.exitCode =
    report.overall === "PASS"
      ? 0
      : report.overall === "FAIL"
        ? 1
        : 2;

  return report;
}

// Coordinate the approved verification sequence.
// Verification does not constitute owner acceptance.
export function verifyPatch(
  root,
  directory,
  pins,
  manualEvidenceHash = null
) {
  const report = createVerificationResult();

  let records;

  // Stage 1: Validate all approved records.
  try {
    records = loadControllerRecords(
      root,
      directory,
      pins
    );

    report.patch = records.plan.patch;

    report.fingerprints = {
      authorizationHash:
        records.authorizationHash,
      planHash:
        records.planHash,
      repositoryBaselineHash:
        records.repositoryBaseline.digest,
      lintBaselineHash:
        records.lintBaseline?.digest ?? null,
      receiptHash:
        records.receiptHash,
    };

    initializeRequiredChecks(
      report,
      records
    );

    report.recordValidation = {
      status: "PASS",
    };
  } catch (error) {
    report.recordValidation = {
      status: "BLOCKED",
      reason: error.message,
    };

    report.finalRecordValidation = {
      status: "BLOCKED",
      reason:
        "Initial protection records could not be validated.",
    };

    recordCheckResult(
      report,
      "file-authorization-final",
      {
        status: "BLOCKED",
        reason:
          "Final inspection cannot safely execute without valid protection records.",
      }
    );

    return finishVerification(report);
  }

  try {
    // Stage 2: Mandatory initial file inspection.
    const initial = performRequiredCheck(
      report,
      "file-authorization-initial",
      () => checkFileAuthorization(records)
    );

    if (initial === "PASS") {
      // Stage 3: Identify the repository state
      // that will undergo verification.
      report.repositoryState.before =
        captureRepositoryState(records);

      // Stage 4: Establish tool readiness.
      const readiness = performRequiredCheck(
        report,
        "dependency-readiness",
        () => checkDependencyReadiness(records)
      );

      const toolsReady =
        readiness === "PASS" ||
        readiness === "NOT REQUIRED";

      // Stage 5: Perform required automated checks.
      if (toolsReady) {
        performRequiredCheck(
          report,
          "lint-regression",
          () => checkLintRegression(records)
        );

        performRequiredCheck(
          report,
          "scenario-tests",
          () => checkScenarioTests(records)
        );

        performRequiredCheck(
          report,
          "presentation-tests",
          () => checkPresentationTests(records)
        );

        performRequiredCheck(
          report,
          "protection-tests",
          () => checkProtectionTests(records)
        );

        performRequiredCheck(
          report,
          "dependency-verification",
          () => checkDependencyVerification(records)
        );

        const architectureRequired =
          getVerificationCheck(
            report,
            "architecture-integrity"
          ).required;

        const buildRequired =
          getVerificationCheck(
            report,
            "production-build"
          ).required;

        if (
          architectureRequired ||
          buildRequired
        ) {
          try {
            const combined =
              checkArchitectureAndBuild(records);

            recordCheckResult(
              report,
              "architecture-integrity",
              combined.architecture
            );

            recordCheckResult(
              report,
              "production-build",
              combined.productionBuild
            );
          } catch (error) {
            for (const id of [
              "architecture-integrity",
              "production-build",
            ]) {
              recordCheckResult(
                report,
                id,
                {
                  status: "BLOCKED",
                  reason: error.message,
                }
              );
            }
          }
        }
      }

      // Stage 6: Verify that automated testing
      // did not change the inspected repository.
      report.repositoryState.beforeManual =
        captureRepositoryState(records);

      if (
        report.repositoryState.before.fingerprint !==
        report.repositoryState.beforeManual.fingerprint
      ) {
        recordStateProblem(
          report,
          "FAIL",
          "Repository state changed during automated verification."
        );
      } else {
        report.repositoryState.status = "PASS";

        // Stage 7: Validate evidence against
        // the repository state actually tested.
        performRequiredCheck(
          report,
          "manual-verification",
          () => verifyManualEvidence(
            records,
            report.repositoryState.before.fingerprint,
            manualEvidenceHash
          )
        );
      }

      report.executionIntegrity = {
        status: "PASS",
      };
    } else {
      report.executionIntegrity = {
        status: "BLOCKED",
        reason:
          "Initial file authorization did not pass. Downstream verification stopped.",
      };
    }
  } catch (error) {
    report.executionIntegrity = {
      status: "BLOCKED",
      reason: error.message,
    };

    recordStateProblem(
      report,
      "BLOCKED",
      "Verification sequence could not complete."
    );
  } finally {
    // Stage 8: Final verification is mandatory.
    // Revalidate protected records before reuse.
    let finalRecords = null;

    try {
      finalRecords = loadControllerRecords(
        root,
        directory,
        pins
      );

      report.finalRecordValidation = {
        status: "PASS",
      };
    } catch (error) {
      report.finalRecordValidation = {
        status: "BLOCKED",
        reason: error.message,
      };

      recordCheckResult(
        report,
        "file-authorization-final",
        {
          status: "BLOCKED",
          reason:
            "Protection records failed final validation.",
        }
      );
    }

    if (finalRecords) {
      // Capture the final repository state
      // before the mandatory file inspection.
      if (report.repositoryState.before) {
        try {
          report.repositoryState.after =
            captureRepositoryState(
              finalRecords
            );

          if (
            report.repositoryState.before.fingerprint !==
            report.repositoryState.after.fingerprint
          ) {
            recordStateProblem(
              report,
              "FAIL",
              "Repository state changed during verification."
            );
          }
        } catch (error) {
          recordStateProblem(
            report,
            "BLOCKED",
            error.message
          );
        }
      }

      // Execute the final inspection even when
      // other required inspections have failed.

      const finalInspection = performRequiredCheck(
        report,
        "file-authorization-final",
        () => checkFileAuthorization(
          finalRecords
        )
      );

      // Confirm that repository state remains
      // unchanged after successful final inspection.
      if (
        finalInspection === "PASS" &&
        report.repositoryState.before
      ) {
        try {
          report.repositoryState.afterFinal =
            captureRepositoryState(finalRecords);

          if (
            report.repositoryState.before.fingerprint !==
            report.repositoryState.afterFinal.fingerprint
          ) {
            recordStateProblem(
              report,
              "FAIL",
              "Repository state changed during final file authorization."
            );
          }
        } catch (error) {
          recordStateProblem(
            report,
            "BLOCKED",
            error.message
          );
        }
      }

    }
  }

  // Stage 9: Determine the combined outcome.
  return finishVerification(report);
}

function requireAbsentCaptureRecords(directory) {
  for (const name of [
    "repository-baseline.json",
    "lint-baseline.json",
    "capture-receipt.json",
  ]) {
    const destination = path.join(
      directory,
      name
    );

    let exists = false;

    try {
      fs.lstatSync(destination);
      exists = true;
    } catch (error) {
      if (error.code !== "ENOENT") {
        throw error;
      }
    }

    requireCondition(
      !exists,
      `Capture record already exists: ${name}`
    );
  }
}

// Execute an existing baseline inspector and
// independently verify its reported fingerprint.
function captureBaseline(
  records,
  type,
  directory = records.directory
) {
  requireCondition(
    ["repository", "lint"].includes(type),
    "Unrecognized baseline type."
  );

  const repository = type === "repository";

  const inspector = repository
    ? "file-authorization.mjs"
    : "lint-regression.mjs";

  const name = repository
    ? "repository-baseline.json"
    : "lint-baseline.json";

  const marker = repository
    ? "BASELINE CAPTURED"
    : "LINT BASELINE CAPTURED";

  const execution = runNode(
    records.root,
    [
      path.join(
        records.root,
        "scripts",
        inspector
      ),
      "capture",
      path.join(
        records.directory,
        "authorization.json"
      ),
      records.authorizationHash,
      path.join(directory, name),
    ]
  );

  requireCondition(
    executionCompleted(execution) &&
      execution.exitCode === 0 &&
      execution.stdout
        .split(/\r?\n/)
        .includes(marker),
    `Baseline capture unsuccessful: ${name}\n${
      execution.error ??
      execution.stderr ??
      "Unknown execution error."
    }`
  );

  const matches = [
    ...execution.stdout.matchAll(
      /^Baseline SHA-256: ([a-fA-F0-9]{64})\r?$/gm
    ),
  ];

  requireCondition(
    matches.length === 1,
    `Missing or ambiguous baseline fingerprint: ${name}`
  );

  return readPinnedRecord(
    records.root,
    directory,
    name,
    matches[0][1]
  );
}

// Coordinate baseline capture using the approved
// authorization and independently retained plan.
export function capturePatchBaselines(
  root,
  directory,
  pins
) {
  const records = loadPlanRecords(
    root,
    directory,
    pins
  );

  requireAbsentCaptureRecords(
    records.directory
  );

  // Repository capture is always mandatory.
  const repositoryBaseline = captureBaseline(
    records,
    "repository"
  );

  // Capture lint only when required by policy.
  let lintBaseline = null;

  if (
    records.policy.requiredChecks.includes(
      "lint-regression"
    )
  ) {
    lintBaseline = captureBaseline(
      records,
      "lint"
    );
  }

  // Confirm that repository state did not change
  // between baseline capture operations.
  const temporary = fs.mkdtempSync(
    path.join(
      records.directory,
      "capture-check-"
    )
  );

  try {
    const confirmation = captureBaseline(
      records,
      "repository",
      temporary
    );

    requireCondition(
      confirmation.digest ===
        repositoryBaseline.digest,
      "Repository state changed during baseline capture."
    );
  } finally {
    fs.rmSync(temporary, {
      recursive: true,
      force: true,
    });
  }

  // Establish the independently retainable
  // baseline fingerprints.
  const capturePins = {
    authorizationHash:
      records.authorizationHash,
    planHash:
      records.planHash,
    repositoryBaselineHash:
      repositoryBaseline.digest,
    lintBaselineHash:
      lintBaseline?.digest ?? null,
  };

  // Revalidate the approved records and baselines
  // before creating the capture receipt.
  const receipt = makeCaptureReceipt(
    records.root,
    records.directory,
    capturePins
  );

  const stored = writeNewRecord(
    records.root,
    records.directory,
    "capture-receipt.json",
    receipt
  );

  const completedPins = {
    ...capturePins,
    receiptHash: stored.digest,
  };

  // Confirm that the complete protection record
  // chain can be independently validated.
  loadControllerRecords(
    records.root,
    records.directory,
    completedPins
  );

  return {
    patch: records.plan.patch,
    receipt,
    path: stored.path,
    pins: completedPins,
  };
}
function commandUsage() {
  return [
    "Unified Verification Controller",
    "",
    "Usage:",
    "",
    "plan <recordsDirectory> <authorizationHash>",
    "  Supply planning instructions as JSON through standard input.",
    "",
    "capture <recordsDirectory> <authorizationHash> <planHash>",
    "",
    "verify <recordsDirectory> <authorizationHash> <planHash>",
    "       <repositoryBaselineHash> <lintBaselineHash|->",
    "       <receiptHash> <manualEvidenceHash|-> <reportDirectory>",
    "",
    "Use - when an optional fingerprint is not applicable.",
    "",
    "Exit codes:",
    "  0 = PASS or successful command completion",
    "  1 = FAIL",
    "  2 = BLOCKED",
  ].join("\n");
}

function printFingerprints(pins) {
  for (const [name, value] of Object.entries(pins)) {
    console.log(`${name}: ${value ?? "NOT REQUIRED"}`);
  }
}

// Route only explicitly supported commands.
function main() {
  const [command, ...args] = process.argv.slice(2);

  if (command === "plan") {
    requireCondition(
      args.length === 2,
      commandUsage()
    );

    const [
      directory,
      authorizationHash,
    ] = args;

    const instructions = JSON.parse(
      fs.readFileSync(0, "utf8")
    );

    const result = createVerificationPlan(
      REPOSITORY_ROOT,
      directory,
      authorizationHash,
      instructions
    );

    console.log("PLAN CREATED");
    console.log(`Patch: ${result.plan.patch}`);
    console.log(`Plan: ${result.path}`);

    console.log("");
    console.log("Mandatory verification requirements:");

    for (const check of result.plan.requiredChecks) {
      console.log(`  ${check}`);
    }

    console.log("");
    printFingerprints({
      authorizationHash:
        result.plan.authorizationHash,
      planHash: result.digest,
    });

    return 0;
  }

  if (command === "capture") {
    requireCondition(
      args.length === 3,
      commandUsage()
    );

    const [
      directory,
      authorizationHash,
      planHash,
    ] = args;

    const result = capturePatchBaselines(
      REPOSITORY_ROOT,
      directory,
      {
        authorizationHash,
        planHash,
      }
    );

    console.log("CAPTURE COMPLETE");
    console.log(`Patch: ${result.patch}`);
    console.log(`Receipt: ${result.path}`);

    console.log("");
    printFingerprints(result.pins);

    console.log("");
    console.log(
      "Retain these fingerprints independently."
    );

    return 0;
  }

  if (command === "verify") {
    requireCondition(
      args.length === 8,
      commandUsage()
    );

    const [
      directory,
      authorizationHash,
      planHash,
      repositoryBaselineHash,
      lintBaselineHash,
      receiptHash,
      manualEvidenceHash,
      reportDirectory,
    ] = args;

    const report = verifyPatch(
      REPOSITORY_ROOT,
      directory,
      {
        authorizationHash,
        planHash,
        repositoryBaselineHash,
        lintBaselineHash:
          lintBaselineHash === "-"
            ? null
            : lintBaselineHash,
        receiptHash,
      },
      manualEvidenceHash === "-"
        ? null
        : manualEvidenceHash
    );

    let stored;

    try {
      stored = writeVerificationReports(
        REPOSITORY_ROOT,
        reportDirectory,
        report
      );
    } catch (error) {
      console.error(
        `BLOCKED: Verification report storage unsuccessful. ${error.message}`
      );

      console.error(
        `Underlying verification result: ${report.overall}`
      );

      console.error(
        "Complete report storage was not confirmed."
      );

      // Preserve a confirmed verification failure.
      return report.overall === "FAIL" ? 1 : 2;
    }

    console.log(formatVerificationReport(report));

    console.log("STORED VERIFICATION REPORTS");
    console.log("----------------------------------------");

    console.log(`JSON report: ${stored.json.path}`);
    console.log(`JSON SHA-256: ${stored.json.digest}`);

    console.log(`Text report: ${stored.text.path}`);
    console.log(`Text SHA-256: ${stored.text.digest}`);

    return report.exitCode;
  }

  if (
    ["help", "--help", "-h"].includes(command) &&
    args.length === 0
  ) {
    console.log(commandUsage());
    return 0;
  }

  throw new Error(
    `Unrecognized or incomplete command.\n\n${commandUsage()}`
  );
}

// Execute the command interface only when this
// module is launched directly, not when imported.
function isDirectExecution() {
  if (!process.argv[1]) {
    return false;
  }

  try {
    return (
      fs.realpathSync(process.argv[1]) ===
      fs.realpathSync(
        fileURLToPath(import.meta.url)
      )
    );
  } catch {
    return false;
  }
}

if (isDirectExecution()) {
  try {
    process.exitCode = main();
  } catch (error) {
    console.error(`BLOCKED: ${error.message}`);
    process.exitCode = 2;
  }
}

