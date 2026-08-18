// Generated from contracts/policy. Do not edit manually.
export const CLIENT_POLICY_SOURCE_DIGEST = "sha256:f96f29455b8d1de537a7bb61b68a29e20adf257dd98d836d56d72b2ff3a5c95f";

export const POLICY_ACTIONS = {
  "schemaVersion": "0.1.0-candidate.1",
  "lifecycle": "PRE_FREEZE",
  "actions": [
    {
      "actionId": "asset.read_analyze",
      "label": "读取和分析素材",
      "riskClass": "LOW",
      "externalSideEffect": false,
      "cloudRelevant": false,
      "requiresPlanHash": false,
      "defaultReversibility": "NOT_APPLICABLE"
    },
    {
      "actionId": "app.write_private_cache",
      "label": "写入应用私有缓存",
      "riskClass": "LOW",
      "externalSideEffect": false,
      "cloudRelevant": false,
      "requiresPlanHash": false,
      "defaultReversibility": "REBUILD"
    },
    {
      "actionId": "domain.confirm_local_metadata",
      "label": "确认本地标签、人物关系和集合",
      "riskClass": "MEDIUM",
      "externalSideEffect": false,
      "cloudRelevant": false,
      "requiresPlanHash": true,
      "defaultReversibility": "COMPENSATE"
    },
    {
      "actionId": "adobe.create_agent_object",
      "label": "创建新的 Premiere 序列或 AE Comp",
      "riskClass": "MEDIUM",
      "externalSideEffect": true,
      "cloudRelevant": false,
      "requiresPlanHash": true,
      "defaultReversibility": "COMPENSATE"
    },
    {
      "actionId": "adobe.modify_agent_object",
      "label": "修改 Agent 已创建对象",
      "riskClass": "MEDIUM",
      "externalSideEffect": true,
      "cloudRelevant": false,
      "requiresPlanHash": true,
      "defaultReversibility": "COMPENSATE"
    },
    {
      "actionId": "adobe.modify_user_object",
      "label": "修改用户既有 Adobe 对象",
      "riskClass": "HIGH",
      "externalSideEffect": true,
      "cloudRelevant": false,
      "requiresPlanHash": true,
      "defaultReversibility": "SNAPSHOT_OR_COMPENSATE"
    },
    {
      "actionId": "filesystem.destructive_mutation",
      "label": "删除、覆盖、物理移动或重命名",
      "riskClass": "CRITICAL",
      "externalSideEffect": true,
      "cloudRelevant": false,
      "requiresPlanHash": true,
      "defaultReversibility": "REQUIRES_REVIEW"
    },
    {
      "actionId": "system.execute_generated_code",
      "label": "执行 LLM 生成脚本或外部命令",
      "riskClass": "CRITICAL",
      "externalSideEffect": true,
      "cloudRelevant": false,
      "requiresPlanHash": true,
      "defaultReversibility": "REQUIRES_REVIEW"
    },
    {
      "actionId": "cloud.upload_project_data",
      "label": "上传项目数据到云端",
      "riskClass": "HIGH",
      "externalSideEffect": true,
      "cloudRelevant": true,
      "requiresPlanHash": true,
      "defaultReversibility": "NOT_REVERSIBLE"
    }
  ]
} as const;

export const POLICY_MATRIX = {
  "schemaVersion": "0.1.0-candidate.1",
  "lifecycle": "PRE_FREEZE",
  "frozen": false,
  "precedence": [
    "DENY",
    "ASK",
    "PLAN_ONLY",
    "ALLOW"
  ],
  "executionModes": {
    "READ_ONLY_PLAN": {
      "asset.read_analyze": "ALLOW",
      "app.write_private_cache": "ALLOW",
      "domain.confirm_local_metadata": "PLAN_ONLY",
      "adobe.create_agent_object": "PLAN_ONLY",
      "adobe.modify_agent_object": "PLAN_ONLY",
      "adobe.modify_user_object": "PLAN_ONLY",
      "filesystem.destructive_mutation": "DENY",
      "system.execute_generated_code": "DENY",
      "cloud.upload_project_data": "PLAN_ONLY"
    },
    "ASK_BEFORE_EXECUTE": {
      "asset.read_analyze": "ALLOW",
      "app.write_private_cache": "ALLOW",
      "domain.confirm_local_metadata": "ASK",
      "adobe.create_agent_object": "ASK",
      "adobe.modify_agent_object": "ASK",
      "adobe.modify_user_object": "ASK",
      "filesystem.destructive_mutation": "ASK",
      "system.execute_generated_code": "ASK",
      "cloud.upload_project_data": "ASK"
    },
    "FULL_ACCESS": {
      "asset.read_analyze": "ALLOW",
      "app.write_private_cache": "ALLOW",
      "domain.confirm_local_metadata": "ALLOW",
      "adobe.create_agent_object": "ALLOW",
      "adobe.modify_agent_object": "ALLOW",
      "adobe.modify_user_object": "ASK",
      "filesystem.destructive_mutation": "ASK",
      "system.execute_generated_code": "ASK",
      "cloud.upload_project_data": "ASK"
    }
  },
  "cloudLevels": {
    "DISABLED": {
      "cloud.upload_project_data": "DENY"
    },
    "TEXT_METADATA": {
      "cloud.upload_project_data": "ASK"
    },
    "SELECTED_FRAMES": {
      "cloud.upload_project_data": "ASK"
    },
    "SELECTED_MEDIA_CLIPS": {
      "cloud.upload_project_data": "ASK"
    }
  },
  "contextRules": [
    {
      "ruleId": "project-drift-blocks-external-effects",
      "when": {
        "projectDrift": true,
        "externalSideEffect": true
      },
      "decision": "DENY",
      "reasonCode": "ADOBE.PREMIERE.PROJECT_DRIFT"
    }
  ]
} as const;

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
  const reasonCodes = [`EXECUTION_MODE.${executionMode}`];

  if (action.cloudRelevant) {
    const cloudDecisions = POLICY_MATRIX.cloudLevels[
      cloudDataLevel
    ] as Readonly<Record<string, PermissionDecision>>;
    const cloudDecision = cloudDecisions[actionId] ?? "DENY";
    const next = stronger(decision, cloudDecision);
    if (next !== decision || cloudDecision === decision) {
      reasonCodes.push(`CLOUD_DATA_LEVEL.${cloudDataLevel}`);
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
