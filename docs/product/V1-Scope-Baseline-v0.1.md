# ShadowStudio V1 范围基线

> 文档版本：0.1.2
> 日期：2026-08-13
> 状态：`ACCEPTED`
> 决策依据：[ADR-009](../decisions/ADR-009.md)、[ADR-015](../decisions/ADR-015.md)、[CR-2026-001](../changes/CR-2026-001-Editorial-World-Model-and-Review-Loop.md)
> 许可证：[Apache-2.0](../decisions/ADR-007.md)

## 1. 基线原则

ShadowStudio V1 采用“完整 UI 基线、分里程碑实现”的交付方式。

- M0A 设计完整 V1 信息架构、页面和异常状态。
- M0B 用 Spike 冻结 Adobe、时间轴和桌面壳的真实能力。
- M0B 对 Premiere 与 AE 先验证 Observation，再验证 Mutation；无法可靠感知当前工程时不开放自动写入。
- M0B 还必须验证 `TemporalLocus`、ContextCompiler、多模态同快照完整性和 Annotation Rebase；无法理解所需前后/空间关系时不开放自动 Patch。
- M1 至 M5 按用户价值逐步替换 Mock 或禁用状态。
- 未通过技术验证的动作保留计划、审核和标准工件降级，不伪装成可直接执行。
- 新能力通过注册式导航、工作区、检查器与状态槽位接入，不重写应用壳。

完整 V1 UI 基线不等于当前功能已经实现，也不改变 Gate D、Gate E 和真实 Adapter 的进入条件。

## 2. V1 用户闭环

```text
素材授权与索引
→ 搜索与证据回指
→ 转写、NG、人物候选
→ Intent Contract 与根交付物
→ Premiere Timeline Snapshot / AE CompositionSnapshot
→ Canonical World Snapshot / TemporalLocus / Context Package
→ EditPlan / MotionPlan
→ 权限与副作用确认
→ Premiere / After Effects 执行或标准工件降级
→ 回读验证
→ 关系型批注
→ Patch 再规划与写后验证
→ 审计、冲突、撤销或恢复
```

## 3. 完整 UI 页面基线

| 页面 | V1 任务 | 主要里程碑 |
| --- | --- | --- |
| 首次启动 | 项目目录、Adobe 探测、硬件、模型、执行权限、云权限、身份分析 | M0A、FND、M5 |
| 素材库 | 视频、音频、图片、文档浏览，集合、筛选、预览和证据 | M1 |
| 搜索 | 自然语言与结构化筛选、证据、revision、降级结果 | M1 |
| 人物 | 匿名声纹簇、人脸簇、Active Speaker 候选与人工审核 | M2 |
| NG 与质量 | 技术、语音、文稿、画面和同步候选 | M2、M3 |
| AI 计划 | EditPlan、MotionPlan、阶段、风险、权限、副作用和版本 | M3、M4 |
| 审核与权限 | 正式证据播放器、位置/邻域、关系型批注、Patch Diff、Proposal 审核、执行权限、云数据范围和授权有效期 | FND、M3、M4 |
| 执行 | Task 状态、步骤、Adapter、回读、产物、取消与恢复 | FND、M3、M4 |
| 审计 | Actor、Command、Event、Diff、Evidence、Undo 与不可撤销原因 | FND、M5 |
| 设置与诊断 | 路径、索引、模型、LLM、Adobe、权限、缓存和诊断 | FND、M5 |

## 4. V1 能力范围

### 4.1 必须形成产品入口

- 本地项目和素材目录管理。
- 视频、音频、图片和文档索引。
- 统一搜索、结构化过滤和证据回指。
- 素材播放、查看、逐帧和证据浏览。
- 本地 ASR、对齐、NG 候选和文稿输出。
- 自适应采样与 Temporal Contact Sheet。
- 项目内匿名声纹、人脸和 Active Speaker 候选。
- 人工命名、合并、拆分、锁定和 Unknown。
- Premiere EditPlan 与条件性受控执行。
- AE MotionPlan、脚本工件、条件性受控执行和确定性布局原语。
- Premiere 活动序列、轨道/片段、播放头、源 PTS 映射候选和指定 tick 最终序列帧的带来源回读。
- AE 当前 Comp、全 Layer/Property、父级/Matte/3D 关系、带置信度的 Comp 几何和正式最终合成帧的带来源回读。
- 在 S2A 证明后读取 AE 指定时间的 Layer-to-World 4×4 和不落盘内存渲染像素；未证明场景保持 Unknown。
- 在 S1A 证明后按需取得 Premiere 序列渲染帧与最终音频样本；Transmit 只作为连续播放感知候选。
- 结构、几何、源媒体、Adobe 正式渲染、模型推理与 Unknown 分层；同一证据包绑定 `snapshotId + projectFingerprint + Adobe 对象 ID + time`。
- Adobe 写入前后分别捕获 Observation Snapshot；结构或画面证据漂移时返回 `PROJECT_DRIFT`。
- 版本化 Intent Contract、`rootDeliverableId` 和包含绝对/相对/层级/语义/事件/邻域位置的 `TemporalLocus`。
- Canonical Spatiotemporal World Snapshot 与 L0-L3 多模态 Context Package；完整工程按任务裁剪并支持按需查询。
- 单帧/范围、Cut、J/L Cut、运动、对象空间关系、Story Beat 和音频事件批注。
- Annotation Anchor 的 `VALID/REBASED/STALE/AMBIGUOUS/ORPHANED/PROJECT_DRIFT` 状态，以及 Patch 写后 `VERIFIED` 闭环。
- 三档执行权限与独立云数据权限。
- 任务过程、审计、冲突、有限撤销和恢复。
- Windows 安装、升级、诊断和离线降级。

### 4.2 首发正式验收格式

| 类别 | 正式范围 |
| --- | --- |
| 视频 | MP4/H.264/AAC、MOV/ProRes/PCM |
| 音频 | WAV、MP3、M4A/AAC |
| 图片 | JPEG、PNG、WebP |
| 文档 | PDF、DOCX、TXT、Markdown、SRT、VTT |
| 语言 | 普通话中文和中英混语 |
| 单素材时长 | 不超过 2 小时；更长素材 best-effort |
| 单项目规模 | 不超过 100 GB；更大项目 best-effort |
| 用户模型 | Windows 单用户、本机项目 |
| 云默认值 | 禁用 |
| 身份分析 | 首次启用前显式确认 |

## 5. V1 明确不包含

- 自研多轨时间线、片段修剪和转场编辑器。
- 自研 AE 关键帧、曲线、完整特效和合成编辑器。
- 跨项目全局人物身份库。
- 多人实时协作、云 DAM、多租户或服务器版。
- 自动覆盖用户现有 Premiere 序列或 AE Comp。
- 未审核执行任意 LLM 生成脚本。
- 静默删除、覆盖、物理移动或重命名源素材。
- 默认上传完整媒体、人脸或声纹向量。
- 同时长期维护 Tauri 与 Electron 两套桌面壳。
- 未经数据集评测就宣称可靠人物识别、全自动 NG 或全自动剪辑。
- 用源素材截图、Viewer/UI 截屏、Position/Scale 或 `sourceRectAtTime()` 单独冒充 Premiere/AE 最终画面。
- 对公开 API 未证明的 Track lock/Targeting/A-V Link、字幕内部结构、AE 效果后精确像素边界等状态进行补猜。
- 用简单 Solo 破坏 AE Matte、Adjustment、Parent、Camera、Blend 或 Precomp 依赖后声称获得单层最终视觉。
- 把完整工程 JSON、截图、视频和音频无版本约束地一次性塞给 LLM。
- 缺少 `rootDeliverableId` 时声称知道当前点位于全片的比例。
- 在工程变化后静默重绑 Annotation，或只保存裸像素坐标。
- 把 MCP/脚本执行、Render Job 完成、文件存在或 Hash 正确直接当作视觉/叙事验收完成。
- 在审核工作区提供多轨修剪、转场、关键帧曲线、效果或混音编辑控件。

## 6. 分阶段实现

| 阶段 | UI 状态 | 真实能力边界 |
| --- | --- | --- |
| M0A | 完整 V1 页面、线框、状态与 Mock 入口；Intent/Context/Annotation/Review/Patch Tier-1 候选 | 无桌面壳、数据库、Adobe、模型或网络 Adapter |
| M0B | 保持 UI 语义，录入 Spike 后 Capability | S1A/S2A Observation 通过后才启动 S1B/S2B Mutation；S9 通过后才开放自动 Patch |
| M1 | 素材库与搜索转为真实能力 | 本地文件、索引、播放和检索 |
| M2 | 人物、转写与 NG 转为真实能力 | 候选优先，未达阈值进入人工流程 |
| M3 | Premiere Context、计划、时间线回读、条件性执行与 Review/Patch | S1A/S1B/S3/S9 任一相关门禁未通过则输出计划/EDL/XML/JSON 或人工审核 |
| M4 | AE Context、合成回读、计划、布局、条件性执行与 Review/Patch | S2A/S2B/S9 任一相关门禁未通过则输出 MotionPlan/JSX/审核工件 |
| M5 | 审计、恢复、安装和发布闭环 | Gate G 证据完整后发布 |

## 7. UI 可扩展性不变量

新增视图或能力必须满足：

1. 通过注册表增加导航、工作区或检查器，不修改应用壳的结构语义。
2. 声明 `viewId`、`routePattern`、`requiredViewModel`、`commandIds`、`capabilityIds`、`inspectorTabs` 和 `statusSlots`。
3. 只消费 Tier-1 ViewModel，不读取领域内部对象。
4. 动作可用性、禁用原因和降级路径来自 Capability Registry。
5. 使用全局任务抽屉承载长任务，不为每项功能创建独立任务系统。
6. 使用全局权限入口，不在页面内复制权限算法。
7. 为 `loading`、`empty`、`failed`、`offline`、`permission_required`、`partial`、`recovering` 和降级状态保留位置。
8. 不把中央工作区演化为隐性 NLE 或 AE 编辑器。
9. Review 工作区只提供证据播放器、位置/邻域导航、Annotation Overlay、问题列表和 Patch Diff。
10. 展示全片位置时必须可回指 `rootDeliverableId`；展示批注时必须可回指 Snapshot、宿主时间和 Evidence。

## 8. 变更规则

以下变化必须使用 [CR 模板](../changes/CR-TEMPLATE.md)：

- V1 In/Out 范围变化。
- 页面或核心流程被删除、合并或改为阻断式入口。
- Gate 阈值降低。
- Tier-1/Tier-2 冻结后的破坏性契约变化。
- 目标 Windows、Adobe、许可证、云策略或默认模型变化。
