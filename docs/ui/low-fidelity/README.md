# M0A-04 低保真 UI

> 工作包：M0A-04
> 状态：`READY_FOR_REVIEW`
> 入口：[index.html](./index.html)
> 验证：[EV-M0A-04-001](../../verification/EV-M0A-04-001.md)

## 打开方式

直接在浏览器中打开 `index.html`。原型是单文件 HTML/CSS/JavaScript，不需要安装依赖或启动开发服务器。

## 覆盖范围

- 首次启动。
- 素材库。
- 搜索。
- 人物。
- NG 与质量。
- AI 计划。
- 审核与权限。
- 执行。
- 审计。
- 设置与诊断。
- 左导航、右检查器和任务抽屉独立折叠。
- 检查器标签切换。
- 列表 / 网格模式。
- 权限确认对话框。
- Capability 降级。
- `READY`、`LOADING`、`EMPTY`、`FAILED`、`OFFLINE`、`PERMISSION_REQUIRED`、`DEGRADED`、`PARTIAL`、`RECOVERING` 状态。

## 扩展结构

原型在脚本中显式维护：

- `navigationRegistry`
- `workspaceViewRegistry`
- `inspectorTabRegistry`

每个工作区描述 `commandIds`、`capabilityIds`、ViewModel、检查器上下文和状态槽位。新增页面通过注册项接入，不修改四区应用壳。

浏览器控制台可读取：

```js
window.__shadowstudioPrototype
```

该对象暴露只读的注册表、场景契约映射、当前状态和 `setScenario` / `setView` 低保真交互入口，便于浏览器验证。

## 本阶段不包含

- React、Tauri、Electron 或任何桌面应用工程。
- `contracts/` Schema、codegen、Fixture 或 Policy Kernel 实现。
- 文件系统、SQLite、网络、云 LLM、模型或 Adobe 接入。
- 多轨时间线、AE 关键帧或合成编辑器。
- 真实 Command 执行或 Capability 探测。

原型中的数据固定且仅用于布局与流程评审，不能作为功能完成证据。
