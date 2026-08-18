# 开源自动剪辑与动效项目审计 v0.1

> 调查日期：2026-08-13
> 状态：`RESEARCH_SNAPSHOT`
> 说明：版本和仓库状态会变化；本表记录调查日可见的一手 README、官方样例和 GitHub Release 信息，不等同于本项目对第三方代码的许可证或生产验收。

## 1. 结论

现有开源项目通常不是“算法不够聪明”这么简单。它们大多只解决完整后期链路中的一个局部：

- 用音量或运动阈值删空白。
- 做转录、字幕、搜索或故事草稿。
- 把自然语言映射为一组 Adobe 命令。
- 批量创建 AE 图层、关键帧或渲染任务。

真正缺失的是同一个闭环：

```text
用户意图
→ 全片时空状态
→ 可验证计划
→ 受控宿主写入
→ 同快照结构/画面/声音回读
→ 用户关系型批注
→ Patch 再规划
→ 写后验证
```

因此效果不理想不能只靠“换更强 LLM”解决。产品必须补上意图契约、世界模型、宿主观测、事务/幂等、最终渲染验收和人类反馈闭环。

## 2. 项目对比

| 项目 | 调查日真实定位 | 有价值的可复用点 | 未覆盖的产品能力 | 调查日状态 |
| --- | --- | --- | --- | --- |
| [auto-editor](https://github.com/WyattBlue/auto-editor) | CLI 根据音量、运动等信号做 first pass，支持 speed/margin，并导出 Premiere XML、Resolve/FCP/Shotcut/Kdenlive 工件 | 音频/运动分析、label/margin、粗剪工件 | 无持久 Intent、叙事图、宿主完整状态、正式渲染回读、批注闭环 | `31.4.2`，2026-07-31 |
| [StoryToolkitAI](https://github.com/octimot/StoryToolkitAI) | 转录、Scene 索引、自然语言搜索、Story/Selection 和 EDL/XML/Fountain 输出 | 本地转录、语义检索、Scene/Speaker 索引、故事草稿 | Story 文本不是可验证 Intent Contract；EDL/XML 丢失完整轨道效果、几何和渲染状态；无同快照与 Patch 闭环 | `v0.25.1`，2025-02-20；README 自述 raw/unpolished，活跃度需复核 |
| [AutoSubs](https://github.com/tmoroney/auto-subs) | 本地 ASR、说话人分离、字幕编辑和 SRT/Caption/Text Layer 交接 | Whisper/Moonshine/Parakeet、diarization、字幕格式化、宿主导入流程 | 定位是字幕，不处理剪辑叙事、轨道/图层编排或最终画面验收 | `v3.8.0`，2026-07-21 |
| [Adobe UXP Premiere samples](https://github.com/AdobeDocs/uxp-premiere-pro-samples) | 官方 API 样例和参考面板，覆盖 Project、Sequence、Marker、Effect、Keyframe、Transcript、Import/Export 等 API 面 | TypeScript/UXP 调用方式、metadata、OAuth、API 探测 | 样例不是 Agent 产品；不含 Intent、世界模型、事务、回读验收和批注闭环 | 官方参考，无统一产品 Release |
| [premiere-pro-mcp](https://github.com/leancoderkavy/premiere-pro-mcp) | MCP + CEP/UXP 工具集合，可检查 Sequence/Clip/Effect、执行编辑、导出和抓帧 | 全量 inspect、幂等键、写后 re-query、显式 verification outcome、delivery hash、frame capture | 缺长期 Intent/叙事模型；结构与抓帧不是原子同快照；没有关系型批注再规划；README 仍要求真实宿主验证 | `v1.9.3`，2026-08-12 |
| [adb-mcp](https://github.com/mikechambers/adb-mcp) | AI ↔ MCP ↔ Node Proxy ↔ UXP 的 Adobe 控制 POC | 本地命令代理、UXP 桥接范式 | Premiere 能力受 API 限制；无完整状态、同快照、系统写后验证和反馈闭环 | `v0.85.4`，2025-08-07；POC |
| [after-effects-mcp](https://github.com/Dakkshin/after-effects-mcp) | ExtendScript 文件轮询桥，创建 Comp/Layer、设置 Transform、3D、Mask、Effect、Keyframe 和 Expression | AE 脚本命令面、图层/属性批处理 | README 未提供正式 render/readback/verify；轮询命令完成不等于工程与画面正确 | 无 GitHub latest release；功能以 README 为准 |
| [ae-motion-compiler](https://github.com/Volumetenrectify/ae-motion-compiler) | 程序化关键帧、表达式、Layer 管理和批量渲染框架 | 模板化动效、Renderer Manager、结构保留、队列管理 | 参数化模板不能理解项目意图和全片关系；Preview/Render Queue 状态不等于视觉验收；作者明确要求人工 refinement | 无 GitHub latest release；README 标注 2.4.2 |

## 3. 共性失败模式

### 3.1 AI 被当作命令选择器

Prompt 被直接映射成“剪掉静音”“创建图层”“设置关键帧”或某个 MCP 工具调用。用户的受众、表达意图、节奏、禁忌和验收条件没有变成长期可追踪对象。

结果是局部命令可能正确，成片仍然不对。

### 3.2 语义层与宿主状态层断裂

EDL、XML、SRT、CEP、UXP 或 ExtendScript 都只覆盖部分工程语义。轨道效果、嵌套、时间重映射、AE 图层依赖、色彩、第三方效果和当前未保存状态很容易丢失。

结果是 Agent 以为自己编辑的是 A，宿主真实状态已经变成 B。

### 3.3 写入不是事务

命令文件、轮询、CEP、QE 和脚本可能部分成功或静默忽略。大部分项目把“命令已发出”当成“修改成功”。

`premiere-pro-mcp` 已展示幂等键、写后 re-query 和显式错误的价值，但仍不能替代正式画面与同快照验证。

### 3.4 验证停在文件或进程层

“渲染任务完成”“文件存在”“SHA 正确”“抓到一张 PNG”只能证明工件存在，不能证明：

- Cut 是否在正确位置。
- 前后镜头是否连续。
- 标题是否遮挡人物。
- 动画是否跟台词和音乐同步。
- 当前结构和看到的帧是否属于同一工程版本。

### 3.5 只有局部参数，没有全片关系

Position、Keyframe、Clip Speed、音量阈值或 Transcript Segment 都是局部事实。缺少 Scene/Shot/Story Beat、前后镜头、节奏、空间关系和根交付物位置时，Agent 仍然是在盲人摸象。

### 3.6 没有人类反馈闭环

多数项目输出一次 EDL/XML、字幕或脚本后结束。用户的修改意见没有被绑定到对象、时间、证据和新 Plan，也无法验证这一轮修复是否破坏了其他地方。

### 3.7 Adobe API 与版本漂移

官方样例只能证明 API 表面存在，不能证明目标版本、目标工程和长时间运行中的真实行为。未文档化 QE、UXP 版本差异、ExtendScript 兼容性和宿主异步行为都可能产生静默失败。

## 4. 可复用边界

可以复用：

- auto-editor 的音频/运动分析、label、margin 和粗剪工件。
- StoryToolkitAI 的本地转录、语义检索、Speaker/Scene 索引和 Story 原型。
- AutoSubs 的本地 ASR、diarization 和字幕格式化。
- Adobe UXP Samples 的官方 API 探测和面板范式。
- premiere-pro-mcp 的 Capability Matrix、只读 inspect、幂等、写后 re-query、delivery hash 和 frame capture 思路。
- AE MCP/ae-motion-compiler 的 ExtendScript 桥、图层/属性批处理、模板和 Render Queue 管理。

不能直接当作 ShadowStudio 架构：

- 单一 CLI、POC 桥或数百个 MCP 工具目录。
- 把 Story、EDL、XML、SRT 或脚本文件当作项目唯一真相。
- AE 脚本“执行完即成功”。
- 只看 Render Job、输出文件或 Hash 的验收。
- 没有 revision、Snapshot、幂等、部分成功检测和回滚的文件 IPC。
- 未经目标宿主实机验证的 QE、UXP、ExtendScript 或 C++ SDK 能力。

## 5. ShadowStudio 必须自建的产品层

```text
IntentContract
→ SpatiotemporalWorldSnapshot
→ ContextCompiler / ContextPackage
→ EditPlan / MotionPlan
→ Deterministic Compiler
→ Adobe Adapter
→ Same-Snapshot Readback
→ Render Frame / Video / Audio Evidence
→ Review Annotation
→ Patch Plan
→ Verified Result
```

所有 Mutation 必须有：

- `planHash + idempotencyKey`。
- `snapshotId + projectFingerprint`。
- 明确的部分成功状态。
- 写后结构与正式渲染验证。
- 冲突、补偿、回滚和人工批准门。

## 6. 对产品路线的影响

1. 不以“接入更多 MCP 工具”作为自动剪辑能力成熟度指标。
2. S1A/S2A Observation 必须先于 Mutation。
3. M0A 在 Tier-1 冻结前加入 Intent、Context Package、TemporalLocus、Annotation 和 Review Session 元模型。
4. M0B 增加 ContextCompiler、跨宿主时间映射和 Annotation Rebase Fixture。
5. Premiere/AE 插件保持薄桥，Core Host 负责世界状态、计划、权限、批注、审计和缓存。
6. 发布宣传不得使用“全自动剪辑”或“自动完成动效”作为无条件承诺。

## 7. 一手资料

- [auto-editor README](https://raw.githubusercontent.com/WyattBlue/auto-editor/master/README.md)
- [StoryToolkitAI README](https://raw.githubusercontent.com/octimot/StoryToolkitAI/main/README.md)
- [AutoSubs README](https://raw.githubusercontent.com/tmoroney/auto-subs/main/README.md)
- [Adobe Premiere UXP samples README](https://raw.githubusercontent.com/AdobeDocs/uxp-premiere-pro-samples/main/README.md)
- [premiere-pro-mcp README](https://raw.githubusercontent.com/leancoderkavy/premiere-pro-mcp/main/README.md)
- [adb-mcp README](https://raw.githubusercontent.com/mikechambers/adb-mcp/main/README.md)
- [after-effects-mcp README](https://raw.githubusercontent.com/Dakkshin/after-effects-mcp/main/README.md)
- [ae-motion-compiler README](https://raw.githubusercontent.com/Volumetenrectify/ae-motion-compiler/main/README.md)
