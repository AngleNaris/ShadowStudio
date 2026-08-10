# 本地 Adobe 媒体制作 Agent 整体结构文档

> 归档状态：历史结构版本，当前结构基线为 [Agent-Media-Production-Overall-Structure-v0.2.md](../../Agent-Media-Production-Overall-Structure-v0.2.md)。v0.2 尚未重述的历史章节仍按其继承说明供追溯使用。
>
> 文档版本：0.1  
> 日期：2026-08-10  
> 当前阶段：整体结构与 UI 设计准备  
> 本阶段约束：不创建应用代码、脚手架、插件、数据库或模型服务  
> 关联需求：[Agent-Media-Production-Requirements-v0.1.md](./Agent-Media-Production-Requirements-v0.1.md)

## 1. 文档目标

本文档定义产品在正式开发前必须统一的整体结构，包括：

- 产品边界。
- 系统分层和模块职责。
- 进程与状态所有权。
- UI 信息架构和页面地图。
- UI 与领域契约的边界。
- Mock 数据和交互原型策略。
- “先画 UI，再接功能”的开发流程。
- 阶段产物、评审门槛和禁止事项。

本文档不定义具体代码实现，也不代表 Tauri、Electron、Rust、Node 或具体模型已经最终选定。

## 2. 当前阶段原则

### 2.1 当前允许完成的内容

- 产品和系统结构文档。
- UI 页面地图。
- 用户流程图。
- 低保真线框。
- 高保真视觉稿。
- 组件和状态规范。
- 可点击交互原型。
- Mock 场景和 Fixture 目录。
- 数据契约、命令、事件和错误码草案。
- Adobe 能力与降级矩阵。
- 设计评审和契约冻结记录。

### 2.2 当前禁止的内容

- 创建 React、Tauri 或 Electron 工程。
- 创建 Premiere UXP 插件。
- 创建 AE ExtendScript 或 CEP 工程。
- 接入真实 SQLite。
- 接入 FFmpeg、ASR、OCR、人脸或声纹模型。
- 连接真实 LLM API。
- 写入真实 Premiere 或 AE 工程。
- 创建真实模型下载器和安装器。
- 为了演示而在 UI 中复制后端业务规则。

### 2.3 UI-first 的正确含义

本项目采用：

```text
整体结构
→ 领域契约草案
→ UI 信息架构
→ 低保真线框
→ 高保真 UI
→ Mock 交互原型
→ 交互评审
→ 契约冻结
→ 真实功能逐模块接入
```

UI-first 不代表先画一个没有真实状态边界的空壳。UI 可以先于后端实现，但必须由真实的领域状态、权限结果、错误类型和降级路径驱动。

阶段映射：

- **M0A**：覆盖 UI-0 至 UI-6，包括整体结构、信息架构、线框、视觉系统、高保真页面、Mock 交互原型和 UI Contract 冻结；本阶段不创建真实功能代码。
- **M0B**：只在 UI Contract 冻结后开始，完成 Premiere、After Effects、时间轴和桌面宿主技术 Spike，并据此冻结 Capability Matrix。
- **真实功能接入**：M0B 结束后按第 23 节顺序逐模块替换 Mock Provider；未通过 Spike 的能力继续使用计划或标准工件降级路径。

## 3. 产品边界

### 3.1 本应用负责

- 本地素材导入、索引和组织。
- 视频、音频、图片和文档浏览。
- 自然语言搜索。
- 转写、NG、画面和人物分析结果展示。
- 用户和 AI 协同审核。
- EditPlan 和 MotionPlan 生成。
- 权限确认和副作用预览。
- 调用 Premiere 和 AE 适配器。
- 任务进度、日志、审计、冲突和有限撤销。

### 3.2 Adobe 负责

- Premiere 多轨时间线。
- 实际剪辑、转场、调色和混音。
- AE 合成、图层、关键帧和表达式编辑。
- 最终项目状态。
- 人工精剪和动效细化。

### 3.3 本应用不提供

- 自研 NLE。
- 自研多轨时间线。
- 自研关键帧编辑器。
- 自研调色和混音台。
- 用 UI 假装已经完成 Adobe 不支持的写操作。

## 4. 系统上下文

```mermaid
flowchart LR
    USER["用户"] --> UI["Desktop UI"]
    UI --> APP["Application / Orchestrator"]
    APP --> DOMAIN["Domain Kernel"]
    APP --> POLICY["Policy Gate"]
    APP --> MODELS["Local Model Providers"]
    APP --> LLM["LLM API Provider"]
    APP --> DATA["SQLite / Artifact Store"]
    APP --> PR["Premiere UXP Adapter"]
    APP --> AE["After Effects Adapter"]
    PR --> PREMIERE["Premiere Pro 2025"]
    AE --> AFTEREFFECTS["After Effects 2025"]
```

UI 只表达用户意图和展示投影状态。UI 不直接调用模型、Adobe、文件系统、数据库或云 API。

## 5. 分层架构

### 5.1 Presentation Layer

职责：

- 页面、组件和布局。
- 用户输入。
- 临时筛选和展开状态。
- ViewModel 展示。
- 命令提交。
- 领域事件和任务投影订阅。

禁止：

- 直接访问 SQLite。
- 直接访问文件系统。
- 直接调用 Adobe。
- 在组件中实现权限判断。
- 在组件中实现媒体模型和业务编排。

### 5.2 Application Layer

职责：

- Command Bus。
- Task Runner。
- Agent 会话。
- Plan Engine。
- Skill Bundle 激活。
- Policy Gate。
- Undo Coordinator。
- Provider 调度。
- 任务和外部副作用编排。

Application Layer 是唯一能够把用户意图转化为业务命令和执行计划的层。

### 5.3 Domain Layer

职责：

- Project。
- Asset。
- SearchResult。
- Transcript。
- Identity。
- Plan。
- Step。
- Execution。
- Permission。
- Journal。
- Undo。
- Conflict。
- Artifact。

Domain Layer 只定义业务实体、不可变值对象、状态机、规则和事件，不依赖 React、Tauri、Electron、Rust、Node、Python 或 Adobe SDK。

### 5.4 Ports Layer

职责：

- 定义 UI 和真实实现之间的稳定接口。
- 定义 Provider 能力。
- 定义输入、输出、错误和状态。
- 隔离运行时、宿主和第三方协议。

核心 Port：

- `ProjectProvider`
- `AssetProvider`
- `SearchProvider`
- `TranscriptProvider`
- `IdentityProvider`
- `ModelProvider`
- `LLMProvider`
- `ExecutionProvider`
- `PremiereProvider`
- `AfterEffectsProvider`
- `RenderProvider`
- `JournalStore`
- `PermissionProvider`
- `ProcessSupervisor`

### 5.5 Adapters Layer

Adapter 负责把外部协议转为领域契约：

- Local File Adapter。
- SQLite Adapter。
- LLM API Adapter。
- Python Model Worker Adapter。
- Premiere UXP Adapter。
- AE ExtendScript Adapter。
- `afterfx` Adapter。
- `aerender` Adapter。
- Mock Adapter。

Adapter 负责超时、重试、版本握手和错误归一化，但不决定产品权限和业务规则。

### 5.6 Infrastructure Layer

职责：

- Windows 桌面宿主。
- IPC。
- 进程管理。
- 本地端口和 Named Pipe。
- SQLite。
- 缓存。
- 模型文件。
- Credential Manager。
- 安装、升级和诊断。

## 6. 依赖方向

```text
UI
↓
UI Contracts
↓
Application
↓
Domain + Ports
↑
Adapters
↑
Infrastructure / Adobe / Models / Cloud
```

### 6.1 允许

- UI 依赖 UI Contracts。
- Application 依赖 Domain 和 Ports。
- Adapter 实现 Port。
- Infrastructure 创建和装配 Adapter。

### 6.2 禁止

- Domain 依赖 UI 或具体运行时。
- UI 直接依赖 Adapter。
- Model Worker 写入 Journal。
- Adobe Bridge 直接修改本地数据库。
- Adapter 反向控制 UI。
- 不同 Adapter 共享内部实现类型。
- Mock 数据结构成为 UI 的专用接口。
- 云密钥进入 Prompt、Journal 或诊断包。

## 7. 状态所有权

| 状态 | 唯一所有者 |
| --- | --- |
| 面板展开、筛选、选中项 | UI |
| 用户未提交的输入 | UI |
| Project、Asset、Identity 事实状态 | Domain Projection |
| Plan 和 Task 状态 | Orchestrator |
| 权限决定和 Grant | Policy Gate |
| Durable Journal | SQLite Journal Store |
| Materialized Projection | SQLite Projection |
| 模型缓存和推理会话 | Model Worker |
| Premiere / AE 连接状态 | 对应 Host Adapter |
| Adobe 工程最终状态 | Premiere / AE |
| 云授权租约 | Cloud Data Policy |

UI 不得通过本地状态伪造任务成功、权限通过或 Adobe 已修改。

## 8. 事件和命令结构

### 8.1 UI 动作轨迹

每个可执行 UI 动作必须能够映射为：

```text
User Intent
→ Command
→ Policy Check
→ Plan / Execution
→ Domain Events
→ Audit Entry
→ Undo Token 或不可撤销原因
```

### 8.2 Command

Command 至少包含：

- `commandId`
- `projectId`
- `actor`
- `baseRevision`
- `intent`
- `payload`
- `idempotencyKey`
- `requestedPermission`
- `createdAt`

### 8.3 Domain Event

Event 至少包含：

- `eventId`
- `eventType`
- `schemaVersion`
- `causationId`
- `correlationId`
- `projectId`
- `planId`
- `stepId`
- `actor`
- `timestamp`
- `payload`
- `result`

### 8.4 Audit Entry

Audit 至少包含：

- Actor。
- Subject。
- Command ID。
- Correlation ID。
- Before / After 摘要。
- 权限结果。
- 执行结果。
- 错误或拒绝原因。
- 是否可撤销。

## 9. 目标工程结构

当前阶段只定义目录，不创建目录或文件。

```text
/
├─ apps/
│  ├─ desktop-ui/
│  └─ desktop-host/
├─ packages/
│  ├─ domain-kernel/
│  ├─ app-core/
│  ├─ ports/
│  ├─ ui-contracts/
│  ├─ ui-components/
│  ├─ skill-registry/
│  ├─ plan-schema/
│  ├─ persistence-sqlite/
│  └─ adapters/
│     ├─ filesystem/
│     ├─ llm/
│     ├─ model-worker/
│     ├─ premiere/
│     ├─ after-effects/
│     └─ render/
├─ workers/
│  └─ python-model/
├─ bridges/
│  ├─ premiere-uxp/
│  └─ ae-extendscript/
├─ fixtures/
│  ├─ projects/
│  ├─ assets/
│  ├─ search/
│  ├─ transcripts/
│  ├─ identities/
│  ├─ plans/
│  ├─ permissions/
│  ├─ executions/
│  └─ errors/
├─ tests/
│  ├─ contract/
│  ├─ integration/
│  ├─ e2e/
│  └─ visual/
└─ docs/
   ├─ requirements/
   ├─ architecture/
   ├─ ui/
   ├─ contracts/
   └─ verification/
```

## 10. UI 总体布局

### 10.1 布局基线

目标桌面尺寸：

- 主要设计稿：1440x900。
- 最低验证尺寸：1366x768。
- V1 不考虑移动端。

主工作区：

| 区域 | 初始尺寸 | 作用 |
| --- | --- | --- |
| 顶部工具栏 | 40 px | 项目、搜索、权限、撤销、任务摘要 |
| 左侧资源树 | 220 px | 项目、素材、人物、计划、审核 |
| 中央工作区 | 自适应 | 浏览、搜索、预览、计划和审计 |
| 右侧检查器 | 320 px | 当前对象详情、证据和历史 |
| 底部任务抽屉 | 220 px，可折叠 | 任务、日志、权限请求和错误 |
| 底部状态栏 | 24 px | 索引、缓存、Adobe 和模型状态 |

所有尺寸是首轮设计基线，可以在视觉评审中调整。

### 10.2 视觉原则

- 所有界面元素使用直角，`border-radius: 0`。
- 紧凑、高密度、可扫描。
- 深灰、黑和白作为基础色。
- 蓝或青表达选中和可执行。
- 琥珀表达等待确认或风险。
- 红色表达失败和破坏性操作。
- 使用细分割线和层级对比，不使用浮动装饰卡片。
- 禁止营销式大标题和大面积空白。
- 禁止用颜色作为唯一状态表达。

## 11. UI 页面地图

```mermaid
flowchart TD
    ONBOARD["首次启动"] --> PROJECT["项目工作区"]
    PROJECT --> LIBRARY["素材库"]
    PROJECT --> SEARCH["搜索"]
    PROJECT --> PEOPLE["人物与声纹"]
    PROJECT --> QUALITY["NG 与质量"]
    PROJECT --> PLANS["AI 计划"]
    PROJECT --> REVIEW["审核"]
    PROJECT --> EXECUTION["执行"]
    PROJECT --> AUDIT["审计"]
    PROJECT --> SETTINGS["设置与诊断"]
```

### 11.1 页面清单

```text
/onboarding
/project/:projectId/overview
/project/:projectId/assets
/project/:projectId/assets/:assetId
/project/:projectId/search
/project/:projectId/people
/project/:projectId/quality
/project/:projectId/plans
/project/:projectId/plans/:planId
/project/:projectId/review
/project/:projectId/execution
/project/:projectId/execution/:taskId
/project/:projectId/audit
/settings/general
/settings/paths
/settings/indexing
/settings/models
/settings/llm
/settings/adobe
/settings/permissions
/settings/diagnostics
```

这些路径用于表达页面层级，不代表已经选定路由框架。

## 12. 左侧资源树

### 12.1 项目

- 当前项目。
- 素材目录。
- 虚拟集合。
- 最近访问。
- 收藏。

### 12.2 素材库

- 全部素材。
- 视频。
- 音频。
- 图片。
- 文档。
- 未分析。
- 待审核。
- NG 候选。
- 重复素材。
- 离线素材。

### 12.3 人物

- 已命名人物。
- 匿名声纹簇。
- 匿名人脸簇。
- Active Speaker 待审核。
- Unknown。

### 12.4 AI 工作

- 计划。
- 审核。
- 执行。
- 冲突。
- 审计。

### 12.5 系统

- 模型。
- Adobe 连接。
- 权限。
- 缓存。
- 诊断。

V1 不显示团队审核和团队成员入口。

## 13. 中央工作区视图

### 13.1 素材列表

可选列：

- 缩略图。
- 名称。
- 类型。
- 时长。
- 分辨率。
- 帧率。
- 文件大小。
- 转写状态。
- 人物。
- 声纹。
- NG。
- 标签。
- 最后修改。

### 13.2 缩略图网格

- 视频显示缩略图、时长和关键状态。
- 音频显示波形缩略和时长。
- 图片显示原始比例缩略图。
- 文档显示类型、页数和命中页。
- 支持多选和批量加入集合或计划。

### 13.3 素材预览

- 视频和音频播放。
- 进度拖动。
- 时间码输入。
- 逐帧查看。
- J/K/L 预览控制。
- 单行事件标尺。
- 文稿、NG、截图和人物标记。

事件标尺不是剪辑时间线，不显示轨道、片段修剪、转场或关键帧。

### 13.4 搜索结果

- 按相关性显示素材和片段。
- 每项显示命中原因。
- 显示时间码、页码或文本范围。
- 显示证据和来源 revision。
- 支持加入集合、加入计划和在 Premiere 中打开。

### 13.5 人物视图

- 匿名声纹簇。
- 匿名人脸簇。
- 人物实体。
- 代表样本。
- 出现次数。
- 说话片段。
- 画外音。
- 置信度。
- 合并、拆分、命名、取消关联。

UI 必须避免“系统已经实名识别”的暗示。

### 13.6 NG 与质量视图

- 技术 NG。
- 语音 NG。
- 文稿偏离。
- 画面质量。
- 音画同步。
- 已确认。
- 已忽略。
- 待复核。

所有 NG 都使用“候选”措辞。

### 13.7 计划视图

计划不使用自由画布，也不模拟时间线。

计划以阶段列表呈现：

```text
输入
→ 分析
→ 建议
→ 权限
→ 执行
→ 产物
```

每个步骤显示：

- 输入。
- 输出。
- 证据。
- 风险。
- 权限。
- 副作用。
- 可撤销性。
- 状态。

### 13.8 审计视图

使用紧凑表格显示：

- 时间。
- Actor。
- 动作。
- 对象。
- AI / 人工 / 系统 / Adobe 来源。
- 前后差异。
- 结果。
- 计划和任务。
- 可撤销性。

## 14. 右侧检查器

### 14.1 素材检查器

标签页：

- 概览。
- 技术信息。
- 文稿。
- NG。
- 人物。
- 截图。
- 关系。
- 历史。

### 14.2 计划检查器

- 目标。
- 输入素材。
- AI 解释。
- 证据。
- 风险。
- 权限需求。
- 副作用。
- Diff。
- 版本。
- 批准或驳回。

### 14.3 任务检查器

- 当前状态。
- 当前步骤。
- 日志摘要。
- Adapter。
- Adobe 状态。
- 重试。
- 取消。
- 补偿。
- 产物。

### 14.4 审计检查器

- Before / After。
- Command。
- Event。
- Actor。
- Revision。
- Plan Hash。
- Evidence。
- Undo Token。

## 15. 底部任务抽屉

### 15.1 任务分组

- 排队。
- 准备。
- 运行。
- 等待权限。
- 暂停。
- 取消中。
- 部分完成。
- 失败。
- 需要恢复。
- 完成。

### 15.2 任务操作

- 暂停。
- 继续。
- 取消。
- 重试。
- 打开日志。
- 打开产物。
- 撤销。
- 查看不可撤销原因。

### 15.3 权限请求

权限请求必须显示：

- 动作。
- 目标。
- 影响范围。
- 本地或 Adobe 副作用。
- 是否上传云端。
- 预计发送数据。
- 是否可撤销。
- 授权有效期。

## 16. 首次启动

首次启动只做配置和能力检测，不显示营销页。

步骤：

1. 选择项目目录。
2. 检测 Premiere 和 After Effects。
3. 选择索引和缓存路径。
4. 检测 CPU、GPU 和磁盘。
5. 选择或跳过本地模型。
6. 显示模型许可证。
7. 配置 LLM API 或保持未配置。
8. 云数据权限保持禁用。
9. 选择执行权限。
10. 选择是否启用人物身份分析。
11. 建立初始索引或稍后开始。

## 17. UI 状态体系

### 17.1 通用状态

```text
idle
loading
ready
empty
partial
disabled
permission_required
offline
failed
recovering
```

### 17.2 Proposal 状态

```text
proposed
pending
confirmed
locked
rejected
superseded
```

### 17.3 Task 状态

```text
queued
preparing
running
permission_required
cancel_requested
cancelled
partial
failed
recovery_required
succeeded
```

### 17.4 Adobe 状态

```text
unavailable
detected
connecting
ready_readonly
ready_write
version_unsupported
disconnected
project_drift
recovery_required
```

### 17.5 必须设计的异常状态

- 项目路径不存在。
- 素材已移动。
- 素材格式不支持。
- 文档带密码。
- 缓存空间不足。
- GPU 不可用。
- 模型未安装。
- LLM 未配置。
- LLM 超时。
- 禁云策略阻断。
- Premiere 未安装。
- AE 版本不兼容。
- Adobe Bridge 断开。
- Project Drift。
- 任务部分成功。
- 撤销已过期。
- 外部副作用不可撤销。
- 人物结论不确定。
- AI 和人工冲突。

## 18. UI 契约

### 18.1 UI 不读取领域内部对象

UI 只读取面向展示的 ViewModel。

例如：

- `ProjectSummaryView`
- `AssetListItemView`
- `AssetInspectorView`
- `SearchResultView`
- `TranscriptView`
- `IdentityClusterView`
- `PlanDetailView`
- `ExecutionTaskView`
- `PermissionRequestView`
- `AuditEntryView`

### 18.2 UI 只发送意图命令

例如：

- `OpenProject`
- `ImportFolder`
- `RunSearch`
- `CreateCollection`
- `RequestTranscript`
- `ReviewNgCandidate`
- `MergeIdentityClusters`
- `CreateEditPlan`
- `ApprovePlan`
- `ExecutePlan`
- `CancelTask`
- `RequestUndo`

UI 不发送 FFmpeg 参数、SQL、Adobe primitive 或模型底层参数。

### 18.3 错误契约

每个错误至少包含：

- `code`
- `message`
- `category`
- `retryable`
- `userAction`
- `detailsRef`
- `correlationId`

UI 根据错误契约展示，不根据异常字符串猜测。

## 19. Mock 架构

### 19.1 Mock 原则

- Mock 实现与真实 Provider 相同的 Port。
- UI 不知道当前使用 Mock 还是真实实现。
- Mock 数据必须固定、可复现和版本化。
- 禁止使用无法重现的随机 ID、随机延迟和随机错误。
- Mock 可以注入预先定义的延迟和失败场景。
- Mock 不实现真实业务规则和权限算法。

### 19.2 Fixture 结构

```text
fixtures/
├─ happy-path/
├─ empty/
├─ loading/
├─ permission-denied/
├─ cloud-blocked/
├─ unsupported-media/
├─ low-confidence/
├─ identity-conflict/
├─ project-drift/
├─ task-partial/
├─ cancel-and-recover/
├─ undo-expired/
└─ adobe-unavailable/
```

### 19.3 Fixture 要求

每个 Fixture 必须包含：

- 场景说明。
- 输入命令。
- 初始状态。
- 事件序列。
- 最终 ViewModel。
- 错误码。
- 权限结果。
- Audit Entry。
- Undo 或不可撤销原因。

### 19.4 UI 能力标识

UI 原型评审时，每个可点击动作必须标记为：

```text
MOCKED
CONTRACT_DEFINED
TECHNICALLY_VERIFIED
DISABLED
```

视觉稿可以不直接显示这些文字，但设计评审文档必须记录。

## 20. 核心 Mock 场景

### 20.1 导入素材

- 空项目。
- 扫描中。
- 部分格式失败。
- 外接盘离线。
- 缓存不足。
- 用户取消。

### 20.2 搜索

- 正常结果。
- 无结果。
- 仅文本降级。
- 本地模型缺失。
- LLM 未配置。
- 搜索结果 revision 过期。

### 20.3 人物

- 匿名声纹簇。
- 匿名人脸簇。
- 高置信度建议。
- 多个接近候选。
- 画外音。
- 多人重叠。
- 人工合并。
- AI 与人工冲突。

### 20.4 Premiere

- UXP Ready。
- Read-only。
- 版本不支持。
- Project Drift。
- 执行部分成功。
- 重试命中幂等。
- 降级输出 EDL/XML。

### 20.5 After Effects

- 创建 Agent Comp。
- 脚本待确认。
- Script Validation 失败。
- `afterfx` 超时。
- `aerender` 取消。
- 产物生成但日志有警告。

### 20.6 撤销

- 本地操作可撤销。
- Adobe Agent 对象可补偿。
- 用户对象只能 ASK。
- Snapshot 可恢复。
- Undo Token 过期。
- 隐私删除不可撤销。

## 21. 核心用户流程

### 21.1 素材导入

```mermaid
flowchart LR
    A["选择目录"] --> B["扫描预览"]
    B --> C["确认索引范围"]
    C --> D["建立索引"]
    D --> E["显示成功与失败"]
    E --> F["进入素材库"]
```

### 21.2 搜索到计划

```mermaid
flowchart LR
    A["自然语言查询"] --> B["候选结果"]
    B --> C["查看证据"]
    C --> D["加入集合或计划"]
    D --> E["生成 EditPlan / MotionPlan"]
    E --> F["影响与权限预览"]
```

### 21.3 计划到执行

```mermaid
flowchart LR
    A["计划草稿"] --> B["校验"]
    B --> C["权限决策"]
    C --> D{"Adobe 能力可用"}
    D -->|是| E["受控执行"]
    D -->|否| F["导出标准工件"]
    E --> G["Journal 与产物"]
    F --> G
```

### 21.4 人物审核

```mermaid
flowchart LR
    A["匿名簇"] --> B["查看声音与人脸证据"]
    B --> C{"置信度"}
    C -->|高| D["接受建议"]
    C -->|中| E["人工选择候选"]
    C -->|低| F["保持 Unknown"]
    D --> G["Confirmed / Locked"]
    E --> G
```

## 22. UI-first 开发流程

### UI-0 整体结构

产物：

- 整体结构文档。
- 产品边界。
- 模块图。
- 页面地图。
- 状态所有权。
- UI-first Gate。

退出条件：

- 不存在“UI 直接调用后端或 Adobe”的结构。
- 产品和 Adobe 边界清楚。
- 当前阶段无代码产物。

### UI-1 信息架构

产物：

- 页面地图。
- 导航树。
- 主工作区结构。
- 核心流程。
- 状态清单。

退出条件：

- V1 所有核心任务都能映射到页面和入口。
- 不出现自研 NLE 或 AE 编辑器。
- 权限和云数据是两个独立入口。

### UI-2 低保真线框

先设计：

1. 主素材工作区。
2. 搜索结果。
3. 素材检查器。
4. AI 计划。
5. 权限确认。
6. 任务执行。
7. 人物审核。
8. 审计和撤销。
9. 首次启动。
10. 设置和诊断。

退出条件：

- 主流程不依赖颜色也能理解。
- 高风险动作有明确确认点。
- 所有页面都有空、错、加载和降级位置。

### UI-3 视觉系统

产物：

- 色彩 Token。
- 字体和字号。
- 间距。
- 分割线。
- 图标。
- 表格。
- 输入控件。
- 状态徽标。
- Tooltip。
- 焦点、Hover、Pressed、Disabled。

退出条件：

- 所有圆角为 0。
- 常见桌面尺寸无重叠和截断。
- 高密度但仍可扫描。
- AI、人工、系统、Adobe 来源可区分。

### UI-4 高保真页面

必须完成：

- 素材库。
- 搜索。
- 预览工作台。
- 人物与声纹。
- NG 与质量。
- 计划。
- 执行。
- 审计。
- 设置。
- 首次启动。

退出条件：

- 所有关键状态都有视觉稿。
- 不只展示成功场景。
- 所有按钮有真实 Command 对应。

### UI-5 Mock 交互原型

产物：

- 可点击原型。
- Fixture Catalog。
- Mock Event Sequence。
- 任务进度和错误注入。
- 权限和撤销演示。

退出条件：

- 关键用户流程可以完整走通。
- Mock Fixture 通过契约 Schema 校验。
- 无阻断级交互问题。
- 原型不会暗示不存在的 Adobe 能力。

### UI-6 契约冻结

冻结：

- ViewModel。
- Command。
- Event。
- Error。
- Permission Decision。
- Task State。
- Adobe Capability。
- Plan Schema。
- Audit。
- Undo。

退出条件：

- 所有高风险字段都有版本号。
- UI 不依赖 Mock 专用字段。
- 真实 Provider 可以在不改 UI 语义的情况下替换 Mock。

## 23. 真实功能接入顺序

契约冻结后才进入功能实现。

推荐顺序：

1. Desktop Host 和基础 IPC。
2. Project、Settings 和 Permission。
3. Journal、Task 和 Audit。
4. 本地文件、SQLite 和素材索引。
5. 搜索和素材浏览。
6. ASR、时间轴和 NG。
7. 人物、声纹和 Active Speaker。
8. Premiere Adapter。
9. After Effects Adapter。
10. LLM Provider 和 Agent Planning。
11. Undo、Compensation 和 Project Drift。
12. 安装、升级、诊断和发布。

每接入一个模块：

```text
Mock Contract Test
→ Real Adapter Contract Test
→ Integration Test
→ UI Fixture Replay
→ E2E
→ Visual Regression
```

## 24. Phase Gate

### Gate A 结构通过

- 产品边界清晰。
- 层级和依赖方向清晰。
- 状态所有权唯一。
- 不写实际代码。

### Gate B 信息架构通过

- 页面地图完整。
- 核心流程可达。
- 权限、错误和降级有入口。

### Gate C UI 原型通过

- 主流程可完整操作。
- 非 Happy Path 覆盖。
- 无阻断级问题。
- 不虚构 Adobe 能力。

### Gate D 契约冻结

- Command、Event、ViewModel、Error 和 Permission 已版本化。
- Fixture 通过 Schema。
- Mock 和 Real Adapter 的替换边界清楚。

### Gate E 功能接入

- 每个真实 Adapter 通过 Contract Test。
- 权限和 Journal 证据完整。
- 失败、取消和恢复可验证。

### Gate F 发布

- Adobe、时间轴、权限、幂等、禁云和 Journal 达到需求文档的 Go 条件。

## 25. UI 评审检查清单

### 产品边界

- [ ] 是否出现了多轨时间线、轨道、剪切工具或关键帧编辑暗示。
- [ ] 所有实际编辑动作是否明确写为“发送到 Premiere”或“发送到 AE”。
- [ ] Contact Sheet 是否被正确描述为采样证据，而不是完整视频理解。
- [ ] 人物身份是否保留 Unknown 和人工复核。

### 状态

- [ ] 是否覆盖加载、空、失败、部分成功和恢复。
- [ ] 是否覆盖 Adobe 未安装、断桥、版本不兼容和 Project Drift。
- [ ] 是否覆盖 LLM 未配置、模型缺失、禁云和权限拒绝。
- [ ] 是否覆盖取消中、撤销过期和不可撤销。

### 权限

- [ ] 执行权限和云数据权限是否分开。
- [ ] 高风险动作是否显示目标和副作用。
- [ ] 完全访问是否仍对脚本、删除和覆盖使用 ASK。
- [ ] UI 是否只展示 Policy 结果，而不自己决定权限。

### 可追溯性

- [ ] 每个 AI 建议是否有证据、置信度和来源。
- [ ] 每个执行动作是否有 Plan、Step 和 Correlation ID。
- [ ] 每个可撤销动作是否显示 Undo Token 或不可撤销原因。
- [ ] 每个错误是否有错误码和下一步。

### 视觉

- [ ] 所有圆角是否为 0。
- [ ] 是否避免卡片套卡片。
- [ ] 是否避免大面积装饰和营销式留白。
- [ ] 1366x768 是否无重叠和截断。
- [ ] 键盘焦点和高对比状态是否完整。

## 26. UI-first 风险与控制

| 风险 | 控制方式 |
| --- | --- |
| UI 暗示不存在的 Adobe 能力 | Capability 状态和降级工件必须进入原型 |
| Mock 漂移 | Fixture 使用正式契约并进行 Schema 校验 |
| UI 写入业务规则 | UI 只发送 Command，Policy 和 Domain 统一处理 |
| 只设计 Happy Path | 原型验收要求非 Happy Path 全覆盖 |
| 把事件标尺做成隐性时间线 | 禁止轨道、修剪、转场和关键帧控件 |
| 权限混淆 | 执行权限和云权限分区显示 |
| 撤销承诺过强 | UI 显示补偿、快照、过期和不可撤销 |
| 人物误识别 | 匿名、Unknown、置信度和人工锁定 |
| 后续真实接入重写 UI | Mock 和 Real Adapter 实现同一 Port |

## 27. 当前阶段交付物

当前阶段需要完成：

1. 本整体结构文档。
2. 已有完整需求文档。
3. UI 页面地图。
4. UI 状态矩阵。
5. 下一阶段的线框图清单。
6. Mock 场景清单。
7. 契约冻结清单。

当前阶段不交付：

- 代码。
- 运行程序。
- Adobe 插件。
- 数据库。
- 模型。
- API 调用。

## 28. 下一阶段

下一阶段进入 **UI-1 和 UI-2**：

1. 冻结页面地图和导航。
2. 绘制主工作区低保真线框。
3. 绘制素材库、搜索、计划、人物、执行和审计流程。
4. 为每个页面补齐空、错、加载、权限和降级状态。
5. 评审通过后进入高保真视觉系统。

以上工作属于 M0A。在 UI-6 契约冻结之前，不开始 M0B 技术 Spike 或任何真实功能开发；M0B 通过后才进入第 23 节的真实功能接入。
