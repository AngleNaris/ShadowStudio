# EV-GATE-A-001：结构与范围基线通过

> Evidence ID：`EV-GATE-A-001`
> 日期：2026-08-10
> Gate：A
> 结论：`PASSED`
> 评审范围：PLAN-01、M0A-01、ADR-001 至 ADR-010

## 1. Entry 检查

| 条件 | 证据 | 结果 |
| --- | --- | --- |
| PLAN-01 文档闭环完成 | [项目计划](../../Agent-Media-Production-Project-Plan-v0.1.md) | 通过 |
| M0A-01 决策产物存在 | [ADR 索引](../decisions/README.md)、[V1 范围基线](../product/V1-Scope-Baseline-v0.1.md)、[CR 模板](../changes/CR-TEMPLATE.md) | 通过 |
| ADR-007 已决定 | [Apache-2.0 决策](../decisions/ADR-007.md)、[LICENSE](../../LICENSE) | 通过 |
| ADR-009 已决定 | [完整 V1 UI 基线决策](../decisions/ADR-009.md) | 通过 |

## 2. Exit 检查

| Gate A 条件 | 结论 | 证据 |
| --- | --- | --- |
| 产品边界清晰 | 应用负责分析、计划、审核、编排、审计；Adobe 保持编辑事实来源 | [需求 v0.2 第 2、8 节](../../Agent-Media-Production-Requirements-v0.2.md)、[结构 v0.2 第 3 节](../../Agent-Media-Production-Overall-Structure-v0.2.md) |
| 层级与依赖方向清晰 | Presentation 只依赖 Tier-1；Application、Domain、Ports、Adapters 方向已定义 | [结构 v0.2 第 5、6 节](../../Agent-Media-Production-Overall-Structure-v0.2.md) |
| 核心编排归属冻结 | Rust Core Host 是权威编排，壳仅窗口与 IPC | [ADR-001](../decisions/ADR-001.md) |
| 层与进程映射完整 | P1 至 P5 的职责、语言、生命周期和 IPC 已定义 | [结构 v0.2 第 4 节](../../Agent-Media-Production-Overall-Structure-v0.2.md) |
| 状态所有权唯一 | 权威、派生、瞬态三类语义与所有者已定义 | [结构 v0.2 第 7 节](../../Agent-Media-Production-Overall-Structure-v0.2.md) |
| 契约边界可执行 | 单一真源、Tier 分级、版本与 D10 已决定 | [ADR-002](../decisions/ADR-002.md)、[ADR-003](../decisions/ADR-003.md) |
| 权限边界可证明 | Policy Kernel 纯函数、矩阵数据化、UI 不判断 | [ADR-006](../decisions/ADR-006.md) |
| V1 范围冻结 | 完整 UI 基线、分阶段实现、In/Out 和格式基线明确 | [V1 范围基线](../product/V1-Scope-Baseline-v0.1.md) |
| 许可证冻结 | 核心仓库使用 Apache-2.0 | [ADR-007](../decisions/ADR-007.md) |
| 未提前创建产品工程 | Gate A 评审时仅有文档、许可证与静态规划产物 | Git 提交记录与工作区清单 |

## 3. 决策摘要

| ADR | 状态 | Gate A 结论 |
| --- | --- | --- |
| ADR-001 至 ADR-006 | `ACCEPTED` | 架构、契约、沙盒、读写与权限基线冻结 |
| ADR-007 | `ACCEPTED` | 采用 Apache-2.0 |
| ADR-008 | `PROPOSED` | 推迟到 Gate E，不阻塞 |
| ADR-009 | `ACCEPTED` | 完整 V1 UI 设计，功能分阶段实现 |
| ADR-010 | `PROPOSED` | 推迟到 Gate D；当前只保留统一 UI 状态 |

## 4. 允许进入的工作

Gate A 通过后允许：

- M0A-02 信息架构。
- M0A-03 Tier-1 契约目录设计。
- M0A-04 静态低保真 UI。

本证据不批准：

- 桌面宿主、数据库或真实文件系统接入。
- Premiere、After Effects 或模型 Adapter。
- 网络、云 LLM 或真实项目写入。
- M0A-08 契约沙盒与纯逻辑运行时实现。

## 5. 风险与后续 Gate

- UI 动作必须在后续 M0A 阶段绑定 Command 与 `capabilityId`。
- Adobe 具体任务、AE 坐标和 Transform 冲突仍由 S1/S2 与 Gate E 冻结。
- 云 LLM 最小协议仍由 ADR-010 / Gate D 冻结。
- 桌面壳仍由 ADR-008 / Gate E 冻结。
