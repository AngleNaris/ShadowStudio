# ShadowStudio V1 范围基线

> 文档版本：0.1
> 日期：2026-08-10
> 状态：`ACCEPTED`
> 决策依据：[ADR-009](../decisions/ADR-009.md)
> 许可证：[Apache-2.0](../decisions/ADR-007.md)

## 1. 基线原则

ShadowStudio V1 采用“完整 UI 基线、分里程碑实现”的交付方式。

- M0A 设计完整 V1 信息架构、页面和异常状态。
- M0B 用 Spike 冻结 Adobe、时间轴和桌面壳的真实能力。
- M1 至 M5 按用户价值逐步替换 Mock 或禁用状态。
- 未通过技术验证的动作保留计划、审核和标准工件降级，不伪装成可直接执行。
- 新能力通过注册式导航、工作区、检查器与状态槽位接入，不重写应用壳。

完整 V1 UI 基线不等于当前功能已经实现，也不改变 Gate D、Gate E 和真实 Adapter 的进入条件。

## 2. V1 用户闭环

```text
素材授权与索引
→ 搜索与证据回指
→ 转写、NG、人物候选
→ 人工审核与修正
→ EditPlan / MotionPlan
→ 权限与副作用确认
→ Premiere / After Effects 执行或标准工件降级
→ 回读验证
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
| 审核与权限 | Proposal 审核、执行权限、云数据范围和授权有效期 | FND、M3、M4 |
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

## 6. 分阶段实现

| 阶段 | UI 状态 | 真实能力边界 |
| --- | --- | --- |
| M0A | 完整 V1 页面、线框、状态与 Mock 入口 | 无桌面壳、数据库、Adobe、模型或网络 Adapter |
| M0B | 保持 UI 语义，录入 Spike 后 Capability | 只实现技术 Spike，不扩展完整业务 |
| M1 | 素材库与搜索转为真实能力 | 本地文件、索引、播放和检索 |
| M2 | 人物、转写与 NG 转为真实能力 | 候选优先，未达阈值进入人工流程 |
| M3 | Premiere 计划与条件性执行 | S1/S3 未通过则输出 EDL/XML/JSON |
| M4 | AE 计划、布局与条件性执行 | S2 未通过则输出 MotionPlan/JSX 工件 |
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

## 8. 变更规则

以下变化必须使用 [CR 模板](../changes/CR-TEMPLATE.md)：

- V1 In/Out 范围变化。
- 页面或核心流程被删除、合并或改为阻断式入口。
- Gate 阈值降低。
- Tier-1/Tier-2 冻结后的破坏性契约变化。
- 目标 Windows、Adobe、许可证、云策略或默认模型变化。
