import fs from "node:fs/promises";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath, pathToFileURL } from "node:url";
import Ajv2020 from "ajv/dist/2020.js";
import { canonicalSha256 } from "./lib/canonical-json.mjs";

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(scriptDir, "..");
const fromRoot = (...segments) => path.join(rootDir, ...segments);
const readJson = async (...segments) =>
  JSON.parse(await fs.readFile(fromRoot(...segments), "utf8"));

function assert(condition, message) {
  if (!condition) {
    throw new Error(message);
  }
}

async function listFiles(directory) {
  const entries = await fs.readdir(directory, { withFileTypes: true });
  const nested = await Promise.all(
    entries.map(async (entry) => {
      const target = path.join(directory, entry.name);
      return entry.isDirectory() ? listFiles(target) : [target];
    })
  );
  return nested.flat();
}

const [
  manifest,
  fixtureCatalog,
  fixtureSchema,
  fixtureCatalogSchema,
  errorCatalog,
  errorCatalogSchema,
  policyActions,
  policyMatrix,
  policyMatrixSchema,
  capabilityCatalog,
  capabilityCatalogSchema,
  packageJson,
  designCatalog,
  sequenceDesign,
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
  readJson("fixtures", "catalog.json"),
  readJson("contracts", "schemas", "fixture", "fixture-scenario.schema.json"),
  readJson("contracts", "schemas", "fixture", "fixture-catalog.schema.json"),
  readJson("contracts", "errors", "catalog.json"),
  readJson("contracts", "schemas", "error", "error-catalog.schema.json"),
  readJson("contracts", "policy", "actions.json"),
  readJson("contracts", "policy", "matrix.json"),
  readJson("contracts", "schemas", "policy", "policy-matrix.schema.json"),
  readJson("contracts", "capability", "catalog.json"),
  readJson("contracts", "schemas", "capability", "capability-catalog.schema.json"),
  readJson("package.json"),
  readJson("docs", "fixtures", "catalog.json"),
  readJson("docs", "fixtures", "event-sequences.json"),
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

const ajv = new Ajv2020({
  allErrors: true,
  allowUnionTypes: true,
  strict: false
});
const validators = {
  fixture: ajv.compile(fixtureSchema),
  fixtureCatalog: ajv.compile(fixtureCatalogSchema),
  errorCatalog: ajv.compile(errorCatalogSchema),
  policyMatrix: ajv.compile(policyMatrixSchema),
  capabilityCatalog: ajv.compile(capabilityCatalogSchema)
};

function validate(name, value, source) {
  const validator = validators[name];
  if (!validator(value)) {
    throw new Error(
      `${source} failed ${name} validation:\n${ajv.errorsText(validator.errors, {
        separator: "\n"
      })}`
    );
  }
}

validate("fixtureCatalog", fixtureCatalog, "fixtures/catalog.json");
validate("errorCatalog", errorCatalog, "contracts/errors/catalog.json");
validate("policyMatrix", policyMatrix, "contracts/policy/matrix.json");
validate("capabilityCatalog", capabilityCatalog, "contracts/capability/catalog.json");

const referencedFiles = fixtureCatalog.scenarios.flatMap(
  (scenario) => scenario.fixtureFiles
);
const fixtureFiles = (
  await listFiles(fromRoot("fixtures"))
)
  .filter((file) => file.endsWith(".json"))
  .filter((file) => path.basename(file) !== "catalog.json")
  .map((file) => path.relative(fromRoot("fixtures"), file).replaceAll("\\", "/"))
  .sort();
assert(
  JSON.stringify([...referencedFiles].sort()) === JSON.stringify(fixtureFiles),
  "Fixture catalog references and generated files differ."
);

const knownErrorCodes = new Set(errorCatalog.entries.map((entry) => entry.code));
const scenarioHashes = new Map();
const fixtureByScenarioId = new Map();
const sequenceById = new Map(
  sequenceDesign.sequences.map((sequence) => [sequence.scenarioId, sequence])
);
const designScenarioById = new Map(
  designCatalog.scenarios.map((scenario) => [scenario.scenarioId, scenario])
);
for (const relativePath of fixtureFiles) {
  const fixture = await readJson("fixtures", ...relativePath.split("/"));
  validate("fixture", fixture, `fixtures/${relativePath}`);
  for (const code of fixture.errors) {
    assert(knownErrorCodes.has(code), `${relativePath} references unknown error ${code}.`);
  }
  const serialized = JSON.stringify(fixture);
  const existing = scenarioHashes.get(fixture.scenarioId);
  assert(
    existing === undefined || existing === serialized,
    `${fixture.scenarioId} entity fixtures are not deterministic copies.`
  );
  scenarioHashes.set(fixture.scenarioId, serialized);
  fixtureByScenarioId.set(fixture.scenarioId, fixture);
}

assert(
  fixtureByScenarioId.size === fixtureCatalog.scenarios.length,
  "Fixture scenarios and catalog scenarios are not one-to-one."
);
for (const catalogScenario of fixtureCatalog.scenarios) {
  const designScenario = designScenarioById.get(catalogScenario.scenarioId);
  const sequence = sequenceById.get(catalogScenario.scenarioId);
  const fixture = fixtureByScenarioId.get(catalogScenario.scenarioId);
  assert(designScenario, `Missing design scenario ${catalogScenario.scenarioId}.`);
  assert(sequence, `Missing event sequence ${catalogScenario.scenarioId}.`);
  assert(fixture, `Missing generated Fixture ${catalogScenario.scenarioId}.`);

  const expectedFiles = designScenario.entityDomains.map(
    (entityDomain) => `${catalogScenario.scenarioId}/${entityDomain}.json`
  );
  assert(
    JSON.stringify(catalogScenario) ===
      JSON.stringify({
        scenarioId: designScenario.scenarioId,
        kind: designScenario.kind,
        primaryState: designScenario.primaryState,
        views: designScenario.views,
        entityDomains: designScenario.entityDomains,
        fixtureFiles: expectedFiles
      }),
    `${catalogScenario.scenarioId} catalog metadata drifted from M0A-07 design.`
  );

  assert(
    JSON.stringify(fixture) ===
      JSON.stringify({
        scenarioId: sequence.scenarioId,
        schemaVersion: "0.1.0-candidate.1",
        description: sequence.description,
        inputCommands: sequence.inputCommands,
        initialState: sequence.initialState,
        eventSequence: sequence.eventSequence,
        finalViewModels: sequence.finalViewModels,
        errors: sequence.errors,
        permissionDecisions: sequence.permissionDecisions,
        auditEntries: sequence.auditEntries,
        undoOutcome: sequence.undoOutcome
      }),
    `${catalogScenario.scenarioId} Fixture drifted from its event-sequence design.`
  );
}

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
  "Manifest lifecycle, frozen, and gateDPassed fields drifted."
);
assert(
  capabilityCatalog.descriptors.every(
    (descriptor) =>
      descriptor.capabilityId.startsWith("mock.") &&
      descriptor.adobeCapability === false &&
      ["MOCKED", "CONTRACT_DEFINED"].includes(descriptor.maturity)
  ),
  "Capability catalog contains a non-Mock or Adobe capability claim."
);

const policyRuntimeUrl = pathToFileURL(
  fromRoot("apps", "contract-sandbox", "runtime", "policy-kernel.js")
).href;
await import(policyRuntimeUrl);
const { decide } = globalThis.ShadowStudioPolicyKernel;
const clientPolicyUrl = pathToFileURL(
  fromRoot("contracts", "generated", "typescript", "client-policy.ts")
).href;
const {
  CLIENT_POLICY_SOURCE_DIGEST,
  POLICY_ACTIONS,
  POLICY_MATRIX,
  decideClientPolicy
} = await import(clientPolicyUrl);
assert(
  CLIENT_POLICY_SOURCE_DIGEST ===
    canonicalSha256({ actions: policyActions, matrix: policyMatrix }).digest,
  "Generated client Policy source digest is stale."
);
assert(
  JSON.stringify(POLICY_ACTIONS) === JSON.stringify(policyActions) &&
    JSON.stringify(POLICY_MATRIX) === JSON.stringify(policyMatrix),
  "Generated client Policy data is stale."
);
const clientFixturesUrl = pathToFileURL(
  fromRoot("contracts", "generated", "typescript", "client-fixtures.ts")
).href;
const {
  CLIENT_FIXTURE_SOURCE_DIGEST,
  CLIENT_FIXTURE_CATALOG,
  CLIENT_FIXTURE_TASKS
} = await import(clientFixturesUrl);
const expectedClientFixtureTasks = fixtureCatalog.scenarios.map((scenario) => {
  const fixture = fixtureByScenarioId.get(scenario.scenarioId);
  return {
    scenarioId: scenario.scenarioId,
    primaryState: scenario.primaryState,
    description: fixture.description,
    inputCommands: fixture.inputCommands,
    initialState: fixture.initialState,
    eventSequence: fixture.eventSequence,
    finalViewModels: fixture.finalViewModels,
    errors: fixture.errors,
    permissionDecisions: fixture.permissionDecisions,
    auditEntries: fixture.auditEntries,
    undoOutcome: fixture.undoOutcome
  };
});
assert(
  CLIENT_FIXTURE_SOURCE_DIGEST ===
    canonicalSha256({
      catalog: fixtureCatalog,
      tasks: expectedClientFixtureTasks
    }).digest,
  "Generated client Fixture source digest is stale."
);
assert(
  JSON.stringify(CLIENT_FIXTURE_CATALOG) ===
    JSON.stringify({
      schemaVersion: fixtureCatalog.schemaVersion,
      lifecycle: fixtureCatalog.lifecycle,
      frozen: fixtureCatalog.frozen,
      scenarioCount: fixtureCatalog.coverageSummary.scenarioCount
    }) &&
    JSON.stringify(CLIENT_FIXTURE_TASKS) ===
      JSON.stringify(expectedClientFixtureTasks),
  "Generated client Fixture task data is stale."
);
const mockRuntimeUrl = pathToFileURL(
  fromRoot("apps", "contract-sandbox", "runtime", "mock-adapter.js")
).href;
await import(mockRuntimeUrl);
const { MockAdapter } = globalThis.ShadowStudioMockAdapter;
const decisions = new Set(["ALLOW", "PLAN_ONLY", "ASK", "DENY"]);
const modes = Object.keys(policyMatrix.executionModes);
const cloudLevels = Object.keys(policyMatrix.cloudLevels);
let policyCombinationCount = 0;

for (const action of policyActions.actions) {
  for (const executionMode of modes) {
    for (const cloudDataLevel of cloudLevels) {
      const result = decide({
        actionId: action.actionId,
        executionMode,
        cloudDataLevel,
        context: {},
        actions: policyActions,
        matrix: policyMatrix
      });
      const clientResult = decideClientPolicy({
        actionId: action.actionId,
        executionMode,
        cloudDataLevel,
        context: {}
      });
      policyCombinationCount += 1;
      assert(decisions.has(result.decision), "Policy Kernel returned an unknown decision.");
      assert(
        JSON.stringify(clientResult) === JSON.stringify(result),
        `Client Policy result drifted for ${action.actionId}/${executionMode}/${cloudDataLevel}.`
      );
      if (
        action.actionId === "cloud.upload_project_data" &&
        cloudDataLevel === "DISABLED"
      ) {
        assert(result.decision === "DENY", "Disabled cloud mode must deny upload.");
      }
      if (action.actionId === "asset.read_analyze") {
        assert(result.decision === "ALLOW", "Read/analyze must remain allowed.");
      }
      if (
        action.actionId === "filesystem.destructive_mutation" &&
        executionMode === "FULL_ACCESS"
      ) {
        assert(result.decision === "ASK", "Full access must not bypass destructive review.");
      }
      if (action.externalSideEffect) {
        const driftResult = decide({
          actionId: action.actionId,
          executionMode,
          cloudDataLevel,
          context: { projectDrift: true },
          actions: policyActions,
          matrix: policyMatrix
        });
        const clientDriftResult = decideClientPolicy({
          actionId: action.actionId,
          executionMode,
          cloudDataLevel,
          context: { projectDrift: true }
        });
        assert(
          driftResult.decision === "DENY",
          `Project drift must deny ${action.actionId}.`
        );
        assert(
          JSON.stringify(clientDriftResult) === JSON.stringify(driftResult),
          `Client Policy drift rule changed for ${action.actionId}.`
        );
      }
    }
  }
}

assert(policyCombinationCount === 108, "Policy exhaustive matrix must contain 108 combinations.");

const scenarioFixtureById = new Map();
for (const relativePath of fixtureFiles) {
  const fixture = await readJson("fixtures", ...relativePath.split("/"));
  if (!scenarioFixtureById.has(fixture.scenarioId)) {
    scenarioFixtureById.set(fixture.scenarioId, fixture);
  }
}
const happyFixture = scenarioFixtureById.get("happy-path");
const errorFixture = [...scenarioFixtureById.values()].find(
  (fixture) => fixture.errors.length > 0
);
assert(happyFixture, "Happy-path Fixture is required for Mock Adapter verification.");
assert(errorFixture, "An error-bearing Fixture is required for Mock Adapter verification.");

const adapter = new MockAdapter();
const happyReplay = await adapter.run(happyFixture, { stepDelay: 0 });
assert(happyReplay.status === "COMPLETED", "Happy replay must complete.");
assert(happyReplay.errorCode === null, "Happy replay cannot surface an error code.");
assert(happyReplay.errorOrigin === null, "Happy replay cannot claim an error origin.");

const scenarioReplay = await adapter.run(errorFixture, { stepDelay: 0 });
assert(scenarioReplay.status === "COMPLETED", "Scenario replay itself must complete.");
assert(
  scenarioReplay.errorCode === errorFixture.errors[0] &&
    scenarioReplay.errorOrigin === "SCENARIO",
  "Normal replay must distinguish a scenario result from injected failure."
);

const injectedReplay = await adapter.run(errorFixture, {
  injectError: true,
  stepDelay: 0
});
assert(injectedReplay.status === "FAILED", "Injected replay must fail.");
assert(
  injectedReplay.errorCode === errorFixture.errors[0] &&
    injectedReplay.errorOrigin === "INJECTED",
  "Injected replay must identify the injected error origin."
);
let invalidInjectionRejected = false;
try {
  await adapter.run(happyFixture, { injectError: true, stepDelay: 0 });
} catch (error) {
  invalidInjectionRejected =
    error instanceof RangeError && /does not declare an injectable error/.test(error.message);
}
assert(invalidInjectionRejected, "Invalid error injection must be rejected explicitly.");

const appDir = fromRoot("apps", "contract-sandbox");
const appFiles = (await listFiles(appDir)).filter((file) =>
  [".html", ".css", ".js"].includes(path.extname(file))
);
const forbiddenSourcePatterns = [
  /\bfetch\s*\(/,
  /\bXMLHttpRequest\b/,
  /\bWebSocket\b/,
  /\bindexedDB\b/,
  /\bimport\s*(?:\(|\s)/,
  /\brequire\s*\(/,
  /https?:\/\//
];
for (const file of appFiles) {
  const source = await fs.readFile(file, "utf8");
  if (path.extname(file) === ".js") {
    new vm.Script(source, { filename: path.relative(rootDir, file) });
  }
  for (const pattern of forbiddenSourcePatterns) {
    assert(
      !pattern.test(source),
      `${path.relative(rootDir, file)} violates the sandbox dependency whitelist: ${pattern}`
    );
  }
}

const generatedPath = fromRoot(
  "apps",
  "contract-sandbox",
  "generated",
  "contract-data.js"
);
const generatedSource = await fs.readFile(generatedPath, "utf8");
const generatedContext = {};
vm.runInNewContext(generatedSource, generatedContext, {
  filename: path.relative(rootDir, generatedPath)
});
const expectedGeneratedContractData = {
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
const expectedGeneratedFixtureData = {
  catalog: fixtureCatalog,
  fixtures: Object.fromEntries(
    fixtureCatalog.scenarios.map(({ scenarioId }) => [
      scenarioId,
      fixtureByScenarioId.get(scenarioId)
    ])
  )
};
assert(
  JSON.stringify(generatedContext.ShadowStudioContractData) ===
    JSON.stringify(expectedGeneratedContractData),
  "Generated contract browser bundle is missing or stale."
);
assert(
  JSON.stringify(generatedContext.ShadowStudioFixtureData) ===
    JSON.stringify(expectedGeneratedFixtureData),
  "Generated Fixture browser bundle is missing or stale."
);

assert(
  Object.keys(packageJson.dependencies ?? {}).length === 0,
  "Contract sandbox cannot have runtime package dependencies."
);
assert(
  Object.keys(packageJson.devDependencies ?? {}).every((name) => name === "ajv"),
  "Only Ajv is allowed as a contract-validation build dependency."
);

const html = await fs.readFile(fromRoot("apps", "contract-sandbox", "index.html"), "utf8");
const ids = [...html.matchAll(/\bid="([^"]+)"/g)].map((match) => match[1]);
assert(new Set(ids).size === ids.length, "Contract sandbox contains duplicate HTML IDs.");
for (const scriptSrc of [...html.matchAll(/<script\s+src="([^"]+)"/g)].map(
  (match) => match[1]
)) {
  assert(
    [
      "generated/contract-data.js",
      "runtime/policy-kernel.js",
      "runtime/mock-adapter.js",
      "app.js"
    ].includes(scriptSrc),
    `Unexpected sandbox script source: ${scriptSrc}`
  );
}

const css = await fs.readFile(fromRoot("apps", "contract-sandbox", "styles.css"), "utf8");
for (const match of css.matchAll(/border-radius\s*:\s*([^;}\n]+)/g)) {
  const value = match[1].trim();
  assert(
    /^(?:0|0px|0rem|0em)$/.test(value),
    `Sandbox introduced a non-zero border radius: ${value}.`
  );
}
assert(css.includes(".is-entering"), "Enter motion state is missing.");
assert(css.includes(".is-leaving"), "Leave motion state is missing.");
assert(css.includes("prefers-reduced-motion"), "Reduced-motion handling is missing.");

console.log(
  JSON.stringify(
    {
      status: "PASSED",
      lifecycle: manifest.lifecycle,
      fixtureScenarioCount: fixtureCatalog.coverageSummary.scenarioCount,
      fixtureFileCount: fixtureFiles.length,
      schemaValidatedFixtureCount: fixtureFiles.length,
      errorCodeCount: errorCatalog.entries.length,
      candidateErrorCodeCount: errorCatalog.entries.filter(
        (entry) => entry.entryStatus === "CANDIDATE_PLACEHOLDER"
      ).length,
      policyCombinationCount,
      clientFixtureTaskCount: CLIENT_FIXTURE_TASKS.length,
      mockReplaySemanticChecks: 4,
      mockCapabilityCount: capabilityCatalog.descriptors.length,
      runtimeDependencyCount: Object.keys(packageJson.dependencies ?? {}).length,
      externalCapabilityClaims: 0
    },
    null,
    2
  )
);
