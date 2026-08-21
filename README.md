# ShadowStudio

ShadowStudio 是 Windows 本地优先的媒体素材整理 Agent。产品唯一使用 Pi Agent Core 作为 Agent 引擎，先交付素材导入、搜索、分析与虚拟组织能力；Premiere Pro 与 After Effects 作为后置编辑执行与事实来源。

当前正在推进 M0A-09 Tier-1 候选验证与冻结准备，并并行维护 React 交互客户端。ADR-016 已确定 `@earendil-works/pi-agent-core` 为唯一 Agent 引擎；隔离 Windows Spike 已验证真实 Pi Agent loop、类型化工具、事件流、取消、幂等与进程清理，但尚未进入产品运行时。全部契约继续保持 `PRE_FREEZE`，Gate D 尚未通过。

`apps/client/` 已提供 React + TypeScript + MUI 的媒体管理器交互实现，但只消费确定性 Mock。它是纯桌面应用，UI 验收基准为 `1920x1080`，不提供移动端适配。仓库仍不包含 Tauri/Electron 桌面宿主、Adobe 插件、数据库、模型服务、网络接入或真实 Adapter。

## React 客户端

```powershell
npm install
npm run verify:all
npm run dev:client -- --host 127.0.0.1 --port 18767 --strictPort
```

客户端实现与边界见 [apps/client/README.md](./apps/client/README.md)。当前视觉与交互证据见 [EV-CLIENT-UI-001](./docs/verification/EV-CLIENT-UI-001.md)。

## Rust Core 底座

`crates/domain-kernel/`、`crates/ports/` 与 `crates/app-core/` 构成首个生产
Core Host 切片。`JournalStore` 本轮只定义 Port，不包含内存、数据库或
其他生产实现。生产依赖图由 Cargo metadata 确定性派生并接入现有 D1-D6
守卫。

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
- [CR-2026-004 Pi Agent Core 与素材 Agent 优先](./docs/changes/CR-2026-004-Pi-Agent-Core-and-Asset-Agent-First.md)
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
- [React 交互客户端验证证据](./docs/verification/EV-CLIENT-UI-001.md)

历史版本统一保存在 [docs/archive](./docs/archive/README.md)。当前版本引用但尚未重述的历史章节仍可从归档中追溯。

## 项目状态

- 目标平台：Windows 11 x64
- Adobe 基线：Premiere Pro 25.6.x、After Effects 25.x
- 当前计划状态：Gate A `PASSED`；M0A-04 `ACCEPTED`；M0A-05 `READY_FOR_REVIEW`；M0A-06 `IN_PROGRESS`；M0A-07 `READY_FOR_REVIEW`；M0A-08 `READY_FOR_REVIEW`；M0A-09 `IN_PROGRESS`；Gate D `NOT_PASSED`
- 编辑上下文状态：Canonical 编辑时空世界模型、`TemporalLocus`、ContextCompiler、Review Annotation/Patch 与开源项目审计已形成 `DESIGN_BASELINE / NOT_IMPLEMENTED`；Premiere/AE 仍是编辑事实来源，ShadowStudio 不建设第二套时间线或关键帧编辑器
- Adobe Spike 状态：S1A/S2A/S9 已有设计稿，S1B/S2B/S3 只有计划级边界，全部为 `DESIGN_ONLY / NOT_STARTED`；S1A 目标包含 Premiere C++ 内存序列帧/音频，S2A 目标包含 AEGP 精确矩阵/内存像素/音频；必须先证明结构、时间/空间、画面和声音来自同一快照，才允许写入或自动 Patch
- 当前实现状态：静态高保真原型、React/MUI 交互客户端、Rust `domain-kernel` / `ports` / `app-core` 生产底座、Pi Agent Core 0.84.2 隔离 Windows Spike、20 个候选 Schema、7 个 M0A-09 核心候选实例、Canonical JSON 向量、97 份生成 Fixture、零候选 Error 占位、D1-D10 候选守卫、TypeScript/Rust/Python/UXP 可执行绑定、客户端候选 Policy 与 Fixture Task 运行时、4 个跨语言 canonicalization 向量、12 个跨语言条件 Schema 向量、186 项确定性候选基线、Gate D 可执行就绪审计、依赖受限的浏览器契约沙盒、真实纯函数 Policy Kernel 与 Mock Adapter；Pi Spike 不属于生产依赖图，`JournalStore` 仅有 Port，尚未创建素材索引服务、Premiere/AE Adapter、Adobe 插件、桌面宿主、数据库、模型服务或外部 API 接入
- React 客户端状态：自由素材画布、项目树拖入、源监视器、Agent 三视图、候选 Policy 决策预览、Fixture 驱动任务状态、右键菜单、双向关闭/恢复、面板拖拽、命名布局与画布工作区本地持久化已实现；所有业务内容仍为 Mock
- 本地验证：运行 `npm run verify:all` 会验证 Rust Core、契约沙盒，并执行 React 客户端类型检查与生产构建
- Git 状态：项目使用现有 Git 仓库，`main` 跟踪 `origin/main`
- 远程仓库：[AngleNaris/ShadowStudio](https://github.com/AngleNaris/ShadowStudio)

## 许可证

核心项目采用 [Apache License 2.0](./LICENSE)。第三方代码、模型权重、训练数据和独立素材继续服从各自条款。
