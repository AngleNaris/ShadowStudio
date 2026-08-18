# ShadowStudio React Client

`apps/client/` 是 ShadowStudio 的 React + TypeScript 交互客户端。当前阶段只消费确定性 Mock，用于验证高保真布局、组件生命周期、双向动效和直接操控。

这是纯桌面应用，不提供移动端或触屏端适配。UI 设计、布局取舍与视觉
回归统一以 `1920x1080` 桌面窗口为基准。

## Stack

- React 18
- TypeScript
- Vite
- MUI + Emotion
- lucide-react

## UI Implementation Rules

- `docs/ui/high-fidelity/M0A-05-Visual-System-v0.1.md` and the existing
  `styles.css` tokens are the visual source of truth.
- Do not add raw color values in components or selectors. Reuse the existing
  primitive and semantic tokens.
- Reuse MUI and the existing `Controls.tsx` primitives. This phase does not add
  new visual components or a second component system.
- Keep the workstation square-cornered, compact, desktop-only, and consistent
  with the established interaction hierarchy.

## Commands

```powershell
npm install
npm run dev
npm run typecheck
npm run build
```

也可以从仓库根目录运行：

```powershell
npm run dev:client
npm run build:client
npm run verify:all
```

## Current Workstation Layout

The React client uses a desktop editing-workstation hierarchy:

- Agent remains resident on the far left and is the only natural-language entry point.
- The project folder tree remains resident beside Agent and only represents ShadowStudio's virtual organization.
- The center is the primary work surface: source monitor above, full-width asset canvas below.
- The right inspector is a separate two-row column. Details align with the source monitor; evidence aligns with the asset canvas. Both rows follow the shared layout height and remain aligned while the center splitter is dragged.
- The asset toolbar groups search and common facets, range/sort controls, view switching, and lower-frequency arrange/thumbnail controls so the primary actions are easier to scan.

The static low-fidelity HTML page remains the accepted historical contract. New interaction work is implemented in this React client so the two prototypes do not continue to diverge.


- Agent 会话、Fixture 驱动任务状态和纯标题对话历史。
- 15 个候选任务投影由正式 Fixture 目录确定性生成；任务页只显示 14 个
  本地相关入口，并展示状态、进度、错误、权限与恢复摘要。
- 模型、思维强度和执行权限 Composer 设置。
- Agent 输入按确定性 Mock 规则映射到候选 Policy Action，并展示
  `ALLOW`、`ASK`、`PLAN_ONLY` 或 `DENY` 预览；预览不触发真实执行。
- 新建或恢复对话会取消尚未返回的 Mock 回复，避免跨会话串消息。
- 可滚动项目文件树，支持文件与目录拖入素材画布。
- 自由画布的素材拖动、以鼠标或视口中心为锚点的缩放、平移、筛选、
  自动排列和三种视图。
- 选中素材单击即持久置顶，轻微拖动、鼠标释放和页面刷新后不回落。
- 源监视器拨放、键盘步进、入点、出点、标记、注释和证据区间跳转。
- 多画布新增、关闭、恢复与刷新持久化。
- 面板分隔拖拽、元数据面板关闭/恢复、应用窗口关闭/重开。
- 命名面板布局与素材画布工作区本地持久化。
- 素材卡片和画布空白区域右键菜单。

## Local UI State

客户端仅使用 `localStorage` 保存界面偏好：

- 面板宽度、上下分区和元数据面板开关。
- 命名布局与当前布局名称。
- 素材画布标签、关闭历史、素材位置、缩放、视图和 z 层级。
- 当前选中的 Mock 素材。

## Boundaries

- 不包含 Tauri 或 Electron。
- 不访问真实文件系统、SQLite、网络、模型或 Adobe。
- 不声明任何真实 `capabilityId`。
- 客户端 Policy 数据由 `contracts/policy/` 生成到
  `contracts/generated/typescript/client-policy.ts`，并与契约沙盒 Kernel
  做 108 组组合一致性验证。
- 客户端任务数据由 `fixtures/catalog.json` 与场景真源生成到
  `contracts/generated/typescript/client-fixtures.ts`，并对 15 个场景做
  摘要与逐项数据一致性验证；客户端不创建真实 Task 或外部副作用。
- `docs/ui/high-fidelity/media-manager-v0.3.html` 仍是当前布局和交互权威。

验证报告与截图：

- `docs/verification/EV-CLIENT-UI-001.md`
- `output/playwright/shadowstudio-client-1920x1080.png`
