# ShadowStudio 编辑时空世界模型 v0.1

> 日期：2026-08-13
> 状态：`DESIGN_BASELINE / NOT_IMPLEMENTED`
> 适用宿主：Adobe Premiere Pro、Adobe After Effects
> 关联决策：[ADR-015](../decisions/ADR-015.md)
> 关联流程：[Review Annotation and Patch Workflow](../product/Review-Annotation-and-Patch-Workflow-v0.1.md)

## 1. 目标

本规范定义如何让 Agent 不再只看到“当前选中的一个 Clip、一个 Layer 或一张截图”，而是获得可查询、可验证、具有全片前后关系和空间关系的编辑世界模型。

世界模型必须让 Agent 回答：

1. 当前正在编辑哪个 Project、主交付物、Sequence、Scene、Shot、Comp、Precomp 或 Layer。
2. 当前时间在宿主对象和整个交付物中的绝对位置、相对进度和语义位置。
3. 当前画面前后发生了什么，哪些轨道、图层、台词、音乐事件和动效阶段与它相关。
4. Premiere 当前最终序列画面和声音是什么。
5. AE 中对象在 2D/3D 空间中的位置、矩阵、可见关系和最终合成画面是什么。
6. 哪些结论来自宿主结构，哪些来自正式渲染，哪些只是模型推理，哪些仍然未知。
7. 用户批注锚定的是哪一版工程、哪个对象、哪个时间范围和哪组证据。

Premiere 与 After Effects 始终是编辑事实来源。世界模型是带来源的外部状态快照和关系图，不是第二套 NLE、关键帧编辑器或 Adobe 工程替代品。

## 2. 核心决定

世界模型不能只用文字、图片或表格中的任意一种形式提供给 Agent。采用以下架构：

```text
Premiere / After Effects / Media Evidence
→ Canonical Spatiotemporal World Snapshot
→ ContextCompiler
→ Task-Relevant Subgraph
→ Text / JSON / Table / Frame / Overlay / Video / Audio Projections
→ Agent Query and Planning
```

其中：

- **Canonical Snapshot** 是机器事实来源。
- **ContextCompiler** 根据任务、意图、当前编辑位置和 token/媒体预算选取相关子图。
- **Projection** 是同一 Canonical Snapshot 的不同表达，不是新的事实来源。
- **Agent** 默认只得到紧凑上下文，通过工具按对象、时间或关系继续展开。
- **任何跨模态材料都必须可回指同一个 Snapshot**；禁止把旧 JSON、新截图和另一版音频拼成一个上下文。

## 3. 世界模型对象

### 3.1 顶层对象

| 对象 | 含义 |
| --- | --- |
| `SpatiotemporalWorldSnapshot` | 某个可验证工程状态下的规范时空图 |
| `rootDeliverableId` | 用户明确指定的顶层交付物，如正片 Master Sequence |
| `hostObjectId` | 当前 Sequence、Comp 或其他宿主容器 ID |
| `TemporalLocus` | 当前编辑位置的绝对、相对、层级、语义和事件位置 |
| `TemporalGraphProjection` | Clip、Shot、Scene、Story Beat、台词、音乐和事件的时间关系 |
| `SpatialGraphProjection` | AE Layer、Camera、Light、Matte、Parent、遮挡和几何关系 |
| `ContextPackage` | ContextCompiler 给一次 Agent 运行生成的完整上下文信封 |
| `EvidenceArtifact` | 正式帧、Overlay、Contact Sheet、短视频、音频或源媒体证据 |

### 3.2 节点类型

Canonical Graph 至少支持以下节点：

- Project、Deliverable、Sequence、Track、TrackItem、Transition、Effect、Caption、Marker。
- Media Asset、Source Range、Proxy、Transcript Segment、Speaker Turn、Music Event。
- Chapter、Scene、Shot、Story Beat、Editorial Function。
- AE Project、Comp、Precomp、Layer、Property、Camera、Light、Mask、Matte、Expression。
- Evidence、Inference、Unknown、Annotation、Plan、Execution 和 Diff。

影视语义节点可以来自人工标注、文稿、镜头检测或模型推理，但必须带 `provenance` 和 `confidence`，不能冒充 Adobe 宿主事实。

### 3.3 关系类型

图至少表达：

```text
CONTAINS
PRECEDES
OVERLAPS
CUTS_TO
DERIVES_FROM
MAPS_TIME_TO
CONTRIBUTES_TO
PARENT_OF
MATTE_FOR
ADJUSTS
OCCLUDES
REFERENCES
SYNCHRONIZED_WITH
EXPRESSES
ANNOTATED_BY
VERIFIED_BY
```

关系本身也是一等对象，允许用户直接批注“这两个镜头衔接不顺”“标题离人物太近”或“这个进入动画应该跟下一句台词同时发生”。

## 4. `TemporalLocus`

### 4.1 为什么进度百分比不够

“当前是全片三分之一处”只能帮助粗略定位，不能支持可靠剪辑或动效判断。`TemporalLocus` 必须同时表达：

1. **绝对位置**：Premiere tick、内部整数微秒、源 PTS/timebase、AE Comp time 和 Layer time。
2. **相对进度**：当前点在 Sequence、Scene、Shot、Comp 和根交付物中的 normalized progress。
3. **层级位置**：Master Sequence → Chapter → Scene → Shot → Clip → AE Comp → Precomp → Layer。
4. **语义位置**：Story Beat、editorial function、motion phase。
5. **事件关系**：距离 Cut、台词词边界、音乐重拍、Marker、动画进入/保持/退出的 delta。
6. **前后邻域**：微观、局部、场景和全片尺度的上下文。

### 4.2 候选结构

```json
{
  "rootDeliverableId": "deliverable-master-001",
  "hostObjectId": "sequence-001",
  "hostTime": {
    "premiereTicks": "2540160000000",
    "internalUs": 10000000,
    "sourcePts": 250,
    "sourceTimebase": "1/25",
    "compSeconds": null,
    "layerSeconds": null
  },
  "normalizedProgress": {
    "rootDeliverable": 0.3333,
    "hostObject": 0.3333,
    "scene": 0.58,
    "shot": 0.72
  },
  "hierarchy": [
    {"type": "DELIVERABLE", "id": "deliverable-master-001"},
    {"type": "SEQUENCE", "id": "sequence-001"},
    {"type": "SCENE", "id": "scene-003"},
    {"type": "SHOT", "id": "shot-011"}
  ],
  "semanticPosition": {
    "storyBeat": "PROBLEM_REVEAL",
    "editorialFunction": "REACTION",
    "motionPhase": "SETTLE"
  },
  "eventDeltasUs": {
    "previousCut": 420000,
    "nextCut": 1380000,
    "nextDialogueWord": 120000,
    "nearestMusicBeat": -40000
  },
  "neighborhoodRefs": {
    "micro": "range-9.5s-10.5s",
    "local": "range-7s-13s",
    "scene": "scene-003",
    "global": "deliverable-master-001"
  }
}
```

### 4.3 根交付物规则

- `rootDeliverableId` 必须由用户选择、项目设置或明确规则确定。
- 没有根交付物时，系统只能报告“当前 Sequence 的 33%”或“当前 Comp 的第 10 秒”，不得声称知道“全片三分之一处”。
- 一个项目可以有多个交付物，如横版正片、竖版短视频和预告；每个 Context Package 必须指明本次采用哪个根。

### 4.4 时间映射

变速、倒放、Time Remap、Stretch、Nested Sequence、Dynamic Link 和 Precomp 不允许用一个线性比例映射。时间关系必须使用版本化分段映射：

```text
source interval
↔ host interval
↔ internal microseconds
↔ rendered evidence interval
```

每段记录方向、速率、边界包含规则、rounding policy、mapping version 和 Unknown。跨段关系必须通过 S3 Fixture 验证。

## 5. 空间模型

### 5.1 AE 空间事实

AE 空间投影应在指定 Comp 时间保存：

- Layer local transform。
- Parent chain。
- `layerToWorld4x4` 与可用的 world/comp/camera 矩阵。
- 2D/3D、Camera、Light、Depth、Track Matte 和 Collapse Transformations。
- `quadComp`、`aabbComp`、可见性候选和 `boundsConfidence`。
- 与其他 Layer 的相交、包含、距离、对齐、遮挡和前后关系。

精确 4×4 Layer-to-World 矩阵是原生 AEGP 感知桥的目标能力。矩阵只能说明空间变换，不能替代 Mask、Blur、Glow、Motion Blur、Blend、Matte 或第三方效果之后的最终像素。

### 5.2 Premiere 空间与时间关系

Premiere 的核心世界模型是时间和轨道关系：

- Track/TrackItem 的层级、重叠、前后、转场、嵌套和调整层关系。
- 当前 tick 的候选贡献项和最终序列帧。
- Clip 源时间与 Sequence 时间映射。
- 台词、音乐、字幕、Marker、Cut 和 Story Beat 的关系。

视觉空间关系应主要从 Premiere 正式序列帧及其 Overlay/视觉推理获得，不能从轨道序号直接推断像素归属。

## 6. 多模态投影

| 投影 | 负责回答 | 不可替代 |
| --- | --- | --- |
| 文字摘要 | 目标、受众、风格、叙事、风险、Unknown | 精确对象与时间事实 |
| Canonical JSON/Graph | 对象、关系、时间、依赖、Diff | 最终视觉质量 |
| 表格 | 轨道/图层、时间边界、参数和批量比较 | 运动与构图感受 |
| Adobe 正式帧 | 指定时间最终画面长什么样 | 前后运动与声音 |
| ID/Geometry Overlay | 画面对象与宿主 ID、空间诊断 | 正式像素 |
| Contact Sheet/短视频 | 剪辑连续性、运动、转场和节奏 | 完整音频语义 |
| 音频 + ASR | 台词、停顿、音乐、J/L Cut 和节奏 | 画面空间 |

投影必须来自同一 Canonical Snapshot 或明确声明的时间范围快照集合。图片、表格和文字摘要都不是独立真相。

## 7. `ContextCompiler`

### 7.1 输入

```text
IntentContract
TaskType
Current TemporalLocus
Canonical Snapshot
User Selection
Open Annotations
Plan / Execution Diff
Token Budget
Image / Video / Audio Budget
Capability and Degradation State
```

### 7.2 编译原则

ContextCompiler 必须：

1. 先保留任务目标、禁止项和验收条件。
2. 保留当前 `TemporalLocus` 及根交付物关系。
3. 选择与当前对象、前后镜头、依赖图和开放批注有关的最小子图。
4. 优先正式渲染和宿主结构证据，不让模型推理覆盖事实。
5. 明确携带 Unknown、置信度和降级标志。
6. 对长工程使用分层摘要、滑动邻域和按需查询，不把完整工程 JSON 塞入一次 Prompt。
7. 记录选择了什么、丢弃了什么以及编译器版本，支持复现。

### 7.3 上下文层级

| 层级 | 默认内容 |
| --- | --- |
| L0 常驻 Prompt | Intent 摘要、硬约束、TemporalLocus 摘要、关键对象、Unknown、工具索引 |
| L1 初始附件 | 任务子图、摘要表、当前正式帧、邻域 Contact Sheet、必要 ASR/音频 |
| L2 按需查询 | 对象、属性、关系、时间映射、渲染、媒体、Diff、Unknown |
| L3 审计附件 | 完整 JSON、PNG/EXR、视频、WAV、Overlay、Hash Manifest |

L0/L1 面向推理效率，L3 面向审计和复现；二者必须引用同一 Canonical Snapshot。

## 8. `ContextPackage`

### 8.1 公共信封

```json
{
  "packageId": "ctx-uuid",
  "schemaVersion": "context-package/0.1",
  "compilerVersion": "context-compiler/0.1",
  "snapshotId": "obs-uuid",
  "projectFingerprint": "sha256:...",
  "rootDeliverableId": "deliverable-master-001",
  "hostObjectId": "sequence-or-comp-id",
  "intentContractRef": "intent-uuid",
  "temporalLocus": {},
  "worldDigest": {},
  "canonicalRefs": {},
  "projections": [],
  "openAnnotationRefs": [],
  "unknowns": [],
  "degradationFlags": [],
  "queryCapabilities": [],
  "integrity": {}
}
```

### 8.2 投影绑定

每个投影必须重复携带：

```text
packageId
snapshotId
projectFingerprint
hostObjectId
hostTime or hostTimeRange
sourceEvidenceIds
generatorVersion
sha256
canonicalDigest
```

不得只依赖顶层隐式继承。单独导出一张图、一段音频或一张表时，仍必须能验证来源。

### 8.3 完整性规则

- 任一结构、帧、音频或 Overlay 与 `projectFingerprint` 不一致时，整包进入 `PROJECT_DRIFT`。
- 不允许跨 Snapshot 静默拼接。
- 可显式创建“跨时间比较包”，但每个成员保留自己的 Snapshot 和时间，并由比较 Manifest 说明关系。
- `ContextPackage` 是一次 Agent 运行的输入证据，不是永久真相；宿主状态变化后必须重新编译。

## 9. Agent 查询接口候选

| 工具 | 默认结果 |
| --- | --- |
| `context.get_current_package` | 当前 L0/L1 Context Package |
| `context.get_temporal_locus` | 当前绝对、相对、层级与语义位置 |
| `context.expand_object` | 指定对象及一跳关系 |
| `context.get_neighborhood` | 指定微观、局部、Scene 或全片邻域 |
| `context.get_relation` | 两个对象之间的时间/空间/依赖关系 |
| `context.get_render_evidence` | 指定时间或范围的正式帧、视频或音频 |
| `context.list_unknowns` | 当前任务相关 Unknown |
| `context.diff_packages` | 两个 Context Package 的结构、证据与位置差异 |

查询必须分页、限深并返回 continuation token，防止一次展开完整 Project。

## 10. Intent Contract

Agent 在第一次生成计划前必须引导用户补齐最小意图：

- 项目是什么、目标受众是谁、发布平台和交付规格是什么。
- 想表达什么、观众应该感受到什么、哪些信息必须被记住。
- 风格、参考、节奏、品牌与禁止项。
- 本次允许修改的范围、不可改对象和截止条件。
- 用户如何判断“这次修改已经完成”。

信息不足时，Agent 应提出少量高价值问题；不影响当前任务的字段可以标记 Unknown，不得用长问卷阻塞用户。Intent Contract 必须版本化，并进入 Context Package、Plan 和 Review Session。

## 11. 原生插件决策

完整能力需要 Premiere/AE 原生插件，但插件只做薄感知和执行桥：

### After Effects

- AEGP C++：精确 Layer-to-World 矩阵、Layer/Comp 时间转换、Layer ID/Parent/Matte、内存渲染像素和渲染区域。
- ExtendScript：高层 Project/Comp/Property 结构和受限写操作的兼容回退。
- CEP：仅作为可替换 UI/IPC 薄桥。
- Core Host：世界图、ContextCompiler、权限、计划、批注、缓存和审计。

### Premiere Pro

- UXP：Project/Sequence/Track/TrackItem/Component/Marker 结构、命令和离散帧导出。
- C++ Sequence Render/Audio：按宿主时间取得序列渲染帧和连续音频样本的候选路径。
- Transmit：连续播放感知候选，不等于可查询 Program Monitor framebuffer。
- Core Host：时间图、语义图、Intent、Context Package 和 Review/Patch 闭环。

插件不得承载长期业务状态，也不得复制完整剪辑、动效或批注工作区。当前仓库尚未实现上述插件；真实能力必须由 S1A/S2A/S3 与 Tier-2 Capability Matrix 证明。

## 12. 验收

世界模型达到可用基线至少需要：

1. Agent 能准确说明当前点在 Host Object 和 `rootDeliverableId` 中的位置；缺根时诚实降级。
2. Agent 能查询前后镜头、轨道/图层、台词、音乐事件和动效阶段，而不是只看当前对象。
3. Premiere 的结构、正式序列帧和音频证据可绑定同一 Snapshot。
4. AE 的结构、精确或带置信度的矩阵/几何、内存或正式渲染像素可绑定同一 Snapshot。
5. ContextCompiler 在固定 Fixture 上产生确定性 `canonicalDigest` 和可复现投影选择。
6. 任一跨模态漂移都会返回 `PROJECT_DRIFT`。
7. Agent 生成的计划能回指使用过的 Context Package、Intent Contract、Unknown 和开放批注。
8. 100 次重复观测与上下文编译不改变用户工程，不遗留临时文件、队列项、进程、端口或句柄。

## 13. 当前未决项

- Premiere 连续 Monitor 画面和 Source Monitor 的公开可查询路径。
- Premiere C++ Sequence Render/Audio 在目标版本、插件类型和生命周期中的真实约束。
- AE Frame Receipt 是否提供足以独立验证渲染时间的 metadata；未证明前使用请求时间与前后 fingerprint。
- AE 通用工程变更事件流和 Light 完整参数读取面。
- `rootDeliverableId` 的自动候选规则和用户确认交互。
- Scene、Shot、Story Beat 的人工与模型来源合并策略。
- ContextCompiler 的 token、图片、视频和音频预算默认值。
