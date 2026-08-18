# CR-2026-002: 提前启动 React 交互客户端

> 状态：`ACCEPTED`
> 提出日期：2026-08-13
> 提出人：繁星
> 决策人：PO（繁星） / ARCH
> 目标 Gate：Gate C、Gate D

## 1. 目标与用户价值

把已经通过多轮走查的高保真媒体管理器从单文件静态 Fixture 迁移为可持续开发的 React 交互客户端，使布局、状态和双向动效可以在真实组件生命周期中继续验证。

可观察结果：

- `apps/client/` 提供可运行的 React + TypeScript + MUI 客户端。
- 媒体管理器保持 `media-manager-v0.3.html` 的布局和交互权威。
- 菜单、布局保存、面板开关、素材画布、源监视器和 Agent Composer 可以在浏览器中操作。
- 所有业务内容仍来自确定性 Mock；不得把界面反馈解释为真实能力。

## 2. 范围

### 新增或调整

- 新增独立的 `apps/client/` React + TypeScript + Vite 工程。
- 选择性使用 MUI 承担菜单、弹窗、选择器、Tooltip 和可访问性基础。
- 使用 ShadowEncoder 同源低饱和黑紫 Token，并保持全局直角。
- 允许浏览器本地持久化用户布局、最近关闭画布和纯 UI 偏好。
- React 交互客户端可与 M0A-09 契约冻结并行推进，但不得改变或旁路候选契约。

### 明确不包含

- Tauri、Electron 或其他桌面宿主。
- IPC、文件系统、SQLite、网络、云 LLM、模型和 Adobe Adapter。
- 真实媒体播放、真实 Command 执行或任何 Adobe 写入。
- 未冻结的 Tier-2 `capabilityId`。
- 自研多轨时间线、关键帧、混音、效果或合成编辑器。

## 3. 关联项

| 类型 | ID 或路径 | 影响 |
| --- | --- | --- |
| Requirement | `Agent-Media-Production-Requirements-v0.2.md` | 不改变产品边界，只提前实现 UI 渲染层 |
| ADR | ADR-003、ADR-004、ADR-009 | UI 不依赖 Tier-2；保持注册式应用壳和 Mock 边界 |
| Work Package | M0A-06、M0A-09、CLIENT-UI-01 | M0A-06 原型成为实现权威；新增 React 交互切片 |
| Risk | 契约漂移、原型被误认成能力 | UI 数据源与真实 Adapter 保持物理隔离 |
| Evidence | EV-CLIENT-UI-001 | 构建、浏览器交互与多视口证据 |

## 4. 影响分析

| 领域 | 结论 |
| --- | --- |
| Tier-1 契约 | 无；客户端只读取确定性 UI Mock |
| Tier-2 契约 | 无；具体 `capabilityId` 继续为空并标记 `TIER_2_PENDING` |
| UI 与核心流程 | 新增正式组件结构，但不宣称生产能力 |
| Fixture 与测试 | 增加客户端类型检查、构建和浏览器交互验证 |
| 数据与迁移 | 无；仅使用 `localStorage` 保存非业务 UI 偏好 |
| 隐私与权限 | 不读取真实文件、账号或项目；权限控件只演示状态 |
| Adobe / 模型 Spike | 无；继续等待既定 Gate 与 Spike |
| 许可证与分发 | 当前只产生源码与静态构建，不发布安装包 |
| 发布与回滚 | 删除 `apps/client/` 即可回滚，不影响契约沙盒 |

## 5. 方案与取舍

采用独立 `apps/client/`，不把 React 依赖加入根级契约沙盒。这样可以复用 ShadowEncoder 的 React/MUI 设计系统，同时维持 `apps/contract-sandbox/` 的无运行时依赖边界。

拒绝直接把 341 KB 单文件原型包装进 React iframe，因为那只会隐藏状态和组件边界，无法验证真实的进入、离场、拖拽和持久化生命周期。

## 6. 工作量与关键路径

- 新增或变化的工作包：`CLIENT-UI-01` React 应用壳与媒体管理器交互切片。
- 对 Gate 和里程碑的影响：不宣告 Gate C/D 通过，不解锁桌面壳或真实 Adapter。
- 估算变化：React UI 可以与 M0A-09 并行；整体 V1 估算不因此下调。
- Owner：CLIENT / UX。

## 7. 验收与证据

- 验收条件：客户端可安装、类型检查、构建并在桌面基线视口完成关键交互。
- 测试：`npm run typecheck`、`npm run build`、浏览器关键路径。
- Evidence ID：`EV-CLIENT-UI-001`。
- 失败与降级处理：保留 v0.3 静态 Fixture 作为权威基线，React 客户端不阻塞 M0A-09。

## 8. 决定

`ACCEPTED`

决定理由：PO 明确要求使用 React 开始构建，并继续坚持“先创建用户交互，再做功能”。本变更把提前构建限制为确定性 UI 和本地界面状态，不越过真实能力与外部 IO 边界。

## 9. 基线更新

- [ ] Requirements
- [ ] Overall Structure
- [x] Project Plan
- [ ] ADR / Contracts
- [x] Fixture / Tests
- [ ] Risk / Estimate
