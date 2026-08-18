# ShadowStudio 批注与 Patch 闭环 v0.1

> 日期：2026-08-13
> 状态：`DESIGN_BASELINE / NOT_IMPLEMENTED`
> 关联架构：[编辑时空世界模型](../architecture/Editorial-Spatiotemporal-World-Model-v0.1.md)
> 范围变更：[CR-2026-001](../changes/CR-2026-001-Editorial-World-Model-and-Review-Loop.md)

## 1. 目标

Agent 完成剪辑或动效修改后，用户必须能以低成本指出：

- 哪个时间点或时间范围有问题。
- 画面中的哪个对象、哪两个对象的关系或哪条运动轨迹有问题。
- 问题与前一个镜头、后一个镜头、台词、音乐、Cut 或 Story Beat 的关系。
- 用户期望如何修改，以及什么结果算通过。

批注不是普通评论框，也不是裸像素坐标。它是绑定 Adobe 工程版本、宿主时间、对象关系和正式渲染证据的可执行反馈。

## 2. 产品边界

- Premiere 和 AE 仍是唯一正式编辑工作区。
- ShadowStudio 提供证据播放器、批注 Overlay、问题列表、Patch 预览和验证结果，不提供多轨修剪、关键帧曲线、完整效果或混音控件。
- 批注可以在 ShadowStudio 独立工作区完成；原生插件负责准确时间、对象 ID、选择/跳转和低延迟状态同步，不必承载完整批注 UI。
- 批注本身不会直接修改 Adobe。它先进入诊断和 Patch Proposal，经过权限与批准后才执行。

## 3. 工作区结构

审核工作区采用紧凑工业布局：

1. **中央证据播放器**：显示 Adobe 正式帧、短视频或 Contact Sheet，可切换 ID/Geometry Overlay。
2. **位置条**：显示绝对时间码、`TemporalLocus`、根交付物进度、Scene/Shot/Comp 层级和前后事件距离。
3. **批注工具条**：点、框、路径、时间范围、Cut、运动轨迹、对象关系和 Story Beat。
4. **问题列表**：按状态、严重性、对象、时间、作者和 Patch 分组。
5. **检查器**：批注文本、期望结果、锚点、证据、Unknown、重绑定状态和关联 Plan。
6. **邻域证据带**：前后 Contact Sheet、台词、音乐重拍和关键事件；它是只读证据导航，不是编辑时间线。
7. **Patch Diff**：Before/After 正式帧或视频、结构差异、预计副作用和验证结论。

用户必须能从批注一键跳到 Premiere/AE 的对应宿主时间和对象；跳转失败时保留批注，不允许静默落到近似对象。

## 4. 批注类型

| 类型 | 典型反馈 |
| --- | --- |
| `FRAME_POINT` | “这里有一个不该出现的闪点” |
| `FRAME_RECT` | “标题太靠右” |
| `FRAME_PATH` | “这个元素应该沿这条轨迹移动” |
| `TIME_RANGE` | “这三秒节奏太拖” |
| `CUT_BOUNDARY` | “这个切点晚了两帧” |
| `SHOT_RELATION` | “前后两个镜头动作接不上” |
| `JL_CUT` | “声音先进入，但画面晚一点切” |
| `OBJECT_MOTION` | “人物移动时标注没有跟住” |
| `SPATIAL_RELATION` | “标题和人物之间至少留 80 px” |
| `STORY_BEAT` | “这个信息应该放到问题揭示之后” |
| `AUDIO_EVENT` | “这句话尾音被切掉了” |

批注可以同时具有空间、时间和语义锚点。例如一条 `SPATIAL_RELATION` 可以绑定两个 Layer、一段 AE 时间范围和“保持视觉层级”的意图。

## 5. 锚点模型

### 5.1 必需绑定

```text
annotationId
snapshotId
projectFingerprint
rootDeliverableId
hostObjectId
hostNativeTime or hostNativeRange
internalUs or internalUsRange
sourcePts/timebase where applicable
sequence/track/trackItem IDs where applicable
comp/layer/property path where applicable
before/at/after Render Evidence hashes
geometry normalized to evidence dimensions
object/relation candidates
confidence
```

像素几何必须同时记录证据图片尺寸和归一化坐标，防止预览缩放后漂移。几何命中只产生对象候选，不能冒充最终像素归属。

### 5.2 锚点状态

```text
VALID
REBASED
STALE
AMBIGUOUS
ORPHANED
PROJECT_DRIFT
```

- `VALID`：原 Snapshot 和对象仍匹配。
- `REBASED`：经明确规则迁移到新 Snapshot，并保留原锚点和迁移证据。
- `STALE`：工程已变化，尚未尝试迁移。
- `AMBIGUOUS`：存在多个候选对象或时间。
- `ORPHANED`：原对象已删除且没有可靠替代。
- `PROJECT_DRIFT`：捕获或执行期间工程状态不一致。

禁止静默重绑。任何自动 Rebase 都必须展示旧锚点、新锚点、匹配理由和置信度；低置信度由用户确认。

## 6. 批注对象

```json
{
  "annotationId": "ann-uuid",
  "schemaVersion": "annotation/0.1",
  "reviewSessionId": "review-uuid",
  "author": {"type": "HUMAN", "id": "user-001"},
  "kind": "SPATIAL_RELATION",
  "severity": "MAJOR",
  "status": "OPEN",
  "message": "标题与人物头部至少留出 80 px",
  "expectedOutcome": "标题保持在安全区内且不遮挡人物",
  "anchor": {},
  "relation": {
    "subjectRef": "layer-title",
    "predicate": "MIN_DISTANCE",
    "objectRef": "layer-person",
    "value": 80,
    "unit": "COMP_PIXEL"
  },
  "evidenceRefs": [],
  "createdAt": "2026-08-13T00:00:00Z"
}
```

用户输入可以很口语化；Agent 负责提出少量澄清并生成结构化候选，但用户原文必须原样保留。

## 7. Review Session

一次 Review Session 必须固定：

- `IntentContract` 版本。
- `ContextPackage` 和 `snapshotId`。
- `rootDeliverableId`。
- Before 计划、执行和正式证据。
- 审核范围，如全片、Scene、Shot、Sequence 区间或 Comp 区间。
- 当前开放、解决和重新打开的批注。

Review Session 不锁死 Adobe 工程。若用户继续编辑，Session 进入 `STALE`，需要重新观测并 Rebase，不能继续把旧坐标当作当前事实。

## 8. Patch 状态机

```text
OPEN
→ DIAGNOSED
→ PATCH_PROPOSED
→ APPROVED
→ APPLIED
→ VERIFIED
```

异常分支：

```text
STALE
AMBIGUOUS
REJECTED
RECOVERY_REQUIRED
PROJECT_DRIFT
```

状态语义：

- `OPEN`：用户反馈已保存，尚未定位根因。
- `DIAGNOSED`：Agent 已关联对象、时间、证据和可能原因。
- `PATCH_PROPOSED`：已生成结构化 Plan Diff，尚未执行。
- `APPROVED`：用户或权限策略批准指定 Plan Hash。
- `APPLIED`：Adapter 报告已执行，但尚未通过新 Snapshot 验证。
- `VERIFIED`：写后结构、时间/几何和正式渲染证据满足验收。

Adapter 返回成功不能直接进入 `VERIFIED`。

## 9. Agent 工作流

```text
收集 Intent Contract
→ 捕获 Context Package
→ 生成并批准 EditPlan / MotionPlan
→ 执行
→ 写后 Observation + Render Evidence
→ 创建 Review Session
→ 用户批注
→ Agent 诊断对象、关系与前后上下文
→ Patch Proposal
→ 权限与批准
→ 执行
→ 新 Observation
→ Before/After 验证
→ Resolve 或 Reopen
```

Agent 处理每条批注时至少检查：

1. 锚点是否仍有效。
2. 当前点在全片和局部结构中的位置。
3. 前后镜头、轨道/图层、台词、音乐和动效阶段。
4. 批注涉及的是单个对象、对象关系还是叙事关系。
5. Patch 是否会破坏其他已通过批注或锁定约束。
6. 是否需要用户补充期望结果。

## 10. Rebase 策略

候选匹配顺序：

1. 宿主稳定对象 ID。
2. 同一对象的版本化路径和父级链。
3. 时间映射与源媒体指纹。
4. 前后事件、结构邻域和正式帧特征。
5. 视觉/语义模型候选。

前四项无法唯一定位时必须进入 `AMBIGUOUS`。第五项只能辅助人工确认，不能自动成为权威重绑定。

Rebase 记录必须包含：

```text
oldAnchor
newAnchor
oldSnapshotId
newSnapshotId
matchingSignals
rejectedCandidates
confidence
actor
timestamp
```

## 11. 原生插件职责

### 必须由宿主桥提供

- 当前 Project、Sequence/Comp、播放头/当前时间和选择。
- 稳定对象 ID 或明确的不稳定性。
- 精确宿主时间和时间范围。
- AE 矩阵、Premiere 轨道/Clip 状态和正式渲染证据。
- 跳到时间、选择对象和在授权后执行 Patch。
- 低延迟发送状态摘要或 revision/digest 变化。

### 不应放进插件

- Intent Contract。
- Canonical World Graph。
- ContextCompiler。
- 批注、Review Session 和 Patch 状态机的权威存储。
- LLM 调用、权限算法、计划编译、审计和长期缓存。

因此完整产品需要 Premiere/AE 插件，但批注工具本身应主要运行在 ShadowStudio，由插件提供宿主感知和导航。

## 12. 批量审核

系统应该支持：

- 在播放中按快捷键创建当前帧批注。
- 设置时间范围后连续口述反馈。
- 对多个批注统一设置严重性、负责人或目标版本。
- 按 Scene、Shot、Comp、对象、状态和 Patch 过滤。
- 一次批准一个 Patch Group，但每个批注保留独立验证结果。
- 检测 Patch 之间的冲突和相互覆盖。

禁止将“全部修复”实现为不透明的一次性 Agent 命令。

## 13. 验收

V1 批注闭环至少满足：

1. 用户能在正式帧/视频上以点、框、路径和时间范围创建批注。
2. 用户能批注 Cut、J/L Cut、对象运动、两个 Layer 的关系和 Story Beat。
3. 每条批注能回指 Snapshot、宿主时间、对象候选和证据哈希。
4. 工程变化后不会静默重绑；`STALE`、`AMBIGUOUS` 和 `ORPHANED` 可走查。
5. Agent 生成 Patch 前读取当前 `TemporalLocus`、前后邻域和开放约束。
6. Patch 执行后必须由新 Observation 和正式渲染证据进入 `VERIFIED`。
7. 用户可一键跳转到 Premiere/AE 对应位置；失败有明确状态。
8. UI 不出现多轨修剪、关键帧曲线或其他隐性 Adobe 编辑器。
9. Fixture 覆盖单帧、范围、Cut、J/L Cut、对象关系、Anchor Rebase、Project Drift 和 Patch 冲突。
