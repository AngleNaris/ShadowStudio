# Agent Runtime、Adobe 观测、编辑上下文与批注 Spike 索引

> 日期：2026-08-21
> 状态：Pi Agent Core `SPIKE_PASSED / NOT_PRODUCTION`；Adobe Spike `DESIGN_ONLY / NOT_STARTED`
> 适用阶段：Pi 选型验证已完成；生产能力与 Adobe Spike 均在 Gate D 后推进
> 目标：先证明唯一 Agent runtime 可受控嵌入并交付素材 Agent，再验证 Adobe 观测、写入与自动 Patch 能力

## 1. 边界

本目录保存 Pi Agent Core 选型证据，以及 Premiere Pro、After Effects、编辑时空上下文和批注闭环的 Spike 设计。Pi 结果只证明 runtime 选型可行，不代表产品 Agent、Adobe Capability 或真实模型已启用。

## 0. Pi Agent Core

| Spike | 目标 | 当前状态 | 文档 |
| --- | --- | --- | --- |
| SPK-PI-001 | Windows 原生 Pi Agent loop、类型化工具、事件流、取消、幂等和进程清理 | `SPIKE_PASSED / NOT_PRODUCTION` | [Pi Agent Core Windows v0.1](./Pi-Agent-Core-Windows-v0.1.md) |

- 未创建 Premiere UXP/C++ 插件、AE AEGP/ExtendScript 插件、CEP、Rust Adapter、ContextCompiler、Annotation Store 或真实 Fixture。
- 未读取或修改真实 Adobe 工程。
- 未产生 `EV-S1A-*`、`EV-S2A-*`、`EV-S9-*` 通过证据。
- 未接受 ADR-011 或 ADR-012。
- ADR-015 已接受 Canonical Snapshot + ContextCompiler 的设计方向，但运行时仍未实现。
- Adobe 与编辑上下文 Spike 中的 API 字段、误差阈值、上下文选择规则和工具名均为待验证合同；只有对应 M0B Spike 通过后才能进入 Tier-2 Capability Matrix。Pi Spike 的已验证边界仅限其独立文档列出的 runtime 行为。

## 2. Spike 拆分

顶层编号 S1、S2、S3 保持不变，以便兼容现有计划；执行时拆成观测与写入两个独立门禁。

| 顶层 Spike | 子 Spike | 目标 | 当前状态 | 设计文档 |
| --- | --- | --- | --- | --- |
| S1 Premiere | **S1A Premiere Observation** | UXP 回读结构；C++ Sequence Render/Audio 取得不落盘最终帧与序列音频；输出时间映射和多尺度邻域输入 | `DESIGN_ONLY / NOT_STARTED` | [Premiere Timeline Observation v0.1](./S1-Premiere-Timeline-Observation-v0.1.md) |
| S1 Premiere | **S1B Premiere Mutation** | 在 S1A 通过后验证创建序列、放置片段、Marker、字幕、幂等、补偿和断桥 | `DESIGN_ONLY / NOT_STARTED` | 仅有计划级边界，由现行需求与项目计划约束 |
| S2 After Effects | **S2A AE Observation** | AEGP 回读精确 Layer-to-World 矩阵、内存帧/音频；ExtendScript 回读高层 DOM；生成空间关系和运动邻域 | `DESIGN_ONLY / NOT_STARTED` | [AE Composition Observation v0.1](./S2-AE-Composition-Observation-v0.1.md) |
| S2 After Effects | **S2B AE Mutation/Layout** | 在 S2A 通过后验证受限 MotionPlan、白名单 JSX、布局、冲突、幂等和渲染 | `DESIGN_ONLY / NOT_STARTED` | 仅有计划级边界，由现行需求与项目计划约束 |
| S3 Timeline/PTS | **S3 Timeline Mapping** | 验证 Premiere ticks、内部整数微秒、源 PTS/timebase、CFR/VFR/drop-frame 映射 | `DESIGN_ONLY / NOT_STARTED` | 仅有计划级边界，由现行需求与项目计划约束 |
| S9 Context/Review | **S9 Editorial Context and Annotation** | 验证 `TemporalLocus`、ContextCompiler、多尺度任务子图、多模态完整性、Anchor Rebase、Patch Conflict 和写后验证 | `DESIGN_ONLY / NOT_STARTED` | [Editorial Context and Annotation v0.1](./S9-Editorial-Context-and-Annotation-v0.1.md) |

## 3. 统一证据分层

| 证据类 | 含义 | 可回答的问题 |
| --- | --- | --- |
| `DIRECT_STRUCTURE` | Adobe 公开 DOM/API 直接返回的工程结构和属性 | 对象存在吗、在哪条轨/哪一层、时间范围和参数是什么 |
| `NATIVE_MATRIX` | AE AEGP 在指定时间返回的 Layer-to-World 等矩阵事实 | 2D/3D Layer 在 World 空间的精确变换是什么 |
| `GEOMETRY_EVALUATION` | 在指定时间求值并投影得到的几何结果 | AE 图层大致位于 Comp 的哪里 |
| `DECODED_MEDIA` | FFmpeg/FFprobe 等对源媒体的独立解码结果 | 源文件在某个 PTS 的画面、音频和流信息是什么 |
| `RENDER_EVIDENCE` | Adobe C++ 内存渲染或文件渲染得到的最终序列帧/合成帧 | 当前时间最终画面实际长什么样 |
| `RENDERED_AUDIO_EVIDENCE` | Adobe C++ Suite 返回或正式导出的目标序列/Comp 音频 | 当前时间范围最终声音实际是什么 |
| `INFERENCE` | OCR、视觉模型、ASR 或规则对证据的解释 | 画面里可能有哪些人、字、动作、构图问题 |
| `UNKNOWN` | 公开 API 未证明、无法稳定归因或当前未捕获的状态 | Agent 必须明确说不知道，不能补猜 |

结构、矩阵、几何、解码、渲染和音频证据必须绑定同一个 `snapshotId`、Adobe 对象 ID、时间点/范围和 `projectFingerprint`。跨 UXP/C++ 或 ExtendScript/AEGP 捕获还必须绑定同一 capture epoch。捕获前后工程摘要不一致时，整包证据作废并返回 `PROJECT_DRIFT`。

`TemporalLocus`、文字、表格、Contact Sheet、短视频、音频和 Overlay 都由同一 Canonical Snapshot 投影。缺少 `rootDeliverableId` 时只能说明当前 Sequence/Comp 内位置，不能生成全片进度。

## 4. Gate 规则

1. S1A 未通过，Premiere 写能力保持 `PLAN_ONLY` 或降级为 EDL/XML/JSON。
2. S2A 未通过，AE 写能力保持 `PLAN_ONLY` 或只输出 MotionPlan/JSX 工件。
3. S1A/S2A 只证明观测，不自动证明 S1B/S2B 可安全写入。
4. S1B/S2B 通过后仍需 S3、权限、幂等、补偿和真实环境 E2E 证据。
5. S9 未通过，Agent 只能使用局部 Observation 和人工上下文，自动 Patch 保持 `PLAN_ONLY`。
6. 任何无法绑定到同一快照的截图、JSON、矩阵、视频、音频或模型结论，都不能作为自动编辑的执行依据。
7. Adapter 返回成功只能进入 `APPLIED`；没有新 Observation、Diff 和正式证据，不得进入 `VERIFIED`。

## 5. 关联文档

- [需求与技术规格 v0.2](../../Agent-Media-Production-Requirements-v0.2.md)
- [整体结构 v0.2](../../Agent-Media-Production-Overall-Structure-v0.2.md)
- [项目交付规划 v0.1](../../Agent-Media-Production-Project-Plan-v0.1.md)
- [V1 范围基线](../product/V1-Scope-Baseline-v0.1.md)
- [编辑时空世界模型](../architecture/Editorial-Spatiotemporal-World-Model-v0.1.md)
- [批注与 Patch 闭环](../product/Review-Annotation-and-Patch-Workflow-v0.1.md)
- [开源自动剪辑与动效项目审计](../research/Open-Source-Auto-Editing-and-Motion-Audit-v0.1.md)
- [CR-2026-001](../changes/CR-2026-001-Editorial-World-Model-and-Review-Loop.md)
- [ADR-015](../decisions/ADR-015.md)
