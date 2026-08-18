# CR-2026-001：编辑时空世界模型与批注闭环

> 状态：`ACCEPTED`
> 提出日期：2026-08-13
> 提出人：繁星
> 决策人：繁星 / PO / ARCH
> 目标 Gate：Gate D、Gate E

## 1. 目标与用户价值

把 Agent 从“只看到当前局部参数或截图的命令执行器”升级为能理解项目意图、当前编辑位置、全片前后关系、AE 空间关系和用户批注的协作编辑 Agent。

可观察成功结果：

- Agent 能说明当前点位于哪个根交付物、Scene/Shot/Comp 和时间阶段。
- Agent 能使用结构、正式帧、短视频、音频、表格和语义摘要组成同快照上下文。
- 用户能在 Agent 修改后对时间、画面对象、对象关系、Cut、运动和 Story Beat 批注。
- Patch 执行后通过新的 Adobe Observation 和正式渲染证据验证。

## 2. 范围

### 新增或调整

- `IntentContract`。
- `SpatiotemporalWorldSnapshot`、`TemporalLocus`、`rootDeliverableId`。
- `ContextCompiler`、`ContextPackage` 和多模态投影。
- `Annotation`、`ReviewSession`、Anchor Rebase 和 Patch 状态机。
- Premiere UXP + C++ Sequence Render/Audio 感知候选。
- AE AEGP C++ 矩阵和内存渲染感知候选，ExtendScript 作为高层结构/兼容回退。
- V1 审核工作区和按需宿主跳转。

### 明确不包含

- 自研多轨剪辑时间线。
- 自研 AE 关键帧、曲线、混音或完整特效编辑器。
- 当前阶段实现真实 Premiere/AE 插件、Adapter、数据库或模型服务。
- 未经 S1/S2/S3/S9 实机验证即宣称低延迟、原子 Snapshot 或完整宿主事件流。

## 3. 关联项

| 类型 | ID 或路径 | 影响 |
| --- | --- | --- |
| Requirement | `FR-AGENT-CONTEXT`、`FR-REVIEW`、`INT-PREMIERE`、`INT-AE` | 新增上下文与批注验收 |
| ADR | [ADR-015](../decisions/ADR-015.md) | 冻结 Canonical Snapshot + ContextCompiler |
| Work Package | M0A-02/03/06/07/09、M0B-01A/02A/03/06、M3、M4、M5 | 增加契约、UI、Spike 和 E2E |
| Risk | 盲区、跨快照拼接、Anchor 漂移、插件能力误判 | 新增 No-Go |
| Evidence | `EV-S9-*`、`EV-M3-REVIEW-*`、`EV-M4-REVIEW-*` | 新增证据包 |

## 4. 影响分析

| 领域 | 结论 |
| --- | --- |
| Tier-1 契约 | 兼容新增；Gate D 前加入 Intent、Context、TemporalLocus、Annotation、ReviewSession 元模型 |
| Tier-2 契约 | 兼容新增；Gate E 冻结 Premiere/AE 原生感知、时间/空间字段和查询能力 |
| UI 与核心流程 | 新增审核工作区、位置条、证据 Overlay、批注列表和 Patch Diff；禁止演化为第二套时间线 |
| Fixture 与测试 | 增加根交付物缺失、跨快照漂移、多尺度邻域、关系批注、Anchor Rebase 和 Patch 冲突 |
| 数据与迁移 | 当前未冻结，无迁移；未来新增不可变 Context/Annotation/Review 实体 |
| 隐私与权限 | 批注、帧、音频和 Context Package 继承项目云权限；Patch 仍需执行权限 |
| Adobe / 模型 Spike | S1A/S2A 增加原生路径；新增 S9 ContextCompiler/Annotation Spike |
| 许可证与分发 | 当前无新运行时依赖；未来原生 SDK 和第三方 donor 单独登记 |
| 发布与回滚 | Patch 必须可审计、可恢复；Anchor 不允许静默重绑 |

## 5. 方案与取舍

候选：

1. 只给 LLM 文本摘要：上下文小，但丢失精确对象、时间和视觉证据。
2. 把完整工程 JSON、截图和音频一次塞给 LLM：信息多，但不可控、昂贵且容易跨版本混合。
3. Canonical Snapshot + ContextCompiler + 多模态按需投影：保留事实真源、可控制预算并可审计。

决定采用方案 3。批注 UI 主要位于 ShadowStudio，Premiere/AE 插件只提供宿主状态、正式像素/音频、对象 ID、跳转和受控执行。

## 6. 工作量与关键路径

- 新增或变化的工作包：M0A-09、M0B-01A、M0B-02A、M0B-03、M0B-06、M3、M4、M5。
- 对 Gate 和里程碑的影响：Gate D 必须冻结能力无关元模型；Gate E 必须有原生能力和 S9 证据。
- 估算变化：待 M0A-09 完成契约拆分、M0B-06 完成 Spike 后重新基线；当前总工期不得因此下调。
- Owner：ARCH、CORE、ADOBE、UX、QA。

## 7. 验收与证据

- 验收条件：见两份权威规范的验收章节。
- 测试：Schema、canonicalization、Context selection、跨 Snapshot 漂移、Anchor Rebase、Patch Conflict、Premiere/AE 实机 Fixture。
- Evidence ID：`EV-S9-001` 至 `EV-S9-006`，以及 M3/M4 Review E2E。
- 失败与降级处理：保留 Intent、计划、证据导出和人工 Adobe 编辑；禁用无法证明的自动写入、原生流和自动 Rebase。

## 8. 决定

`ACCEPTED`

决定理由：完整编辑上下文和可批注反馈是可靠自动剪辑/动效的必要产品能力，且必须在 Tier-1 冻结前进入基线，避免后续 Adapter 和 UI 围绕局部命令模型固化。

## 9. 基线更新

- [x] Requirements
- [x] Overall Structure
- [x] Project Plan
- [x] ADR / Contracts
- [ ] Fixture / Tests
- [x] Risk / Estimate

Fixture、Schema 和测试实现由 M0A-09/M0B-06 完成；本 CR 不把文档设计标记为运行时实现。
