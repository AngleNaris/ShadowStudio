"use strict";
globalThis.ShadowStudioContractData = {
  "manifest": {
    "contractSet": "shadowstudio-tier-1",
    "schemaVersion": "0.1.0-candidate.1",
    "protocolVersion": "1",
    "canonicalizationVersion": "1",
    "jsonSchemaDraft": "2020-12",
    "enumWireCase": "SCREAMING_SNAKE_CASE",
    "lifecycle": "PRE_FREEZE",
    "frozen": false,
    "generatedTargets": [
      "browser",
      "typescript",
      "rust",
      "python",
      "uxp"
    ],
    "sourceWorkPackages": [
      "M0A-03",
      "M0A-07",
      "M0A-08",
      "M0A-09"
    ],
    "externalCapabilitiesAllowed": false,
    "gateDPassed": false
  },
  "enums": {
    "permissionDecision": {
      "enumId": "PermissionDecision",
      "schemaVersion": "0.1.0-candidate.1",
      "lifecycle": "PRE_FREEZE",
      "values": [
        "ALLOW",
        "PLAN_ONLY",
        "ASK",
        "DENY"
      ]
    },
    "executionMode": {
      "enumId": "ExecutionMode",
      "schemaVersion": "0.1.0-candidate.1",
      "lifecycle": "PRE_FREEZE",
      "values": [
        "READ_ONLY_PLAN",
        "ASK_BEFORE_EXECUTE",
        "FULL_ACCESS"
      ]
    },
    "cloudDataLevel": {
      "enumId": "CloudDataLevel",
      "schemaVersion": "0.1.0-candidate.1",
      "lifecycle": "PRE_FREEZE",
      "values": [
        "DISABLED",
        "TEXT_METADATA",
        "SELECTED_FRAMES",
        "SELECTED_MEDIA_CLIPS"
      ]
    },
    "capabilityMaturity": {
      "enumId": "CapabilityMaturity",
      "schemaVersion": "0.1.0-candidate.1",
      "lifecycle": "PRE_FREEZE",
      "values": [
        "MOCKED",
        "CONTRACT_DEFINED",
        "TECHNICALLY_VERIFIED",
        "DISABLED"
      ]
    },
    "uiState": {
      "enumId": "UiState",
      "schemaVersion": "0.1.0-candidate.1",
      "lifecycle": "PRE_FREEZE",
      "values": [
        "READY",
        "LOADING",
        "EMPTY",
        "FAILED",
        "OFFLINE",
        "PERMISSION_REQUIRED",
        "DEGRADED",
        "PARTIAL",
        "RECOVERING"
      ]
    },
    "undoStatus": {
      "enumId": "UndoStatus",
      "schemaVersion": "0.1.0-candidate.1",
      "lifecycle": "PRE_FREEZE",
      "values": [
        "COMPENSATION_AVAILABLE",
        "COMPENSATION_REQUIRED",
        "EXPIRED",
        "NOT_APPLICABLE",
        "RECOVERY_IN_PROGRESS",
        "REQUIRES_REVIEW"
      ]
    },
    "actorType": {
      "enumId": "ActorType",
      "schemaVersion": "0.1.0-candidate.1",
      "lifecycle": "PRE_FREEZE",
      "values": [
        "HUMAN",
        "AI",
        "SYSTEM",
        "ADOBE"
      ]
    },
    "annotationAnchorState": {
      "enumId": "AnnotationAnchorState",
      "schemaVersion": "0.1.0-candidate.1",
      "lifecycle": "PRE_FREEZE",
      "values": [
        "VALID",
        "REBASED",
        "STALE",
        "AMBIGUOUS",
        "ORPHANED",
        "PROJECT_DRIFT"
      ]
    },
    "patchState": {
      "enumId": "PatchState",
      "schemaVersion": "0.1.0-candidate.1",
      "lifecycle": "PRE_FREEZE",
      "values": [
        "OPEN",
        "DIAGNOSED",
        "PATCH_PROPOSED",
        "APPROVED",
        "APPLIED",
        "VERIFIED",
        "REOPENED",
        "REJECTED",
        "STALE",
        "AMBIGUOUS",
        "RECOVERY_REQUIRED",
        "PROJECT_DRIFT"
      ]
    }
  },
  "errorCatalog": {
    "schemaVersion": "0.1.0-candidate.1",
    "lifecycle": "PRE_FREEZE",
    "frozen": false,
    "entries": [
      {
        "code": "ADOBE.PREMIERE.PROJECT_DRIFT",
        "entryStatus": "DESIGN_BASELINE",
        "messageKey": "error.adobe.premiere.project_drift",
        "category": "CONFLICT",
        "retryable": false,
        "userAction": "REVIEW_CONFLICT",
        "sensitiveDetailsAllowed": false
      },
      {
        "code": "ADOBE.PREMIERE.UNMAPPED",
        "entryStatus": "DESIGN_BASELINE",
        "messageKey": "error.adobe.premiere.unmapped",
        "category": "UNKNOWN",
        "retryable": false,
        "userAction": "OPEN_DIAGNOSTICS",
        "sensitiveDetailsAllowed": false
      },
      {
        "code": "ASSET.FILE.OFFLINE",
        "entryStatus": "DESIGN_BASELINE",
        "messageKey": "error.asset.file.offline",
        "category": "CONNECTIVITY",
        "retryable": true,
        "userAction": "RELOCATE_SOURCE",
        "sensitiveDetailsAllowed": false
      },
      {
        "code": "ASSET.FORMAT.UNSUPPORTED",
        "entryStatus": "DESIGN_BASELINE",
        "messageKey": "error.asset.format.unsupported",
        "category": "VALIDATION",
        "retryable": false,
        "userAction": "SKIP_ASSET",
        "sensitiveDetailsAllowed": false
      },
      {
        "code": "CONTEXT.PACKAGE.PROJECT_DRIFT",
        "entryStatus": "DESIGN_BASELINE",
        "messageKey": "error.context.package.project_drift",
        "category": "CONFLICT",
        "retryable": true,
        "userAction": "RECOMPILE_CONTEXT",
        "sensitiveDetailsAllowed": false
      },
      {
        "code": "CONTEXT.PROJECTION.HASH_MISMATCH",
        "entryStatus": "DESIGN_BASELINE",
        "messageKey": "error.context.projection.hash_mismatch",
        "category": "INTEGRITY",
        "retryable": true,
        "userAction": "RECOMPILE_CONTEXT",
        "sensitiveDetailsAllowed": false
      },
      {
        "code": "CONTEXT.ROOT.UNKNOWN",
        "entryStatus": "DESIGN_BASELINE",
        "messageKey": "error.context.root.unknown",
        "category": "VALIDATION",
        "retryable": true,
        "userAction": "SELECT_ROOT_DELIVERABLE",
        "sensitiveDetailsAllowed": false
      },
      {
        "code": "AUDIT.UNDO.EXPIRED",
        "entryStatus": "DESIGN_BASELINE",
        "messageKey": "error.audit.undo.expired",
        "category": "EXPIRED",
        "retryable": false,
        "userAction": "REVIEW_AUDIT",
        "sensitiveDetailsAllowed": false
      },
      {
        "code": "IDENTITY.MATCH.CONFLICT",
        "entryStatus": "DESIGN_BASELINE",
        "messageKey": "error.identity.match.conflict",
        "category": "CONFLICT",
        "retryable": false,
        "userAction": "REVIEW_IDENTITY",
        "sensitiveDetailsAllowed": false
      },
      {
        "code": "POLICY.CLOUD.BLOCKED",
        "entryStatus": "DESIGN_BASELINE",
        "messageKey": "error.policy.cloud.blocked",
        "category": "POLICY",
        "retryable": false,
        "userAction": "KEEP_LOCAL",
        "sensitiveDetailsAllowed": false
      },
      {
        "code": "POLICY.EXECUTION.APPROVAL_REQUIRED",
        "entryStatus": "DESIGN_BASELINE",
        "messageKey": "error.policy.execution.approval_required",
        "category": "POLICY",
        "retryable": true,
        "userAction": "REVIEW_PERMISSION",
        "sensitiveDetailsAllowed": false
      },
      {
        "code": "REVIEW.ANNOTATION.AMBIGUOUS",
        "entryStatus": "DESIGN_BASELINE",
        "messageKey": "error.review.annotation.ambiguous",
        "category": "CONFLICT",
        "retryable": true,
        "userAction": "CONFIRM_REBASE",
        "sensitiveDetailsAllowed": false
      },
      {
        "code": "REVIEW.ANNOTATION.ORPHANED",
        "entryStatus": "DESIGN_BASELINE",
        "messageKey": "error.review.annotation.orphaned",
        "category": "CONFLICT",
        "retryable": false,
        "userAction": "RECREATE_ANNOTATION",
        "sensitiveDetailsAllowed": false
      },
      {
        "code": "REVIEW.PATCH.VERIFICATION_FAILED",
        "entryStatus": "DESIGN_BASELINE",
        "messageKey": "error.review.patch.verification_failed",
        "category": "VALIDATION",
        "retryable": true,
        "userAction": "REOPEN_PATCH",
        "sensitiveDetailsAllowed": false
      },
      {
        "code": "SEARCH.INDEX.UNMAPPED",
        "entryStatus": "DESIGN_BASELINE",
        "messageKey": "error.search.index.unmapped",
        "category": "UNKNOWN",
        "retryable": true,
        "userAction": "RETRY",
        "sensitiveDetailsAllowed": false
      },
      {
        "code": "TASK.EXECUTION.PARTIAL",
        "entryStatus": "DESIGN_BASELINE",
        "messageKey": "error.task.execution.partial",
        "category": "PARTIAL",
        "retryable": true,
        "userAction": "REVIEW_PARTIAL_RESULT",
        "sensitiveDetailsAllowed": false
      },
      {
        "code": "TASK.RECOVERY.REQUIRED",
        "entryStatus": "DESIGN_BASELINE",
        "messageKey": "error.task.recovery.required",
        "category": "RECOVERY",
        "retryable": true,
        "userAction": "START_RECOVERY",
        "sensitiveDetailsAllowed": false
      }
    ]
  },
  "policyActions": {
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
  },
  "policyMatrix": {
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
  },
  "capabilityCatalog": {
    "schemaVersion": "0.1.0-candidate.1",
    "lifecycle": "PRE_FREEZE",
    "frozen": false,
    "tier2CapabilityIdsFrozen": false,
    "adobeSupportClaimsAllowed": false,
    "descriptors": [
      {
        "capabilityId": "mock.fixture.replay",
        "labelKey": "capability.mock.fixture_replay",
        "maturity": "MOCKED",
        "availability": "AVAILABLE",
        "disabledReasonCode": null,
        "degradationFlags": [
          "STANDARD_ARTIFACT_ONLY"
        ],
        "requiredPermissionAction": "asset.read_analyze",
        "supportsPreview": true,
        "executionMode": "READ_ONLY_PLAN",
        "fallbackArtifactTypes": [
          "FIXTURE_EVENT_LOG"
        ],
        "source": {
          "providerId": "mock-adapter",
          "protocolVersion": "1"
        },
        "adobeCapability": false
      },
      {
        "capabilityId": "mock.policy.evaluate",
        "labelKey": "capability.mock.policy_evaluate",
        "maturity": "CONTRACT_DEFINED",
        "availability": "AVAILABLE",
        "disabledReasonCode": null,
        "degradationFlags": [],
        "requiredPermissionAction": "asset.read_analyze",
        "supportsPreview": true,
        "executionMode": "READ_ONLY_PLAN",
        "fallbackArtifactTypes": [
          "POLICY_DECISION_LOG"
        ],
        "source": {
          "providerId": "policy-kernel",
          "protocolVersion": "1"
        },
        "adobeCapability": false
      },
      {
        "capabilityId": "mock.error.inject",
        "labelKey": "capability.mock.error_inject",
        "maturity": "MOCKED",
        "availability": "AVAILABLE",
        "disabledReasonCode": null,
        "degradationFlags": [
          "STANDARD_ARTIFACT_ONLY"
        ],
        "requiredPermissionAction": "asset.read_analyze",
        "supportsPreview": true,
        "executionMode": "READ_ONLY_PLAN",
        "fallbackArtifactTypes": [
          "ERROR_EVIDENCE"
        ],
        "source": {
          "providerId": "mock-adapter",
          "protocolVersion": "1"
        },
        "adobeCapability": false
      }
    ]
  }
};
globalThis.ShadowStudioFixtureData = {
  "catalog": {
    "schemaVersion": "0.1.0-candidate.1",
    "lifecycle": "PRE_FREEZE",
    "frozen": false,
    "sourceDesign": "docs/fixtures/catalog.json",
    "scenarios": [
      {
        "scenarioId": "happy-path",
        "kind": "HAPPY_PATH",
        "primaryState": "READY",
        "views": [
          "asset.library",
          "plan.list",
          "review.queue",
          "execution.tasks",
          "audit.log"
        ],
        "entityDomains": [
          "project",
          "asset",
          "search",
          "plan",
          "permission",
          "task",
          "audit-undo"
        ],
        "fixtureFiles": [
          "happy-path/project.json",
          "happy-path/asset.json",
          "happy-path/search.json",
          "happy-path/plan.json",
          "happy-path/permission.json",
          "happy-path/task.json",
          "happy-path/audit-undo.json"
        ]
      },
      {
        "scenarioId": "loading",
        "kind": "NON_HAPPY_PATH",
        "primaryState": "LOADING",
        "views": [
          "onboarding.setup",
          "asset.library",
          "identity.people",
          "quality.candidates",
          "plan.list",
          "review.queue",
          "execution.tasks",
          "audit.log",
          "settings.general"
        ],
        "entityDomains": [
          "project",
          "asset",
          "search",
          "transcript-quality",
          "identity",
          "plan",
          "permission",
          "task",
          "audit-undo",
          "system-capability"
        ],
        "fixtureFiles": [
          "loading/project.json",
          "loading/asset.json",
          "loading/search.json",
          "loading/transcript-quality.json",
          "loading/identity.json",
          "loading/plan.json",
          "loading/permission.json",
          "loading/task.json",
          "loading/audit-undo.json",
          "loading/system-capability.json"
        ]
      },
      {
        "scenarioId": "empty",
        "kind": "NON_HAPPY_PATH",
        "primaryState": "EMPTY",
        "views": [
          "asset.library",
          "identity.people",
          "quality.candidates",
          "plan.list",
          "review.queue",
          "execution.tasks",
          "audit.log"
        ],
        "entityDomains": [
          "asset",
          "search",
          "transcript-quality",
          "identity",
          "plan",
          "permission",
          "task",
          "audit-undo"
        ],
        "fixtureFiles": [
          "empty/asset.json",
          "empty/search.json",
          "empty/transcript-quality.json",
          "empty/identity.json",
          "empty/plan.json",
          "empty/permission.json",
          "empty/task.json",
          "empty/audit-undo.json"
        ]
      },
      {
        "scenarioId": "query-failed",
        "kind": "NON_HAPPY_PATH",
        "primaryState": "FAILED",
        "views": [
          "onboarding.setup",
          "asset.library",
          "identity.people",
          "quality.candidates",
          "plan.list",
          "review.queue",
          "execution.tasks",
          "audit.log",
          "settings.general"
        ],
        "entityDomains": [
          "project",
          "asset",
          "search",
          "transcript-quality",
          "identity",
          "plan",
          "permission",
          "task",
          "audit-undo",
          "system-capability"
        ],
        "fixtureFiles": [
          "query-failed/project.json",
          "query-failed/asset.json",
          "query-failed/search.json",
          "query-failed/transcript-quality.json",
          "query-failed/identity.json",
          "query-failed/plan.json",
          "query-failed/permission.json",
          "query-failed/task.json",
          "query-failed/audit-undo.json",
          "query-failed/system-capability.json"
        ]
      },
      {
        "scenarioId": "source-offline",
        "kind": "NON_HAPPY_PATH",
        "primaryState": "OFFLINE",
        "views": [
          "onboarding.setup",
          "asset.library",
          "identity.people",
          "quality.candidates",
          "execution.tasks",
          "settings.general"
        ],
        "entityDomains": [
          "project",
          "asset",
          "search",
          "transcript-quality",
          "identity",
          "task",
          "system-capability"
        ],
        "fixtureFiles": [
          "source-offline/project.json",
          "source-offline/asset.json",
          "source-offline/search.json",
          "source-offline/transcript-quality.json",
          "source-offline/identity.json",
          "source-offline/task.json",
          "source-offline/system-capability.json"
        ]
      },
      {
        "scenarioId": "permission-denied",
        "kind": "NON_HAPPY_PATH",
        "primaryState": "PERMISSION_REQUIRED",
        "views": [
          "onboarding.setup",
          "asset.library",
          "identity.people",
          "quality.candidates",
          "plan.list",
          "review.queue",
          "execution.tasks",
          "audit.log",
          "settings.general"
        ],
        "entityDomains": [
          "project",
          "asset",
          "identity",
          "plan",
          "permission",
          "task",
          "audit-undo",
          "system-capability"
        ],
        "fixtureFiles": [
          "permission-denied/project.json",
          "permission-denied/asset.json",
          "permission-denied/identity.json",
          "permission-denied/plan.json",
          "permission-denied/permission.json",
          "permission-denied/task.json",
          "permission-denied/audit-undo.json",
          "permission-denied/system-capability.json"
        ]
      },
      {
        "scenarioId": "cloud-blocked",
        "kind": "NON_HAPPY_PATH",
        "primaryState": "DEGRADED",
        "views": [
          "onboarding.setup",
          "asset.library",
          "plan.list",
          "review.queue",
          "audit.log",
          "settings.general"
        ],
        "entityDomains": [
          "search",
          "plan",
          "permission",
          "audit-undo",
          "system-capability"
        ],
        "fixtureFiles": [
          "cloud-blocked/search.json",
          "cloud-blocked/plan.json",
          "cloud-blocked/permission.json",
          "cloud-blocked/audit-undo.json",
          "cloud-blocked/system-capability.json"
        ]
      },
      {
        "scenarioId": "unsupported-media",
        "kind": "NON_HAPPY_PATH",
        "primaryState": "FAILED",
        "views": [
          "onboarding.setup",
          "asset.library",
          "quality.candidates",
          "audit.log"
        ],
        "entityDomains": [
          "project",
          "asset",
          "transcript-quality",
          "audit-undo"
        ],
        "fixtureFiles": [
          "unsupported-media/project.json",
          "unsupported-media/asset.json",
          "unsupported-media/transcript-quality.json",
          "unsupported-media/audit-undo.json"
        ]
      },
      {
        "scenarioId": "low-confidence",
        "kind": "NON_HAPPY_PATH",
        "primaryState": "DEGRADED",
        "views": [
          "identity.people",
          "quality.candidates",
          "plan.list",
          "review.queue"
        ],
        "entityDomains": [
          "search",
          "transcript-quality",
          "identity",
          "plan",
          "permission"
        ],
        "fixtureFiles": [
          "low-confidence/search.json",
          "low-confidence/transcript-quality.json",
          "low-confidence/identity.json",
          "low-confidence/plan.json",
          "low-confidence/permission.json"
        ]
      },
      {
        "scenarioId": "identity-conflict",
        "kind": "NON_HAPPY_PATH",
        "primaryState": "FAILED",
        "views": [
          "identity.people",
          "review.queue",
          "audit.log"
        ],
        "entityDomains": [
          "identity",
          "permission",
          "audit-undo"
        ],
        "fixtureFiles": [
          "identity-conflict/identity.json",
          "identity-conflict/permission.json",
          "identity-conflict/audit-undo.json"
        ]
      },
      {
        "scenarioId": "project-drift",
        "kind": "NON_HAPPY_PATH",
        "primaryState": "FAILED",
        "views": [
          "plan.list",
          "review.queue",
          "execution.tasks",
          "audit.log"
        ],
        "entityDomains": [
          "project",
          "plan",
          "permission",
          "task",
          "audit-undo",
          "system-capability"
        ],
        "fixtureFiles": [
          "project-drift/project.json",
          "project-drift/plan.json",
          "project-drift/permission.json",
          "project-drift/task.json",
          "project-drift/audit-undo.json",
          "project-drift/system-capability.json"
        ]
      },
      {
        "scenarioId": "task-partial",
        "kind": "NON_HAPPY_PATH",
        "primaryState": "PARTIAL",
        "views": [
          "onboarding.setup",
          "asset.library",
          "identity.people",
          "quality.candidates",
          "plan.list",
          "review.queue",
          "execution.tasks",
          "audit.log",
          "settings.general"
        ],
        "entityDomains": [
          "project",
          "asset",
          "plan",
          "permission",
          "task",
          "audit-undo",
          "system-capability"
        ],
        "fixtureFiles": [
          "task-partial/project.json",
          "task-partial/asset.json",
          "task-partial/plan.json",
          "task-partial/permission.json",
          "task-partial/task.json",
          "task-partial/audit-undo.json",
          "task-partial/system-capability.json"
        ]
      },
      {
        "scenarioId": "cancel-and-recover",
        "kind": "NON_HAPPY_PATH",
        "primaryState": "RECOVERING",
        "views": [
          "onboarding.setup",
          "asset.library",
          "identity.people",
          "quality.candidates",
          "plan.list",
          "review.queue",
          "execution.tasks",
          "audit.log",
          "settings.general"
        ],
        "entityDomains": [
          "project",
          "asset",
          "plan",
          "permission",
          "task",
          "audit-undo",
          "system-capability"
        ],
        "fixtureFiles": [
          "cancel-and-recover/project.json",
          "cancel-and-recover/asset.json",
          "cancel-and-recover/plan.json",
          "cancel-and-recover/permission.json",
          "cancel-and-recover/task.json",
          "cancel-and-recover/audit-undo.json",
          "cancel-and-recover/system-capability.json"
        ]
      },
      {
        "scenarioId": "undo-expired",
        "kind": "NON_HAPPY_PATH",
        "primaryState": "FAILED",
        "views": [
          "review.queue",
          "execution.tasks",
          "audit.log"
        ],
        "entityDomains": [
          "permission",
          "task",
          "audit-undo"
        ],
        "fixtureFiles": [
          "undo-expired/permission.json",
          "undo-expired/task.json",
          "undo-expired/audit-undo.json"
        ]
      },
      {
        "scenarioId": "adobe-unavailable",
        "kind": "NON_HAPPY_PATH",
        "primaryState": "DEGRADED",
        "views": [
          "onboarding.setup",
          "asset.library",
          "plan.list",
          "review.queue",
          "execution.tasks",
          "audit.log",
          "settings.general"
        ],
        "entityDomains": [
          "project",
          "asset",
          "plan",
          "permission",
          "task",
          "audit-undo",
          "system-capability"
        ],
        "fixtureFiles": [
          "adobe-unavailable/project.json",
          "adobe-unavailable/asset.json",
          "adobe-unavailable/plan.json",
          "adobe-unavailable/permission.json",
          "adobe-unavailable/task.json",
          "adobe-unavailable/audit-undo.json",
          "adobe-unavailable/system-capability.json"
        ]
      }
    ],
    "uiStateCoverage": {
      "onboarding.setup": {
        "LOADING": "loading",
        "EMPTY": null,
        "FAILED": "query-failed",
        "OFFLINE": "source-offline",
        "PERMISSION_REQUIRED": "permission-denied",
        "DEGRADED": "adobe-unavailable",
        "PARTIAL": "task-partial",
        "RECOVERING": "cancel-and-recover"
      },
      "asset.library": {
        "LOADING": "loading",
        "EMPTY": "empty",
        "FAILED": "query-failed",
        "OFFLINE": "source-offline",
        "PERMISSION_REQUIRED": "permission-denied",
        "DEGRADED": "cloud-blocked",
        "PARTIAL": "task-partial",
        "RECOVERING": "cancel-and-recover"
      },
      "identity.people": {
        "LOADING": "loading",
        "EMPTY": "empty",
        "FAILED": "identity-conflict",
        "OFFLINE": "source-offline",
        "PERMISSION_REQUIRED": "permission-denied",
        "DEGRADED": "low-confidence",
        "PARTIAL": "task-partial",
        "RECOVERING": "cancel-and-recover"
      },
      "quality.candidates": {
        "LOADING": "loading",
        "EMPTY": "empty",
        "FAILED": "unsupported-media",
        "OFFLINE": "source-offline",
        "PERMISSION_REQUIRED": "permission-denied",
        "DEGRADED": "low-confidence",
        "PARTIAL": "task-partial",
        "RECOVERING": "cancel-and-recover"
      },
      "plan.list": {
        "LOADING": "loading",
        "EMPTY": "empty",
        "FAILED": "project-drift",
        "OFFLINE": null,
        "PERMISSION_REQUIRED": "permission-denied",
        "DEGRADED": "adobe-unavailable",
        "PARTIAL": "task-partial",
        "RECOVERING": "cancel-and-recover"
      },
      "review.queue": {
        "LOADING": "loading",
        "EMPTY": "empty",
        "FAILED": "project-drift",
        "OFFLINE": null,
        "PERMISSION_REQUIRED": "permission-denied",
        "DEGRADED": "cloud-blocked",
        "PARTIAL": "task-partial",
        "RECOVERING": "cancel-and-recover"
      },
      "execution.tasks": {
        "LOADING": "loading",
        "EMPTY": "empty",
        "FAILED": "project-drift",
        "OFFLINE": "source-offline",
        "PERMISSION_REQUIRED": "permission-denied",
        "DEGRADED": "adobe-unavailable",
        "PARTIAL": "task-partial",
        "RECOVERING": "cancel-and-recover"
      },
      "audit.log": {
        "LOADING": "loading",
        "EMPTY": "empty",
        "FAILED": "undo-expired",
        "OFFLINE": null,
        "PERMISSION_REQUIRED": "permission-denied",
        "DEGRADED": "cloud-blocked",
        "PARTIAL": "task-partial",
        "RECOVERING": "cancel-and-recover"
      },
      "settings.general": {
        "LOADING": "loading",
        "EMPTY": null,
        "FAILED": "query-failed",
        "OFFLINE": "source-offline",
        "PERMISSION_REQUIRED": "permission-denied",
        "DEGRADED": "cloud-blocked",
        "PARTIAL": "task-partial",
        "RECOVERING": "cancel-and-recover"
      }
    },
    "coverageSummary": {
      "scenarioCount": 15,
      "nonHappyScenarioCount": 14,
      "fixtureFileCount": 97,
      "applicableCells": 67,
      "coveredCells": 67,
      "coveragePercent": 100,
      "entityDomainCount": 10
    }
  },
  "fixtures": {
    "happy-path": {
      "scenarioId": "happy-path",
      "schemaVersion": "0.1.0-candidate.1",
      "description": "从素材搜索到计划、授权、执行与审计的 Mock 闭环，不代表 Adobe 写入已验证。",
      "inputCommands": [
        "RunSearch",
        "AddSearchResultsToPlan",
        "SubmitPlan",
        "ApprovePlan",
        "RequestGrant",
        "ApproveGrant",
        "ExecutePlan"
      ],
      "initialState": {
        "viewId": "asset.library",
        "uiState": "READY",
        "capabilityMaturity": "MOCKED",
        "adobeState": "READY_READONLY"
      },
      "eventSequence": [
        "SEARCH_REQUESTED",
        "SEARCH_COMPLETED",
        "PLAN_CREATED",
        "PLAN_VALIDATED",
        "PLAN_APPROVED",
        "PERMISSION_DECIDED",
        "GRANT_CREATED",
        "TASK_QUEUED",
        "TASK_STARTED",
        "TASK_SUCCEEDED"
      ],
      "finalViewModels": [
        "SearchResultsView",
        "PlanDetailView",
        "PermissionRequestView",
        "ExecutionTaskView",
        "AuditLogView"
      ],
      "errors": [],
      "permissionDecisions": [
        "ASK",
        "ALLOW"
      ],
      "auditEntries": [
        "SEARCH_COMPLETED",
        "PLAN_APPROVED",
        "GRANT_CREATED",
        "TASK_SUCCEEDED"
      ],
      "undoOutcome": {
        "status": "COMPENSATION_AVAILABLE",
        "reasonCode": null
      }
    },
    "loading": {
      "scenarioId": "loading",
      "schemaVersion": "0.1.0-candidate.1",
      "description": "查询尚未完成时保留页面范围、稳定骨架和禁用操作。",
      "inputCommands": [
        "OpenProject"
      ],
      "initialState": {
        "uiState": "LOADING",
        "sourceRevisionId": null
      },
      "eventSequence": [
        "PROJECT_OPEN_REQUESTED"
      ],
      "finalViewModels": [
        "ProjectSummaryView",
        "CapabilitySummaryView"
      ],
      "errors": [],
      "permissionDecisions": [],
      "auditEntries": [],
      "undoOutcome": {
        "status": "NOT_APPLICABLE",
        "reasonCode": "NO_SIDE_EFFECT"
      }
    },
    "empty": {
      "scenarioId": "empty",
      "schemaVersion": "0.1.0-candidate.1",
      "description": "查询成功但没有实体，保留过滤条件和可执行的下一步动作。",
      "inputCommands": [
        "RunSearch"
      ],
      "initialState": {
        "viewId": "asset.library",
        "uiState": "LOADING",
        "query": "不存在的素材条件"
      },
      "eventSequence": [
        "SEARCH_REQUESTED",
        "SEARCH_COMPLETED"
      ],
      "finalViewModels": [
        "SearchResultsView",
        "AssetLibraryView"
      ],
      "errors": [],
      "permissionDecisions": [],
      "auditEntries": [
        "SEARCH_COMPLETED"
      ],
      "undoOutcome": {
        "status": "NOT_APPLICABLE",
        "reasonCode": "READ_ONLY_QUERY"
      }
    },
    "query-failed": {
      "scenarioId": "query-failed",
      "schemaVersion": "0.1.0-candidate.1",
      "description": "ViewModel 查询失败，显示错误码、correlation ID、重试与返回动作。",
      "inputCommands": [
        "RunSearch"
      ],
      "initialState": {
        "uiState": "LOADING",
        "queryService": "AVAILABLE"
      },
      "eventSequence": [
        "SEARCH_REQUESTED",
        "SEARCH_FAILED"
      ],
      "finalViewModels": [
        "SearchResultsView",
        "CapabilitySummaryView"
      ],
      "errors": [
        "SEARCH.INDEX.UNMAPPED"
      ],
      "permissionDecisions": [],
      "auditEntries": [
        "SEARCH_FAILED"
      ],
      "undoOutcome": {
        "status": "NOT_APPLICABLE",
        "reasonCode": "NO_SIDE_EFFECT"
      }
    },
    "source-offline": {
      "scenarioId": "source-offline",
      "schemaVersion": "0.1.0-candidate.1",
      "description": "外接盘或源素材不可达，索引与证据仍可读并提供重新定位入口。",
      "inputCommands": [
        "RefreshAssetIndex"
      ],
      "initialState": {
        "uiState": "READY",
        "assetState": "INDEXED",
        "sourceMounted": false
      },
      "eventSequence": [
        "ASSET_MARKED_OFFLINE",
        "DEGRADATION_CHANGED"
      ],
      "finalViewModels": [
        "AssetLibraryView",
        "AssetInspectorView",
        "CapabilitySummaryView"
      ],
      "errors": [
        "ASSET.FILE.OFFLINE"
      ],
      "permissionDecisions": [
        "PLAN_ONLY"
      ],
      "auditEntries": [
        "ASSET_MARKED_OFFLINE"
      ],
      "undoOutcome": {
        "status": "NOT_APPLICABLE",
        "reasonCode": "EXTERNAL_SOURCE_UNAVAILABLE"
      }
    },
    "permission-denied": {
      "scenarioId": "permission-denied",
      "schemaVersion": "0.1.0-candidate.1",
      "description": "Policy 返回 ASK 后由用户拒绝，任何外部副作用都不得开始。",
      "inputCommands": [
        "RequestGrant",
        "DenyGrant"
      ],
      "initialState": {
        "uiState": "PERMISSION_REQUIRED",
        "grantStatus": "PENDING"
      },
      "eventSequence": [
        "PERMISSION_DECIDED"
      ],
      "finalViewModels": [
        "ReviewQueueView",
        "PermissionRequestView",
        "AuditLogView"
      ],
      "errors": [
        "POLICY.EXECUTION.APPROVAL_REQUIRED"
      ],
      "permissionDecisions": [
        "ASK",
        "DENY"
      ],
      "auditEntries": [
        "PERMISSION_DECIDED"
      ],
      "undoOutcome": {
        "status": "NOT_APPLICABLE",
        "reasonCode": "NO_SIDE_EFFECT"
      }
    },
    "cloud-blocked": {
      "scenarioId": "cloud-blocked",
      "schemaVersion": "0.1.0-candidate.1",
      "description": "云数据级别禁止外发，查询与分析切换到本地能力或标准工件。",
      "inputCommands": [
        "RunSearch",
        "UpdateCloudDataLevel"
      ],
      "initialState": {
        "uiState": "READY",
        "cloudDataLevel": "DISABLED"
      },
      "eventSequence": [
        "PERMISSION_DECIDED",
        "DEGRADATION_CHANGED",
        "SEARCH_COMPLETED"
      ],
      "finalViewModels": [
        "SearchResultsView",
        "SettingsDiagnosticsView",
        "CapabilitySummaryView",
        "AuditLogView"
      ],
      "errors": [
        "POLICY.CLOUD.BLOCKED"
      ],
      "permissionDecisions": [
        "DENY",
        "PLAN_ONLY"
      ],
      "auditEntries": [
        "DEGRADATION_CHANGED",
        "SEARCH_COMPLETED"
      ],
      "undoOutcome": {
        "status": "NOT_APPLICABLE",
        "reasonCode": "READ_ONLY_QUERY"
      }
    },
    "unsupported-media": {
      "scenarioId": "unsupported-media",
      "schemaVersion": "0.1.0-candidate.1",
      "description": "不支持的媒体被明确拒绝并进入失败清单，不静默跳过。",
      "inputCommands": [
        "ImportFolder",
        "RefreshAssetIndex"
      ],
      "initialState": {
        "uiState": "LOADING",
        "assetState": "DISCOVERED"
      },
      "eventSequence": [
        "ASSET_DISCOVERED",
        "ASSET_REJECTED"
      ],
      "finalViewModels": [
        "AssetLibraryView",
        "AssetInspectorView",
        "AuditLogView"
      ],
      "errors": [
        "ASSET.FORMAT.UNSUPPORTED"
      ],
      "permissionDecisions": [
        "ALLOW"
      ],
      "auditEntries": [
        "ASSET_REJECTED"
      ],
      "undoOutcome": {
        "status": "NOT_APPLICABLE",
        "reasonCode": "NO_IMPORTED_ENTITY"
      }
    },
    "low-confidence": {
      "scenarioId": "low-confidence",
      "schemaVersion": "0.1.0-candidate.1",
      "description": "转写、NG 或身份候选低于门槛，保持 Unknown 或等待人工复核。",
      "inputCommands": [
        "RequestTranscript",
        "ReviewNgCandidate",
        "ReviewIdentityCandidate"
      ],
      "initialState": {
        "uiState": "READY",
        "confidenceBand": "LOW"
      },
      "eventSequence": [
        "PROPOSAL_CREATED",
        "DEGRADATION_CHANGED"
      ],
      "finalViewModels": [
        "IdentityWorkspaceView",
        "QualityCandidateListView",
        "ReviewQueueView",
        "CapabilitySummaryView"
      ],
      "errors": [],
      "permissionDecisions": [
        "PLAN_ONLY"
      ],
      "auditEntries": [
        "PROPOSAL_CREATED"
      ],
      "undoOutcome": {
        "status": "NOT_APPLICABLE",
        "reasonCode": "PROPOSAL_NOT_CONFIRMED"
      }
    },
    "identity-conflict": {
      "scenarioId": "identity-conflict",
      "schemaVersion": "0.1.0-candidate.1",
      "description": "声纹与人脸候选冲突，停止自动合并并要求人工选择或拆分。",
      "inputCommands": [
        "MergeIdentityClusters"
      ],
      "initialState": {
        "uiState": "READY",
        "proposalState": "PENDING"
      },
      "eventSequence": [
        "IDENTITY_CONFLICT_DETECTED",
        "PROPOSAL_CREATED"
      ],
      "finalViewModels": [
        "IdentityWorkspaceView",
        "ReviewQueueView",
        "AuditLogView"
      ],
      "errors": [
        "IDENTITY.MATCH.CONFLICT"
      ],
      "permissionDecisions": [
        "ASK"
      ],
      "auditEntries": [
        "IDENTITY_CONFLICT_DETECTED"
      ],
      "undoOutcome": {
        "status": "NOT_APPLICABLE",
        "reasonCode": "MERGE_NOT_APPLIED"
      }
    },
    "project-drift": {
      "scenarioId": "project-drift",
      "schemaVersion": "0.1.0-candidate.1",
      "description": "执行前或执行中发现 Adobe 工程指纹变化，立即停止后续写入。",
      "inputCommands": [
        "ExecutePlan",
        "ResolveConflict"
      ],
      "initialState": {
        "uiState": "READY",
        "taskState": "QUEUED",
        "adobeState": "READY_WRITE"
      },
      "eventSequence": [
        "TASK_QUEUED",
        "TASK_STARTED",
        "PROJECT_DRIFT_DETECTED",
        "TASK_RECOVERY_REQUIRED"
      ],
      "finalViewModels": [
        "PlanDetailView",
        "ReviewQueueView",
        "ExecutionTaskView",
        "AuditLogView",
        "CapabilitySummaryView"
      ],
      "errors": [
        "ADOBE.PREMIERE.PROJECT_DRIFT"
      ],
      "permissionDecisions": [
        "ALLOW",
        "ASK"
      ],
      "auditEntries": [
        "PROJECT_DRIFT_DETECTED",
        "TASK_RECOVERY_REQUIRED"
      ],
      "undoOutcome": {
        "status": "REQUIRES_REVIEW",
        "reasonCode": "EXTERNAL_PROJECT_CHANGED"
      }
    },
    "task-partial": {
      "scenarioId": "task-partial",
      "schemaVersion": "0.1.0-candidate.1",
      "description": "复合任务部分成功，列出已完成步骤、未完成步骤和已发生副作用。",
      "inputCommands": [
        "ExecutePlan",
        "RetryTask"
      ],
      "initialState": {
        "uiState": "READY",
        "taskState": "QUEUED"
      },
      "eventSequence": [
        "TASK_QUEUED",
        "TASK_STARTED",
        "TASK_PARTIAL"
      ],
      "finalViewModels": [
        "ExecutionTaskListView",
        "ExecutionTaskView",
        "AuditLogView",
        "CapabilitySummaryView"
      ],
      "errors": [
        "TASK.EXECUTION.PARTIAL"
      ],
      "permissionDecisions": [
        "ALLOW",
        "ASK"
      ],
      "auditEntries": [
        "TASK_STARTED",
        "TASK_PARTIAL"
      ],
      "undoOutcome": {
        "status": "COMPENSATION_REQUIRED",
        "reasonCode": "PARTIAL_EXTERNAL_EFFECTS"
      }
    },
    "cancel-and-recover": {
      "scenarioId": "cancel-and-recover",
      "schemaVersion": "0.1.0-candidate.1",
      "description": "用户取消任务后保留已完成结果，并从 Journal 与 Adapter 回读恢复。",
      "inputCommands": [
        "CancelTask",
        "ResumeRecovery"
      ],
      "initialState": {
        "uiState": "READY",
        "taskState": "RUNNING"
      },
      "eventSequence": [
        "TASK_CANCEL_REQUESTED",
        "TASK_PARTIAL",
        "TASK_RECOVERY_REQUIRED",
        "TASK_RECOVERY_STARTED"
      ],
      "finalViewModels": [
        "ExecutionTaskListView",
        "ExecutionTaskView",
        "AuditLogView",
        "CapabilitySummaryView"
      ],
      "errors": [
        "TASK.RECOVERY.REQUIRED"
      ],
      "permissionDecisions": [
        "ALLOW",
        "ASK"
      ],
      "auditEntries": [
        "TASK_CANCEL_REQUESTED",
        "TASK_RECOVERY_REQUIRED",
        "TASK_RECOVERY_STARTED"
      ],
      "undoOutcome": {
        "status": "RECOVERY_IN_PROGRESS",
        "reasonCode": "VERIFY_EXTERNAL_EFFECTS"
      }
    },
    "undo-expired": {
      "scenarioId": "undo-expired",
      "schemaVersion": "0.1.0-candidate.1",
      "description": "Undo 请求超过有效期或无法安全补偿，明确说明原因且不伪造恢复。",
      "inputCommands": [
        "RequestUndo"
      ],
      "initialState": {
        "uiState": "READY",
        "undoWindowState": "EXPIRED"
      },
      "eventSequence": [
        "UNDO_REQUESTED",
        "UNDO_REJECTED"
      ],
      "finalViewModels": [
        "ReviewQueueView",
        "ExecutionTaskView",
        "AuditLogView"
      ],
      "errors": [
        "AUDIT.UNDO.EXPIRED"
      ],
      "permissionDecisions": [
        "DENY"
      ],
      "auditEntries": [
        "UNDO_REQUESTED",
        "UNDO_REJECTED"
      ],
      "undoOutcome": {
        "status": "EXPIRED",
        "reasonCode": "UNDO_WINDOW_EXPIRED"
      }
    },
    "adobe-unavailable": {
      "scenarioId": "adobe-unavailable",
      "schemaVersion": "0.1.0-candidate.1",
      "description": "Adobe 未连接或版本不可用，禁止直接执行并保留计划与标准工件路径。",
      "inputCommands": [
        "ExecutePlan"
      ],
      "initialState": {
        "uiState": "READY",
        "adobeState": "UNAVAILABLE",
        "capabilityMaturity": "CONTRACT_DEFINED"
      },
      "eventSequence": [
        "CAPABILITY_SNAPSHOT_UPDATED",
        "DEGRADATION_CHANGED"
      ],
      "finalViewModels": [
        "ProjectSummaryView",
        "PlanDetailView",
        "ReviewQueueView",
        "ExecutionTaskView",
        "SettingsDiagnosticsView",
        "CapabilitySummaryView",
        "AuditLogView"
      ],
      "errors": [
        "ADOBE.PREMIERE.UNMAPPED"
      ],
      "permissionDecisions": [
        "PLAN_ONLY"
      ],
      "auditEntries": [
        "CAPABILITY_SNAPSHOT_UPDATED",
        "DEGRADATION_CHANGED"
      ],
      "undoOutcome": {
        "status": "NOT_APPLICABLE",
        "reasonCode": "EXECUTION_NOT_STARTED"
      }
    }
  }
};
