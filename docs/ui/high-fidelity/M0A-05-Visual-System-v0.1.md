# M0A-05 视觉系统 v0.1

> 工作包：M0A-05
> 状态：`READY_FOR_REVIEW`
> 日期：2026-08-12
> 高保真母版：[media-manager-v0.2.html](./media-manager-v0.2.html)
> 结构权威：[M0A-04 低保真 UI](../low-fidelity/index.html)
> 视觉权威：`C:\_MY_WORK\shadowencoder\app\src\styles\theme.css`、`muiTheme.ts`、`components\ui.tsx`

## 1. 目标与边界

本视觉系统把已接受的 M0A-04 媒体管理器结构升级为可复用的高保真工业工作区基线。它冻结色彩、密度、层级、控件状态、图标、来源标识、焦点与滚动条规则，不改变信息架构和交互契约。

本工作包不包含：

- 全部 M0A-06 关键页面视觉稿。
- React、MUI、Tauri 或其他正式应用工程。
- 真实文件系统、数据库、模型、网络或 Adobe Adapter。
- 真实 Command、`capabilityId`、Policy Kernel 或执行结果。
- 多轨时间线、关键帧、效果器、混音器或替代 Adobe 的编辑工作区。

## 2. 视觉原则

1. **专业工作站密度**：面向长时间、高频、重复操作，不使用营销式大标题和装饰卡片。
2. **直角几何**：全局 `border-radius: 0`；面板、按钮、输入、菜单、Tooltip、徽标与弹窗均保持直角。
3. **低饱和黑紫**：紫色只承担焦点、选中、主动作和 AI 来源，不大面积染色。
4. **层级靠表面与分隔线**：使用相邻黑色表面、1 px 分隔线和少量阴影区分层级。
5. **状态不只依赖颜色**：状态同时使用文字、图标、边框或位置表达。
6. **Adobe 是编辑真源**：素材画布和源监视器只承担组织、分析与预览，不产生剪辑时间线语义。

## 3. Token 架构

### 3.1 Primitive

| Token | 值 | 用途 |
| --- | --- | --- |
| `se-black-950` | `#0d0b11` | 应用与画布最深背景 |
| `se-black-900` | `#15131a` | 基础面板 |
| `se-black-850` | `#1b1921` | 抬升面板、菜单 |
| `se-black-800` | `#232029` | 控件默认表面 |
| `se-black-750` | `#2c2834` | 控件 Hover、Tooltip |
| `se-gray-700` | `#3d3946` | 强分隔线 |
| `se-gray-600` | `#605870` | Disabled、Hover 边框 |
| `se-gray-500` | `#8d8498` | 次要信息 |
| `se-gray-300` | `#c6bfd1` | 次要正文 |
| `se-gray-100` | `#ece8f2` | 主要正文 |
| `se-violet-700` | `#4b3f78` | 深色强调 |
| `se-violet-600` | `#5c4e8d` | Pressed |
| `se-violet-500` | `#6d5da5` | Primary、Focus、Selected |
| `se-violet-400` | `#7e6fb6` | Primary Hover |
| `se-violet-300` | `#a89ccf` | Selected 前景、细节高亮 |

### 3.2 Semantic

```css
--color-canvas: var(--se-black-950);
--color-panel: var(--se-black-900);
--color-panel-raised: var(--se-black-850);
--color-control: var(--se-black-800);
--color-control-hover: var(--se-black-750);
--color-fg: var(--se-gray-100);
--color-fg-secondary: var(--se-gray-300);
--color-fg-muted: var(--se-gray-500);
--color-fg-disabled: var(--se-gray-600);
--color-focus: var(--se-violet-500);
--color-selection: rgba(109, 93, 165, .16);
--color-selection-hover: rgba(109, 93, 165, .24);
```

### 3.3 Component

| 组件 Token | 值 |
| --- | --- |
| 标准控件高度 | `34px` |
| 紧凑控件高度 | `28px` |
| 面板标题高度 | `40px` |
| Agent Tab 高度 | `44px`，矮视口为 `38px` |
| 全局滚动条 | `4px` |
| 焦点环 | `1px solid #6d5da5`，外偏移 `1px` |
| 直接反馈 | `120ms cubic-bezier(.2, .7, .3, 1)` |
| 出现 / 消失 | `170ms cubic-bezier(.16, 1, .3, 1)` |
| 展开 / 收起 / 布局 | `220ms cubic-bezier(.2, .7, .3, 1)` |
| 主分隔线 | `1px` |
| 滑块轨道 | `4px` |
| 滑块 Thumb | `12px × 12px` 方形 |

## 4. 字体与信息密度

- UI 正文：`Segoe UI Variable Text`、`Microsoft YaHei UI`、Bahnschrift。
- 时间码与技术字段：`Cascadia Mono`、Consolas。
- 正文默认 `13px`；面板与控件信息主要使用 `11px` 至 `13px`。
- 面板内不使用 Hero 级字号，不用负字距。
- 时间码启用等宽数字，避免播放过程中宽度跳动。
- 文件名、路径和标签使用单行省略，完整内容通过 Tooltip 或详情面板读取。

## 5. 组件状态

| 状态 | 视觉规则 |
| --- | --- |
| Default | 黑色分层表面、灰紫边框、浅灰正文 |
| Hover | 背景提升一层；边框优先使用 `#605870`，不用荧光紫 |
| Pressed | 使用 `#5c4e8d` 或更深表面；不改变控件尺寸 |
| Focus | 1 px 主题色环 + 1 px 外偏移；键盘可见 |
| Selected | 16% 紫底、亮紫前景、主题色左标记或内描边 |
| Disabled | 明确的暗背景、灰紫文字和 `not-allowed` 光标；不只降低透明度 |
| Loading | 固定尺寸 Skeleton 或进度条，不引发布局位移 |
| Error | 红色状态文字与边框，保留错误解释和恢复动作 |

## 6. 核心组件规范

### 6.0 双向动效

- 所有动态元素必须遵循 `挂载 -> 进入 -> 稳态 -> 离场 -> 卸载` 生命周期。
- 展开与收起、出现与消失、进入与退出必须成对设计；禁止只做进入动画。
- 离场动画完成前不得使用 `display: none`、`hidden`、移除节点或清空内容。
- 菜单、Tooltip、Toast 和弹窗使用透明度与短距离位移，来源方向与锚点一致。
- 列表和树节点展开时从触发位置向外生长，收起时沿相反路径返回触发位置。
- 面板折叠通过尺寸、透明度和位移共同过渡，不能瞬间删除网格轨道。
- 中央视图和素材画布切换先让旧内容离场，再替换内容，最后让新内容进入。
- 直接操控保持跟手：拖拽、缩放、播放器拨动和分隔条拖动不得添加输入延迟。
- 固定尺寸容器不得因动画改变最终布局；动画完成后必须回到稳定尺寸。
- `prefers-reduced-motion: reduce` 仍保留完整开始/结束状态，但把持续时间压缩到近乎即时。

### 6.1 菜单与 Tooltip

- 菜单使用抬升表面、1 px 边框和阴影；菜单项最小高度 `30px`。
- Hover 项使用柔和选中底和 2 px 左标记。
- Tooltip 使用 `surface-3`、`11px` 字号、直角边框；鼠标与键盘焦点均可触发。
- 图标按钮必须有 `aria-label` 和 Tooltip。

### 6.2 Agent

- 只保留 `会话 / 任务 / 对话历史` 三个 Tab。
- 对话历史只显示自动生成的会话标题，不显示时间、摘要或消息数。
- Agent 与用户消息通过对齐方向、来源点和表面区分。
- Composer 主表面只显示输入、附件、单一配置入口和发送。
- 模型、思维强度与执行权限只在配置菜单展开。
- 权限决策仍由统一权限弹窗完成，Composer 不直接绕过授权。

### 6.3 项目文件树

- 文件夹与文件均支持 Hover、Selected、Focus 和 Dragging。
- 每个文件夹的文件列表最大高度为 `116px`，内部滚动条与全局一致。
- 拖入画布只追加 ShadowStudio 虚拟成员，不移动或重命名源文件。
- Selected 使用左侧主题标记，不用整行高饱和紫。

### 6.4 源监视器

- 上一段、播放/暂停、下一段三键保持几何中心。
- 代理、入点位于左侧；出点、标记、注释位于右侧。
- 工具使用线性矢量图标，不使用文字或 Unicode 占位。
- 证据采用无黑色轨道底的细条；同类型区间位于固定轨道高度。
- 胶片条支持鼠标 / 触控点击与拖动拨放，并支持方向键、Home 与 End。
- 胶片条只表达源素材证据和跳转位置，不表达剪辑轨道。

### 6.5 素材画布

- Freeform 为默认模式，保持平移、缩放、框选、多选、拖动和自动排列。
- 卡片使用真实媒体缩略图、轻阴影和清晰选中描边。
- 画布网格保持低对比度，不与素材竞争。
- 人物、质量、NG、离线与媒体类型筛选只位于画布工具栏。
- 画布支持多标签页，新增画布使用图标按钮。

### 6.6 元数据与证据

- 文件事实、素材摘要、AI 摘要和证据区间分层显示。
- 证据行以片段用途为主信息，以时长为次信息。
- 时间码区间保留在 Tooltip，并可点击跳转。
- AI 摘要使用低饱和左标记，不使用大面积紫色卡片。

### 6.7 来源标识

| 来源 | 标识色 | 含义 |
| --- | --- | --- |
| AI | 亮紫 | 模型建议、分析与生成 |
| 人工 | 蓝色 | 用户输入、确认或锁定 |
| 系统 | 绿色 | 本地系统事件与成功状态 |
| Adobe | 琥珀色 | Premiere / After Effects 状态与回读 |

来源必须同时显示文字，不把颜色作为唯一识别方式。

## 7. 布局与响应范围

- 桌面基线：`1366x768`、`1440x900`、`1920x1080`。
- 兼容当前评审视口：`1329x912`。
- V1 不设计移动端，不在窄屏下重排为消费级单栏界面。
- 页面本身不得产生整体横向或纵向滚动；内部面板按职责独立滚动。
- 播放器中心控制、固定工具栏和画布控制必须使用稳定尺寸，动态内容不得推挤布局。
- 分隔条拖动方向必须与面板视觉增长方向一致。
- 用户可命名保存、恢复和删除当前布局；最后使用的布局和命名布局分别持久化。

## 8. 高保真母版契约

`media-manager-v0.2.html` 保留 M0A-04 的主要 DOM ID、`data-action` 和：

```js
window.__shadowstudioPrototype
```

继续暴露：

```js
setScenario
setView
setBin
setViewMode
setThumbSize
sendChat
```

母版使用确定性 Fixture，只用于视觉和交互评审。任何在母版中看似可执行的动作都不是实际产品能力证据。

## 9. 退出条件

- [x] 全部直角。
- [x] ShadowEncoder 低饱和黑紫令牌已映射。
- [x] Hover / Pressed / Focus / Selected / Disabled 状态已定义。
- [x] AI、人工、系统、Adobe 来源可区分。
- [x] 播放器、素材画布、项目树、Agent 和弹窗使用同一组件语言。
- [x] 1366x768 多视口浏览器验证完成。
- [ ] PO 完成视觉评审。
