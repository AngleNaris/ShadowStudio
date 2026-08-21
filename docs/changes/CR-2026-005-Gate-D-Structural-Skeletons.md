# CR-2026-005: Gate D 零 IO 结构骨架

- 状态：`ACCEPTED`
- 日期：2026-08-21
- 关联需求域：`FR-ASSET`、`FR-AGENT`、`SEC-PERMISSION`、`ACC-V1`
- 关联决策：[ADR-017](../decisions/ADR-017.md)

## 目标与用户价值

解除 Gate D D3-D6 对真实源码图的流程循环，让已经基本稳定的 UI 可以进入
真实 Command/Query 状态流开发，而不提前引入数据库、文件系统、模型或 Adobe
副作用。

## 范围

- 增加 P2 Journal owner、P4 Adobe Bridge、Asset Source Adapter 与 Agent
  Runtime Adapter 的零 IO boundary crate。
- 增加素材值对象、Asset Context Package、类型化 Agent Port、Journal 命令
  和查询服务纯逻辑。
- 让生产依赖图从 Cargo metadata 自动发现结构节点并执行 D3-D6。
- 更新候选基线、Gate D checklist 与 EV-M0A-09-004。

## 不包含

- 文件扫描、物理路径、SQLite、Journal 持久化和 Projection 数据库。
- Pi Agent 生产进程、网络模型、API key 或 IPC。
- Premiere、After Effects 或任何 Adobe 调用。
- React UI 接线和视觉调整。

## 契约与兼容性影响

Tier-1 契约 Schema 不变，生命周期继续为 `PRE_FREEZE`。Rust Core 增加向前
兼容的纯逻辑 API；候选基线纳入全部受控 Rust workspace crate。D3-D6 的
`PASSED` 仅表示结构依赖守卫通过，不表示真实 Adapter 或外部能力可用。

## 决定

接受。真实 IO 和产品运行时仍受 Gate D 冻结、Contract Test、权限与副作用
证据约束。
