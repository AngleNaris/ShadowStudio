# ShadowStudio 项目交付规划

> 文档版本：0.1  
> 日期：2026-08-10  
> 当前阶段：M0A-04 低保真 UI
> 计划状态：READY_FOR_REVIEW  
> 当前执行约束：只允许文档与无依赖静态低保真原型；不创建应用工程、插件、数据库、模型、网络或真实 Adapter
> 产品负责人：繁星  
> 文档维护：安蕊阿晨星 / Codex  
> 关联需求：[Agent-Media-Production-Requirements-v0.2.md](./Agent-Media-Production-Requirements-v0.2.md)  
> 关联结构：[Agent-Media-Production-Overall-Structure-v0.2.md](./Agent-Media-Production-Overall-Structure-v0.2.md)  
> 修订依据：[Agent-Media-Production-Architecture-Review-v0.1.md](./Agent-Media-Production-Architecture-Review-v0.1.md)

## 1. 文档目标

本文档把需求、架构和评审结论转换为可执行的交付计划，回答以下问题：

- 当前先完成什么，暂时不做什么。
- M0A、M0B、M1 至 M5 各自有哪些工作包。
- 工作包之间有什么依赖，哪些位于关键路径。
- 每个阶段需要提交什么证据，怎样判断通过或停止。
- 哪些决策必须在指定 Gate 前完成。
- 需求、设计、实现、测试和发布如何保持可追溯。
- 风险触发后由谁决定降级、暂停或重开。

本文档不替代需求和架构。需求定义“必须实现什么”，结构文档定义“系统如何分层”，本计划定义“按什么顺序交付并证明完成”。

## 2. 文档优先级

出现冲突时按以下顺序处理：

1. 用户最新明确决定。
2. 已批准 ADR。
3. 本项目计划的阶段与 Gate 规则。
4. 需求 v0.2 的产品与验收要求。
5. 整体结构 v0.2 的架构约束。
6. 架构评审 v0.1 的问题分析。
7. 历史版本文档。

发现冲突不得静默选择其中一份。必须登记变更请求，明确受影响的需求、契约、Fixture、测试和 Gate。

## 3. 当前基线

### 3.1 已确定

| 主题 | 当前基线 |
| --- | --- |
| 产品形态 | Windows 11 本地开源 Agent 应用 |
| 编辑事实来源 | Premiere Pro 与 After Effects |
| 产品边界 | 不自研 NLE、多轨时间线、关键帧或合成编辑器 |
| 核心编排 | Rust Core Host |
| Domain 规范实现 | Rust |
| 桌面壳 | 只负责窗口与 IPC 转发；Tauri/Electron 待 M0B |
| UI | React + TypeScript，紧凑、直角、工业风 |
| 素材箱 UI | Premiere Project Panel 心智的虚拟素材箱；树 + List / Icon / Freeform；不移动源文件、不直接写 Premiere Bin |
| 契约 | `contracts/` 语言中立单一真源 |
| 契约冻结 | M0A 冻结 Tier-1；M0B 冻结 Tier-2 |
| 本地模型 | ASR、OCR、视觉、人物分析默认本地 |
| LLM | 仅用户配置的 API |
| 执行权限 | 只读计划 / 执行前询问 / 完全访问 |
| 云数据权限 | 与执行权限正交，默认禁用 |
| Adobe 写入 | 必须预检、授权、执行、回读、审计和恢复 |
| AE 自动布局 | M4 交付受限的确定性布局原语；具体坐标空间、冲突策略和任务清单由 S2/Tier-2 冻结 |
| 核心许可证 | `Apache-2.0` |
| V1 UI 范围 | 完整 V1 页面一次设计，真实功能按里程碑分阶段实现 |
| UI 扩展 | 注册式导航、工作区和检查器；全局任务与状态槽位保持稳定 |

### 3.2 尚未确定

| ADR | 决策 | 截止点 | 未完成时的处理 |
| --- | --- | --- | --- |
| ADR-008 | Tauri 2 或 Electron | Gate E | 不创建正式桌面壳 |
| ADR-010 | 云 LLM Provider 最小协议 | Gate D | Tier-1 不冻结 LLM 计划入口 |
| ADR-011 | Premiere UXP 可用写能力 | Gate E / S1 | 只输出 EDL/XML/JSON |
| ADR-012 | AE 模板脚本、布局原语与任意脚本审批边界 | Gate E / S2 | 只输出脚本与 MotionPlan 工件 |
| ADR-013 | 数据集、样本量、阈值、统计口径和责任人 | S4-S6 前 | 不承诺自动识别指标 |
| ADR-014 | DPAPI/CNG、TPM 或其他项目密钥方案 | S7 前 | 不启用受保护项目数据 |

### 3.3 架构评审落实状态

| 评审项 | 结构状态 | 项目计划动作 |
| --- | --- | --- |
| C1、C3-C5 | 已在结构 v0.2 解决 | 作为 Gate A-D 强制约束 |
| H1-H7、M1、M3-M5、M7 | 已在结构 v0.2 解决 | 转换为工作包和验证证据 |
| C2 契约落地 | 规则已定义，产物未建立 | M0A-03、M0A-07、M0A-09 |
| H8 错误码目录 | 规则已定义，目录未建立 | M0A-03 |
| M2 架构守卫 | 检查原则已定义，脚本未建立 | M0A-09 |
| M6 ADR | ADR-001 至 ADR-010 已建立；ADR-011 至 ADR-014 按 Spike 截止点待建立 | M0A-01 与对应 Spike |

## 4. 当前执行模式

PLAN-01 与 Gate A 已完成，当前进入 **M0A-04 低保真 UI**。当前允许：

- 同步需求、结构、计划、ADR、范围与 Gate 证据。
- 完成 M0A-02 信息架构和 M0A-03 Tier-1 契约目录设计。
- 创建无需安装依赖、无需开发服务器的静态低保真 UI。
- 使用固定内存数据演示导航、虚拟素材箱、面板折叠、状态、权限和降级位置。

当前不允许：

- 创建 `contracts/` 真源、`crates/`、`apps/`、`workers/` 或 `bridges/` 工程。
- 创建 React、Rust、Python、UXP、ExtendScript 或数据库代码。
- 安装项目依赖。
- 接入文件系统、SQLite、网络、云 LLM、模型或 Adobe。
- 启动开发服务器、模型、Adobe 自动化或持续进程。

低保真评审通过后才能进入 M0A-05 视觉系统。结构文档允许 M0A 后期建设契约沙盒和纯逻辑实现，不代表本轮自动开始这些代码工作包。

## 5. 范围基线

### 5.1 V1 必须形成的闭环

```text
素材授权与索引
→ 自然语言搜索与证据回指
→ 转写、NG、人物等候选分析
→ 用户审阅与修正
→ EditPlan / MotionPlan
→ 权限与副作用确认
→ Premiere / AE 执行或标准工件降级
→ 回读验证
→ 审计、冲突、撤销或恢复
```

### 5.2 V1 明确不包含

- 自研多轨时间线。
- 自研关键帧、调色、混音和完整特效编辑器。
- 静默执行任意 LLM 生成脚本。
- 静默删除、覆盖、移动或重命名源素材。
- 未经评测就宣称可靠人物识别、全自动 NG 或全自动剪辑。
- 同时长期维护 Tauri 与 Electron 两套桌面壳。
- 团队协作、云 DAM、多租户和服务器版。

### 5.3 范围变更规则

任何新增功能必须提交 `CR-<年份>-<序号>`，至少包含：

- 目标与用户价值。
- 关联需求 ID。
- 对 Tier-1/Tier-2 契约的影响。
- 对 UI、Fixture、Spike、数据、隐私、许可证和发布的影响。
- 工作量与关键路径变化。
- 接受、延后、替换或拒绝的决定。

Gate D 后修改 Tier-1 必须增加契约版本并提供 Fixture 迁移；Gate E 后修改 Tier-2 必须更新 Capability Matrix、降级路径和 S1/S2/S3 证据。

## 6. 状态与完成定义

### 6.1 工作包状态

```text
NOT_STARTED
IN_PROGRESS
BLOCKED
READY_FOR_REVIEW
ACCEPTED
SUPERSEDED
```

只有同时满足以下条件，工作包才可标记 `ACCEPTED`：

- 产物存在并可打开。
- 验收条件全部通过。
- 必要证据有稳定路径和 ID。
- 关联需求、ADR、风险和测试已回链。
- 未解决问题已经登记，不以口头备注代替。

### 6.2 证据 ID

统一使用：

```text
EV-<GATE或MILESTONE>-<三位序号>
```

示例：

- `EV-GATE-D-001`：Tier-1 Schema 校验结果。
- `EV-S1-003`：Premiere 固定 Fixture 100 次执行报告。
- `EV-M3-006`：重试未产生重复片段的 E2E 证据。

计划中的证据默认存入 `docs/verification/`；实现后不得只保留在聊天、终端滚屏或个人临时目录。

## 7. 工作分解

### 7.1 PLAN-01 文档闭环

| WP | 工作 | 输入 | 产物 | 退出条件 | 状态 |
| --- | --- | --- | --- | --- | --- |
| PLAN-01-01 | 恢复历史决策 | 指定会话 | 决策摘要 | 产品边界和 UI-first 顺序无遗漏 | ACCEPTED |
| PLAN-01-02 | 审查建议落实核对 | Review v0.1、Structure v0.2 | 解决状态矩阵 | C/H/M 全部归类 | ACCEPTED |
| PLAN-01-03 | 需求口径同步 | Requirements v0.1、Structure v0.2 | Requirements v0.2 | Rust、Tier、枚举、所有权、Registry 一致 | ACCEPTED |
| PLAN-01-04 | 可执行项目计划 | 三份当前文档 | 本文档 | WBS、Gate、证据、RACI、风险、发布闭合 | ACCEPTED |

### 7.2 M0A 结构、契约与 UI 基线

| WP | 工作 | 前置 | 主要产物 | 核心验收 | 状态 |
| --- | --- | --- | --- | --- | --- |
| M0A-01 | Gate A 决策准备 | PLAN-01 | ADR-001 至 ADR-010、范围基线、CR 模板 | ADR-007/009 有决定；其余有截止点 | ACCEPTED |
| M0A-02 | 信息架构 | Gate A | 页面地图、导航树、核心流程、状态矩阵 | V1 任务全部有入口；不出现隐性 NLE | READY_FOR_REVIEW |
| M0A-03 | Tier-1 契约目录设计 | Gate A | Schema 清单、枚举、错误码、Policy Matrix、canonicalization 规范 | 契约对象、版本、生产者、消费者完整 | READY_FOR_REVIEW |
| M0A-04 | 低保真线框 | M0A-02 | [主工作区与关键流程线框](./docs/ui/low-fidelity/index.html)、[初始证据](./docs/verification/EV-M0A-04-001.md)、[素材箱修订证据](./docs/verification/EV-M0A-04-002.md) | 空、错、加载、权限、降级均有位置；素材箱树与三视图可操作 | READY_FOR_REVIEW |
| M0A-05 | 视觉系统 | M0A-04 | Token、组件状态、工业风规范 | 全直角；1366x768 无重叠；键盘焦点清晰 | NOT_STARTED |
| M0A-06 | 高保真关键页 | M0A-03 至 05 | 素材、搜索、计划、人物、执行、审计、设置 | 每个动作对应 Command 与 `capabilityId` | NOT_STARTED |
| M0A-07 | Fixture 与覆盖设计 | M0A-03、M0A-06 | `catalog.json` 设计、场景清单、事件序列 | 非 Happy Path 覆盖矩阵完整 | NOT_STARTED |
| M0A-08 | 契约沙盒 | M0A-03、M0A-07 | 浏览器原型、Mock Adapter、错误注入 | 只依赖契约生成物、Fixture、Mock | NOT_STARTED |
| M0A-09 | Tier-1 验证与冻结 | M0A-03、M0A-08 | D1-D10 守卫、权限穷举、哈希向量、S7 契约级验证、S8 工具契约边界、冻结清单 | Gate D 全部证据通过 | NOT_STARTED |

当前 M0A-04 不执行 M0A-08、`contracts/` 真源或任何真实功能代码工作包。静态 HTML 只用于低保真交互走查。

M0A-01 是 Gate A 的准备工作，不是 Gate A 通过后的任务。Gate A 通过后才启动 M0A-02 与 M0A-03。本计划额外要求 ADR-007/009 在 Gate A 前完成，属于对整体结构 v0.2 Gate A 最低条件的加严。

### 7.3 M0B 技术 Spike 与 Tier-2

| WP | Spike | 主要问题 | 通过证据 | 失败降级 |
| --- | --- | --- | --- | --- |
| M0B-01 | S1 Premiere UXP | 写 API、对象 ID、事务、幂等、漂移、断桥 | 固定 Fixture 100 次，成功率不低于 95%；重试无重复对象 | EDL/XML/JSON |
| M0B-02 | S2 After Effects | `afterfx`、`aerender`、脚本错误、进程归属、取消；2D/3D 与父级坐标；关键帧/表达式冲突；网格布局误差 | 只改 Agent 副本；2 列 × 4 行混合比例 Fixture 的 `FIT`/`COVER`、间距与回读通过；结构化错误；取消后只清理归属进程 | JSX/MotionPlan 工件，对未证明的父级或 3D 布局标记 `PLAN_ONLY`/`DISABLED` |
| M0B-03 | S3 时间轴 | CFR/VFR、drop-frame、多声道、旋转、代理 | 切点回指 PTS；误差不超过冻结阈值 | 只输出审核计划 |
| M0B-04 | 桌面壳与 IPC | Tauri/Electron、内嵌/Sidecar、Named Pipe、ACL | ADR-008；启动、握手、退出、崩溃清理证据 | 保留契约沙盒 |
| M0B-05 | Tier-2 冻结 | 具体能力、dry-run、补偿、降级工件；`ae.layout.*` 任务、坐标空间、冲突策略与误差门槛 | Capability Matrix、版本与 Gate E 证据 | 对应动作 `PLAN_ONLY` 或 `DISABLED` |

M0B 只验证最危险的不确定性，不扩展完整业务功能。

### 7.4 实现基础工作包

需求文档把 M1-M5 按用户价值分组，但以下基础能力不能拖到 M5：

| WP | 工作 | 必须早于 |
| --- | --- | --- |
| FND-01 | Core Host 装配、IPC、版本握手 | M1 |
| FND-02 | Project、Settings、Permission、Grant | M1 |
| FND-03 | Journal、Projection、Task、Audit 最小闭环 | M1 |
| FND-04 | Process Supervisor、Job Object、临时目录与资源配额 | M1 |
| FND-05 | Secret Store、日志脱敏、禁云网络守卫 | 首次 LLM/API 接入 |

M5 完成的是高级审计、50 步复合撤销、10 个 Adobe 快照、诊断和发布，不是第一次引入 Journal 或权限。

### 7.5 M1 本地素材库

| WP | 工作 | 产物 | 验收 |
| --- | --- | --- | --- |
| M1-01 | 项目与目录授权 | 项目创建、授权根目录、路径策略 | 未授权路径不可读写 |
| M1-02 | 导入与增量索引 | 素材索引、离线/损坏状态 | 变化可增量识别，不静默跳过 |
| M1-03 | 媒体元数据与代理 | ffprobe 元数据、缩略、波形、代理 | 失败有错误码和降级 |
| M1-04 | FTS、过滤与基础 Embedding | 混合查询与可复现排序 | 相同 revision/config 返回相同排序 |
| M1-05 | 自适应截图与 Contact Sheet | 采样证据 | 运行 S5；不作为人物向量来源 |
| M1-06 | 素材 UI 接入 | Premiere Project Panel 心智素材箱：树、List / Icon / Freeform、路径历史、搜索过滤排序、缩略图尺寸和检查器 | 500+ 项虚拟化；视图与排序状态可复现；空错加载离线态完整；只做虚拟组织，不移动源文件或直接写 Premiere Bin |

### 7.6 M2 转写、NG 与人物

| WP | 工作 | 前置 Spike | 产物 | 验收边界 |
| --- | --- | --- | --- | --- |
| M2-01 | ASR 与逐字对齐 | S3、S4 | Transcript revision、导出格式 | 对齐失败降级，不伪造逐字时间 |
| M2-02 | NG 候选 | S4 | 候选、证据、置信度、审核状态 | 未达数据集阈值不自动接受 |
| M2-03 | 声纹与 Diarization | S6 | 匿名 Voice Cluster | Unknown 优先 |
| M2-04 | 人脸轨迹与聚类 | S6 | Face Track / Cluster | 低质量样本拒绝或降权 |
| M2-05 | Active Speaker | S6 | 候选列表与分项分数 | 不强行选择接近候选 |
| M2-06 | 人物审核 UI | M2-03 至 05 | 合并、拆分、命名、锁定、撤销 | 人工 `LOCKED` 不被模型覆盖 |

S4-S6 启动前必须批准 ADR-013。没有数据集、统计口径和责任人时，M2 只能交付候选流程，不能交付自动准确率承诺。

### 7.7 M3 Premiere 粗剪

| WP | 工作 | 前置 | 产物 | 验收 |
| --- | --- | --- | --- | --- |
| M3-01 | EditPlan 编译与哈希 | Gate D、S8 | 可审阅、可过期、可签名计划 | 批准后修改会被拒绝 |
| M3-02 | 计划预览与权限确认 | M3-01 | Diff、风险、Grant、快照说明 | 未授权动作数量为 0 |
| M3-03 | Premiere 执行 | S1、S3 | 新建粗剪序列、Marker、字幕 | 不覆盖原序列；重复对象为 0 |
| M3-04 | 回读与漂移 | M3-03 | 对象 ID、位置、状态、审计 | `PROJECT_DRIFT` 立即停止后续写入 |
| M3-05 | 恢复与降级 | M3-03 | 补偿、快照或 EDL/XML/JSON | 失败不伪装成功 |

### 7.8 M4 After Effects

| WP | 工作 | 前置 | 产物 | 验收 |
| --- | --- | --- | --- | --- |
| M4-01 | MotionPlan | Gate D、S8 | 可审阅计划与参数 | 任意脚本默认只作为工件 |
| M4-02 | 模板与受限原语 | S2、ADR-012 | 模板 Manifest、白名单操作 | 只改 Agent 副本/Comp |
| M4-03 | 确定性元素布局 | M4-01、M4-02、S2 | `align`、`distribute`、`grid`、`fit_to_cell`、`equalize_size`、`set_gap`、`center_in_comp`；布局预览与 Transform 回读 | 8 张混合比例照片按 2 列 × 4 行固定间距排布；`FIT`/`COVER` 均通过；原 Comp 不变；误差不超过 S2 冻结门槛 |
| M4-04 | Transform 冲突与坐标边界 | M4-03 | 关键帧/表达式冲突、父子 local/world transform、2D/3D Capability 降级 | 既有动画不被静默覆盖；保持 `parentId`；未证明场景为 `PLAN_ONLY`/`DISABLED`；拒绝或漂移时 0 写副作用 |
| M4-05 | 工程整理 | M4-02 | 导入、命名、分组、缺失检查 | 错误可定位到步骤和对象 |
| M4-06 | `aerender` | M4-02 | 渲染任务、日志、产物 | 取消后不遗留归属进程 |
| M4-07 | Premiere 往返 | M3-03、M4-06 | 渲染产物导入或定位 | 失败可退回独立产物 |

M4 自动布局最小证据包：

- `EV-M4-001`：布局 preview，记录 Comp、Layer 顺序、Cell、边距、间距以及预计 Position/Scale。
- `EV-M4-002`：2 列 × 4 行 `FIT`/`COVER` 执行与回读，证明位置和间距误差未超冻结门槛。
- `EV-M4-003`：关键帧、表达式、父级和 3D 图层冲突矩阵，证明未支持场景不会静默写入。
- `EV-M4-004`：原 Comp 未变、未授权动作 0、副作用 0，以及相同 `planHash + idempotencyKey` 重试重复对象 0。

### 7.9 M5 审计、恢复与发布

| WP | 工作 | 产物 | 验收 |
| --- | --- | --- | --- |
| M5-01 | Journal Replay 与冲突 | 重放器、冲突记录 | 固定事件集重放 hash 100% 一致 |
| M5-02 | 复合撤销与 Adobe 快照 | 50 步撤销、10 个快照 | 隐私删除不得被 replay 或 undo 恢复 |
| M5-03 | 诊断与隐私 | 脱敏诊断包、出站 manifest | 禁云时项目数据离机 0 字节 |
| M5-04 | 构建与供应链 | 安装包、许可证、SBOM、模型清单 | 依赖与模型许可证可追溯 |
| M5-05 | 安装、升级和回滚 | 安装/升级/恢复流程 | 失败可回到上一可用版本 |
| M5-06 | 真实环境 E2E | Windows 11 + Adobe 目标版本证据 | Gate G 全部通过 |

## 8. Spike 路由

| Spike | 安排 | 阻断对象 |
| --- | --- | --- |
| S1 Premiere UXP | M0B | Tier-2、M3 |
| S2 After Effects | M0B | Tier-2、M4 |
| S3 时间轴 | M0B | Tier-2、M2、M3 |
| S4 ASR、对齐与 NG | M2 开始前 | M2-01、M2-02 |
| S5 自适应采样 | M1-05 前 | M1-05 |
| S6 人物身份 | M2-03 前 | M2-03 至 M2-06 |
| S7 Journal 与 Undo | Gate D 前完成契约、权限与测试向量验证；FND-03 前完成最小运行时 replay；M5 前完成隐私删除、撤销与恢复全量验证 | Gate D、M1、M5 |
| S8 Agent 工具披露 | M3-01/M4-01 前 | LLM 计划生成 |

## 9. 依赖与关键路径

```mermaid
flowchart LR
    PLAN["PLAN-01 文档闭环"] --> A0["M0A-01 Gate A 决策准备"]
    A0 --> A["Gate A 结构基线"]
    A --> IA["UI 信息架构与视觉"]
    A --> C1["Tier-1 契约设计"]
    IA --> PROTO["Fixture + 契约沙盒"]
    C1 --> PROTO
    PROTO --> D["Gate D Tier-1 冻结"]
    D --> S1["S1 Premiere"]
    D --> S2["S2 AE"]
    D --> S3["S3 时间轴"]
    D --> SH["桌面壳与 IPC Spike"]
    S1 --> E["Gate E Tier-2 冻结"]
    S2 --> E
    S3 --> E
    SH --> E
    E --> FND["Core / Journal / Permission 基础"]
    FND --> M1["M1 素材库"]
    M1 --> M2["M2 转写与人物"]
    M2 --> M3["M3 Premiere 粗剪"]
    E --> M4A["M4 AE 独立链路"]
    M3 --> M4B["M4 Premiere 往返"]
    M4A --> M4B
    M3 --> M5["M5 发布"]
    M4B --> M5
```

主关键路径：

```text
PLAN-01
→ M0A-01 Gate A 决策准备
→ Gate A
→ Tier-1 + UI 原型
→ Gate D
→ S1/S2/S3/壳 Spike
→ Gate E
→ FND
→ M1
→ M2
→ M3
→ M4 往返
→ M5
→ Gate G
```

S1、S2、S3 和桌面壳 Spike 应并行。M4 的 AE 独立链路可以在 M3 前并行推进，但“渲染后导回 Premiere”必须等待 M3 的 Premiere 执行与回读能力。

## 10. Gate 与证据包

| Gate | Entry | Exit | 必需证据 | No-Go 动作 |
| --- | --- | --- | --- | --- |
| Gate A 结构 | PLAN-01 与 M0A-01 完成 | 范围、核心架构、ADR-007/009、所有权明确 | [EV-GATE-A-001](./docs/verification/EV-GATE-A-001.md) | `PASSED` |
| Gate B 信息架构 | Gate A | 页面、入口、状态和核心流程完整 | 页面地图、流程图、状态矩阵 | 不进入高保真 |
| Gate C UI 原型 | Gate B | 主流程和非 Happy Path 可操作 | 原型走查、Fixture 覆盖矩阵、视觉检查 | 修正交互或能力暗示 |
| Gate D Tier-1 | Gate C | Schema、枚举、错误、Policy、哈希、D1-D10 通过 | CI 报告、冻结清单、基线 SHA | 不启动 M0B |
| Gate E Tier-2 | Gate D + S1/S2/S3/壳 Spike | Capability Matrix 与降级路径冻结 | Spike 报告、ADR-008/011/012、矩阵 SHA | 禁用失败能力 |
| Gate F 功能增量 | 对应真实 Adapter 完成 | Contract、集成、Fixture Replay、E2E、恢复通过 | 每 WP 的测试与审计证据 | 不合并到发布候选 |
| Gate G 发布 | M1-M5 目标范围完成 | 权限、幂等、时间轴、禁云、Journal、安装回滚通过 | Release Evidence Pack | 不发布或缩小范围 |

Gate 失败必须记录：

- 失败的 Exit 条件。
- 证据 ID。
- 责任工作包。
- 修复或降级决定。
- 重开 Gate 的前置条件。

## 11. 需求与验证追踪

实施后建立以下矩阵：

| Req ID | WP | Contract/ADR | Test ID | 命令或步骤 | Evidence ID | Owner | 状态 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| FR-ASSET-001 | M1-02 | 路径与 Asset Schema | 待建立 | 待建立 | 待建立 | Asset | NOT_STARTED |
| SEC-PERMISSION | FND-02 | ADR-006、Policy Matrix | 待建立 | 权限组合穷举 | 待建立 | Core/Security | NOT_STARTED |
| INT-PREMIERE | M0B-01、M3 | ADR-011、Tier-2 | 待建立 | 固定 Fixture 100 次 | 待建立 | Adobe | NOT_STARTED |
| INT-AE | M0B-02、M4 | ADR-012、Tier-2 | 待建立 | 副本、2 列 × 4 行布局、`FIT`/`COVER`、Transform 冲突、父级/3D、回读、幂等、错误与取消验证 | EV-M4-001 至 004 | Adobe | NOT_STARTED |
| DATA-REVISION | FND-03、M5 | Journal Schema、ADR-014 | 待建立 | Replay 与隐私删除 | 待建立 | Core/Data | NOT_STARTED |

规则：

- 每个实现任务至少引用一个需求 ID。
- 每个高风险需求至少有一个自动化测试和一个失败路径。
- 每条 Release Gate 证据必须可回指提交、环境、数据集和命令。
- 重跑后若结论变化，保留旧证据并创建新版本，不覆盖历史。

## 12. 角色与 RACI

当前先按职责定义角色，具体人员在 Gate A 前补齐。

| 角色 | 职责 |
| --- | --- |
| PO | 产品范围、优先级、用户验收；当前为繁星 |
| ARCH | 架构、ADR、契约边界、跨文档一致性 |
| UX | 信息架构、交互、视觉、可访问性 |
| CORE | Rust Core Host、Policy、Journal、Projection、Undo |
| CLIENT | 桌面壳、React UI、IPC |
| MEDIA | FFmpeg、ASR、OCR、视觉、人物模型 |
| ADOBE | Premiere UXP、AE Script、Capability Matrix |
| QA | 测试策略、数据集、E2E、证据包 |
| SEC/REL | 隐私、密钥、进程、SBOM、签名、发布与回滚 |

| 决策或 Gate | A | R | C | I |
| --- | --- | --- | --- | --- |
| 范围基线 | PO | ARCH | UX、CORE、ADOBE | 全体 |
| Tier-1 冻结 | ARCH | CORE、CLIENT | QA、SEC/REL | PO |
| Tier-2 冻结 | ARCH | ADOBE | CORE、CLIENT、QA | PO |
| 模型阈值 | PO | MEDIA、QA | ARCH、SEC/REL | UX |
| 发布 | PO | SEC/REL、QA | CORE、CLIENT、MEDIA、ADOBE | 全体 |

`A` 只能有一个。角色未有人承担时，对应工作包不得进入 `IN_PROGRESS`。

## 13. 估算与排期

### 13.1 估算规则

- 工作包使用三点估算：乐观 O、最可能 M、悲观 P。
- 计划值使用 `(O + 4M + P) / 6`。
- Adobe、模型、许可证和 Windows 原生能力按高不确定性处理。
- 每个 Gate 后重新估算，旧估算保留用于偏差复盘。
- 未完成 ADR 或 Spike 的工作不承诺固定日期。

### 13.2 粗略区间

以下只是范围量级，不是发布日期承诺：

| 团队形态 | 当前完整 V1 范围 |
| --- | --- |
| 4 至 5 个有效角色并行 | 约 26 至 38 周 |
| 2 至 3 名全栈工程师兼任多角色 | 约 38 至 56 周 |

如果首发缩减人物身份、Active Speaker、AE 往返或高级撤销，可在 ADR-009 中重新计算。历史讨论中的更短估算不应继续作为承诺，因为当前需求已经增加了人物、权限、Journal、Capability、跨语言契约和发布门禁。

## 14. 风险登记

| 风险 | 触发器 | Owner | 立即动作 | 长期处理 |
| --- | --- | --- | --- | --- |
| Premiere 写能力不稳定 | 固定流程失败率高于 5% | ADOBE | 禁用直接执行 | EDL/XML/JSON 降级 |
| AE 进程不可归属 | 无法证明 PID/父子关系 | ADOBE、SEC/REL | 不终止进程 | 调整启动与 Job 管理 |
| AE 布局坐标不可靠 | 间距/位置超门槛，或父级/3D 回读与预期不一致 | ADOBE、QA | 禁用对应 `ae.layout.*` Capability | 拆分 2D/父级/3D 能力并扩充 S2 Fixture |
| 时间轴误差超阈值 | S3 任一关键样本超标 | CORE、ADOBE | 阻断粗剪执行 | 保留计划审核 |
| 契约漂移 | 手写类型或跨语言哈希不一致 | ARCH、CORE | Gate D 失败 | 修复 codegen/规范 |
| 权限漏判 | 穷举测试出现非预期 ALLOW | CORE、SEC/REL | 阻断全部写能力 | 修正 Matrix 与 Kernel |
| UI 虚构能力 | 动作无 `capabilityId` 或无降级 | UX、CLIENT | Gate C/E 失败 | Registry 统一裁决 |
| 模型指标不可复现 | 无数据集、脚本或版本记录 | MEDIA、QA | 不发布准确率承诺 | 批准 ADR-013 |
| 禁云失效 | 项目数据离机字节数非 0 | SEC/REL | 禁用所有云 Provider | 修复出站守卫 |
| 许可证不兼容 | 依赖或模型条款不允许分发 | ARCH、SEC/REL | 移出默认发行 | 替换或用户自装 |
| 范围持续膨胀 | 新需求进入关键路径且无 CR | PO | 暂停接收 | 走 CR 与基线重估 |

风险每个 Gate 至少复核一次。触发 No-Go 后，只有新的可验证证据可以重开，不能用口头判断覆盖。

## 15. ADR 与变更管理

ADR 状态：

```text
PROPOSED
ACCEPTED
REJECTED
SUPERSEDED
```

ADR 必须包含背景、约束、候选方案、决定、后果、验证方式和受影响文档。

变更流程：

```text
提出 CR
→ 影响分析
→ PO/ARCH 评审
→ 接受、延后、替换或拒绝
→ 更新需求/结构/计划/契约
→ 更新追踪矩阵与估算
→ 记录新基线
```

以下变化必须提交 CR：

- V1 In/Out 范围变化。
- 破坏性 Schema 变化。
- Tier-1/Tier-2 冻结后契约变化。
- 目标 Adobe/Windows 版本变化。
- 默认模型、云数据策略或许可证变化。
- Gate 阈值降低。

## 16. 发布、部署与回滚

### 16.1 发布产物

- Windows 安装包。
- 桌面壳、Core Host、Model Worker 和 Adobe Bridge 版本清单。
- 数据库与契约迁移清单。
- `LICENSE`、第三方 NOTICE、SBOM、模型与权重清单。
- 安装、首次启动、升级、卸载和恢复说明。
- 已验证 Windows/Adobe/硬件矩阵。
- Release Evidence Pack。

### 16.2 发布前检查

- 安装和升级不覆盖用户项目。
- 旧数据库与缓存有迁移或可重建路径。
- 失败升级可回到上一版本。
- Adobe 插件版本不兼容时进入 `VERSION_UNSUPPORTED`。
- 模型缺失时功能降级，不导致应用无法启动。
- 诊断包不含密钥、原始生物向量和未授权媒体。

### 16.3 回滚

应用回滚与项目数据回滚分开：

- 应用二进制回滚到上一已签名版本。
- 数据库优先前向兼容；破坏性迁移必须先备份并有恢复工具。
- Adobe 工程依赖副本、快照或补偿，不承诺由安装器自动恢复。
- 模型和缓存可以重建，但不得删除用户源素材。

## 17. 持续进程与资源回收

后续执行阶段，每个持续进程必须记录：

- 根 PID、父 PID。
- 启动命令和时间。
- 监听端口或管道。
- 用途和归属工作包。
- 停止方式。

测试完成、失败、取消或方案变化时，必须终止本任务拥有的完整进程树并复核端口、管道和临时目录。不得按进程名批量终止 Node、Python、浏览器或 Adobe；无法证明归属的进程不得操作。

## 18. 接下来执行顺序

当前已完成 Gate A，并将 M0A-02 至 M0A-04 推进到评审。后续顺序：

1. 评审信息架构、Tier-1 目录设计和低保真 UI。
2. 通过后进入 M0A-05 视觉系统。
3. 完成 M0A-06 高保真关键页。
4. 设计 Fixture Catalog 与非 Happy Path 覆盖矩阵。
5. 获得进入代码型 M0A 工作包的明确批准后，再创建契约真源、契约沙盒和纯逻辑实现。
6. Gate D 通过后开始 M0B S1-S3。

## 19. 本计划验收

本计划满足以下条件时可标记 `ACCEPTED`：

- 架构评审的全部 C/H/M 项都有解决状态或后续工作包。
- Requirements v0.2 与 Structure v0.2 在 Rust Core、Tier、枚举、所有权和 Capability 上一致。
- M0A、M0B、M1-M5 均有输入、产物、依赖、验收和 No-Go。
- S1-S8 都有明确路由，不再悬空。
- Gate A-G 有证据包和失败处置。
- 需求、测试和证据有统一追踪规则。
- 风险、ADR、CR、角色、估算、发布和回滚有明确机制。
- 当前阶段没有创建实际应用代码或遗留持续进程。
