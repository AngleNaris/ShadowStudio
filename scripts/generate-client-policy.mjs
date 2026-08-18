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

function renderClientPolicy({ actions, matrix, sourceDigest }) {
  return `// Generated from contracts/policy. Do not edit manually.
export const CLIENT_POLICY_SOURCE_DIGEST = ${JSON.stringify(sourceDigest)};

export const POLICY_ACTIONS = ${JSON.stringify(actions, null, 2)} as const;

export const POLICY_MATRIX = ${JSON.stringify(matrix, null, 2)} as const;

export type PolicyActionId =
  (typeof POLICY_ACTIONS.actions)[number]["actionId"];
export type ExecutionMode = keyof typeof POLICY_MATRIX.executionModes;
export type CloudDataLevel = keyof typeof POLICY_MATRIX.cloudLevels;
export type PermissionDecision =
  (typeof POLICY_MATRIX.precedence)[number];

export interface ClientPolicyDecision {
  readonly decision: PermissionDecision;
  readonly actionId: string;
  readonly executionMode: ExecutionMode;
  readonly cloudDataLevel: CloudDataLevel;
  readonly reasonCodes: readonly string[];
  readonly externalSideEffect: boolean;
  readonly riskClass?: string;
  readonly requiresPlanHash?: boolean;
}

const decisionStrength: Readonly<Record<PermissionDecision, number>> = {
  ALLOW: 1,
  PLAN_ONLY: 2,
  ASK: 3,
  DENY: 4,
};

function stronger(
  current: PermissionDecision,
  candidate: PermissionDecision,
): PermissionDecision {
  return decisionStrength[candidate] > decisionStrength[current]
    ? candidate
    : current;
}

function matches(
  rule: Readonly<Record<string, unknown>>,
  facts: Readonly<Record<string, unknown>>,
) {
  return Object.entries(rule).every(([key, expected]) => facts[key] === expected);
}

export function decideClientPolicy({
  actionId,
  executionMode,
  cloudDataLevel,
  context = {},
}: {
  readonly actionId: string;
  readonly executionMode: ExecutionMode;
  readonly cloudDataLevel: CloudDataLevel;
  readonly context?: Readonly<Record<string, unknown>>;
}): ClientPolicyDecision {
  const action = POLICY_ACTIONS.actions.find(
    (candidate) => candidate.actionId === actionId,
  );
  if (!action) {
    return {
      decision: "DENY",
      actionId,
      executionMode,
      cloudDataLevel,
      reasonCodes: ["UNKNOWN_ACTION"],
      externalSideEffect: false,
    };
  }

  const executionDecisions = POLICY_MATRIX.executionModes[
    executionMode
  ] as Readonly<Record<string, PermissionDecision>>;
  let decision = executionDecisions[actionId] ?? "DENY";
  const reasonCodes = [\`EXECUTION_MODE.\${executionMode}\`];

  if (action.cloudRelevant) {
    const cloudDecisions = POLICY_MATRIX.cloudLevels[
      cloudDataLevel
    ] as Readonly<Record<string, PermissionDecision>>;
    const cloudDecision = cloudDecisions[actionId] ?? "DENY";
    const next = stronger(decision, cloudDecision);
    if (next !== decision || cloudDecision === decision) {
      reasonCodes.push(\`CLOUD_DATA_LEVEL.\${cloudDataLevel}\`);
    }
    decision = next;
  }

  const facts = {
    ...context,
    externalSideEffect: action.externalSideEffect,
  };
  for (const rule of POLICY_MATRIX.contextRules) {
    if (
      !matches(
        rule.when as Readonly<Record<string, unknown>>,
        facts,
      )
    ) {
      continue;
    }
    decision = stronger(decision, rule.decision);
    reasonCodes.push(rule.reasonCode);
  }

  return {
    decision,
    actionId,
    executionMode,
    cloudDataLevel,
    reasonCodes,
    externalSideEffect: action.externalSideEffect,
    riskClass: action.riskClass,
    requiresPlanHash: action.requiresPlanHash,
  };
}
`;
}

export async function generateClientPolicy() {
  const [actions, matrix] = await Promise.all([
    readJson("contracts", "policy", "actions.json"),
    readJson("contracts", "policy", "matrix.json"),
  ]);
  assert(
    actions.schemaVersion === matrix.schemaVersion,
    "Policy actions and matrix must use the same schema version."
  );
  assert(
    actions.lifecycle === "PRE_FREEZE" &&
      matrix.lifecycle === "PRE_FREEZE" &&
      matrix.frozen === false,
    "Client policy generation only accepts the PRE_FREEZE candidate set."
  );

  const sourceDigest = canonicalSha256({ actions, matrix }).digest;
  const source = renderClientPolicy({ actions, matrix, sourceDigest });
  const target = path.join(
    rootDir,
    "contracts",
    "generated",
    "typescript",
    "client-policy.ts"
  );
  await fs.mkdir(path.dirname(target), { recursive: true });
  await fs.writeFile(target, source, "utf8");
  return { sourceDigest, target };
}

if (process.argv[1] && path.resolve(process.argv[1]) === scriptPath) {
  const result = await generateClientPolicy();
  console.log(
    JSON.stringify(
      {
        status: "GENERATED",
        lifecycle: "PRE_FREEZE",
        sourceDigest: result.sourceDigest,
        output: path.relative(rootDir, result.target).replaceAll("\\", "/"),
      },
      null,
      2
    )
  );
}
