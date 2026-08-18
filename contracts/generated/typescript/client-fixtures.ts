// Generated from fixtures/catalog.json and scenario data. Do not edit manually.
export const CLIENT_FIXTURE_SOURCE_DIGEST = "sha256:fe7896906dd86bca5a7ed41b8b9905d0e71462bfe10eacadebe2225ed1924835";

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

export const CLIENT_FIXTURE_CATALOG = {
  "schemaVersion": "0.1.0-candidate.1",
  "lifecycle": "PRE_FREEZE",
  "frozen": false,
  "scenarioCount": 15
} as const;

export const CLIENT_FIXTURE_TASKS = [
  {
    "scenarioId": "happy-path",
    "primaryState": "READY",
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
  {
    "scenarioId": "loading",
    "primaryState": "LOADING",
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
  {
    "scenarioId": "empty",
    "primaryState": "EMPTY",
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
  {
    "scenarioId": "query-failed",
    "primaryState": "FAILED",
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
  {
    "scenarioId": "source-offline",
    "primaryState": "OFFLINE",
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
  {
    "scenarioId": "permission-denied",
    "primaryState": "PERMISSION_REQUIRED",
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
  {
    "scenarioId": "cloud-blocked",
    "primaryState": "DEGRADED",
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
  {
    "scenarioId": "unsupported-media",
    "primaryState": "FAILED",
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
  {
    "scenarioId": "low-confidence",
    "primaryState": "DEGRADED",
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
  {
    "scenarioId": "identity-conflict",
    "primaryState": "FAILED",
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
  {
    "scenarioId": "project-drift",
    "primaryState": "FAILED",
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
  {
    "scenarioId": "task-partial",
    "primaryState": "PARTIAL",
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
  {
    "scenarioId": "cancel-and-recover",
    "primaryState": "RECOVERING",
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
  {
    "scenarioId": "undo-expired",
    "primaryState": "FAILED",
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
  {
    "scenarioId": "adobe-unavailable",
    "primaryState": "DEGRADED",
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
] as const satisfies readonly ClientFixtureTaskProjection[];
