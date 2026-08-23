import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import Ajv2020 from "ajv/dist/2020.js";
import {
  compareTier1CandidateBaseline,
  renderTier1CandidateBaseline
} from "./generate-tier1-baseline.mjs";
import { verifyTier1Candidate } from "./verify-tier1-candidate.mjs";

const scriptPath = fileURLToPath(import.meta.url);
const scriptDir = path.dirname(scriptPath);
const defaultRootDir = path.resolve(scriptDir, "..");
const requiredCheckIds = Array.from(
  { length: 10 },
  (_, index) => `D${index + 1}`
);

async function exists(target) {
  try {
    await fs.access(target);
    return true;
  } catch {
    return false;
  }
}

async function readJson(target) {
  return JSON.parse(await fs.readFile(target, "utf8"));
}

function isRfc3339DateTime(value) {
  if (value === null) return true;
  if (
    !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/.test(
      value
    )
  ) {
    return false;
  }
  return !Number.isNaN(Date.parse(value));
}

function sameJson(left, right) {
  return JSON.stringify(left) === JSON.stringify(right);
}

function blocker(code, detail, evidencePaths = []) {
  return {
    code,
    detail,
    evidencePaths
  };
}

export async function inspectGateDReadiness(
  rootDir = defaultRootDir,
  { verifyCandidate = verifyTier1Candidate } = {}
) {
  const fromRoot = (...segments) => path.join(rootDir, ...segments);
  const checklistPath = fromRoot(
    "contracts",
    "baselines",
    "gate-d-freeze-checklist.json"
  );
  const schemaPath = fromRoot(
    "contracts",
    "schemas",
    "baseline",
    "gate-d-freeze-checklist.schema.json"
  );
  const manifestPath = fromRoot("contracts", "contract-manifest.json");
  const baselinePath = fromRoot(
    "contracts",
    "baselines",
    "m0a09-candidate-baseline.json"
  );
  const bindingsManifestPath = fromRoot(
    "contracts",
    "generated",
    "bindings-manifest.json"
  );

  const [checklist, schema, manifest, baseline, bindingsManifest] =
    await Promise.all([
      readJson(checklistPath),
      readJson(schemaPath),
      readJson(manifestPath),
      readJson(baselinePath),
      readJson(bindingsManifestPath)
    ]);

  const ajv = new Ajv2020({
    allErrors: true,
    allowUnionTypes: true,
    strict: false
  });
  ajv.addFormat("date-time", isRfc3339DateTime);
  const validate = ajv.compile(schema);
  if (!validate(checklist)) {
    throw new Error(
      `Gate D freeze checklist failed Schema validation:\n${ajv.errorsText(
        validate.errors,
        { separator: "\n" }
      )}`
    );
  }

  const actualCheckIds = checklist.checks.map((check) => check.id);
  const actualCheckIdSet = new Set(actualCheckIds);
  if (
    actualCheckIdSet.size !== requiredCheckIds.length ||
    !requiredCheckIds.every((checkId) => actualCheckIdSet.has(checkId))
  ) {
    throw new Error(
      `Gate D freeze checklist must contain D1-D10 exactly once; received ${actualCheckIds.join(
        ", "
      )}.`
    );
  }

  const renderedBaseline = await renderTier1CandidateBaseline(rootDir);
  const blockers = [];
  let candidateVerification = null;
  try {
    candidateVerification = await verifyCandidate(rootDir, { emit: false });
    if (
      !candidateVerification ||
      candidateVerification.status !== "PASSED_CANDIDATE_SLICE"
    ) {
      blockers.push(
        blocker(
          "TIER1_CANDIDATE_SEMANTICS_FAILED",
          `Candidate verifier returned ${JSON.stringify(
            candidateVerification
          )}; expected PASSED_CANDIDATE_SLICE.`,
          ["scripts/verify-tier1-candidate.mjs"]
        )
      );
    }
  } catch (error) {
    blockers.push(
      blocker(
        "TIER1_CANDIDATE_SEMANTICS_FAILED",
        error instanceof Error ? error.message : String(error),
        ["scripts/verify-tier1-candidate.mjs"]
      )
    );
  }

  const baselineComparison = compareTier1CandidateBaseline({
    candidateBaseline: baseline,
    renderedBaseline,
    contractFrozen:
      manifest.lifecycle === "FROZEN" &&
      manifest.frozen === true &&
      manifest.gateDPassed === true
  });
  if (!baselineComparison.matches) {
    blockers.push(
      blocker(
        "CANDIDATE_BASELINE_DRIFT",
        baselineComparison.mode === "FROZEN_CONTRACT_GROUPS"
          ? `Frozen candidate groups drifted: ${
              baselineComparison.driftedGroups.join(", ") ||
              baselineComparison.reason
            }.`
          : "The candidate baseline does not match the current source set.",
        [checklist.candidateBaseline.path]
      )
    );
  }
  if (checklist.candidateBaseline.baselineDigest !== baseline.baselineDigest) {
    blockers.push(
      blocker(
        "CANDIDATE_BASELINE_DIGEST_MISMATCH",
        "The freeze checklist baseline digest does not match the generated candidate baseline.",
        [checklist.candidateBaseline.path]
      )
    );
  }
  if (checklist.candidateBaseline.sourceDigest !== bindingsManifest.sourceDigest) {
    blockers.push(
      blocker(
        "CONTRACT_SOURCE_DIGEST_MISMATCH",
        "The freeze checklist source digest does not match the generated bindings manifest.",
        ["contracts/generated/bindings-manifest.json"]
      )
    );
  }

  const manifestFields = ["lifecycle", "frozen", "gateDPassed"];
  for (const field of manifestFields) {
    if (checklist[field] !== manifest[field]) {
      blockers.push(
        blocker(
          "MANIFEST_CHECKLIST_STATE_MISMATCH",
          `The checklist ${field} value does not match the contract manifest.`,
          [
            "contracts/contract-manifest.json",
            "contracts/baselines/gate-d-freeze-checklist.json"
          ]
        )
      );
    }
  }
  if (checklist.contractSchemaVersion !== manifest.schemaVersion) {
    blockers.push(
      blocker(
        "CONTRACT_SCHEMA_VERSION_MISMATCH",
        "The checklist contractSchemaVersion does not match the contract manifest.",
        [
          "contracts/contract-manifest.json",
          "contracts/baselines/gate-d-freeze-checklist.json"
        ]
      )
    );
  }

  const evidencePaths = [
    ...checklist.gateCReview.evidencePaths,
    ...checklist.checks.flatMap((check) => check.evidencePaths),
    ...checklist.formalGateDReview.evidencePaths
  ];
  for (const evidencePath of [...new Set(evidencePaths)].sort()) {
    if (!(await exists(fromRoot(...evidencePath.split("/"))))) {
      blockers.push(
        blocker(
          "EVIDENCE_PATH_MISSING",
          `The declared evidence path ${evidencePath} does not exist.`,
          [evidencePath]
        )
      );
    }
  }

  if (checklist.gateCReview.status !== "ACCEPTED") {
    blockers.push(
      blocker(
        "GATE_C_REVIEW_PENDING",
        "Gate C and M0A-06 require an explicit accepted review before Gate D can be ready.",
        checklist.gateCReview.evidencePaths
      )
    );
  }

  for (const check of checklist.checks) {
    const shouldBlock = check.status !== "PASSED";
    if (check.blocker !== shouldBlock) {
      blockers.push(
        blocker(
          "CHECK_BLOCKER_FLAG_MISMATCH",
          `${check.id} blocker must be ${shouldBlock} when status is ${check.status}.`,
          check.evidencePaths
        )
      );
    }
    if (shouldBlock) {
      blockers.push(
        blocker(
          `${check.id}_${check.status}`,
          `${check.id} is ${check.status}; only PASSED closes a Gate D check.`,
          check.evidencePaths
        )
      );
    }
  }

  if (checklist.formalGateDReview.status !== "ACCEPTED") {
    blockers.push(
      blocker(
        "FORMAL_GATE_D_REVIEW_PENDING",
        "The formal Gate D review has not been accepted.",
        checklist.formalGateDReview.evidencePaths
      )
    );
  }
  if (checklist.approval.approver === null || checklist.approval.reviewedAt === null) {
    blockers.push(
      blocker(
        "GATE_D_APPROVAL_MISSING",
        "Gate D approval requires both approver and reviewedAt.",
        ["contracts/baselines/gate-d-freeze-checklist.json"]
      )
    );
  }
  if (
    manifest.lifecycle !== "FROZEN" ||
    manifest.frozen !== true ||
    manifest.gateDPassed !== true
  ) {
    blockers.push(
      blocker(
        "CONTRACT_SET_NOT_FROZEN",
        "The contract manifest remains PRE_FREEZE with Gate D not passed.",
        ["contracts/contract-manifest.json"]
      )
    );
  }

  blockers.sort((left, right) =>
    left.code === right.code
      ? left.detail.localeCompare(right.detail)
      : left.code.localeCompare(right.code)
  );
  const status = blockers.length === 0 ? "READY" : "NOT_READY";
  if (checklist.readinessStatus !== status) {
    throw new Error(
      `Gate D freeze checklist declares ${checklist.readinessStatus}, but the computed status is ${status}; blockers: ${JSON.stringify(
        blockers
      )}.`
    );
  }

  return {
    status,
    lifecycle: manifest.lifecycle,
    frozen: manifest.frozen,
    gateDPassed: manifest.gateDPassed,
    candidateBaselineDigest: baseline.baselineDigest,
    candidateBaselineVerificationMode: baselineComparison.mode,
    contractSourceDigest: bindingsManifest.sourceDigest,
    candidateVerification,
    passedChecks: checklist.checks
      .filter((check) => check.status === "PASSED")
      .map((check) => check.id),
    blockedChecks: checklist.checks
      .filter((check) => check.status !== "PASSED")
      .map((check) => ({
        id: check.id,
        status: check.status
      })),
    blockerCount: blockers.length,
    blockers
  };
}

export async function runGateDReadinessCli({
  args = process.argv.slice(2),
  inspect = inspectGateDReadiness,
  stdout = console.log,
  stderr = console.error
} = {}) {
  const requireReady = args.includes("--require-ready");
  try {
    const result = await inspect();
    stdout(JSON.stringify(result, null, 2));
    return requireReady && result.status !== "READY" ? 1 : 0;
  } catch (error) {
    stderr(
      JSON.stringify(
        {
          status: "ERROR",
          error: error instanceof Error ? error.message : String(error)
        },
        null,
        2
      )
    );
    return 1;
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === scriptPath) {
  process.exitCode = await runGateDReadinessCli();
}
