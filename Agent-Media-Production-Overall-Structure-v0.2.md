# 本地媒体素材整理与 Adobe 制作 Agent 整体结构文档

> 文档版本：0.2.3
> 日期：2026-08-21
> 当前阶段：Pi Agent Core 唯一引擎与素材 Agent 优先架构基线
> 前一版本：[Agent-Media-Production-Overall-Structure-v0.1.md](./docs/archive/Agent-Media-Production-Overall-Structure-v0.1.md)
> 修订依据：[Agent-Media-Production-Architecture-Review-v0.1.md](./Agent-Media-Production-Architecture-Review-v0.1.md)
> 关联需求：[Agent-Media-Production-Requirements-v0.2.md](./Agent-Media-Production-Requirements-v0.2.md)
> 执行计划：[Agent-Media-Production-Project-Plan-v0.1.md](./Agent-Media-Production-Project-Plan-v0.1.md)

## 0. 相对 v0.1 的变更

本版主要修订架构结构，并同步经用户确认的 M4 AE 确定性布局能力；不改变产品边界和 UI 视觉方向。v0.1 中未在下表列出的章节内容继续有效。

| 编号 | 变更 | 对应评审项 |
| --- | --- | --- |
| 1 | 新增第 4 节「物理架构与进程映射」，冻结核心编排的运行时归属 | C1、H2 |
| 2 | 新增第 8 节「契约体系」，引入 `contracts/` 语言中立单一真源与代码生成 | C2、H7、H8、M5 |
| 3 | 契约拆分为 Tier-1（能力无关）与 Tier-2（能力绑定），冻结时机分离 | C3 |
| 4 | 第 2 节禁止事项由「按技术」改为「按目的」，定义 M0A 契约沙盒 | C4、M7 |
| 5 | 第 5 节引入读写分离，明确 ViewModel 由 Query Service 生产 | C5、M1 |
| 6 | 第 5 节将 Policy 拆为 Policy Kernel（Domain）与 Policy Gate（Application） | H3 |
| 7 | 第 5 节新增 Capability Registry 组件与 `CapabilityPort` | H4 |
| 8 | 第 7 节状态所有权引入权威/派生/瞬态三类语义，补 Undo 所有者 | H1、H5 |
| 9 | 第 6 节依赖禁止清单全部映射为 CI 检查，补时间表示跨层约束 | M2、M4 |
| 10 | 第 9 节工程结构改为 `crates/ + apps/ + contracts/` 布局 | C1、C2、M3 |
| 11 | 第 10 节 Fixture 改为「场景 × 实体」二维结构 | H6 |
| 12 | 新增 `docs/decisions/` 决策记录机制 | M6 |
| 13 | 将 M4 AE 确定性布局原语、坐标边界和降级策略纳入 Tier-2 Capability 规划 | 用户确认 |
| 14 | 新增 Adobe Observation Pipeline、证据来源分层和同快照一致性协议；S1/S2 拆分为 Observation 与 Mutation 子门禁 | 2026-08-13 调查 |
| 15 | Observation Tier-1 元模型与宿主 Tier-2 字段分离；ViewModel 增加 `snapshotId` 与 `evidenceRefs` | 2026-08-13 调查 |
| 16 | 引入 Canonical 编辑时空世界模型、`TemporalLocus`、`rootDeliverableId`、`ContextCompiler` 与多模态 `ContextPackage` | [ADR-015](./docs/decisions/ADR-015.md) |
| 17 | 将关系型批注、Anchor Rebase、Review Session 与 Patch 写后验证纳入产品闭环 | [CR-2026-001](./docs/changes/CR-2026-001-Editorial-World-Model-and-Review-Loop.md) |

## 1. 文档目标

本文档定义正式开发前必须统一的整体结构：

- 产品边界。
- 物理架构与进程边界。
- 逻辑分层与模块职责。
- 依赖方向与可执行的守卫手段。
- 状态所有权。
- 契约体系与跨语言一致性保证。
- UI 信息架构与页面地图。
- Mock 数据与交互原型策略。
- 阶段产物、评审门槛与禁止事项。

本文档定义结构，不定义生产实现。Agent 引擎已经固定为 Pi Agent Core；桌面壳（Tauri 或 Electron）与具体模型 Provider 仍未最终选定，但二者都不再位于素材 Agent 首个闭环的架构关键路径上。

## 2. 当前阶段原则

### 2.1 UI-first 的正确含义

```text
整体结构
→ 契约草案
→ UI 信息架构
→ 低保真线框
→ 高保真 UI
→ Mock 交互原型
→ 交互评审
→ Tier-1 契约冻结
→ Pi Agent Core / Asset Agent 验证
→ 素材 Agent 垂直切片
→ Adobe 后置技术 Spike
→ Adobe Tier-2 契约冻结
→ Adobe 能力逐模块接入
```

UI-first 不代表先画一个没有真实状态边界的空壳。UI 可以先于外部集成实现，但必须由真实的领域状态、真实的权限判定结果、真实的错误类型和真实的降级路径驱动。

阶段映射：

- **M0A**：覆盖 UI-0 至 UI-6，产出整体结构、契约、信息架构、线框、视觉系统、高保真页面、Mock 交互原型，并冻结 Tier-1 契约。
- **PA0 / Asset Agent**：Tier-1 冻结后先验证 Pi Agent Core、Core Command/Query facade、素材索引、Context Package、虚拟组织提案、用户确认、Journal 与 Projection。
- **M0B Adobe**：素材 Agent 首个闭环之后，完成 Premiere、After Effects、时间轴和桌面宿主技术 Spike，据此冻结 Adobe Tier-2 契约与 Capability Matrix。
- **真实功能接入**：按第 15 节顺序逐模块替换 Mock Adapter。未通过 Adobe Spike 的能力继续走计划与标准工件降级路径。

### 2.2 禁止事项（按目的定义）

v0.1 按技术栈表述禁令（禁止创建 React 工程），这挡住了 UI-5 退出条件的唯一达成手段。本版改为按目的表述。

**M0A 禁止**：

- 创建桌面宿主工程（Tauri 或 Electron 壳）。
- 实现任何真实 Adapter：文件系统、SQLite、FFmpeg、ASR、OCR、人脸、声纹、LLM API。
- 创建 Premiere UXP 插件工程、AE ExtendScript 或 CEP 工程。
- 写入真实 Premiere 或 AE 工程。
- 创建真实模型下载器和安装器。
- 在 UI 组件中实现权限判断、媒体模型或业务编排。
- 为了演示而在 UI 中复制后端业务规则。

**M0A 允许**：

- 全部结构与契约文档、页面地图、流程图、线框、视觉稿。
- `contracts/` 定义与代码生成产物。
- `fixtures/` Mock 场景数据。
- **契约沙盒**：无桌面宿主的纯前端原型工程，见 2.3。
- **Domain、Application、Policy Kernel 的真实实现**，见 2.4。

### 2.3 契约沙盒

契约沙盒是一个可运行的前端工程，用于满足 UI-5 的可点击原型、Fixture Schema 校验、错误注入和权限演示要求。

约束：

- 无桌面宿主，浏览器内运行。
- 依赖白名单只允许三项：`contracts/` 生成产物、`fixtures/`、Mock Adapter。
- 不得引入数据库、文件系统、网络、Adobe 或模型相关依赖。

白名单由 CI 强制。沙盒工程一旦出现白名单外依赖，构建失败。

沙盒中的 UI 代码在 M0B 之后可以直接迁入产品工程，因为它只依赖 Tier-1 契约。

### 2.4 Mock 的切分线

| 组件 | M0A 状态 | 理由 |
| --- | --- | --- |
| Domain Kernel | 真实实现 | 纯逻辑，无外部依赖 |
| Policy Kernel | 真实实现 | 权限演示必须具备真实语义，否则 Tier-1 冻结缺乏依据 |
| Application 用例与状态机 | 真实实现 | 任务状态流转是 UI 演示的核心 |
| Journal 与 Projection | 内存实现 | 结构真实，持久化后置 |
| Port 之下的全部 Adapter | Mock | 唯一的 Mock 区 |

Mock 原则：

- Mock 实现与真实 Adapter 相同的 Port。
- UI 不知道当前使用 Mock 还是真实实现。
- Mock 数据必须固定、可复现、版本化。
- 禁止随机 ID、随机延迟和随机错误。
- Mock 可以注入预先定义的延迟和失败场景。
- Mock 不实现业务规则和权限算法，这些由第 2.4 表中的真实实现承担。

## 3. 产品边界

沿用 v0.1 第 3 节，无变更。

**本应用负责**：以 Pi Agent Core 运行唯一 Agent loop；本地素材导入索引组织、多媒体浏览、自然语言搜索、分析结果展示、Asset Context Package、虚拟整理提案、人机协同审核、权限确认、Journal、Projection、任务审计冲突与有限撤销；在后置阶段扩展 Intent Contract、编辑时空世界模型、EditPlan、MotionPlan、Patch 再规划与 Adobe 适配器调用。

**Adobe 负责**：Premiere 多轨时间线、实际剪辑转场调色混音、AE 合成图层关键帧表达式、最终项目状态、人工精剪与动效细化。

**本应用不提供**：自研 NLE、自研多轨时间线、自研关键帧编辑器、自研调色混音台、用 UI 假装完成 Adobe 不支持的写操作。

Adobe 作为外部权威事实来源并不意味着 Core Host 可以只信任一张截图或一段 DOM JSON。任何自动写入都必须先通过 Observation Pipeline 获取同一工程状态的结构和正式渲染证据；写后再观测验证。ShadowStudio 保存的是带来源的外部状态快照、推理和审计，不接管 Premiere 时间线或 AE Comp 的编辑事实所有权。

批注工作区同样不改变此边界。它只在 Adobe 正式证据上创建时间、空间、对象和关系锚点，并把反馈编译为待批准 Patch；真正的剪辑、关键帧、效果和混音仍在 Premiere/AE 中发生。

## 4. 物理架构与进程映射

本节为 v0.2 新增，解决 v0.1 中「核心编排运行时归属未定」的阻断问题。

### 4.1 核心决策

需求文档已明确 Rust 负责权限、进程、文件系统、更新和核心编排。以下四项硬性要求只能在 Rust 侧可靠实现，因此权威编排必须在 Rust：

| 要求 | 来源 | 为何必须在 Rust |
| --- | --- | --- |
| IPC 仅当前用户可访问，密钥走 Credential Manager | NFR-006 | 需要 Windows ACL 与 CNG 原生接口 |
| Job Object 管理可归属进程树 | NFR-008 | 需要 Win32 Job Object |
| 项目数据密钥由 DPAPI/CNG 或 TPM 包装 | 需求 25.1 | 需要原生密钥包装 |
| 物化投影与 operation journal 同事务提交 | 需求 25.6 | 事务边界必须与 Journal 写者在同一进程 |

如果编排在 TypeScript 侧，上述四项都要下沉到 Rust，编排会被劈成两半，`baseRevision` 校验、幂等键唯一性、权限 Grant 与执行之间将出现跨进程竞态，直接威胁「未授权动作为 0」和「重试重复对象为 0」两项验收。

**决策**：

1. 权威编排为 Rust crate，构成 **Core Host**。
2. Domain Kernel 以 Rust 为规范实现。TypeScript 侧只持有生成的类型和只读校验器，不实现业务规则。
3. **桌面壳降级为窗口与 IPC 转发**，不承载业务状态。

第 3 点的作用是把 Tauri 与 Electron 的选择移出架构关键路径。Core Host 支持两种装配方式，对外契约完全相同：

- **内嵌装配**：Core Host crate 直接编译进 Tauri 主进程。
- **Sidecar 装配**：Core Host 作为独立进程，壳通过 Named Pipe 连接。Electron 方案下必须使用此方式。

两种装配的边界契约相同，因此壳的更换不影响编排、Domain、Ports 和 Adapter。

### 4.2 进程清单

| 进程 | 内容 | 语言 | 生命周期 |
| --- | --- | --- | --- |
| P1 Desktop Shell | 窗口、WebView、IPC 转发、自动更新 | Rust 或 Node（取决于壳） | 应用级 |
| P2 Core Host | 权威编排、Domain、Policy、Journal、Projection、Capability Registry | Rust | 应用级 |
| P3 Model Worker | 本地媒体模型推理 | Python | 按需启停，受配额约束 |
| P4 Premiere Bridge | UXP 插件，运行在 Premiere 进程内 | UXP JavaScript | 随 Premiere |
| P5 AE Script Runner | `afterfx.exe -r`、`aerender` 子进程 | ExtendScript / 原生进程 | 单任务 |

P3 与 P5 由 Job Supervisor 管理，记录 PID、父 PID、启动命令、启动时间、端口和用途。P4 运行在用户的 Premiere 进程内，**不属于本应用可归属进程**，任何情况下不得终止。

### 4.3 层与进程映射

| 层 | 所在进程 | 说明 |
| --- | --- | --- |
| Presentation | P1（WebView） | React/TypeScript |
| Contracts 生成产物 | P1、P2、P3、P4 共有 | 由 `contracts/` 生成，各语言一份 |
| Application（命令侧） | P2 | Command Bus、Policy Gate、Task Runner、Undo Coordinator、Plan Compiler、Skill Registry |
| Application（查询侧） | P2 | Query Service、Projector |
| Domain（含 Policy Kernel） | P2 | 纯逻辑，无 IO |
| Ports | P2 | 接口定义 |
| Adapters（进程内） | P2 | 文件系统、SQLite、LLM HTTP |
| Adapters（跨进程代理） | P2 | Model Worker、Premiere、AE 的客户端侧 |
| Adapter 远端 | P3、P4、P5 | 协议实现 |
| Infrastructure | P1、P2 | 壳装配、进程管理、密钥、安装升级 |

### 4.4 IPC 边界规则

| 边界 | 传输 | 消息约束 |
| --- | --- | --- |
| P1 ↔ P2 | Named Pipe（ACL 限当前用户）或壳内 IPC | Tier-1 契约 |
| P2 ↔ P3 | Named Pipe 或 loopback，会话令牌 | Tier-1 契约 |
| P2 ↔ P4 | 由 S1 确定，属 Tier-2 | 握手返回 BridgeCapabilities |
| P2 ↔ P5 | 进程启动 + 文件与 stdio | 结构化错误回传由 S2 验证 |

规则：

- 跨进程边界的所有类型必须来自 `contracts/`。进程内私有类型禁止跨越边界。
- 所有消息必须包含 `protocolVersion`、`jobId`、`correlationId`、`idempotencyKey`。
- P3、P4 是独立发布单元，必须在握手阶段协商版本。不兼容时进入 `VERSION_UNSUPPORTED`，不得在运行时才暴露失配。

### 4.5 系统上下文

```mermaid
flowchart LR
    USER["用户"] --> SHELL["P1 Desktop Shell"]
    SHELL --> CORE["P2 Core Host"]
    CORE --> DOMAIN["Domain + Policy Kernel"]
    CORE --> CAP["Capability Registry"]
    CORE --> DATA["SQLite Journal + Projection"]
    CORE --> MW["P3 Model Worker"]
    CORE --> LLM["LLM API"]
    CORE --> PRB["P4 Premiere UXP Bridge"]
    CORE --> AEB["P5 AE Script Runner"]
    CORE --> EVIDENCE["Observation + Evidence Store"]
    PRB --> PREMIERE["Premiere Pro 2025"]
    AEB --> AFTEREFFECTS["After Effects 2025"]
    PRB --> EVIDENCE
    AEB --> EVIDENCE
```

UI 只表达用户意图和展示投影状态。UI 不直接调用模型、Adobe、文件系统、数据库或云 API。

### 4.6 Adobe Observation Pipeline

Premiere 和 AE 保持各自宿主协议，但共享同一条观测编排：

```mermaid
flowchart LR
    CTX["Capture Context S0"] --> STRUCT["Direct Structure"]
    STRUCT --> GEOM["Geometry Evaluation (AE)"]
    STRUCT --> MEDIA["Decoded Media (按需)"]
    GEOM --> RENDER["Adobe Render Evidence"]
    MEDIA --> RENDER
    RENDER --> CTX2["Capture Context S1"]
    CTX2 --> CHECK{"Fingerprint / Digest 一致?"}
    CHECK -->|是| SNAP["Immutable Observation Snapshot"]
    CHECK -->|否| DRIFT["PROJECT_DRIFT / Evidence Invalidated"]
    SNAP --> INFER["Inference (可选)"]
    SNAP --> PLAN["EditPlan / MotionPlan"]
```

规则：

- `DIRECT_STRUCTURE`、`GEOMETRY_EVALUATION`、`DECODED_MEDIA`、`RENDER_EVIDENCE`、`INFERENCE` 和 `UNKNOWN` 是不同 provenance，不得互相冒充。
- 所有证据绑定 `snapshotId + projectFingerprint + hostObjectId + hostTime`；AE Layer 证据按需再绑定 `layerId`。
- Premiere 的正式当前画面候选路径是 `Exporter.exportSequenceFrame()`；源媒体截图不能替代最终序列帧。
- AE 的正式当前画面候选路径是 Render Queue 单帧或受控副本上的 `aerender`；`sourceRectAtTime()`/Transform 只属于结构或近似几何。
- AE 单层诊断必须保留 Dependency Closure，禁止把简单 Solo 的结果当作最终视觉真相。
- S1A/S2A 只读观测通过前，对应 S1B/S2B Mutation Capability 保持 `PLAN_ONLY` 或 `DISABLED`。
- Observation Snapshot 是外部状态证据，不是用于恢复工程的 Adobe 快照；二者在契约、存储和 UI 文案中必须区分。

### 4.7 编辑时空世界模型与 Context Pipeline

Observation Snapshot 解决“某一工程状态里有什么、在什么位置、最终画面/声音是什么”；它本身还不足以让 Agent 像人类后期一样理解全片。Core Host 必须把 Premiere/AE Observation、媒体证据和影视语义编译为统一的 Canonical 时空图：

```mermaid
flowchart LR
    INTENT["Intent Contract"] --> COMPILER["ContextCompiler"]
    OBS["Premiere / AE Observation"] --> WORLD["Spatiotemporal World Snapshot"]
    MEDIA["Transcript / Audio / Media Evidence"] --> WORLD
    SEM["Scene / Shot / Story Beat Inference"] --> WORLD
    WORLD --> COMPILER
    LOCUS["TemporalLocus"] --> COMPILER
    ANNO["Open Annotations"] --> COMPILER
    COMPILER --> SUB["Task-Relevant Subgraph"]
    SUB --> PKG["ContextPackage"]
    PKG --> TXT["Text"]
    PKG --> JSON["JSON / Table"]
    PKG --> VIS["Frame / Overlay / Video"]
    PKG --> AUD["Audio / ASR"]
    PKG --> PLAN["EditPlan / MotionPlan / Patch"]
```

架构不变量：

- Canonical Snapshot 是机器事实来源；文字、表格、正式帧、Overlay、视频和音频只是同一 Snapshot 的投影。
- `TemporalLocus` 是一级值对象，至少包含绝对时间、相对进度、层级位置、语义位置、事件 delta 和多尺度前后邻域。
- `rootDeliverableId` 明确“全片”指哪个 Master Sequence/交付物。缺失时只能报告当前 Sequence/Comp 内位置，不得声称知道全片进度。
- 变速、倒放、Time Remap、Stretch、Nested Sequence、Dynamic Link 和 Precomp 使用版本化分段时间映射，不假设线性。
- LLM 默认只接收 L0 常驻摘要和 L1 任务子图；轨道、Layer、Property、帧、视频和音频通过 L2 工具按需展开，L3 完整工件只用于审计。
- 每个投影重复携带 `packageId`、`snapshotId`、fingerprint、宿主对象/时间、证据 ID、生成器版本、Hash 和 canonical digest。
- 禁止跨 Snapshot 静默拼接。任一投影漂移时整个 Context Package 返回 `PROJECT_DRIFT`。

完整定义见 [编辑时空世界模型 v0.1](./docs/architecture/Editorial-Spatiotemporal-World-Model-v0.1.md)。

## 5. 分层架构

### 5.1 Presentation Layer（P1）

**职责**：页面、组件、布局、用户输入、临时筛选与展开状态、ViewModel 展示、命令提交、事件与任务投影订阅。

**禁止**：直接访问 SQLite、直接访问文件系统、直接调用 Adobe、在组件中实现权限判断、在组件中实现媒体模型或业务编排、在组件中组合能力判断（能力可用性一律来自 Capability Registry）。

### 5.2 Application Layer（P2）

v0.1 把命令侧与查询侧混在一起，导致 ViewModel 生产者未定义。本版拆分为两侧。

**命令侧**：

- Command Bus：接收意图命令，校验 `baseRevision` 与幂等键。
- Policy Gate：收集上下文，调用 Policy Kernel，持久化 Grant，在执行前拦截。
- Plan Engine 与 Plan Compiler：LLM 提案的校验、编译与哈希锁定。
- Skill Registry：工具渐进披露，管理 L0 至 L3 四层可见性。
- Task Runner：长任务状态机驱动。
- Undo Coordinator：复合撤销与补偿编排。
- Observation Coordinator：编排 Adobe 捕获前后 fingerprint、结构读取、正式渲染/源媒体证据、Unknown、证据封装与 `PROJECT_DRIFT` 判定。
- World Model Builder：把宿主结构、时间映射、影视语义和 Evidence 组织为不可变 Canonical 时空图。
- ContextCompiler：根据 Intent、任务、`TemporalLocus`、开放批注、Capability 和预算生成任务相关 `ContextPackage`。
- Review/Patch Coordinator：验证批注 Anchor、诊断对象/关系、生成 Patch Proposal，并在写后 Observation 通过后推进到 `VERIFIED`。
- Provider 调度。

**查询侧**：

- Projector：订阅 Journal 事件，构建 SQLite 物化投影。投影更新与 journal 追加**必须在同一事务内提交**。
- Query Service：只从投影读取，产出 ViewModel。不访问领域聚合，不产生副作用；Observation 的不可变索引和证据引用进入投影后由此读取。

**横切**：

- Capability Registry：见 5.6。

命令侧不返回 ViewModel，只返回受理结果与 `correlationId`。UI 通过订阅事件与重新查询获得新状态。

### 5.3 Domain Layer（P2）

**职责**：Project、Asset、SearchResult、Transcript、Identity、IntentContract、Plan、Step、Execution、Permission、Journal、Undo、Conflict、Artifact、ObservationSnapshot、SpatiotemporalWorldSnapshot、TemporalLocus、ContextPackage、EvidenceArtifact、InferenceResult、Annotation、ReviewSession 和 Patch 的业务实体、不可变值对象、状态机、规则和事件。

**新增**：**Policy Kernel**。纯函数 `decide(action, executionMode, cloudLevel, context) -> Decision`，无 IO。决策矩阵作为数据从 `contracts/policy/matrix.json` 注入，不硬编码在代码里。

这样拆分的收益：需求文档的 9 类动作 × 3 档执行权限 × 4 级云权限组合可以穷举测试，「未授权动作数量为 0」这项验收从人工场景测试变为 CI 里的穷举证明。矩阵变更走数据 diff，评审成本大幅下降。

Domain Layer 不依赖 React、Tauri、Electron、Node、Python 或 Adobe SDK。

### 5.4 Ports Layer（P2）

v0.1 把领域仓储、外部能力和平台设施平铺在一层，且缺少读侧端口。本版按性质分为六类。

| 类别 | 语义 | 可被 Application 用例依赖 | 端口 |
| --- | --- | --- | --- |
| Query Port | 读投影，无副作用 | 是（仅查询侧） | `ProjectionQueryPort` |
| Observation Port | 读取外部权威状态并生成可审计证据；对用户工程必须只读 | 是（经 Observation Coordinator） | `PremiereObservationPort`、`AfterEffectsObservationPort`、`MediaEvidencePort` |
| Effect Port | 产生外部副作用 | 是（仅命令侧） | `ModelProvider`、`LLMProvider`、`ExecutionProvider`、`PremiereProvider`、`AfterEffectsProvider`、`RenderProvider`、`FileSystemProvider` |
| Capability Port | 报告能力与降级 | 是 | `CapabilityPort` |
| Store Port | 持久化权威事实 | 是（受限） | `JournalStore`、`SnapshotStore`、`GrantStore`、`CompensationRegistry` |
| Platform Port | 平台设施 | 否 | `ProcessSupervisor`、`SecretStore`、`ClockPort` |

Platform Port 由 Infrastructure 在装配时注入运行时容器，不出现在业务用例签名中。

v0.1 中的 `ProjectProvider`、`AssetProvider`、`SearchProvider`、`TranscriptProvider`、`IdentityProvider` 全部是读操作，已合并进 `ProjectionQueryPort`；其写操作路径改由 Command Bus 经 Domain 与 Journal 完成。`PermissionProvider` 拆为 Policy Kernel（决策）与 `GrantStore`（持久化）。

### 5.5 Adapters Layer

Adapter 把外部协议转为领域契约：Local File、SQLite、LLM API、Python Model Worker、Premiere UXP、AE ExtendScript、`afterfx`、`aerender`、FFprobe/FFmpeg 媒体取证、Mock。

Adapter 负责超时、重试、版本握手和错误归一化。Observation Adapter 还必须保留宿主原生对象 ID 与时间表示、返回证据 provenance、显式 Unknown，并证明捕获前后状态一致；它不得把模型推理写成宿主事实。Adapter 不决定产品权限和业务规则。

Premiere/AE 原生插件只提供宿主状态、原生 ID/时间、AE 空间矩阵、Premiere 序列画面/音频候选、跳转和受控执行。它们不拥有 Canonical World Graph、ContextCompiler、Intent、批注、权限、计划或审计状态。

错误归一化规则：Adapter 只能把外部错误映射到 `contracts/errors/catalog.json` 中已存在的码。映射不到时使用 `<DOMAIN>.<SUBSYSTEM>.UNMAPPED` 并进诊断，不得自造码。

### 5.6 Capability Registry

v0.2 新增组件。v0.1 中「设计期成熟度标注」「运行期桥接握手」「模型可用性」「降级标志」是同一件事的四个侧面，但没有组件承载，会导致 UI 组件内写满能力组合判断，违反 5.1 的禁止。

Capability Registry 统一表达：

| 维度 | 来源 |
| --- | --- |
| 设计期成熟度 | `MOCKED` / `CONTRACT_DEFINED` / `TECHNICALLY_VERIFIED` / `DISABLED` |
| Adobe 桥接能力 | BridgeCapabilities 运行时握手 |
| 模型可用性 | Model Worker 探测与模型注册表 |
| 硬件条件 | GPU、显存、磁盘配额 |
| 权限约束 | 执行权限档与云数据权限档 |
| 降级状态 | `degradationFlags` |

规则：

- UI 动作必须绑定 Tier-1 `commandId`，并声明 Capability 状态。
- Tier-2 尚未冻结时，原型动作必须显式标记 `TIER_2_PENDING`，`capabilityId`
  保持空值；不得用猜测值填充，也不得把动作呈现为真实可执行能力。
- 只有 Registry 已登记且准备启用外部副作用的动作，才必须绑定具体
  `capabilityId`；可用性、禁用理由和降级路径全部由 Registry 返回，UI
  不做组合判断。

这组规则让「UI 是否暗示不存在的 Adobe 能力」可自动核对，同时避免 Gate C
反向依赖后置的 Tier-2 冻结。

### 5.7 Infrastructure Layer

Windows 桌面宿主、IPC、进程管理、Named Pipe、SQLite、缓存、模型文件、Credential Manager、安装升级与诊断。

Infrastructure 负责创建和装配 Adapter，并选择 Core Host 的装配方式（内嵌或 Sidecar）。

## 6. 依赖方向与守卫

### 6.1 依赖方向

```text
Presentation (P1)
↓  仅 Tier-1 契约
Contracts（生成产物，语言中立真源）
↑
Application 命令侧 / 查询侧 (P2)
↓
Domain + Ports (P2)
↑
Adapters
↑
Infrastructure / Adobe / Models / Cloud
```

允许：

- UI 依赖 Contracts 生成产物。
- Application 依赖 Domain 和 Ports。
- Adapter 实现 Port。
- Infrastructure 创建和装配 Adapter。

### 6.2 禁止事项与对应检查

v0.1 的 8 条禁止只有人工评审兜底。本版为每条指定可执行检查，并补充两条新约束。

| 编号 | 禁止 | CI 检查 |
| --- | --- | --- |
| D1 | Domain 依赖 UI 或具体运行时 | 工作区依赖图检查 |
| D2 | UI 直接依赖 Adapter | 前端依赖白名单 |
| D3 | Model Worker 写入 Journal | `JournalStore` owner/实现边界仅存在于 P2 crate |
| D4 | Adobe Bridge 直接修改本地数据库 | Bridge crate 依赖白名单 |
| D5 | Adapter 反向控制 UI | Adapter 不得依赖 Contracts 的 ViewModel 子集 |
| D6 | 不同 Adapter 共享内部实现类型 | 跨 Adapter crate 依赖为空 |
| D7 | Mock 数据结构成为 UI 的专用接口 | Fixture 必须通过正式契约 Schema 校验 |
| D8 | 云密钥进入 Prompt、Journal 或诊断包 | 序列化白名单 + 日志脱敏测试 |
| **D9** | **帧率相关表示越过 Adapter 边界** | Domain/Application/Contracts 中禁止出现 timecode、ticks、frame index 类型 |
| **D10** | **手写跨语言契约类型** | 契约类型必须由 codegen 产出，手写即失败 |

D9 是本版新增。内部时间事实必须是整数微秒并保留原始 PTS 与 timebase，帧率相关表示只允许存在于 Adapter 边界内与展示层格式化函数中。这条不写进依赖规则就只能靠 code review 记住，而一旦泄漏到 Domain，VFR 和 drop-frame 素材上会产生无法定位的累积误差，直接威胁时间对齐验收指标。

D10 是 C2 修订的强制手段。

## 7. 状态所有权

v0.1 的所有权表存在同一状态两个所有者的问题。本版引入三类所有权语义。

### 7.1 所有权语义

| 语义 | 定义 | 变更方式 |
| --- | --- | --- |
| 权威事实 Authoritative | 系统中该状态的唯一真相 | 只能由唯一写者在事务内追加 |
| 派生投影 Derived | 可从权威事实完整重建 | 禁止直写，只能由 Projector 更新 |
| 瞬态 Ephemeral | 进程内，不持久，崩溃后丢弃无损 | 所有者自由变更 |

### 7.2 所有权表

| 状态 | 语义 | 所有者 |
| --- | --- | --- |
| 面板展开、筛选、选中项 | 瞬态 | UI |
| 用户未提交的输入 | 瞬态 | UI |
| 调度队列、连接句柄 | 瞬态 | Orchestrator |
| Project、Asset、Identity 事实 | 权威事实 | Journal |
| Project、Asset、Identity 投影 | 派生投影 | Projector |
| Plan 与 Task 状态事实 | 权威事实 | Journal |
| Plan 与 Task 状态投影 | 派生投影 | Projector |
| Task 状态迁移决策权 | —— | Orchestrator |
| 权限决策规则 | 权威事实 | `contracts/policy/matrix.json` |
| 权限 Grant | 权威事实 | Journal（经 `GrantStore`） |
| **Undo 栈与 Undo Token** | 权威事实 | Journal |
| **Undo 编排** | —— | Undo Coordinator |
| **Adobe 快照索引** | 权威事实 | `SnapshotStore` |
| **Adobe Observation Snapshot 索引** | 权威事实 | Journal / `ObservationStore` |
| **证据工件 metadata 与哈希** | 权威事实 | Journal / `EvidenceStore` |
| **Observation / Evidence ViewModel** | 派生投影 | Projector |
| **Intent Contract、Annotation、Review Session 与 Patch 状态** | 权威事实 | Journal |
| **Canonical World Snapshot、Temporal Graph 与 Spatial Graph 索引** | 权威事实 | Journal / `WorldSnapshotStore` |
| **Context Package metadata、投影 Hash 与编译清单** | 权威事实 | Journal / `ContextStore` |
| **Context Package ViewModel 与 Review ViewModel** | 派生投影 | Projector |
| 模型缓存与推理会话 | 瞬态 | Model Worker |
| Premiere / AE 连接状态 | 瞬态 | 对应 Host Adapter |
| Adobe 工程最终状态 | 权威事实 | Premiere / AE（外部） |
| 云授权租约 | 权威事实 | Journal |
| 运行期能力集合 | 派生投影 | Capability Registry |

关键规则：

- Orchestrator 拥有的是**状态迁移决策权**，不是状态本身。
- 任何状态迁移表现为「追加事件 + 更新投影」在同一事务内完成。
- 崩溃恢复时，Journal 是唯一依据，投影可整体重建。
- UI 不得通过本地状态伪造任务成功、权限通过或 Adobe 已修改。

## 8. 契约体系

v0.2 新增。至少五个运行时需要共享同一套契约：Rust Core Host、TypeScript UI、Python Model Worker、UXP JavaScript 插件、AE ExtendScript。v0.1 没有为契约定义存放位置，也没有代码生成环节，五份手写定义必然漂移。

### 8.1 单一真源

`contracts/` 是唯一真源，内容为语言中立定义：

| 内容 | 形式 |
| --- | --- |
| Command、Event、Error、ViewModel、Plan、Fixture 结构 | JSON Schema draft 2020-12 |
| Task State、Adobe State、Permission Decision、Degradation Flag、Actor Type 枚举 | 枚举清单 |
| 错误码目录 | `errors/catalog.json` |
| 权限决策矩阵 | `policy/matrix.json` |
| Plan canonicalization 规范与测试向量 | 规范文本 + 向量集 |
| Observation Snapshot、Evidence Reference、Inference、Unknown、Intent Contract、TemporalLocus、Context Package、Annotation、Review Session 元模型 | JSON Schema draft 2020-12 |

由 `contracts/` 生成：TypeScript 类型、Rust serde 结构、Python 模型、UXP 侧运行时校验器。

CI 强制三条：

1. 任何手写契约类型即失败（D10）。
2. 任何 Fixture 未通过 Schema 校验即失败。
3. Rust 与 TypeScript 对 canonicalization 测试向量必须产出相同 SHA-256。

第 3 条是防篡改校验的基础。Plan 由 Core Host 编译校验、由 UI 展示，如果两侧 canonicalization 在字段序、数字格式或空值处理上有差异，批准哈希与执行哈希会失配，导致校验要么频繁误报，要么被迫放宽到形同虚设。

### 8.2 契约分级

v0.1 把 Adobe Capability 列为 UI-6 冻结项，但 Capability 结论要等 M0B 的 S1/S2。同一个东西被安排冻结两次，且第一次冻结时依据尚不存在。本版按依赖关系分级。

| 级别 | 内容 | 冻结时机 |
| --- | --- | --- |
| **Tier-1**（能力无关） | Command、Event、Error、Task State、Permission Decision、ViewModel、Plan Schema 的能力无关部分、CapabilityDescriptor **元模型**；Observation、Evidence、Inference、Unknown、Intent Contract、TemporalLocus、Context Package、Annotation、Review Session 的宿主中立元模型 | UI-6 |
| **Tier-2**（能力绑定） | 具体能力条目集合、`supportedTasks` 取值、dry-run 与补偿支持位；Premiere Track/TrackItem/Component/Marker/Sequence Render/Audio 字段；AE Comp/Layer/Property/Matrix/Geometry/Render 字段；时间/空间映射、误差门槛、查询能力和降级工件类型 | M0B（S1A/S1B、S2A/S2B、S3、S9 后） |

CapabilityDescriptor 元模型指「如何描述一项能力」，不是「有哪些能力」。Observation 与 Context 元模型同理：Tier-1 可以冻结 `snapshotId`、宿主、对象引用、`rootDeliverableId`、`TemporalLocus`、provenance、evidenceRefs、unknowns、consistency 和投影绑定的形状，但具体 Premiere/AE 字段和实际可读能力必须等 Spike 证据。

M4 规划的 `ae.layout.*` 原语包括对齐、等距分布、固定行列网格、Cell 适配、统一尺寸、固定间距和 Comp 居中。它们的具体任务 ID、参数枚举、2D/父级/3D 坐标支持、关键帧/表达式冲突策略、回读字段与误差门槛均属于 Tier-2，必须由 S2 Fixture 证明后进入 Capability Matrix；未通过项只能为 `PLAN_ONLY` 或 `DISABLED`。

UI 只依赖 Tier-1，加上运行时向 Capability Registry 查询。这样 S1/S2 的结论变化只改数据，不改 UI 语义。v0.1 风险表中「后续真实接入重写 UI」的控制手段由此真正成立——单靠「Mock 与 Real 实现同一 Port」只能保证调用形状不变，保证不了能力集合不变，而按钮存不存在、灰不灰、点了是执行还是导出 EDL，取决于能力集合。

### 8.3 命名与版本

**枚举**：线上表示统一为 `SCREAMING_SNAKE_CASE`，由 `contracts/` 生成，任何一侧不得手写。UI 展示文案通过 i18n 映射表处理，禁止在代码里做大小写转换。

v0.1 中 Task 状态与 Adobe 状态在结构文档用小写、在需求文档用大写，需按本条统一。这类差异在跨语言序列化时表现为「状态卡住不动」而非报错，排查成本极高。

**错误码**：格式 `<DOMAIN>.<SUBSYSTEM>.<CODE>`。

```text
ADOBE.PREMIERE.PROJECT_DRIFT
ADOBE.AE.SCRIPT_VALIDATION_FAILED
MODEL.ASR.NOT_INSTALLED
POLICY.CLOUD.BLOCKED
STORE.JOURNAL.REPLAY_MISMATCH
```

`category`、`retryable`、`userAction` 在目录中定义，不由各 Adapter 自定，否则同一类失败在不同 Adapter 会给出不同的用户指引。

**版本字段**：

| 对象 | 版本字段 |
| --- | --- |
| Command | `schemaVersion`（v0.1 缺失，本版补） |
| Event | `schemaVersion` |
| ViewModel | `viewVersion`（v0.1 缺失，本版补） |
| Plan | `planVersion`、`schemaVersion`、`canonicalizationVersion` |
| IPC 消息 | `protocolVersion` |

P3、P4 是独立发布单元，版本协商在握手阶段完成，不兼容进入 `VERSION_UNSUPPORTED`。

### 8.4 Command 结构

```text
commandId
schemaVersion
projectId
actor
baseRevision
intent
payload
idempotencyKey
requestedPermission
createdAt
```

### 8.5 Event 结构

```text
eventId
eventType
schemaVersion
causationId
correlationId
projectId
planId
stepId
actor
timestamp
payload
result
```

### 8.6 ViewModel 结构约定

每个 ViewModel 必须携带：

```text
viewVersion
sourceRevisionId
snapshotId（展示 Adobe 外部状态时必填）
evidenceRefs
degradationFlags
```

`sourceRevisionId` 让 UI 展示的每个结果可回指本地 revision，是「相同查询、相同索引 revision、相同配置必须返回可复现排序」这项要求在读路径上的落地手段。`snapshotId` 与 `evidenceRefs` 让涉及 Adobe 当前状态的画面、结构、几何、Unknown 和模型判断回指同一次观测；不涉及 Adobe 状态时 `snapshotId` 可以为 `null`，但 `evidenceRefs` 仍使用空数组而不是省略。

### 8.7 UI 动作轨迹

每个可执行 UI 动作必须能够映射为：

```text
User Intent
→ Command
→ Policy Decision
→ Plan / Execution
→ Domain Events
→ Journal + Projection（同事务）
→ Audit Entry
→ Undo Token 或不可撤销原因
```

### 8.8 Audit Entry

Actor、Subject、Command ID、Correlation ID、Before/After 摘要、权限结果、执行结果、错误或拒绝原因、是否可撤销。

## 9. 目标工程结构

下列目录是目标工程结构。当前已经建立 `contracts/`、`fixtures/`、`docs/`、
`apps/contract-sandbox/`，以及 7-crate Rust workspace。现有 `domain-kernel`、
`ports`、`app-core` 和四个 `*-boundary` crate 只提供素材纯逻辑与 Gate D
源码图证据；桌面应用、Worker、真实 Bridge、持久化和具备外部 IO 的 Adapter
仍未创建。

```text
/
├─ contracts/                  # 语言中立单一真源
│  ├─ schemas/
│  │  ├─ command/
│  │  ├─ event/
│  │  ├─ viewmodel/
│  │  ├─ plan/
│  │  ├─ observation/
│  │  ├─ evidence/
│  │  ├─ error/
│  │  └─ fixture/
│  ├─ enums/
│  ├─ errors/catalog.json
│  ├─ policy/matrix.json
│  ├─ capability/             # Tier-1 元模型 + Tier-2 条目
│  ├─ canonicalization/       # 规范 + 跨语言测试向量
│  └─ codegen/                # 生成配置
├─ crates/                     # Rust，权威编排
│  ├─ domain-kernel/
│  ├─ policy-kernel/
│  ├─ app-core/               # 命令侧 + 查询侧
│  ├─ ports/
│  ├─ capability-registry/
│  ├─ observation-coordinator/
│  ├─ skill-registry/
│  ├─ core-host/              # 可内嵌或作为 sidecar
│  └─ adapters/
│     ├─ filesystem/
│     ├─ sqlite/              # 实现 JournalStore / Projection
│     ├─ llm/
│     ├─ model-worker/
│     ├─ premiere/
│     ├─ after-effects/
│     ├─ media-evidence/
│     ├─ render/
│     └─ mock/
├─ apps/
│  ├─ desktop-shell/          # 窗口 + IPC 转发，M0B 后创建
│  ├─ desktop-ui/             # React/TypeScript
│  └─ contract-sandbox/       # M0A 契约沙盒，依赖白名单受限
├─ workers/
│  └─ python-model/
├─ bridges/
│  ├─ premiere-uxp/
│  └─ ae-extendscript/
├─ fixtures/
│  ├─ catalog.json
│  └─ <scenario>/<entity>.json
├─ artifacts/
│  └─ observation/              # 正式运行时证据；M0A 不创建真实工件
├─ tests/
│  ├─ contract/
│  ├─ policy-exhaustive/      # 权限矩阵穷举
│  ├─ canonicalization/       # 跨语言哈希一致性
│  ├─ architecture/           # D1..D10 依赖守卫
│  ├─ integration/
│  ├─ e2e/
│  └─ visual/
└─ docs/
   ├─ requirements/
   ├─ architecture/
   ├─ decisions/              # ADR
   ├─ ui/
   ├─ contracts/
   ├─ spikes/
   └─ verification/
```

相对 v0.1 的结构变更：

- `packages/` 拆为 `crates/`（Rust 编排）与 `apps/`（TypeScript UI）。v0.1 把 `domain-kernel`、`app-core`、`ports` 放在 npm workspace 惯例目录下，与「Rust 负责核心编排」冲突。
- 新增 `contracts/`。v0.1 的 `plan-schema` 是 TypeScript 包，Rust 与 Python 无法消费，已并入 `contracts/`。
- `persistence-sqlite` 移入 `crates/adapters/sqlite`，它本质是 `JournalStore` 的实现，v0.1 中与 `adapters/` 平级不一致。
- `skill-registry` 归 Application 侧；Pi Agent Core 管理工具渐进披露，Rust Core 的 Capability Registry 决定可披露与可执行集合。
- `ui-components` 并入 `apps/desktop-ui`，`ui-contracts` 由 `contracts/` 生成，不再单独维护。
- 新增 `docs/decisions/`。
- `tests/` 新增三类可执行守卫目录。

## 10. Mock 与 Fixture 架构

### 10.1 Fixture 结构

v0.1 有两套互相冲突的 fixtures 目录定义（一处按实体、一处按场景）。本版合并为二维。

```text
fixtures/
├─ catalog.json                    # 场景清单与覆盖矩阵
├─ happy-path/
│  ├─ projects.json
│  ├─ assets.json
│  ├─ search.json
│  └─ ...
├─ empty/
├─ loading/
├─ permission-denied/
├─ cloud-blocked/
├─ unsupported-media/
├─ low-confidence/
├─ identity-conflict/
├─ project-drift/
├─ premiere-observation/
├─ ae-observation/
├─ context-package/
├─ temporal-locus/
├─ review-annotation/
├─ annotation-rebase/
├─ patch-conflict/
├─ evidence-unknown/
├─ task-partial/
├─ cancel-and-recover/
├─ undo-expired/
└─ adobe-unavailable/
```

### 10.2 Fixture 内容要求

每个 Fixture 必须包含场景说明、输入命令、初始状态、事件序列、最终 ViewModel、错误码、权限结果、Audit Entry、Undo 或不可撤销原因。涉及 Adobe 的 Fixture 还必须包含 `snapshotId`、fingerprint、`rootDeliverableId` 或缺失原因、`TemporalLocus`、宿主对象/时间引用、evidence refs、Unknown、捕获前后摘要和预期一致性状态。涉及审核的 Fixture 还必须包含 Annotation Anchor、锚点状态、Review Session、Patch 状态与写后验证结果。

这九项由 `contracts/schemas/fixture/` 定义为 Schema 并强制校验，不依赖人工检查。

### 10.3 覆盖矩阵

`catalog.json` 记录场景 × 实体的覆盖情况，用于度量 UI-5 的非 Happy Path 覆盖率。评审时看矩阵而不是逐个翻文件。

### 10.4 动作成熟度标注

每个可点击动作必须绑定 Tier-1 `commandId` 并声明 Capability 状态。Tier-2
尚未冻结时使用 `TIER_2_PENDING` 和空 `capabilityId`；进入真实能力启用阶段后，
具体 `capabilityId` 与成熟度由 Capability Registry 返回：

```text
MOCKED
CONTRACT_DEFINED
TECHNICALLY_VERIFIED
DISABLED
```

视觉稿可以不显示这些文字，但设计评审文档必须记录，且可由脚本从 Registry 直接导出。

## 11. UI 架构

UI 信息架构、页面地图、左侧资源树、中央工作区视图、右侧检查器、底部任务抽屉、首次启动流程、UI 状态体系、核心用户流程、视觉原则和评审清单，全部沿用 v0.1 第 10 至 21、25 节，本版只列增量约束。

### 11.1 增量约束

| 约束 | 理由 |
| --- | --- |
| 每个动作绑定 Tier-1 `commandId` 与 Capability 状态；真实启用时再绑定具体 `capabilityId` | 5.6 |
| UI 组件内禁止能力组合判断 | 5.1 |
| UI 只消费 Tier-1 契约 | 8.2 |
| 枚举展示文案走 i18n 映射，不做大小写转换 | 8.3 |
| 每个列表与详情视图必须展示或可追溯 `sourceRevisionId` | 8.6 |
| 展示 Adobe 当前状态的 ViewModel 必须可追溯 `snapshotId`、`evidenceRefs`、一致性和 Unknown | 4.6、8.6 |
| Agent 与 Review ViewModel 必须展示当前 Host/根交付物位置、开放批注和 Context Package 完整性 | 4.7 |
| 审核中央区域只能是证据播放器、只读位置/邻域导航和 Annotation Overlay，不得演化为时间线或关键帧编辑器 | 产品边界 |
| 帧率相关时间表示只能出现在展示层格式化函数中 | D9 |
| 错误展示只依据错误码目录，不解析异常字符串 | 8.3 |

### 11.2 沿用的关键设计

以下 v0.1 设计经评审确认正确，明确保留：

- 四区布局：顶部工具栏 40px、左侧资源树 220px、中央自适应、右侧检查器 320px、底部任务抽屉 220px 可折叠、状态栏 24px。
- 全部直角，`border-radius: 0`；深灰黑白为基础色；蓝青表选中可执行、琥珀表等待确认、红色表失败与破坏性操作；禁止用颜色作为唯一状态表达。
- 计划视图使用阶段列表，不使用自由画布，不模拟时间线。
- 素材预览的事件标尺不是剪辑时间线，不显示轨道、片段修剪、转场或关键帧。
- Review 工作区使用正式帧/短视频、ID/Geometry Overlay、位置条、只读邻域证据和问题列表；批注可以锚定时间、对象和关系，但不提供直接修剪或关键帧操作。
- 人物视图必须避免「系统已经实名识别」的暗示，保留 Unknown 与人工复核。
- NG 一律使用「候选」措辞。
- 执行权限与云数据权限是两个独立入口。

### 11.3 可扩展应用壳

完整 V1 页面在 M0A 统一纳入信息架构，真实能力仍按 M1 至 M5 分阶段接入。应用壳采用注册式扩展，不允许新增功能时重写顶栏、导航、工作区、检查器或任务抽屉。

| 注册表 / 槽位 | 职责 |
| --- | --- |
| `NavigationRegistry` | 注册分组、顺序、路由、工作区与 Badge 槽位 |
| `WorkspaceViewRegistry` | 注册 ViewModel、Command、Capability、检查器和状态槽位 |
| `InspectorTabRegistry` | 按当前对象上下文注册检查器标签 |
| 全局任务抽屉 | 承载任务、权限请求、日志和恢复，不由页面复制 |
| 全局状态栏 | 承载索引、模型、Adobe、云和 revision 状态 |

每个工作区必须声明 `viewId`、`routePattern`、`requiredViewModel`、`commandIds`、`capabilityIds`、`inspectorTabs`、`statusSlots` 和支持的通用状态。左导航、右检查器和任务抽屉可独立折叠，折叠只影响瞬态布局，不改变业务状态。

详细规范见 [M0A-02 信息架构与可扩展布局规范](./docs/ui/M0A-02-Information-Architecture-v0.1.md)。

## 12. UI-first 开发流程

### UI-0 整体结构

产物：本文档、产品边界、物理架构与进程映射、模块图、页面地图、状态所有权。

退出条件：

- 不存在「UI 直接调用后端或 Adobe」的结构。
- 产品与 Adobe 边界清楚。
- **核心编排的运行时归属已冻结**（第 4 节）。
- **层与进程映射完整**，每层都有明确所在进程。
- 无产品工程代码产物。

### UI-1 信息架构

产物：页面地图、导航树、主工作区结构、核心流程、状态清单。

退出条件：

- V1 所有核心任务都能映射到页面和入口。
- 不出现自研 NLE 或 AE 编辑器。
- 权限与云数据是两个独立入口。

### UI-2 低保真线框

顺序：主素材工作区、搜索结果、素材检查器、AI 计划、权限确认、任务执行、人物审核、审计与撤销、首次启动、设置与诊断。

退出条件：

- 主流程不依赖颜色也能理解。
- 高风险动作有明确确认点。
- 所有页面都有空、错、加载和降级位置。

### UI-3 视觉系统

产物：色彩 Token、字体字号、间距、分割线、图标、表格、输入控件、状态徽标、Tooltip、焦点/Hover/Pressed/Disabled。

退出条件：所有圆角为 0；1366x768 无重叠截断；高密度但可扫描；AI、人工、系统、Adobe 来源可区分。

### UI-4 高保真页面

必须完成：素材库、搜索、预览工作台、人物与声纹、NG 与质量、计划、执行、审计、设置、首次启动。

退出条件：所有关键状态都有视觉稿；不只展示成功场景；所有按钮有真实 Tier-1
Command 对应，并明确声明 `TIER_2_PENDING` 或已登记的具体 `capabilityId`。

### UI-5 Mock 交互原型

在契约沙盒（2.3）中完成。

产物：可点击原型、Fixture Catalog、Mock Event Sequence、任务进度与错误注入、权限与撤销演示。

退出条件：

- 关键用户流程可完整走通。
- Fixture 全部通过契约 Schema 校验（CI）。
- Adobe Observation Fixture 能回放结构、渲染证据、Unknown 与 `PROJECT_DRIFT`，不把推理冒充宿主事实。
- **权限流程使用真实 Policy Kernel**（2.4），非模拟结果。
- 沙盒依赖白名单检查通过。
- 无阻断级交互问题。
- 原型不会暗示不存在的 Adobe 能力（由 Capability Registry 导出核对）。

### UI-6 Tier-1 契约冻结

冻结 Tier-1 全部内容（8.2）。

退出条件：

- 所有契约对象具备版本字段（8.3）。
- 枚举命名统一，无手写契约类型（D10）。
- canonicalization 跨语言测试向量通过。
- 错误码目录完整，无 `UNMAPPED` 遗留。
- 权限矩阵穷举测试通过。
- UI 不依赖 Mock 专用字段（D7）。
- UI 不依赖任何 Tier-2 内容。
- 真实 Adapter 可以在不改 UI 语义的情况下替换 Mock。

**Adobe Capability 不在 UI-6 冻结**，改由 M0B 冻结为 Tier-2。

## 13. Phase Gate

每个 Gate 的检查项尽量对应可执行验证，人工评审只兜底。

### Gate A 结构通过

- 产品边界清晰。
- 层级与依赖方向清晰。
- **核心编排运行时归属已冻结**。
- **层与进程映射完整**。
- 状态所有权唯一，三类语义标注完整。
- 无产品工程代码。

### Gate B 信息架构通过

- 页面地图完整。
- 核心流程可达。
- 权限、错误和降级有入口。

### Gate C UI 原型通过

- 主流程可完整操作。
- 非 Happy Path 覆盖率达标（由 `fixtures/catalog.json` 矩阵度量）。
- 无阻断级问题。
- 全部动作绑定 Tier-1 Command 和 Capability 状态；`TIER_2_PENDING` 动作保持
  不可真实执行，不虚构 Adobe 能力。

### Gate D Tier-1 契约冻结

- Schema 校验、canonicalization 一致性、权限穷举、依赖守卫 D1 至 D10 全部通过。
- Mock 与 Real Adapter 的替换边界清楚。
- D3 至 D6 可由 ADR-017 定义的零 IO 结构骨架提供源码图证据；这只关闭结构
  守卫，不代表 Journal 持久化、Adobe、模型或真实 Adapter 可用。
- Gate C 接受、正式 Gate D 评审、批准人与冻结状态已独立完成并记录于
  `docs/verification/EV-M0A-09-006.md`；Tier-1 现为 `FROZEN / READY`。

### Gate E Tier-2 契约冻结（M0B 后）

- S1A、S1B、S2A、S2B、S3 结论已录入 Capability Matrix。
- S9 ContextCompiler、TemporalLocus、Annotation Rebase 和多模态完整性结论已录入 Capability Matrix。
- S1A/S2A Observation 通过证据先于对应 Mutation；未通过的宿主观测不得启用写能力。
- Premiere/AE 已证明字段、正式渲染路径、Unknown、误差门槛和版本差异已冻结。
- 未通过项在 UI 中有对应降级路径且已演示。
- Tier-2 变更未触发 UI 语义变更。

### Gate F 功能接入

- 每个真实 Adapter 通过 Contract Test。
- 权限与 Journal 证据完整。
- 失败、取消和恢复可验证。

### Gate G 发布

- Adobe、时间轴、权限、幂等、禁云和 Journal 达到需求文档的 Go 条件。

## 14. 决策记录

`docs/decisions/` 存放 ADR，记录背景、选项、决策与后果。

M0A 必须建立的 ADR：

| 编号 | 主题 | 状态 |
| --- | --- | --- |
| ADR-001 | 核心编排采用 Rust，桌面壳降级为窗口与 IPC 转发 | 本版决定 |
| ADR-002 | 契约采用语言中立单一真源与代码生成 | 本版决定 |
| ADR-003 | 契约分为 Tier-1 与 Tier-2，冻结时机分离 | 本版决定 |
| ADR-004 | M0A 允许契约沙盒，禁令按目的而非技术表述 | 本版决定 |
| ADR-005 | 读写分离，ViewModel 由 Query Service 生产 | 本版决定 |
| ADR-006 | Policy Kernel 为纯函数，决策矩阵为数据 | 本版决定 |
| ADR-007 | 核心许可证采用 Apache-2.0 | `ACCEPTED` |
| ADR-008 | Tauri 2 与 Electron 的最终选择 | `PROPOSED`，推迟到 Gate E |
| ADR-009 | 保留完整 V1 UI 基线并分阶段实现 | `ACCEPTED` |
| ADR-010 | 云 LLM Provider 最小统一协议 | `PROPOSED`；Gate D 只冻结 Tier-1，云 LLM 接入前另行决策 |
| ADR-011 | Premiere UXP Observation、最终帧与实际可用写 API | 待 S1A/S1B |
| ADR-012 | AE Composition Observation、正式渲染、任意脚本与模板脚本审批边界 | 待 S2A/S2B |
| ADR-013 | 内部标注数据集、评测脚本、阈值与责任人 | 待定 |
| ADR-014 | 项目密钥采用 DPAPI/CNG、TPM 包装或其他 | 待 S7 |
| ADR-015 | Canonical 编辑时空世界模型与多模态 Context Package | `ACCEPTED` |

ADR-008 因 ADR-001 的壳解耦决策，不再阻塞架构，可安全推迟到 M0B。

## 15. 真实功能接入顺序

Tier-1 冻结前允许实现无外部 IO 的素材 Domain/Application 纯逻辑和 ADR-017
结构骨架。Tier-1 冻结后接入素材 IO、Projection、Pi 生产进程与 UI 真实状态；
Adobe 写能力继续等待对应 Observation Spike 与 Tier-2 冻结。

1. Core Host 装配与基础 IPC。
2. Project、Settings 与 Permission。
3. Journal、Projection、Task 与 Audit。
4. 本地文件、SQLite 与素材索引。
5. Pi Agent Core Node runtime 接入已冻结的类型化 Command/Query facade。
6. 搜索、素材浏览与 Asset Context Package。
7. 虚拟集合/标签提案、用户确认、Journal 与 Projection 闭环。
8. ASR、NG、人物、声纹与 Active Speaker 分析 Provider。
9. Undo、Compensation、离线与恢复。
10. Premiere Observation Adapter，通过后再接 Premiere Mutation Adapter。
11. After Effects Observation Adapter，通过后再接 AE Mutation/Render Adapter。
12. Canonical 编辑 World Model、Intent 与 Review/Patch Coordinator。
13. 安装、升级、诊断与发布。

每接入一个模块：

```text
Mock Contract Test
→ Real Adapter Contract Test
→ Integration Test
→ UI Fixture Replay
→ E2E
→ Visual Regression
```

## 16. 风险与控制

| 风险 | 控制方式 | 本版变化 |
| --- | --- | --- |
| UI 暗示不存在的 Adobe 能力 | Capability Registry 统一裁决，动作强制绑定 `capabilityId` | 由人工评审改为可自动核对 |
| Mock 漂移 | Fixture 使用正式契约并 CI 校验 | 增加 Fixture 自身 Schema |
| 跨语言契约漂移 | `contracts/` 单一真源 + codegen + D10 | 本版新增 |
| 计划哈希失配 | canonicalization 跨语言测试向量 | 本版新增 |
| UI 写入业务规则 | UI 只发送 Command，Policy 与 Domain 统一处理 | 增加能力判断禁令 |
| 权限漏判 | Policy Kernel 纯函数 + 矩阵穷举测试 | 由人工场景测试改为穷举证明 |
| 只设计 Happy Path | Fixture 覆盖矩阵度量 | 由主观判断改为矩阵度量 |
| 把事件标尺做成隐性时间线 | 禁止轨道、修剪、转场和关键帧控件 | 不变 |
| 权限混淆 | 执行权限与云权限分区显示 | 不变 |
| 撤销承诺过强 | UI 显示补偿、快照、过期和不可撤销 | 补 Undo 所有权与端口 |
| 人物误识别 | 匿名、Unknown、置信度和人工锁定 | 不变 |
| 后续真实接入重写 UI | Tier-1/Tier-2 分级 + 同 Port | 由「同 Port」升级为「同 Port + 能力集合外置」 |
| Agent 只知道结构参数却误判最终画面 | Observation Pipeline 分离结构、几何、源媒体、正式渲染与推理 | 本版新增 |
| 结构 JSON 与截图来自不同工程状态 | S0/S1 fingerprint、对象 digest、证据哈希与 `PROJECT_DRIFT` | 本版新增 |
| Agent 只看到当前局部，不理解全片位置和前后关系 | `rootDeliverableId`、`TemporalLocus`、多尺度邻域与任务相关子图 | 本版新增 |
| 完整工程一次塞入 Prompt 导致上下文失控 | ContextCompiler L0-L3、预算和按需查询 | 本版新增 |
| JSON、帧、视频或音频跨 Snapshot 拼接 | 每个投影重复绑定 Snapshot/Fingerprint/Hash/Canonical Digest | 本版新增 |
| 批注在工程变化后错绑对象 | Anchor 状态、显式 Rebase、`STALE/AMBIGUOUS/ORPHANED`，禁止静默重绑 | 本版新增 |
| Adapter 成功被误当成修改完成 | Patch 只有写后 Observation 和正式渲染通过才进入 `VERIFIED` | 本版新增 |
| 未公开宿主字段被猜测 | Tier-2 Capability Probe + `UNKNOWN` | 本版新增 |
| AE Solo 诊断破坏 Matte/Adjustment/Camera 等依赖 | Dependency Closure + 受控诊断副本 | 本版新增 |
| 时间精度累积误差 | D9 禁止帧率表示越层 | 本版新增 |
| 桌面壳选型变更导致返工 | Core Host 与壳解耦，支持内嵌与 sidecar 两种装配 | 本版新增 |

## 17. 当前阶段交付物

**交付**：

1. 本整体结构文档。
2. 架构评审报告。
3. 需求文档 v0.2（已按评审第 6 节同步 Rust Core、契约分级、枚举命名、Capability Registry、状态所有权与待定项清单）。
4. `contracts/` Tier-1 定义与代码生成配置。
5. UI 页面地图与状态矩阵。
6. 线框图清单。
7. `fixtures/catalog.json` 覆盖矩阵与 Fixture 集。
8. 契约沙盒工程。
9. `docs/decisions/` 中 ADR-001 至 ADR-010、ADR-015 与 ADR-016（ADR-011 至 ADR-014 仍按对应 Spike 待建立）。
10. Tier-1 契约冻结清单。
11. 编辑时空世界模型、批注/Patch 闭环与开源项目审计设计文档。

**不交付**：

- 桌面宿主工程。
- 具备外部 IO 或宿主能力的真实 Adapter；ADR-017 零 IO boundary 不在此列。
- Adobe 插件。
- 数据库。
- 模型。
- 真实 API 调用。

## 18. 当前进度与下一阶段

Gate A 已通过，M0A-04 已获评审接受；M0A-06 高保真关键页、M0A-07 Fixture 设计与 M0A-08 契约沙盒已经形成可评审产物。当前产物包括：

1. ADR-001 至 ADR-010、ADR-015、ADR-016、V1 范围基线与 CR-2026-001/004。
2. 页面地图、注册式导航、工作区、检查器和状态槽位规范。
3. Tier-1 契约对象、目录、版本、生产者与消费者设计，以及 `FROZEN` 的 `contracts/` 真源；`m0a09-candidate-baseline.json` 保留 `PRE_FREEZE` 候选治理信封，其哈希清单记录最终冻结兼容源集。
4. 覆盖完整 V1 页面和非 Happy Path 的可交互高保真 UI。
5. 15 个固定场景、97 份 Schema 校验 Fixture、Policy Kernel、Mock Adapter 与浏览器契约沙盒。
6. S1A Premiere 与 S2A AE Observation 的 `DESIGN_ONLY / NOT_STARTED` Spike 设计。
7. Canonical 世界模型、Context Package、关系型批注与 Patch 闭环的 `DESIGN_BASELINE / NOT_IMPLEMENTED` 规范。
8. Pi Agent Core 0.84.2 Windows 隔离 Spike 的工具调用、事件流、取消、幂等与进程清理证据。
9. ADR-017 零 IO D3-D6 结构骨架与素材 Domain/Ports/Application 纯逻辑。

M0A-09 已通过 D1-D10、正式评审与批准，Tier-1 契约集现为
`FROZEN / READY`；素材 Domain/Ports/Application 纯逻辑与 D3-D6 零 IO
boundary 已纳入冻结证据。下一步接入本地素材扫描、持久化索引/Projection、
Pi 类型化素材工具、Policy/审批、虚拟集合和 UI 真实状态。Pi Spike 与结构
boundary 不属于外部能力，真实素材 IO、Adobe Adapter、桌面宿主、数据库和
模型 Provider 尚未创建。

以上属于 M0A、素材核心纯逻辑与隔离的 Pi 选型验证。Gate D 已通过，后续按
第 15 节以独立任务交付素材 Agent；每项真实 IO、Pi 生产进程、持久化和 UI
业务状态接线仍需单独验证。
Adobe M0B 按 S1A → S1B、S2A → S2B、S3 与 S9 执行，但不再阻塞素材
Agent 首个闭环。
