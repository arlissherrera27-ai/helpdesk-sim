
import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import {
  deriveVerificationRequirements,
  validateVerificationPlan,
} from "./verification-policy.mjs";

const RECORD_NAMES = new Set([
  "authorization.json",
  "verification-plan.json",
  "repository-baseline.json",
  "lint-baseline.json",
  "capture-receipt.json",
  "manual-evidence.json",
  "verification-report.json",
]);

function requireCondition(condition, message) {
  if (!condition) {
    throw new Error(message);
  }
}

function isRecord(value) {
  return (
    value !== null &&
    typeof value === "object" &&
    !Array.isArray(value)
  );
}

function hasText(value) {
  return (
    typeof value === "string" &&
    value.trim().length > 0
  );
}

function validateKeys(
  record,
  required,
  optional = []
) {
  requireCondition(
    isRecord(record),
    "Invalid record structure."
  );

  const allowed = new Set([
    ...required,
    ...optional,
  ]);

  for (const key of required) {
    requireCondition(
      Object.hasOwn(record, key),
      `Missing required record field: ${key}`
    );
  }

  for (const key of Object.keys(record)) {
    requireCondition(
      allowed.has(key),
      `Unrecognized record field: ${key}`
    );
  }
}

export function sha256(value) {
  return createHash("sha256")
    .update(value)
    .digest("hex");
}

function normalizeHash(value) {
  requireCondition(
    typeof value === "string" &&
      /^[a-fA-F0-9]{64}$/.test(value),
    "Invalid SHA-256 fingerprint."
  );

  return value.toLowerCase();
}

function isInside(parent, candidate) {
  const relative = path.relative(
    parent,
    candidate
  );

  return (
    relative === "" ||
    (
      relative !== ".." &&
      !relative.startsWith(
        ".." + path.sep
      ) &&
      !path.isAbsolute(relative)
    )
  );
}

// Verification records must remain outside
// the application repository.
export function resolveExternalDirectory(
  root,
  directory
) {
  const repository = fs.realpathSync(root);
  const external = fs.realpathSync(directory);

  requireCondition(
    fs.statSync(repository).isDirectory() &&
      fs.statSync(external).isDirectory(),
    "Invalid repository or evidence directory."
  );

  requireCondition(
    !isInside(repository, external),
    "Verification records must remain outside the repository."
  );

  return {
    root: repository,
    directory: external,
  };
}

// Read a record using an independently
// supplied expected fingerprint.
export function readPinnedRecord(
  root,
  directory,
  name,
  expectedHash
) {
  requireCondition(
    RECORD_NAMES.has(name),
    `Unrecognized verification record: ${name}`
  );

  const locations = resolveExternalDirectory(
    root,
    directory
  );

  const expected = normalizeHash(expectedHash);

  const filename = path.join(
    locations.directory,
    name
  );

  const stat = fs.lstatSync(filename);

  requireCondition(
    stat.isFile() &&
      !stat.isSymbolicLink(),
    `Invalid verification record file: ${name}`
  );

  const actualPath = fs.realpathSync(filename);

  requireCondition(
    !isInside(locations.root, actualPath) &&
      path.relative(
        locations.directory,
        path.dirname(actualPath)
      ) === "",
    `Unsafe verification record location: ${name}`
  );

  const bytes = fs.readFileSync(actualPath);
  const digest = sha256(bytes);

  requireCondition(
    digest === expected,
    `Fingerprint mismatch: ${name}`
  );

  const content = JSON.parse(
    new TextDecoder(
      "utf-8",
      { fatal: true }
    ).decode(bytes)
  );

  requireCondition(
    isRecord(content),
    `Invalid JSON record: ${name}`
  );

  return {
    content,
    digest,
    path: actualPath,
  };
}

// Create a new external record without
// replacing an existing one.
export function writeNewRecord(
  root,
  directory,
  name,
  content
) {
  requireCondition(
    [
      "verification-plan.json",
      "capture-receipt.json",
      "verification-report.json",
    ].includes(name),
    `Record creation not permitted: ${name}`
  );

  requireCondition(
    isRecord(content),
    "Invalid record content."
  );

  const locations = resolveExternalDirectory(
    root,
    directory
  );

  const destination = path.join(
    locations.directory,
    name
  );

  const data = JSON.stringify(
    content,
    null,
    2
  );

  fs.writeFileSync(destination, data, {
    encoding: "utf8",
    flag: "wx",
  });

  return {
    path: destination,
    digest: sha256(data),
  };
}

function validateAuthorization(record) {
  validateKeys(
    record,
    ["patch", "operations"],
    ["lintCoverage"]
  );

  requireCondition(
    hasText(record.patch) &&
      Array.isArray(record.operations) &&
      record.operations.length > 0,
    "Invalid authorization record."
  );

  for (const operation of record.operations) {
    requireCondition(
      isRecord(operation),
      "Invalid authorized operation."
    );

    if (operation.operation === "rename") {
      validateKeys(
        operation,
        ["operation", "from", "to"]
      );
    } else {
      requireCondition(
        [
          "create",
          "modify",
          "delete",
        ].includes(operation.operation),
        "Unsupported authorized operation."
      );

      validateKeys(
        operation,
        ["operation", "path"]
      );
    }
  }

  if (Object.hasOwn(record, "lintCoverage")) {
    validateKeys(
      record.lintCoverage,
      ["added", "removed"]
    );

    for (const key of ["added", "removed"]) {
      const values = record.lintCoverage[key];

      requireCondition(
        Array.isArray(values) &&
          values.every(hasText) &&
          new Set(values).size === values.length,
        `Invalid lint coverage declaration: ${key}`
      );
    }
  }
}

function validatePlanStructure(plan) {
  validateKeys(plan, [
    "version",
    "patch",
    "authorizationHash",
    "classifications",
    "additionalChecks",
    "requiredChecks",
    "manualChecks",
  ]);

  requireCondition(
    Array.isArray(plan.manualChecks),
    "Invalid manual verification declarations."
  );

  for (const check of plan.manualChecks) {
    validateKeys(check, [
      "id",
      "requirement",
      "expected",
    ]);
  }
}

// Load and connect the approved authorization
// and verification plan.
export function loadPlanRecords(
  root,
  directory,
  pins
) {
  const locations = resolveExternalDirectory(
    root,
    directory
  );

  const authorization = readPinnedRecord(
    locations.root,
    locations.directory,
    "authorization.json",
    pins.authorizationHash
  );

  const plan = readPinnedRecord(
    locations.root,
    locations.directory,
    "verification-plan.json",
    pins.planHash
  );

  validateAuthorization(
    authorization.content
  );

  validatePlanStructure(
    plan.content
  );

  requireCondition(
    normalizeHash(
      plan.content.authorizationHash
    ) === authorization.digest,
    "Verification plan does not match authorization fingerprint."
  );

  const policy = validateVerificationPlan(
    authorization.content,
    plan.content
  );

  return {
    ...locations,
    authorization: authorization.content,
    plan: plan.content,
    authorizationHash: authorization.digest,
    planHash: plan.digest,
    policy,
  };
}

function validateBaselineLink(
  baseline,
  records,
  name
) {
  requireCondition(
    baseline.version === 1 &&
      baseline.root === records.root &&
      baseline.patch === records.plan.patch &&
      normalizeHash(
        baseline.authorizationHash
      ) === records.authorizationHash &&
      Array.isArray(baseline.files),
    `Baseline does not match patch or repository: ${name}`
  );
}

function loadBaselines(records, pins) {
  const repositoryBaseline = readPinnedRecord(
    records.root,
    records.directory,
    "repository-baseline.json",
    pins.repositoryBaselineHash
  );

  validateBaselineLink(
    repositoryBaseline.content,
    records,
    "repository-baseline.json"
  );

  let lintBaseline = null;

  if (
    records.policy.requiredChecks.includes(
      "lint-regression"
    )
  ) {
    lintBaseline = readPinnedRecord(
      records.root,
      records.directory,
      "lint-baseline.json",
      pins.lintBaselineHash
    );

    validateBaselineLink(
      lintBaseline.content,
      records,
      "lint-baseline.json"
    );

    requireCondition(
      hasText(
        lintBaseline.content.eslintVersion
      ),
      "Missing baseline ESLint version."
    );
  } else {
    requireCondition(
      pins.lintBaselineHash === null,
      "Unexpected lint baseline declaration."
    );
  }

  return {
    repositoryBaseline,
    lintBaseline,
  };
}

// Construct a receipt that links the approved
// instructions to the captured baselines.
export function makeCaptureReceipt(
  root,
  directory,
  pins
) {
  const records = loadPlanRecords(
    root,
    directory,
    pins
  );

  const baselines = loadBaselines(
    records,
    pins
  );

  return {
    version: 1,
    patch: records.plan.patch,
    authorizationHash:
      records.authorizationHash,
    planHash:
      records.planHash,
    repositoryBaselineHash:
      baselines.repositoryBaseline.digest,
    lintBaselineHash:
      baselines.lintBaseline?.digest ?? null,
  };
}

// Validate all linked records before allowing
// downstream verification.
export function loadVerificationRecords(
  root,
  directory,
  pins
) {
  const records = loadPlanRecords(
    root,
    directory,
    pins
  );

  const receipt = readPinnedRecord(
    records.root,
    records.directory,
    "capture-receipt.json",
    pins.receiptHash
  );

  validateKeys(receipt.content, [
    "version",
    "patch",
    "authorizationHash",
    "planHash",
    "repositoryBaselineHash",
    "lintBaselineHash",
  ]);

  requireCondition(
    receipt.content.version === 1 &&
      receipt.content.patch ===
        records.plan.patch &&
      normalizeHash(
        receipt.content.authorizationHash
      ) === records.authorizationHash &&
      normalizeHash(
        receipt.content.planHash
      ) === records.planHash,
    "Capture receipt does not match approved instructions."
  );

  const baselines = loadBaselines(
    records,
    receipt.content
  );

  return {
    ...records,
    ...baselines,
    receipt: receipt.content,
    receiptHash: receipt.digest,
  };
}

function blockedManualChecks(
  requirements,
  reason
) {
  return {
    status: "BLOCKED",
    checks: requirements.map(
      (requirement) => ({
        id: requirement.id,
        result: "BLOCKED",
        reason,
      })
    ),
  };
}

// Validate human verification evidence.
// The state fingerprint must represent the
// actual repository condition being tested.
export function verifyManualEvidence(
  records,
  repositoryStateHash,
  evidenceHash
) {
  const requirements =
    records.plan.manualChecks;

  if (
    !records.policy.requiredChecks.includes(
      "manual-verification"
    )
  ) {
    return {
      status: "NOT REQUIRED",
      checks: [],
    };
  }

  try {
    const stateHash = normalizeHash(
      repositoryStateHash
    );

    const evidence = readPinnedRecord(
      records.root,
      records.directory,
      "manual-evidence.json",
      evidenceHash
    ).content;

    validateKeys(evidence, [
      "version",
      "patch",
      "authorizationHash",
      "planHash",
      "repositoryStateHash",
      "checks",
    ]);

    requireCondition(
      evidence.version === 1 &&
        evidence.patch === records.plan.patch &&
        normalizeHash(
          evidence.authorizationHash
        ) === records.authorizationHash &&
        normalizeHash(
          evidence.planHash
        ) === records.planHash &&
        normalizeHash(
          evidence.repositoryStateHash
        ) === stateHash &&
        Array.isArray(evidence.checks),
      "Manual evidence does not match the approved patch or tested repository state."
    );

    const expected = new Map(
      requirements.map(
        (item) => [item.id, item]
      )
    );

    const supplied = new Map();

    for (const check of evidence.checks) {
      requireCondition(
        isRecord(check) &&
          expected.has(check.id) &&
          !supplied.has(check.id),
        "Unexpected or duplicate manual verification evidence."
      );

      supplied.set(check.id, check);
    }

    const results = [];

    for (const requirement of requirements) {
      try {
        const check = supplied.get(
          requirement.id
        );

        requireCondition(
          check,
          "Required manual evidence is missing."
        );

        validateKeys(check, [
          "id",
          "requirement",
          "expected",
          "actual",
          "verifiedBy",
          "evidence",
          "result",
        ]);

        requireCondition(
          check.requirement ===
            requirement.requirement &&
            check.expected ===
              requirement.expected &&
            hasText(check.actual) &&
            hasText(check.verifiedBy) &&
            hasText(check.evidence) &&
            [
              "PASS",
              "FAIL",
              "BLOCKED",
            ].includes(check.result),
          "Incomplete or inconsistent manual verification evidence."
        );

        results.push({
          ...check,
          reason:
            "Manual result supplied by verifier.",
        });
      } catch (error) {
        results.push({
          id: requirement.id,
          result: "BLOCKED",
          reason: error.message,
        });
      }
    }

    const status = results.some(
      (item) => item.result === "FAIL"
    )
      ? "FAIL"
      : results.every(
          (item) => item.result === "PASS"
        )
        ? "PASS"
        : "BLOCKED";

    return {
      status,
      checks: results,
    };
  } catch (error) {
    return blockedManualChecks(
      requirements,
      error.message
    );
  }
}

export function formatVerificationReport(report) {
  const lines = [];

  function addStatus(label, result) {
    lines.push(
      `${label}: ${result?.status ?? "NOT RUN"}`
    );

    if (result?.reason) {
      lines.push(`  Reason: ${result.reason}`);
    }
  }

  lines.push("========================================");
  lines.push("UNIFIED VERIFICATION REPORT");
  lines.push("========================================");
  lines.push("");

  lines.push(`Patch: ${report.patch ?? "UNKNOWN"}`);
  lines.push(`Overall: ${report.overall}`);
  lines.push(`Exit code: ${report.exitCode}`);
  lines.push(`Owner acceptance: ${report.ownerAcceptance}`);
  lines.push("");

  lines.push("VERIFICATION INTEGRITY");
  lines.push("----------------------------------------");

  addStatus(
    "Initial record validation",
    report.recordValidation
  );

  addStatus(
    "Final record validation",
    report.finalRecordValidation
  );

  addStatus(
    "Execution integrity",
    report.executionIntegrity
  );

  addStatus(
    "Repository state integrity",
    report.repositoryState
  );

  for (const reason of report.repositoryState.reasons) {
    lines.push(`  Finding: ${reason}`);
  }

  lines.push("");
  lines.push("VERIFICATION REQUIREMENTS");
  lines.push("----------------------------------------");

  for (const check of report.checks) {
    const requirement =
      check.required === true
        ? "REQUIRED"
        : check.required === false
          ? "NOT REQUIRED"
          : "UNDETERMINED";

    lines.push(
      `${check.id}: ${check.status} | ${requirement}`
    );

    if (check.details?.reason) {
      lines.push(`  Reason: ${check.details.reason}`);
    }
  }

  lines.push("");
  lines.push("VERIFICATION SUMMARY");
  lines.push("----------------------------------------");

  for (const status of [
    "PASS",
    "FAIL",
    "BLOCKED",
    "NOT RUN",
    "NOT REQUIRED",
  ]) {
    const count = report.checks.filter(
      (check) => check.status === status
    ).length;

    lines.push(`${status}: ${count}`);
  }

  lines.push(`Total checks: ${report.checks.length}`);

  lines.push("");
  lines.push("PROTECTION RECORD FINGERPRINTS");
  lines.push("----------------------------------------");

  for (const field of [
    "authorizationHash",
    "planHash",
    "repositoryBaselineHash",
    "lintBaselineHash",
    "receiptHash",
  ]) {
    lines.push(
      `${field}: ${report.fingerprints?.[field] ?? "UNAVAILABLE"}`
    );
  }

  lines.push("");
  lines.push("REPOSITORY STATE FINGERPRINTS");
  lines.push("----------------------------------------");

  for (const stage of [
    "before",
    "beforeManual",
    "after",
    "afterFinal",
  ]) {
    lines.push(
      `${stage}: ${
        report.repositoryState[stage]?.fingerprint ??
        "UNAVAILABLE"
      }`
    );
  }

  lines.push("");
  lines.push("FINAL DETERMINATION");
  lines.push("----------------------------------------");
  lines.push(`Verification result: ${report.overall}`);
  lines.push(`Verification exit code: ${report.exitCode}`);
  lines.push(`Owner acceptance: ${report.ownerAcceptance}`);
  lines.push("");
  lines.push(
    "Verification does not constitute owner acceptance."
  );
  lines.push(
    "Detailed inspection evidence is retained in the JSON report."
  );
  lines.push("");

  return lines.join("\n");
}

export function writeVerificationReports(
  root,
  directory,
  report
) {
  requireCondition(
    isRecord(report),
    "Invalid verification report."
  );

  const locations = resolveExternalDirectory(
    root,
    directory
  );

  const jsonName = "verification-report.json";
  const textName = "verification-report.txt";

  // Prevent creation if either report already exists.
  for (const name of [jsonName, textName]) {
    const destination = path.join(
      locations.directory,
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
      `Verification report already exists: ${name}`
    );
  }

  // Prepare the human-readable report before writing.
  const text = formatVerificationReport(report);

  // Reuse the existing protected JSON writer.
  const jsonRecord = writeNewRecord(
    locations.root,
    locations.directory,
    jsonName,
    report
  );

  // Create the text report without allowing overwrites.
  const textDestination = path.join(
    locations.directory,
    textName
  );

  fs.writeFileSync(textDestination, text, {
    encoding: "utf8",
    flag: "wx",
  });

  return {
    json: jsonRecord,
    text: {
      path: textDestination,
      digest: sha256(text),
    },
  };
}

export function createVerificationPlan(
  root,
  directory,
  authorizationHash,
  instructions
) {
  const locations = resolveExternalDirectory(
    root,
    directory
  );

  // Load the independently approved authorization.
  const authorization = readPinnedRecord(
    locations.root,
    locations.directory,
    "authorization.json",
    authorizationHash
  );

  validateAuthorization(
    authorization.content
  );

  // Accept only recognized planning instructions.
  validateKeys(instructions, [
    "classifications",
    "additionalChecks",
    "manualChecks",
  ]);

  requireCondition(
    Array.isArray(instructions.classifications) &&
      Array.isArray(instructions.additionalChecks) &&
      Array.isArray(instructions.manualChecks),
    "Invalid verification planning instructions."
  );

  // Planning must precede baseline capture.
  for (const name of [
    "repository-baseline.json",
    "lint-baseline.json",
    "capture-receipt.json",
  ]) {
    const destination = path.join(
      locations.directory,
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
      `Planning cannot follow baseline capture: ${name}`
    );
  }

  // Derive mandatory requirements from policy.
  const requirements =
    deriveVerificationRequirements(
      authorization.content,
      instructions.classifications,
      instructions.additionalChecks
    );

  const plan = {
    version: 1,
    patch: authorization.content.patch,
    authorizationHash: authorization.digest,

    classifications:
      instructions.classifications,

    additionalChecks:
      instructions.additionalChecks,

    requiredChecks:
      requirements.requiredChecks,

    manualChecks:
      instructions.manualChecks,
  };

  // Independently validate the completed plan.
  validatePlanStructure(plan);

  validateVerificationPlan(
    authorization.content,
    plan
  );

  // Preserve the approved requirements externally.
  const stored = writeNewRecord(
    locations.root,
    locations.directory,
    "verification-plan.json",
    plan
  );

  return {
    plan,
    path: stored.path,
    digest: stored.digest,
  };
}
