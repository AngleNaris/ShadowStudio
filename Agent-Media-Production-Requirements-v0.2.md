# 本地媒体素材整理与 Adobe 制作 Agent 需求与技术规格

> 文档版本：0.2.3
> 日期：2026-08-21
> 状态：Pi Agent Core 唯一引擎与素材 Agent 优先基线；Gate A 已通过，Tier-1 契约尚未冻结
> 需求负责人：繁星  
> 文档维护：安蕊阿晨星 / Codex  
> 基线状态：Gate D 后记录 Tier-1 基线 SHA-256；Gate E 后追加 Tier-2 Capability Matrix SHA-256（Gate 定义见执行计划）  
> 目标平台：Windows 11 x64、Adobe Premiere Pro 2025、Adobe After Effects 2025  
> 关联结构：[Agent-Media-Production-Overall-Structure-v0.2.md](./Agent-Media-Production-Overall-Structure-v0.2.md)  
> 执行计划：[Agent-Media-Production-Project-Plan-v0.1.md](./Agent-Media-Production-Project-Plan-v0.1.md)  
> 修订依据：[Agent-Media-Production-Architecture-Review-v0.1.md](./Agent-Media-Production-Architecture-Review-v0.1.md)

### 变更记录

| 版本 | 日期 | 内容 |
| --- | --- | --- |
| 0.1 | 2026-08-10 | 汇总产品需求、Phase 5 自检、技术栈、验收和实施路线 |
| 0.2 | 2026-08-10 | 同步架构评审结论：Rust Core Host、Tier-1/Tier-2 契约、Capability Registry、状态所有权和 M0A/M0B 边界；补充 M4 AE 确定性布局原语、Premiere Project Panel 心智的虚拟素材箱与验收边界 |
| 0.2.1 | 2026-08-13 | 同步 Premiere 时间线与 AE 合成回读调查：引入 S1A/S1B、S2A/S2B 观测先行门禁，定义 Observation Snapshot、证据分层、同快照一致性、`PROJECT_DRIFT`、时间/PTS 映射与正式渲染证据；当前仍为设计，未实现真实 Adapter |
| 0.2.2 | 2026-08-13 | 接受 CR-2026-001：加入 Intent Contract、Canonical 编辑时空世界模型、`TemporalLocus`、`rootDeliverableId`、ContextCompiler、多模态 Context Package、关系型批注与 Patch 写后验证；补充 Premiere/AE 原生感知候选和开源项目失败归因 |
| 0.2.3 | 2026-08-21 | 接受 ADR-016 与 CR-2026-004：Pi Agent Core 成为唯一 Agent 引擎，Rust Core Host 保持系统权威；Gate D 后优先交付素材 Agent 垂直切片，Adobe Observation/Mutation 后置 |

## 1. 文档目的

本文档汇总此前关于本地媒体制作 Agent 的全部讨论，并将产品目标、功能范围、交互方式、系统架构、Adobe 集成、媒体分析、人物身份、数据模型、权限、撤销、开源复用、测试和实施路线统一为可执行需求。

本文档使用以下约束词：

- **必须**：V1 不满足即不能验收。
- **应该**：默认实现，除非技术验证证明成本或风险不可接受。
- **可以**：扩展能力，不阻塞 V1。
- **待验证**：必须通过技术 Spike 或样本集评测后才能成为正式承诺。

## 2. 产品摘要

本产品是一款运行在 Windows 11 上、由 Pi Agent Core 驱动的本地开源媒体素材 Agent 应用。首个真实产品闭环聚焦视频、音频、图片与文档素材的导入、索引、搜索、分析、证据回指、虚拟集合与标签整理。Agent 生成结构化提案，用户确认后由 ShadowStudio 的确定性 Command、Policy、Journal 与 Projection 链路执行。

产品不自研剪辑软件，不提供替代 Premiere 的多轨时间线，也不提供替代 After Effects 的关键帧或合成编辑器。Adobe Premiere Pro 与 After Effects 是后置、可选的编辑执行能力；一旦连接，Adobe 工程仍是最终编辑事实来源。Adobe 不可用或尚未接入时，不阻塞素材 Agent 的搜索、分析、虚拟组织、审核和计划能力。

## 3. 已确定的产品决策

| 决策项 | 当前决定 |
| --- | --- |
| 操作系统 | Windows 11 x64 |
| Agent 引擎 | 唯一使用 `@earendil-works/pi-agent-core`；首个验证版本固定为 `0.84.2`，不建设多引擎切换框架 |
| Agent 与系统权威 | Pi Agent Core 负责 Agent loop、工具选择、事件流和取消；Rust Core Host 继续拥有 Domain、Policy、Journal、Projection、Task、Undo 与 Capability Registry |
| 模型 Provider | `pi-ai` 及其云端或本地 Provider 从属于 Pi Agent Core，不构成第二 Agent 引擎 |
| Premiere | 目标验收基线为 Adobe Premiere Pro 25.6.x，实际能力由 S1 冻结 |
| After Effects | 目标验收基线为 Adobe After Effects 25.x，实际能力由 S2 冻结 |
| Premiere 桥接 | 目标使用 UXP 主桥；若 S1 不通过则降级为 EDL/XML/工件导出 |
| AE 桥接 | 目标使用 ExtendScript、`afterfx.exe -r`、`aerender`；能力由 S2 探测 |
| AE CEP | CEP 12 仅作为薄桥，必须可替换 |
| 编辑工作区 | Premiere 和 AE 是唯一正式剪辑、动效工作区 |
| 本地模型 | ASR、对齐、视觉、OCR、声纹、人脸等默认本地运行 |
| LLM | 由 Pi 的 Provider 层接入用户配置 API；本地模型可作为后续 Provider，但不得形成第二 Agent runtime |
| 云端使用 | 可选，且与执行权限正交 |
| UI | 紧凑、直角、工业风，禁止圆角 |
| 素材组织 | V1 采用虚拟集合、标签和关系，不移动或重命名源文件 |
| 素材箱 UI | 复用 Premiere Project Panel 的专业工作流心智，提供虚拟素材箱树与 List / Icon / Freeform 浏览；不复制 Adobe 品牌资产，不代表写入 Premiere Bin |
| AI 工具 | 由 Pi Agent Core 渐进式披露；只允许调用 ShadowStudio 类型化 Command/Query facade，禁止任意 Shell、路径和文件写工具 |
| 操作历史 | AI、人工、系统、Adobe 操作分别标记 |
| 撤销 | 有限复合撤销，默认 50 步；Adobe 快照默认保留 10 个 |
| 人物身份 | V1 仅项目内匿名声纹簇、人脸簇和人工命名 |
| 开源方向 | 核心项目采用 `Apache-2.0`；第三方代码与模型条款独立登记 |
| 核心编排 | Rust Core Host 是权威编排与 Domain 规范实现；桌面壳不承载业务状态 |
| 桌面壳 | Tauri 2 与 Electron 仅是窗口和 IPC 转发方案，最终选择推迟到 M0B |
| 契约 | `contracts/` 是语言中立单一真源；Tier-1 在 M0A 冻结，Tier-2 在 M0B 冻结 |
| Adobe 观测门禁 | S1A Premiere Observation 与 S2A AE Observation 必须先于 S1B/S2B 写入能力通过；无法可靠回读时只输出计划或标准工件 |
| Adobe 证据 | 结构、几何、源媒体解码、Adobe 正式渲染、模型推理和未知项分层记录；全部绑定 `snapshotId + projectFingerprint + Adobe 对象 ID + time` |
| 编辑世界模型 | Canonical `SpatiotemporalWorldSnapshot` 是机器事实来源；Agent 通过 ContextCompiler 获得任务相关多模态 `ContextPackage` |
| 当前编辑位置 | `TemporalLocus` 是一级字段；包含宿主绝对时间、根交付物/容器进度、层级、Story Beat/Motion Phase、事件 delta 和多尺度邻域 |
| 根交付物 | 只有确定 `rootDeliverableId` 后才能声称当前点位于“全片”的某个比例；缺失时只报告当前 Sequence/Comp 内位置 |
| 用户意图 | Agent 在计划前引导用户补齐项目用途、受众、表达意图、风格、禁忌、修改范围和验收条件，并版本化为 `IntentContract` |
| 批注闭环 | 用户可批注帧、范围、Cut、J/L Cut、运动、对象关系和 Story Beat；Patch 必须经过新 Observation 才能进入 `VERIFIED` |
| 原生感知 | Premiere 目标为 UXP 结构 + C++ Sequence Render/Audio 候选；AE 目标为 AEGP C++ 感知 + ExtendScript 回退；全部等待 S1/S2 实机证明 |
| 开发流程 | 整体结构与契约草案 → UI 设计 → Mock 原型 → Tier-1 冻结 → Pi/Asset Agent 验证 → 素材 Agent 垂直切片 → Adobe 后置 Spike → Adobe Tier-2 冻结 |

## 4. Phase 5 方案自检与修正

### 4.1 不商业化与开源许可证

“项目不考虑商业化”是项目运营选择，不等于许可证禁止商业使用。核心项目采用 OSI 认可的 `Apache-2.0`，不以使用领域为由禁止商业使用。

`Apache-2.0` 为核心仓库提供宽松使用、修改和分发权利，并包含明确的贡献者专利授权。许可证变更必须提交 CR，重新审计插件、链接方式和分发结构，不能静默切换。

模型权重可以采用 `CC-BY`、`CC-BY-NC`、research-only 等独立条款，但这些权重必须与核心代码分开登记。禁止把非商业或仅研究权重描述为 OSI 开源组件。

### 4.2 V1 不做隐性 NLE

素材预览、片段播放、逐帧查看、文稿选择和候选区间展示属于分析与审核能力，不构成自研时间线。

以下能力明确不进入本应用：

- 多轨时间线编辑。
- 转场拖放和时间线修剪工具。
- AE 关键帧曲线编辑。
- 完整调色、混音和特效参数面板。
- 替代 Premiere 或 AE 的工程事实状态。

### 4.3 自动判断只产生候选

以下结果在 V1 中必须被视为“候选判断”，不能静默删除素材或强制绑定人物：

- NG 识别。
- 声纹与真实人物的对应关系。
- 人脸与真实人物的对应关系。
- Active Speaker 判断。
- 画外音、配音和音画不同步判断。
- 基于内容的自动剪口播。

系统可以在用户授权后执行由这些候选生成的粗剪计划，但必须展示证据、置信度、受影响范围和可恢复点。

### 4.4 撤销采用补偿事件

操作日志必须追加写入。撤销不得删除历史，而是追加对应的反向操作或补偿操作。

Adobe 外部副作用不承诺绝对可逆。系统必须区分：

- 可直接反向执行的本地数据操作。
- 可通过删除 Agent 新建对象补偿的 Adobe 操作。
- 只能通过项目副本或快照恢复的操作。
- API 调用、渲染消耗等无法真正撤销的行为。

### 4.5 身份识别采用高精度优先

人物关联采用“宁可未知，也不要认错人”的策略。自动接受阈值必须高于人工审核阈值；中间置信区间进入审核队列；低置信度保持匿名或未知。

## 5. 产品目标

### 5.1 核心目标

- 让用户用自然语言查找跨媒体素材，并返回可验证的时间码、页码或证据。
- 让 AI 与用户在同一个素材工作区中协同浏览、标记、分组和纠正。
- 将文稿、语音、NG 和人物信息转化为可审核的 Premiere 粗剪计划。
- 将动效需求转化为可审核的 AE MotionPlan、脚本和工程整理动作。
- 让 Agent 在生成计划前理解项目用途、受众、表达意图、风格、禁忌和验收条件。
- 让 Agent 知道当前编辑点在根交付物、Scene/Shot、Sequence/Comp、台词、音乐和运动阶段中的位置。
- 让用户在写后正式证据上对时间、画面对象、对象关系和叙事关系进行批注，并驱动可验证 Patch。
- 让用户清楚看到 AI 正在做什么、为什么这样做，以及具体改动。
- 让所有可变更状态具备来源、版本、冲突和有限撤销能力。
- 尽可能复用成熟开源项目，避免自研媒体编解码、ASR、检测、跟踪和 Adobe 基础桥接。

### 5.2 成功标准

用户应能够完成以下闭环：

1. 导入本地素材目录。
2. 本地建立媒体索引。
3. 选择根交付物，并通过少量高价值问题形成版本化 Intent Contract。
4. 通过自然语言找到候选素材和证据。
5. 查看、播放、纠正和组织结果。
6. 在需要编辑 Adobe 工程时，捕获带结构、时间、空间、正式渲染和 Unknown 的当前状态快照。
7. 获得包含 `TemporalLocus`、前后邻域、任务子图和多模态证据的 Context Package。
8. 生成文稿、NG 候选、人物信息和粗剪或动效计划。
9. 根据权限预览或批准执行。
10. 在 Premiere 或 AE 中得到可继续人工编辑的工程结果，并以新的 Observation Snapshot 验证结果。
11. 在 Review Session 中创建批注，由 Agent 诊断并提交 Patch Proposal。
12. 查看 Patch 的 Before/After 证据、完整操作过程，并在支持范围内撤销。

## 6. 用户角色

| 用户角色 | 主要目标 |
| --- | --- |
| 剪辑师 | 搜索素材、筛选 NG、生成文稿和口播粗剪 |
| 内容创作者 | 快速找到可用片段，并在 Premiere 中继续编辑 |
| 导演或制片 | 按人物、台词、场景和质量审阅素材 |
| 动效师 | 生成 AE 动效计划、脚本和工程整理建议 |
| 社区开发者 | 添加模型 Provider、Skill 和 Adobe 适配器 |
| 技术维护者 | 管理模型、日志、版本、诊断和恢复 |

## 7. 核心使用场景

### 7.1 自然语言素材搜索

示例：

- “找出繁星讲到 Agent 权限设计的所有片段。”
- “找出画面里有 A，但声音是 B 的反应镜头。”
- “找出同一个旁白声音出现的全部素材。”
- “找出前 20 秒静止、随后出现明显动作的镜头。”
- “找出所有包含某段文稿内容的音频和视频。”
- “找出模糊、黑帧、爆音或重复说错的素材。”

### 7.2 文稿和口播粗剪

用户可以提供：

- 已有文稿。
- 视频或音频。
- 文稿与录音的组合。

系统输出：

- 逐字或逐词时间轴。
- 说话人和不确定标记。
- NG 候选。
- 可保留片段。
- 删除、替换和重排建议。
- Premiere EditPlan。

### 7.3 人物身份整理

系统先生成匿名声纹簇和匿名人脸簇。用户可以命名、合并、拆分、关联或标记未知。

系统必须区分：

- 谁的声音正在出现。
- 画面中出现了谁。
- 画面中的谁正在发出当前可闻声音。
- 当前声音是否为画外音。
- 当前是否多人重叠讲话。
- 当前结论是否不确定。

### 7.4 AE 动效与工程整理

用户可以请求：

- 根据文稿生成字幕、标题、信息图或简单动效计划。
- 根据品牌或模板生成 AE 合成。
- 读取当前 Comp、全部 Layer、关键属性、父级/Matte/3D 关系和指定时间的近似 Comp 几何。
- 获取 AE 自身正式渲染的当前合成帧，并将画面中的诊断标识回指到 Layer ID。
- 批量整理 Comp、Footage、Precomp 和输出目录。
- 生成受限 ExtendScript。
- 调用 `aerender` 进行可审计渲染。

### 7.5 审核、批注与 Patch

用户可以：

- 在 Premiere/AE 正式帧、短视频或 Contact Sheet 上创建点、框、路径和时间范围批注。
- 指出 Cut、J/L Cut、前后 Shot、台词、音乐重拍或 Story Beat 的关系问题。
- 对 AE 两个 Layer 的距离、对齐、遮挡、运动轨迹或动效阶段提出要求。
- 查看批注绑定的 Snapshot、宿主时间、对象候选、证据和锚点状态。
- 在工程变化后确认或拒绝 Annotation Rebase，不接受静默重绑。
- 审核 Agent 生成的 Patch Diff，并以新 Observation 和正式渲染验证是否解决。

## 8. 功能范围

### 8.1 V1 必须包含

V1 目标包含以下能力。标记为“条件性必须”的能力只有在对应 Spike 通过后才启用直接执行；Spike 不通过时，V1 必须交付可审阅计划和标准工件导出作为降级闭环。

- 本地项目和素材目录管理。
- 视频、音频、图片、文档索引。
- 统一自然语言搜索和结构化筛选。
- 素材播放、查看、跳帧和证据浏览。
- 本地 ASR 和逐字或逐词对齐。
- NG 候选和文稿输出。
- 自适应视频采样和 Temporal Contact Sheet。
- 项目内声纹簇、人脸簇和 Active Speaker 候选。
- 用户与 AI 协同命名、合并、拆分和审核。
- Premiere 粗剪计划，以及 S1 通过后的条件性执行。
- AE MotionPlan、脚本工件，以及 S2 通过后的条件性受限执行和基础工程整理。
- Premiere 当前时间线与最终序列帧的条件性只读观测，以及 AE 当前合成结构、几何与最终帧的条件性只读观测。
- Intent Contract、`rootDeliverableId`、`TemporalLocus`、Canonical World Snapshot 和按任务编译的多模态 Context Package。
- Review Session、关系型 Annotation、Anchor Rebase、Patch Proposal 和写后 `VERIFIED` 闭环。
- 三档执行权限和独立云数据权限。
- AI 过程可视化、审计、冲突和有限撤销。
- Windows 安装、诊断和离线降级。

### 8.2 V1 明确不包含

- 自研多轨时间线。
- 自研关键帧或曲线编辑器。
- 跨项目全局人物识别库。
- 多人实时协作和云项目同步。
- 自动覆盖用户已有 Premiere 序列或 AE 合成。
- 无审核地执行任意 LLM 生成脚本。
- 默认上传整段视频、完整音频、人脸或声纹向量。
- 替代专业 DAM、文档编辑器或素材生成平台。
- 在 ShadowStudio 中复制 Premiere 多轨修剪、AE 关键帧曲线、效果控制或混音工作区。
- 未经用户确认自动选择根交付物并据此宣称知道“全片”位置。
- 把几何命中、视觉模型候选或旧 Snapshot Annotation 静默当作当前对象事实。

### 8.3 V2 候选

- 显式授权的跨项目人物库。
- 更复杂的重叠说话和配音检测。
- 用户纠正后的主动学习。
- Premiere 双向变更同步。
- AE 模板市场和社区 Skill。
- 多项目分支、选择性合并和高级冲突解决。
- 团队权限、评论和任务分派。

### 8.4 V1 首发支持基线

以下范围作为 M0A 的默认产品基线。M0B 技术 Spike 可以缩小范围，但不得在没有变更记录的情况下扩大正式验收范围。

| 类别 | V1 正式验收范围 |
| --- | --- |
| 视频 | MP4/H.264/AAC、MOV/ProRes/PCM |
| 音频 | WAV、MP3、M4A/AAC |
| 图片 | JPEG、PNG、WebP |
| 文档 | PDF、DOCX、TXT、Markdown、SRT、VTT |
| 语言 | 普通话中文和中英混语 |
| 单素材时长 | 正式测试覆盖不超过 2 小时；更长素材为 best-effort |
| 单项目规模 | 正式测试覆盖不超过 100 GB；更大项目为 best-effort |
| 用户模型 | Windows 单用户、本机项目，不提供团队共享权限 |
| 云默认值 | 禁用 |
| 身份分析 | 功能存在，但首次项目启用前必须由用户显式开启 |

损坏、加密或带密码的文档必须返回明确状态，不得静默跳过。V1 不承诺解析宏、嵌入对象或复杂 Office 版式。

### 8.5 首次启动与项目生命周期

V1 必须覆盖以下流程：

1. 安装并启动桌面应用。
2. 检测 Adobe 安装、版本和桥接状态。
3. 创建本地项目并授权素材目录。
4. 检测 CPU、GPU、磁盘空间和模型运行条件。
5. 显示模型许可证，下载、导入或跳过模型包。
6. 选择执行权限，云数据权限默认为禁用。
7. 选择是否启用人物身份分析。
8. 初始化 SQLite、项目密钥和缓存目录。
9. 开始扫描并显示失败项、暂停、继续和取消状态。
10. 升级或卸载时保留用户项目，并提供缓存、模型和身份数据的独立删除选项。

## 9. UI 与交互需求

### 9.1 视觉规范

- 所有面板、按钮、表格、输入框和菜单必须使用直角，`border-radius: 0`。
- 第三方原生控件如果无法去除圆角，必须使用自绘外壳或记录为 UI 例外，不得无说明混用。
- UI 应保持紧凑、专业、工业化，适合长时间素材整理。
- 主色应使用中性深灰、黑、白，并使用有限的蓝、青、琥珀和红色表达状态。
- AI、人工、系统和 Adobe 来源必须使用稳定、可区分的视觉标记。
- 禁止大面积营销式 Hero、装饰性卡片和不必要留白。
- 文本、时间码、状态和按钮不得重叠或被截断。
- 文字与背景对比度必须达到 WCAG AA。

### 9.2 主工作区

主界面采用四区布局：

1. **左侧导航与资源入口**：项目、素材库、搜索、人物、质量、计划、审核、执行、审计和设置。
2. **中间工作区**：素材库内部采用虚拟素材箱树与素材浏览面，支持 List / Icon / Freeform、多选、路径历史、搜索、过滤、排序、缩略图尺寸和播放。
3. **右侧检查器**：媒体信息、文稿、NG、OCR、人物、证据、版本和历史。
4. **底部 AI 活动抽屉**：计划、步骤、执行状态、冲突、错误和撤销。

### 9.3 素材浏览

- 用户必须可以直接播放视频和音频。
- 用户必须可以拖动进度、输入时间码、逐帧查看和跳到证据位置。
- 图片必须支持原图查看、OCR 和人物标记。
- 文档必须支持页码、段落和命中高亮。
- 素材库必须提供项目、媒体类型、制作分组和 Agent 集合等虚拟素材箱树，并提供当前路径、后退、前进和上一级导航。
- 素材浏览必须支持 List、Icon 和 Freeform 三种视图；Icon 与 Freeform 的缩略图尺寸可调。
- 虚拟素材箱只改变 ShadowStudio 的组织与查询视图，不移动或重命名源文件，也不暗示已经写入 Premiere Bin。
- 素材浏览不提供多轨剪辑能力。
- 列表超过 500 项时必须使用虚拟化或分页。
- 所有主要操作必须可通过键盘到达，并具有清晰焦点状态。
- 加载、空结果、解析失败、离线素材和权限拒绝必须有独立状态。

### 9.4 AI 操作过程

每个 AI 任务必须展示：

- 当前阶段。
- 使用的 Skill 和模型。
- 输入范围。
- 已完成步骤。
- 当前正在处理的素材。
- 预计产生的本地和 Adobe 变化。
- 置信度、证据和降级状态。
- 是否可取消、重试或撤销。

### 9.5 可扩展应用壳

- 完整 V1 页面必须在 M0A 形成统一信息架构，真实功能按里程碑逐步接入。
- 顶部工具栏、左侧导航、中央工作区、右侧检查器、任务抽屉和状态栏是稳定应用壳。
- 左侧导航、右侧检查器和任务抽屉必须能够独立折叠。
- 新视图通过 `NavigationRegistry` 与 `WorkspaceViewRegistry` 注册；新检查器标签通过 `InspectorTabRegistry` 注册。
- 每个视图必须声明 ViewModel、Command、Capability、检查器标签和状态槽位。
- 新能力不得要求重写应用壳，也不得在页面内建立第二套任务、权限或能力判断系统。
- UI 不自行组合判断能力；动作可用性、禁用理由和降级路径统一来自 Capability Registry。
- V1 桌面基线为 1440x900，最低验证 1366x768；本版不要求移动端布局。

### 9.6 审核与批注工作区

- 中央区域必须是 Adobe 正式帧/短视频证据播放器，可切换 ID/Geometry Overlay。
- 位置条必须同时显示宿主绝对时间、当前容器进度、根交付物进度或缺失原因、Scene/Shot/Comp 层级和事件 delta。
- 批注工具至少支持点、框、路径、时间范围、Cut、运动轨迹、对象关系和 Story Beat。
- 邻域证据带只用于前后 Contact Sheet、台词、音乐和事件导航，不得提供轨道修剪、转场、关键帧或混音控制。
- 问题列表必须展示 `OPEN`、`DIAGNOSED`、`PATCH_PROPOSED`、`APPROVED`、`APPLIED`、`VERIFIED` 以及异常状态。
- 用户可以跳转到 Premiere/AE 对应时间和对象；无法可靠跳转时显示 `STALE`、`AMBIGUOUS` 或 `ORPHANED`，不得静默落到近似对象。
- Patch Diff 必须同时展示结构变化、Before/After 正式证据、预计副作用、Unknown 和验证结果。

## 10. 权限模型

### 10.1 执行权限

| 权限 | 允许 | 禁止 |
| --- | --- | --- |
| 只读计划 | 读取素材、建立私有缓存、分析、搜索、生成 `PENDING` 建议和计划 | 修改用户素材、确认权威标签、修改 Adobe 工程 |
| 执行前询问 | 在用户确认后提交本地变更和调用 Adobe | 未确认的写入、覆盖、删除和脚本执行 |
| 完全访问 | 在授权项目和已签名工具范围内自动执行非破坏性任务 | OS 管理员级任意访问、静默删除、覆盖人工确认、绕过云数据权限 |

只读计划模式允许写入应用私有缓存和临时索引，但这些结果必须保持 `PENDING`，不得成为用户项目的权威状态。

#### 动作级权限矩阵

| 动作 | 只读计划 | 执行前询问 | 完全访问 |
| --- | --- | --- | --- |
| 读取和分析素材 | ALLOW | ALLOW | ALLOW |
| 写入应用私有缓存 | ALLOW | ALLOW | ALLOW |
| 确认本地标签、人物关系和集合 | PLAN_ONLY | ASK | ALLOW |
| 创建新的 Premiere 序列或 AE Comp | PLAN_ONLY | ASK | ALLOW |
| 修改 Agent 已创建对象 | PLAN_ONLY | ASK | ALLOW |
| 修改用户既有 Adobe 对象 | PLAN_ONLY | ASK | ASK |
| 删除、覆盖、物理移动或重命名 | DENY | ASK | ASK |
| 执行 LLM 生成脚本或外部命令 | DENY | ASK | ASK |
| 上传云端 | 由云数据权限再次决定 | 由云数据权限再次决定 | 由云数据权限再次决定 |

策略冲突时按 `DENY > ASK > PLAN_ONLY > ALLOW` 处理。完全访问不能覆盖脚本、删除、覆盖和云数据的独立限制。

### 10.2 云数据权限

云数据权限必须独立于执行权限：

| 级别 | 可发送内容 |
| --- | --- |
| 禁用 | 不发送任何项目数据 |
| 文本与元数据 | 发送经用户允许的文稿、标签、时间码和摘要 |
| 选定关键帧 | 发送用户或 Agent 选定的截图或 Contact Sheet |
| 选定媒体片段 | 发送用户明确选择的短音频或视频片段 |

默认必须为“禁用”。用户启用其他等级时，系统必须显示字段、媒体范围、Provider、预计字节数和保留说明。

以下内容默认禁止上传：

- 人脸 embedding。
- 声纹 embedding。
- 全局人物映射表。
- 未经选择的原始视频或音频。
- API 密钥和本地绝对路径。

### 10.3 权限决策

所有动作必须经过统一策略：

```text
ALLOW | PLAN_ONLY | ASK | DENY
```

权限 Grant 必须绑定项目、任务、动作范围、有效期、确认记录和计划哈希。

每个云请求必须记录出站 manifest 和实际发送字节数。禁云模式的自动测试必须证明项目数据离机字节数为 0。

## 11. 项目与素材管理需求

### FR-ASSET-001 导入与扫描

系统必须支持扫描用户选择的目录，并识别视频、音频、图片和文档。

### FR-ASSET-002 增量索引

系统必须使用内容哈希、文件元数据和管线版本识别新增、修改、移动和删除的素材，避免无意义全量重跑。

### FR-ASSET-003 虚拟组织

V1 必须提供集合、标签、人物、状态和智能筛选，并以虚拟素材箱树组织这些视图。V1 不移动、不重命名源文件；ShadowStudio 素材箱与 Premiere Bin 是不同状态，只有后续经过 Capability、权限、执行和回读的明确 Command 才能请求写入 Premiere。

### FR-ASSET-004 离线媒体

素材丢失、移动或外接盘离线时，系统必须保留索引并清楚标记，不得阻塞其他素材。

### FR-ASSET-005 重复素材

系统应该使用内容哈希和感知哈希识别完全重复或近似重复素材。

### FR-ASSET-006 统一证据

所有搜索、分析和剪辑建议必须回指 `assetId`、时间码或页码以及证据引用。

## 12. 搜索需求

### FR-SEARCH-001 统一查询

一个查询必须可以同时搜索视频、音频、图片和文档。

### FR-SEARCH-002 混合检索

系统应该组合：

- SQLite FTS5 文本检索。
- 元数据和标签过滤。
- 本地视觉或文本 embedding 检索。
- 人物、说话人和事件索引。
- LLM 对候选结果的语义重排。

LLM 不得直接遍历全部原始素材。

### FR-SEARCH-003 可解释结果

每个结果必须包含：

- 命中素材。
- 时间码、页码或字符范围。
- 命中原因。
- 证据预览。
- 置信度。
- 模型或规则来源。

### FR-SEARCH-004 无云降级

云 LLM 不可用时，系统必须继续提供关键词、过滤、FTS 和本地 embedding 检索。

### FR-SEARCH-005 查询与结果契约

统一查询请求必须至少包含：

```json
{
  "query": "找出繁星正在讲话的片段",
  "projectId": "project-id",
  "assetTypes": ["video", "audio"],
  "filters": {},
  "sort": "relevance",
  "cursor": null,
  "limit": 50
}
```

统一结果必须至少包含：

```json
{
  "resultId": "result-id",
  "assetId": "asset-id",
  "range": {"startUs": 0, "endUs": 0, "page": null},
  "score": 0.0,
  "reasonCodes": [],
  "evidenceRefs": [],
  "sourceRevisionId": "revision-id",
  "nextCursor": null
}
```

排序必须稳定。相同查询、相同索引 revision 和相同配置必须返回可复现的排序。空结果必须显示已使用的过滤器、降级状态和可调整条件。

## 13. 转写与时间轴需求

### 13.1 处理链

```text
音频提取
→ VAD
→ ASR
→ 标点与断句
→ Forced Alignment
→ 说话人聚类
→ token/segment 时间轴
```

### 13.2 时间表示

- 系统内部必须使用整数微秒。
- 必须保留原始 PTS 和 timebase。
- Premiere ticks 只能出现在 Adobe Adapter 层。
- 中文转写必须在归一化层拆分为字符 token。
- 英文转写必须在归一化层拆分为单词 token。
- 标点必须在归一化层保存为独立 token。
- 转写和对齐结果必须使用不可变 revision。
- CFR、VFR、drop-frame、音频采样时钟和 Premiere ticks 的映射规则必须由 S3 验证并版本化。
- Premiere tick 在 Adapter 与证据层必须以十进制字符串保存，禁止经过 JavaScript `number` 丢失精度。
- 每个 Adobe Observation 必须同时保存宿主原生时间、内部整数微秒、可用的源 PTS/timebase 与 `mappingVersion`。
- S3 未证明时间映射前，Agent 可以展示结构和证据，但不得把未验证的源 PTS 映射用于自动切点写入。

### 13.3 输出格式

系统必须支持输出：

- 结构化 JSON。
- TXT。
- Markdown。
- SRT。
- VTT。
- Adobe 兼容转写或字幕数据。
- Premiere EditPlan。

### 13.4 不确定性

ASR、断句、对齐和说话人结果必须分别记录置信度。对齐失败时，系统必须降级为句级或段级时间轴，而不是伪造逐字时间。

## 14. NG 识别需求

### 14.1 NG 分类

V1 至少包含：

- 静音和过长停顿。
- 语气词和填充词。
- 重复、重录和改口。
- 不完整句和明显口误候选。
- 文稿偏离。
- 噪声、爆音、掉音和削波。
- 黑帧、冻结帧和损坏帧。
- 模糊、失焦、遮挡和曝光异常。
- 明显音画不同步。

### 14.2 判定边界

- 规则和本地模型负责时间范围和技术指标。
- LLM 可以做语义判断，但不得生成时间戳。
- 所有 NG 必须包含类型、时间范围、证据、置信度和判定来源。
- V1 中 NG 只能生成候选，不直接删除源素材。

### 14.3 口播粗剪

粗剪算法必须：

- 基于逐字时间轴和 NG 候选构造保留区间。
- 支持按文稿匹配或按音频内容整理。
- 为切点增加可配置前后保护时间。
- 标记存在歧义、重叠说话或低置信度的区间。
- 输出非破坏性的 EditPlan。
- 默认创建新序列，不覆盖用户序列。

## 15. 视频理解与自适应截图

### 15.1 基本原则

默认采用截图优先的混合视频理解方式，不上传完整视频。

多帧带时间码拼接的 Temporal Contact Sheet 用于让多模态 LLM 理解连续变化和筛选候选区间。它不能替代原帧、连续帧、光流、口型或人脸 embedding 分析。

### 15.2 采样管线

```text
低分辨率探测
→ 直方图 / SSIM / scdet
→ 全局运动补偿
→ 残差光流
→ OCR / 人物 / embedding 确认
→ 自适应保留关键帧
→ Contact Sheet
→ 原帧或短片段复核
```

### 15.3 比较策略

每个探测帧必须同时比较：

- 当前帧与上一个探测帧。
- 当前帧与上一个已保留关键帧。

这样可以同时发现瞬时变化和缓慢累积变化。

### 15.4 状态机

```text
STATIC → WATCH → ACTIVE → BURST → COOLDOWN
```

- `STATIC`：低频探测，长时间静止时只保留少量代表帧。
- `WATCH`：变化开始增加，但尚未确认重要事件。
- `ACTIVE`：持续发生构图、主体、OCR 或动作变化。
- `BURST`：镜头切换、动作峰值或重要事件附近短时高密度采样。
- `COOLDOWN`：事件结束后逐步降低采样率，防止反复抖动。

状态变化必须记录触发指标、阈值、采样率和管线版本。

### 15.5 不同素材策略

- 口播和采访：语音、文稿和人物轨迹优先，抑制嘴部微运动造成的无效截图。
- 屏幕录制：OCR、区域变化和指针活动优先。
- 幻灯片：页面变化优先，静止页长间隔保留。
- 快动作：残差光流和短时 BURST 优先。
- 摇镜或推拉：使用全局运动补偿，按累计构图变化保留。
- 低照度和噪声：提高变化阈值并使用时间平滑。

### 15.6 Contact Sheet

- 推荐 4x3 或 4x4 排列。
- 每张通常包含 12 至 16 帧。
- 每帧必须有独立 Frame ID 和绝对时间码。
- 时间码必须位于预留区域，不覆盖画面主体。
- 请求中必须同时发送文本形式的 Frame ID 与时间映射。
- LLM 选择候选区间后，系统必须回到原帧或短片段复核。
- 是否节约 token 必须按具体 API 的图像计费规则计算，不能假设拼图必然更便宜。

## 16. 人物身份层

### 16.1 三条独立事实

系统必须独立保存：

1. **声纹轨**：当前声音属于哪个匿名说话人簇。
2. **人脸轨**：当前画面出现了哪些人脸轨迹和人物簇。
3. **关联轨**：哪个可见人物正在发出当前可闻声音。

不得直接写成“画面中有人脸，所以声音属于该人物”。

### 16.2 声纹处理

```text
VAD
→ speech segment
→ speaker embedding
→ 匿名聚类
→ 项目内注册样本匹配
→ 人工命名或确认
```

系统必须区分：

- Diarization：匿名地回答“谁在什么时候说话”。
- Verification：判断两段声音是否属于同一个人。
- Identification：与当前项目中用户明确创建的已命名声纹样本进行一对多匹配。

没有注册样本或人工命名时，系统只能输出匿名说话人簇。

V1 不建立跨项目注册声纹库，也不允许把项目内样本隐式复制到其他项目。

### 16.3 人脸处理

```text
人脸检测
→ 关键点和对齐
→ 质量筛选
→ 镜头内跟踪
→ tracklet embedding
→ 跨镜头聚类
→ 人工命名或确认
```

- Tracker ID 只表示镜头内轨迹，不表示人物身份。
- 低清、侧脸、遮挡、过小人脸和严重模糊必须降权或拒绝识别。
- Embedding 只从高质量代表帧提取。
- 用户必须可以合并、拆分、命名、取消关联和标记未知。

### 16.4 Active Speaker

系统必须支持以下状态：

```text
VISIBLE_AUDIBLE
VISIBLE_INAUDIBLE
OFFSCREEN
OVERLAP
AMBIGUOUS
UNKNOWN
```

系统应该组合：

- 音频 VAD。
- 声纹结果。
- 人脸轨迹。
- Active Speaker 模型。
- 口型和音频同步分数。
- 轨迹稳定性。

当多个候选接近时，必须输出候选列表和分数，而不是强行选择一人。

### 16.5 独立采样通道

人物身份分析必须具有独立的 `Identity Sampling Lane`：

- 人脸存在和身份检测可以使用低频检测加持续跟踪。
- 语音活动区间需要为 Active Speaker 恢复连续脸部帧。
- 静态镜头不能因为全局画面变化小而跳过人物分析。
- Contact Sheet 只用于 LLM 语义查看，不用于提取生物向量。

### 16.6 人物 UI

左侧资源树必须包含：

- 人物。
- 声纹簇。
- 人脸簇。
- 待审核。

右侧检查器必须同步展示：

- 声音片段。
- 文稿。
- 人脸轨迹缩略图。
- Active Speaker 结果。
- 候选人物。
- 分项置信度。
- 证据和模型版本。

### 16.7 人工优先

- 人工确认必须进入 `CONFIRMED` 状态。
- 人工确认可以设置为 `LOCKED`。
- 模型重跑不得覆盖锁定结果。
- 新模型结果只能产生新的 `PROPOSED` 候选。
- 人工覆盖 AI 时必须保留原始 AI 证据。

## 17. Agent 与工具渐进式披露

### 17.1 四层工具结构

| 层级 | 内容 | LLM 可见性 |
| --- | --- | --- |
| L0 | 5 至 9 个永久元工具 | 始终可见 |
| L1 | 按任务激活的 Skill Bundle | 仅显示 Bundle 摘要 |
| L2 | 8 至 16 个任务级工具 | 激活后可见 |
| L3 | 数百个 Adobe、FFmpeg、模型原语 | 永不直接可见 |

### 17.2 永久元工具

建议包含：

- `capability_search`
- `skill_prepare`
- `context_read`
- `plan_create`
- `plan_patch`
- `plan_submit`
- `task_get`
- `task_cancel`

### 17.3 典型 Skill Bundle

- `asset.search`
- `transcript.prepare`
- `roughcut.dialogue`
- `video.understand`
- `identity.resolve`
- `premiere.observe`
- `premiere.execute`
- `aftereffects.observe`
- `aftereffects.motion`
- `project.audit`

### 17.4 人物身份工具

激活 `identity.resolve` 后，建议只披露：

- `identity_search`
- `identity_inspect`
- `identity_analyze`
- `identity_propose_links`
- `identity_review`
- `identity_apply`
- `identity_undo`

LLM 不得读取原始 embedding，也不得直接调用人脸检测、聚类或 Adobe primitive。

### 17.5 工具调用原则

- Progressive disclosure 必须由 Pi Agent Core 管理；Rust Core 的 Capability Registry 决定哪些工具可以披露。
- 禁止通过一次工具调用动态塞入数百个新工具。
- 每个任务工具必须使用 JSON Schema。
- 每个写工具必须支持计划级 preview；能够估算副作用的工具还必须支持 dry-run。
- 每个写工具必须声明权限、外部副作用、幂等键和撤销能力。
- 无法真实 dry-run 的渲染、API 调用和外部脚本必须预览输入、输出、成本和不可撤销项，并保持 `ASK`。
- Adobe 写工具执行前必须取得状态为 `CONSISTENT` 的 Observation Snapshot；执行后必须重新观测并比较预期效果。
- LLM 默认只接收紧凑的场景图、当前时间贡献项、正式帧引用和高风险 Unknown；图层、轨道、属性与媒体证据按对象 ID 分页展开。

### 17.6 编辑世界上下文

#### FR-AGENT-CONTEXT-001 Intent 引导

Agent 在首次生成 EditPlan、MotionPlan 或 Patch 前必须确认：

- 项目用途、目标受众、发布平台和交付规格。
- 需要表达的核心意图、情绪和观众应记住的信息。
- 风格、参考、节奏、品牌约束和禁止项。
- 本次允许修改的范围、锁定对象和验收条件。

Agent 应优先提出少量高价值问题；不影响当前任务的字段可以为 Unknown，禁止用长问卷无条件阻断。

#### FR-AGENT-CONTEXT-002 Context Package

Agent 的每次编辑计划必须引用一个 `ContextPackage`。公共信封至少包含：

```text
packageId
snapshotId
projectFingerprint
rootDeliverableId
hostObjectId
intentContractRef
temporalLocus
worldDigest
canonicalRefs
projections
openAnnotationRefs
unknowns
degradationFlags
queryCapabilities
integrity
```

文字、JSON、表格、正式帧、Overlay、视频和音频必须是同一 Canonical Snapshot 的投影。每个投影独立重复 `snapshotId`、fingerprint、宿主对象/时间、证据 ID、生成器版本、SHA-256 和 canonical digest。禁止跨 Snapshot 静默拼接。

#### FR-AGENT-CONTEXT-003 TemporalLocus

`TemporalLocus` 必须包含：

1. Premiere tick、内部整数微秒、源 PTS/timebase、AE Comp/Layer time 等绝对位置。
2. 当前点在 Host Object、Scene/Shot 和根交付物中的 normalized progress。
3. Deliverable → Sequence → Scene → Shot → Clip → Comp → Precomp → Layer 层级。
4. Story Beat、editorial function 和 motion phase。
5. 距离 Cut、台词、音乐重拍、Marker 和动画事件的 delta。
6. 微观、局部、Scene 和全片邻域引用。

没有 `rootDeliverableId` 时，对应全片字段必须为 Unknown 或 `null + reasonCode`。

#### FR-AGENT-CONTEXT-004 按需展开

默认上下文分层：

- L0：目标、硬约束、位置摘要、关键对象、Unknown、工具索引。
- L1：任务子图、摘要表、当前正式帧、邻域 Contact Sheet 和必要 ASR。
- L2：按对象、关系、时间、媒体或 Diff 查询。
- L3：完整 JSON、PNG/EXR、视频、WAV、Overlay 和 Hash Manifest。

ContextCompiler 必须记录选择、丢弃、预算和版本，使固定 Fixture 可复现。

## 18. EditPlan 与 MotionPlan

### 18.1 计划原则

LLM 只生成不可信的结构化提案。确定性执行器负责校验、编译和调用底层 Adobe 原语。

LLM 不得直接输出任意系统命令、任意文件路径或可直接执行的 Adobe 脚本。

### 18.2 顶层字段

```json
{
  "planVersion": "1",
  "schemaVersion": "1",
  "canonicalizationVersion": "1",
  "intent": "roughcut_dialogue",
  "sourceSnapshot": {
    "snapshotId": "obs-uuid",
    "projectFingerprint": "sha256:...",
    "hostObjectId": "sequence-or-comp-id",
    "timeRef": {},
    "evidenceRefs": []
  },
  "intentContractRef": "intent-uuid",
  "contextPackageRef": "ctx-uuid",
  "rootDeliverableId": "deliverable-master-001",
  "temporalLocusDigest": "sha256:...",
  "openAnnotationRefs": [],
  "assumptions": [],
  "steps": [],
  "outputs": [],
  "riskClass": "LOW",
  "requiredPermissions": [],
  "rollbackStrategy": {"mode": "COMPENSATE"},
  "expiresAt": "2026-08-10T12:00:00Z"
}
```

### 18.3 Step 字段

```json
{
  "id": "step-001",
  "type": "premiere.create_roughcut_sequence",
  "inputs": {},
  "preconditions": [],
  "expectedEffects": [],
  "idempotencyKey": "",
  "timeoutMs": 30000,
  "retryPolicy": {},
  "compensation": {},
  "evidenceRequired": []
}
```

计划必须按照带版本号的 canonicalization 规则计算 JSON SHA-256。执行前必须验证 `canonicalizationVersion` 和计划哈希，防止批准后被修改。

`sourceSnapshot` 必须来自已完成一致性检查的 Observation Snapshot。计划批准后若活动工程、目标 Sequence/Comp、目标时间、对象摘要或 `projectFingerprint` 发生变化，计划立即过期并返回 `PROJECT_DRIFT`，不得继续使用旧截图或旧 JSON 作为写入依据。

`contextPackageRef` 必须绑定相同 `snapshotId` 和 fingerprint。Intent、根交付物、TemporalLocus、开放批注或 Context Package 投影任一发生影响计划语义的变化时，必须重新编译计划并生成新 `planHash`。

### 18.4 AE 确定性布局 Step

LLM 只描述布局意图、目标对象和约束，不直接猜测每个图层的 Position 或 Scale。确定性 MotionPlan 编译器必须基于 Comp 尺寸、图层边界、像素长宽比、锚点和已冻结的坐标规则计算最终几何参数。

V1 规划以下受限原语，具体 `supportedTasks`、参数枚举、坐标空间和误差门槛由 S2 验证后作为 Tier-2 冻结：

- `ae.layout.align`
- `ae.layout.distribute`
- `ae.layout.grid`
- `ae.layout.fit_to_cell`
- `ae.layout.equalize_size`
- `ae.layout.set_gap`
- `ae.layout.center_in_comp`

两列四行照片布局的候选 Step：

```json
{
  "id": "step-ae-layout-001",
  "type": "ae.layout.grid",
  "inputs": {
    "targetCompId": "comp-agent-v001",
    "layerIds": ["layer-01", "layer-02", "layer-03", "layer-04", "layer-05", "layer-06", "layer-07", "layer-08"],
    "columns": 2,
    "rows": 4,
    "order": "ROW_MAJOR",
    "gapX": 80,
    "gapY": 60,
    "padding": 120,
    "unit": "COMP_PIXEL",
    "fitMode": "COVER",
    "preserveAspectRatio": true,
    "targetPolicy": "DUPLICATE_COMP"
  },
  "preconditions": ["NO_UNRESOLVED_TRANSFORM_CONFLICT"],
  "expectedEffects": ["CREATE_AGENT_COMP_COPY", "UPDATE_LAYER_POSITION", "UPDATE_LAYER_SCALE"],
  "idempotencyKey": "ae-layout-grid-...",
  "evidenceRequired": ["COMPOSITION_SNAPSHOT", "FULL_COMPOSITE", "LAYOUT_PREVIEW", "TRANSFORM_READBACK", "SOURCE_COMP_UNCHANGED"]
}
```

`FIT` 必须完整显示素材，允许 Cell 留空；`COVER` 必须填满 Cell，允许裁切。不同宽高比素材应该先进入统一 Cell Precomp，再执行 `FIT` 或 `COVER`，以避免直接缩放源图层造成不可预测的可见区域差异。

### 18.5 Annotation 与 PatchPlan

#### FR-REVIEW-001 Annotation Anchor

每条批注必须绑定：

```text
snapshotId
projectFingerprint
rootDeliverableId
hostObjectId
hostNativeTime or Range
internalUs or Range
source PTS/timebase where applicable
TrackItem/Layer/Property refs where applicable
before/at/after evidence hashes
normalized geometry
object/relation candidates
confidence
```

锚点状态使用 `VALID | REBASED | STALE | AMBIGUOUS | ORPHANED | PROJECT_DRIFT`。自动 Rebase 必须保存旧/新锚点、匹配信号、被拒候选、置信度和 Actor，并在低置信度时请求用户确认。

#### FR-REVIEW-002 Patch 状态

Patch 使用：

```text
OPEN
→ DIAGNOSED
→ PATCH_PROPOSED
→ APPROVED
→ APPLIED
→ VERIFIED
```

`APPLIED` 只表示 Adapter 报告已执行。只有写后 Observation、结构/时间或几何 Diff 和正式渲染证据满足批注验收条件时才能进入 `VERIFIED`。失败进入 `STALE`、`AMBIGUOUS`、`REJECTED`、`RECOVERY_REQUIRED` 或 `PROJECT_DRIFT`。

#### FR-REVIEW-003 关系型批注

V1 至少支持单帧/范围、点/框/路径、Cut 边界、前后 Shot、J/L Cut、对象运动、两个 Layer 的空间关系、Story Beat 和音频事件。用户原始文本必须保留；Agent 生成的结构化关系只是候选，批准后才进入 PatchPlan。

## 19. Premiere Pro 集成

### 19.1 桥接方式

- Premiere 2025 的目标主桥为 UXP 插件。S1 必须先证明所需写 API、错误回传和对象 ID 可用，才能启用直接执行。
- S1A 还必须探测 C++ Sequence Render Suite 在合法插件上下文中按 `PrTime` 取得 `PPixHand` 的约束，以及 Sequence Audio Suite 连续取得 float 音频样本的能力。
- Transmitters 只作为连续播放感知候选，不等于可查询 Program Monitor framebuffer，也不能替代按需 Snapshot API。
- 官方 `AdobeDocs/uxp-premiere-pro-samples` 作为插件脚手架和 API 参考。
- `premiere-pro-mcp` 作为命令映射、安装和诊断代码 donor，不作为产品 Agent 框架。
- `PProPanel` 仅作旧 ExtendScript 参考。

### 19.2 BridgeCapabilities

桥接握手必须返回：

```json
{
  "bridgeType": "premiere-uxp",
  "hostVersion": "",
  "apiVersion": "",
  "projectFingerprint": "",
  "supportedTasks": [],
  "maxConcurrency": 1,
  "supportsDryRun": false,
  "supportsCompensation": false
}
```

`supportsDryRun` 和 `supportsCompensation` 必须由实际桥接能力动态报告，示例值不构成承诺。

`BridgeCapabilities` 是 Capability Registry 的 Tier-2 运行时数据源，不是 UI 直接消费的接口。每个 UI 可执行动作必须绑定 `capabilityId`；可用性、禁用原因、降级工件和权限约束由 Registry 统一计算。Tier-1 只冻结 CapabilityDescriptor 元模型，具体 `supportedTasks`、dry-run、补偿和降级条目在 S1/S2/S3 后冻结。

### 19.3 时间线观测与画面回读

S1 保持顶层编号，但执行时必须拆为：

- **S1A Premiere Observation**：只读捕获当前活动 Project、Sequence、播放头、轨道、TrackItem、源范围、速度、倒放、禁用、调整层、Component、Marker、字幕候选、媒体映射和最终序列帧。
- **S1B Premiere Mutation**：只有 S1A 通过后才验证创建 Bin/Sequence、放置片段、Marker、字幕、补偿、幂等和断桥。

S1A 的正式 Observation Snapshot 至少包含：

- `snapshotId`、宿主/API/Bridge 版本、Project GUID/path hash、`projectFingerprint`、活动 Sequence ID。
- Premiere tick、Sequence timebase、内部整数微秒、源 PTS/timebase 映射版本。
- 视频、音频和字幕 Track 摘要，以及 TrackItem 的序列入出点、源入出点、速度、倒放、禁用和 ProjectItem 引用。
- Component 参数当前值、指定 tick 求值、关键帧时间和 Marker 的已支持字段。
- `Exporter.exportSequenceFrame()` 在指定 tick 导出的最终序列帧、文件 SHA-256、尺寸、格式和证据 ID。
- 按需由 FFprobe/FFmpeg 产生的源媒体 stream、PTS、解码帧、波形或音频证据；该证据不得冒充 Premiere 最终合成或最终混音。
- 公开 API 未证明的状态以 `UNKNOWN + reasonCode` 返回，不得从名称、UI 文案、时间重合或模型判断补猜。
- 当前点的 `TemporalLocus`、前后 Shot/Cut、台词、音乐事件和根交付物位置由 Core Host 世界模型编译，不由 UXP 插件长期保存。

当前公开候选能力尚不能可靠承诺 Track lock 当前值、Track Targeting、Clip A/V Link、字幕完整内部样式、Essential Graphics 内部图层、多机位活动角度、Program Monitor framebuffer 或每个 Clip 的最终合成像素。S1A 必须在 25.6.x 目标版本实机探测，并单独记录 26.3 等新版本差异。

UXP `exportSequenceFrame()` 是离散文件帧路径；C++ Sequence Render/Audio 是低延迟画面/声音候选。两条路径均必须与同一 `snapshotId + sequenceId + hostTime` 闭合，未通过实机验证前不得宣称“实时读取 Program Monitor”或“完整听到最终混音”。

捕获流程必须采用可验证的一致性协议：

```text
结构摘要 S0
→ 指定 tick 最终帧导出
→ 按需解码源媒体
→ 结构摘要 S1
→ 比较 fingerprint 与对象摘要
→ CONSISTENT 或 PROJECT_DRIFT
```

Premiere `Project.lockedAccess()` 是否能覆盖异步 getter 与帧导出必须由 S1A 实测。未证明前不得宣称快照是原子读取；无法可靠发现漂移时，S1A 为 No-Go。

### 19.4 非破坏性执行

- 粗剪默认创建 `Agent Rough Cut v001`。
- 名称冲突时递增版本号。
- 不覆盖用户现有序列。
- 写操作执行前后必须比较 `projectFingerprint`。
- 发现用户或 Adobe 外部修改时，必须返回 `PROJECT_DRIFT` 并停止后续写操作。

`projectFingerprint` 至少由项目路径或 GUID、宿主版本、活动序列或 Comp ID、关键对象 revision、项目文件修改时间和 Agent 已知外部对象 ID 组成。系统必须在计划生成、用户批准、执行前和每个写步骤后重新采样。

桥接状态必须使用：

```text
UNAVAILABLE
DETECTED
CONNECTING
READY_READONLY
READY_WRITE
VERSION_UNSUPPORTED
DISCONNECTED
PROJECT_DRIFT
RECOVERY_REQUIRED
```

未安装、版本不支持、多实例歧义或桥接断开时，应用必须保留本地分析能力，并降级为计划、EDL、XML、JSON 或 JSX 工件导出。

### 19.5 V1 Premiere 任务

- 捕获活动项目、活动序列、播放头、轨道、TrackItem、Component、Marker 与 Unknown 摘要。
- 在指定 tick 导出 Premiere 自身的最终序列帧，并与结构和源媒体证据绑定同一快照。
- 返回当前点相对根交付物、Scene/Shot、前后 Cut、台词和音乐事件的位置；缺根时明确降级。
- 在 S1A 证明后按需取得序列渲染帧和最终音频样本，用于运动、连续性、J/L Cut 和节奏上下文。
- 读取项目和当前序列摘要。
- 导入或定位素材。
- 创建 Bin。
- 创建粗剪序列。
- 放置片段和设置入出点。
- 添加 marker、speaker、NG 或审核信息。
- 导入字幕或转写。
- 跳转到素材时间码。
- 输出 EDL/XML/JSON 作为降级方案。

## 20. After Effects 集成

### 20.1 桥接方式

- ExtendScript 是受限工程操作的目标实现，实际支持范围由 S2 验证。
- `afterfx.exe -r` 是目标脚本入口，其单实例、错误回传和进程归属由 S2 验证。
- `aerender` 是目标渲染入口，其退出码、日志和取消行为由 S2 验证。
- CEP 12 只作为薄桥，不承载核心业务状态。
- S2A 原生感知目标为 AEGP C++：Layer/Comp ID 与时间、Parent/Matte、指定时间 Layer-to-World 4×4、内存渲染帧和渲染区域；ExtendScript 作为高层结构读取和兼容回退。
- AEGP 主线程/idle hook、Render Receipt 生命周期和 Async Manager 限制必须由实机 Spike 证明；不得把受限异步能力写成任意后台渲染服务。

### 20.2 合成观测与画面回读

S2 保持顶层编号，但执行时必须拆为：

- **S2A AE Observation**：只读捕获 Project、Comp、Layer/Property 结构、指定时间 2D/3D 矩阵与几何、内存或正式渲染帧和诊断证据。
- **S2B AE Mutation/Layout**：只有 S2A 通过后才验证项目副本、Agent Comp、受限 MotionPlan、白名单 JSX、确定性布局、冲突、幂等和渲染执行。

S2A 的 `CompositionSnapshot` 必须组合三层证据：

1. **Structure Snapshot**：Comp ID、尺寸、像素长宽比、帧率、时间、renderer、Layer ID/index/type/source、in/out/start/stretch、开关、parent、Track Matte、3D、Mask、Effect、关键帧、表达式、Text/Shape、Camera/Light、Nested Comp 与 Footage 引用。
2. **Geometry Snapshot**：在指定时间基于 `sourceRectAtTime()` 与空间转换计算 `quadComp`、`aabbComp`、parent chain、active camera、方法和警告。除经 Fixture 证明的简单场景外，`boundsConfidence` 默认是 `APPROXIMATE` 或 `UNKNOWN`，不得把 Position/Scale 或 source bounds 当作最终屏幕位置。
3. **Rendered Evidence**：使用 AE Render Queue 单帧输出，或在受控项目副本上由 `aerender` 输出 PNG/EXR。`FULL_COMPOSITE` 是“当前画面长什么样”的正式证据；`ID_OVERLAY`、`GEOMETRY_OVERLAY` 和 `DEPENDENCY_RENDER` 只用于诊断。

若 AEGP Spike 通过，Geometry Snapshot 对支持场景还必须保存指定时间的 `layerToWorld4x4`、矩阵坐标约定、parent chain、active camera 和精度；Rendered Evidence 可增加不落盘的内存像素证据。矩阵仍不能替代效果、Matte、Blend、Motion Blur 和第三方插件后的最终像素。

`CompItem.saveFrameToPng()` 未出现在公开 Scripting Guide 的正式能力面，并存在社区兼容性问题报告，不得成为生产环境唯一渲染证据路径。

诊断目标 Layer 时禁止把直接 Solo 当作视觉真相。系统必须保留可证明的依赖闭包，包括 parent、Track Matte、Adjustment Layer、Camera、Light、Precomp、表达式引用以及混合所需背景。无法证明闭包完整时只能标记 `SOURCE_PREVIEW` 或 `INFERENCE`。

AE 没有与 Premiere `lockedAccess()` 等价的公开原子读取锁。S2A 必须使用捕获前后双 fingerprint，并审计 Comp、Layer、Property、Render Queue、dirty 状态和临时工件。若只能渲染最后保存版本，必须标记 `SAVED_STATE_ONLY`，不得声称观察了当前未保存状态。

所有 AE 结构、几何和渲染证据必须绑定：

```text
snapshotId + projectFingerprint + compId + layerId（如适用）+ time
```

### 20.3 非破坏性执行

- 编辑前默认创建项目副本或新 Comp。
- 建议命名 `Agent Copy yyyyMMdd-HHmm` 和 `Agent Comp v001`。
- 不覆盖用户已有 Comp。
- 自动布局默认在 `Agent Comp v001` 或递增版本的 Agent Comp 中执行；修改用户既有 Comp 或图层始终保持 `ASK`。
- 已有 Position/Scale 关键帧、表达式、父子关系或 3D 图层必须先检测并进入布局预览，禁止静默覆盖或按普通 2D 图层处理。
- `aerender` 只读取受控项目副本或已确认工程。

### 20.4 脚本安全

- LLM 生成的 JSX 默认只作为代码工件。
- 任意生成脚本即使在完全访问模式下也不得静默执行。
- 执行器必须使用受限模板、AST 检查、命令白名单和路径白名单。
- 删除、覆盖和外部命令必须单独确认。

### 20.5 V1 AE 任务

- 捕获当前 Comp 的全 Layer 场景图、Property 摘要、父级/Matte/3D/Mask/Effect 关系与 Unknown。
- 返回指定时间带置信度的 Layer `quadComp`/AABB、Layer ID 诊断叠加图和 AE 自身正式渲染的 `FULL_COMPOSITE`。
- 在能力已证明时返回任意 2D/3D Layer 的精确 `layerToWorld4x4` 和不落盘内存渲染像素；未证明场景明确为 `UNKNOWN`。
- 返回当前 Comp 时间在根交付物、Scene/Shot、Motion Phase 和前后事件中的位置。
- 创建或复制 Comp。
- 导入和整理 Footage。
- 按模板创建标题、字幕或简单信息图。
- 对选定图层执行对齐、等距分布、固定行列网格、统一尺寸、固定间距和 Comp 居中。
- 将不同宽高比图片放入统一 Cell Precomp，并按 `FIT` 或 `COVER` 规则适配。
- 批量重命名和分组。
- 检查缺失素材、表达式和字体。
- 生成渲染任务并调用 `aerender`。
- 返回日志、产物和失败位置。

### 20.6 布局执行与回读

- 布局计划必须引用状态为 `CONSISTENT` 的 S2A `CompositionSnapshot`，并回指当前 Comp 正式帧与目标 Layer 的几何/结构证据。
- 执行前必须展示 Comp 尺寸、目标图层、排序、行列数、边距、水平/垂直间距、`FIT`/`COVER`、预计 Position/Scale 以及将创建的 Cell Precomp。
- 布局计算使用 Comp 坐标和明确的像素单位；旋转、非中心锚点、不同像素长宽比、父级变换和 3D 坐标必须进入 S2 Fixture，不得依靠视觉近似。
- 已有 Position/Scale 关键帧或表达式时，默认返回结构化冲突并保持 `ASK`；除非受限原语明确声明保留或重映射策略，否则不得覆盖。
- 父子图层必须保持 `parentId`，并区分 local/world transform。S2 未证明安全支持的父级或 3D 场景必须将对应 Capability 标记为 `PLAN_ONLY` 或 `DISABLED`。
- 执行后必须回读 `projectFingerprint`、Comp ID、Layer ID、Position、Scale、Anchor、`parentId`、3D 状态以及关键帧/表达式摘要，并与批准的预期效果比较。
- 布局位置和间距的暂定绝对误差不高于 0.5 Comp 像素，最终门槛由 S2 冻结。超差、对象漂移或回读不一致必须停止后续写入并返回 `PROJECT_DRIFT` 或 `RECOVERY_REQUIRED`。
- 相同 `planHash` 与 `idempotencyKey` 重试不得重复创建 Agent Comp、Cell Precomp 或图层；拒绝、冲突和未授权结果必须保持 0 个 Adobe 写副作用。

## 21. 系统架构

```mermaid
flowchart LR
    USER["用户"] --> SHELL["P1 Desktop Shell"]
    SHELL --> CORE["P2 Rust Core Host"]
    CORE --> LLM["LLM API Gateway"]
    CORE --> MODEL["P3 Local Model Worker"]
    CORE --> DATA["SQLite Journal + Projection"]
    CORE --> PR["P4 Premiere UXP Bridge"]
    CORE --> AE["P5 AE Script Runner"]
    MODEL --> MEDIA["FFmpeg / OpenCV / ONNX Runtime"]
```

### 21.1 进程边界

进程归属已经冻结：

- **P1 Desktop Shell**：窗口、WebView、IPC 转发和自动更新；不得承载业务状态。
- **P2 Rust Core Host**：权威编排、Domain、Policy、Journal、Projection、Task、Undo 和 Capability Registry。
- **P3 Model Worker**：Python 本地媒体模型，按需启停并受资源配额约束。
- **P4 Premiere Bridge**：运行在 Premiere 进程内的 UXP 插件，不属于本应用可终止进程。
- **P5 AE Script Runner**：本任务启动并可证明归属的 `afterfx` / `aerender` 单任务进程。

每个任务必须使用独立 `jobId`、临时目录、日志上下文和资源配额。

桌面主进程必须为每个本任务启动的 Sidecar 记录 PID、父 PID、启动命令、启动时间、端口和用途。Windows 端优先使用 Job Object 管理可归属子进程；不得终止用户提前启动或无法证明归属的 Adobe 进程。

### 21.2 IPC

优先方案：

- Windows Named Pipe，ACL 限当前用户。
- 或 localhost gRPC/HTTP，绑定 loopback 并使用会话令牌。

所有消息必须包含：

- `protocolVersion`
- `jobId`
- `correlationId`
- `idempotencyKey`

### 21.3 任务状态机

所有长任务必须使用：

```text
QUEUED
PREPARING
RUNNING
CANCEL_REQUESTED
CANCELLED
PARTIAL
FAILED
RECOVERY_REQUIRED
SUCCEEDED
```

- `CANCEL_REQUESTED` 必须停止创建新的副作用。
- 已发送到 Adobe 的步骤必须等待明确结果，或进入 `PARTIAL` / `RECOVERY_REQUIRED`。
- 应用重启后必须检测孤儿 Job、端口、临时目录和本任务可归属进程。
- 资源配额超限时任务必须暂停或失败，不得无界增长。
- Plan 与 Task 状态的权威事实只存在于 Journal；Projector 产生可重建的派生投影。
- Orchestrator 只拥有状态迁移决策权，不拥有状态本身。
- 每次迁移必须以“追加事件 + 更新投影”的方式在同一 SQLite 事务内提交。

### 21.4 桌面技术栈

核心运行时与桌面壳选型分开处理：

- **已冻结**：Rust Core Host 负责权限、进程、文件系统、核心编排、Domain、Journal、Projection 和 Capability Registry。
- **已冻结**：React 和 TypeScript 负责 Presentation，只消费 `contracts/` 生成的 Tier-1 类型。
- **M0B 待定**：Tauri 2 或 Electron 作为窗口与 IPC 转发壳；不得承载业务状态。
- Python 3.11 或 3.12 负责本地媒体模型。
- UXP JavaScript/TypeScript 负责 Premiere 插件。
- ExtendScript 负责 AE 原子操作。
- SQLite WAL 作为 M0B 后真实实现阶段的本地状态目标；M0A 不创建或接入数据库。

Core Host 支持内嵌与 Sidecar 两种装配，但边界契约保持一致。Electron 作为 M0B Spike 对照方案；如果 Tauri sidecar、GPU worker 或 UXP 调试成本明显高于收益，可以选择 Electron，但不得同时长期维护两套桌面壳。

## 22. 媒体处理技术栈

以下组件均为候选 Provider。任何模型成为默认发行依赖前，必须通过功能、Windows 运行、许可证和模型注册表检查。

| 能力 | 候选主线 | 备选或参考 |
| --- | --- | --- |
| 解码与探测 | FFmpeg、ffprobe | OpenCV VideoCapture |
| 镜头与变化 | FFmpeg `scdet`、OpenCV、PySceneDetect | 自定义 SSIM/光流组合 |
| ASR | Qwen3-ASR Provider | FunASR、WhisperX |
| Forced Alignment | ForcedAligner Provider | Qwen3 对齐候选、WhisperX alignment |
| 声纹与 diarization | 3D-Speaker、CAM++ | WeSpeaker、pyannote.audio |
| 人脸检测 | OpenCV YuNet | MediaPipe、授权 InsightFace detector |
| 人脸 embedding | OpenCV SFace | 用户自装 InsightFace 权重 |
| 镜头内跟踪 | ByteTrack | BoT-SORT |
| Active Speaker | Light-ASD、SyncNet | TalkNet、TS-TalkNet |
| OCR | 可插拔本地 OCR Provider | PaddleOCR、RapidOCR 待评测 |
| 文本索引 | SQLite FTS5 | 本地向量索引 Provider |
| 推理运行时 | ONNX Runtime CUDA/CPU | PyTorch Provider |
| 静音剪辑参考 | auto-editor | 自定义决策规则 |
| 字幕流程参考 | auto-subs | 自有转写适配器 |

## 23. 开源项目复用策略

### 23.1 直接依赖

- FFmpeg。
- OpenCV。
- ONNX Runtime。
- SQLite。
- Tauri。
- React。

### 23.2 代码 donor 或官方示例

- `AdobeDocs/uxp-premiere-pro-samples`
- `leancoderkavy/premiere-pro-mcp`
- `mikechambers/adb-mcp`
- Adobe `PProPanel`
- `auto-subs`
- `auto-editor`

代码 donor 必须：

- 锁定来源 commit。
- 保留原始版权和许可证。
- 只提取明确需要的模块。
- 不继承不适合本产品的工具暴露和运行时架构。

### 23.3 研究参考

- StoryToolkitAI。
- `Dakkshin/after-effects-mcp`。
- `Volumetenrectify/ae-motion-compiler`。
- Pymiere。
- TalkNet。
- TS-TalkNet。
- DeepFace。

这些项目可以用于理解工作流和评测，不默认成为核心运行时依赖。

### 23.4 开源项目审计结论

详细审计见 [开源自动剪辑与动效项目审计 v0.1](./docs/research/Open-Source-Auto-Editing-and-Motion-Audit-v0.1.md)。

V1 不得把以下局部能力误写成完整自动剪辑/动效：

- 音量/运动阈值剪辑。
- 转录、字幕或 Story/EDL/XML 输出。
- MCP/CEP/ExtendScript 命令已发出。
- Render Job 完成、输出文件存在或 Hash 正确。
- Position、Keyframe、Clip Speed 等局部参数可读写。

第三方能力只有在接入 Intent Contract、Canonical World Snapshot、同快照回读、正式画面/声音验收、批注再规划和写后验证后，才构成 ShadowStudio 产品闭环。`premiere-pro-mcp` 的幂等、写后 re-query 和 delivery hash 可作为设计参考，但其 README 声明的能力和测试不能替代本项目目标 Adobe 版本的实机证据。

## 24. 许可证与模型注册表

### 24.1 核心规则

每个依赖和模型必须分别记录：

- 代码许可证。
- 模型权重许可证。
- 训练数据条款。
- 是否允许再分发。
- 是否需要署名。
- 是否包含 copyleft。
- 是否限制商业用途。
- 来源 commit 或 revision。
- 下载地址和 SHA-256。

### 24.2 模型注册表

```text
model_id
provider
revision
backend
device_support
code_license
weights_license
data_terms
redistributable
attribution
source
sha256
size
installed_at
```

### 24.3 分发规则

- 允许再分发的权重可以作为独立模型包。
- 不允许再分发的权重必须由用户首次运行时自行下载。
- 非商业或 research-only 权重必须显示独立条款。
- 未知许可证默认拒绝进入正式发行包。
- 所有直接和传递依赖必须进入 SBOM 与 NOTICE。
- CI 必须生成代码依赖 SBOM 和模型工件清单。
- 未知、冲突或发生变化的许可证必须阻断正式发行。
- 模型更新必须重新记录 revision、条款快照、SHA-256 和再分发结论。

## 25. 数据模型

### 25.1 核心存储

- SQLite 物化表。
- 不可变 entity revision。
- Append-only operation journal。
- 工件目录。
- 周期性 revision snapshot。
- 独立加密 embedding 存储。

SQLite 本身不视为加密边界。Embedding Blob 必须使用项目级数据密钥进行 AEAD 加密，数据密钥再由 Windows DPAPI/CNG 或 TPM 支持的密钥包装保护。具体算法、轮换、备份恢复和密钥销毁流程在 S7 前冻结。

### 25.2 核心实体

- `projects`
- `media_assets`
- `collections`
- `tags`
- `transcript_revisions`
- `transcript_tokens`
- `shots`
- `frame_evidence`
- `ng_events`
- `speaker_clusters`
- `speaker_samples`
- `face_detections`
- `face_tracks`
- `face_clusters`
- `identity_entities`
- `identity_assignments`
- `active_speaking_events`
- `embedding_spaces`
- `ai_runs`
- `plans`
- `executions`
- `operations`
- `snapshots`
- `conflicts`
- `external_effects`
- `observation_snapshots`
- `world_snapshots`
- `temporal_loci`
- `context_packages`
- `context_projections`
- `evidence_artifacts`
- `inference_results`
- `intent_contracts`
- `review_sessions`
- `annotations`
- `annotation_rebases`
- `patches`

### 25.3 Actor

所有变更必须标记：

```text
HUMAN | AI | SYSTEM | ADOBE
```

并记录 actor ID、时间、baseRevision、模型或工具版本、证据和操作来源。

### 25.4 人物事件

```ts
SpeakingEvent {
  startUs: number
  endUs: number
  voiceClusterId: string | null
  visibleFaceTrackIds: string[]
  activeFaceTrackId: string | null
  state: string
  scores: {
    vad: number
    diarization: number
    voiceMatch: number
    faceMatch: number
    activeSpeaker: number
    avSync: number
  }
  evidenceRefs: string[]
  revisionId: string
  actorType: "HUMAN" | "AI" | "SYSTEM" | "ADOBE"
}
```

### 25.5 Embedding Space

每个向量必须关联：

- 模型名称。
- 模型版本。
- 预处理版本。
- 维度。
- 量化方式。
- 距离度量。

不同 `embeddingSpaceId` 的向量禁止直接比较。

### 25.6 关键约束与状态

- 所有实体 ID 使用 UUID 或 ULID，并在项目内唯一。
- `idempotencyKey` 在项目和执行作用域内唯一。
- 时间范围必须满足 `0 <= startUs < endUs`。
- 置信度必须位于 `0..1`。
- Revision、operation 和 evidence 不得原地改写。
- Materialized projection 与 operation journal 必须在同一 SQLite 事务中提交。
- `plans`、`executions`、`steps` 和 `external_effects` 必须具有显式状态、错误码和重试计数。
- Observation Snapshot、Evidence Artifact 与模型 Inference 必须分别保存；Inference 只能引用证据，不能覆盖 Adobe 结构事实。
- Adobe Observation 必须保存 `snapshotId`、`projectFingerprint`、宿主对象 ID、宿主原生时间、内部时间映射、证据引用、Unknown 和一致性状态。
- World Snapshot 只能引用已通过一致性检查的 Observation/Evidence；Scene、Shot、Story Beat 等语义节点必须保留人工、规则或模型 provenance。
- `rootDeliverableId` 可为空，但为空时 `TemporalLocus` 不得生成根交付物进度。
- Context Package 的每个投影必须独立保存 Snapshot、fingerprint、宿主对象/时间、Evidence、生成器版本、SHA-256 和 canonical digest。
- Annotation 不得原地迁移锚点；Rebase 以不可变事件保存旧锚点、新锚点、匹配依据、置信度和 Actor。
- Patch 在写后 Observation 通过前最多为 `APPLIED`，不得由 Adapter 成功直接写成 `VERIFIED`。
- 隐私删除使用 tombstone 和密钥销毁，不允许 journal replay 复活实体。

## 26. Revision、合并与冲突

### 26.1 AI 运行

每次 AI 运行必须绑定 `baseRevision`。运行结束时使用三方合并：

```text
baseRevision
currentRevision
aiResultRevision
```

### 26.2 冲突规则

- 非重叠字段可以自动合并。
- AI 与人工修改相同字段时，人工优先。
- 人工删除与 AI 编辑冲突时，进入人工处理。
- 人工确认身份不得被 AI 重跑覆盖。
- Adobe 工程漂移阻止盲目重放和撤销。

### 26.3 冲突记录

冲突必须包含：

- 基线 revision。
- 当前 revision。
- 进入的 revision。
- 冲突字段或时间范围。
- 双方 actor。
- 证据。
- 解决结果和解决人。

## 27. 撤销与恢复

### 27.1 本地撤销

- 默认保留 50 个复合撤销步骤。
- 撤销追加 inverse operation。
- 每个 compound operation 必须定义原子边界、子操作顺序和部分失败状态。
- Redo 通过追加一个引用原 undo operation 的新操作实现。
- 已被后续操作依赖的旧操作不得盲目撤销。
- 超过 50 步后可以清理快速恢复快照，但 append-only 审计记录继续保留。

### 27.2 Adobe 恢复

- 默认保留 10 个 Adobe 快照。
- 每个外部动作记录 Adobe project、sequence/comp、外部 ID 和 fingerprint。
- 发现外部漂移时阻止盲目撤销。
- 只自动回滚 Agent 创建的序列、Comp、副本和工件。
- 用户已有对象默认不自动删除。

### 27.3 不可撤销行为

以下只能恢复结果状态，不能真正撤销成本或已发生行为：

- LLM API 调用。
- 已消耗的渲染时间。
- 已产生的外部费用。
- 已发送到云端的数据。

用户发起的生物身份隐私删除属于不可撤销操作。删除后，任何 undo 或 merge 都不得恢复已销毁的 embedding、原始样本或可识别工件。

## 28. 隐私与本地数据

- 人脸和声纹 embedding 必须按高敏感数据处理。
- 默认按项目隔离。
- 默认不建立跨项目人物库。
- 默认不上传云端。
- 每个项目使用独立加密密钥。
- 日志不得记录 embedding、完整人脸图像、音频内容或 API 密钥。
- 用户必须可以删除单个人物、单个项目或全部身份数据。
- 删除必须覆盖数据库、向量索引、缓存和模型工件。
- 审计日志可以保留不可逆的匿名 tombstone，但不得保留原向量。
- Tombstone 只允许保留随机实体 ID、删除时间、操作类型、哈希和执行结果，不得保留姓名、媒体路径、人脸图、声音片段或 embedding 引用。
- 备份必须使用独立加密密钥，并支持通过密钥销毁使已删除身份数据不可恢复。

## 29. 任务、缓存与性能

### 29.1 作业管线

```text
ingest
→ fingerprint
→ probe
→ media-type pipeline
→ normalize
→ index
→ search / planning
→ Adobe execution
```

每一步必须可重入，并使用：

- `assetId`
- `contentHash`
- `pipelineVersion`
- `idempotencyKey`

### 29.2 缓存

分层缓存至少包含：

- 媒体探测。
- 音频提取。
- 缩略图。
- ASR。
- Forced Alignment。
- OCR。
- 人脸和声纹 embedding。
- Face Track。
- Contact Sheet。

上游工件未变化时，下游增量重跑不得重复计算。

### 29.3 降级

- GPU 不可用：CPU、低分辨率、降低并发。
- ASR 失败：保留 VAD 和音频证据。
- 对齐失败：降级句级时间轴。
- 身份模型失败：保留匿名 Track 和 Cluster。
- 变化检测失败：固定时间采样。
- OCR 失败：仅保留图像和 embedding。
- LLM 不可用：使用 FTS、过滤、规则和本地 embedding。
- Adobe 不可用：输出 EDL、XML、JSON 或 JSX 工件。

所有降级必须写入 `degradationFlags`。

## 30. 可观测性

系统必须记录：

- 任务创建和完成。
- Skill 激活。
- 计划生成、校验和批准。
- 权限请求和 Grant。
- Adobe Bridge 握手。
- 项目漂移。
- 每个执行 Step。
- 重试、取消和恢复。
- 模型、版本、设备和耗时。
- 工件和证据。
- 错误码和诊断摘要。

日志必须结构化，并支持用户导出诊断包。敏感字段必须脱敏。

Adobe 工程观测使用独立于运行日志的证据分层：

| 证据类 | 含义 |
| --- | --- |
| `DIRECT_STRUCTURE` | Adobe 公开 DOM/API 直接返回的项目、序列、轨道、Clip、Comp、Layer 和 Property 事实 |
| `GEOMETRY_EVALUATION` | 在指定时间求值并投影得到的 AE Comp 几何，必须携带方法、置信度和警告 |
| `DECODED_MEDIA` | FFprobe/FFmpeg 对源媒体的独立解码、PTS、帧、波形或音频证据 |
| `RENDER_EVIDENCE` | Premiere 或 AE 自身导出的最终序列帧、合成帧或受控诊断渲染 |
| `INFERENCE` | OCR、ASR、视觉模型、规则或 LLM 对已有证据的解释 |
| `UNKNOWN` | 公开 API 未证明、当前未捕获或无法稳定归因的状态 |

每个证据工件必须记录 `evidenceId`、类型、生成者/工具版本、输入对象、时间、`snapshotId`、`projectFingerprint`、路径、SHA-256、尺寸/媒体 metadata 与生成参数。模型结论必须记录 `modelId`、revision、输入证据引用、参数、置信度和 reason codes。

## 31. 非功能需求

### NFR-001 本地优先

没有云 LLM 时，导入、索引、播放、基础搜索和人工组织必须继续可用。本地 ASR 或其他模型已安装时，对应转写和分析继续可用；模型缺失时必须降级为元数据、VAD、规则和人工流程。

### NFR-002 可恢复

应用崩溃后必须通过 journal 恢复任务状态，不得自动继续未确认的 Adobe 写操作。

### NFR-003 幂等

重试不得重复创建相同序列、Comp、marker 或渲染任务。

### NFR-004 可扩展

ASR、OCR、diarization、人脸、Active Speaker、LLM 和 Adobe Bridge 必须采用可插拔 Provider。

### NFR-005 可复现

分析结果必须记录输入 hash、模型 revision、参数、时间轴版本和证据。

### NFR-006 安全

本地 IPC 仅允许当前用户访问；密钥使用 Windows Credential Manager 或等价安全存储。

### NFR-007 资源控制

模型任务必须支持暂停、取消、队列、显存配额、磁盘配额和缓存清理。

### NFR-008 临时进程

应用启动且能够证明归属的模型、`afterfx`、`aerender` 和辅助进程必须由 Job Supervisor 管理。任务结束、失败或取消后必须回收本任务拥有的完整进程树；不得按进程名批量结束用户或其他任务的 Adobe、Node 或 Python 进程。

### NFR-009 目标硬件

V1 正式性能测试使用：

- Windows 11 x64。
- 8 核或以上 CPU。
- 32 GB RAM。
- SSD，至少 100 GB 可用缓存空间。
- NVIDIA GPU 8 GB 或以上显存作为 GPU 目标档。

16 GB RAM 和无独显设备必须能够运行基础索引、播放和人工组织，但不承诺与 GPU 档相同的吞吐。

### NFR-010 Adobe 观测一致性

结构、几何、源媒体和渲染证据必须来自同一可验证工程状态。捕获前后 fingerprint 不一致时整包证据失效并返回 `PROJECT_DRIFT`。只读观测不得改变用户 Project/Sequence/Comp、选择、播放头/当前时间、Render Queue、dirty 状态或导出设置；若宿主限制导致无法避免，必须精确恢复并以 Fixture 证明。

### NFR-011 Context 完整性与可复现

相同 Intent Contract、Canonical Snapshot、任务、选择范围、开放批注、Capability、预算和 ContextCompiler 版本必须产生相同 `canonicalDigest` 与确定性投影清单。任何跨 Snapshot 的结构、帧、视频或音频拼接必须被校验器拒绝。Context Package 必须记录因预算被省略的内容和继续查询方式。

### NFR-012 批注锚点安全

工程变化后不得静默沿用旧 Annotation Anchor。稳定 ID、时间映射、结构邻域和证据匹配不能唯一确定新锚点时，必须进入 `AMBIGUOUS` 或 `ORPHANED`。任何 Rebase、Patch、Resolve 或 Reopen 都必须可由 Journal 重放。

## 32. V1 暂定验收指标

以下数值是冻结候选，不是当前已经验证的产品事实。M0A 必须定义数据集、样本量、计算脚本、统计口径、硬件、责任人和失败处理，M0B 再根据 Spike 证据冻结阈值；未完成冻结的指标只能作为观察指标，不能用于宣称 V1 达标。

| 领域 | 暂定指标 |
| --- | --- |
| 转写 | 定义好的干净普通话集 CER 不高于 15% |
| 时间对齐 | token 边界 P95 绝对误差不高于 250 ms |
| 检索 | 至少 100 条标注查询，Recall@20 不低于 0.80 |
| 检索延迟 | 本地索引 P95 不高于 2 至 3 秒 |
| 镜头切换 | Recall 不低于 0.90 |
| Contact Sheet | 候选重要区间召回不低于 0.90 |
| 声纹聚类 | DER 不高于 20%，并单独报告重叠说话条件 |
| 人脸聚类 | Pairwise precision 不低于 0.95，低质量样本允许 Unknown |
| Active Speaker | Precision 不低于 0.90，未过自动阈值的结果全部进入审核 |
| NG 技术类 | Precision 不低于 0.85，所有结果可复核 |
| Premiere fixture | 固定流程成功率不低于 95% |
| Premiere 观测 | 声明支持的结构字段完整率 100%；稳定 Fixture digest 重复一致率 100%；指定 tick 最终序列帧与同一快照绑定 |
| AE 布局 fixture | 2 列 × 4 行固定间距布局全部通过；位置与间距绝对误差暂定不高于 0.5 Comp 像素 |
| AE 观测 | 全 Layer 结构完整；简单 2D geometry overlay 顶点绝对误差暂定不高于 0.5 Comp 像素；`FULL_COMPOSITE` metadata 完整率 100% |
| Adobe 漂移 | 人工注入工程变化时 Observation 或写执行继续使用旧证据的次数为 0 |
| Adobe 只读副作用 | S1A/S2A 未授权工程写、未恢复状态和未清理临时工件数量均为 0 |
| TemporalLocus | 有根 Fixture 的 Host/根/Scene/Shot 位置与事件 delta 完整率 100%；无根 Fixture 错误宣称全片位置次数为 0 |
| ContextCompiler | 固定输入重复编译 canonical digest 一致率 100%；跨 Snapshot 投影被接受次数为 0 |
| Context 邻域 | 固定剪辑/动效问题的必需前后 Shot、轨道/Layer、台词/音乐/动效事件召回率由 S9 数据集冻结 |
| Annotation | 固定 Anchor Rebase Fixture 静默错绑次数为 0；所有低置信度多候选进入 `AMBIGUOUS` |
| Patch 验证 | 未获得写后 Observation/正式证据却进入 `VERIFIED` 的次数为 0 |
| 幂等 | 重试重复对象数量为 0 |
| 权限 | 未授权动作数量为 0 |
| 云阻断 | 禁云策略下项目数据离机字节数为 0 |
| Journal | 固定事件集重放一致性为 100% |

所有报告必须注明：

- 数据集。
- 硬件。
- 模型版本。
- 参数。
- 语言和素材类型。
- 是否包含重叠说话。
- 是否使用代理媒体。

## 33. 必须先完成的技术 Spike

### S1 Premiere UXP

**S1A Premiere Observation** 先验证活动 Project/Sequence、播放头、全部轨道与 TrackItem、Component/Marker 已支持字段、源媒体 PTS 证据、`Exporter.exportSequenceFrame()` 最终帧、Unknown、版本差异和双快照漂移检测。

S1A 通过条件：

- 结构、源媒体和最终帧绑定同一 `snapshotId + projectFingerprint + sequenceId + tick`。
- 声明支持的结构字段完整率和稳定 Fixture digest 重复一致率为 100%。
- 人工编辑导致证据失效并返回 `PROJECT_DRIFT`。
- 只读捕获不改变项目、序列、选择、播放头或导出设置，不遗留临时文件。
- 无法从公开 API 证明的字段明确为 `UNKNOWN`。

**S1B Premiere Mutation** 仅在 S1A 通过后验证导入素材、创建 Bin/Sequence、放置片段、Marker、字幕、错误回传、幂等、补偿和断桥。

S1B 通过条件：

- 固定 Fixture 连续执行至少 100 次，成功率不低于 95%。
- 同一 `idempotencyKey` 重试不产生重复对象。
- 执行前或执行中工程漂移必须停止后续写入。
- 断开桥接后不继续写入，并能输出降级工件。

### S2 After Effects

**S2A AE Observation** 先验证 ExtendScript 结构读取、Property 指定时间求值、Layer ID、`sourceRectAtTime` 与空间转换几何、父级/3D/Camera 诊断、Render Queue/`aerender` 正式帧、依赖闭包、未保存工程和双 fingerprint。

S2A 通过条件：

- 全 Layer 结构 JSON、Geometry Overlay、ID Overlay 和 `FULL_COMPOSITE` 绑定同一 `snapshotId + projectFingerprint + compId + time`。
- 简单 2D、父级和 3D Fixture 分别记录误差与 `EXACT`/`APPROXIMATE`/`UNKNOWN`，未支持场景不补猜。
- 诊断不通过 Solo 破坏 Matte、Adjustment、Parent、Camera、Blend 或 Precomp 关系。
- 原 Comp、Layer、选择、时间、Render Queue、dirty 状态与用户文件保持不变。
- 不以 `saveFrameToPng()` 作为唯一正式证据路径。

**S2B AE Mutation/Layout** 仅在 S2A 通过后验证 `afterfx.exe -r`、项目副本、Comp 创建、白名单 JSX、错误回传、子进程回收，以及确定性图层布局的坐标、冲突、幂等和渲染边界。

S2B 通过条件：

- 只修改 Agent 创建的副本或 Comp。
- 固定 Fixture 能将 8 张不同比例照片按 2 列 × 4 行、指定边距与固定间距排入 Agent Comp，并分别通过 `FIT` 与 `COVER` 场景；Position、Scale 和间距误差不超过冻结门槛。
- 用户原 Comp 保持不变；相同 `planHash` 与 `idempotencyKey` 重试不新增 Comp、Cell Precomp 或图层。
- 已有 Position/Scale 关键帧或表达式时不得静默覆盖，必须返回冲突预览并保持 `ASK`。
- 父子关系必须保持；S2 未证明支持的父级坐标或 3D 图层必须标记为 `PLAN_ONLY` 或 `DISABLED`，不得静默降为 2D。
- 脚本错误必须返回结构化错误和失败步骤。
- 取消后不得遗留本任务可归属的 `afterfx`、`aerender` 或辅助进程。
- 无法证明进程归属时不得终止用户 Adobe 进程。

### S3 时间轴

验证 CFR、VFR、drop-frame、混合帧率、多声道、旋转、代理、Premiere tick、内部整数微秒与源 PTS/timebase 的双向映射。

通过条件：固定样本集中所有导出切点都能回指源 PTS，且误差不超过冻结后的时间对齐门槛。

### S4 ASR、对齐与 NG

建立中文口播、采访、混语、噪声和重录样本集，评测转写、逐字时间轴和 NG 候选。

### S5 自适应采样

建立静态口播、快动作、摇镜、屏录、幻灯片、黑帧和低照素材集，校准状态机和 Contact Sheet。

### S6 人物身份

评测匿名声纹、人脸聚类、Active Speaker、画外音、重叠和 Unknown 拒识。未达到门槛时降级为人工标签。

### S7 Journal 与 Undo

实现至少 100 个事件的重放、一致性、复合撤销、三方合并和 Adobe 漂移模拟。

通过条件：重放结果 hash 一致；中途崩溃不产生半提交 projection；隐私删除后 replay 不得恢复已删除身份数据。

### S8 Agent 工具披露

验证在只暴露 8 至 16 个任务工具时，LLM 能稳定生成合法 EditPlan/MotionPlan，并测试错误工具、非法参数和越权请求。

### S9 编辑世界、ContextCompiler 与批注

S9 在 Gate D 后与 S1A/S2A/S3 并行，验证：

- 有/无 `rootDeliverableId` 的 `TemporalLocus`。
- Master Sequence → Scene → Shot → Clip → AE Comp → Precomp → Layer 层级。
- Cut、台词、音乐、Marker、Motion Phase 的事件 delta。
- 变速、倒放、Time Remap、Stretch、Nested Sequence、Dynamic Link 和 Precomp 的分段时间映射。
- ContextCompiler L0-L3 选择、预算、按需查询和 canonical digest。
- 文字、JSON、表格、正式帧、Overlay、视频和音频的同 Snapshot 完整性。
- 单帧、时间范围、Cut、J/L Cut、运动、空间关系和 Story Beat Annotation。
- Anchor Rebase、`STALE/AMBIGUOUS/ORPHANED`、Patch Conflict 和写后验证。

S9 通过条件：

1. 固定输入的 Context Package 可复现，跨 Snapshot 拼接全部被拒绝。
2. 缺根时不会声称知道全片位置。
3. 固定任务能检索到验收所需的多尺度前后关系，阈值由带标注数据集冻结。
4. Annotation 不会静默错绑；低置信度进入人工确认。
5. Patch 只有在新 Observation、Diff 和正式证据通过后进入 `VERIFIED`。
6. Context/Review 全流程不修改 Adobe 工程，不遗留临时工件。

## 34. 里程碑

### M0A 结构与 UI 基线

- 冻结 V1 范围。
- 选定核心许可证。
- 完成整体结构、页面地图、状态矩阵和 UI-first 流程。
- 完成低保真、高保真和 Mock 原型评审。
- 建立 `contracts/`、错误码目录、权限矩阵、canonicalization 测试向量、Fixture Catalog 和 ADR。
- 允许实现无外部 IO 的 Rust Domain/Application/Policy 纯逻辑、浏览器契约
  沙盒，以及 ADR-017 定义的 D3-D6 structural boundary；boundary 只提供
  marker、Port 约束、源码依赖图和架构测试，不构成真实 Adapter。禁止桌面
  宿主、Adobe 插件、数据库、文件系统、网络和真实模型/API 接入。
- 冻结 Tier-1：权限矩阵、Command/Event/Error/ViewModel、Task State、Plan 能力无关部分、operation journal 契约和 CapabilityDescriptor 元模型。

### M0B UI 后技术验证

- 在 UI 契约冻结后完成 S1 至 S3。
- S1 和 S2 分别先完成 Observation 子门禁，再开始 Mutation 子门禁。
- 建立 Premiere/AE Observation Snapshot、Evidence Artifact、Inference 和 Unknown 的 Tier-1 元模型。
- 建立 Intent Contract、TemporalLocus、Context Package、Annotation 和 Review Session 的 Tier-1 元模型。
- 完成桌面宿主、Sidecar、IPC 和 Windows 进程归属的选型 Spike。
- 完成 S9 ContextCompiler、时间/空间关系和 Annotation Rebase Spike。
- 根据真实 Adobe 和时间轴证据更新 Capability Matrix。
- 冻结 Tier-2：具体 `supportedTasks`、dry-run、补偿、Premiere/AE 任务和降级工件条目。
- Spike 不通过时保留 UI 中的计划与标准工件降级路径，不启用直接执行。

### M1 本地素材库

- 导入和增量索引。
- 素材浏览。
- FTS、过滤和基础 embedding 搜索。
- 自适应截图和 Contact Sheet。

### M2 转写与人物

- ASR 和逐字对齐。
- 文稿导出。
- NG 候选。
- 声纹、人脸和 Active Speaker 审核。

### M3 Premiere 粗剪

- Intent Contract、根交付物选择、当前 `TemporalLocus` 和任务相关 Context Package。
- 当前时间线 Observation Snapshot、指定 tick 最终序列帧与源媒体证据。
- EditPlan。
- 计划预览和权限确认。
- 新建粗剪序列。
- marker、字幕和审核信息。
- 幂等、错误回传和恢复。
- 执行后重新捕获快照，比较目标对象、时间位置、最终帧和 Unknown。
- 创建 Review Session，支持 Cut/J-L Cut/Shot Relation/Audio Event 批注与 Patch 验证。

### M4 After Effects

- Intent Contract、当前 `TemporalLocus`、空间关系图和任务相关 Context Package。
- 当前 CompositionSnapshot、全 Layer 场景图、带置信度的 Comp 几何、ID/Geometry Overlay 与 `FULL_COMPOSITE`。
- MotionPlan。
- 受限脚本。
- 确定性布局原语：对齐、等距分布、固定行列网格、统一尺寸、固定间距、Comp 居中和 `FIT`/`COVER`。
- 布局预览、Transform 冲突处理、Agent Comp 副本、执行后回读与幂等验证。
- Comp 副本和工程整理。
- `aerender` 任务。
- 执行后重新观测结构、几何与正式帧，不以 Position/Scale 单独证明视觉结果。
- 创建 Review Session，支持路径、运动、两个 Layer 的空间关系、Motion Phase 和 Story Beat 批注与 Patch 验证。

### M5 审计与发布

- AI/人工来源。
- 冲突。
- 50 步复合撤销。
- 10 个 Adobe 快照。
- 诊断包。
- Windows 安装包、README、许可证、SBOM 和模型清单。

## 35. Go / No-Go 条件

### No-Go 自动 Adobe 执行

满足任一条件则只输出计划、EDL、XML 或脚本：

- Adobe Bridge 固定流程失败率高于 5%。
- 无法稳定返回错误和外部对象 ID。
- 写操作无法幂等。
- 无法检测项目漂移。
- 无法在写入前取得同一工程状态的结构与正式渲染证据。
- Observation 只能读取 Position/Scale、源素材或 UI 截图，无法证明当前 Premiere 最终序列帧或 AE 最终合成帧。
- 计划没有版本化 Intent Contract、Context Package 或当前 `TemporalLocus`。
- 需要全片判断却没有 `rootDeliverableId`，或 Context 只包含当前局部而没有所需前后邻域。
- 不可逆操作没有确认点。

### No-Go Adobe 观测

- 结构 JSON、几何、源媒体和渲染证据无法绑定同一 `snapshotId` 与 `projectFingerprint`。
- 捕获期间工程变化却仍把证据标为有效。
- 未公开或未证明字段被模型、名称或时间重合补成确定事实。
- 只读捕获改变用户工程、播放头/当前时间、选择、Render Queue、dirty 状态或导出设置且无法精确恢复。
- AE 依赖 `saveFrameToPng()` 为唯一正式路径，或用 Solo 破坏依赖关系后声称是单层最终视觉。

### No-Go 编辑世界与批注

- Context Package 混合不同 Snapshot/fingerprint 的结构、图片、视频或音频。
- 变速、倒放、嵌套、Dynamic Link、Time Remap 或 Stretch 被按单一线性时间映射处理。
- 缺少根交付物却生成“全片百分比”。
- Annotation 只保存裸像素坐标，没有宿主时间、证据尺寸/Hash 和对象/关系候选。
- 工程变化后静默重绑批注。
- Adapter 报告成功后未重新观测就把 Patch 标成 `VERIFIED`。

### No-Go 自动粗剪

- 时间轴误差超过项目阈值。
- 多声道或 VFR 映射不可靠。
- NG 或人物结论缺少证据。
- 低置信度区间不能进入审核。

### No-Go 云 LLM

- 无法证明禁云策略下 0 字节项目数据离机。
- 无法展示即将发送的数据。
- 密钥可能出现在日志或 UI 明文。

### No-Go 自动人物关联

- False Match 或 Unknown 拒识不达标。
- Active Speaker 在测试集上不稳定。
- 用户未启用身份分析。
- 人工纠正无法持久化或撤销。

## 36. 风险与应对

| 风险 | 应对 |
| --- | --- |
| Adobe API 能力不足 | 输出 EDL/XML/JSON/JSX，由用户导入 |
| UXP 或 AE 版本变化 | BridgeCapabilities、版本矩阵、适配器隔离 |
| 结构与画面不是同一工程状态 | 双快照 fingerprint、对象 digest、证据哈希；不一致返回 `PROJECT_DRIFT` |
| 把结构参数误当最终画面 | `DIRECT_STRUCTURE`、`GEOMETRY_EVALUATION` 与 `RENDER_EVIDENCE` 分层，最终视觉必须由 Adobe 正式渲染证明 |
| Adobe 未公开状态被补猜 | `UNKNOWN + reasonCode`，版本化 Capability Probe 与 Fixture |
| AE 单层诊断破坏依赖 | 计算 Dependency Closure，在受控副本中生成诊断渲染，禁止依赖简单 Solo |
| 模型权重许可证复杂 | 模型注册表、用户自装、独立模型包 |
| GPU 环境复杂 | ONNX Runtime CPU 回退、设备探测、限并发 |
| 超长媒体占用巨大 | 分片、代理、增量缓存和磁盘配额 |
| 人物误识别 | 匿名优先、Unknown、人工确认、锁定结果 |
| LLM 工具误调用 | 渐进披露、Schema 校验、计划编译器 |
| 用户与 AI 冲突 | baseRevision、三方合并、人工优先 |
| Adobe 外部修改 | fingerprint、暂停执行、冲突恢复 |
| 任意脚本风险 | 模板、AST 检查、白名单、显式确认 |
| Agent 局部盲区 | `TemporalLocus`、多尺度邻域、关系图和 ContextCompiler |
| Prompt 装入完整工程导致成本与注意力失控 | L0-L3 分层、预算、任务子图和按需查询 |
| 多模态证据跨版本混合 | 投影级 Snapshot/fingerprint/hash/canonical digest 与 `PROJECT_DRIFT` |
| 根交付物歧义 | 用户确认或显式项目规则；缺失时禁止全片结论 |
| 批注漂移或错绑 | 稳定 ID、分段时间映射、显式 Rebase 和 `AMBIGUOUS/ORPHANED` |
| 只修当前问题却破坏已通过区域 | Patch 前读取开放/已锁定批注，写后做关系与正式证据回归 |

## 37. ADR 状态与后续定案

| ADR | 决策 | 状态 | 截止 Gate |
| --- | --- | --- | --- |
| ADR-007 | 核心许可证采用 `Apache-2.0` | `ACCEPTED` | Gate A 已完成 |
| ADR-008 | Tauri 2 与 Electron 的最终选择 | `PROPOSED` | Gate E |
| ADR-009 | 保留完整 V1 UI 基线，功能分里程碑实现 | `ACCEPTED` | Gate A 已完成 |
| ADR-010 | 云 LLM Provider 的最小统一协议 | `PROPOSED` | Gate D |
| ADR-011 | Premiere UXP 25.6.x 的观测、最终帧、对象 ID 与实际可用写 API | 待建立 | Gate E / S1A、S1B |
| ADR-012 | AE Composition Observation、正式渲染证据、任意/模板脚本、布局原语与 Transform 冲突边界 | 待建立 | Gate E / S2A、S2B |
| ADR-013 | 内部标注数据集、评测脚本、样本规模、阈值和验收责任人 | 待建立 | 对应 S4-S6 启动前 |
| ADR-014 | 项目密钥使用 DPAPI/CNG、TPM 包装或其他实现 | 待建立 | S7 启动前 |
| ADR-015 | Canonical 编辑时空世界模型与多模态 Context Package | `ACCEPTED` | Gate D / Gate E |

ADR 的提出、影响分析、评审、批准和跨文档同步规则由项目计划定义。未在截止 Gate 前完成的 ADR 会阻断对应 Gate，不得以“后续再定”绕过。

## 38. 术语

- **Pi Agent Core**：唯一 Agent 引擎，管理 turn loop、工具选择、流式事件、取消和 Agent 上下文。
- **Rust Core Host**：管理 Domain、Policy、Journal、Projection、Task、Undo、Capability Registry 与外部副作用的系统权威层。
- **EditPlan**：描述 Premiere 粗剪和素材操作的结构化计划。
- **MotionPlan**：描述 AE 合成、动效、脚本和工程操作的结构化计划。
- **Primitive**：Adobe、FFmpeg 或模型的底层操作，不直接暴露给 LLM。
- **Temporal Contact Sheet**：带时间码的连续多帧拼图，用于 LLM 语义筛查。
- **Diarization**：匿名区分不同说话人及其说话时间。
- **Speaker Verification**：判断两段声音是否属于同一人。
- **Speaker Identification**：将声音与已注册人物库进行匹配。
- **Face Track**：同一镜头内连续的人脸轨迹。
- **Face Cluster**：跨帧或跨镜头聚合的匿名人脸集合。
- **Active Speaker**：当前画面人物是否正在发出可闻声音。
- **NG**：不建议直接采用的技术或内容片段候选。
- **Project Drift**：Adobe 工程在计划生成后被外部修改。
- **Observation Snapshot**：绑定某个 Adobe 工程 fingerprint、宿主对象和时间的只读结构与证据集合，不等同于恢复快照。
- **Direct Structure**：Adobe 公开 DOM/API 直接返回的结构事实。
- **Geometry Evaluation**：在指定时间计算的 Comp 空间几何，必须携带方法与置信度。
- **Render Evidence**：Premiere 或 AE 自身导出的最终帧或受控诊断渲染。
- **Inference**：模型或规则对证据的解释，不是 Adobe 工程事实。
- **Unknown**：当前公开能力或实机探测无法证明的字段，禁止补猜。
- **Dependency Closure**：为解释某个 AE Layer 视觉所需保留的 parent、Matte、Adjustment、Camera、Light、Precomp、表达式和混合依赖集合。
- **Intent Contract**：版本化保存项目用途、受众、表达意图、风格、禁忌、修改范围和验收条件的用户目标契约。
- **Spatiotemporal World Snapshot**：把 Premiere 时间关系、AE 空间关系、媒体事件、影视语义和证据组织为同一工程状态下的 Canonical 图。
- **TemporalLocus**：当前编辑点的绝对、相对、层级、语义、事件和邻域位置。
- **rootDeliverableId**：本次“全片”与总体进度所依附的顶层交付物 ID。
- **ContextCompiler**：根据 Intent、任务、当前位置、关系子图、开放批注和预算生成任务相关上下文的确定性组件。
- **ContextPackage**：绑定 Snapshot、fingerprint、TemporalLocus、任务子图、多模态投影、Unknown 和查询能力的一次 Agent 输入包。
- **Annotation Anchor**：把用户批注绑定到 Snapshot、宿主时间、对象/关系候选和正式证据的不可变锚点。
- **Review Session**：固定 Intent、Context、Before/After 证据和批注状态的一次审核会话。
- **Patch**：由批注诊断生成、经权限批准、执行并通过新 Observation 验证的增量修改。
- **Compensation**：通过新操作抵消原操作效果，而不是删除历史。
- **Embedding Space**：由模型、版本、预处理和维度共同定义的向量空间。
- **Asset / 素材**：进入项目索引的视频、音频、图片或文档实体。
- **Token**：归一化后的字符、单词或标点时间单位。
- **Segment**：覆盖一个连续时间范围的句子、语音或分析区间。
- **Proposal**：AI 生成但尚未成为项目权威状态的候选修改。
- **Pending**：等待人工或权限策略处理的状态。
- **Confirmed**：已经由用户或授权策略接受的状态。
- **Locked**：不得被后续 AI 重跑覆盖的人工确认状态。
- **Revision**：实体的不可变版本。
- **Snapshot**：用于快速恢复的某个 revision watermark 状态副本。
- **Frame ID**：一次采样运行中唯一的画面证据标识。
- **Timecode**：面向用户和 Adobe 的帧率相关时间表示；内部事实仍为 PTS 和整数微秒。

## 39. 参考项目清单

### Adobe

- `AdobeDocs/uxp-premiere-pro-samples`
- `Adobe-CEP/Samples`
- `Adobe-CEP/CEP-Resources`
- Adobe `PProPanel`
- [Premiere UXP API Reference](https://developer.adobe.com/premiere-pro/uxp/ppro-reference/)
- [Premiere UXP Changelog](https://developer.adobe.com/premiere-pro/uxp/changelog/)
- [After Effects Scripts](https://helpx.adobe.com/after-effects/desktop/automate-in-after-effects/automate-animation/scripts.html)
- [After Effects aerender](https://helpx.adobe.com/after-effects/desktop/render-and-export/automate-rendering/automated-rendering-network-rendering.html)
- [After Effects Scripting Guide community index](https://ae-scripting.docsforadobe.dev/)

### Premiere 与 Agent 参考

- `leancoderkavy/premiere-pro-mcp`
- `mikechambers/adb-mcp`
- `auto-subs`
- `auto-editor`
- `octimot/StoryToolkitAI`

### After Effects Agent 参考

- `Dakkshin/after-effects-mcp`
- `Volumetenrectify/ae-motion-compiler`

### 音频与转写

- `QwenLM/Qwen3-ASR`
- `modelscope/FunASR`
- `modelscope/3D-Speaker`
- `wenet-e2e/wespeaker`
- `pyannote/pyannote-audio`
- `m-bain/whisperX`

### 视频与人物

- `opencv/opencv`
- `opencv/opencv_zoo`
- `FoundationVision/ByteTrack`
- `Junhua-Liao/Light-ASD`
- `joonson/syncnet_python`
- `TaoRuijie/TalkNet-ASD`
- `deepinsight/insightface`

### 基础设施

- FFmpeg
- [FFprobe Documentation](https://ffmpeg.org/ffprobe.html)
- ONNX Runtime
- SQLite
- Tauri
- React
- Rust
- Python

## 40. 需求追踪矩阵

| 需求域 ID | 规范章节 | 主要 Spike | 主要里程碑 |
| --- | --- | --- | --- |
| FR-ASSET | 11 | S3、S5 | M1 |
| FR-SEARCH | 12 | S5、S8 | M1 |
| FR-TRANSCRIPT | 13 | S3、S4 | M2 |
| FR-NG | 14 | S4 | M2、M3 |
| FR-VIDEO | 15 | S5 | M1、M2 |
| FR-IDENTITY | 16 | S6 | M2 |
| FR-AGENT | 17、18 | S8 | M3、M4 |
| FR-AGENT-CONTEXT | 17.6、18 | S3、S8、S9 | M0A、M0B、M3、M4 |
| FR-REVIEW | 9.6、18.5 | S9 | M3、M4、M5 |
| INT-PREMIERE | 19、30 | S1A、S1B、S3 | M0B、M3 |
| INT-AE | 20、30 | S2A、S2B | M0B、M4 |
| DATA-REVISION | 25、26、27 | S7 | M5 |
| SEC-PERMISSION | 10、28 | S7、S8 | M0A、M0B、M5 |
| NFR-RUNTIME | 21、29、31 | S1、S2 | M5 |
| ACC-V1 | 32、35 | S1 至 S9 | M0A 至 M5 |

每个实施任务和测试用例必须引用至少一个需求域 ID。M0A 与 M0B 冻结后，高风险需求继续拆分为更细的唯一 ID。

## 41. 下一步

Gate A 与 M0A-04 已完成；M0A-06 高保真关键页与 M0A-07 Fixture 设计处于评审，
M0A-08 已建立 `PRE_FREEZE` 候选契约、97 份 Fixture、真实纯函数 Policy
Kernel、Mock Adapter 和依赖受限的浏览器契约沙盒。ADR-016 已确定 Pi Agent
Core 为唯一 Agent 引擎，Pi Windows Spike 已通过但不构成生产能力。ADR-017
进一步允许 D3-D6 零 IO structural boundary 与素材 Domain/Ports/Application
纯逻辑；素材描述绑定来源 ID，Asset Context 绑定 Projection revision 与 digest，
虚拟整理提案只能引用该上下文内素材，确认必须携带审批人和匹配 digest 的审批
证据。D1-D10 自动候选证据已通过。Premiere、AE 与编辑上下文 Spike 设计
继续保留为后置轨道。当前仍不创建桌面宿主、具备外部 IO 的真实 Adapter、
Adobe 插件、数据库、真实模型服务或外部 API 接入。

下一步完成 M0A-06 Gate C 正式接受、Gate D 评审与 Tier-1 冻结，再把现有
素材 typed facade 接入素材导入/索引、Projection、Pi Agent Core 生产进程和
UI 真实状态，形成虚拟整理提案、用户确认、Journal 与 Projection 的首个垂直
切片。Adobe S1A/S1B、S2A/S2B、S3 与 S9 进入后置能力轨道；Observation
子门禁未通过时不得启动对应 Adobe Mutation。人物身份、自适应采样和 NG 模型
仍需数据集 Spike；未经评测不得写成“可靠自动识别”或“全自动剪辑”的发布承诺。
