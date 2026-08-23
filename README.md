# ShadowStudio

ShadowStudio 是 Windows 本地优先的媒体素材整理 Agent。产品唯一使用 Pi Agent Core 作为 Agent 引擎，先交付素材导入、搜索、分析与虚拟组织能力；Premiere Pro 与 After Effects 作为后置编辑执行与事实来源。

Gate D 已于 2026-08-23 正式通过，Tier-1 契约集现为 `FROZEN / READY`。ADR-016 已确定 `@earendil-works/pi-agent-core` 为唯一 Agent 引擎；下一阶段优先推进素材 Agent 的真实纵向切片，Adobe 交互继续后置。当前冻结只覆盖治理、契约和验证基线，不代表 Pi 生产进程、素材 IO、Journal 持久化、数据库、模型网络、Adobe 或 UI 真实业务状态已经接入。

`apps/client/` 已提供 React + TypeScript + MUI 的媒体管理器交互实现，但只消费确定性 Mock。它是纯桌面应用，UI 验收基准为 `1920x1080`，不提供移动端适配。仓库仍不包含 Tauri/Electron 桌面宿主、Adobe 插件、数据库、模型服务、网络接入或真实 Adapter。

## React 客户端

```powershell
npm install
npm run verify:all
npm run dev:client -- --host 127.0.0.1 --port 18767 --strictPort
```

客户端实现与边界见 [apps/client/README.md](./apps/client/README.md)。当前视觉与交互证据见 [EV-CLIENT-UI-001](./docs/verification/EV-CLIENT-UI-001.md)。

## Rust Core 底座

`crates/domain-kernel/`、`crates/ports/` 与 `crates/app-core/` 已提供素材
注册、带来源与 Projection 快照的 Asset Context、受上下文约束的虚拟整理提案，
以及携带审批证据的确认 typed facade。四个
`*-boundary` crate 只提供 D3-D6 源码依赖图证据，不包含真实 IO 或运行时
装配。`JournalStore` 仍只有 Port 和 P2 owner marker，不包含持久化实现。

```powershell
npm run verify:core
```

## 当前文档基线

- [需求与技术规格 v0.2](./Agent-Media-Production-Requirements-v0.2.md)
- [整体结构 v0.2](./Agent-Media-Production-Overall-Structure-v0.2.md)
- [项目交付规划 v0.1](./Agent-Media-Production-Project-Plan-v0.1.md)
- [架构评审 v0.1](./Agent-Media-Production-Architecture-Review-v0.1.md)
- [ADR 索引](./docs/decisions/README.md)
- [V1 范围基线](./docs/product/V1-Scope-Baseline-v0.1.md)
- [M0A-02 信息架构](./docs/ui/M0A-02-Information-Architecture-v0.1.md)
- [M0A-03 Tier-1 契约目录设计](./docs/contracts/M0A-03-Tier-1-Contract-Directory-Design-v0.1.md)
- [M0A-04 低保真 UI](./docs/ui/low-fidelity/index.html)
- [M0A-05 视觉系统](./docs/ui/high-fidelity/M0A-05-Visual-System-v0.1.md)
- [媒体管理器高保真母版 v0.2](./docs/ui/high-fidelity/media-manager-v0.2.html)
- [M0A-06 连续工作流与双向动效](./docs/ui/high-fidelity/M0A-06-Continuous-Workflow-and-Motion-v0.1.md)
- [高保真关键页原型 v0.3](./docs/ui/high-fidelity/media-manager-v0.3.html)
- [M0A-07 Fixture Catalog 与覆盖设计](./docs/fixtures/M0A-07-Fixture-Catalog-and-Coverage-Design-v0.1.md)
- [M0A-07 Fixture 设计索引](./docs/fixtures/README.md)
- [M0A-08 Tier-1 候选契约](./contracts/README.md)
- [M0A-08 浏览器契约沙盒](./apps/contract-sandbox/index.html)
- [M0A-08 正式目录 Fixture Catalog](./fixtures/catalog.json)
- [React 交互客户端](./apps/client/README.md)
- [CR-2026-002 提前启动 React 交互客户端](./docs/changes/CR-2026-002-React-Interaction-Client.md)
- [编辑时空世界模型 v0.1](./docs/architecture/Editorial-Spatiotemporal-World-Model-v0.1.md)
- [批注与 Patch 闭环 v0.1](./docs/product/Review-Annotation-and-Patch-Workflow-v0.1.md)
- [开源自动剪辑与动效项目审计 v0.1](./docs/research/Open-Source-Auto-Editing-and-Motion-Audit-v0.1.md)
- [CR-2026-001 编辑世界模型与批注闭环](./docs/changes/CR-2026-001-Editorial-World-Model-and-Review-Loop.md)
- [ADR-015 Canonical 世界模型与多模态 Context](./docs/decisions/ADR-015.md)
- [ADR-016 Pi Agent Core 唯一引擎与素材 Agent 优先](./docs/decisions/ADR-016.md)
- [ADR-017 Gate D 前零 IO 结构证据骨架](./docs/decisions/ADR-017.md)
- [CR-2026-004 Pi Agent Core 与素材 Agent 优先](./docs/changes/CR-2026-004-Pi-Agent-Core-and-Asset-Agent-First.md)
- [CR-2026-005 Gate D 零 IO 结构骨架](./docs/changes/CR-2026-005-Gate-D-Structural-Skeletons.md)
- [Agent Runtime 与 Adobe Spike 索引](./docs/spikes/README.md)
- [Pi Agent Core Windows Spike](./docs/spikes/Pi-Agent-Core-Windows-v0.1.md)
- [S1A Premiere 时间线观测设计](./docs/spikes/S1-Premiere-Timeline-Observation-v0.1.md)
- [S2A AE 合成观测设计](./docs/spikes/S2-AE-Composition-Observation-v0.1.md)
- [S9 编辑世界上下文与批注设计](./docs/spikes/S9-Editorial-Context-and-Annotation-v0.1.md)
- [Gate A 证据](./docs/verification/EV-GATE-A-001.md)
- [M0A-04 初始验证证据](./docs/verification/EV-M0A-04-001.md)
- [M0A-04 素材箱修订证据](./docs/verification/EV-M0A-04-002.md)
- [M0A-05 高保真验证证据](./docs/verification/EV-M0A-05-001.md)
- [M0A-06 高保真关键页验证证据](./docs/verification/EV-M0A-06-001.md)
- [M0A-07 Fixture 设计验证证据](./docs/verification/EV-M0A-07-001.md)
- [M0A-08 契约沙盒验证证据](./docs/verification/EV-M0A-08-001.md)
- [M0A-09 第一候选验证切片](./docs/verification/EV-M0A-09-001.md)
- [M0A-09 守卫与候选基线证据](./docs/verification/EV-M0A-09-002.md)
- [M0A-09 D3-D6 结构骨架与素材核心证据](./docs/verification/EV-M0A-09-004.md)
- [Gate C 产品接受证据](./docs/verification/EV-GATE-C-002.md)
- [M0A-09 Gate D 冻结候选证据](./docs/verification/EV-M0A-09-005.md)
- [M0A-09 Gate D 正式冻结证据](./docs/verification/EV-M0A-09-006.md)
- [React 交互客户端验证证据](./docs/verification/EV-CLIENT-UI-001.md)

历史版本统一保存在 [docs/archive](./docs/archive/README.md)。当前版本引用但尚未重述的历史章节仍可从归档中追溯。

## 项目状态

- 目标平台：Windows 11 x64
- Adobe 基线：Premiere Pro 25.6.x、After Effects 25.x
- 当前计划状态：Gate A `PASSED`；M0A-04 `ACCEPTED`；Gate C/M0A-06 `ACCEPTED`；M0A-05 `READY_FOR_REVIEW`；M0A-07 `READY_FOR_REVIEW`；M0A-08 `READY_FOR_REVIEW`；M0A-09 `ACCEPTED`；Gate D `PASSED`；Tier-1 `FROZEN / READY`
- 编辑上下文状态：Canonical 编辑时空世界模型、`TemporalLocus`、ContextCompiler、Review Annotation/Patch 与开源项目审计已形成 `DESIGN_BASELINE / NOT_IMPLEMENTED`；Premiere/AE 仍是编辑事实来源，ShadowStudio 不建设第二套时间线或关键帧编辑器
- Adobe Spike 状态：S1A/S2A/S9 已有设计稿，S1B/S2B/S3 只有计划级边界，全部为 `DESIGN_ONLY / NOT_STARTED`；S1A 目标包含 Premiere C++ 内存序列帧/音频，S2A 目标包含 AEGP 精确矩阵/内存像素/音频；必须先证明结构、时间/空间、画面和声音来自同一快照，才允许写入或自动 Patch
- 当前实现状态：静态高保真原型、React/MUI 交互客户端、7-crate Rust workspace、素材 Domain/Ports/Application typed facade、D3-D6 零 IO structural boundary、Pi Agent Core 0.84.2 隔离 Windows Spike、20 个冻结 Tier-1 Schema、7 个 M0A-09 核心实例、97 份生成 Fixture、D1-D10 Gate D 证据、TypeScript/Rust/Python/UXP 可执行绑定、4 个跨语言 canonicalization 向量、12 个跨语言条件 Schema 向量、198 项确定性候选治理基线、Gate D 严格就绪审计、真实纯函数 Policy Kernel 与 Mock Adapter；`m0a09-candidate-baseline.json` 保留 `PRE_FREEZE` 候选信封，但哈希清单记录最终冻结兼容源集，Pi Spike 与 boundary 不属于外部能力，`JournalStore` 没有持久化实现，尚未创建素材索引服务、Premiere/AE Adapter、Adobe 插件、桌面宿主、数据库、模型服务或外部 API 接入
- React 客户端状态：自由素材画布、项目树拖入、源监视器、Agent 三视图、候选 Policy 决策预览、Fixture 驱动任务状态、右键菜单、双向关闭/恢复、面板拖拽、命名布局与画布工作区本地持久化已实现；所有业务内容仍为 Mock
- 本地验证：运行 `npm run verify:all` 会验证 Rust Core、契约沙盒，并执行 React 客户端类型检查与生产构建
- Git 状态：项目使用现有 Git 仓库，`main` 跟踪 `origin/main`
- 远程仓库：[AngleNaris/ShadowStudio](https://github.com/AngleNaris/ShadowStudio)

## 许可证

核心项目采用 [Apache License 2.0](./LICENSE)。第三方代码、模型权重、训练数据和独立素材继续服从各自条款。
