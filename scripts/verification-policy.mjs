
const CLASSIFICATIONS = Object.freeze([
  "PC-01",
  "PC-02",
  "PC-03",
  "PC-04",
  "PC-05",
  "PC-06",
]);

export const CHECKS = Object.freeze([
  "file-authorization-initial",
  "dependency-readiness",
  "lint-regression",
  "scenario-tests",
  "presentation-tests",
  "protection-tests",
  "dependency-verification",
  "architecture-integrity",
  "production-build",
  "manual-verification",
  "file-authorization-final",
]);

const MATRIX = {
  "PC-01": [],
  "PC-02": ["presentation-tests"],
  "PC-03": ["scenario-tests"],
  "PC-04": ["scenario-tests"],
  "PC-05": ["protection-tests"],
  "PC-06": ["dependency-verification"],
};

const PROTECTION_FILES = new Set([
  "scripts/file-authorization.mjs",
  "scripts/file-authorization.test.mjs",
  "scripts/lint-regression.mjs",
  "scripts/lint-regression.test.mjs",
  "scripts/verification-policy.mjs",
  "scripts/verification-evidence.mjs",
  "scripts/unified-verification.mjs",
  "scripts/unified-verification.test.mjs",
]);

const CONFIG_FILES = new Set([
  ".gitignore",
  "ui/.gitignore",
  "package.json",
  "package-lock.json",
  "ui/package.json",
  "ui/package-lock.json",
  "ui/vercel.json",
  "ui/public/robots.txt",
  "ui/public/sitemap.xml",
]);

const PROTECTION_CONFIG_FILES = new Set([
  "ui/eslint.config.js",
  "ui/vite.config.ts",
  "ui/tsconfig.json",
  "ui/tsconfig.app.json",
  "ui/tsconfig.node.json",
]);

const DOCUMENTATION_FILES = new Set([
  "FREEZE.md",
  "src/core/Sealed.md",
  "ui/src/core/Sealed.md",
  "ui/README.md",
]);

const SCENARIO_FILES = new Set([
  "scenarios.ts",
  "scenarioRegistry.ts",
  "scenarioTree.ts",
  "scenarioGroups.ts",
  "scenarioValidation.ts",
  "scenarioDecisionRegistry.ts",
  "procedureCatalog.ts",
  "procedureDecisionRegistry.ts",
]);

function requireCondition(condition, message) {
  if (!condition) {
    throw new Error(message);
  }
}

function validatePath(path) {
  requireCondition(
    typeof path === "string" &&
      /^[A-Za-z0-9._/-]+$/.test(path) &&
      path.split("/").every(
        (part) => part !== "" && part !== "." && part !== ".."
      ),
    `Invalid repository path: ${path}`
  );
}

function validateList(values, allowed, label) {
  requireCondition(
    Array.isArray(values) &&
      values.every((value) => allowed.includes(value)) &&
      new Set(values).size === values.length,
    `Invalid or duplicate entries in ${label}.`
  );

  return new Set(values);
}

// Identify the system areas affected by an authorized file.
export function classifyPath(path) {
  validatePath(path);

  if (DOCUMENTATION_FILES.has(path)) {
    return ["PC-01"];
  }

  if (PROTECTION_FILES.has(path)) {
    return ["PC-05"];
  }

  if (PROTECTION_CONFIG_FILES.has(path)) {
    return ["PC-05", "PC-06"];
  }

  if (CONFIG_FILES.has(path)) {
    return ["PC-06"];
  }

  if (/^ui\/db\/migrations\/[^/]+\.sql$/.test(path)) {
    return ["PC-04", "PC-06"];
  }

  if (
    path.startsWith("ui/src/core/scenarioIntegrity/") &&
    path.endsWith(".ts")
  ) {
    return ["PC-04", "PC-05"];
  }

  if (
    path === "ui/src/core/scenarioIntegrity.ts" ||
    path === "ui/src/core/scenarioHealth.ts"
  ) {
    return ["PC-04", "PC-05"];
  }

  if (path === "ui/src/core/procedurePresentation.ts") {
    return ["PC-02", "PC-04"];
  }

  if (path === "ui/src/core/index.html") {
    return ["PC-02", "PC-04"];
  }

  if (/^(src|ui\/src)\/core\/[^/]+\.ts$/.test(path)) {
    const name = path.split("/").at(-1);

    if (name.endsWith("EducationalContent.ts")) {
      return ["PC-03"];
    }

    if (
      SCENARIO_FILES.has(name) ||
      name.endsWith("Scenario.test.ts")
    ) {
      return ["PC-03", "PC-04"];
    }

    return ["PC-04"];
  }

  if (
    path === "src/index.ts" ||
    path === "src/coldTest.ts"
  ) {
    return ["PC-04"];
  }

  if (
    path === "ui/src/App.tsx" ||
    path === "ui/src/main.tsx"
  ) {
    return ["PC-02", "PC-04"];
  }

  if (
    path === "ui/index.html" ||
    path === "ui/src/uiSystem.ts" ||
    path === "ui/src/useResponsive.ts" ||
    /^ui\/src\/[^/]+\.(tsx|css)$/.test(path) ||
    /^ui\/src\/(components|admin)\/.+\.(tsx|css)$/.test(path) ||
    /^ui\/src\/assets\/.+\.(png|svg|jpg|jpeg|webp)$/.test(path) ||
    /^ui\/public\/.+\.(png|svg|jpg|jpeg|webp|ico)$/.test(path)
  ) {
    return ["PC-02"];
  }

  if (
    path === "ui/src/appTypes.ts" ||
    /^ui\/src\/(history|playlists|profile|analytics)\/.+\.ts$/.test(path) ||
    /^ui\/(api|server|lib)\/.+\.ts$/.test(path)
  ) {
    return ["PC-04"];
  }

  throw new Error(
    `Unknown or unclassified repository path: ${path}`
  );
}

// Examine every authorized operation, including both sides
// of a rename.
function collectAuthorizedPaths(authorization) {
  requireCondition(
    authorization &&
      typeof authorization.patch === "string" &&
      authorization.patch.trim().length > 0 &&
      Array.isArray(authorization.operations) &&
      authorization.operations.length > 0,
    "Invalid patch authorization."
  );

  const paths = new Set();

  function addPath(path) {
    validatePath(path);

    requireCondition(
      !paths.has(path),
      `Duplicate authorized path: ${path}`
    );

    paths.add(path);
  }

  for (const operation of authorization.operations) {
    requireCondition(
      operation && typeof operation === "object",
      "Invalid authorized operation."
    );

    switch (operation.operation) {
      case "create":
      case "modify":
      case "delete":
        addPath(operation.path);
        break;

      case "rename":
        addPath(operation.from);
        addPath(operation.to);
        break;

      default:
        throw new Error("Unsupported authorized operation.");
    }
  }

  return [...paths];
}

// Determine mandatory verification requirements.
export function deriveVerificationRequirements(
  authorization,
  classifications,
  additionalChecks = []
) {
  const declared = validateList(
    classifications,
    CLASSIFICATIONS,
    "patch classifications"
  );

  requireCondition(
    declared.size > 0,
    "No patch classification established."
  );

  const additional = validateList(
    additionalChecks,
    CHECKS,
    "additional verification checks"
  );

  const paths = collectAuthorizedPaths(authorization);
  const detected = new Set();
  const manualRequirements = new Set();

  for (const path of paths) {
    for (const classification of classifyPath(path)) {
      detected.add(classification);
    }

    // Changes to the original root application require
    // explicit root-engine compatibility evidence.
    if (
      path.startsWith("src/") &&
      !DOCUMENTATION_FILES.has(path)
    ) {
      manualRequirements.add("FV-ROOT-ENGINE");
    }

    // Dependency declaration alignment alone cannot prove
    // that a complete installation will succeed.
    if (
      /^(ui\/)?package(-lock)?\.json$/.test(path)
    ) {
      manualRequirements.add("FV-DEPENDENCY-INSTALL");

      if (!path.startsWith("ui/")) {
        manualRequirements.add("FV-ROOT-ENGINE");
      }
    }
  }

  for (const classification of detected) {
    requireCondition(
      declared.has(classification),
      `Missing required patch classification: ${classification}`
    );
  }

  const required = new Set([
    "file-authorization-initial",
    "file-authorization-final",
  ]);

  for (const classification of declared) {
    if (classification !== "PC-01") {
      required.add("dependency-readiness");
      required.add("lint-regression");
      required.add("architecture-integrity");
      required.add("production-build");
      required.add("manual-verification");
    }

    for (const check of MATRIX[classification]) {
      required.add(check);
    }
  }

  // Enforce additional checks when affected system areas
  // create dependencies on other verification capabilities.
  for (const path of paths) {
    const classifications = classifyPath(path);

    if (
      classifications.includes("PC-04") &&
      path.startsWith("ui/src/core/")
    ) {
      required.add("presentation-tests");
    }

    if (
      path.startsWith("scripts/verification-") ||
      path.startsWith("scripts/unified-verification")
    ) {
      required.add("scenario-tests");
      required.add("presentation-tests");
      required.add("dependency-verification");
    }

    if (classifications.includes("PC-06")) {
      required.add("scenario-tests");
      required.add("presentation-tests");
      required.add("protection-tests");
    }
  }

  for (const check of additional) {
    required.add(check);
  }

  if (
    required.has("architecture-integrity") ||
    required.has("production-build")
  ) {
    required.add("architecture-integrity");
    required.add("production-build");
  }

  if (
    [
      "lint-regression",
      "scenario-tests",
      "presentation-tests",
      "protection-tests",
      "dependency-verification",
      "production-build",
    ].some((check) => required.has(check))
  ) {
    required.add("dependency-readiness");
  }

  if (manualRequirements.size > 0) {
    required.add("manual-verification");
  }

  return {
    classifications: CLASSIFICATIONS.filter(
      (classification) => declared.has(classification)
    ),
    detectedClassifications: CLASSIFICATIONS.filter(
      (classification) => detected.has(classification)
    ),
    requiredChecks: CHECKS.filter(
      (check) => required.has(check)
    ),
    notRequiredChecks: CHECKS.filter(
      (check) => !required.has(check)
    ),
    requiredManualIds: [...manualRequirements].sort(),
  };
}

// Ensure an approved verification plan retains every
// mandatory requirement.
export function validateVerificationPlan(
  authorization,
  plan
) {
  requireCondition(
    authorization &&
      plan &&
      plan.version === 1 &&
      plan.patch === authorization.patch &&
      typeof plan.authorizationHash === "string" &&
      /^[a-fA-F0-9]{64}$/.test(plan.authorizationHash),
    "Invalid verification plan or patch relationship."
  );

  requireCondition(
    Array.isArray(plan.additionalChecks),
    "Missing additional verification check declarations."
  );

  const policy = deriveVerificationRequirements(
    authorization,
    plan.classifications,
    plan.additionalChecks
  );

  const supplied = validateList(
    plan.requiredChecks,
    CHECKS,
    "required verification checks"
  );

  for (const check of policy.requiredChecks) {
    requireCondition(
      supplied.has(check),
      `Mandatory verification check omitted: ${check}`
    );
  }

  for (const check of supplied) {
    requireCondition(
      policy.requiredChecks.includes(check),
      `Undeclared additional verification check: ${check}`
    );
  }

  requireCondition(
    Array.isArray(plan.manualChecks),
    "Missing manual verification declarations."
  );

  const manualIds = new Set();

  for (const check of plan.manualChecks) {
    requireCondition(
      check &&
        typeof check.id === "string" &&
        check.id.trim().length > 0 &&
        typeof check.requirement === "string" &&
        check.requirement.trim().length > 0 &&
        typeof check.expected === "string" &&
        check.expected.trim().length > 0 &&
        !manualIds.has(check.id),
      "Invalid or duplicate manual verification requirement."
    );

    manualIds.add(check.id);
  }

  if (supplied.has("manual-verification")) {
    requireCondition(
      manualIds.size > 0,
      "Required manual verification has no defined checks."
    );
  } else {
    requireCondition(
      manualIds.size === 0,
      "Manual checks declared without manual verification."
    );
  }

  for (const id of policy.requiredManualIds) {
    requireCondition(
      manualIds.has(id),
      `Mandatory manual verification omitted: ${id}`
    );
  }

  return policy;
}
