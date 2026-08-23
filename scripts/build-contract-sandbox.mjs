import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import Ajv2020 from "ajv/dist/2020.js";

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(scriptDir, "..");
const schemaVersion = "0.1.0-candidate.1";

const fromRoot = (...segments) => path.join(rootDir, ...segments);
const readJson = async (...segments) =>
  JSON.parse(await fs.readFile(fromRoot(...segments), "utf8"));
const writeJson = async (target, value) => {
  await fs.mkdir(path.dirname(target), { recursive: true });
  await fs.writeFile(target, `${JSON.stringify(value, null, 2)}\n`, "utf8");
};

function assert(condition, message) {
  if (!condition) {
    throw new Error(message);
  }
}

function compileSchema(ajv, schema, label) {
  const validate = ajv.compile(schema);
  return (value, source) => {
    if (!validate(value)) {
      const details = ajv.errorsText(validate.errors, { separator: "\n" });
      throw new Error(`${label} validation failed for ${source}:\n${details}`);
    }
  };
}

const [
  manifest,
  designCatalog,
  sequenceDesign,
  errorCatalog,
  policyActions,
  policyMatrix,
  capabilityCatalog,
  fixtureSchema,
  fixtureCatalogSchema,
  errorCatalogSchema,
  policyMatrixSchema,
  capabilityCatalogSchema,
  permissionDecision,
  executionMode,
  cloudDataLevel,
  capabilityMaturity,
  uiState,
  undoStatus,
  actorType,
  annotationAnchorState,
  patchState
] = await Promise.all([
  readJson("contracts", "contract-manifest.json"),
  readJson("docs", "fixtures", "catalog.json"),
  readJson("docs", "fixtures", "event-sequences.json"),
  readJson("contracts", "errors", "catalog.json"),
  readJson("contracts", "policy", "actions.json"),
  readJson("contracts", "policy", "matrix.json"),
  readJson("contracts", "capability", "catalog.json"),
  readJson("contracts", "schemas", "fixture", "fixture-scenario.schema.json"),
  readJson("contracts", "schemas", "fixture", "fixture-catalog.schema.json"),
  readJson("contracts", "schemas", "error", "error-catalog.schema.json"),
  readJson("contracts", "schemas", "policy", "policy-matrix.schema.json"),
  readJson("contracts", "schemas", "capability", "capability-catalog.schema.json"),
  readJson("contracts", "enums", "permission-decision.json"),
  readJson("contracts", "enums", "execution-mode.json"),
  readJson("contracts", "enums", "cloud-data-level.json"),
  readJson("contracts", "enums", "capability-maturity.json"),
  readJson("contracts", "enums", "ui-state.json"),
  readJson("contracts", "enums", "undo-status.json"),
  readJson("contracts", "enums", "actor-type.json"),
  readJson("contracts", "enums", "annotation-anchor-state.json"),
  readJson("contracts", "enums", "patch-state.json")
]);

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
  "Contract manifest lifecycle, frozen, and gateDPassed fields are inconsistent."
);
assert(designCatalog.status === "READY_FOR_REVIEW", "M0A-07 catalog is not review-ready.");
assert(sequenceDesign.status === "READY_FOR_REVIEW", "M0A-07 sequences are not review-ready.");
assert(sequenceDesign.eventTypesFrozen === false, "Candidate event types cannot be frozen in M0A-08.");
assert(sequenceDesign.errorCodesFrozen === false, "Candidate error codes cannot be frozen in M0A-08.");

const sequenceById = new Map(
  sequenceDesign.sequences.map((sequence) => [sequence.scenarioId, sequence])
);
assert(
  sequenceById.size === designCatalog.scenarios.length,
  "Catalog and event sequence scenario counts differ."
);

const ajv = new Ajv2020({
  allErrors: true,
  allowUnionTypes: true,
  strict: false
});
const validateFixture = compileSchema(ajv, fixtureSchema, "Fixture");
const validateFixtureCatalog = compileSchema(ajv, fixtureCatalogSchema, "Fixture catalog");
const validateErrorCatalog = compileSchema(ajv, errorCatalogSchema, "Error catalog");
const validatePolicyMatrix = compileSchema(ajv, policyMatrixSchema, "Policy matrix");
const validateCapabilityCatalog = compileSchema(
  ajv,
  capabilityCatalogSchema,
  "Capability catalog"
);

validateErrorCatalog(errorCatalog, "contracts/errors/catalog.json");
validatePolicyMatrix(policyMatrix, "contracts/policy/matrix.json");
validateCapabilityCatalog(capabilityCatalog, "contracts/capability/catalog.json");

const formalScenarios = [];
const fixtureBlueprints = {};
let fixtureFileCount = 0;

for (const scenario of designCatalog.scenarios) {
  const sequence = sequenceById.get(scenario.scenarioId);
  assert(sequence, `Missing event sequence for ${scenario.scenarioId}.`);

  const fixture = {
    scenarioId: sequence.scenarioId,
    schemaVersion,
    description: sequence.description,
    inputCommands: sequence.inputCommands,
    initialState: sequence.initialState,
    eventSequence: sequence.eventSequence,
    finalViewModels: sequence.finalViewModels,
    errors: sequence.errors,
    permissionDecisions: sequence.permissionDecisions,
    auditEntries: sequence.auditEntries,
    undoOutcome: sequence.undoOutcome
  };

  validateFixture(fixture, `fixtures/${scenario.scenarioId}`);
  fixtureBlueprints[scenario.scenarioId] = fixture;

  const fixtureFiles = [];
  for (const entityDomain of scenario.entityDomains) {
    const relativePath = `${scenario.scenarioId}/${entityDomain}.json`;
    fixtureFiles.push(relativePath);
    fixtureFileCount += 1;
    await writeJson(fromRoot("fixtures", scenario.scenarioId, `${entityDomain}.json`), fixture);
  }

  formalScenarios.push({
    scenarioId: scenario.scenarioId,
    kind: scenario.kind,
    primaryState: scenario.primaryState,
    views: scenario.views,
    entityDomains: scenario.entityDomains,
    fixtureFiles
  });
}

const formalCatalog = {
  schemaVersion,
  lifecycle: "PRE_FREEZE",
  frozen: false,
  sourceDesign: "docs/fixtures/catalog.json",
  scenarios: formalScenarios,
  uiStateCoverage: designCatalog.uiStateCoverage,
  coverageSummary: {
    scenarioCount: formalScenarios.length,
    nonHappyScenarioCount: formalScenarios.filter(
      (scenario) => scenario.kind === "NON_HAPPY_PATH"
    ).length,
    fixtureFileCount,
    applicableCells: designCatalog.coverageSummary.applicableCells,
    coveredCells: designCatalog.coverageSummary.plannedCoveredCells,
    coveragePercent: designCatalog.coverageSummary.plannedCoveragePercent,
    entityDomainCount: designCatalog.coverageSummary.entityDomainCount
  }
};

validateFixtureCatalog(formalCatalog, "fixtures/catalog.json");
await writeJson(fromRoot("fixtures", "catalog.json"), formalCatalog);

const contractData = {
  manifest,
  enums: {
    permissionDecision,
    executionMode,
    cloudDataLevel,
    capabilityMaturity,
    uiState,
    undoStatus,
    actorType,
    annotationAnchorState,
    patchState
  },
  errorCatalog,
  policyActions,
  policyMatrix,
  capabilityCatalog
};
const fixtureData = {
  catalog: formalCatalog,
  fixtures: fixtureBlueprints
};

const serializeForScript = (value) =>
  JSON.stringify(value, null, 2).replaceAll("<", "\\u003c");
const generatedSource = [
  '"use strict";',
  `globalThis.ShadowStudioContractData = ${serializeForScript(contractData)};`,
  `globalThis.ShadowStudioFixtureData = ${serializeForScript(fixtureData)};`,
  ""
].join("\n");
const generatedPath = fromRoot(
  "apps",
  "contract-sandbox",
  "generated",
  "contract-data.js"
);
await fs.mkdir(path.dirname(generatedPath), { recursive: true });
await fs.writeFile(generatedPath, generatedSource, "utf8");

console.log(
  JSON.stringify(
    {
      status: "BUILT",
      lifecycle: manifest.lifecycle,
      scenarioCount: formalScenarios.length,
      fixtureFileCount,
      generatedBrowserBundle: path.relative(rootDir, generatedPath).replaceAll("\\", "/")
    },
    null,
    2
  )
);
