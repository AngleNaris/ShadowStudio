# M0A-02 信息架构与可扩展布局规范

> 文档版本：0.7
> 日期：2026-08-12
> 工作包：M0A-02
> 状态：`READY_FOR_REVIEW`
> 前置证据：[EV-GATE-A-001](../verification/EV-GATE-A-001.md)
> 范围依据：[V1 范围基线](../product/V1-Scope-Baseline-v0.1.md)
> 修订记录：0.8 接受 CR-2026-001，加入 Context/TemporalLocus 显示与 Review Annotation/Patch 工作区；保留 0.7 的 ShadowEncoder 运行时设计系统、播放、项目树、证据细轨与 Composer 交互契约。

## 1. 目标

本规范定义 ShadowStudio 完整 V1 的页面入口、应用壳、媒体工作区、Agent 面板、状态槽位和扩展方式，为 M0A-04 低保真 UI 提供直接输入。

它不定义桌面壳、后端实现、数据库、Adobe API 或模型实现，也不把低保真动作解释为已具备真实能力。

## 2. 信息架构原则

1. Adobe 是编辑事实来源；中央工作区不模拟多轨时间线或 AE 关键帧编辑器。
2. 完整 V1 页面一次纳入导航，功能按 M1 至 M5 分阶段接入。
3. 全局任务、权限、能力与系统状态使用稳定槽位，不由业务页面各自复制。
4. UI 只提交 Command、消费 ViewModel 和 Capability Decision。
5. 新功能通过注册表扩展，不修改应用壳结构。
6. 所有可执行动作都必须能声明 `commandId` 与 `capabilityId`。
7. 每个主要视图都必须容纳加载、空、错误、离线、权限、降级、部分成功和恢复状态。
8. 素材库复用 Premiere Project Panel 的专业工作流心智，但只维护虚拟素材箱，不复制 Adobe 品牌资产，也不把 UI 组织解释为文件或 Premiere Bin 写入。

## 3. 应用壳

### 3.1 桌面基线

| 区域 | 初始尺寸 | 可调范围 | 可折叠 | 职责 |
| --- | --- | --- | --- | --- |
| 菜单栏 | 40 px 高 | 固定 | 否 | ShadowStudio、项目、文件、设置、窗口、帮助与窗口控制 |
| Agent 面板 | 280 px 宽 | 260–480 px 拖拽 | 否（始终可见） | 仅此处包含 3 个标签：会话 / 任务 / 对话历史 |
| 项目文件夹面板 | 210 px 宽 | 200–420 px 拖拽 | 否（始终可见） | 项目文件夹树、智能集合、限高文件子树、新建虚拟文件夹 |
| 主区域上带 | 自适应 | 元数据宽度 220–520 px 拖拽 | 元数据可折叠 | 源监视器 + 元数据 / 素材摘要 |
| 主区域下带 | 素材画布高度 390 px | 140–520 px 拖拽 | 否 | 横跨主区域全宽的素材画布 |
| 状态栏 | 24 px 高 | 固定 | 否 | 素材与索引、Adobe、云数据、任务进度（点击打开 Agent › 任务） |

设计画布为 1440x900，最低验证尺寸为 1366x768，补充验证 1920x1080。V1 不设计移动端。

### 3.2 布局规则

- 顶部只允许一排菜单，不创建第二排全局 Tabs。人物、NG 与质量、AI 计划、审计等视图从项目菜单进入。
- Agent 与项目文件夹始终可见，宽度通过拖拽分隔条调整；只有 Agent 内部使用会话 / 任务 / 对话历史三个 Tabs。
- 主区域分为上下两带：上带 = 源监视器 | 元数据，下带 = 全宽素材画布；两带之间的水平分隔条调整素材画布高度。
- 元数据面板可折叠，折叠后源监视器使用新增宽度，且不改变当前选择。
- 布局预设（整理 / 分析 / 审核）与恢复默认；Agent、项目文件夹、元数据宽度和素材画布高度自动记忆到本地存储。
- 主区域内部滚动，不允许内容把应用壳撑出视口。
- 新页面不得在应用壳外再创建第二套全局导航、搜索入口、任务中心或权限中心。
- 人物、质量、NG、离线、视频、音频、图片等筛选只存在于素材画布工具栏。
- 所有固定格式控件使用稳定尺寸，状态文字变化不得推动菜单栏或素材画布跳动。

### 3.3 常驻面板语义

- 项目文件夹复用 Premiere Project Panel 的组织心智，但只维护 ShadowStudio 虚拟结构，不复制 Adobe 品牌资产，也不移动、重命名源文件或写入 Premiere Bin。
- 源监视器提供单行播放与源工具图标、时间码、J/K/L 证据区间跳转与单行胶片条；胶片条只展示源素材和证据区间，不出现轨道、修剪、转场或关键帧。
- Agent 是主要操作入口：会话是唯一自然语言查询入口并承载即时权限与审核反馈；任务显示执行进度；对话历史只负责恢复本地会话。
- 素材画布是素材筛选与组织的唯一工作面：默认 Freeform，可自由拖动素材，也可根据当前条件自动排列，并提供 Icon / List 辅助视图。
- 权限确认只存在一个收口：会话卡片或计划 / 审核动作触发 → 统一权限弹窗 → 批准后开始执行。

## 4. 注册式扩展模型

应用启动时由组合根收集注册项。注册表表达 UI 结构，不承载业务规则。

### 4.1 NavigationRegistry

```ts
type NavigationRegistration = {
  navId: string
  groupId: "PROJECT" | "ANALYSIS" | "AGENT" | "SYSTEM"
  labelKey: string
  iconId: string
  order: number
  routePattern: string
  viewId: string
  badgeSlot?: string
}
```

### 4.2 WorkspaceViewRegistry

```ts
type WorkspaceViewRegistration = {
  viewId: string
  routePattern: string
  requiredViewModel: string
  commandIds: string[]
  capabilityIds: string[]
  inspectorContext: string
  inspectorTabs: string[]
  statusSlots: string[]
  supportedStates: string[]
}
```

### 4.3 InspectorTabRegistry

```ts
type InspectorTabRegistration = {
  tabId: string
  context: string
  labelKey: string
  order: number
  requiredViewModel: string
  capabilityId?: string
}
```

### 4.4 注册规则

- `navId`、`viewId` 和 `tabId` 全局唯一。
- 工作区可以没有导航入口，例如详情视图，但必须有 route 和返回路径。
- 注册项只能声明 Command、Capability 和 ViewModel ID，不能内嵌权限算法。
- 未解析的 ViewModel 显示契约错误状态，不能回退读取领域对象。
- 未知 `capabilityId` 默认禁用，显示 Registry 返回的原因。
- 扩展模块卸载后，壳保留项目、任务、权限和诊断入口。

### 4.5 LayoutPresetRegistry

```ts
type LayoutPreset = {
  presetId: "organize" | "analyze" | "review" | "default"
  labelKey: string
  agentWidth: number
  binWidth: number
  metadataWidth: number
  canvasHeight: number
}
```

- 预设只声明面板尺寸，不承载业务规则；用户拖拽后的尺寸以自定义值覆盖并记忆到本地存储。
- 元数据宽度只影响上带；下方素材画布始终横跨主区域全宽。各列宽度约束（260–480 / 200–420 / 220–520）和画布高度约束（140–520）由壳强制。

## 5. 页面地图

```mermaid
flowchart TD
    START["首次启动"] --> LIB["媒体管理器"]
    LIB --> PEOPLE["人物"]
    LIB --> QUALITY["NG 与质量"]
    LIB --> PLAN["AI 计划"]
    PLAN --> REVIEW["审核与权限"]
    PEOPLE --> REVIEW
    QUALITY --> REVIEW
    REVIEW --> EXEC["执行"]
    EXEC --> REVIEWPATCH["写后审核 / 批注 / Patch"]
    REVIEWPATCH --> EXEC
    EXEC --> AUDIT["审计"]
    LIB --> SETTINGS["设置"]
    EXEC --> SETTINGS
    LIB -. 常驻 .-> AGENT["Agent：会话 / 任务 / 对话历史"]
    LIB -. 常驻 .-> BIN["项目文件夹 / 智能集合"]
```

Agent 与项目文件夹为常驻面板。媒体管理器默认落在“上方源监视器 + 元数据、下方全宽素材画布”的布局，其他工作区从项目菜单进入；应用壳不存在全局标签条。

### 5.1 路由层级

```text
/onboarding
/project/:projectId/assets
/project/:projectId/people
/project/:projectId/quality
/project/:projectId/plans
/project/:projectId/plans/:planId
/project/:projectId/review
/project/:projectId/review/:reviewSessionId
/project/:projectId/execution
/project/:projectId/execution/:taskId
/project/:projectId/audit
/settings/general
/settings/permissions
/settings/cache
```

路径只表示页面层级，不冻结前端路由库。项目文件夹与 Agent 为全局常驻面板，不参与页面路由。

## 6. 菜单与 Agent 导航

| 入口 | 所在位置 | Badge 槽位 | 默认工作区 |
| --- | --- | --- | --- |
| 项目素材（默认） | 项目菜单 / 项目根文件夹 | 待审核、运行任务 | `asset.library` |
| 人物 | 项目菜单 | 待审核、Unknown | `identity.people` |
| NG 与质量 | 项目菜单 | 待复核 | `quality.candidates` |
| AI 计划 | 项目菜单 | 草稿、待批准 | `plan.list` |
| 写后审核 | 项目菜单 / 执行结果入口 | 开放批注、待验证 Patch | `review.patch` |
| 设置 | 设置菜单 | Adobe、磁盘警告 | `settings.general` |
| Agent · 会话 | Agent 面板标签 | — | 会话 |
| Agent · 任务 | Agent 面板标签 / 菜单 | 运行、部分、恢复 | 任务 |
| Agent · 对话历史 | Agent 面板标签 | — | 本地历史会话 |
| 审计 | 项目菜单 / 任务结果入口 | 可撤销、冲突 | `audit.log` |
| 首次启动引导 | 帮助菜单 | 未完成步骤 | `onboarding.setup` |
| 项目文件夹 | 常驻面板 | — | 不参与视图切换 |

自然语言搜索不占独立页面：查询入口在 Agent · 会话，结果以证据卡片呈现，可一键把素材画布切换为结果集。权限和即时审核在会话或计划动作中确认，执行进度统一进入 Agent · 任务。

## 7. 工作区规格

| View ID | 主要内容 | 关键选择 | 检查器上下文 |
| --- | --- | --- | --- |
| `asset.library` | 源监视器 + 元数据 + 全宽素材画布（Freeform / Icon / List、筛选、排序、结果集） | Asset | Asset |
| `identity.people` | 匿名簇、人物、声音、人脸与 Active Speaker | IdentityCluster | Identity |
| `quality.candidates` | 技术、语音、文稿、画面和同步候选 | NgCandidate | Quality |
| `plan.list` | 阶段列表、风险、权限、副作用和版本 | Plan / Step | Plan |
| `review.patch` | 正式证据播放器、TemporalLocus、邻域证据、Annotation Overlay、问题列表和 Patch Diff | Annotation / Patch / Evidence | Review / Context |
| `execution.tasks` | Task 状态、步骤、产物、回读与恢复 | Task / Step | Task |
| `audit.log` | 来源、操作、结果与 Undo（项目菜单可达） | AuditEntry | Audit |
| `settings.general` | 常规、权限、缓存与隐私 | SettingSection | System |
| `onboarding.setup` | 首次配置、探测、权限和初始索引 | SetupStep | Setup |

常驻面板规格：

| 面板 | 内容 | 交互 |
| --- | --- | --- |
| Agent · 会话 | 消息流、搜索结果卡片、计划卡片、权限卡片、审核汇总、渐进式 Composer | 输入发送、单一配置入口、卡片内动作 |
| Agent · 任务 | 当前任务进度、执行步骤、已完成任务、审计入口 | 状态栏任务段点击直达 |
| Agent · 对话历史 | 自动生成的本地会话标题 | 点击标题恢复到会话 |
| 项目文件夹 | 目录 / 文件搜索、项目文件夹、智能集合、116 px 限高文件子树 | 搜索过滤、树键盘导航、文件选择、目录或文件拖入当前画布 |
| 源监视器 | 当前媒体、无轨道底色的细证据条、几何居中的 J/K/L 传输、分列两侧的代理 / 入出点 / 标记 / 注释 | 素材选择联动、点击 / 拖动 / 键盘拨放、区间与标记跳转 |
| 元数据 | 文件信息、素材摘要、AI 摘要、证据用途与片段时长 | 点击区间跳转源监视器 |
| 素材画布 | 独立画布成员、筛选、类型、排序、Freeform / Icon / List | 树到画布拖放、自由排列或自动排列 |

### 7.1 素材与搜索

- 项目文件夹采用 Premiere Project Panel 心智：第二列顶部搜索真实过滤目录和文件，右侧保留新建虚拟文件夹；目录与文件可拖入当前画布，每个展开文件夹的文件子树最大高度为 116 px 并独立滚动，滚动条视觉遵循全局统一规范。它只改变 ShadowStudio 的组织与查询视图，不移动或重命名源文件，也不代表已经写入 Premiere Bin。
- 素材画布支持 List、Icon 和 Freeform 三视图，并提供多个画布标签、每画布独立素材成员与位置、当前画布搜索、人物 / 质量 / NG / 离线筛选、媒体类型、排序和缩略图尺寸；重复拖入保持幂等，不显示重复项目标题或路径历史按钮。
- Freeform 为默认视图。用户可框选、Shift 多选、成组拖动素材，以抓手 / 空格 / 中键平移并使用滚轮或按钮缩放；自动排列按当前筛选与排序重新布局，但不改变源文件和虚拟文件夹归属。
- 全局自然语言搜索在 Agent · 会话发起；结果卡片展示命中原因、范围、证据、置信度和 `sourceRevisionId`，可一键在素材画布显示全部结果。
- 源监视器使用单行图标工具条：上一段 / 播放 / 下一段三键始终保持容器几何居中，当前时间码、代理和入点位于左侧，出点、标记、注释和总时长位于右侧。J/K/L、胶片条和元数据证据行都定位到识别区间起点；胶片条用低高度细条表达区间，同一种证据类型固定在同一垂直位置，不提供轨道编辑语义。元数据证据列表以“片段用于什么”为主文案，以片段时长为右侧辅助信息，完整时间码和置信度保留为悬浮信息。
- Agent Composer 主表面只显示输入框、附件、单一配置摘要与发送；模型、思维强度和执行权限通过同一个配置面板渐进展开，不同时平铺多个选择框。

### 7.2 人物与质量

- 匿名声纹簇、人脸簇和人物实体分开展示。
- Unknown 是正常结果，不使用“已实名识别”措辞。
- NG 始终称为“候选”，人工可确认、忽略或保持待复核。
- 人工 `LOCKED` 与 AI `PROPOSED` 使用文字和来源标记区分。

### 7.3 计划、审核与执行

- 计划使用“输入 → 分析 → 建议 → 权限 → 执行 → 产物”的阶段列表。
- 计划提案、权限请求与冲突通过会话卡片、计划详情或对应审核动作进入；最终统一由权限弹窗确认动作、目标、本地 / Adobe 副作用、云发送范围、可撤销性和有效期。
- 执行显示任务状态机、当前环节、错误码、产物和恢复动作，不使用底层适配器术语。
- 具体 Adobe 能力不可用时显示标准工件降级，不隐藏风险。
- Agent 在首次计划前通过会话卡片询问项目用途、受众、表达意图、风格、禁忌、修改范围和验收条件；已确认内容形成可检查的 Intent 摘要，不把用户困在长表单。
- Plan/Review 检查器显示当前 `rootDeliverableId`、Host Object、绝对时间、根/容器进度、Scene/Shot/Comp 层级、Story Beat/Motion Phase、事件 delta、Unknown 和 Context Package 完整性。

### 7.4 写后审核与批注

- 中央主体是 Adobe 正式帧/短视频证据播放器，可切换 `ID_OVERLAY` 与 `GEOMETRY_OVERLAY`。
- 播放器下方位置条显示宿主时间码、`TemporalLocus`、根交付物进度或缺失原因；邻域证据带只显示前后 Contact Sheet、台词、音乐重拍、Cut 和动效事件。
- 批注工具使用点、框、路径、时间范围、Cut、运动轨迹、对象关系和 Story Beat 图标；不提供剪刀、轨道修剪、转场、关键帧曲线或混音控件。
- 问题列表按状态、严重性、对象、时间、作者和 Patch 分组；检查器保留用户原文、期望结果、Anchor、Evidence、Unknown 和 Rebase 记录。
- Anchor 状态必须显式展示 `VALID/REBASED/STALE/AMBIGUOUS/ORPHANED/PROJECT_DRIFT`。自动匹配多个候选时由用户确认，不静默迁移。
- Patch Diff 并排或切换展示 Before/After 正式帧/视频、结构差异、预计副作用和验证结果。`APPLIED` 不得使用“已修复”文案，只有 `VERIFIED` 才显示完成。
- “在 Adobe 中定位”可跳到对应 Sequence/Comp 时间并选择对象；无法可靠定位时保留批注并说明原因。

### 7.5 审计与设置

- 审计表按时间、来源（AI / 人工 / 系统 / Adobe）、操作、对象、结果和 Undo 扫描，文案产品化，不暴露 Command 等内部术语。
- 设置只保留用户可理解的条目：常规（项目与 Adobe 连接）、权限（执行权限与云数据）、缓存与隐私；路径、索引、模型、LLM、诊断等工程化配置不进入 V1 设置界面。
- 执行权限与云数据权限使用独立设置区；云数据状态同时在底部状态栏提供摘要。

## 8. 全局槽位

| Slot ID | 所在区域 | 内容 |
| --- | --- | --- |
| `global.project` | 菜单栏 | 当前项目与切换 |
| `global.layout` | 窗口菜单 | 内置布局、命名保存 / 恢复 / 删除用户布局与恢复默认 |
| `agent.chat` | Agent · 会话 | 自然语言查询、结果卡片、权限卡片、审核汇总 |
| `agent.tasks` | Agent · 任务 | 任务进度、步骤、已完成、审计入口 |
| `agent.history` | Agent · 对话历史 | 本地历史会话与恢复入口 |
| `asset.bin` | 项目文件夹面板 | 虚拟文件夹树、智能集合、限高文件子树 |
| `asset.file` | 素材画布 | 当前文件夹浏览、筛选、排序、自由排列、结果集 |
| `asset.player` | 播放器 | 源监视器、事件标尺、传输控制 |
| `context.locus` | Plan / Review 位置条 | Host 时间、根/容器进度、层级、语义、事件 delta |
| `review.evidence` | Review 中央区 | 正式帧/视频、ID/Geometry Overlay、Before/After |
| `review.annotations` | Review 问题列表 | Annotation、Anchor 状态、Patch 状态 |
| `selection.primary` | 工作区 | 当前主选择 |
| `selection.secondary` | 工作区 | 多选或候选选择 |
| `inspector.metadata` | 元数据面板 | 文件信息、素材摘要、AI 摘要与证据点 |
| `system.index` | 状态栏 | 索引状态与扫描 |
| `system.adobe` | 状态栏 | Premiere / AE 连接 |
| `system.cloud` | 状态栏 | 禁云或 Provider |
| `system.task` | 状态栏 | 运行任务进度（点击打开 Agent · 任务） |

移除 v0.1 的 `global.search`（并入 `agent.chat`）与 `task.queue` / `task.permissions` / `task.log`（任务抽屉整体移除）。v0.3 取消全局标签条和下半区独立检查器，只保留与源监视器同行的 `inspector.metadata`。v0.4 移除 Agent 待办 / 收件箱，改为本地对话历史；即时审核与权限收口到会话、计划动作和统一权限弹窗。

## 9. 状态体系

契约使用 `SCREAMING_SNAKE_CASE`，显示文案由 i18n 映射。

| UI 状态 | 触发 | 必须展示 |
| --- | --- | --- |
| `LOADING` | ViewModel 查询中 | 稳定骨架、操作禁用、当前范围 |
| `EMPTY` | 查询成功但无实体 | 空的原因、当前过滤、下一步动作 |
| `FAILED` | 查询或命令失败 | 错误码、用户动作、correlation ID |
| `OFFLINE` | 素材或外接盘不可达 | 保留索引、受影响范围、重新定位 |
| `PERMISSION_REQUIRED` | Policy 返回 ASK | 动作、目标、副作用、云范围、有效期 |
| `DEGRADED` | Capability 使用降级路径 | 缺失能力、当前可用路径、工件类型 |
| `PARTIAL` | 部分步骤成功 | 已完成、未完成、外部副作用、恢复 |
| `RECOVERING` | Journal/Adapter 恢复 | 恢复阶段、禁止的新副作用、证据 |

颜色只作为辅助；状态必须有图标、文字或结构变化。

## 10. 页面状态矩阵

| 页面 | Loading | Empty | Failed | Offline | Permission | Degraded | Partial | Recovering |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 首次启动 | 是 | 不适用 | 是 | 是 | 是 | 是 | 是 | 是 |
| 素材库 | 是 | 是 | 是 | 是 | 是 | 是 | 是 | 是 |
| 人物 | 是 | 是 | 是 | 是 | 是 | 是 | 是 | 是 |
| NG 与质量 | 是 | 是 | 是 | 是 | 是 | 是 | 是 | 是 |
| AI 计划 | 是 | 是 | 是 | 否 | 是 | 是 | 是 | 是 |
| 审核与权限 / 写后批注 | 是 | 是 | 是 | 否 | 是 | 是 | 是 | 是 |
| 执行 | 是 | 是 | 是 | 是 | 是 | 是 | 是 | 是 |
| 审计 | 是 | 是 | 是 | 否 | 是 | 是 | 是 | 是 |
| 设置 | 是 | 否 | 是 | 是 | 是 | 是 | 是 | 是 |

搜索不占独立页面（并入 Agent 会话），故从状态矩阵移除。

## 11. 核心流程

### 11.1 搜索到执行

```mermaid
flowchart LR
    Q["查询"] --> R["结果与证据"]
    R --> S["选择素材"]
    S --> P["EditPlan / MotionPlan"]
    P --> V["校验与影响预览"]
    V --> G["权限决策"]
    G -->|ALLOW / Grant| X["受控执行"]
    G -->|PLAN_ONLY / Capability 不可用| A["标准工件"]
    X --> J["回读、Journal、审计"]
    A --> J
    J --> R["Review Session / Annotation"]
    R --> P2["Patch Proposal"]
    P2 --> V
```

### 11.2 人物审核

```mermaid
flowchart LR
    C["匿名簇"] --> E["声音、人脸与分项证据"]
    E --> D{"候选可信度"}
    D -->|高| H["接受并可锁定"]
    D -->|接近| M["人工选择或拆分"]
    D -->|低| U["保持 Unknown"]
    H --> A["Audit + Revision"]
    M --> A
    U --> A
```

### 11.3 权限确认

```mermaid
flowchart LR
    I["用户意图"] --> C["Command"]
    C --> P["Policy Decision"]
    P -->|ASK| D["副作用与云范围"]
    D --> G["Grant 绑定 Plan Hash"]
    P -->|DENY| B["阻断与原因"]
    P -->|PLAN_ONLY| F["计划或工件"]
```

### 11.4 批注到 Patch

```mermaid
flowchart LR
    E["写后正式证据"] --> A["创建 Annotation"]
    A --> C{"Anchor 仍有效?"}
    C -->|是| D["诊断关系与前后上下文"]
    C -->|否| R["STALE / Rebase / AMBIGUOUS"]
    R --> D
    D --> P["Patch Proposal"]
    P --> G["权限与批准"]
    G --> X["Adobe 执行"]
    X --> O["新 Observation + Before/After"]
    O -->|通过| V["VERIFIED"]
    O -->|失败| F["Reopen / Recovery"]
```

## 12. 低保真验收

M0A-04 v0.9 必须证明：

- 顶部只有 ShadowStudio / 项目 / 文件 / 设置 / 窗口 / 帮助一排菜单，不存在第二排全局 Tabs。
- Agent 与项目文件夹始终可见，可拖拽调整宽度；只有 Agent 包含会话 / 任务 / 对话历史 3 个 Tabs。
- 上带为源监视器 + 元数据，下带为横跨主区域全宽的素材画布；元数据宽度与素材画布高度可调整。
- 人物、质量、NG、离线、视频、音频、图片筛选只存在于素材画布，不出现在顶部或项目文件夹列。
- Freeform 为默认视图，素材可框选、多选、成组拖动、平移和缩放；自动排列、Icon、List、多画布标签、当前文件夹搜索、排序和缩略图尺寸均可走查。
- 项目树搜索真实过滤目录和文件，116 px 文件子树滚动条与其他滚动容器视觉一致；播放器三键不受两侧工具数量影响并始终几何居中；证据细条按类型固定高度且不使用黑色轨道底，进度支持点击、拖动和键盘拨放，元数据证据行显示用途与片段时长并可点击跳转。
- 面板分隔条的拖动方向与视觉结果一致；当前布局自动记忆，并可命名保存、恢复和删除用户布局。
- 自然语言搜索在会话内发起，结果卡片含证据与置信度，可一键把素材画布切换为结果集并清除。
- 权限确认只存在单一收口（对话卡片或计划 / 审核动作 → 统一弹窗），同时显示执行副作用与云数据范围。
- 任务进度显示在状态栏（点击直达 Agent · 任务）与 Agent · 任务标签，不存在第二套任务中心或日志界面。
- 七个 V1 工作区（素材库 / 人物 / NG与质量 / AI计划 / 写后审核 / 设置 / 首次启动）+ 执行和审计视图（菜单或结果入口可达）均可到达。
- 通用状态可注入并保留可操作的恢复入口。
- 1366x768、1440x900、1920x1080 无重叠、截断或页面级横向滚动。
- UI 中不存在重复功能入口；不存在多轨时间线、AE 关键帧曲线或替代 Adobe 的编辑控件。
- Review 能走查单帧、范围、Cut、J/L Cut、运动、对象关系和 Story Beat 批注；Anchor 漂移与 Patch 验证失败有独立状态。
