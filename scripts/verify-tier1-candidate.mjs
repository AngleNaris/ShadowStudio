import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import Ajv2020 from "ajv/dist/2020.js";
import { inspectClientSource } from "./architecture/client-dependency-guard.mjs";
import { inspectDependencyGraph } from "./architecture/dependency-graph-guard.mjs";
import {
  buildProductionDependencyGraph,
  loadCargoMetadata
} from "./architecture/production-dependency-graph.mjs";
import { renderContractBindings } from "./generate-contract-bindings.mjs";
import {
  compareTier1CandidateBaseline,
  renderTier1CandidateBaseline
} from "./generate-tier1-baseline.mjs";
import { canonicalize, canonicalSha256 } from "./lib/canonical-json.mjs";
import { createRedactedSerializer } from "./lib/redacted-serialization.mjs";
import { runContractRuntimeVerification } from "./verify-contract-runtimes.mjs";

const scriptPath = fileURLToPath(import.meta.url);
const scriptDir = path.dirname(scriptPath);
const defaultRootDir = path.resolve(scriptDir, "..");

function assert(condition, message) {
  if (!condition) {
    throw new Error(message);
  }
}

async function exists(target) {
  try {
    await fs.access(target);
    return true;
  } catch {
    return false;
  }
}

async function listFiles(directory) {
  if (!(await exists(directory))) return [];
  const entries = await fs.readdir(directory, { withFileTypes: true });
  const nested = await Promise.all(
    entries.map(async (entry) => {
      const target = path.join(directory, entry.name);
      return entry.isDirectory() ? listFiles(target) : [target];
    })
  );
  return nested.flat();
}

async function readJsonFile(target) {
  return JSON.parse(await fs.readFile(target, "utf8"));
}

const clone = (value) => structuredClone(value);
const sameJson = (left, right) => JSON.stringify(left) === JSON.stringify(right);

function assertExactText(actual, expected, label) {
  assert(actual === expected, `${label} drifted from its generated source.`);
}

function expectThrow(action, expectedPattern, message) {
  let thrown = null;
  try {
    action();
  } catch (error) {
    thrown = error;
  }
  assert(thrown, `${message}: expected an error.`);
  assert(
    expectedPattern.test(String(thrown.message)),
    `${message}: unexpected error "${thrown.message}".`
  );
}

function normalizeLegacyDependencyVectorGraph(vector) {
  const graph = clone(vector.graph);
  if (vector.vectorId !== "d3-journalstore-owned-by-model-worker") {
    return graph;
  }
  for (const node of graph.nodes) {
    node.tags = node.tags.map((tag) =>
      tag === "JOURNAL_STORE_IMPLEMENTATION"
        ? "JOURNAL_STORE_OWNER_BOUNDARY"
        : tag
    );
  }
  return graph;
}

function isRfc3339DateTime(value) {
  if (
    !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/.test(
      value
    )
  ) {
    return false;
  }
  return !Number.isNaN(Date.parse(value));
}

function validateRange(range, label) {
  assert(
    Number.isSafeInteger(range.startUs) && Number.isSafeInteger(range.endUs),
    `${label} must use safe integer microseconds.`
  );
  assert(range.endUs >= range.startUs, `${label} endUs must not precede startUs.`);
}

function collectJsonKeys(value, target = []) {
  if (Array.isArray(value)) {
    for (const entry of value) collectJsonKeys(entry, target);
    return target;
  }
  if (value && typeof value === "object") {
    for (const [key, entry] of Object.entries(value)) {
      target.push(key);
      collectJsonKeys(entry, target);
    }
  }
  return target;
}

function assertContextPackageSemantics(contextPackage, intentContract, label) {
  assert(
    contextPackage.intentContractRef.intentContractId ===
      intentContract.intentContractId &&
      contextPackage.intentContractRef.version === intentContract.version,
    `${label} must bind the current IntentContract version.`
  );
  assert(
    contextPackage.temporalLocus.rootDeliverableId ===
      contextPackage.rootDeliverableId &&
      contextPackage.temporalLocus.rootDeliverableMissingReason ===
        contextPackage.rootDeliverableMissingReason &&
      contextPackage.temporalLocus.hostObjectId === contextPackage.hostObjectId,
    `${label} TemporalLocus binding drifted from the package.`
  );
  assert(
    contextPackage.canonicalRefs.includes(
      `world-snapshot:${contextPackage.snapshotId}`
    ),
    `${label} must include its canonical world-snapshot reference.`
  );
  assert(
    contextPackage.canonicalRefs.includes(
      `intent:${intentContract.intentContractId}@${intentContract.version}`
    ),
    `${label} must include its canonical IntentContract reference.`
  );

  const projectionIds = new Set();
  let hostTimeCovered = false;
  for (const projection of contextPackage.projections) {
    assert(
      !projectionIds.has(projection.projectionId),
      `${label} contains duplicate projectionId ${projection.projectionId}.`
    );
    projectionIds.add(projection.projectionId);
    assert(
      projection.packageId === contextPackage.packageId &&
        projection.snapshotId === contextPackage.snapshotId &&
        projection.projectFingerprint === contextPackage.projectFingerprint &&
        projection.rootDeliverableId === contextPackage.rootDeliverableId &&
        projection.rootDeliverableMissingReason ===
          contextPackage.rootDeliverableMissingReason &&
        projection.hostObjectId === contextPackage.hostObjectId,
      `${label} projection ${projection.projectionId} is cross-snapshot or cross-host.`
    );
    validateRange(
      projection.hostTimeRangeUs,
      `${label} projection ${projection.projectionId}`
    );
    if (
      contextPackage.temporalLocus.hostTime.internalUs >=
        projection.hostTimeRangeUs.startUs &&
      contextPackage.temporalLocus.hostTime.internalUs <=
        projection.hostTimeRangeUs.endUs
    ) {
      hostTimeCovered = true;
    }
  }
  assert(hostTimeCovered, `${label} projections must cover the TemporalLocus time.`);

  if (contextPackage.rootDeliverableId === null) {
    assert(
      typeof contextPackage.rootDeliverableMissingReason === "string",
      `${label} rootless package requires a missing-root reason.`
    );
    assert(
      contextPackage.temporalLocus.normalizedProgress.rootDeliverable === null,
      `${label} rootless package cannot report root progress.`
    );
    assert(
      contextPackage.unknowns.some(
        (unknown) => unknown.code === contextPackage.rootDeliverableMissingReason
      ),
      `${label} rootless package must expose the missing root as Unknown.`
    );
    assert(
      contextPackage.degradationFlags.includes("ROOT_DELIVERABLE_UNKNOWN"),
      `${label} rootless package must expose the root degradation flag.`
    );
  } else {
    assert(
      contextPackage.rootDeliverableMissingReason === null,
      `${label} rooted package cannot carry a missing-root reason.`
    );
    assert(
      typeof contextPackage.temporalLocus.normalizedProgress.rootDeliverable ===
        "number",
      `${label} rooted package must report root progress.`
    );
  }
}

function assertReviewSemantics(
  reviewSession,
  annotation,
  contextPackage,
  intentContract
) {
  assert(
    reviewSession.intentContractRef.intentContractId ===
      intentContract.intentContractId &&
      reviewSession.intentContractRef.version === intentContract.version,
    "ReviewSession must bind the current IntentContract version."
  );
  assert(
    reviewSession.contextPackageRef === contextPackage.packageId &&
      reviewSession.snapshotId === contextPackage.snapshotId &&
      reviewSession.projectFingerprint === contextPackage.projectFingerprint &&
      reviewSession.rootDeliverableId === contextPackage.rootDeliverableId &&
      reviewSession.rootDeliverableMissingReason ===
        contextPackage.rootDeliverableMissingReason,
    "ReviewSession must bind one ContextPackage snapshot."
  );
  if (reviewSession.reviewScope.rangeUs) {
    validateRange(reviewSession.reviewScope.rangeUs, "ReviewSession reviewScope");
  }

  const contextEvidence = new Set(
    contextPackage.projections.flatMap(
      (projection) => projection.sourceEvidenceIds
    )
  );
  for (const evidenceRef of reviewSession.beforeEvidenceRefs) {
    assert(
      contextEvidence.has(evidenceRef),
      `ReviewSession evidence ${evidenceRef} is not in its ContextPackage.`
    );
  }
  assert(
    reviewSession.openAnnotationRefs.includes(annotation.annotationId),
    "ReviewSession must reference its open Annotation."
  );
  assert(
    annotation.reviewSessionId === reviewSession.reviewSessionId,
    "Annotation must bind its ReviewSession."
  );
  assert(
    annotation.anchor.snapshotId === reviewSession.snapshotId &&
      annotation.anchor.projectFingerprint === reviewSession.projectFingerprint &&
      annotation.anchor.rootDeliverableId === reviewSession.rootDeliverableId &&
      annotation.anchor.rootDeliverableMissingReason ===
        reviewSession.rootDeliverableMissingReason,
    "Annotation Anchor must bind the ReviewSession snapshot."
  );
  validateRange(annotation.anchor.internalRangeUs, "Annotation internalRangeUs");
  for (const evidenceRef of annotation.evidenceRefs) {
    assert(
      contextEvidence.has(evidenceRef),
      `Annotation evidence ${evidenceRef} is not in its ContextPackage.`
    );
  }
}

function assertRebaseSemantics(annotationRebase, annotation) {
  assert(
    annotationRebase.annotationId === annotation.annotationId,
    "AnnotationRebase must bind the source Annotation."
  );
  assert(
    sameJson(annotationRebase.oldAnchor, annotation.anchor),
    "AnnotationRebase must preserve the original Anchor unchanged."
  );
  assert(
    annotationRebase.oldSnapshotId === annotationRebase.oldAnchor.snapshotId &&
      annotationRebase.newSnapshotId === annotationRebase.newAnchor.snapshotId,
    "AnnotationRebase snapshot references must match their Anchors."
  );
  assert(
    annotationRebase.oldSnapshotId !== annotationRebase.newSnapshotId,
    "AnnotationRebase must record a new snapshot."
  );
  assert(
    annotationRebase.oldAnchor.anchorState !== "REBASED" &&
      annotationRebase.newAnchor.anchorState === "REBASED",
    "AnnotationRebase must preserve old state and mark only the new Anchor REBASED."
  );
  assert(
    canonicalize(annotationRebase.oldAnchor) !==
      canonicalize(annotationRebase.newAnchor),
    "AnnotationRebase old and new Anchors cannot collapse to one value."
  );
  validateRange(annotationRebase.oldAnchor.internalRangeUs, "Old Annotation Anchor");
  validateRange(annotationRebase.newAnchor.internalRangeUs, "New Annotation Anchor");
}

function assertVerifiedPatchSemantics(
  patch,
  reviewSession,
  annotation,
  contextPackage
) {
  assert(patch.status === "VERIFIED", "Candidate Patch must be VERIFIED.");
  assert(
    patch.reviewSessionId === reviewSession.reviewSessionId &&
      patch.annotationRefs.includes(annotation.annotationId) &&
      patch.contextPackageRef === contextPackage.packageId,
    "Patch must bind its ReviewSession, Annotation, and ContextPackage."
  );
  assert(
    patch.baseSnapshotId === reviewSession.snapshotId &&
      patch.baseProjectFingerprint === reviewSession.projectFingerprint,
    "Patch base must match the reviewed snapshot."
  );
  assert(
    patch.approval &&
      patch.application &&
      patch.verification &&
      patch.approval.planHash === patch.planHash,
    "Verified Patch requires matching approval, application, and verification."
  );
  assert(
    patch.application.adapterReportedSuccess === true,
    "Verified Patch requires Adapter success but cannot rely on it alone."
  );
  assert(
    patch.application.resultSnapshotId === patch.verification.snapshotId &&
      patch.application.resultProjectFingerprint ===
        patch.verification.projectFingerprint,
    "Patch application and verification must bind one result snapshot."
  );
  assert(
    patch.verification.snapshotId !== patch.baseSnapshotId &&
      patch.verification.projectFingerprint !== patch.baseProjectFingerprint,
    "Verified Patch requires a new post-write Observation snapshot."
  );
  assert(
    patch.verification.observationRef.length > 0 &&
      patch.verification.evidenceRefs.length > 0 &&
      patch.verification.diffSatisfied === true &&
      patch.verification.expectedOutcomeSatisfied === true &&
      patch.verification.protectedConstraintsSatisfied === true &&
      patch.verification.unresolvedUnknowns.length === 0 &&
      patch.verification.temporaryResourcesReleased === true,
    "Verified Patch failed its evidence, diff, regression, Unknown, or cleanup gate."
  );
}

export async function verifyTier1Candidate(
  rootDir = defaultRootDir,
  { emit = false } = {}
) {
  const fromRoot = (...segments) => path.join(rootDir, ...segments);
  const toRepoPath = (target) =>
    path.relative(rootDir, target).replaceAll("\\", "/");
  const readJson = (...segments) => readJsonFile(fromRoot(...segments));

const manifest = await readJson("contracts", "contract-manifest.json");
const manifestIsPreFreeze =
  manifest.lifecycle === "PRE_FREEZE" &&
  manifest.frozen === false &&
  manifest.gateDPassed === false;
const manifestIsFrozen =
  manifest.lifecycle === "FROZEN" &&
  manifest.frozen === true &&
  manifest.gateDPassed === true;
assert(
  manifestIsPreFreeze || manifestIsFrozen,
  "Tier-1 manifest lifecycle, frozen, and gateDPassed fields are inconsistent."
);
assert(
  manifest.externalCapabilitiesAllowed === false,
  "M0A-09 candidate cannot allow external capabilities."
);

const schemaFiles = (await listFiles(fromRoot("contracts", "schemas")))
  .filter((file) => file.endsWith(".json"))
  .sort();
const schemas = await Promise.all(
  schemaFiles.map(async (file) => ({
    file,
    relativePath: toRepoPath(file),
    schema: await readJsonFile(file)
  }))
);
const schemaIds = new Set();
for (const { schema, relativePath } of schemas) {
  assert(schema.$id, `${relativePath} is missing $id.`);
  assert(!schemaIds.has(schema.$id), `Duplicate Schema $id ${schema.$id}.`);
  schemaIds.add(schema.$id);
}

const ajv = new Ajv2020({
  allErrors: true,
  allowUnionTypes: true,
  strict: false
});
ajv.addFormat("date-time", isRfc3339DateTime);
for (const { schema } of schemas) ajv.addSchema(schema);

const validators = new Map();
for (const { schema, relativePath } of schemas) {
  const validator = ajv.getSchema(schema.$id);
  assert(validator, `${relativePath} did not compile.`);
  validators.set(relativePath, validator);
}

function validate(relativePath, value, source) {
  const validator = validators.get(relativePath);
  assert(validator, `Missing validator for ${relativePath}.`);
  if (!validator(value)) {
    throw new Error(
      `${source} failed ${relativePath}:\n${ajv.errorsText(validator.errors, {
        separator: "\n"
      })}`
    );
  }
}

const candidateExamples = await readJson(
  "contracts",
  "examples",
  "m0a09-core-candidates.json"
);
const candidateSchemaMap = {
  intentContract:
    "contracts/schemas/intent/intent-contract.schema.json",
  rootedContextPackage:
    "contracts/schemas/context/context-package.schema.json",
  rootlessContextPackage:
    "contracts/schemas/context/context-package.schema.json",
  reviewSession:
    "contracts/schemas/review/review-session.schema.json",
  annotation:
    "contracts/schemas/review/annotation.schema.json",
  annotationRebase:
    "contracts/schemas/review/annotation-rebase.schema.json",
  verifiedPatch:
    "contracts/schemas/review/patch.schema.json"
};
for (const [candidateName, schemaPath] of Object.entries(candidateSchemaMap)) {
  validate(
    schemaPath,
    candidateExamples[candidateName],
    `contracts/examples/m0a09-core-candidates.json#${candidateName}`
  );
}

assertContextPackageSemantics(
  candidateExamples.rootedContextPackage,
  candidateExamples.intentContract,
  "rootedContextPackage"
);
assertContextPackageSemantics(
  candidateExamples.rootlessContextPackage,
  candidateExamples.intentContract,
  "rootlessContextPackage"
);
assertReviewSemantics(
  candidateExamples.reviewSession,
  candidateExamples.annotation,
  candidateExamples.rootedContextPackage,
  candidateExamples.intentContract
);
assertRebaseSemantics(
  candidateExamples.annotationRebase,
  candidateExamples.annotation
);
assertVerifiedPatchSemantics(
  candidateExamples.verifiedPatch,
  candidateExamples.reviewSession,
  candidateExamples.annotation,
  candidateExamples.rootedContextPackage
);

const invalidRootless = clone(candidateExamples.rootlessContextPackage);
invalidRootless.rootDeliverableMissingReason = null;
const contextValidator = validators.get(
  "contracts/schemas/context/context-package.schema.json"
);
assert(
  !contextValidator(invalidRootless),
  "Schema must reject a rootless ContextPackage without a reason."
);

const crossSnapshotContext = clone(candidateExamples.rootedContextPackage);
crossSnapshotContext.projections[0].snapshotId = "snapshot-crossed";
expectThrow(
  () =>
    assertContextPackageSemantics(
      crossSnapshotContext,
      candidateExamples.intentContract,
      "crossSnapshotContext"
    ),
  /cross-snapshot or cross-host/,
  "Context cross-object binding guard"
);

const overwrittenRebase = clone(candidateExamples.annotationRebase);
overwrittenRebase.oldAnchor = clone(overwrittenRebase.newAnchor);
expectThrow(
  () => assertRebaseSemantics(overwrittenRebase, candidateExamples.annotation),
  /preserve the original Anchor/,
  "Annotation immutable Rebase guard"
);

const adapterSuccessOnlyPatch = clone(candidateExamples.verifiedPatch);
adapterSuccessOnlyPatch.verification = null;
const patchValidator = validators.get(
  "contracts/schemas/review/patch.schema.json"
);
assert(
  !patchValidator(adapterSuccessOnlyPatch),
  "Schema must reject Adapter success without VERIFIED evidence."
);

const unresolvedPatch = clone(candidateExamples.verifiedPatch);
unresolvedPatch.verification.unresolvedUnknowns = ["OBJECT_MAPPING_UNCERTAIN"];
assert(
  !patchValidator(unresolvedPatch),
  "Schema must reject VERIFIED Patch with unresolved Unknowns."
);

const sameSnapshotPatch = clone(candidateExamples.verifiedPatch);
sameSnapshotPatch.application.resultSnapshotId = sameSnapshotPatch.baseSnapshotId;
sameSnapshotPatch.application.resultProjectFingerprint =
  sameSnapshotPatch.baseProjectFingerprint;
sameSnapshotPatch.verification.snapshotId = sameSnapshotPatch.baseSnapshotId;
sameSnapshotPatch.verification.projectFingerprint =
  sameSnapshotPatch.baseProjectFingerprint;
assert(
  patchValidator(sameSnapshotPatch),
  "Same-snapshot negative vector should remain a semantic, not Schema, check."
);
expectThrow(
  () =>
    assertVerifiedPatchSemantics(
      sameSnapshotPatch,
      candidateExamples.reviewSession,
      candidateExamples.annotation,
      candidateExamples.rootedContextPackage
    ),
  /new post-write Observation/,
  "Patch post-write Observation guard"
);

const canonicalVectors = await readJson(
  "contracts",
  "canonicalization",
  "vectors",
  "core-vectors.json"
);
assert(
  canonicalVectors.lifecycle === "PRE_FREEZE" &&
    canonicalVectors.canonicalizationVersion ===
      manifest.canonicalizationVersion,
  "Canonical vectors must match the candidate manifest lifecycle and version."
);
for (const vector of canonicalVectors.vectors) {
  const result = canonicalSha256(vector.input);
  assert(
    result.canonical === vector.canonical,
    `Canonical vector ${vector.vectorId} serialized differently.`
  );
  assert(
    result.digest === vector.sha256,
    `Canonical vector ${vector.vectorId} produced a different digest.`
  );
}
assert(canonicalize(-0) === "0", "Canonical JSON must normalize negative zero.");
assert(
  canonicalize({ b: 2, a: 1 }) === canonicalize({ a: 1, b: 2 }),
  "Canonical JSON must ignore source object key order."
);
expectThrow(
  () => canonicalize(Number.NaN),
  /non-finite/,
  "Canonical NaN rejection"
);
expectThrow(
  () => canonicalize(Number.POSITIVE_INFINITY),
  /non-finite/,
  "Canonical Infinity rejection"
);
expectThrow(
  () => canonicalize(Number.MAX_SAFE_INTEGER + 1),
  /safe-integer/,
  "Canonical unsafe integer rejection"
);
expectThrow(
  () => canonicalize(new Array(1)),
  /sparse/,
  "Canonical sparse array rejection"
);
expectThrow(
  () => canonicalize({ é: 1, "e\u0301": 2 }),
  /duplicate normalized object key/,
  "Canonical normalized-key collision rejection"
);
const cyclic = {};
cyclic.self = cyclic;
expectThrow(() => canonicalize(cyclic), /cyclic/, "Canonical cycle rejection");
const symbolKeyed = { visible: true };
symbolKeyed[Symbol("hidden")] = "not-json";
expectThrow(
  () => canonicalize(symbolKeyed),
  /symbol-keyed/,
  "Canonical symbol-key rejection"
);

const enumFiles = (await listFiles(fromRoot("contracts", "enums")))
  .filter((file) => file.endsWith(".json"))
  .sort();
const enumDefinitions = await Promise.all(enumFiles.map(readJsonFile));
const enumIds = new Set();
for (const definition of enumDefinitions) {
  assert(
    definition.lifecycle === "PRE_FREEZE" &&
      definition.schemaVersion === manifest.schemaVersion,
    `${definition.enumId} enum lifecycle or version drifted.`
  );
  assert(!enumIds.has(definition.enumId), `Duplicate enumId ${definition.enumId}.`);
  enumIds.add(definition.enumId);
  assert(
    new Set(definition.values).size === definition.values.length,
    `${definition.enumId} contains duplicate wire values.`
  );
  for (const value of definition.values) {
    assert(
      /^[A-Z][A-Z0-9]*(?:_[A-Z0-9]+)*$/.test(value),
      `${definition.enumId}.${value} violates SCREAMING_SNAKE_CASE.`
    );
  }
}

const schemaByPath = new Map(
  schemas.map(({ relativePath, schema }) => [relativePath, schema])
);
const enumById = new Map(
  enumDefinitions.map((definition) => [definition.enumId, definition.values])
);
assert(
  sameJson(
    schemaByPath.get("contracts/schemas/common/actor.schema.json").properties
      .type.enum,
    enumById.get("ActorType")
  ),
  "ActorType enum and Actor Schema drifted."
);
assert(
  sameJson(
    schemaByPath.get(
      "contracts/schemas/review/annotation-anchor.schema.json"
    ).properties.anchorState.enum,
    enumById.get("AnnotationAnchorState")
  ),
  "AnnotationAnchorState enum and Anchor Schema drifted."
);
assert(
  sameJson(
    schemaByPath.get("contracts/schemas/review/patch.schema.json").properties
      .status.enum,
    enumById.get("PatchState")
  ),
  "PatchState enum and Patch Schema drifted."
);

const errorCatalog = await readJson("contracts", "errors", "catalog.json");
validate(
  "contracts/schemas/error/error-catalog.schema.json",
  errorCatalog,
  "contracts/errors/catalog.json"
);
const errorCodes = new Set();
const messageKeys = new Set();
for (const entry of errorCatalog.entries) {
  assert(!errorCodes.has(entry.code), `Duplicate Error Code ${entry.code}.`);
  assert(
    /^[A-Z][A-Z0-9_]*(?:\.[A-Z][A-Z0-9_]*)+$/.test(entry.code),
    `Error Code ${entry.code} violates the wire format.`
  );
  assert(
    !messageKeys.has(entry.messageKey),
    `Duplicate Error messageKey ${entry.messageKey}.`
  );
  errorCodes.add(entry.code);
  messageKeys.add(entry.messageKey);
}
for (const requiredCode of [
  "CONTEXT.PACKAGE.PROJECT_DRIFT",
  "CONTEXT.PROJECTION.HASH_MISMATCH",
  "CONTEXT.ROOT.UNKNOWN",
  "REVIEW.ANNOTATION.AMBIGUOUS",
  "REVIEW.ANNOTATION.ORPHANED",
  "REVIEW.PATCH.VERIFICATION_FAILED"
]) {
  assert(errorCodes.has(requiredCode), `Missing M0A-09 Error Code ${requiredCode}.`);
}

const fixtureCatalog = await readJson("fixtures", "catalog.json");
validate(
  "contracts/schemas/fixture/fixture-catalog.schema.json",
  fixtureCatalog,
  "fixtures/catalog.json"
);
const fixturePaths = fixtureCatalog.scenarios.flatMap((scenario) =>
  scenario.fixtureFiles.map((fixtureFile) => fromRoot("fixtures", fixtureFile))
);
for (const fixturePath of fixturePaths) {
  const fixture = await readJsonFile(fixturePath);
  validate(
    "contracts/schemas/fixture/fixture-scenario.schema.json",
    fixture,
    toRepoPath(fixturePath)
  );
  for (const code of fixture.errors) {
    assert(
      errorCodes.has(code),
      `${toRepoPath(fixturePath)} references unknown Error Code ${code}.`
    );
  }
}

const sensitiveKeyPattern =
  /^(?:password|passphrase|secret|apiKey|accessKey|privateKey|clientSecret|refreshToken|bearerToken|credential)$/i;
const forbiddenTimeKeyPattern =
  /^(?:timecode|ticks?|frameIndex|fps|frameRate|framerate|frame_rate)$/i;
const contractJsonFiles = (await listFiles(fromRoot("contracts"))).filter((file) =>
  file.endsWith(".json")
);
const sensitiveKeyHits = [];
const forbiddenTimeKeyHits = [];
for (const file of contractJsonFiles) {
  const value = await readJsonFile(file);
  for (const key of collectJsonKeys(value)) {
    if (sensitiveKeyPattern.test(key)) {
      sensitiveKeyHits.push(`${toRepoPath(file)}:${key}`);
    }
    if (forbiddenTimeKeyPattern.test(key)) {
      forbiddenTimeKeyHits.push(`${toRepoPath(file)}:${key}`);
    }
  }
}
assert(
  sensitiveKeyHits.length === 0,
  `D8 sensitive fields entered contracts: ${sensitiveKeyHits.join(", ")}`
);
assert(
  forbiddenTimeKeyHits.length === 0,
  `D9 frame-rate fields entered contracts: ${forbiddenTimeKeyHits.join(", ")}`
);

const redactionPolicy = await readJson(
  "contracts",
  "security",
  "redaction-policy.json"
);
assert(
  redactionPolicy.lifecycle === "PRE_FREEZE" &&
    redactionPolicy.schemaVersion === manifest.schemaVersion,
  "D8 redaction policy lifecycle or version drifted."
);
assert(
  new Set(redactionPolicy.sensitiveKeyNames).size ===
    redactionPolicy.sensitiveKeyNames.length,
  "D8 redaction policy contains duplicate sensitive key names."
);
const redactedSerializer = createRedactedSerializer(redactionPolicy);
const promptSecret = "sk-shadowstudio-secret-123456";
const bearerSecret = "Bearer secret.header.payload";
const promptInput = {
  requestId: "request-001",
  providerId: "provider-local-config",
  model: "configured-model",
  contextDigest: "sha256:context",
  messages: [
    {
      role: "user",
      content: `Do not retain ${promptSecret} or ${bearerSecret}.`
    }
  ],
  metadata: {
    clientSecret: "prompt-client-secret",
    operationToken: "operation-token-is-not-a-credential"
  },
  toolNames: ["CompileContextPackage"],
  apiKey: "top-level-key-must-be-omitted",
  rawMedia: "top-level-media-must-be-omitted"
};
const promptSerialized = redactedSerializer.serialize("PROMPT", promptInput);
assert(
  sameJson(promptSerialized.omittedTopLevelKeys, ["apiKey", "rawMedia"]),
  "D8 Prompt serialization whitelist did not omit non-contract fields."
);
assert(
  promptSerialized.redactedPaths.includes("messages[0].content") &&
    promptSerialized.redactedPaths.includes("metadata.clientSecret"),
  "D8 Prompt serializer did not record its redaction paths."
);
assert(
  promptSerialized.value.metadata.operationToken ===
    "operation-token-is-not-a-credential",
  "D8 redaction must not destroy non-secret protocol tokens."
);

const journalSecret = "journal-password";
const journalSerialized = redactedSerializer.serialize("JOURNAL", {
  eventId: "event-001",
  eventType: "TASK_STARTED",
  projectId: "project-001",
  causationId: "command-001",
  correlationId: "correlation-001",
  actor: { type: "SYSTEM", id: "core" },
  timestamp: "2026-08-13T10:30:00Z",
  payload: {
    password: journalSecret,
    nested: {
      authorization: bearerSecret,
      operationToken: "journal-operation-token"
    }
  },
  result: { status: "RUNNING" },
  rawSqlitePage: "must-not-enter-journal"
});
assert(
  sameJson(journalSerialized.omittedTopLevelKeys, ["rawSqlitePage"]) &&
    journalSerialized.redactedPaths.includes("payload.password") &&
    journalSerialized.redactedPaths.includes(
      "payload.nested.authorization"
    ),
  "D8 Journal serialization whitelist or nested redaction failed."
);

const diagnosticSecret = "diagnostic-client-secret";
const diagnosticsSerialized = redactedSerializer.serialize("DIAGNOSTICS", {
  appVersion: "0.1.0",
  contractVersion: manifest.schemaVersion,
  platform: "windows",
  capabilities: [],
  events: [],
  errors: [
    {
      message:
        "request failed at https://example.invalid/?access_token=diagnostic-token",
      credentials: diagnosticSecret
    }
  ],
  metadata: {
    proxyAuthorization: bearerSecret
  },
  databaseDump: "must-not-enter-diagnostics"
});
assert(
  sameJson(diagnosticsSerialized.omittedTopLevelKeys, ["databaseDump"]) &&
    diagnosticsSerialized.redactedPaths.includes("errors[0].message") &&
    diagnosticsSerialized.redactedPaths.includes("errors[0].credentials") &&
    diagnosticsSerialized.redactedPaths.includes(
      "metadata.proxyAuthorization"
    ),
  "D8 diagnostics serialization whitelist or redaction failed."
);
const logSecret = "sk-log-secret-12345678";
const redactedLogLine = redactedSerializer.redactLogLine(
  `Authorization: Bearer log.secret.value; api=${logSecret}`
);
assert(
  !redactedLogLine.includes("log.secret.value") &&
    !redactedLogLine.includes(logSecret),
  "D8 log line redaction leaked a secret."
);
for (const secret of [
  promptSecret,
  "secret.header.payload",
  "prompt-client-secret",
  journalSecret,
  "diagnostic-token",
  diagnosticSecret
]) {
  assert(
    !promptSerialized.json.includes(secret) &&
      !journalSerialized.json.includes(secret) &&
      !diagnosticsSerialized.json.includes(secret),
    `D8 serialized output leaked ${secret}.`
  );
}
assert(
  promptInput.metadata.clientSecret === "prompt-client-secret",
  "D8 serializer must not mutate its source payload."
);
expectThrow(
  () => redactedSerializer.serialize("UNKNOWN", {}),
  /Unknown redaction channel/,
  "D8 unknown channel guard"
);

const adapterRoots = [
  fromRoot("crates", "adapters"),
  fromRoot("packages", "adapters"),
  fromRoot("src", "adapters")
];
const bridgeRoots = [
  fromRoot("crates", "adobe-bridge"),
  fromRoot("packages", "adobe-bridge"),
  fromRoot("apps", "adobe-bridge")
];
const presentAdapterRoots = [];
for (const root of adapterRoots) {
  if (await exists(root)) presentAdapterRoots.push(toRepoPath(root));
}
const presentBridgeRoots = [];
for (const root of bridgeRoots) {
  if (await exists(root)) presentBridgeRoots.push(toRepoPath(root));
}

const clientDependencyPolicy = await readJson(
  "scripts",
  "architecture",
  "client-dependency-policy.json"
);
assert(
  clientDependencyPolicy.lifecycle === "PRE_FREEZE" &&
    clientDependencyPolicy.schemaVersion === manifest.schemaVersion,
  "D2 client dependency policy lifecycle or version drifted."
);
const clientPackage = await readJson("apps", "client", "package.json");
assert(
  !clientPackage.dependencies?.["@playwright/test"],
  "D2 Playwright must not be a client runtime dependency."
);
assert(
  clientPackage.devDependencies?.["@playwright/test"],
  "D2 Playwright must remain an explicit client dev dependency."
);
const unexpectedRuntimePackages = Object.keys(clientPackage.dependencies ?? {})
  .filter(
    (packageName) =>
      !clientDependencyPolicy.allowedRuntimePackages.includes(packageName)
  )
  .sort();
const unexpectedDevPackages = Object.keys(clientPackage.devDependencies ?? {})
  .filter(
    (packageName) =>
      !clientDependencyPolicy.allowedDevPackages.includes(packageName)
  )
  .sort();
assert(
  unexpectedRuntimePackages.length === 0,
  `D2 client runtime packages are outside the allowlist: ${unexpectedRuntimePackages.join(
    ", "
  )}`
);
assert(
  unexpectedDevPackages.length === 0,
  `D2 client dev packages are outside the allowlist: ${unexpectedDevPackages.join(
    ", "
  )}`
);
const clientSourceFiles = (
  await Promise.all(
    clientDependencyPolicy.sourceRoots.map((sourceRoot) =>
      listFiles(fromRoot(...sourceRoot.split("/")))
    )
  )
)
  .flat()
  .filter((file) => /\.(?:js|jsx|ts|tsx)$/.test(file));
const clientDependencyViolations = [];
for (const file of clientSourceFiles) {
  const source = await fs.readFile(file, "utf8");
  for (const result of inspectClientSource({
    rootDir,
    importer: file,
    source,
    policy: clientDependencyPolicy
  })) {
    clientDependencyViolations.push(
      `${toRepoPath(file)}:${result.specifier}:${result.violation}`
    );
  }
}
assert(
  clientDependencyViolations.length === 0,
  `D2 client dependency violations: ${clientDependencyViolations.join(", ")}`
);
const positiveClientProbe = inspectClientSource({
  rootDir,
  importer: fromRoot("apps", "client", "src", "dependency-probe.tsx"),
  source: [
    'import { useMemo } from "react";',
    'import { Tooltip } from "@mui/material";',
    'import Controls from "./components/Controls";'
  ].join("\n"),
  policy: clientDependencyPolicy
});
assert(
  positiveClientProbe.length === 0,
  "D2 client dependency guard rejected an allowed dependency vector."
);
const negativeClientProbe = inspectClientSource({
  rootDir,
  importer: fromRoot("apps", "client", "src", "dependency-probe.tsx"),
  source: [
    'import adapter from "../../../adapters/premiere";',
    'import bridge from "@shadowstudio/adobe-bridge";'
  ].join("\n"),
  policy: clientDependencyPolicy
});
assert(
  negativeClientProbe.length === 2,
  "D2 client dependency guard did not reject Adapter and Bridge vectors."
);
const testOnlyClientProbe = inspectClientSource({
  rootDir,
  importer: fromRoot("apps", "client", "src", "dependency-probe.tsx"),
  source: 'import { test } from "@playwright/test";',
  policy: clientDependencyPolicy
});
assert(
  testOnlyClientProbe.length === 1 &&
    testOnlyClientProbe[0].specifier === "@playwright/test",
  "D2 client dependency guard did not keep Playwright outside the runtime import graph."
);

const dependencyGraphPolicy = await readJson(
  "scripts",
  "architecture",
  "dependency-graph-policy.json"
);
const dependencyGraphVectors = await readJson(
  "scripts",
  "architecture",
  "dependency-graph-vectors.json"
);
assert(
  dependencyGraphPolicy.lifecycle === "PRE_FREEZE" &&
    dependencyGraphPolicy.schemaVersion === manifest.schemaVersion &&
    dependencyGraphVectors.lifecycle === "PRE_FREEZE" &&
    dependencyGraphVectors.schemaVersion === manifest.schemaVersion &&
    dependencyGraphVectors.graphVersion === dependencyGraphPolicy.graphVersion,
  "D1/D3-D6 dependency graph policy or vector lifecycle drifted."
);
for (const vector of dependencyGraphVectors.positiveVectors) {
  const violations = inspectDependencyGraph({
    graph: normalizeLegacyDependencyVectorGraph(vector),
    policy: dependencyGraphPolicy
  });
  assert(
    violations.length === 0,
    `Dependency graph positive vector ${vector.vectorId} was rejected: ${violations
      .map((entry) => `${entry.guardId}:${entry.message}`)
      .join(", ")}`
  );
}
const dependencyGuardCoverage = new Set();
for (const vector of dependencyGraphVectors.negativeVectors) {
  const violations = inspectDependencyGraph({
    graph: normalizeLegacyDependencyVectorGraph(vector),
    policy: dependencyGraphPolicy
  });
  const actualGuardIds = [...new Set(violations.map((entry) => entry.guardId))];
  assert(
    sameJson(actualGuardIds, vector.expectedGuardIds),
    `Dependency graph negative vector ${vector.vectorId} expected ${vector.expectedGuardIds.join(
      ", "
    )} but produced ${actualGuardIds.join(", ")}.`
  );
  for (const guardId of actualGuardIds) dependencyGuardCoverage.add(guardId);
}
for (const guardId of ["D1", "D3", "D4", "D5", "D6"]) {
  assert(
    dependencyGuardCoverage.has(guardId),
    `Dependency graph vectors do not cover ${guardId}.`
  );
}
const productionModulePolicy = await readJson(
  "scripts",
  "architecture",
  "production-module-policy.json"
);
assert(
  productionModulePolicy.lifecycle === "PRE_FREEZE" &&
    productionModulePolicy.schemaVersion === manifest.schemaVersion &&
    productionModulePolicy.graphVersion === dependencyGraphPolicy.graphVersion,
  "Production module policy lifecycle or version drifted."
);
const cargoMetadata = loadCargoMetadata({
  rootDir,
  policy: productionModulePolicy
});
const productionDependencyGraph = buildProductionDependencyGraph({
  metadata: cargoMetadata,
  policy: productionModulePolicy
});
const forbiddenExternalDependencyMetadata = clone(cargoMetadata);
const journalBoundaryPackage =
  forbiddenExternalDependencyMetadata.packages.find(
    (entry) => entry.name === "shadowstudio-journal-boundary"
  );
assert(
  journalBoundaryPackage,
  "External dependency negative probe could not find the Journal boundary package."
);
journalBoundaryPackage.dependencies = [
  ...(journalBoundaryPackage.dependencies ?? []),
  {
    name: "sqlx",
    path: null,
    kind: null
  }
];
expectThrow(
  () =>
    buildProductionDependencyGraph({
      metadata: forbiddenExternalDependencyMetadata,
      policy: productionModulePolicy
    }),
  /unapproved external dependency sqlx/,
  "Production dependency graph accepted an unapproved external Cargo dependency"
);
const productionDependencyViolations = inspectDependencyGraph({
  graph: productionDependencyGraph,
  policy: dependencyGraphPolicy
});
assert(
  productionDependencyViolations.length === 0,
  `Production dependency graph violations: ${productionDependencyViolations
    .map((entry) => `${entry.guardId}:${entry.message}`)
    .join(", ")}`
);
const bridgeNode = productionDependencyGraph.nodes.find((node) =>
  node.tags.includes("ADOBE_BRIDGE")
);
const journalOwnerNode = productionDependencyGraph.nodes.find((node) =>
  node.tags.includes("JOURNAL_STORE_OWNER_BOUNDARY")
);
assert(
  bridgeNode && journalOwnerNode,
  "D4 Journal dependency negative probe requires Bridge and Journal owner nodes."
);
const bridgeJournalDependencyGraph = clone(productionDependencyGraph);
bridgeJournalDependencyGraph.edges.push({
  from: bridgeNode.id,
  to: journalOwnerNode.id,
  kind: "DEPENDS_ON"
});
const bridgeJournalViolations = inspectDependencyGraph({
  graph: bridgeJournalDependencyGraph,
  policy: dependencyGraphPolicy
});
assert(
  bridgeJournalViolations.some((entry) => entry.guardId === "D4"),
  "D4 accepted an Adobe Bridge dependency on the Journal owner boundary."
);
const productionDomainNodes = productionDependencyGraph.nodes.filter((node) =>
  node.tags.includes("DOMAIN")
);
const productionApplicationNodes = productionDependencyGraph.nodes.filter((node) =>
  node.tags.includes("APPLICATION")
);
const productionJournalOwnerNodes = productionDependencyGraph.nodes.filter((node) =>
  node.tags.includes("JOURNAL_STORE_OWNER_BOUNDARY")
);
const productionBridgeNodes = productionDependencyGraph.nodes.filter((node) =>
  node.tags.includes("ADOBE_BRIDGE")
);
const productionAdapterNodes = productionDependencyGraph.nodes.filter((node) =>
  node.tags.includes("ADAPTER")
);
const productionAdapterIds = new Set(
  productionAdapterNodes.map((node) => node.adapterId).filter(Boolean)
);
assert(
  productionDomainNodes.length > 0 && productionApplicationNodes.length > 0,
  "Production dependency graph must contain Domain and Application nodes."
);
assert(
  productionJournalOwnerNodes.length === 1 &&
    productionJournalOwnerNodes[0].processId === "P2",
  "D3 requires exactly one P2 Journal owner boundary in the production graph."
);
assert(
  productionBridgeNodes.length > 0,
  "D4 requires an Adobe Bridge boundary in the production graph."
);
assert(
  productionAdapterNodes.length >= 2 &&
    productionAdapterIds.size === productionAdapterNodes.length,
  "D5-D6 require multiple production Adapter boundaries with unique adapterId values."
);

const generatedBrowserBundle = fromRoot(
  "apps",
  "contract-sandbox",
  "generated",
  "contract-data.js"
);
assert(
  manifest.generatedTargets.includes("browser") &&
    (await exists(generatedBrowserBundle)),
  "D10 browser generated target is missing."
);
const renderedBindings = await renderContractBindings(rootDir);
const generatedBindingManifest = await readJson(
  "contracts",
  "generated",
  "bindings-manifest.json"
);
assert(
  sameJson(generatedBindingManifest, renderedBindings.bindingsManifest),
  "D10 generated binding manifest drifted from contracts/."
);
assert(
  generatedBindingManifest.completeSchemaModel === true &&
    generatedBindingManifest.supportedSchemaKeywords.length > 0,
  "D10 generated binding manifest must declare its complete executable Schema model."
);
const expectedGeneratedTargets = [
  "typescript",
  "rust",
  "python",
  "uxp"
];
assert(
  expectedGeneratedTargets.every((target) =>
    manifest.generatedTargets.includes(target)
  ),
  "D10 contract manifest is missing a generated language target."
);
for (const [relativePath, expectedSource] of renderedBindings.outputs) {
  const generatedPath = fromRoot(...relativePath.split("/"));
  assert(await exists(generatedPath), `D10 generated output ${relativePath} is missing.`);
  const actualSource = await fs.readFile(generatedPath, "utf8");
  assertExactText(actualSource, expectedSource, `D10 ${relativePath}`);
}
const generatedTypeScript = await fs.readFile(
  fromRoot(
    "contracts",
    "generated",
    "typescript",
    "contract-bindings.ts"
  ),
  "utf8"
);
assert(
  schemas.every(({ schema }) => generatedTypeScript.includes(schema.$id)) &&
    errorCatalog.entries.every((entry) =>
      generatedTypeScript.includes(entry.code)
    ),
  "D10 TypeScript bindings do not cover every Schema and Error Code."
);
expectThrow(
  () =>
    assertExactText(
      `${generatedTypeScript}\n// handwritten patch`,
      generatedTypeScript,
      "D10 manual edit vector"
    ),
  /drifted from its generated source/,
  "D10 generated-file drift guard"
);
const runtimeVerification = await runContractRuntimeVerification(rootDir);
assert(
  runtimeVerification.status === "PASSED" &&
    runtimeVerification.runtimeIds.length === expectedGeneratedTargets.length &&
    runtimeVerification.canonicalVectorCount === canonicalVectors.vectors.length,
  "D10 cross-language runtime verification did not complete."
);

const expectedCandidateBaseline = await renderTier1CandidateBaseline(rootDir);
const candidateBaseline = await readJson(
  "contracts",
  "baselines",
  "m0a09-candidate-baseline.json"
);
const candidateBaselineComparison = compareTier1CandidateBaseline({
  candidateBaseline,
  renderedBaseline: expectedCandidateBaseline,
  contractFrozen: manifestIsFrozen
});
assert(
  candidateBaselineComparison.matches,
  manifestIsFrozen
    ? `M0A-09 frozen contract groups drifted: ${candidateBaselineComparison.driftedGroups.join(
        ", "
      ) || candidateBaselineComparison.reason}.`
    : "M0A-09 candidate baseline drifted from the current source set."
);
assert(
  candidateBaseline.lifecycle === "PRE_FREEZE" &&
    candidateBaseline.frozen === false &&
    candidateBaseline.gateDPassed === false &&
    candidateBaseline.openGates.length > 0,
  "M0A-09 candidate baseline must not claim Gate D freeze."
);

const candidateGuardResults = {
  D1: {
    status: "PASSED",
    detail: `${productionDomainNodes.length} Domain and ${productionApplicationNodes.length} Application production nodes pass the source-derived dependency graph guard.`
  },
  D2: {
    status: "PASSED",
    detail:
      `${clientSourceFiles.length} React source files and package dependencies pass the formal frontend allowlist; Adapter and Bridge negative vectors are rejected.`
  },
  D3: {
    status: "PASSED",
    detail: `${productionJournalOwnerNodes.length} source-derived P2 Journal owner passes ownership, allowlisted persistence dependency and Model Worker write guards.`
  },
  D4: {
    status: "PASSED",
    detail: `${productionBridgeNodes.length} source-derived Adobe Bridge boundary passes the database and Journal dependency guard without Adobe runtime code.`
  },
  D5: {
    status: "PASSED",
    detail: `${productionAdapterNodes.length} source-derived Adapter boundaries pass the UI and ViewModel reverse-dependency guard.`
  },
  D6: {
    status: "PASSED",
    detail: `${productionAdapterIds.size} uniquely identified source-derived Adapter boundaries have no cross-Adapter implementation dependency.`
  },
  D7: {
    status: "PASSED",
    detail: `${fixturePaths.length} generated Fixtures validate against the formal Fixture Schema.`
  },
  D8: {
    status: "PASSED",
    detail:
      "Prompt, Journal, diagnostics, and log serialization use one no-IO whitelist/redaction runtime; nested secrets and non-whitelisted top-level fields are rejected or redacted."
  },
  D9: {
    status: "PASSED",
    detail:
      "Contracts contain no timecode, ticks, frame index, fps, or frame-rate keys; time facts use integer microseconds plus optional PTS/timebase."
  },
  D10: {
    status: "PASSED",
    detail:
      `${runtimeVerification.runtimeIds.join(
        ", "
      )} bindings compile or load and agree on ${
        runtimeVerification.canonicalVectorCount
      } canonicalization vectors plus ${
        runtimeVerification.validationVectorCount
      } conditional Schema vectors; generated-file drift and unsupported Schema keywords are rejected.`
  }
};

const candidatePlaceholderCount = errorCatalog.entries.filter(
  (entry) => entry.entryStatus === "CANDIDATE_PLACEHOLDER"
).length;
assert(
  candidatePlaceholderCount === 0,
  "M0A-09 Error Catalog still contains candidate placeholders."
);

  const result = {
    status: "PASSED_CANDIDATE_SLICE",
    lifecycle: manifest.lifecycle,
    frozen: manifest.frozen,
    gateDPassed: manifest.gateDPassed,
    schemaCount: schemas.length,
    candidateExampleCount: Object.keys(candidateSchemaMap).length,
    semanticNegativeVectorCount: 6,
    canonicalVectorCount: canonicalVectors.vectors.length,
    canonicalBoundaryCheckCount: 9,
    enumCount: enumDefinitions.length,
    errorCodeCount: errorCatalog.entries.length,
    candidatePlaceholderCount,
    redactionRuntimeVectorCount: 4,
    dependencyGraphPositiveVectorCount:
      dependencyGraphVectors.positiveVectors.length,
    dependencyGraphNegativeVectorCount:
      dependencyGraphVectors.negativeVectors.length,
    dependencyGraphGuardCoverage: [...dependencyGuardCoverage].sort(),
    generatedLanguageTargetCount:
      renderedBindings.bindingsManifest.targets.length,
    generatedRuntimeIds: runtimeVerification.runtimeIds,
    generatedRuntimeCanonicalVectorCount:
      runtimeVerification.canonicalVectorCount,
    generatedRuntimeValidationVectorCount:
      runtimeVerification.validationVectorCount,
    generatedBindingSourceDigest: renderedBindings.sourceDigest,
    candidateBaselineDigest: candidateBaseline.baselineDigest,
    candidateBaselineVerificationMode: candidateBaselineComparison.mode,
    candidateBaselineFileCount: Object.values(
      candidateBaseline.groupCounts
    ).reduce((total, count) => total + count, 0),
    fixtureCount: fixturePaths.length,
    candidateGuardResults,
    gateDConclusion: manifestIsFrozen
      ? "PASSED: Gate D is formally approved and the Tier-1 contract set is frozen."
      : "NOT_PASSED: D1-D10 automated candidate evidence passes; formal Gate D review, approval, and contract freeze remain."
  };
  if (emit) console.log(JSON.stringify(result, null, 2));
  return result;
}

if (process.argv[1] && path.resolve(process.argv[1]) === scriptPath) {
  await verifyTier1Candidate(defaultRootDir, { emit: true });
}
