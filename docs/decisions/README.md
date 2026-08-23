# ShadowStudio 架构决策记录

本目录保存影响产品范围、系统边界、契约和发布方式的架构决策记录（ADR）。状态使用 `PROPOSED`、`ACCEPTED`、`REJECTED`、`SUPERSEDED`。

| ADR | 主题 | 状态 | 决策点 |
| --- | --- | --- | --- |
| [ADR-001](./ADR-001.md) | Rust Core Host 是权威编排 | `ACCEPTED` | Gate A |
| [ADR-002](./ADR-002.md) | 语言中立契约单一真源与代码生成 | `ACCEPTED` | Gate A |
| [ADR-003](./ADR-003.md) | Tier-1 / Tier-2 分级冻结 | `ACCEPTED` | Gate A |
| [ADR-004](./ADR-004.md) | M0A 契约沙盒与目的型禁令 | `ACCEPTED` | Gate A |
| [ADR-005](./ADR-005.md) | 读写分离与 Query Service ViewModel | `ACCEPTED` | Gate A |
| [ADR-006](./ADR-006.md) | 纯函数 Policy Kernel 与数据化矩阵 | `ACCEPTED` | Gate A |
| [ADR-007](./ADR-007.md) | 核心项目采用 Apache-2.0 | `ACCEPTED` | Gate A |
| [ADR-008](./ADR-008.md) | Tauri 2 作为当前桌面宿主基线 | `ACCEPTED` | Gate E / M0B-04 |
| [ADR-009](./ADR-009.md) | 保留完整 V1 UI 基线并分阶段实现 | `ACCEPTED` | Gate A |
| [ADR-010](./ADR-010.md) | 云 LLM Provider 最小协议推迟到 Gate D | `PROPOSED` | Gate D |
| [ADR-015](./ADR-015.md) | Canonical 编辑时空世界模型与多模态 Context Package | `ACCEPTED` | Gate D / Gate E |
| [ADR-016](./ADR-016.md) | Pi Agent Core 是唯一 Agent 引擎，素材 Agent 优先 | `ACCEPTED` | Gate D 后首个真实功能阶段 |
| [ADR-017](./ADR-017.md) | Gate D 前允许零 IO 结构证据骨架 | `ACCEPTED` | M0A-09 / Gate D |

ADR-011 至 ADR-014 分别依赖 Premiere、After Effects、模型评测和密钥 Spike 证据，按项目计划在对应截止点建立。
