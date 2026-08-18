# ShadowStudio 高保真 UI

> 当前工作包：M0A-06
>
> 状态：`IN_PROGRESS`
>
> 当前原型：[media-manager-v0.3.html](./media-manager-v0.3.html)

## 当前交付

- [M0A-05 视觉系统 v0.1](./M0A-05-Visual-System-v0.1.md)
- [M0A-05 验证证据](../../verification/EV-M0A-05-001.md)
- [M0A-06 连续工作流与双向动效 v0.1](./M0A-06-Continuous-Workflow-and-Motion-v0.1.md)
- [高保真关键页原型 v0.3](./media-manager-v0.3.html)
- [M0A-06 验证证据](../../verification/EV-M0A-06-001.md)
- 已进入评审的设计阶段：[M0A-07 Fixture Catalog 与覆盖设计](../../fixtures/M0A-07-Fixture-Catalog-and-Coverage-Design-v0.1.md)
- M0A-05 基线：[media-manager-v0.2.html](./media-manager-v0.2.html)
- 历史设计参考：[media-manager-v0.1.html](./media-manager-v0.1.html)
- 历史静态图：[media-manager-v0.1.png](./media-manager-v0.1.png)
- 生图参考：[imagegen/media-manager-imagegen-v0.2.png](./imagegen/media-manager-imagegen-v0.2.png)

## 权威顺序

1. 当前低保真 `v0.9` 是布局与交互权威。
2. ShadowEncoder 运行时主题是颜色、密度和组件状态权威。
3. `media-manager-v0.3.html` 是当前连续工作流和双向动效原型。
4. `media-manager-v0.2.html` 是 M0A-05 高保真视觉基线，不得覆盖。
5. `v0.1` HTML、PNG 和 ImageGen 图片只用于视觉参考，不覆盖后续已确认的产品结构。

## 打开方式

直接在浏览器中打开 `media-manager-v0.3.html`。它是无外部依赖的单文件 HTML/CSS/JavaScript 原型，媒体缩略图复用低保真目录下的本地资产。

## 当前范围

M0A-06 已把素材库、人物、NG 与质量、AI 计划、审核与权限、执行、审计、设置和首次启动串成可往返的高保真关键页，并补齐连续工作流、局部刷新和成对动效。Agent 搜索仍从会话发起，不新增第二套搜索工作区。

当前原型继续遵守：

- 顶部只有一排菜单。
- Agent 只有 `会话 / 任务 / 对话历史`。
- 对话历史只显示自动生成的标题，点击标题恢复会话。
- 人物、质量、NG、离线和媒体类型筛选只在素材画布。
- Freeform 画布支持多画布、框选、多选、拖动、平移、缩放与自动排列。
- 项目树拖入画布不移动源文件，不写 Premiere Bin。
- 源监视器胶片条不是剪辑时间线；证据条无黑色轨道底，并支持点击、拖动与键盘拨放。
- 面板分隔条方向与视觉结果一致；窗口菜单可命名保存、恢复和删除用户布局。
- 所有可关闭持久窗口、面板和画布都有重新打开入口；所有可打开对象都有明确关闭动作。
- 元数据可见性纳入布局持久化；画布恢复同一实例及筛选、选择、预览、坐标和缩放状态。
- 宿主窗口支持最大化 / 还原、最小化 / 恢复和关闭 / 重新打开，快速往返不残留动效状态。
- Composer 只保留输入、附件、单一配置入口和发送。
- 权限通过统一弹窗收口。
- 素材、项目树、画布、任务和对话历史共享单例右键菜单；菜单支持键盘唤起、视口边缘钳制和成对离场。
- “从画布移出 / 加入当前画布”只修改虚拟画布成员，源文件与 Premiere Bin 不发生变化。
- 菜单、弹窗、树、Tooltip、标签页、消息和工作区都遵循进入 / 离开成对生命周期。
- 拖拽、拨动、缩放与分隔条保持即时响应，不加入输入延迟。

## 阶段边界

该原型不包含真实桌面应用、文件系统、数据库、云模型、Adobe Adapter、Command 执行或 Policy Kernel。界面中的数据和行为是确定性 Fixture，不能作为真实功能完成证据。

当前主流程动作已经声明 Tier-1 Command，但具体 Tier-2 `capabilityId` 尚未冻结。原型以空 `data-capability-id`、`TIER_2_PENDING` 和 `CONTRACT_DEFINED` 显式表达这一状态，不得填入虚构 ID，因此 M0A-06 继续保持 `IN_PROGRESS`。

用户完成当前 UI 走查后，M0A-07 已以设计层工作包受控启动，用于整理 Fixture Catalog、事件序列和非 Happy Path 覆盖矩阵。该重叠不改变 M0A-06 与 Gate C 状态，也不授权创建正式 `fixtures/`、`contracts/`、Mock Adapter 或运行时代码。

正式 React 客户端阶段应复用 ShadowEncoder 同源的 MUI 主题、组件封装和状态规则。当前单 HTML 原型用于冻结信息结构、交互契约和动效，不为展示高保真而提前创建应用工程或引入运行时依赖。
