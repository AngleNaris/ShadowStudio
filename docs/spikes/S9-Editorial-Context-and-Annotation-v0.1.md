# S9 编辑世界上下文与批注闭环 v0.1

> 日期：2026-08-13
> 状态：`DESIGN_ONLY / NOT_STARTED`
> 适用阶段：M0B-06
> 前置条件：Gate D Tier-1 冻结
> 并行依赖：S1A、S2A、S3
> 后续门禁：S9 通过后才允许 Premiere/AE 自动 Patch 从 `PLAN_ONLY` 进入候选 Capability

## 1. 声明

本文档把以下讨论收束为一个可验证 Spike：

- 世界模型应以文字、图片还是表格提供给 Agent。
- Agent 如何知道当前点在 Sequence、Comp、Scene、Shot 和整个交付物中的位置。
- Agent 如何像人类后期一样感知前后镜头、轨道/图层、台词、音乐、运动阶段和空间关系。
- Agent 完成修改后，用户如何低成本创建能继续驱动 Patch 的批注。
- 工程变化后，批注如何显式 Rebase，而不是静默错绑。

本轮没有实现 ContextCompiler、Canonical Graph、Annotation Store、Review UI、Adobe 插件或真实 Fixture。S9 只定义待实现和待验证的合同。

## 2. 核心假设

S9 验证的不是“哪一种 Prompt 格式最好”，而是以下架构是否成立：

```text
Intent Contract
+ Premiere / AE Observation
+ Media / Transcript / Semantic Evidence
→ Canonical Spatiotemporal World Snapshot
→ Deterministic ContextCompiler
→ Task-Relevant Subgraph
→ Text + JSON + Table + Frame + Overlay + Video + Audio Projections
→ Agent Plan
→ Review Annotation
→ Patch Proposal
→ Adobe Mutation
→ Write-After Observation and Verification
```

冻结原则：

1. Canonical Snapshot 是机器事实来源。
2. 文字、表格、图片、视频和音频只是同一 Snapshot 的投影。
3. Agent 默认取得紧凑任务子图，而不是完整 Project dump。
4. `TemporalLocus` 是一级字段，不是 UI 装饰。
5. 批注锚定对象、关系、时间和证据，不只锚定屏幕坐标。
6. Adapter 成功只进入 `APPLIED`；写后 Observation 与正式证据通过后才能进入 `VERIFIED`。

## 3. Spike 目标

S9 必须证明：

1. 固定输入可以确定性生成相同的 `ContextPackage.canonicalDigest` 和投影清单。
2. 当前编辑位置同时包含宿主绝对时间、容器进度、根交付物进度、层级、语义位置、事件距离和多尺度邻域。
3. 缺少 `rootDeliverableId` 时，系统不会声称知道“全片三分之一处”。
4. 剪辑任务能检索必要的前后 Shot、轨道、Clip、台词、音乐、Cut 和最终画音证据。
5. 动效任务能检索必要的 Layer、Parent、Matte、Camera、Light、矩阵、关键姿态、Motion Phase 和最终合成证据。
6. 文字、JSON、表格、帧、Overlay、视频和音频不能跨 Snapshot 静默拼接。
7. 用户可以对单帧、时间范围、Cut、J/L Cut、运动轨迹、空间关系和 Story Beat 创建批注。
8. Anchor Rebase 不会静默错绑；多候选、低置信度或原对象消失时进入明确状态。
9. Patch Conflict 能检测对同一宿主对象、时间范围、关系或锁定约束的冲突。
10. Review/Context 只读流程不修改 Adobe 工程，也不遗留临时工件或进程。

## 4. 输入合同

### 4.1 `IntentContract`

最小字段：

```text
projectPurpose
audience
deliveryPlatform
deliverySpecs
message
desiredAudienceResponse
styleRefs
pacing
brandConstraints
forbiddenChanges
editableScope
acceptanceCriteria
```

Agent 在首次计划前只询问影响方案的高价值缺口。非关键字段可以是 Unknown；不得用长问卷阻塞用户，也不得凭默认审美补写表达意图。

### 4.2 Canonical Snapshot

至少包含：

- `snapshotId`、`projectFingerprint`、宿主版本和 capture epoch。
- `rootDeliverableId` 或缺失原因。
- Premiere Sequence/Track/TrackItem/Component/Marker/Frame/Audio Observation。
- AE Comp/Layer/Property/Matrix/Geometry/Frame/Audio Observation。
- source PTS、宿主时间和内部整数微秒的分段映射。
- Scene、Shot、Story Beat、Transcript、Speaker Turn、Music Event 和 Motion Phase。
- Evidence、Inference、Unknown、provenance 和 confidence。

### 4.3 任务请求

```json
{
  "taskType": "DIAGNOSE_SPATIAL_RELATION",
  "selectionRefs": ["layer-title", "layer-person"],
  "hostTimeRange": {},
  "openAnnotationRefs": [],
  "activePlanRef": null,
  "budgets": {
    "tokens": 24000,
    "images": 8,
    "videoSeconds": 12,
    "audioSeconds": 20
  },
  "capabilitySnapshotRef": "cap-uuid"
}
```

预算值仅为 Fixture 输入，不是当前产品默认值。

## 5. `TemporalLocus` 验证

### 5.1 必需维度

| 维度 | Premiere 示例 | AE 示例 |
| --- | --- | --- |
| 宿主绝对时间 | Sequence tick、internal us、source PTS | Comp time、Layer time |
| 宿主相对位置 | Sequence 10:00 中 03:20 | 30 秒 Comp 中第 10 秒 |
| 根交付物位置 | Master Sequence 的 33.33% | 经 Dynamic Link/人工映射位于 Master 的 33.33% |
| 层级 | Deliverable → Scene → Shot → Clip | Deliverable → Shot → Comp → Precomp → Layer |
| 语义位置 | setup/reveal/reaction/transition | enter/hold/transition/settle/exit |
| 事件距离 | previous/next Cut、词边界、beat | key pose、marker、音频事件、phase boundary |
| 邻域 | micro/local/scene/global | micro/local/comp/global |

### 5.2 根交付物降级

当 `rootDeliverableId = null`：

- `normalizedProgress.rootDeliverable = null`。
- 返回 `reasonCode = ROOT_DELIVERABLE_NOT_SELECTED` 或更具体原因。
- 仍可报告当前 Sequence/Comp 内进度和宿主时间。
- UI 与 Agent 摘要不得出现“全片 33%”等根级结论。

### 5.3 分段时间映射

以下场景必须使用分段映射而不是单一比例：

- Premiere 变速、倒放、Freeze、Nested Sequence、混合帧率和 VFR。
- AE Time Remap、Stretch、Precomp、Layer start/in/out 和 Dynamic Link。

每段记录：

```text
sourceInterval
hostInterval
direction
rate
boundaryPolicy
roundingPolicy
mappingVersion
confidence
unknowns
```

跨宿主映射由 S3 提供金标。映射不完整时，ContextCompiler 必须保留局部宿主位置并标记全局位置 Unknown。

## 6. 多尺度邻域与任务子图

### 6.1 剪辑任务

Agent 不应只得到当前 Clip。典型子图：

```text
current Shot
+ previous/next Shot
+ all TrackItems contributing at target time/range
+ transitions and adjustment layers
+ transcript words and speaker turns
+ music beats/onsets
+ J/L Cut audio overlap
+ scene/story-beat summary
+ current and neighboring rendered frames/video/audio
```

### 6.2 动效任务

Agent 不应只得到当前 Layer 的 Position。典型子图：

```text
target Layer
+ parent chain
+ matte source/consumer
+ active camera and relevant lights
+ adjustment/blend/background dependencies
+ referenced precomps
+ layerToWorld matrices and sampled key poses
+ motion phase and phase boundaries
+ nearby objects and spatial relations
+ current and neighboring composite frames/video/audio
+ root Shot/Story Beat mapping where proven
```

### 6.3 Context 召回数据集

每个标注任务必须定义“回答或修复该问题所需的最小证据集合”。至少包含：

- Late Cut、动作不连续、台词尾音被切、J/L Cut、音乐卡点。
- 标题遮挡人物、对象间距不足、跟踪层滞后、进入/退出阶段不合适。
- 信息顺序错误、Story Beat 放置错误和全片风格偏离。

S9 报告 `requiredEvidenceRecall`、无关节点比例、投影预算和 Agent 是否请求了必要的 L2 查询。阈值由数据集结果冻结，本文不预设虚假的百分比。

## 7. ContextCompiler

### 7.1 选择顺序

1. Intent、禁止项、editable scope 和 acceptance criteria。
2. 当前 `TemporalLocus` 和根交付物状态。
3. 用户选择、开放批注、待验证 Plan/Patch。
4. 目标对象的一跳结构、时间、空间和视觉依赖。
5. 任务所需 micro/local/scene-or-comp/global 邻域。
6. 正式帧/视频/音频与 Overlay。
7. Unknown、降级、Capability 和继续查询能力。

### 7.2 L0-L3 输出

| 层级 | 内容 | 预算策略 |
| --- | --- | --- |
| L0 | Intent 摘要、TemporalLocus、关键对象、硬约束、Unknown、工具索引 | 常驻 |
| L1 | 任务子图、摘要表、当前正式帧、邻域 Contact Sheet、必要音频/ASR | 初始附件 |
| L2 | 按对象、关系、时间、属性、证据继续查询 | 分页、限深 |
| L3 | 完整 Canonical JSON、PNG/EXR、视频、WAV、Overlay、Hash Manifest | 审计/复现 |

### 7.3 确定性

相同：

```text
Intent version
Canonical Snapshot
task request
selection
open annotations
capability snapshot
budgets
compiler version
```

必须得到相同：

```text
canonicalDigest
selectedNodeIds
selectedRelationIds
projection manifest
omission manifest
continuation/query capabilities
```

排序、浮点规范化、时间单位、JSON canonicalization、媒体抽帧规则和摘要模板必须版本化。模型生成的自然语言摘要不参与事实 digest，除非模型和采样参数也被冻结并作为推理工件单独哈希。

## 8. 投影完整性

每个投影必须独立携带：

```text
packageId
snapshotId
projectFingerprint
rootDeliverableId or missing reason
hostObjectId
hostTime or hostTimeRange
sourceEvidenceIds
generatorVersion
canonicalDigest
sha256
```

校验器必须拒绝：

- 旧结构 + 新帧。
- Premiere A Sequence 的 JSON + Premiere B Sequence 的音频。
- AE Comp 当前矩阵 + 上次保存项目的渲染。
- 不同 `rootDeliverableId` 的全片进度摘要。
- 未声明比较语义的跨 Snapshot Contact Sheet。

合法的跨时间/跨版本比较必须使用显式 `ComparisonManifest`，每个成员仍保留自己的 Snapshot 和 fingerprint。

## 9. 批注与 Review Session

### 9.1 最小 UI 行为

Review UI 是只读证据与反馈工作区，不是第二套 Adobe 编辑器。必须支持：

- 播放正式短视频/音频并显示绝对时间码与 `TemporalLocus`。
- 切换正式帧、ID Overlay、Geometry Overlay 和 Before/After。
- 点、框、路径、时间范围、Cut、关系、运动轨迹和 Story Beat 批注。
- 显示前后 Contact Sheet、台词、音乐 beat 和 Motion Phase。
- 一键跳到 Premiere/AE 宿主对象与时间；失败时显示明确状态。
- 查看 Patch Diff、影响对象、预计副作用、Unknown 和验证结果。

### 9.2 Anchor

Anchor 必须绑定：

```text
snapshotId
projectFingerprint
rootDeliverableId
hostObjectId
hostNativeTime or range
internalUs or range
sourcePts/timebase where applicable
sequence/track/trackItem refs
comp/layer/property refs
normalized geometry and evidence dimensions
before/at/after evidence hashes
relation refs
confidence
```

像素命中只能产生对象候选。最终对象绑定优先使用宿主稳定 ID、时间映射、结构邻域和证据，不允许只靠视觉相似度。

### 9.3 Rebase

候选顺序：

1. 稳定宿主 ID。
2. 版本化对象路径、父级链或轨道位置。
3. 时间映射和源媒体 fingerprint。
4. 前后结构/事件邻域和正式证据特征。
5. 视觉/语义模型候选。

状态：

```text
VALID
REBASED
STALE
AMBIGUOUS
ORPHANED
PROJECT_DRIFT
```

第五类信号不能单独触发自动 `REBASED`。多个候选或低于阈值时必须进入 `AMBIGUOUS`，由用户确认。

## 10. Patch Conflict 与写后验证

### 10.1 冲突检测

Patch 至少检测：

- 相同对象和重叠时间范围的互斥修改。
- 一个 Patch 删除另一个 Patch 或开放批注依赖的对象。
- 修改 Parent/Matte/Track/Precomp 后使既有 Anchor 失效。
- 违反 Intent 的 forbidden changes、品牌安全区、锁定对象或已通过批注。
- Plan 所依赖的 Context Package、Intent 或 Capability 已过期。

### 10.2 状态机

```text
OPEN
→ DIAGNOSED
→ PATCH_PROPOSED
→ APPROVED
→ APPLIED
→ VERIFIED
```

`APPLIED → VERIFIED` 必须同时满足：

1. 新 Adobe Observation 成功。
2. 新 `snapshotId` 与 project fingerprint 合法。
3. 结构/时间/矩阵 Diff 符合 Patch。
4. 正式帧、视频或音频满足批注的 expected outcome。
5. 未破坏其他开放或已通过约束。
6. 无 `PROJECT_DRIFT`、未处理 Unknown 或未释放临时资源。

否则进入 `REOPENED`、`RECOVERY_REQUIRED`、`PROJECT_DRIFT` 或新的 Patch Proposal；Adapter 返回成功不能跳过这些条件。

## 11. Fixture Catalog

| Fixture ID | 场景 | 必须证明 |
| --- | --- | --- |
| CTX-001 | 固定 Premiere 剪辑任务重复编译 100 次 | Context digest、选择和投影清单完全一致 |
| CTX-002 | 固定 AE 空间任务重复编译 100 次 | Matrix/Layer/Frame 子图与 omission manifest 一致 |
| CTX-003 | 无 `rootDeliverableId` | 保留 Sequence/Comp 进度，根进度为空且有原因 |
| CTX-004 | 同一项目多个正片/竖版/预告交付物 | Context 明确绑定选定根，不混用全片位置 |
| CTX-005 | 变速/倒放/Nested/Dynamic Link/Time Remap | 分段时间映射和跨宿主位置可追踪 |
| CTX-006 | Late Cut + 动作连续性 | 检索前后 Shot、Cut、运动帧和相关轨道 |
| CTX-007 | J/L Cut + 尾音被切 | 检索最终混音、词边界、轨道重叠和前后 Shot |
| CTX-008 | 音乐卡点 | 检索 beat/onset、Cut delta、当前与邻近画面 |
| CTX-009 | AE 标题遮挡人物 | 检索两 Layer、矩阵/几何、依赖和正式帧 |
| CTX-010 | AE 跟随层滞后 | 检索父级、关键姿态、矩阵序列、Motion Phase 和短视频 |
| CTX-011 | Story Beat 信息顺序错误 | 检索 Scene/Shot/Transcript/Intent/global 摘要 |
| CTX-012 | 旧 JSON + 新帧/音频 | 校验器拒绝并返回 `PROJECT_DRIFT` |
| ANN-001 | 单帧点/框/路径批注 | Anchor 绑定证据尺寸、宿主时间和对象候选 |
| ANN-002 | Cut/J-L Cut/时间范围批注 | 时间边界和前后关系正确 |
| ANN-003 | 两对象空间关系批注 | relation subject/predicate/object/value 完整 |
| ANN-004 | 原对象时间移动但 ID 保留 | 自动 Rebase 可解释且保留旧锚点 |
| ANN-005 | 原对象复制成两个相似候选 | 进入 `AMBIGUOUS`，不得静默选择 |
| ANN-006 | 原对象删除 | 进入 `ORPHANED` |
| PATCH-001 | 两 Patch 修改同对象同时间 | 检测冲突并阻止不透明批量执行 |
| PATCH-002 | Patch 破坏已通过安全区批注 | 验证失败并 Reopen |
| PATCH-003 | Adapter 成功但正式帧未满足 expected outcome | 保持 `APPLIED` 或 Reopen，不进入 `VERIFIED` |
| PATCH-004 | 写入期间人工修改项目 | 新 Observation 返回 `PROJECT_DRIFT` |

## 12. 通过条件

S9 只有全部满足时才可 `ACCEPTED`：

1. 固定输入重复编译的 `canonicalDigest`、选择和投影 Manifest 一致率为 100%。
2. 任何未声明的跨 Snapshot/跨 fingerprint/跨根交付物投影被接受次数为 0。
3. 有根 Fixture 的 Host/根/Scene/Shot/Comp 位置完整；无根 Fixture 错误声称全片位置次数为 0。
4. 标注任务所需前后 Shot、轨道/Layer、台词、音乐、运动阶段和空间关系的召回达到由 S9 数据集冻结的阈值。
5. ContextPackage 明确记录预算省略项和 L2 继续查询方式。
6. 固定 Rebase Fixture 静默错绑次数为 0；低置信度多候选全部进入 `AMBIGUOUS`。
7. Patch Conflict Fixture 不产生未报告的相互覆盖。
8. 未获得写后 Observation、Diff 和正式证据却进入 `VERIFIED` 的次数为 0。
9. 100 次 Context/Review 操作不修改 Adobe 工程，不遗留临时文件、共享内存、队列项、进程、端口或句柄。

## 13. No-Go

满足任一条件，S9 失败：

- 用单一文字摘要、单张截图或完整 Project dump 作为唯一 Agent 上下文。
- `TemporalLocus` 只有当前时间码，没有根位置、层级、事件或邻域。
- 缺根时仍生成全片进度。
- ContextCompiler 无法复现选择结果，或模型自由摘要会改变事实 digest。
- 结构、矩阵、帧、视频或音频能跨 Snapshot 静默混用。
- 剪辑任务只看到当前 Clip；动效任务只看到当前 Layer 的 Position/Scale。
- 批注只保存屏幕像素坐标，无法回指宿主对象、时间和证据。
- Rebase 使用视觉相似度自动选择多候选且不要求用户确认。
- Review UI 演化为多轨剪辑、关键帧、曲线、混音或效果编辑器。
- Adapter 成功直接把 Patch 标为 `VERIFIED`。
- Context/Review 只读流程改变 Adobe 工程或泄漏资源。

S9 失败时保留 Intent、计划、证据导出和人工 Adobe 编辑；自动 Patch 保持 `PLAN_ONLY`。

## 14. 计划证据包

- `EV-S9-001`：`TemporalLocus`、有根/无根、层级和分段时间映射报告。
- `EV-S9-002`：ContextCompiler 确定性、预算、omission 和 canonical digest 报告。
- `EV-S9-003`：剪辑/动效多尺度邻域召回与无关上下文报告。
- `EV-S9-004`：多模态同 Snapshot 完整性、跨快照拒绝和 Comparison Manifest 报告。
- `EV-S9-005`：Annotation 类型、Anchor、Rebase、`STALE/AMBIGUOUS/ORPHANED` 报告。
- `EV-S9-006`：Patch Conflict、`APPLIED → VERIFIED`、漂移注入和只读资源清理报告。

## 15. 关联文档

- [编辑时空世界模型](../architecture/Editorial-Spatiotemporal-World-Model-v0.1.md)
- [批注与 Patch 闭环](../product/Review-Annotation-and-Patch-Workflow-v0.1.md)
- [开源自动剪辑与动效项目审计](../research/Open-Source-Auto-Editing-and-Motion-Audit-v0.1.md)
- [S1A Premiere Timeline Observation](./S1-Premiere-Timeline-Observation-v0.1.md)
- [S2A After Effects Composition Observation](./S2-AE-Composition-Observation-v0.1.md)
- [CR-2026-001](../changes/CR-2026-001-Editorial-World-Model-and-Review-Loop.md)
- [ADR-015](../decisions/ADR-015.md)
