# ShadowStudio

ShadowStudio 是面向 Adobe Premiere Pro 与 After Effects 工作流的 Windows 本地优先媒体制作 Agent。

当前推进到 M0A-04 低保真 UI。素材库已采用 Premiere Project Panel 心智的虚拟素材箱工作区；仓库包含需求、架构、ADR、UI/契约设计文档和无依赖静态原型，不包含桌面应用工程、插件、数据库、模型服务或真实 Adapter。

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
- [Gate A 证据](./docs/verification/EV-GATE-A-001.md)
- [M0A-04 初始验证证据](./docs/verification/EV-M0A-04-001.md)
- [M0A-04 素材箱修订证据](./docs/verification/EV-M0A-04-002.md)

历史版本统一保存在 [docs/archive](./docs/archive/README.md)。当前版本引用但尚未重述的历史章节仍可从归档中追溯。

## 项目状态

- 目标平台：Windows 11 x64
- Adobe 基线：Premiere Pro 25.6.x、After Effects 25.x
- 当前计划状态：Gate A `PASSED`；M0A-02 至 M0A-04 `READY_FOR_REVIEW`
- 当前实现状态：仅静态低保真 UI；尚未创建实际应用工程
- 远程仓库：[AngleNaris/ShadowStudio](https://github.com/AngleNaris/ShadowStudio)

## 许可证

核心项目采用 [Apache License 2.0](./LICENSE)。第三方代码、模型权重、训练数据和独立素材继续服从各自条款。
