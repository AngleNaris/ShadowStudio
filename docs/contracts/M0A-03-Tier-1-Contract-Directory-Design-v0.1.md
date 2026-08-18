# M0A-03 Tier-1 契约目录设计

> 文档版本：0.1
> 日期：2026-08-13
> 工作包：M0A-03
> 状态：`READY_FOR_REVIEW`
> 前置证据：[EV-GATE-A-001](../verification/EV-GATE-A-001.md)
> 决策依据：[ADR-002](../decisions/ADR-002.md)、[ADR-003](../decisions/ADR-003.md)、[ADR-015](../decisions/ADR-015.md)

## 1. 目标与边界

本设计定义 Tier-1 契约真源未来在 `contracts/` 中的目录、对象、版本、生产者、消费者和验证方式。

本工作包只交付目录与对象设计，不创建 Schema、codegen、Fixture、Policy Kernel 或运行时代码。具体 Adobe `supportedTasks`、AE 坐标/矩阵、Premiere Render/Audio、时间映射、dry-run、补偿和降级工件属于 Tier-2，等待 M0B。

## 2. 目标目录

```text
contracts/
├─ README.md
├─ contract-manifest.json
├─ schemas/
│  ├─ common/
│  │  ├─ actor.schema.json
│  │  ├─ evidence-ref.schema.json
│  │  ├─ source-revision.schema.json
│  │  └─ version.schema.json
│  ├─ command/
│  │  ├─ command-envelope.schema.json
│  │  └─ <intent>.command.schema.json
│  ├─ event/
│  │  ├─ event-envelope.schema.json
│  │  └─ <event-type>.event.schema.json
│  ├─ error/
│  │  └─ error.schema.json
│  ├─ viewmodel/
│  │  └─ <view-name>.view.schema.json
│  ├─ plan/
│  │  ├─ plan.schema.json
│  │  └─ plan-step.schema.json
│  ├─ intent/
│  │  └─ intent-contract.schema.json
│  ├─ context/
│  │  ├─ temporal-locus.schema.json
│  │  ├─ world-snapshot-ref.schema.json
│  │  ├─ context-package.schema.json
│  │  └─ context-projection.schema.json
│  ├─ review/
│  │  ├─ review-session.schema.json
│  │  ├─ annotation.schema.json
│  │  ├─ annotation-rebase.schema.json
│  │  └─ patch.schema.json
│  ├─ task/
│  │  └─ task.schema.json
│  ├─ permission/
│  │  ├─ decision.schema.json
│  │  └─ grant.schema.json
│  ├─ capability/
│  │  └─ capability-descriptor.schema.json
│  └─ fixture/
│     └─ fixture-scenario.schema.json
├─ enums/
│  ├─ actor-type.json
│  ├─ task-state.json
│  ├─ proposal-state.json
│  ├─ permission-decision.json
│  ├─ execution-mode.json
│  ├─ cloud-data-level.json
│  ├─ degradation-flag.json
│  ├─ capability-maturity.json
│  ├─ annotation-anchor-state.json
│  ├─ patch-state.json
│  └─ adobe-state.json
├─ errors/
│  └─ catalog.json
├─ policy/
│  ├─ actions.json
│  └─ matrix.json
├─ capability/
│  ├─ descriptor-meta.json
│  └─ tier-2/
│     └─ README.md
├─ canonicalization/
│  ├─ specification.md
│  └─ vectors/
├─ codegen/
│  ├─ targets.json
│  └─ naming-rules.json
└─ generated/
   ├─ typescript/
   ├─ rust/
   ├─ python/
   └─ uxp/
```

`generated/` 是否提交由 M0A-07 前决定；无论是否提交，都必须能由真源无差异重建。

## 3. Manifest

`contract-manifest.json` 至少记录：

```json
{
  "contractSet": "shadowstudio-tier-1",
  "schemaVersion": "1.0.0",
  "protocolVersion": "1",
  "canonicalizationVersion": "1",
  "jsonSchemaDraft": "2020-12",
  "enumWireCase": "SCREAMING_SNAKE_CASE",
  "generatedTargets": ["typescript", "rust", "python", "uxp"]
}
```

版本规则：

- `schemaVersion` 使用语义化版本。
- `protocolVersion` 表示 IPC 握手兼容性。
- `canonicalizationVersion` 只在规范输出变化时递增。
- 对象自身还携带 `schemaVersion` 或 `viewVersion`。

## 4. 契约对象目录

### 4.1 Envelope

| 对象 | 必需字段 | 生产者 | 消费者 |
| --- | --- | --- | --- |
| Command Envelope | `commandId`、`schemaVersion`、`projectId`、`actor`、`baseRevision`、`intent`、`payload`、`idempotencyKey`、`requestedPermission`、`createdAt` | UI / Agent Host | Core Host |
| Event Envelope | `eventId`、`eventType`、`schemaVersion`、`causationId`、`correlationId`、`projectId`、`planId`、`stepId`、`actor`、`timestamp`、`payload`、`result` | Core Host | Projector、UI 订阅、Audit |
| Error | `code`、`messageKey`、`category`、`retryable`、`userAction`、`detailsRef`、`correlationId` | Core Host / Adapter 归一化 | UI、Task、Audit |
| EvidenceRef | `evidenceId`、`kind`、`assetId`、`range`、`revisionId` | Query / Analysis | UI、Plan、Audit |
| Context Package | `packageId`、`snapshotId`、`projectFingerprint`、`rootDeliverableId`、`hostObjectId`、`temporalLocus`、`projections`、`unknowns`、`integrity` | ContextCompiler | Agent Host、Plan、Review、Audit |
| Annotation | `annotationId`、`reviewSessionId`、`kind`、`status`、`message`、`anchor`、`evidenceRefs` | UI / Agent Host | Review/Patch Coordinator、Audit |

### 4.2 ViewModel

所有 ViewModel 继承：

```text
viewVersion
sourceRevisionId
degradationFlags
generatedAt
```

| ViewModel | 对应工作区 | 生产者 | 主要消费者 |
| --- | --- | --- | --- |
| `ProjectSummaryView` | 顶栏、首次启动 | Query Service | App Shell |
| `AssetLibraryView` | 虚拟素材箱树、当前素材箱内容、三视图和查询状态 | Query Service | `asset.library` |
| `AssetInspectorView` | 素材检查器 | Query Service | Asset tabs |
| `SearchResultsView` | 搜索 | Query Service | `search.results` |
| `IdentityWorkspaceView` | 人物 | Query Service | `identity.people` |
| `QualityCandidateListView` | NG 与质量 | Query Service | `quality.candidates` |
| `PlanListView` | AI 计划 | Query Service | `plan.list` |
| `PlanDetailView` | 计划详情/检查器 | Query Service | Plan tabs |
| `ReviewQueueView` | 审核与权限 | Query Service | `review.queue` |
| `ReviewWorkspaceView` | 证据播放器、位置/邻域、批注、Patch Diff | Query Service | `review.patch` |
| `ContextInspectorView` | Intent、TemporalLocus、World Digest、Unknown、投影完整性 | Query Service | Agent / Plan / Review inspector |
| `PermissionRequestView` | 权限抽屉 | Policy Gate / Query | Permission UI |
| `ExecutionTaskListView` | 执行 | Query Service | `execution.tasks` |
| `ExecutionTaskView` | 任务详情/抽屉 | Query Service | Task UI |
| `AuditLogView` | 审计 | Query Service | `audit.log` |
| `SettingsDiagnosticsView` | 设置与诊断 | Query Service | System UI |
| `OnboardingStateView` | 首次启动 | Query Service | `onboarding.setup` |
| `CapabilitySummaryView` | 全局与检查器 | Capability Registry | App Shell / Inspector |

`AssetLibraryView` 是复合查询投影，至少容纳素材箱树、当前路径、List / Icon / Freeform 模式、过滤、排序、选择与分页/虚拟化游标；它不承载文件移动或 Premiere Bin 写入语义。

UI 不能通过组合多个领域对象自行制造这些 ViewModel。

### 4.3 Command 意图清单

以下是 Tier-1 意图，不等于具体 Adapter 原语：

| 域 | Command |
| --- | --- |
| Project | `CreateProject`、`OpenProject`、`AuthorizeFolder`、`UpdateProjectSetting` |
| Asset | `ImportFolder`、`RefreshAssetIndex`、`CreateCollection`、`AddAssetsToCollection` |
| Search | `RunSearch`、`SaveSearch`、`AddSearchResultsToPlan` |
| Transcript / Quality | `RequestTranscript`、`ReviewNgCandidate` |
| Identity | `ReviewIdentityCandidate`、`MergeIdentityClusters`、`SplitIdentityCluster`、`LockIdentityAssignment` |
| Intent / Context | `CreateIntentContract`、`ReviseIntentContract`、`SelectRootDeliverable`、`CompileContextPackage`、`RefreshContextPackage` |
| Plan | `CreateEditPlan`、`CreateMotionPlan`、`PatchPlan`、`SubmitPlan`、`ApprovePlan`、`RejectPlan` |
| Review | `CreateReviewSession`、`CreateAnnotation`、`UpdateAnnotation`、`RequestAnnotationRebase`、`ConfirmAnnotationRebase`、`DiagnoseAnnotation`、`ApprovePatch`、`ReopenAnnotation` |
| Permission | `RequestGrant`、`ApproveGrant`、`DenyGrant`、`RevokeGrant` |
| Task | `ExecutePlan`、`CancelTask`、`RetryTask`、`ResumeRecovery` |
| Audit / Undo | `RequestUndo`、`ResolveConflict`、`ExportAudit` |
| System | `UpdateExecutionMode`、`UpdateCloudDataLevel`、`RunDiagnostics`、`ClearCache` |

具体 `premiere.*` 与 `ae.layout.*` Step 类型属于 Tier-2。

### 4.4 Event 家族

| 家族 | 示例 |
| --- | --- |
| Project | `PROJECT_CREATED`、`FOLDER_AUTHORIZED`、`PROJECT_SETTING_UPDATED` |
| Asset | `ASSET_DISCOVERED`、`ASSET_INDEXED`、`ASSET_MARKED_OFFLINE` |
| Search | `SEARCH_REQUESTED`、`SEARCH_COMPLETED`、`SEARCH_RESULT_EXPIRED` |
| Proposal | `PROPOSAL_CREATED`、`PROPOSAL_CONFIRMED`、`PROPOSAL_LOCKED` |
| Plan | `PLAN_CREATED`、`PLAN_VALIDATED`、`PLAN_APPROVED`、`PLAN_EXPIRED` |
| Permission | `PERMISSION_DECIDED`、`GRANT_CREATED`、`GRANT_REVOKED` |
| Task | `TASK_QUEUED`、`TASK_STARTED`、`TASK_PARTIAL`、`TASK_RECOVERY_REQUIRED`、`TASK_SUCCEEDED` |
| Audit / Undo | `UNDO_REQUESTED`、`COMPENSATION_APPENDED`、`CONFLICT_RESOLVED` |
| Capability | `CAPABILITY_SNAPSHOT_UPDATED`、`DEGRADATION_CHANGED` |
| Intent / Context | `INTENT_CONTRACT_CREATED`、`ROOT_DELIVERABLE_SELECTED`、`CONTEXT_PACKAGE_COMPILED`、`CONTEXT_PACKAGE_INVALIDATED` |
| Review / Patch | `ANNOTATION_CREATED`、`ANNOTATION_REBASED`、`PATCH_PROPOSED`、`PATCH_APPLIED`、`PATCH_VERIFIED`、`ANNOTATION_REOPENED` |

事件类型最终在 M0A-07 根据 Fixture 收敛；当前清单用于确保 ViewModel 和 UI 状态有生产路径。

## 5. 枚举

| 枚举 | Tier-1 值 |
| --- | --- |
| Actor Type | `HUMAN`、`AI`、`SYSTEM`、`ADOBE` |
| Task State | `QUEUED`、`PREPARING`、`RUNNING`、`CANCEL_REQUESTED`、`CANCELLED`、`PARTIAL`、`FAILED`、`RECOVERY_REQUIRED`、`SUCCEEDED` |
| Proposal State | `PROPOSED`、`PENDING`、`CONFIRMED`、`LOCKED`、`REJECTED`、`SUPERSEDED` |
| Permission Decision | `ALLOW`、`PLAN_ONLY`、`ASK`、`DENY` |
| Execution Mode | `READ_ONLY_PLAN`、`ASK_BEFORE_EXECUTE`、`FULL_ACCESS` |
| Cloud Data Level | `DISABLED`、`TEXT_METADATA`、`SELECTED_FRAMES`、`SELECTED_MEDIA_CLIPS` |
| Capability Maturity | `MOCKED`、`CONTRACT_DEFINED`、`TECHNICALLY_VERIFIED`、`DISABLED` |
| Annotation Anchor State | `VALID`、`REBASED`、`STALE`、`AMBIGUOUS`、`ORPHANED`、`PROJECT_DRIFT` |
| Patch State | `OPEN`、`DIAGNOSED`、`PATCH_PROPOSED`、`APPROVED`、`APPLIED`、`VERIFIED`、`REJECTED`、`RECOVERY_REQUIRED`、`PROJECT_DRIFT` |
| Adobe State | `UNAVAILABLE`、`DETECTED`、`CONNECTING`、`READY_READONLY`、`READY_WRITE`、`VERSION_UNSUPPORTED`、`DISCONNECTED`、`PROJECT_DRIFT`、`RECOVERY_REQUIRED` |

`degradation-flag.json` 使用开放式受控目录，首批至少包含：

```text
TEXT_SEARCH_ONLY
LOCAL_MODEL_MISSING
LLM_NOT_CONFIGURED
CLOUD_BLOCKED
ADOBE_UNAVAILABLE
ADOBE_READONLY
STANDARD_ARTIFACT_ONLY
SENTENCE_LEVEL_TIMING
FIXED_INTERVAL_SAMPLING
IDENTITY_REVIEW_ONLY
GPU_CPU_FALLBACK
ROOT_DELIVERABLE_UNKNOWN
CONTEXT_NEIGHBORHOOD_LIMITED
CONTEXT_MEDIA_OMITTED
ANNOTATION_REBASE_REQUIRED
```

## 6. Error Catalog

错误码格式为 `<DOMAIN>.<SUBSYSTEM>.<CODE>`。

| 家族 | 示例 | 默认用户动作 |
| --- | --- | --- |
| UI / Contract | `UI.CONTRACT.VERSION_UNSUPPORTED` | 更新或重启 |
| Policy | `POLICY.EXECUTION.APPROVAL_REQUIRED`、`POLICY.CLOUD.BLOCKED` | 审核权限或保持本地 |
| Asset | `ASSET.FILE.OFFLINE`、`ASSET.FORMAT.UNSUPPORTED` | 重新定位或跳过 |
| Search | `SEARCH.INDEX.REVISION_EXPIRED` | 使用新 revision 重跑 |
| Model | `MODEL.ASR.NOT_INSTALLED` | 安装模型或降级 |
| Adobe | `ADOBE.PREMIERE.PROJECT_DRIFT`、`ADOBE.AE.VERSION_UNSUPPORTED` | 停止写入并重新预检 |
| Context | `CONTEXT.PACKAGE.PROJECT_DRIFT`、`CONTEXT.PROJECTION.HASH_MISMATCH`、`CONTEXT.ROOT.UNKNOWN` | 重新观测、选择根或重编译 |
| Review | `REVIEW.ANNOTATION.AMBIGUOUS`、`REVIEW.ANNOTATION.ORPHANED`、`REVIEW.PATCH.VERIFICATION_FAILED` | 确认 Rebase、重新批注或恢复 |
| Task | `TASK.EXECUTION.PARTIAL`、`TASK.RECOVERY.REQUIRED` | 查看步骤和恢复 |
| Store | `STORE.JOURNAL.REPLAY_MISMATCH` | 停止写入并诊断 |

目录项还必须定义 `category`、`retryable`、`messageKey`、`userAction`、敏感字段策略和文档链接。Adapter 映射不到时只能使用预定义的 `UNMAPPED` 码并进入诊断。

## 7. Policy Matrix 设计

`actions.json` 为动作目录，每项至少包含：

```json
{
  "actionId": "adobe.create_agent_object",
  "riskClass": "MEDIUM",
  "externalSideEffect": true,
  "cloudRelevant": false,
  "requiresPlanHash": true,
  "defaultReversibility": "COMPENSATE"
}
```

`matrix.json` 以动作、执行权限、云权限和上下文条件映射到 `ALLOW | PLAN_ONLY | ASK | DENY`。

硬规则：

- 冲突优先级为 `DENY > ASK > PLAN_ONLY > ALLOW`。
- 完全访问不能绕过脚本、删除、覆盖和云数据独立限制。
- Grant 绑定 `projectId`、动作范围、目标、有效期、确认记录和 `planHash`。
- UI 不读取 Matrix，也不重复实现组合判断。

## 8. CapabilityDescriptor 元模型

Tier-1 只冻结“如何描述能力”：

```json
{
  "capabilityId": "string",
  "labelKey": "string",
  "maturity": "CONTRACT_DEFINED",
  "availability": "AVAILABLE",
  "disabledReasonCode": null,
  "degradationFlags": [],
  "requiredPermissionAction": "string",
  "supportsPreview": true,
  "executionMode": "PLAN_ONLY",
  "fallbackArtifactTypes": [],
  "source": {
    "providerId": "string",
    "protocolVersion": "1"
  }
}
```

Tier-2 再定义具体能力条目、Adobe 任务、坐标空间、补偿和工件。

## 9. Plan 与 canonicalization

Tier-1 Plan 冻结能力无关字段：

```text
planVersion
schemaVersion
canonicalizationVersion
intent
sourceSnapshot
intentContractRef
contextPackageRef
rootDeliverableId
temporalLocusDigest
openAnnotationRefs
assumptions
steps
outputs
riskClass
requiredPermissions
rollbackStrategy
expiresAt
```

canonicalization 规范必须定义：

- UTF-8 编码。
- 对象键顺序。
- 数组顺序是否具备语义。
- 整数、浮点、负零和指数格式。
- `null`、缺失字段和默认值。
- Unicode 正规化。
- 时间戳格式。
- 禁止非有限数字。
- SHA-256 输入字节与输出格式。

Rust 与 TypeScript 必须对同一向量生成相同哈希。

## 10. Fixture Scenario

Fixture 顶层必须包含：

```text
scenarioId
schemaVersion
description
inputCommands
initialState
eventSequence
finalViewModels
errors
permissionDecisions
auditEntries
undoOutcome
contextPackages
annotations
patchOutcome
```

场景目录按 `<scenario>/<entity>.json` 组织，`catalog.json` 记录页面、实体和非 Happy Path 覆盖率。

## 11. Codegen 目标

| 目标 | 产物 | 使用方 |
| --- | --- | --- |
| TypeScript | 类型、解析器、枚举与错误映射 | UI / 契约沙盒 |
| Rust | serde 结构、枚举与验证 | Core Host |
| Python | 模型与运行时校验 | Model Worker |
| UXP | 轻量运行时校验器 | Premiere Bridge |

ExtendScript 不直接承载完整生成模型，只接收经过 P2/P5 边界验证的最小任务数据。

## 12. Gate D 验证设计

- 所有 Schema 使用 draft 2020-12 并具有稳定 `$id`。
- Schema 引用无循环错误、无悬空路径。
- 枚举 wire 值全部为 `SCREAMING_SNAKE_CASE`。
- Fixture 全部通过 Schema。
- 生成代码无手写补丁，重生成后 Git diff 为空。
- Rust / TypeScript canonicalization 向量哈希一致。
- Policy Matrix 全组合穷举。
- Error Catalog 无重复码、无无效 `userAction`。
- UI 依赖白名单只允许 Tier-1 生成物。
- UI 不读取 Tier-2 或 Mock 专用字段。
- Context projection 的 Snapshot/fingerprint/host time/evidence/hash/canonical digest 绑定通过。
- 缺 `rootDeliverableId` 的 Fixture 不生成根交付物进度。
- Annotation Rebase 不原地覆盖旧 Anchor；`APPLIED` 不能无写后 Evidence 直接进入 `VERIFIED`。

## 13. 后续实施顺序

1. 建立 manifest、common Schema 与命名规则。
2. 建立枚举、Error Catalog 和 Policy 动作目录。
3. 建立 Command、Event、Error 与 Permission Schema。
4. 建立 ViewModel、Task、Plan、Intent、Context、Review 和 CapabilityDescriptor。
5. 建立 Fixture Scenario、Context integrity、Annotation Rebase 与覆盖目录。
6. 建立 TypeScript / Rust codegen 与 canonicalization 向量。
7. 接入契约沙盒和架构守卫。
8. 完成 Gate D 冻结清单与基线 SHA-256。
