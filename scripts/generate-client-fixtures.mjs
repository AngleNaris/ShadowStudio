import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { canonicalSha256 } from "./lib/canonical-json.mjs";

const scriptPath = fileURLToPath(import.meta.url);
const scriptDir = path.dirname(scriptPath);
const rootDir = path.resolve(scriptDir, "..");

async function readJson(...segments) {
  return JSON.parse(
    await fs.readFile(path.join(rootDir, ...segments), "utf8")
  );
}

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

function renderClientFixtures({ catalog, tasks, sourceDigest }) {
  return `// Generated from fixtures/catalog.json and scenario data. Do not edit manually.
export const CLIENT_FIXTURE_SOURCE_DIGEST = ${JSON.stringify(sourceDigest)};

export interface ClientFixtureTaskProjection {
  readonly scenarioId: string;
  readonly primaryState: string;
  readonly description: string;
  readonly inputCommands: readonly string[];
  readonly initialState: Readonly<Record<string, unknown>>;
  readonly eventSequence: readonly string[];
  readonly finalViewModels: readonly string[];
  readonly errors: readonly string[];
  readonly permissionDecisions: readonly string[];
  readonly auditEntries: readonly string[];
  readonly undoOutcome: {
    readonly status: string;
    readonly reasonCode: string | null;
  };
}

export const CLIENT_FIXTURE_CATALOG = ${JSON.stringify(
    {
      schemaVersion: catalog.schemaVersion,
      lifecycle: catalog.lifecycle,
      frozen: catalog.frozen,
      scenarioCount: catalog.coverageSummary.scenarioCount,
    },
    null,
    2
  )} as const;

export const CLIENT_FIXTURE_TASKS = ${JSON.stringify(
    tasks,
    null,
    2
  )} as const satisfies readonly ClientFixtureTaskProjection[];
`;
}

export async function generateClientFixtures() {
  const catalog = await readJson("fixtures", "catalog.json");
  assert(
    catalog.lifecycle === "PRE_FREEZE" && catalog.frozen === false,
    "Client Fixture generation only accepts the PRE_FREEZE candidate set."
  );

  const tasks = await Promise.all(
    catalog.scenarios.map(async (scenario) => {
      assert(
        scenario.fixtureFiles.length > 0,
        `${scenario.scenarioId} has no Fixture source file.`
      );
      const fixture = await readJson(
        "fixtures",
        ...scenario.fixtureFiles[0].split("/")
      );
      assert(
        fixture.scenarioId === scenario.scenarioId,
        `${scenario.scenarioId} Fixture source does not match its catalog entry.`
      );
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
        undoOutcome: fixture.undoOutcome,
      };
    })
  );
  assert(
    tasks.length === catalog.coverageSummary.scenarioCount,
    "Client Fixture task count does not match catalog coverage."
  );

  const sourceDigest = canonicalSha256({ catalog, tasks }).digest;
  const source = renderClientFixtures({ catalog, tasks, sourceDigest });
  const target = path.join(
    rootDir,
    "contracts",
    "generated",
    "typescript",
    "client-fixtures.ts"
  );
  await fs.mkdir(path.dirname(target), { recursive: true });
  await fs.writeFile(target, source, "utf8");
  return { sourceDigest, target, taskCount: tasks.length };
}

if (process.argv[1] && path.resolve(process.argv[1]) === scriptPath) {
  const result = await generateClientFixtures();
  console.log(
    JSON.stringify(
      {
        status: "GENERATED",
        lifecycle: "PRE_FREEZE",
        sourceDigest: result.sourceDigest,
        taskCount: result.taskCount,
        output: path.relative(rootDir, result.target).replaceAll("\\", "/"),
      },
      null,
      2
    )
  );
}
