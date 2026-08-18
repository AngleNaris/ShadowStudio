# S2A After Effects Composition Observation v0.1

> 日期：2026-08-13
> 状态：`DESIGN_ONLY / NOT_STARTED`
> 目标宿主：After Effects 25.x
> 调查刷新：同时参考 2026-08-13 可用的现行 Adobe Help；不改变 25.x 验收基线
> 目标桥接：AEGP C++ 原生感知面 + ExtendScript 高层 DOM/兼容回退
> 前置条件：Gate D Tier-1 冻结
> 后续门禁：S2A 通过后才允许启动 S2B AE Mutation/Layout

## 1. 声明

本文档定义 Agent 如何回读当前 AE 合成，重点回答“每个图层在哪里”“对象之间是什么空间关系”和“最终画面长什么样”。当前没有实现 AEGP Plug-in、ExtendScript、CEP、`afterfx`/`aerender` Runner、Fixture 或真实 Adapter。

- 所有能力均为设计候选，必须在目标 AE 25.x 实机验证。
- `Structure Snapshot` 不等于最终像素。
- AEGP 返回的 Layer-to-World 矩阵可以是精确宿主事实，但由矩阵推导的屏幕可见边界仍可能是带置信度的几何结论。
- 最终视觉必须由 AE 自身的 AEGP 内存渲染或正式文件渲染提供。
- S2A 不开放写权限，也不接受 ADR-012。

## 2. 控制面调查结论

AE 复杂动效的推荐控制链路为：

```text
用户意图
→ 版本化 MotionPlan
→ Schema / Policy / Capability 校验
→ 确定性 Motion Compiler
→ 白名单 ExtendScript 原语
→ Agent Project Copy / Agent Comp
→ AEGP + ExtendScript CompositionSnapshot 回读
→ AEGP 内存帧 + Render Queue / aerender 归档证据
→ 结构与视觉验收
→ 审计、补偿或降级
```

边界：

- AEGP C++ 是精确 Layer-to-World 矩阵、Layer/Comp 时间、稳定 Layer ID、Parent/Matte、Frame Receipt、`AEGP_WorldH` 像素、Rendered Region 和音频感知的主路径。
- ExtendScript 是高层 Project/Comp/Layer/Property DOM、脚本兼容和受限写操作的目标通道。
- `afterfx.exe -r <script.jsx>` 可把脚本发送到已有 AE 实例，单实例、错误回传和进程归属仍需 S2B 验证。
- `aerender` 与 Render Queue 是批量、文件归档和跨路径复核通道，不再是低延迟像素感知的唯一方案。
- CEP 12 只作为可替换薄桥，通过 JSX 与 AE DOM 交互，不承载业务状态。
- 截至本次调查，没有找到公开 AE 专用 UXP DOM 已取代 ExtendScript 的证据。
- AEGP 不承载 Intent、世界图、ContextCompiler、批注或计划；它是主线程驱动的薄宿主感知桥，不是后台业务服务。

复杂运动图形分四级实现：

1. 模板实例化：参数化 Comp、MOGRT/模板、品牌资产替换。
2. 结构化编舞：受限图层、关键帧、父级、时间和布局原语。
3. 受限表达式模板：审核过的表达式片段和参数，不接受任意代码。
4. 原生插件：只有 ExtendScript/表达式无法满足且成本可接受时进入。

LLM 不直接生成并执行任意 JSX。相同 `planHash + idempotencyKey` 重试不得重复创建 Comp、Precomp、图层或关键帧。

## 3. Spike 目标

S2A 必须让 Agent 在不改变用户工程的前提下回答：

1. 当前 Project、Comp、时间、渲染器和色彩上下文是什么。
2. Comp 中有哪些 Layer，顺序、类型、in/out、开关、父级、Matte、3D、Mask、Effect 是什么。
3. 指定时间每个关键 Property 的求值、关键帧和表达式摘要是什么。
4. 任意 2D/3D Layer 在指定时间的精确 `layerToWorld4x4`、父级链、Layer/Comp 时间映射和可证明的 Camera/View 关系是什么。
5. 每个可观测图层在 Comp 画面中的四边形、边界、深度和对象间空间关系是什么，并明确哪些是精确事实、推导或 Unknown。
6. 当前 Comp 最终渲染帧能否从 AE 内存直接取得，实际像素与已渲染区域是什么。
7. 当前 Comp 时间范围的最终音频实际是什么。
8. 当前时间在 30 秒 Comp、Motion Phase、Precomp 层级和根交付物中的位置是什么。
9. 某图层的视觉依赖闭包包含哪些 Matte、父级、调整层、相机、灯光、Precomp 和效果。
10. JSON、矩阵、几何叠加图、像素、音频和正式文件渲染是否来自同一 `snapshotId` 与工程状态。
11. 哪些几何、像素归因、Light 或变更事件状态无法可靠确定。

## 4. CompositionSnapshot 四层模型

### 4.1 Structure Snapshot

由 AEGP 与 ExtendScript 组合读取：

- AEGP：Project/Item/Comp/Layer Handle、Layer ID、Object Type、Parent、Track Matte、Layer/Comp 时间与时间转换。
- ExtendScript：Project 路径、dirty 状态候选、宿主版本和高层项目设置。
- ExtendScript：Comp Item ID、名称、尺寸、像素长宽比、帧率、时长、当前时间、work area、renderer。
- ExtendScript：Layer index、name、type、source、enabled、solo、locked、shy、guide、adjustment、3D、collapse transformation、motion blur。
- AEGP/ExtendScript 交叉核验 Layer in/out/start/stretch/time remap、parent、track matte 类型与目标。
- Transform、Camera、Light、Material Options 等 Property Group。
- Property matchName、value、`valueAtTime(t, false)`、关键帧、插值、表达式、expressionEnabled 和 expressionError。
- Mask、Effect、Marker、Text/Shape 摘要。
- Nested Comp 与 Footage 引用。

结构层回答“工程里有什么”和“参数是什么”，不能回答模糊、发光、遮罩、混合、运动模糊和 3D 摄像机之后最终像素是什么。

### 4.2 Matrix and Geometry Snapshot

候选算法：

1. 通过 AEGP Layer Suite 的 `AEGP_GetLayerToWorldXform()` 在指定 Comp 时间取得 `layerToWorld4x4`；该矩阵是 Layer 空间到 World 空间的精确宿主变换候选。
2. 通过 AEGP Layer/Comp 时间 API 记录 `compTime`、`layerTime`、in/out/duration、stretch 与时间映射。
3. 通过 ExtendScript `sourceRectAtTime(t, includeExtents)` 或可证明的源范围取得 layer-space 内容矩形，并构造四个角点。
4. 将角点经 `layerToWorld4x4`、活动 Camera/View 投影和像素长宽比转换为 `quadComp`；若公开 AEGP 无法完整提供 Camera/View 投影，则只输出 world-space 几何，并把 comp-space 结果降为 `APPROXIMATE` 或 `UNKNOWN`。
5. 使用 ExtendScript `sourcePointToComp()` 或诊断副本表达式 `toComp(point, t)` 做交叉验证，不向用户原 Layer 注入表达式。
6. 输出矩阵、四边形、轴对齐边界、深度/相机摘要、对象关系和误差原因。

Geometry 必须带：

```text
matrixConfidence = EXACT | APPROXIMATE | UNKNOWN
boundsConfidence = EXACT | APPROXIMATE | UNKNOWN
geometryMethod
geometryWarnings[]
sampleTime
activeCameraId
parentChain[]
```

`layerToWorld4x4` 在支持场景通过 Fixture 后可以标记 `EXACT`；最终可见边界默认仍为 `APPROXIMATE`，原因包括：

- `sourceRectAtTime()` 是内容矩形，不是效果后的 alpha bounds。
- Mask、feather、blur、glow、shadow、stroke、motion blur 和 blending 会扩展或改变可见像素。
- Adjustment Layer 和 Track Matte 的视觉作用不是单层矩形。
- 3D Layer 的摄像机、景深、遮挡、塌陷变换和渲染器会改变屏幕结果。
- Text/Shape 的 extents、第三方效果和表达式可能有版本差异。

Geometry 只用于布局、选择、诊断和粗略归因；最终视觉验收必须看 Render Evidence。

### 4.3 In-Memory Render and Audio Evidence

AEGP Render Suite 是低延迟正式感知主候选：

- 创建并校验 `AEGP_RenderOptionsH`，绑定 Comp Item、请求时间、时间步长、World Type、下采样、ROI 和 Matte Mode。
- `AEGP_RenderAndCheckoutFrame()` 返回 `AEGP_FrameReceiptH`。
- 从 Frame Receipt 读取 `AEGP_WorldH`，再取得位深、宽高、row bytes、base address 和 Rendered Region。
- 完成、取消和错误路径均调用 `AEGP_CheckinFrame()`，不得把 Receipt 或 World 的借用内存越过有效生命周期。
- `AEGP_RenderNewItemSoundData()` 是指定时间范围、采样率、编码和声道布局的音频读取候选；必须证明其输出是目标 Comp/Item 的预期渲染音频。

`AEGP_WorldH` 可以让 Agent 不落盘取得 AE 渲染像素，但不能因此省略证据绑定。进入 Core Host 前必须生成 canonical pixel/audio digest，记录 Render Options 和 capture epoch；需要长期审计时再编码成 PNG/EXR/WAV 工件。

AEGP Frame Receipt 当前未证明提供足以独立确认“实际渲染宿主时间”的公开 metadata。S2A 必须把请求时间、Render Options digest、前后 fingerprint 和调用生命周期作为证据；若无法排除缓存或错帧，不得标为一致。

### 4.4 Archived and Diagnostic Render Evidence

文件归档路径：

- AE Render Queue 单帧/短序列输出；或
- 受控项目副本上的 `aerender` PNG/EXR/WAV 输出。

建议证据类型：

| 类型 | 含义 |
| --- | --- |
| `FULL_COMPOSITE_MEMORY` | AEGP 返回的当前 Comp 内存最终帧 |
| `FULL_COMPOSITE_ARCHIVE` | Render Queue/`aerender` 的可归档正式帧 |
| `COMPOSITE_AUDIO_MEMORY` | AEGP 返回的目标时间范围音频 |
| `ID_OVERLAY` | 在诊断副本中给可见 Layer 标注稳定 Layer ID |
| `GEOMETRY_OVERLAY` | 在正式帧上叠加 `quadComp`、AABB 和置信度 |
| `DEPENDENCY_RENDER` | 保留目标 Layer 视觉依赖闭包的诊断渲染 |
| `SOURCE_PREVIEW` | 原始 Footage/Precomp 预览，不代表最终合成 |

`CompItem.saveFrameToPng()` 未出现在公开 Scripting Guide 中，社区长期报告 alpha 黑边、色深变暗、错误帧和兼容性问题。它可以作为探测或降级候选，但不得成为生产环境唯一正式证据路径。

## 5. 为什么不能 Solo 单层

直接 Solo 目标 Layer 会改变渲染关系，可能丢失：

- Track Matte 与被遮罩层。
- Adjustment Layer。
- 父级链。
- Camera、Light、3D 遮挡和景深。
- Blending Mode 与下方背景。
- Nested Comp、Collapse Transformations。
- 全局运动模糊、表达式引用和其他效果依赖。

诊断必须先计算 Dependency Closure，再在临时项目副本或诊断 Comp 中保留依赖。

依赖闭包候选：

```text
target layer
+ parent chain
+ track matte source/consumer
+ referenced precomps and footage
+ adjustment layers affecting target range
+ active camera and relevant lights
+ expression-referenced layers/properties where discoverable
+ layers required by blending/background interpretation
```

无法证明闭包完整时，证据类型必须降为 `SOURCE_PREVIEW` 或 `INFERENCE`，不能标成目标 Layer 的最终像素。

## 6. Snapshot Schema 候选

```json
{
  "schemaVersion": "ae-composition-observation/0.1",
  "snapshotId": "obs-ae-uuid",
  "capturedAt": "2026-08-13T00:00:00Z",
  "host": {
    "name": "After Effects",
    "hostVersion": "25.x",
    "scriptEngine": "ExtendScript",
    "scriptBridgeVersion": "not-implemented",
    "nativeAegpBridgeVersion": "not-implemented"
  },
  "project": {
    "pathHash": "sha256:...",
    "projectFingerprint": "sha256:...",
    "dirtyBefore": false,
    "dirtyAfter": false
  },
  "rootDeliverableId": "deliverable-master-001",
  "temporalLocus": {
    "hostObjectId": "comp:0",
    "normalizedProgress": {
      "rootDeliverable": 0.3333,
      "hostObject": 0.3333
    },
    "hierarchy": [],
    "semanticPosition": {
      "motionPhase": "SETTLE"
    },
    "eventDeltasUs": {},
    "neighborhoodRefs": {}
  },
  "composition": {
    "compId": 0,
    "name": "",
    "width": 1920,
    "height": 1080,
    "pixelAspect": 1.0,
    "frameRate": 25.0,
    "time": 0.0,
    "renderer": "",
    "activeCameraId": null,
    "layers": [
      {
        "layerId": 0,
        "index": 1,
        "name": "",
        "layerType": "AV",
        "sourceItemId": null,
        "timing": {},
        "switches": {},
        "parentId": null,
        "trackMatte": {},
        "masks": [],
        "effects": [],
        "propertiesDigest": "sha256:...",
        "matrix": {
          "layerToWorld4x4": [],
          "matrixConfidence": "EXACT",
          "sampleCompTime": 0.0,
          "sampleLayerTime": 0.0,
          "parentChain": []
        },
        "geometry": {
          "sourceRect": {"top": 0, "left": 0, "width": 0, "height": 0},
          "quadComp": [],
          "aabbComp": null,
          "boundsConfidence": "APPROXIMATE",
          "geometryMethod": "SOURCE_RECT_PLUS_SPACE_CONVERSION",
          "geometryWarnings": []
        }
      }
    ]
  },
  "renderEvidence": [
    {
      "evidenceId": "ev-ae-frame-uuid",
      "type": "FULL_COMPOSITE",
      "snapshotId": "obs-ae-uuid",
      "projectFingerprint": "sha256:...",
      "hostObjectId": "comp:0",
      "hostTime": {"seconds": 0.0},
      "compId": 0,
      "time": 0.0,
      "evidenceType": "FULL_COMPOSITE_MEMORY",
      "storage": "IN_MEMORY",
      "artifactRef": null,
      "sha256": "sha256:...",
      "worldType": "",
      "width": 1920,
      "height": 1080,
      "rowBytes": 0,
      "renderedRegion": {}
    }
  ],
  "audioEvidence": [
    {
      "evidenceId": "ev-ae-audio-uuid",
      "type": "COMPOSITE_AUDIO_MEMORY",
      "snapshotId": "obs-ae-uuid",
      "projectFingerprint": "sha256:...",
      "hostObjectId": "comp:0",
      "hostTimeRange": {"startSeconds": 0.0, "endSeconds": 1.0},
      "sampleRate": 48000,
      "channelCount": 2,
      "sampleFormat": "",
      "sha256": "sha256:..."
    }
  ],
  "inferences": [],
  "unknowns": [],
  "consistency": {
    "preFingerprint": "sha256:...",
    "postFingerprint": "sha256:...",
    "renderQueueDigestBefore": "sha256:...",
    "renderQueueDigestAfter": "sha256:...",
    "status": "CONSISTENT"
  }
}
```

所有证据必须绑定：

```text
compId + time + projectFingerprint + snapshotId
```

Layer 使用 AE 22.0 起公开的持久 `Layer.id`；导入到另一项目后 ID 会重分配，因此仍需绑定项目 fingerprint。

矩阵必须保存采用的行列约定、坐标系 handedness、单位、采样 Comp/Layer 时间和矩阵 Suite 版本；禁止只保存人类可读 Position/Rotation/Scale 后再反推矩阵。

`rootDeliverableId` 缺失时必须为 `null` 并携带 reason code；此时只能报告当前 Comp 内位置，如“30 秒合成中的第 10 秒”，不得声称知道其在全片中的比例。

每个 `renderEvidence`、`audioEvidence`、诊断证据和 `inference` 条目必须显式重复 `snapshotId`、`projectFingerprint`、`hostObjectId` 与 `hostTime/hostTimeRange`，不得只依赖顶层隐式继承；Layer 级证据还必须包含 `layerId` 或明确的 Dependency Closure 引用。

## 7. 一致性协议

AE ExtendScript 与 AEGP 没有已证明的共享原子读取锁。S2A 使用 capture epoch、双快照和副作用审计：

```text
在主线程回调或 idle hook 捕获 Context + fingerprint S0
→ AEGP/ExtendScript Structure Snapshot
→ AEGP Matrix + Geometry Snapshot
→ AEGP Frame Receipt / World 内存帧
→ AEGP 目标范围音频
→ 必要的诊断副本 Render
→ 按证据策略执行 Render Queue / aerender 归档交叉验证
→ 捕获 fingerprint S1
→ 比较 Comp/Layer/Property/Render Queue/dirty/capture epoch 状态
→ 一致则封装；不一致则 PROJECT_DRIFT
```

### 7.1 AEGP 线程与调用调度

AEGP Suite 调用默认必须发生在 AE 主线程回调或 idle hook 允许的上下文中。Native Bridge 采用：

```text
Core Host 发只读 observation request
→ IPC 入队
→ AE 主线程/idle hook 取请求
→ 短事务捕获结构、矩阵、帧或音频
→ 复制为 Bridge 自有内存并释放 AE Receipt/Handle
→ IPC 返回摘要和共享内存/工件引用
```

规则：

- 不从任意后台线程直接调用 AEGP Suite。
- 单次回调必须有时间预算，长任务拆成可取消的阶段并在阶段之间复核 revision。
- AEGP Async Manager 面向 Effect custom UI 的被动帧请求，不作为通用后台工程读取或异步渲染服务。
- IPC 超时、用户取消、AE 关闭、项目切换和插件卸载必须释放 Frame Receipt、World、Sound Data、Render Options 和 Bridge 自有共享内存。
- 若主线程调度导致无法接受的 UI 卡顿或延迟，相关能力降级为按需捕获，不宣传为实时同步。

### 7.2 In-Memory Render 策略

S2A 必须验证：

1. 相同 Comp/时间/Render Options 重复请求是否返回稳定像素。
2. `AEGP_FrameReceiptH` 与 `AEGP_WorldH` 的所有权、Check-in 次序和错误路径。
3. World Type、位深、alpha、row bytes、ROI、downsample、像素长宽比和色彩管理。
4. Rendered Region 是否能可靠区分已渲染区域与完整帧。
5. 请求时间、缓存和实际帧之间能否通过 Fixture 排除错帧。
6. 内存帧与 Render Queue/`aerender` 文件帧在容许的色彩/格式转换后是否一致。

如果只能取得来源不明或生命周期不安全的 World，S2A 为 No-Go。

### 7.3 Render Queue 策略

优先级：

1. AEGP 内存帧作为当前状态低延迟正式证据。
2. 能包含当前未保存状态、且可证明 Render Queue 完整恢复的临时单帧任务。
3. 明确授权并生成的 observation project copy，再由 `aerender` 渲染。
4. 仅在正式路径不可用时使用降级预览，并标记非正式证据。

S2A 必须实测：

- 临时 Render Queue Item 的创建、输出模板、时间范围、执行和移除是否可精确恢复。
- 原队列顺序、状态、输出路径和通知设置是否保持不变。
- dirty flag 是否因捕获改变。
- 未保存工程如何获得“当前状态”正式帧，且不静默保存或覆盖用户文件。

如果只能渲染上次保存状态，Snapshot 必须标记 `SAVED_STATE_ONLY`，不能声称观察了当前未保存画面。

### 7.4 跨桥 capture epoch

AEGP 与 ExtendScript 证据必须共享：

```text
captureEpoch
targetCompId
targetCompTime
preAegpDigest
preScriptDigest
matrixRequestIds
frameReceiptRequestId
audioRequestId
postAegpDigest
postScriptDigest
captureStartedAt / captureCompletedAt
```

任一桥发现 Comp、time、Layer ID/order、Parent/Matte、Property digest、renderer 或项目 revision 候选变化，矩阵、像素和音频必须整体作废。不得把旧 ExtendScript JSON 与新 AEGP World 拼成一个 CompositionSnapshot。

### 7.5 漂移条件

以下任一变化使整包证据失效：

- 活动 Project/Comp/time 改变。
- Layer 数量、ID、顺序、timing、switch、parent、Matte、Property digest 改变。
- 表达式、Effect、Mask、Camera、Renderer 或色彩设置改变。
- Render Queue 未恢复到捕获前摘要。
- dirty 状态被 Agent 改变且无法恢复。
- 渲染来自不同项目副本 revision。
- AEGP 与 ExtendScript 的 target Comp/time 或 capture epoch 不一致。
- Matrix、Frame Receipt、World 或 Sound Data 的请求期间发生影响目标 Comp 的变化。

## 8. Agent 工具接口候选

| 工具 | 作用 | 默认输出 |
| --- | --- | --- |
| `ae.get_active_context` | 获取项目、Comp、时间、版本和 dirty 状态 | 小型上下文 |
| `ae.capture_composition_snapshot` | 捕获结构、几何、正式帧引用和一致性 | 精简场景图 |
| `ae.inspect_layer` | 展开 Layer、Property、Mask、Effect、表达式和依赖 | 单层详情 |
| `ae.sample_properties` | 在指定时间集合执行 `valueAtTime` | 属性样本 |
| `ae.get_layer_world_matrix` | 取得指定 Comp 时间的精确 `layerToWorld4x4` 与时间映射 | MatrixEvidence |
| `ae.render_frame_memory` | 通过 AEGP Frame Receipt/World 取得不落盘最终帧 | Native RenderEvidence |
| `ae.render_frame_archive` | 通过 Render Queue/`aerender` 输出可归档帧 | File RenderEvidence |
| `ae.read_composition_audio` | 通过 AEGP 读取目标时间范围的 Comp/Item 音频 | AudioEvidence |
| `ae.render_layer_diagnostic` | 在诊断副本输出依赖闭包、ID 或几何叠加图 | DiagnosticEvidence |
| `ae.capture_motion_neighborhood` | 捕获 enter/hold/exit、micro/local/comp 所需帧和属性样本 | NeighborhoodEvidence |
| `ae.diff_snapshots` | 比较两个 CompositionSnapshot | 结构化 diff |
| `ae.list_observation_unknowns` | 返回当前版本无法证明的字段 | Unknown 列表 |

LLM 默认只接收 Comp 摘要、Layer 场景图、当前帧和高风险 Unknown，不一次展开数百个 Property。需要时按 `layerId` 和 Property path 分页读取。

## 9. 未知与限制

| 问题 | 当前结论 |
| --- | --- |
| DOM 直接取得最终单层像素 | 未公开；必须用诊断渲染并说明依赖 |
| `sourceRectAtTime` 代表效果后可见边界 | 否，只作为近似 |
| AEGP `layerToWorld4x4` 等于最终屏幕可见区域 | 否；它是空间变换事实，不包含像素扩展、遮挡、混合和效果 |
| AEGP Frame Receipt 独立报告实际渲染时间戳 | 未证明；必须绑定请求时间和前后 fingerprint |
| AEGP 通用后台线程读取工程/渲染 | 不允许假定；默认在主线程回调或 idle hook 调度 |
| Async Manager 可作为通用后台工程/渲染服务 | 否；只作为 Effect custom UI 被动帧请求语境，不进入 Core Observation 架构 |
| `sourcePointToComp` 对全部 2D/3D/父级/时间语义一致 | 待 S2A Fixture |
| 表达式 `toComp(point,t)` 可无副作用直接供脚本调用 | 不能假定；只在诊断副本求值 |
| Motion Blur、Blur、Glow、Shadow 的精确像素 bounds | `UNKNOWN`，依赖渲染 |
| 第三方插件的参数、缺失状态和渲染一致性 | 逐插件探测 |
| Collapse Transformations / Continuously Rasterize | 结构可读候选，几何和像素必须实测 |
| 3D Renderer、Camera DOF、Light、遮挡的对象级像素归因 | 无直接可靠分解 |
| 未保存工程的正式当前帧 | 优先证明 AEGP 对当前内存工程状态的渲染；文件归档需证明临时 RQ 完整恢复，否则标记降级 |
| AE 专用 UXP DOM | 本次未找到公开证据，不作为架构前提 |
| Light 完整参数和通用工程变更事件流 | 公开能力未完整证明；逐字段/事件返回 Unknown |

## 10. 当前点、运动阶段与空间邻域

AE Observation 不能只返回当前帧和 Transform。Core Host 必须基于同一 Snapshot 编译：

- 当前 Comp 时间与 normalized progress，例如“30 秒 Comp 中第 10 秒，进度 33.33%”。
- 当前 Layer 时间、Time Remap/Stretch 后的位置和 Precomp 层级。
- `ENTER`、`HOLD`、`TRANSITION`、`SETTLE`、`EXIT` 等 `motionPhase`；若来自模型或规则，必须标记 provenance/confidence。
- 当前对象前后关键姿态、速度/加速度/缓动候选、父级/Matte/Camera/Light 关系。
- 当前对象与其他对象的距离、相交、包含、对齐、遮挡候选和 depth order。
- 当前 Comp 在 `rootDeliverableId` 中的映射与全片位置；无法从 Premiere/Dynamic Link/人工配置证明时，只报告 Comp 内位置。

建议上下文尺度：

| 尺度 | 默认内容 | 目的 |
| --- | --- | --- |
| `micro` | 当前时间前后若干帧、矩阵和属性样本 | 抖动、错帧、速度突变、运动模糊 |
| `local` | 当前动画段的 enter/hold/exit | 编舞、层级、节奏和缓动 |
| `comp` | 当前 Comp 全局摘要和关键状态变化 | 动效结构、重复模式和视觉一致性 |
| `global` | 根交付物中的 Shot/Scene/Story Beat 映射 | 动效为什么出现、与剪辑和表达意图的关系 |

窗口大小和采样策略由 S9 Fixture 冻结。没有 `rootDeliverableId` 时，Agent 可以知道“当前画面是 30 秒效果中的第 10 秒”，但不能声称知道它位于整片三分之一处。

## 11. Fixture

| Fixture ID | 场景 | 必须证明 |
| --- | --- | --- |
| AE-OBS-001 | 普通 2D Footage | Layer、Transform、sourceRect、quad 与正式帧一致 |
| AE-OBS-002 | 非中心 Anchor + Rotation + Scale | 不能用 Position 代替屏幕位置 |
| AE-OBS-003 | 两级 Parent 链 | local/world/comp 语义和 parentId 保持 |
| AE-OBS-004 | 3D Layer + Camera + Light | quad/深度带置信度，最终视觉由 Render 证明 |
| AE-OBS-005 | Track Matte | 依赖闭包保留 Matte 与被遮罩层 |
| AE-OBS-006 | Adjustment Layer + Blend Mode | 不做单层 Solo 误判 |
| AE-OBS-007 | Blur/Glow/Shadow/Mask Feather | sourceRect 与最终 alpha bounds 差异被标注 |
| AE-OBS-008 | Text + Shape + Pixel Aspect | bounds、extents 和 Comp 坐标误差可测 |
| AE-OBS-009 | Nested Comp + Collapse Transformations | 结构与渲染关系可追踪 |
| AE-OBS-010 | Expression + Property Keyframes + Time Remap | `valueAtTime(t,false)` 与渲染时间一致 |
| AE-OBS-011 | Motion Blur + Frame Blending | 几何不冒充最终像素 |
| AE-OBS-012 | 第三方效果缺失/报错 | 结构化 Unknown/Error，不伪造画面 |
| AE-OBS-013 | 未保存 dirty 工程 | 正式帧状态来源明确，不静默保存 |
| AE-OBS-014 | 渲染期间人工编辑 | S0/S1 不一致并返回 `PROJECT_DRIFT` |
| AE-OBS-015 | 原 Render Queue 已有任务 | 捕获后队列摘要完全恢复 |
| AE-OBS-016 | 100 次重复捕获 | 原 Comp、Layer、RQ、dirty 状态和临时资源无变化 |
| AE-OBS-017 | 2D/3D/Parent/Camera 的 AEGP 矩阵金标 | `layerToWorld4x4`、Comp/Layer 时间和独立计算一致 |
| AE-OBS-018 | AEGP 内存帧与 Render Queue/`aerender` 文件帧 | 同时间、Render Options 和色彩转换后像素一致 |
| AE-OBS-019 | ROI/Downsample/8/16/32-bpc/alpha | World、row bytes、Rendered Region 与证据 metadata 正确 |
| AE-OBS-020 | Comp 音频、Time Remap/Stretch 和嵌套 | AEGP 音频范围与基准文件渲染一致 |
| AE-OBS-021 | AEGP 主线程/idle 捕获期间人工编辑 | 跨桥 capture epoch 失效且 UI 不长时间冻结 |
| AE-OBS-022 | 有根/无根 + 30 秒 Comp 第 10 秒 | Comp 进度始终正确；全片进度仅在根映射存在时生成 |
| AE-OBS-023 | enter/hold/settle/exit + 多对象空间关系 | 多尺度邻域包含关键姿态、矩阵、正式帧和关系证据 |

## 12. 通过条件

S2A 只有全部满足时才可 `ACCEPTED`：

1. Agent 能列出全部 Layer 及其类型、顺序、时间、父级、Matte、3D、Mask、Effect、关键帧和表达式摘要。
2. 支持场景能返回指定时间的精确 `layerToWorld4x4`、Comp/Layer 时间映射，以及带 `EXACT`、`APPROXIMATE` 或 `UNKNOWN` 的 `quadComp`/AABB。
3. Agent 能通过 AEGP 返回 AE 自身的 `FULL_COMPOSITE_MEMORY`，并能用文件渲染做归档或交叉验证。
4. Agent 能在支持场景读取目标时间范围的 AE 渲染音频，不支持项明确降级。
5. ID/Geometry Overlay 能把 JSON Layer ID、矩阵和画面诊断位置对应起来。
6. 依赖诊断不通过简单 Solo 破坏 Matte、Adjustment、Parent、Camera 或 Blend 关系。
7. JSON、Matrix、Geometry、Pixel、Audio 和 `TemporalLocus` 绑定同一 `snapshotId + compId + time + projectFingerprint`。
8. Agent 能说明 Comp 内位置和 Motion Phase；只有存在根交付物映射时才说明全片位置。
9. 工程漂移会使证据失效，不进入 S2B 写阶段。
10. 原 Comp、Layer、选择、时间、Render Queue 和 dirty 状态保持不变。
11. 100 次稳定 Fixture 捕获不遗留 Frame Receipt、World、Sound Data、Render Options、临时 Comp、Layer、队列项、文件或可归属进程。

候选误差指标：

- 普通 2D、无父级、无 3D 的几何 overlay 顶点绝对误差暂定不高于 0.5 Comp 像素。
- 父级/3D 的阈值由 S2A 实测冻结；未通过项为 `PLAN_ONLY` 或 `DISABLED`。
- 正式渲染尺寸、帧时间和证据 metadata 完整率为 100%。
- 未授权 Adobe 写副作用为 0。

## 13. No-Go

满足任一条件，S2A 失败，S2B 不得启动：

- 只能读取 Position/Scale，无法得到可核验 Comp 几何或 Overlay。
- 无法取得或安全释放 `AEGP_FrameReceiptH`/`AEGP_WorldH`，只能使用源图或 Viewer 截屏。
- 不能通过 AEGP 得到精确 Layer-to-World 矩阵，却把 ExtendScript Position/Scale 宣称为任意 2D/3D 精确空间状态。
- 从任意后台线程调用 AEGP，或把 Async Manager 当作通用后台工程读取服务。
- 依赖 `saveFrameToPng()` 作为唯一生产路径。
- 诊断通过 Solo 破坏 Matte、Adjustment、Parent、Camera、Blend 或 Precomp 关系。
- 无法证明 ExtendScript 结构、AEGP 矩阵、像素和音频来自同一 capture epoch。
- 捕获会改变原 Comp、Layer、时间、Render Queue、dirty 状态或用户文件，且不能精确恢复。
- 未支持的 3D、父级、表达式或第三方插件被静默按普通 2D 处理。
- 缺少 `rootDeliverableId` 或映射时仍声称知道当前 Comp 在全片的位置。
- Context 只有当前帧和当前 Layer，无法取得任务所需的关键姿态、motion phase、空间依赖和 Comp/全片邻域。

失败时只输出 MotionPlan、布局预览和 JSX 工件，不启用自动写入。

## 14. 计划证据包

以下路径只定义未来证据 ID，本轮不创建通过报告：

- `EV-S2A-001`：AE 25.x ExtendScript/Render Queue/`aerender` Capability 探测。
- `EV-S2A-002`：Structure Snapshot 全图层 JSON 与字段完整性报告。
- `EV-S2A-003`：2D/Parent/3D Geometry 与 Overlay 误差报告。
- `EV-S2A-004`：`FULL_COMPOSITE`、ID Overlay、Dependency Render 和哈希。
- `EV-S2A-005`：S0/S1 漂移注入、Render Queue/dirty 状态副作用审计。
- `EV-S2A-006`：100 次重复捕获、临时文件与进程清理报告。
- `EV-S2A-007`：Unknown、第三方插件和降级行为矩阵。
- `EV-S2A-008`：AEGP Layer-to-World Matrix、Layer/Comp 时间和空间关系金标报告。
- `EV-S2A-009`：Frame Receipt/World 内存像素、Rendered Region、文件渲染一致性和资源生命周期报告。
- `EV-S2A-010`：AEGP 音频、主线程/idle 调度、跨桥 capture epoch 与延迟报告。
- `EV-S2A-011`：Comp/根交付物 TemporalLocus、Motion Phase 和多尺度空间邻域报告。

## 15. 资料

官方资料：

- [After Effects Scripts](https://helpx.adobe.com/after-effects/desktop/automate-in-after-effects/automate-animation/scripts.html)
- [Automated rendering with aerender](https://helpx.adobe.com/after-effects/desktop/render-and-export/automate-rendering/automated-rendering-network-rendering.html)
- [After Effects Expression Language Reference](https://helpx.adobe.com/after-effects/desktop/work-with-expressions/expression-language-reference/expression-language-reference.html)
- [After Effects Supported File Formats](https://helpx.adobe.com/after-effects/desktop/get-started/supported-file-formats/supported-file-formats.html)
- [Adobe CEP Resources](https://github.com/Adobe-CEP/CEP-Resources)
- [Adobe CEP Getting Started](https://github.com/Adobe-CEP/Getting-Started-guides)
- [After Effects C++ SDK: AEGP Suites](https://ae-plugins.docsforadobe.dev/aegps/aegp-suites/)
- [After Effects C++ SDK: AEGP Implementation](https://ae-plugins.docsforadobe.dev/aegps/implementation/)
- [After Effects C++ SDK: What's New](https://ae-plugins.docsforadobe.dev/intro/whats-new/)

社区维护的 API 索引，仅作定位，最终以目标版本实机 Spike 为准：

- [After Effects Scripting Guide community docs](https://ae-scripting.docsforadobe.dev/)
