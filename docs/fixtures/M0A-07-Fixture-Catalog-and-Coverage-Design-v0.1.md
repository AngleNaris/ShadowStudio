# M0A-07 Fixture Catalog 与覆盖设计 v0.1

> 历史状态说明（2026-08-13）：本文记录 M0A-07 设计阶段边界。
> 后续 M0A-08 已从本文的 Catalog 与事件序列建立 `PRE_FREEZE` 候选
> `contracts/`、根目录 `fixtures/` 与浏览器契约沙盒；本文中的“未启动”
> 继续作为当时的审计快照，不代表当前仓库状态。

> 工作包：M0A-07
>
> 状态：`READY_FOR_REVIEW`
>
> 日期：2026-08-13
>
> Catalog 设计：[catalog.json](./catalog.json)
>
> 事件序列设计：[event-sequences.json](./event-sequences.json)
>
> 验证证据：[EV-M0A-07-001](../verification/EV-M0A-07-001.md)

## 1. 目标

本工作包把高保真原型中的确定性内存数据整理为可审查的 Fixture 设计，回答：

1. 哪些场景必须存在。
2. 每个场景驱动哪些 Command、Event、Error、Permission、Audit 和 Undo 状态。
3. 九个关键 View 与十个实体域的非 Happy Path 是否覆盖完整。
4. M0A-08 契约沙盒应如何从设计稿生成正式 Fixture，而不依赖 UI 私有字段。

## 2. 受控启动边界

M0A-06 的高保真页面、双向动效和真实浏览器回归已完成 PO 走查，但具体 Tier-2 `capabilityId` 必须等待 M0B S1/S2/S3 后冻结。M0A-07 由用户明确要求继续推进后手动启动，仅开展不依赖 Tier-2 的设计工作。

- M0A-06 继续保持 `IN_PROGRESS`。
- Gate C 继续保持未通过。
- M0A-07 可以设计 Tier-1 场景、事件候选和覆盖矩阵。
- M0A-07 不创建或猜测任何 Adobe 能力条目。
- M0A-08、`contracts/` 真源、Policy Kernel、Mock Adapter 和运行时代码不启动。

## 3. 目录目标

未来正式 Fixture 仍采用二维结构：

```text
fixtures/
├─ catalog.json
├─ happy-path/
├─ loading/
├─ empty/
├─ query-failed/
├─ source-offline/
├─ permission-denied/
├─ cloud-blocked/
├─ unsupported-media/
├─ low-confidence/
├─ identity-conflict/
├─ project-drift/
├─ task-partial/
├─ cancel-and-recover/
├─ undo-expired/
└─ adobe-unavailable/
```

`query-failed` 与 `source-offline` 是本轮新增设计场景。原因是 M0A-02 要求九个关键 View 具有 `FAILED` 位置，并要求相关页面区分源素材离线；原结构示例没有提供能完整度量这两类状态的目录。

## 4. Fixture 必填结构

每个正式 Fixture 顶层必须包含以下 11 个字段。当前 `event-sequences.json` 在文件顶层统一声明设计版 `schemaVersion`，每条场景蓝图包含其余 10 个字段；这只是设计压缩形式，不是未来正式 Fixture 的文件结构。

| 字段 | 设计要求 |
| --- | --- |
| `scenarioId` | 全局稳定，使用 kebab-case |
| `schemaVersion` | 由未来 Tier-1 Schema 冻结 |
| `description` | 说明触发条件、用户可见结果与边界 |
| `inputCommands` | 仅使用 M0A-03 Tier-1 Command |
| `initialState` | 权威、派生、瞬态状态分离 |
| `eventSequence` | 稳定顺序，包含 causation / correlation 设计 |
| `finalViewModels` | 只输出 UI 可消费的 Tier-1 ViewModel |
| `errors` | 正式 Fixture 只引用 Error Catalog；本设计中的未知错误暂用候选 `UNMAPPED` 占位，待目录真源建立 |
| `permissionDecisions` | `ALLOW / PLAN_ONLY / ASK / DENY` |
| `auditEntries` | 来源、动作、对象、结果与可撤销性 |
| `undoOutcome` | 可撤销、补偿、过期或不可撤销原因 |

设计 JSON 额外使用 `designOnly: true`，用于阻止它被误认为已经通过 Schema 校验的正式 Fixture。

## 5. 场景清单

| 场景 | 主要目的 | 主状态 |
| --- | --- | --- |
| `happy-path` | 搜索、计划、授权、执行、审计闭环 | READY |
| `loading` | ViewModel 查询期间保持稳定骨架 | LOADING |
| `empty` | 空结果解释原因并保留下一步动作 | EMPTY |
| `query-failed` | 查询失败显示错误码、动作和 correlation ID | FAILED |
| `source-offline` | 素材或外接盘不可达但索引可检索 | OFFLINE |
| `permission-denied` | ASK 后人工拒绝，禁止副作用 | PERMISSION_REQUIRED |
| `cloud-blocked` | 云数据策略阻断并切换本地路径 | DEGRADED |
| `unsupported-media` | 不支持媒体被明确拒绝，不静默跳过 | FAILED |
| `low-confidence` | 低置信度保持 Unknown 或人工复核 | DEGRADED |
| `identity-conflict` | 人脸 / 声纹候选冲突等待人工处理 | FAILED |
| `project-drift` | Adobe 工程漂移后停止写入 | FAILED |
| `task-partial` | 部分步骤成功，保留副作用和恢复入口 | PARTIAL |
| `cancel-and-recover` | 取消后从 Journal 校验并恢复 | RECOVERING |
| `undo-expired` | Undo 窗口过期并说明不可撤销原因 | FAILED |
| `adobe-unavailable` | Adobe 不可用时只保留计划与工件路径 | DEGRADED |

## 6. 事件序列规则

事件序列设计遵循：

```text
Command accepted
-> Policy / Capability decision
-> domain or task events
-> projection update
-> audit entry
-> optional undo outcome
```

- Command 是用户或 Agent 意图，不是 Adapter 原语。
- Event 使用 `SCREAMING_SNAKE_CASE`。
- `event-sequences.json` 中超出 M0A-03 示例清单的事件均标记为候选，留待 M0A-07 评审和 Gate D 冻结。
- UI 状态变化必须能由事件或查询结果解释，不能只修改本地组件状态伪造业务结果。
- Adobe 不可用、项目漂移和取消恢复场景不得产生未获授权的新副作用。

本轮新增的主要事件候选：

| 事件 | 用途 |
| --- | --- |
| `PROJECT_OPEN_REQUESTED` | 项目打开请求进入加载态 |
| `SEARCH_FAILED` | 搜索查询失败 |
| `ASSET_REJECTED` | 媒体不支持或无法索引 |
| `IDENTITY_CONFLICT_DETECTED` | 身份候选互相冲突 |
| `PROJECT_DRIFT_DETECTED` | Adobe 工程指纹变化 |
| `TASK_CANCEL_REQUESTED` | 用户请求取消 |
| `TASK_RECOVERY_STARTED` | 开始从 Journal 与 Adapter 回读恢复 |
| `UNDO_REJECTED` | Undo 过期或不满足补偿条件 |

本轮设计还使用以下 Error Code 候选：

| Error Code 候选 | 场景 |
| --- | --- |
| `SEARCH.INDEX.UNMAPPED` | 查询服务无法映射既有错误 |
| `IDENTITY.MATCH.CONFLICT` | 身份候选发生冲突 |
| `AUDIT.UNDO.EXPIRED` | Undo 窗口已过期 |
| `ADOBE.PREMIERE.UNMAPPED` | Premiere 不可用且尚无更具体映射 |

这些值是 `event-sequences.json` 的设计占位，不是已经存在于 `contracts/errors/catalog.json` 的目录项。正式 Error Catalog 建立后必须逐项复核、替换或登记，Gate D 前不得称为已定义或已冻结。

## 7. 覆盖矩阵

覆盖矩阵以 M0A-02 的九个 View 和八个通用非成功状态为准。`catalog.json` 中：

- 适用单元：67。
- 已分配设计场景：67。
- 计划覆盖率：100%。
- `null` 表示该状态在 M0A-02 中明确为不适用，不计入分母。

覆盖率仅证明设计矩阵无空洞，不证明正式 Fixture 已通过 Schema、契约沙盒已运行或 Gate C 已通过。

十个实体域均至少由一个非 Happy Path 场景覆盖：

```text
project
asset
search
transcript-quality
identity
plan
permission
task
audit-undo
system-capability
```

## 8. M0A-08 交接条件

进入契约沙盒前必须完成：

1. 评审 `catalog.json` 场景与覆盖矩阵。
2. 收敛 `event-sequences.json` 中的候选 Event。
3. 收敛错误码候选，并在 M0A-09 / Gate D 路径建立 Fixture Schema 与 Error Catalog 真源。
4. 为每个 `<scenario>/<entity>.json` 生成可校验 Fixture。
5. 证明 UI 只依赖 Tier-1 ViewModel，不读取设计字段或 Tier-2 Provider 数据。

具体 `capabilityId` 仍不是 M0A-07 的冻结产物。M0A-08 可以使用明确标记的 Mock CapabilityDescriptor，但不得把 Mock ID 解释为 Adobe 已验证能力。

## 9. 当前退出状态

- [x] 场景目录设计完成。
- [x] Fixture 必填字段完成。
- [x] 15 个场景事件序列蓝图完成。
- [x] 九 View × 八状态覆盖矩阵完成。
- [x] 十个实体域均有非 Happy Path。
- [x] 新增 Event 与 Error Code 的候选 / 占位边界已完成内部审计。
- [ ] 事件候选完成架构评审。
- [ ] 正式 Fixture Schema 与 Error Catalog 建立。
- [ ] 分场景实体 Fixture 通过 Schema 校验。

设计产物与内部验证已完成，M0A-07 当前进入 `READY_FOR_REVIEW`。该状态只表示可以评审，不代表候选 Event 已冻结、正式 Fixture 已建立、Gate C 已通过或 M0A-08 已启动。
