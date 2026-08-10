# 架构评审与优化建议

> 文档版本：0.1
> 日期：2026-08-10
> 评审对象：
> - [Agent-Media-Production-Overall-Structure-v0.1.md](./docs/archive/Agent-Media-Production-Overall-Structure-v0.1.md)（下称 **结构 v0.1**）
> - [Agent-Media-Production-Requirements-v0.1.md](./docs/archive/Agent-Media-Production-Requirements-v0.1.md)（下称 **需求 v0.1**）
> 评审阶段：M0A / Gate A 之前
> 产出：本报告 + [Agent-Media-Production-Overall-Structure-v0.2.md](./Agent-Media-Production-Overall-Structure-v0.2.md)

## 1. 评审范围与方法

本次评审只针对架构结构本身，不评审 UI 视觉、页面地图和功能范围。

方法：

1. 逐节交叉比对结构 v0.1 与需求 v0.1，定位互相矛盾的表述。
2. 检查分层、依赖方向、状态所有权、进程边界、契约边界是否闭合。
3. 检查每条架构约束是否存在可执行的验证手段，而不是只有人工评审清单。
4. 检查阶段划分（M0A / M0B / 功能接入）是否存在无法同时满足的退出条件。

所有问题都标注了文档证据位置，便于逐条核对。

## 2. 结论摘要

整体设计方向正确：产品边界清晰，Adobe 作为事实来源、AI 只产生候选、撤销采用补偿事件、身份识别高精度优先，这几条核心决策都是对的，不需要改。

但当前结构存在 **5 个阻断级问题**，都会在 M0B 之后引发大范围返工，必须在 Gate A 前解决：

| 编号 | 问题 | 后果 |
| --- | --- | --- |
| C1 | 核心编排的运行时归属未定，且工程结构与需求相互矛盾 | 编排层整体重写 |
| C2 | 跨四种语言的契约没有语言中立单一真源和代码生成 | 契约必然漂移，Fixture 校验无法落地 |
| C3 | UI-6 冻结项包含 Adobe Capability，但 Capability 要等 M0B 才有结论 | 契约冻结后立即失效 |
| C4 | M0A 禁止创建前端工程，但 UI-5 退出条件要求可运行原型和 Schema 校验 | 阶段退出条件无法同时满足 |
| C5 | ViewModel 的生产者和所属层未定义 | 读路径出现两套口径，破坏结果可复现性 |

另有 8 个高优先级问题和 7 个中优先级问题，见第 4、5 节。

一个正面判断：把 Tauri 与 Electron 的选择推迟到 M0B（需求 v0.1 第 37 节）本身没有问题，问题在于当前架构让这个未决项卡在关键路径上。C1 的修订方案会把它移出关键路径。

## 3. 阻断级问题

### C1 核心编排的运行时归属未定，工程结构与需求冲突

**证据**

- 需求 v0.1:991 明确「Rust 负责权限、进程、文件系统、更新和**核心编排**」。
- 结构 v0.1:355-402 的目标工程结构把 `domain-kernel`、`app-core`、`ports`、`adapters/*` 全部放在 `packages/` 下，这是 npm/TypeScript workspace 的惯例布局，且全仓没有任何 `crates/` 目录。
- 结构 v0.1:22 声明「不代表 Tauri、Electron、Rust、Node 已经最终选定」。

**分析**

这不是「暂不决定」，而是两份文档已经给出了互相矛盾的隐含答案。

如果 `app-core` 是 TypeScript：

- NFR-006（需求 v0.1:1371，IPC 仅当前用户可访问、密钥走 Credential Manager）
- NFR-008（需求 v0.1:1379，Job Object 管理可归属进程树）
- 25.1（需求 v0.1:1114，项目数据密钥由 DPAPI/CNG 或 TPM 包装）
- 25.6（需求 v0.1:1198，物化投影与 operation journal 同事务提交）

这四条都无法在 Node 侧可靠实现，必须下沉到 Rust。结果是「核心编排」被劈成两半：权限判定和任务状态在 TS，进程归属、密钥和事务在 Rust。届时 `baseRevision` 校验、幂等键唯一性、权限 Grant 与执行之间会出现跨进程竞态，而这几项恰好是第 32 节验收里要求「未授权动作数量为 0」「重试重复对象数量为 0」的部分。

如果 `app-core` 是 Rust：当前 `packages/` 布局是错的，且 UI 侧仍需要同一套类型，直接引出 C2。

**影响等级**：阻断。这个问题决定物理架构，M0B 之后再改等于重写编排层和全部 Adapter。

**建议**

在 M0A 就冻结物理归属，而不是等 M0B：

1. **权威编排放在 Rust**，作为独立的 Core Host 进程。范围包括 Command Bus、Policy Gate、Journal、Projector、Task Runner、Undo Coordinator、Plan Compiler、Capability Registry。
2. **Domain Kernel 以 Rust 为规范实现**。TypeScript 侧只持有由契约生成的类型和只读校验器，不实现任何业务规则。
3. **桌面壳降级为窗口与 IPC 转发**，不承载业务状态。Tauri 与 Electron 都只是壳，替换成本被限制在壳本身。

第 3 点的附带收益：需求 v0.1:1582 的「Tauri 2 与 Electron 的最终选择」不再是架构关键路径上的阻塞项，可以安全推迟到 M0B。

### C2 契约缺少语言中立单一真源与代码生成

**证据**

- 需要共享同一套契约的运行时至少有四个：Rust Core Host、TypeScript UI、Python 模型 Worker（需求 v0.1:992）、UXP JavaScript 插件（需求 v0.1:993），另有 AE ExtendScript（ES3 子集，需求 v0.1:994）。
- 结构 v0.1:1164 把「Mock Fixture 通过契约 Schema 校验」列为 UI-5 退出条件。
- 需求 v0.1:821 要求计划按带版本号的 canonicalization 规则计算 SHA-256，执行前校验。
- 但结构 v0.1:355-402 的工程结构里 **没有存放 Schema 的位置**。`plan-schema` 是 `packages/` 下的一个包，Rust 和 Python 无法消费它。

**分析**

没有单一真源时，Command、Event、Error、Plan、ViewModel 会在四个运行时各有一份手写定义。Event 的 `schemaVersion`（结构 v0.1:325）在这种情况下只能记录「我以为的版本」，无法证明双方一致。

计划哈希的问题更严重：Plan 由 Rust 编译校验、由 UI 展示、可能由 Python 侧生成部分内容。canonicalization 规则如果不是从同一份规范生成的实现，批准哈希与执行哈希会在字段序、数字格式、空值处理上产生差异，导致需求 v0.1:821 的防篡改校验要么频繁误报，要么被迫放宽到形同虚设。

**影响等级**：阻断。契约漂移在 M0A 阶段几乎没有症状，会在 M1 到 M3 集中爆发。

**建议**

新增顶层 `contracts/` 作为唯一真源，内容为语言中立的定义：

- JSON Schema（draft 2020-12）：Command、Event、Error、ViewModel、Plan、Fixture 自身。
- 枚举清单：Task State、Adobe State、Permission Decision、Degradation Flag、Actor Type。
- 错误码目录（见 H8）。
- 权限决策矩阵数据（见 H3）。
- canonicalization 规范文本 + 测试向量。

由 `contracts/` 生成 TypeScript 类型、Rust serde 结构、Python 模型、UXP 侧运行时校验器。CI 强制两条：任何手写契约类型直接失败；任何 Fixture 未通过 Schema 校验直接失败。

canonicalization 必须附带跨语言测试向量集，Rust 与 TypeScript 对同一组输入必须产出相同 SHA-256，这条进 CI。

### C3 UI-6 冻结项包含 Adobe Capability，但 Capability 结论要等 M0B

**证据**

- 结构 v0.1:1178 把「Adobe Capability」列为 UI-6 契约冻结项。
- 结构 v0.1:73 说 M0B 才「完成 Premiere、After Effects、时间轴和桌面宿主技术 Spike，并据此**冻结 Capability Matrix**」。
- 需求 v0.1:849 说 `supportsDryRun` 和 `supportsCompensation`「必须由实际桥接能力动态报告，示例值不构成承诺」。

**分析**

同一个东西被安排冻结两次，且第一次冻结时依据尚不存在。按当前顺序，UI-6 冻结的 Adobe Capability 只能是猜测，S1/S2 出结论后必然要改，UI 跟着改，UI-6 的冻结实质失效。

结构 v0.1:1307 自己把「后续真实接入重写 UI」列为风险，控制手段写的是「Mock 和 Real Adapter 实现同一 Port」。但同一 Port 只能保证调用形状不变，保证不了能力集合不变。UI 里「创建粗剪序列」这个按钮到底存不存在、灰不灰、点了之后是执行还是导出 EDL，取决于能力集合而不是 Port 形状。

**影响等级**：阻断。这是流程闭环断裂，不是排期问题。

**建议**

把契约拆成两级，冻结时机分开：

- **Tier-1（UI-6 冻结，能力无关）**：Command、Event、Error、Task State、Permission Decision、ViewModel、Plan Schema 的能力无关部分，以及 **CapabilityDescriptor 的元模型**（即「如何描述一项能力」，而非「有哪些能力」）。
- **Tier-2（M0B 冻结，能力绑定）**：具体能力条目集合，包括 `supportedTasks` 取值、dry-run 与补偿支持位、Premiere/AE 任务清单、降级工件类型。

UI 只依赖 Tier-1，加上运行时向 Capability Registry 查询。这样 S1/S2 的结论变化只改数据，不改 UI 语义，结构 v0.1:1307 的风险控制才真正成立。

### C4 M0A 的禁止事项与 UI-5 退出条件无法同时满足

**证据**

- 结构 v0.1:42 禁止「创建 React、Tauri 或 Electron 工程」。
- 结构 v0.1:1153-1159 要求 UI-5 产出「可点击原型、Fixture Catalog、Mock Event Sequence、任务进度和错误注入、权限和撤销演示」。
- 结构 v0.1:1162-1166 的 UI-5 退出条件包含「Mock Fixture 通过契约 Schema 校验」。
- 结构 v0.1:890-895 的 Mock 原则要求「Mock 实现与真实 Provider 相同的 Port」「UI 不知道当前使用 Mock 还是真实实现」。

**分析**

纯设计工具原型无法执行 Schema 校验、错误注入和 Port 注入。而「Mock 与真实实现同一 Port」「UI 不知道自己在用 Mock」这两条本身就要求存在可运行的 Port 定义和依赖注入容器——也就是必须有代码工程。

当前禁令按技术栈表述（禁 React），但真正要防的是「过早接入真实副作用」和「为了演示在 UI 里复制业务规则」（结构 v0.1:50 已经写对了这一条）。按技术栈禁反而挡住了达成退出条件的唯一手段。

**影响等级**：阻断。UI-5 无法通过，M0A 无法退出。

**建议**

把禁令从「按技术」改为「按目的」：

**M0A 仍然禁止**：产品应用工程（桌面宿主、真实 Adapter、SQLite、模型服务、Adobe 写入、LLM 调用、模型下载器），以及在 UI 组件中实现权限判断或业务编排。

**M0A 允许「契约沙盒」**：一个无桌面宿主的纯前端工程（构建工具 + 组件工作台），依赖白名单严格限制为 `contracts/` 生成产物、`fixtures/`、Mock Adapter 三者。CI 强制这条白名单——沙盒工程一旦出现对数据库、文件系统、网络、Adobe 的依赖即失败。

这样既守住了「不提前做产品工程」的原意，又让 UI-5 的退出条件可达。

### C5 ViewModel 的生产者和所属层未定义

**证据**

- 结构 v0.1:838-852 规定 UI 只读 ViewModel，列出 10 个 View 类型。
- 结构 v0.1:127-236 的四层职责里，**没有任何一层被指定为 ViewModel 的生产者**。
- 结构 v0.1:240-252 的依赖链写作 `UI → UI Contracts → Application`，UI Contracts 在这里是被依赖的类型集合，不是生产者。
- 结构 v0.1:274-286 同时出现「Domain Projection」和「Materialized Projection（SQLite Projection）」两个所有者，两者与 ViewModel 的关系未定义。

**分析**

实现期必然出现两种做法混用：一部分 View 由 Application 用例手工组装领域对象，一部分 View 由 SQLite 投影表直出。同一个 `AssetListItemView` 会有两套字段口径和两套排序实现。

这会直接破坏需求 v0.1:470 的硬性要求：「相同查询、相同索引 revision 和相同配置必须返回可复现的排序」。也会让需求 v0.1:464 要求的 `sourceRevisionId` 在部分路径上缺失。

**影响等级**：阻断。读路径是 UI 90% 的行为，口径分裂后无法收敛。

**建议**

显式引入读写分离，并把读侧写进分层：

- **Projector**：订阅 Journal 事件，构建 SQLite 物化投影。投影更新与 journal 追加必须同事务提交（需求 v0.1:1198 已有此要求，结构文档需要补上）。
- **Query Service**（Application 查询侧）：只从投影读取，产出 ViewModel。不访问领域聚合，不触发副作用。
- **Command 侧**：Command Bus → Policy → Domain → Journal，不返回 ViewModel，只返回受理结果与 correlationId。
- 每个 ViewModel 必须携带 `sourceRevisionId`。

新增读侧端口 `ProjectionQueryPort`，与现有写侧 Provider 分离。

## 4. 高优先级问题

### H1 Task 与 Plan 状态存在两个所有者

**证据**：结构 v0.1:274-286 状态所有权表同时写「Plan 和 Task 状态 → Orchestrator」与「Durable Journal → SQLite Journal Store」；需求 v0.1:1355（NFR-002）要求崩溃后通过 journal 恢复任务状态。

**问题**：同一份状态有两个所有者，实现时会出现内存状态与持久状态双写不一致，崩溃恢复时无法判断哪一份是事实。

**建议**：所有权表引入三类语义，消除歧义。

- **权威事实（Authoritative）**：只能由唯一写者在事务内变更。Task/Plan 状态的权威事实是 Journal。
- **派生投影（Derived）**：可从权威事实完整重建，禁止直写。Task 当前状态投影属于此类。
- **瞬态（Ephemeral）**：进程内、不持久、崩溃后丢弃无损。调度队列、连接句柄、UI 展开状态属于此类。

Orchestrator 拥有的是**状态迁移决策权**，不是状态本身。任何迁移都表现为「追加事件 + 更新投影」在同一事务内完成。

### H2 逻辑分层到进程的映射缺失

**证据**：结构 v0.1 第 5 节只讲逻辑分层；需求 v0.1:938-948 只讲进程边界。两者之间没有映射。

**问题**：不知道每一层跑在哪个进程，就无法确定 IPC 边界在哪、哪些类型需要序列化、哪些调用是进程内直调。这个信息缺失会让 Ports 层的接口设计出现系统性错误（例如设计出无法跨进程传递的接口）。

**建议**：补一张层 × 进程矩阵，并明确规则：跨进程边界的所有类型必须来自 `contracts/`；进程内私有类型禁止跨越边界。

### H3 权限决策未从编排中分离，验收指标不可穷举验证

**证据**：需求 v0.1:333-343 给出动作级权限矩阵（9 类动作 × 3 档权限）和冲突序 `DENY > ASK > PLAN_ONLY > ALLOW`；需求 v0.1:1411 要求验收「未授权动作数量为 0」。但结构 v0.1:154 把 Policy Gate 整体放在 Application Layer 的职责列表里。

**问题**：权限规则是业务规则，混在编排代码里会散落到各个用例中，无法单独测试。「未授权动作为 0」这个验收项就只能靠人工场景测试，不可能穷举证明。

**建议**：三段拆分。

- **Policy Kernel**：纯函数 `decide(action, executionMode, cloudLevel, context) -> Decision`，位于 Domain，无 IO。
- **决策矩阵数据**：需求 v0.1:333-343 的表格转为 `contracts/policy/matrix.json`，是数据不是代码。
- **Policy Gate**：位于 Application，负责收集上下文、调用 Kernel、持久化 Grant、在执行前拦截。

收益：矩阵组合可穷举，「未授权动作为 0」从人工测试变成 CI 里的穷举测试。矩阵变更走数据 diff，评审成本大幅下降。

### H4 缺少 Capability Registry 组件

**证据**：结构 v0.1:932-939 要求每个可点击动作标记 `MOCKED / CONTRACT_DEFINED / TECHNICALLY_VERIFIED / DISABLED`；结构 v0.1:1299 要求「Capability 状态和降级工件必须进入原型」；需求 v0.1:832-847 定义 BridgeCapabilities 运行时握手；需求 v0.1:1327 要求所有降级写入 `degradationFlags`。

**问题**：这些是同一件事的四个侧面（设计期成熟度、运行期桥接能力、模型可用性、降级状态），但架构里没有任何组件承载它们，也没有对应 Port。结果是 UI 组件里会写满 `if (adobeReady && modelInstalled && !cloudBlocked)` 这类判断，等于把业务规则搬进了 UI——正是结构 v0.1:143 明令禁止的。

**建议**：新增 **Capability Registry** 组件与 `CapabilityPort`。

- 统一表达设计期成熟度与运行期探测结果。
- 每个 UI 动作绑定一个 `capabilityId`，可用性和禁用理由全部来自 Registry。
- UI 组件内不做能力组合判断。

这同时让结构 v0.1:1261-1264 的评审清单「UI 是否暗示不存在的 Adobe 能力」变成可自动检查项：遍历所有动作，检查是否都绑定了 capabilityId。

### H5 Undo 的所有权与端口缺失

**证据**：结构 v0.1:274-286 的状态所有权表里没有 Undo Token 与 Undo 栈；结构 v0.1:191-206 的 Port 列表里没有快照存储和补偿注册；但结构 v0.1:157 有 Undo Coordinator，需求 v0.1:1236-1262 对撤销有详细要求（50 步复合撤销、10 个 Adobe 快照、不可撤销行为分类）。

**问题**：撤销是跨 Journal、Adobe 快照、补偿动作、隐私删除的横切关注点，且需求 v0.1:1262 规定隐私删除不可撤销、任何 undo 或 merge 都不得恢复。没有明确所有者和端口，这条约束无处落地。

**建议**：所有权表补 Undo（权威事实在 Journal，编排权在 Undo Coordinator）；Ports 补 `SnapshotStore` 与 `CompensationRegistry`；「不可撤销原因」纳入错误码目录与 Capability 描述。

### H6 Fixture 目录存在两套互相冲突的定义

**证据**：结构 v0.1:381-390 按实体划分（`projects/ assets/ search/ transcripts/ ...`）；结构 v0.1:899-914 按场景划分（`happy-path/ empty/ permission-denied/ ...`）。两处都叫 `fixtures/`，没有说明关系。

**问题**：Fixture 是 UI-5 退出条件的核心产物，目录结构不定就无法建立 Catalog，也无法度量覆盖率。

**建议**：合并为二维结构 `fixtures/<scenario>/<entity>.json`，另加 `fixtures/catalog.json` 记录场景清单与覆盖矩阵。同时为 Fixture 文件本身定义 Schema，强制结构 v0.1:918-928 要求的 9 项内容齐全。

### H7 状态枚举在两份文档间大小写不一致

**证据**

| 枚举 | 结构 v0.1 | 需求 v0.1 |
| --- | --- | --- |
| Task 状态 | `queued/preparing/running/...`（:785-796） | `QUEUED/PREPARING/RUNNING/...`（:968-978） |
| Adobe 桥接状态 | `unavailable/detected/...`（:800-810） | `UNAVAILABLE/DETECTED/...`（:863-873） |

**问题**：跨语言序列化时这类差异会导致静默失配。Rust serde 与 TypeScript 的默认命名策略不同，UXP 侧又是手写，出错时表现为「状态卡住不动」而非报错，排查成本极高。

**建议**：统一线上表示为 `SCREAMING_SNAKE_CASE`，由 `contracts/` 生成，任何一侧不得手写。UI 展示文案通过 i18n 映射表处理，禁止在代码里做大小写转换。

### H8 错误码缺少命名空间与注册表

**证据**：结构 v0.1:875-882 定义了错误契约字段（`code / category / retryable / userAction / ...`），需求 v0.1:1343 要求记录错误码与诊断摘要，但没有任何地方定义错误码如何分配。

**问题**：五个运行时各自造码，必然冲突和重复。`retryable` 和 `userAction` 如果由各 Adapter 自行决定，同一类失败在不同 Adapter 会给出不同的用户指引。

**建议**：错误码格式 `<DOMAIN>.<SUBSYSTEM>.<CODE>`，例如 `ADOBE.PREMIERE.PROJECT_DRIFT`、`MODEL.ASR.NOT_INSTALLED`、`POLICY.CLOUD.BLOCKED`。全部集中在 `contracts/errors/catalog.json`，`category`、`retryable`、`userAction` 在目录中定义而非各 Adapter 自定。Adapter 只负责把外部错误映射到目录中已存在的码，映射不到即为 `*.UNMAPPED` 并进诊断。

## 5. 中优先级问题

### M1 Ports 层混杂了不同性质的接口，且缺少读侧端口

**证据**：结构 v0.1:191-206 的 Port 列表里，`ProjectProvider`、`AssetProvider` 是领域仓储式接口，`PremiereProvider`、`ModelProvider` 是外部能力接口，`ProcessSupervisor` 是平台设施接口，三者被平铺在同一层。整个列表全是写侧或能力侧，没有查询端口（与 C5 相关）。

**建议**：按性质分为五类，并规定 Application 用例只能依赖前三类，`Platform Port` 由 Infrastructure 装配时注入，不进入业务用例签名。

| 类别 | 说明 | 示例 |
| --- | --- | --- |
| Query Port | 读投影，无副作用 | `ProjectionQueryPort` |
| Effect Port | 产生外部副作用 | `PremiereProvider`、`RenderProvider` |
| Capability Port | 报告能力与降级 | `CapabilityPort` |
| Store Port | 持久化权威事实 | `JournalStore`、`SnapshotStore` |
| Platform Port | 平台设施 | `ProcessSupervisor`、`SecretStore` |

### M2 依赖方向的禁止事项没有自动化守卫

**证据**：结构 v0.1:261-270 列出 8 条禁止（Domain 不依赖 UI、UI 不直连 Adapter、云密钥不进 Prompt/Journal 等），但唯一的执行手段是 Gate A 的人工评审（结构 v0.1:1221-1225）。

**建议**：每条禁止映射为一条 CI 检查。工作区依赖图检查覆盖前 6 条；密钥类禁止（结构 v0.1:270）用序列化白名单加日志脱敏测试覆盖。人工评审只兜底新增情况。

### M3 三个包在分层中没有位置

**证据**：`packages/skill-registry`、`packages/plan-schema`、`packages/persistence-sqlite`（结构 v0.1:366-368）在第 5 节的五层职责描述里都找不到归属。其中 `persistence-sqlite` 实质是实现 `JournalStore` 的 Adapter，却与 `adapters/` 平级。

**建议**：`plan-schema` 并入 `contracts/`；`skill-registry` 归 Application（工具渐进披露由 Agent Host 管理，见需求 v0.1:771）；`persistence-sqlite` 移入 `adapters/`。

### M4 时间表示的跨层约束未进入禁止清单

**证据**：需求 v0.1:490 规定「Premiere ticks 只能出现在 Adobe Adapter 层」，需求 v0.1:488 规定内部必须用整数微秒。但结构 v0.1:261-270 的依赖禁止清单里没有这一条。

**问题**：这是一条真正的架构约束，不写进依赖规则就只能靠 code review 记住。帧率相关表示一旦泄漏到 Domain，VFR 和 drop-frame 素材上会出现无法定位的累积误差，直接威胁需求 v0.1:1400 的时间对齐指标。

**建议**：加入禁止清单——帧率相关表示（timecode、ticks、frame index）不得出现在 Domain、Application 和 UI Contracts；只允许存在于 Adapter 边界内与展示层格式化函数中。可用类型命名约定加 CI grep 覆盖。

### M5 版本字段覆盖不全

**证据**：Event 有 `schemaVersion`（结构 v0.1:325），Plan 有 `planVersion`/`schemaVersion`（需求 v0.1:790-791），IPC 消息有 `protocolVersion`（需求 v0.1:959）。但 Command（结构 v0.1:306-318）和 ViewModel（结构 v0.1:838-852）都没有版本字段。而 UI-6 退出条件要求「所有高风险字段都有版本号」（结构 v0.1:1185）。

**建议**：Command 补 `schemaVersion`，ViewModel 补 `viewVersion`。同时定义版本不匹配时的行为：UXP 插件与 Python Worker 是独立发布单元，必须在握手阶段协商，不兼容时进入 `VERSION_UNSUPPORTED` 而不是运行时报错。

### M6 缺少决策记录机制

**证据**：需求 v0.1:1581-1588 列出 8 个待定案项；结构 v0.1:396-401 的 `docs/` 下有 `requirements/ architecture/ ui/ contracts/ verification/`，没有决策记录目录。

**问题**：这 8 项定案后，决策理由和被否方案会丢失。后续社区开发者（需求 v0.1:141 列为目标用户）无法理解为何如此设计，容易提出已被否决的方案。

**建议**：新增 `docs/decisions/`，为 8 个待定项各建一条 ADR 占位，记录背景、选项、决策、后果。C1 到 C5 的修订结论也各建一条。

### M7 Mock 边界含糊

**证据**：结构 v0.1:895 写「Mock 不实现真实业务规则和权限算法」，但 UI-5 要求演示权限确认与撤销流程（结构 v0.1:1158）。

**问题**：如果权限算法在 M0A 是假的，UI-5 演示的权限流程就没有验证价值，UI-6 冻结的 Permission Decision 契约也缺乏依据。

**建议**：明确切分线——Domain、Application、Policy Kernel 在 M0A 就是**真实实现**（它们是纯逻辑，无外部依赖，不违反「不做产品工程」）；只有 Port 之下的 Adapter 是 Mock。这既让 UI-5 的权限演示具备真实语义，又保持了 M0A 不接入任何外部副作用。

## 6. 文档间一致性冲突汇总

以下冲突需要在同一次修订中一并消除，否则契约冻结时会取到不同的口径。

| 项目 | 结构 v0.1 | 需求 v0.1 | 处理 |
| --- | --- | --- | --- |
| 核心编排运行时 | `packages/` 暗示 TypeScript（:355-402） | Rust 负责核心编排（:991） | 采用 Rust，见 C1 |
| Task 状态枚举 | 小写（:785-796） | 大写（:968-978） | 统一大写，见 H7 |
| Adobe 桥接状态枚举 | 小写（:800-810） | 大写（:863-873） | 统一大写，见 H7 |
| Capability 冻结时机 | UI-6 冻结（:1178） | M0B 冻结（:73） | 拆两级，见 C3 |
| Fixture 目录 | 按实体（:381-390） | 同文档按场景（:899-914） | 二维合并，见 H6 |
| 投影与 journal 事务 | 未提及 | 必须同事务（:1198） | 补入结构文档，见 C5 |
| Premiere ticks 层约束 | 未提及 | 只在 Adapter 层（:490） | 补入禁止清单，见 M4 |

## 7. 建议的修订顺序

C1 到 C5 之间存在依赖关系，按以下顺序处理，每步的产出是下一步的输入：

1. **C1 冻结物理架构**。这是其余所有决定的前提，因为它决定契约要跨几种语言、IPC 边界在哪。产出：层 × 进程矩阵（同时解决 H2）。
2. **C2 建立 contracts/ 单一真源与代码生成**。依赖 C1 的语言集合。产出同时承载 H3 的决策矩阵数据、H7 的枚举、H8 的错误码目录、M5 的版本字段。
3. **C5 定义读写分离与 ViewModel 生产者**。依赖 C2 的 ViewModel 定义。产出同时解决 M1 的读侧端口缺失。
4. **C3 拆分 Tier-1/Tier-2 契约**。依赖 C2 与 C5。产出同时引出 H4 的 Capability Registry。
5. **C4 定义契约沙盒边界**。依赖 C2 与 C3，因为沙盒的依赖白名单要指向 contracts/ 和 fixtures/。产出同时解决 H6 的 Fixture 结构和 M7 的 Mock 边界。
6. 其余 H1、H5、M2、M3、M4、M6 可并行处理，无相互依赖。

修订后的结构见 [Agent-Media-Production-Overall-Structure-v0.2.md](./Agent-Media-Production-Overall-Structure-v0.2.md)。需求 v0.1 中涉及 H7 枚举大小写的两处，以及第 37 节待定项清单，需要同步更新到 v0.2。
