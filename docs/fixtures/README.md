# ShadowStudio Fixture 设计

> 当前工作包：M0A-07
>
> 状态：`READY_FOR_REVIEW`
>
> 边界：本目录是设计稿，不是未来 `fixtures/` 契约真源

> 后续状态（2026-08-13）：M0A-08 已消费本目录的设计 Catalog 与事件序列，
> 在仓库根目录建立 `contracts/` 候选真源和 `fixtures/` 生成结果。
> 本目录继续作为 M0A-07 历史设计输入；候选契约仍为 `PRE_FREEZE`，Gate D 未通过。

## 当前产物

- [M0A-07 Fixture Catalog 与覆盖设计 v0.1](./M0A-07-Fixture-Catalog-and-Coverage-Design-v0.1.md)
- [Catalog 机器可读设计](./catalog.json)
- [事件序列机器可读设计](./event-sequences.json)
- [验证证据 EV-M0A-07-001](../verification/EV-M0A-07-001.md)

## 使用规则

- `catalog.json` 记录场景、页面、实体和非 Happy Path 覆盖矩阵。
- `event-sequences.json` 记录场景级 Command、初始状态、事件序列、最终 ViewModel、错误、权限、审计与 Undo 设计。
- 这里的事件名称是 M0A-07 候选，不代表 Gate D 已冻结。
- 这里新增的 Error Code 是设计占位，不代表正式 Error Catalog 已建立。
- 这里不创建 Schema、codegen、Policy Kernel、Mock Adapter 或运行时代码。
- 具体 Adobe `capabilityId`、`supportedTasks`、dry-run、补偿和降级工件仍等待 M0B S1/S2/S3 证据。

M0A-08 已按该交接条件使用 Tier-1 Schema 验证根目录 `fixtures/`；本目录中的设计 JSON 仍不直接作为运行时契约。

原 M0A-07 设计产物已完成内部一致性验证并等待评审。用户后续明确要求继续推进后，M0A-08 已受控启动；这不追溯改变 M0A-07 证据当时的阶段结论。
