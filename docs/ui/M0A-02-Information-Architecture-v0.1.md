# M0A-02 信息架构与可扩展布局规范

> 文档版本：0.1
> 日期：2026-08-10
> 工作包：M0A-02
> 状态：`READY_FOR_REVIEW`
> 前置证据：[EV-GATE-A-001](../verification/EV-GATE-A-001.md)
> 范围依据：[V1 范围基线](../product/V1-Scope-Baseline-v0.1.md)

## 1. 目标

本规范定义 ShadowStudio 完整 V1 的页面入口、应用壳、工作区、检查器、任务抽屉、状态槽位和扩展方式，为 M0A-04 低保真 UI 提供直接输入。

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

| 区域 | 初始尺寸 | 最小尺寸 | 可折叠 | 职责 |
| --- | --- | --- | --- | --- |
| 顶部工具栏 | 40 px 高 | 固定 | 否 | 项目、全局搜索、权限摘要、撤销、面板开关 |
| 左侧导航 | 220 px 宽 | 48 px 图标轨 | 是 | V1 入口、视图分组、待办数量 |
| 中央工作区 | 自适应 | 560 px 宽 | 否 | 当前页面与主要任务 |
| 右侧检查器 | 320 px 宽 | 0 px | 是 | 当前选择、证据、能力、历史 |
| 任务抽屉 | 220 px 高 | 36 px 标题栏 | 是 | 任务、权限请求、日志、恢复 |
| 状态栏 | 24 px 高 | 固定 | 否 | 索引、模型、Adobe、云与 revision |

设计画布为 1440x900，最低验证尺寸为 1366x768，补充验证 1920x1080。V1 不设计移动端。

### 3.2 布局规则

- 左导航、检查器和任务抽屉可独立折叠，折叠不会改变当前视图或选择。
- 中央工作区内部滚动，不允许内容把应用壳撑出视口。
- 抽屉展开时压缩工作区高度，不覆盖权限按钮、表格末行或状态栏。
- 检查器关闭后，中央视图使用新增宽度；重新打开后恢复原标签和选择。
- 新页面不得在应用壳外再创建第二套全局导航、任务中心或权限中心。
- 所有固定格式控件使用稳定尺寸，状态文字变化不得推动工具栏跳动。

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

## 5. 页面地图

```mermaid
flowchart TD
    START["首次启动"] --> LIB["素材库"]
    LIB --> SEARCH["搜索"]
    LIB --> PEOPLE["人物"]
    LIB --> QUALITY["NG 与质量"]
    SEARCH --> PLAN["AI 计划"]
    PEOPLE --> REVIEW["审核与权限"]
    QUALITY --> REVIEW
    PLAN --> REVIEW
    REVIEW --> EXEC["执行"]
    EXEC --> AUDIT["审计"]
    LIB --> SETTINGS["设置与诊断"]
    SEARCH --> SETTINGS
    EXEC --> SETTINGS
```

### 5.1 路由层级

```text
/onboarding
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

路径只表示页面层级，不冻结前端路由库。

## 6. 导航树

| 分组 | 入口 | Badge 槽位 | 默认工作区 |
| --- | --- | --- | --- |
| PROJECT | 素材库 | 未分析、离线 | `asset.library` |
| PROJECT | 搜索 | 过期结果 | `search.results` |
| ANALYSIS | 人物 | 待审核、Unknown | `identity.people` |
| ANALYSIS | NG 与质量 | 待复核 | `quality.candidates` |
| AGENT | AI 计划 | 草稿、待批准 | `plan.list` |
| AGENT | 审核与权限 | 权限请求、冲突 | `review.queue` |
| AGENT | 执行 | 运行、部分、恢复 | `execution.tasks` |
| AGENT | 审计 | 可撤销、冲突 | `audit.log` |
| SYSTEM | 设置与诊断 | 模型、Adobe、磁盘警告 | `settings.diagnostics` |
| SYSTEM | 首次启动演示 | 未完成步骤 | `onboarding.setup` |

## 7. 工作区规格

| View ID | 主要内容 | 关键选择 | 检查器上下文 |
| --- | --- | --- | --- |
| `asset.library` | 虚拟素材箱树、List / Icon / Freeform 浏览、路径历史、搜索过滤排序、缩略图尺寸与批量选择 | Asset / Selection | Asset |
| `search.results` | 查询、过滤、证据结果、revision | SearchResult | Evidence |
| `identity.people` | 匿名簇、人物、声音、人脸与 Active Speaker | IdentityCluster | Identity |
| `quality.candidates` | 技术、语音、文稿、画面和同步候选 | NgCandidate | Quality |
| `plan.list` | 阶段列表、风险、权限、副作用和版本 | Plan / Step | Plan |
| `review.queue` | Proposal、权限、冲突与云出站预览 | ReviewItem | Permission |
| `execution.tasks` | Task、Step、Adapter、回读和产物 | ExecutionTask | Task |
| `audit.log` | Actor、Command、Event、Diff、Undo | AuditEntry | Audit |
| `settings.diagnostics` | 路径、模型、LLM、Adobe、缓存、诊断 | SettingSection | System |
| `onboarding.setup` | 首次配置、探测、权限和初始索引 | SetupStep | Setup |

### 7.1 素材与搜索

- 素材库采用 Premiere Project Panel 心智：左侧显示项目、媒体类型、制作分组和 Agent 集合等虚拟素材箱树，中央显示当前素材箱内容。
- 浏览面支持 List、Icon 和 Freeform 三视图，并提供路径、后退、前进、上一级、当前素材箱搜索、类型过滤、排序和缩略图尺寸。
- 虚拟素材箱只改变 ShadowStudio 的组织和查询视图，不移动或重命名源文件，也不代表已经写入 Premiere Bin。
- 预览提供播放、进度、时间码、逐帧与单行事件标尺。
- 事件标尺只展示证据点，不出现轨道、修剪、转场或关键帧。
- 搜索结果必须展示命中原因、范围、证据、置信度和 `sourceRevisionId`。

### 7.2 人物与质量

- 匿名声纹簇、人脸簇和人物实体分开展示。
- Unknown 是正常结果，不使用“已实名识别”措辞。
- NG 始终称为“候选”，人工可确认、忽略或保持待复核。
- 人工 `LOCKED` 与 AI `PROPOSED` 使用文字和来源标记区分。

### 7.3 计划、审核与执行

- 计划使用“输入 → 分析 → 建议 → 权限 → 执行 → 产物”的阶段列表。
- 审核集中展示影响范围、本地/Adobe 副作用、云发送范围、可撤销性和有效期。
- 执行显示任务状态机、当前步骤、Adapter、错误码、产物和恢复动作。
- 具体 Adobe 能力不可用时显示标准工件降级，不隐藏风险。

### 7.4 审计与设置

- 审计表按时间、Actor、动作、对象、结果、Plan、Task 和 Undo 扫描。
- 设置分为路径、索引、模型、LLM、Adobe、权限、缓存和诊断。
- 执行权限与云数据权限使用独立设置区和独立状态摘要。

## 8. 全局槽位

| Slot ID | 所在区域 | 内容 |
| --- | --- | --- |
| `global.project` | 顶栏 | 当前项目与切换 |
| `global.search` | 顶栏 | 全局查询入口 |
| `global.permission-summary` | 顶栏 | 执行权限与云权限两项 |
| `global.undo` | 顶栏 | 当前可撤销操作与不可撤销原因 |
| `selection.primary` | 工作区 | 当前主选择 |
| `selection.secondary` | 工作区 | 多选或候选选择 |
| `inspector.context` | 检查器 | 与选择匹配的注册标签 |
| `task.queue` | 任务抽屉 | 长任务与步骤 |
| `task.permissions` | 任务抽屉 | 待确认 Grant |
| `task.log` | 任务抽屉 | 结构化事件摘要 |
| `system.index` | 状态栏 | 索引 revision 与扫描 |
| `system.model` | 状态栏 | 模型与设备 |
| `system.adobe` | 状态栏 | Premiere / AE |
| `system.cloud` | 状态栏 | 禁云或 Provider |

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
| 搜索 | 是 | 是 | 是 | 是 | 是 | 是 | 是 | 是 |
| 人物 | 是 | 是 | 是 | 是 | 是 | 是 | 是 | 是 |
| NG 与质量 | 是 | 是 | 是 | 是 | 是 | 是 | 是 | 是 |
| AI 计划 | 是 | 是 | 是 | 否 | 是 | 是 | 是 | 是 |
| 审核与权限 | 是 | 是 | 是 | 否 | 是 | 是 | 是 | 是 |
| 执行 | 是 | 是 | 是 | 是 | 是 | 是 | 是 | 是 |
| 审计 | 是 | 是 | 是 | 否 | 是 | 是 | 是 | 是 |
| 设置与诊断 | 是 | 否 | 是 | 是 | 是 | 是 | 是 | 是 |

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

## 12. 低保真验收

M0A-04 必须证明：

- 十个 V1 页面都可从注册式导航到达。
- 左导航、检查器、任务抽屉可独立折叠。
- 检查器标签随上下文切换。
- 通用状态可注入并保留可操作的恢复入口。
- 权限确认同时显示执行副作用与云数据范围。
- Capability 降级不会让 UI 暗示 Adobe 已可写。
- 素材箱树可使用鼠标和键盘导航；List / Icon / Freeform、路径历史、搜索过滤排序与缩略图尺寸均可走查。
- 1366x768、1440x900、1920x1080 无重叠、截断或页面级横向滚动。
- 原型中不存在多轨时间线、AE 关键帧曲线或替代 Adobe 的编辑控件。
