<p align="center">
  <img src="./docs/icon.svg" width="168" alt="ShadowStudio">
</p>

<h1 align="center">ShadowStudio</h1>

<p align="center">让素材先被看见、理解和组织，再把经过批准的计划交给真正的编辑工具执行。</p>

<p align="center">
  <img alt="Version" src="https://img.shields.io/badge/version-0.1.0--candidate.1-7057a8?style=for-the-badge&labelColor=121015">
  <img alt="Platform" src="https://img.shields.io/badge/Target-Windows_11-a38bd2?style=for-the-badge&labelColor=121015">
  <img alt="Client" src="https://img.shields.io/badge/Client-React_·_MUI-a38bd2?style=for-the-badge&labelColor=121015">
  <a href="./LICENSE"><img alt="Apache-2.0" src="https://img.shields.io/badge/license-Apache--2.0-7057a8?style=for-the-badge&labelColor=121015"></a>
</p>

<p align="center">
  <a href="#当前边界"><strong>当前边界</strong></a>
  &nbsp;·&nbsp;
  <a href="#素材工作流">素材工作流</a>
  &nbsp;·&nbsp;
  <a href="#本地运行">本地运行</a>
  &nbsp;·&nbsp;
  <a href="./docs/verification/EV-CLIENT-UI-001.md">客户端证据</a>
</p>

<p align="center">
  <img src="./output/playwright/shadowstudio-client-1920x1080.png" width="900" alt="ShadowStudio 媒体素材工作台">
</p>

---

## 这是什么

ShadowStudio 是 Windows 本地优先的媒体素材整理 Agent。它聚焦素材导入、搜索、分析、证据回指与虚拟组织，让创作者先在一个工作台中看清素材，再把获准的编辑计划交给 Premiere Pro 或 After Effects。

ShadowStudio 不建设第二套非线性编辑器，也不替代 Premiere 时间线或 After Effects 合成与关键帧系统。它负责规划、权限、编排、审计、恢复和评审；Adobe 宿主始终是最终编辑事实来源。

<table>
  <tr>
    <td width="33%" valign="top"><b>素材工作台</b><br><sub>在项目树、素材画布、源监视器和详情面板之间保持稳定选择与上下文。</sub></td>
    <td width="33%" valign="top"><b>虚拟素材箱</b><br><sub>通过标签、集合和自由画布组织素材，不移动、重命名或篡改原始媒体。</sub></td>
    <td width="33%" valign="top"><b>证据回指</b><br><sub>把人物、画面、时间点与置信度带回源素材，支持人工复核与保留意见。</sub></td>
  </tr>
  <tr>
    <td valign="top"><b>受控 Agent</b><br><sub>区分会话、任务和历史，先提出计划与权限请求，再执行获准动作并记录审计。</sub></td>
    <td valign="top"><b>可恢复工作区</b><br><sub>布局、面板、画布和命名工作区状态可保存并恢复，不打断当前素材上下文。</sub></td>
    <td valign="top"><b>Adobe 后置执行</b><br><sub>未来通过能力探测和受限 Adapter 读取或执行；未验证能力只输出计划或交换文件。</sub></td>
  </tr>
</table>

## 素材工作流

1. **导入与登记**：建立素材身份和来源，不改变磁盘上的原始文件。
2. **搜索与分析**：按文本、标签、人物、画面或时间证据定位素材。
3. **虚拟组织**：把结果放入虚拟素材箱、自由画布或用户集合。
4. **审查候选**：查看 Agent 计划、证据、置信度和权限要求，决定批准、拒绝或修改。
5. **后置执行**：只有能力已被实机验证且用户明确授权时，才允许向 Adobe 宿主提交受限写入。

## 当前边界

Gate D 已通过，Tier-1 契约集为 `FROZEN / READY`。这表示治理、Schema、跨语言绑定和验证基线已冻结，不表示全部生产能力已经接入。

当前 React / MUI 客户端仍以确定性 Mock 展示工作流，面向 `1920x1080` 桌面验收，不提供移动端布局。UI 中出现的素材、分析、任务和权限状态是可重复 Fixture；界面可见不等于真实文件 IO、数据库、模型网络或 Adobe Adapter 已经可用。

当前能力边界如下：

- Pi Agent Core 是唯一 Agent 引擎；隔离服务默认使用 deterministic faux Provider，不联网。
- Rust workspace 已提供素材 Domain、Ports、Application facade 和结构 boundary，但真实持久化与生产装配仍按切片接入。
- 仓库中的 Tauri 与 Adobe 内容属于 Spike 或设计基线，不能当作已发布桌面宿主或插件。
- Premiere / AE 观测与写入必须来自同一快照、通过能力探测并接受权限门禁；未通过时只生成 `EditPlan`、`MotionPlan`、EDL、XML 或 JSON。

## 技术结构

| 层 | 技术与职责 |
| --- | --- |
| 交互客户端 | React 18、TypeScript、Vite、MUI / Emotion、Lucide |
| 核心领域 | Rust 2024 workspace，素材身份、上下文、提案、权限与审批证据 |
| Agent 服务 | `@earendil-works/pi-agent-core`，受限 Asset Context Package 与 Provider 隔离 |
| 契约基线 | Tier-1 JSON Schema、Fixture Catalog、TypeScript / Rust / Python / UXP 绑定 |
| Adobe 边界 | Premiere / AE Observation、ContextCompiler、Review / Patch 与能力 Spike |

## 本地运行

安装根工作区依赖并执行完整确定性验证：

```powershell
npm install
npm run verify:all
```

启动 React 客户端：

```powershell
npm run dev:client -- --host 127.0.0.1 --port 18767 --strictPort
```

访问 `http://127.0.0.1:18767`。该客户端只消费本地 Fixture，不需要数据库、模型密钥或 Adobe 应用。

单独验证 Rust Core：

```powershell
npm run verify:core
```

`verify:all` 会执行契约测试、Gate D readiness、Pi Agent 服务验证和客户端生产构建。当前客户端验证证据见 [`EV-CLIENT-UI-001`](./docs/verification/EV-CLIENT-UI-001.md)。

## 文档入口

- [需求与技术规格](./Agent-Media-Production-Requirements-v0.2.md)
- [整体结构](./Agent-Media-Production-Overall-Structure-v0.2.md)
- [项目交付规划](./Agent-Media-Production-Project-Plan-v0.1.md)
- [V1 范围基线](./docs/product/V1-Scope-Baseline-v0.1.md)
- [ADR 索引](./docs/decisions/README.md)
- [Tier-1 契约](./contracts/README.md)
- [Fixture Catalog](./docs/fixtures/README.md)
- [Agent Runtime 与 Adobe Spike](./docs/spikes/README.md)
- [React 客户端](./apps/client/README.md)

历史版本统一保存在 [`docs/archive`](./docs/archive/README.md)。

## 许可

ShadowStudio 基于 [Apache License 2.0](./LICENSE)。第三方代码、模型权重、训练数据和独立素材继续服从各自条款。

项目仓库：[AngleNaris/ShadowStudio](https://github.com/AngleNaris/ShadowStudio)
