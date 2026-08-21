# CR-2026-004：采用 Pi Agent Core 并切换为素材 Agent 优先

> 状态：`ACCEPTED`
> 提出日期：2026-08-21
> 提出人：繁星 / 安蕊阿晨星
> 决策人：PO / ARCH
> 目标 Gate：Gate D 后首个真实功能阶段

## 1. 目标与用户价值

在 Adobe 集成之前交付 ShadowStudio 自身可用的素材整理能力：用户能够
导入、搜索、理解和虚拟组织素材，并由 Agent 生成可审核的集合与标签
提案。采用成熟 Agent runtime，避免重复实现 turn loop、工具调度、事件流
和取消机制。

## 2. 范围

### 新增或调整

- 唯一 Agent 引擎固定为 Pi Agent Core。
- Rust Core 与 Pi Agent Core 的所有权边界。
- 素材 Agent 先于 Adobe Observation/Mutation 的交付顺序。
- 原生 Windows 隔离 Spike 和升级验证基线。

### 明确不包含

- 多 Agent 引擎切换或 DeepSeek Harness 兼容层。
- 真实模型 API、素材索引、数据库、桌面壳或 Adobe Adapter。
- 任意文件系统、Shell、脚本或物理素材修改工具。

## 3. 关联项

| 类型 | ID 或路径 | 影响 |
| --- | --- | --- |
| Requirement | `Agent-Media-Production-Requirements-v0.2.md` | 增加唯一引擎与素材优先口径 |
| ADR | ADR-001、ADR-010、ADR-016 | 区分系统权威、Provider 与 Agent loop |
| Work Package | PA0、FND、M1、M2、M0B | PA0/M1/M2 前移，Adobe M0B 后置 |
| Risk | Agent 状态双写、工具越权、Windows 取消清理 | 由 Rust 权威和隔离 Spike 控制 |
| Evidence | `docs/spikes/Pi-Agent-Core-Windows-v0.1.md` | Spike 通过，不代表生产能力 |

## 4. 影响分析

| 领域 | 结论 |
| --- | --- |
| Tier-1 契约 | 本轮无 Schema 变更；后续增加 Agent IPC 时走兼容新增 |
| Tier-2 契约 | Adobe Tier-2 内容不变，仅调整排期 |
| UI 与核心流程 | 现有 Mock UI 不变；真实接入优先替换素材 Agent 路径 |
| Fixture 与测试 | 新增隔离 Pi Spike；不改现有候选基线 |
| 数据与迁移 | 无生产数据或迁移 |
| 隐私与权限 | Pi 无直接副作用权；所有执行仍经过 Rust Policy/Grant |
| Adobe / 模型 Spike | Adobe 后置；模型作为 Pi Provider，不是 Agent 引擎 |
| 许可证与分发 | Pi 包为 MIT；核心项目许可证不变 |
| 发布与回滚 | 删除隔离 Spike 和撤销本 CR 即可回滚，不影响当前产品运行时 |

## 5. 方案与取舍

选择 Pi Agent Core，而不是自研框架或 DeepSeek Harness。代价是
ShadowStudio 仍需实现自己的领域工具、Policy、Journal 和 Windows
进程宿主；这些本来就是产品必须持有的权威能力，不应交给 Agent 框架。

## 6. 工作量与关键路径

- 新增或变化的工作包：PA0 Pi Runtime、FND、M1/M2 Asset Agent。
- 对 Gate 和里程碑的影响：Gate D 状态不变；Adobe Gate E 后移。
- 估算变化：先交付素材价值，减少 Adobe Spike 对首个闭环的阻塞。
- Owner：ARCH / CORE / AGENT / MEDIA。

## 7. 验收与证据

- 验收条件：ADR-016 接受；Spike 自动验证通过；当前验证无回归。
- 测试：Spike verify、Rust Core、Gate D readiness、全量 verify。
- Evidence ID：`SPK-PI-001`。
- 失败与降级处理：Pi 不可用时保留手动素材组织与确定性搜索，不启用
  Agent 提案入口。

## 8. 决定

`ACCEPTED`

决定理由：Pi Agent Core 与现有 Rust 权威边界冲突最小，能够最快形成
可审计、可取消、可批准的素材整理 Agent 闭环。

## 9. 基线更新

- [x] Requirements
- [x] Overall Structure
- [x] Project Plan
- [x] ADR / Contracts
- [x] Fixture / Tests
- [x] Risk / Estimate
