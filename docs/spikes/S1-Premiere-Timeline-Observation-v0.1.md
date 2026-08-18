# S1A Premiere Timeline Observation v0.1

> 日期：2026-08-13
> 状态：`DESIGN_ONLY / NOT_STARTED`
> 目标宿主：Premiere Pro 25.6.x 验收基线
> 兼容性观察：Premiere Pro 26.3 API 变化需单独记录，不改变当前 25.6.x 基线
> 目标桥接：UXP 结构面 + Premiere C++ Sequence Render/Audio 原生感知面
> 前置条件：Gate D Tier-1 冻结
> 后续门禁：S1A 通过后才允许启动 S1B Premiere Mutation

## 1. 声明

本文档汇总截至 2026-08-13 的 API 与架构调查，定义 Agent 如何感知 Premiere 当前时间线和最终画面。它不是插件实现、实机报告或通过证据。

- 当前仓库没有真实 Premiere UXP Bridge。
- 当前仓库没有 Premiere C++ Observation Plug-in 或 Sequence Render/Audio Bridge。
- 本轮没有打开、读取或修改 `.prproj`。
- 下述字段必须在目标机器上逐项探测，不能仅凭类型定义进入 Capability Matrix。
- API 文档没有公开的字段必须返回 `UNKNOWN`，不得用 UI 文案、名称或模型猜测代替。
- C++ SDK 文档中的 Suite 可用性、插件类型、生命周期、线程和播放器状态语义必须实机证明；“存在函数”不等于 ShadowStudio 已拥有通用 Program Monitor 查询能力。

## 2. Spike 目标

S1A 必须让 Agent 在不修改项目的前提下回答：

1. 当前活动项目和活动序列是什么。
2. 播放头位于哪个 Premiere tick、对应哪个内部微秒和源 PTS。
3. 每条视频、音频和字幕轨上有哪些 TrackItem。
4. 每个 Clip 在序列中的开始/结束、源入出点、速度、倒放、禁用和素材来源是什么。
5. 当前 tick 哪些视频、音频、字幕、调整层、嵌套序列和效果可能参与结果。
6. 当前最终序列帧实际长什么样，并能否在不落盘的情况下取得宿主渲染像素。
7. 当前时间范围的 Premiere 最终混音实际是什么，而不是只读取源素材音频。
8. 当前点位于哪个 `rootDeliverableId`、Scene、Shot 和前后事件邻域；缺根时如何诚实降级。
9. 结构 JSON、帧、音频和语义邻域是否来自同一工程状态。
10. 哪些状态无法从公开 UXP/C++ API 可靠取得。

## 3. 产品边界

Premiere 是时间线和最终剪辑状态的权威来源。ShadowStudio 只保存带来源的 Observation Snapshot、分析结论和执行计划。

- 不建设自研多轨时间线或 Program Monitor。
- 不把源素材截图当作 Premiere 最终合成帧。
- 不把源素材音频、独立 ASR 或波形当作 Premiere 最终混音。
- 不把视觉模型的解释当作 Adobe 工程事实。
- 不因观察到一个对象就推断其 A/V Link、Targeting、锁定、多机位活动角度或字幕内部样式。
- 不把 Transmit 接收到的播放推送等同于可按需查询的 Program Monitor framebuffer。
- S1A 全程只读；任何写入、选择变化、播放头改变或导出设置持久变化均视为副作用。
- 原生插件只负责宿主 ID、时间、帧、音频和 revision/digest；`TemporalLocus`、世界图、ContextCompiler、Intent、批注和长期缓存仍属于 Core Host。

## 4. 证据模型

### 4.1 `DIRECT_STRUCTURE`

由 Premiere UXP 公开 API 直接读取：

- Project GUID、路径、名称和活动序列。
- Sequence 播放头、起止点、零点、timebase、帧尺寸、视频/音频/字幕轨数量。
- Track 名称、索引、ID、静音状态和 TrackItem 列表。
- Clip 序列时间、源入出点、时长、速度、倒放、禁用、调整层状态和 ProjectItem。
- Video/Audio Component Chain、参数当前值、指定 tick 的值、关键帧时间列表。
- Sequence/Clip Marker 的名称、注释、颜色、类型、开始和时长。

`DIRECT_STRUCTURE` 只能说明 DOM 返回了什么，不能说明最终像素一定如何。

### 4.2 `DECODED_MEDIA`

通过 FFprobe/FFmpeg 对 ProjectItem 指向的源媒体独立取证：

- stream、codec、分辨率、sample rate、channel layout。
- packet/frame PTS、DTS、duration、timebase。
- 指定源 PTS 的解码帧、波形、响度或短音频片段。
- VFR、缺帧、旋转 metadata、代理与原始媒体差异候选。

源媒体解码不包含 Premiere 效果、转场、混合、调整层、嵌套序列、字幕、图形或最终调色，因此不能替代 `RENDER_EVIDENCE`。

### 4.3 `RENDER_EVIDENCE`

S1A 使用两级宿主渲染证据：

1. **`NATIVE_SEQUENCE_FRAME`**：通过 Premiere C++ Sequence Render Suite 在指定 `PrTime` 请求序列渲染帧，从 `SequenceRender_GetFrameReturnRec.outFrame` 取得 `PPixHand`。该路径用于低延迟、不落盘的 Agent 感知。
2. **`EXPORTED_SEQUENCE_FRAME`**：使用 UXP `Exporter.exportSequenceFrame(sequence, time, ...)` 导出 PNG/EXR 等文件。该路径用于可归档、可人工复核的正式证据和原生帧交叉验证。

二者都必须记录请求时间、像素格式、宽高、像素长宽比、色彩管理参数、宿主版本、Bridge 版本和像素哈希。内存帧在交给模型、编码器或缓存前先生成 canonical pixel digest；是否落盘由证据策略决定，而不是原生 API 的必需条件。

最低要求：

- 使用原始尺寸或明确记录请求尺寸、缩放和像素格式转换。
- 文件证据记录 SHA-256；内存证据记录 canonical pixel SHA-256、row bytes、pixel format 和生命周期。
- 可选生成播放头前后 Contact Sheet，但每帧都必须有独立 tick 和哈希。
- OCR、对象检测、人物、动作、镜头质量或构图判断写入 `INFERENCE`，并回指具体图片哈希。
- `PPixHand` 必须在 SDK 允许的生命周期内复制或消费并正确释放；不得把悬空句柄交给 Core Host。

Sequence Render Suite 是“按时间请求序列渲染结果”的候选能力，不等同于查询用户此刻看到的 Program Monitor framebuffer、叠加控件或 Viewer UI。公开 API 也未提供“每个 Clip 经全部合成后的独立像素”。这些能力保持 `UNKNOWN`。

### 4.4 `RENDERED_AUDIO_EVIDENCE`

Premiere C++ Sequence Audio Suite 是最终序列音频的候选正式路径：

- `MakeAudioRenderer()` 从指定 `PrTime`、采样率、声道类型和 `kPrAudioSampleType_32BitFloat` 创建 renderer。
- `GetAudio()` 连续返回各声道分离的浮点样本。
- `ReleaseAudioRenderer()` 必须在完成、取消和错误路径释放。

音频证据必须记录：

```text
startPrTime
duration
sampleRate
channelType
channelCount
sampleFormat
frameCount
perChannelDigest
interleaving = PLANAR
clippingPolicy
snapshotId
projectFingerprint
```

该路径必须用含轨道静音、Clip 音量/声像、音频效果、嵌套和过渡的 Fixture 验证，才能称为“最终序列混音”。未通过前仅标记 `NATIVE_AUDIO_CANDIDATE`，不得宣传为已完整听到 Program 输出。

### 4.5 `INFERENCE` 与 `UNKNOWN`

推理结果必须记录：

```text
inferenceId
modelId
modelRevision
inputEvidenceRefs
parameters
result
confidence
reasonCodes
```

若公开 API 或实机探测不能证明某字段，Snapshot 使用：

```json
{
  "status": "UNKNOWN",
  "reasonCode": "PUBLIC_API_NOT_PROVEN",
  "detail": "track lock getter not found in target API surface"
}
```

## 5. 已确认的宿主读取面

以下为官方文档已公开的候选能力，仍需 S1A 实机验证行为、性能和版本差异。

### 5.1 UXP 结构与离散文件证据

| 对象 | 候选读取面 | 证据类 | 备注 |
| --- | --- | --- | --- |
| `Project` | `getActiveProject()`、`getActiveSequence()`、GUID、路径、名称 | `DIRECT_STRUCTURE` | `UniqueSerializeable.getUniqueID()` 可用于 ProjectItem/Sequence 等可序列化对象 |
| `Sequence` | 播放头、in/out/end、zero point、timebase、frame size、轨道数量、selection | `DIRECT_STRUCTURE` | Premiere ticks 是 Adapter 内的 Adobe 主键 |
| `VideoTrack` / `AudioTrack` | 名称、ID、索引、静音、`getTrackItems()` | `DIRECT_STRUCTURE` | 文档有 lock-change event，但未公开稳定 lock getter |
| `CaptionTrack` | 名称、ID、索引、静音、`getTrackItems()` | `DIRECT_STRUCTURE` | cue 文本与样式结构尚未证明 |
| `VideoClipTrackItem` / `AudioClipTrackItem` | start/end/in/out/duration、track index、ProjectItem、speed、reverse、disabled、adjustment | `DIRECT_STRUCTURE` | TrackItem 稳定 GUID 未公开证明 |
| `ComponentParam` | 当前值、指定 tick 值、是否时变、关键帧列表 | `DIRECT_STRUCTURE` | 参数可读不等于效果最终像素可分解 |
| `Marker` | 名称、注释、颜色、类型、开始、时长 | `DIRECT_STRUCTURE` | `Marker.guid` 从 26.3 才公开 |
| `Exporter` | `exportSequenceFrame()` | `RENDER_EVIDENCE` | 25.6 起支持 BMP/DPX/GIF/JPG/EXR/PNG/TGA/TIF |
| `Project.lockedAccess()` | 候选一致性保护 | 协议能力 | 必须实测异步 getter 是否能在锁生命周期内完成 |

### 5.2 C++ 原生帧与音频

| Suite / 对象 | 候选读取面 | 证据类 | 必须实测 |
| --- | --- | --- | --- |
| Sequence Render Suite | `MakeVideoRenderer()`、`RenderVideoFrame()`、异步 render/prefetch、`ReleaseVideoRenderer()` | `NATIVE_SEQUENCE_FRAME` | 支持的插件类型、目标 Timeline 绑定、`PrTime` 语义、色彩管理、GPU/CPU 格式、同步/异步延迟 |
| `SequenceRender_GetFrameReturnRec` | `outFrame: PPixHand` | 内存像素 | pixel format、row bytes、alpha、所有权、复制/释放和句柄有效期 |
| Sequence Audio Suite | `MakeAudioRenderer()`、`GetAudio()`、`ResetAudioToBeginning()`、`ReleaseAudioRenderer()` | `RENDERED_AUDIO_EVIDENCE` | 最终混音覆盖面、声道布局、连续读取、seek/reset、效果和嵌套行为 |
| Transmitters | 播放时由宿主推送视频、音频和字幕到外部硬件 | `PLAYBACK_PUSH_CANDIDATE` | 仅可作为可选播放观察研究；不得冒充按需查询 framebuffer |

官方 Suite 文档位于 Exporter SDK 语境，参数也引用 Exporter Plug-in ID。S1A 必须先证明合法、稳定的插件形态和与 UXP/Core Host 的 IPC，再冻结原生 Observation Capability；不能假定任意 UXP Panel 可直接调用这些 C++ Suite。

### 5.3 25.6 与 26.3 版本边界

- Premiere Pro 25.6 是 UXP extensibility 的正式发布基线，当前项目继续以 25.6.x 验收。
- 26.3 将 `Sequence.setSelection()` 改为同步返回。
- 26.3 明确要求 `create*Action()` 在 `project.lockedAccess()` 内创建。
- 26.3 新增 `Marker.guid`，25.6 Snapshot 不能假定 Marker 有稳定 GUID。
- 版本差异必须由 `hostVersion + apiVersion + capabilityProbeVersion` 进入 Snapshot，禁止用最新文档反推 25.6 一定具备相同行为。

## 6. 尚未可靠公开的状态

截至本次调查，以下字段在公开 UXP 参考中未找到可直接依赖的稳定读取面，必须保持 `UNKNOWN` 并进入 Fixture：

| 状态 | 当前处理 |
| --- | --- |
| Track lock 当前值 | 只记录是否收到相关事件；没有 getter 证据时不推断 |
| Track Targeting | `UNKNOWN` |
| Clip A/V Link 关系 | `UNKNOWN`；不得仅按名称、时间重合或 ProjectItem 猜测 |
| 字幕 cue 文本、样式与内部对象 ID | `UNKNOWN` 或通过标准导出工件补证 |
| Essential Graphics 内部图层与完整样式 | `UNKNOWN` |
| 多机位当前活动角度与角度树 | `UNKNOWN` |
| VFR/drop-frame 明确标志 | 结合 Sequence display/timebase 与源媒体解码，只能形成候选，等待 S3 |
| Program Monitor framebuffer | 不存在公开反向查询路径；按时间感知使用 C++ Sequence Render 候选，归档使用 `exportSequenceFrame()` |
| 每 Clip 的最终合成像素 | 无直接 API；只保留结构归因和全序列渲染 |
| TrackItem 跨会话稳定 GUID | 未证明；使用组合锚点并标注稳定性 |
| Transmit 当前帧反向查询 | 文档描述宿主向外部硬件推送；未证明可被 Agent 任意查询 |
| C++ Suite 与 UXP DOM 原子锁 | 未证明；必须用 capture epoch、双摘要和变更事件检测 |
| C++ Sequence Audio 对全部混音语义的覆盖 | 等待目标版本 Fixture |

“未找到公开 API”不等于宿主内部不存在该状态，只表示 V1 Agent 不能把它当成已证明能力。

## 7. Snapshot Schema 候选

```json
{
  "schemaVersion": "premiere-observation/0.1",
  "snapshotId": "obs-pr-uuid",
  "capturedAt": "2026-08-13T00:00:00Z",
  "host": {
    "name": "Premiere Pro",
    "hostVersion": "25.6.x",
    "apiVersion": "25.6",
    "uxpBridgeVersion": "not-implemented",
    "nativeBridgeVersion": "not-implemented"
  },
  "project": {
    "guid": "adobe-guid",
    "pathHash": "sha256:...",
    "projectFingerprint": "sha256:...",
    "activeSequenceId": "sequence-guid"
  },
  "rootDeliverableId": "deliverable-master-001",
  "temporalLocus": {
    "hostObjectId": "sequence-guid",
    "normalizedProgress": {},
    "hierarchy": [],
    "semanticPosition": {},
    "eventDeltasUs": {},
    "neighborhoodRefs": {}
  },
  "time": {
    "premiereTicks": "0",
    "sequenceTimebase": "",
    "internalTimeUs": 0,
    "mappingVersion": "S3_PENDING"
  },
  "sequence": {
    "id": "sequence-guid",
    "name": "",
    "frameSize": {"width": 1920, "height": 1080},
    "tracks": [
      {
        "trackKind": "VIDEO",
        "trackIndex": 0,
        "trackId": 0,
        "name": "V1",
        "muted": false,
        "locked": {"status": "UNKNOWN"},
        "targeted": {"status": "UNKNOWN"},
        "items": [
          {
            "observationItemId": "derived-anchor",
            "stableId": {"status": "UNKNOWN"},
            "projectItemId": "guid-or-null",
            "startTicks": "0",
            "endTicks": "0",
            "sourceInTicks": "0",
            "sourceOutTicks": "0",
            "speed": 1.0,
            "reversed": false,
            "disabled": false,
            "adjustmentLayer": false,
            "componentDigest": "sha256:...",
            "markerDigest": "sha256:...",
            "unknowns": []
          }
        ]
      }
    ]
  },
  "mediaEvidence": [],
  "renderEvidence": [
    {
      "evidenceId": "ev-frame-uuid",
      "type": "FULL_SEQUENCE_FRAME",
      "snapshotId": "obs-pr-uuid",
      "projectFingerprint": "sha256:...",
      "hostObjectId": "sequence-guid",
      "hostTime": {"premiereTicks": "0"},
      "premiereTicks": "0",
      "evidenceType": "NATIVE_SEQUENCE_FRAME",
      "storage": "IN_MEMORY",
      "artifactRef": null,
      "sha256": "sha256:...",
      "width": 1920,
      "height": 1080,
      "pixelFormat": "",
      "rowBytes": 0
    }
  ],
  "audioEvidence": [
    {
      "evidenceId": "ev-audio-uuid",
      "type": "RENDERED_SEQUENCE_AUDIO",
      "snapshotId": "obs-pr-uuid",
      "projectFingerprint": "sha256:...",
      "hostObjectId": "sequence-guid",
      "hostTimeRange": {"startTicks": "0", "endTicks": "0"},
      "sampleRate": 48000,
      "channelCount": 2,
      "sampleFormat": "FLOAT32_PLANAR",
      "perChannelDigest": []
    }
  ],
  "inferences": [],
  "unknowns": [],
  "consistency": {
    "preFingerprint": "sha256:...",
    "postFingerprint": "sha256:...",
    "status": "CONSISTENT"
  }
}
```

规则：

- Tick 值以十进制字符串保存，避免 JavaScript 大整数精度损失。
- Core 内部继续使用整数微秒，但不得丢弃 Premiere tick、源 PTS 和 timebase。
- `observationItemId` 只是单次快照内的派生锚点，不能冒充 Adobe 稳定 ID。
- Snapshot 顶层返回精简时间线图；Component、Marker、媒体帧和模型结果按需展开。
- `rootDeliverableId` 缺失时必须为 `null` 并携带 reason code；此时 `temporalLocus.normalizedProgress.rootDeliverable` 也必须为空。
- 每个 `mediaEvidence`、`renderEvidence`、`audioEvidence` 和 `inference` 条目必须显式重复 `snapshotId`、`projectFingerprint`、`hostObjectId` 与 `hostTime/hostTimeRange`，不得只依赖顶层隐式继承；这样证据工件单独导出或审计时仍可验证来源。

## 8. 一致性协议

### 8.1 候选流程

```text
读取活动 Project / Sequence / playhead
→ 捕获 S0 结构摘要
→ 创建 capture epoch 并冻结目标 host time
→ 通过 C++ Sequence Render 请求指定 tick 的内存帧
→ 通过 C++ Sequence Audio 请求目标邻域的最终音频
→ 按证据策略导出同 tick 文件帧做交叉验证
→ 按需解码源媒体与源 PTS
→ 捕获 S1 结构摘要
→ 比较 UXP/C++ capture epoch、projectFingerprint 与对象摘要
→ 一致则封装 Snapshot；不一致则 PROJECT_DRIFT
```

### 8.2 `lockedAccess()` 实测要求

官方文档说明 `lockedAccess()` 回调期间项目状态不变化，但其类型为同步 `() => void`，大量 getter 返回 Promise。S1A 必须实测：

1. 异步 getter 是否能在锁的有效生命周期内完成。
2. 是否能在锁内生成完整结构 digest。
3. 导出帧是否允许在同一锁内执行，以及是否会阻塞编辑器。
4. 若无法形成原子快照，能否以事件静默窗口、双快照和最小捕获时长达到可接受一致性。

未证明前，文档不得声称 Snapshot 是原子读取。无法可靠检测漂移时，S1A 为 No-Go。

### 8.3 UXP 与 C++ 跨桥一致性

UXP DOM 与 C++ Render/Audio Suite 没有已证明的共享事务边界。S1A 必须定义：

```text
captureEpoch
targetSequenceId
targetPrTime or targetPrTimeRange
preStructureDigest
preNativeRevisionCandidate
frame/audio request IDs
postStructureDigest
postNativeRevisionCandidate
captureStartedAt / captureCompletedAt
```

若无法取得可比较的原生 revision，则至少使用相同 Sequence GUID、原生时间、UXP 前后摘要、影响目标 Sequence 的事件和严格超时窗口。任何一个桥报告对象、时间或工程已变化，整包作废，不允许只丢弃冲突的单张图或音频。

### 8.4 漂移处理

以下任一变化使证据包失效：

- 活动项目或序列变化。
- 播放头在未请求的情况下变化。
- Track/TrackItem 数量、时间范围、ProjectItem、组件或 Marker digest 变化。
- 宿主版本、代理状态或媒体文件 fingerprint 变化。
- 导出期间收到影响目标序列的变更事件。

返回：

```json
{
  "error": "ADOBE.PREMIERE.PROJECT_DRIFT",
  "snapshotId": "obs-pr-uuid",
  "evidenceDisposition": "INVALIDATED",
  "retryable": true
}
```

## 9. Agent 工具接口候选

| 工具 | 作用 | 默认输出 |
| --- | --- | --- |
| `premiere.get_active_context` | 获取项目、序列、播放头和版本 | 小型上下文摘要 |
| `premiere.capture_timeline_snapshot` | 捕获指定 tick 的结构、证据引用和一致性状态 | 精简 Snapshot |
| `premiere.inspect_track_item` | 展开单个 TrackItem、ProjectItem、组件和 Marker | 结构详情 |
| `premiere.sample_component_params` | 在指定 ticks 读取参数和关键帧 | 参数样本 |
| `premiere.render_sequence_frame_memory` | 通过 C++ Suite 取得指定 `PrTime` 的 `PPixHand` 并转为受控内存证据 | Native RenderEvidence |
| `premiere.export_sequence_frame` | 通过 UXP 导出指定 tick 的可归档最终帧 | File RenderEvidence |
| `premiere.read_sequence_audio` | 读取指定时间范围的连续最终序列音频样本 | AudioEvidence |
| `premiere.decode_source_evidence` | 解码源 PTS、帧、音频或 metadata | MediaEvidence |
| `premiere.capture_temporal_neighborhood` | 捕获 micro/local/scene 所需帧、音频和事件引用 | NeighborhoodEvidence |
| `premiere.diff_snapshots` | 比较两个 Snapshot | 结构化 diff |
| `premiere.list_observation_unknowns` | 返回当前版本无法证明的字段 | Unknown 列表 |

LLM 默认只获得活动上下文、当前 tick 的贡献项摘要、最终帧和 Unknown 摘要。只有需要定位问题时才展开轨道、Clip、组件参数或源媒体。

## 10. 画面与音频感知

### 10.1 当前画面

最小感知包：

- 当前 tick 的 `NATIVE_SEQUENCE_FRAME`；需要归档或交叉验证时同时包含 `EXPORTED_SEQUENCE_FRAME`。
- 当前 tick 的可见候选 TrackItem 列表。
- 调整层、禁用、速度、倒放、嵌套序列、组件和 Marker 摘要。
- 前后邻近帧 Contact Sheet 或短视频，用于判断切点、运动、转场和闪帧。
- OCR/人物/对象/构图推理，全部回指帧哈希。

不能从单张最终帧精确反推出每个 Clip 对像素的贡献。该结论必须标成 `INFERENCE`。

### 10.2 当前声音

S1A 将 C++ Sequence Audio Suite 作为最终混音感知主候选。当前时间点附近默认提供短音频窗口，并从同一证据生成：

- 波形、峰值、响度和静音区间。
- ASR、Speaker Turn、词边界和停顿。
- 音乐 beat/onset 与当前 Cut 的 delta。
- J/L Cut 候选和画音不同步候选。

在 Sequence Audio Fixture 通过前，源音频波形不等于序列最终混音，Agent 只能生成候选建议，不能声称完整听到了 Program 输出。

### 10.3 当前点在全片中的位置

S1A 输出宿主事实，Core Host 据此编译 `TemporalLocus`：

| 尺度 | 默认范围 | 目的 |
| --- | --- | --- |
| `micro` | 当前 Cut/动作附近约 0.5 至 1 秒 | 闪帧、动作相位、词边界、音画同步 |
| `local` | 当前点前后约 3 至 10 秒 | 镜头衔接、反应、J/L Cut、局部节奏 |
| `scene` | 当前 Scene 或 Story Beat | 连续性、信息顺序、场景节奏 |
| `global` | `rootDeliverableId` 摘要 | 当前点在全片的功能、风格和进度 |

范围不是固定产品常量，最终由 S9 Fixture 冻结。S1A 必须提供精确宿主时间和对象映射；Scene、Story Beat、editorial function 与根交付物进度由世界模型编译并保留来源。没有 `rootDeliverableId` 时，只能报告当前 Sequence 内进度。

## 11. Fixture

| Fixture ID | 场景 | 必须证明 |
| --- | --- | --- |
| PR-OBS-001 | 两层视频重叠 + 一条音频 | TrackItem、贡献候选与最终帧时间一致 |
| PR-OBS-002 | 嵌套序列 | 父/子时间范围不被扁平猜测 |
| PR-OBS-003 | 变速 + 倒放 | 序列 tick、源入出点和源 PTS 映射可追踪 |
| PR-OBS-004 | 调整层 + Lumetri/常规效果 + 参数关键帧 | 参数结构可读，最终视觉由渲染证明 |
| PR-OBS-005 | 转场 + 禁用 Clip + 静音轨 | 结构与最终帧/音频候选一致 |
| PR-OBS-006 | Marker + 字幕 + Essential Graphics | 已知字段可读，内部结构未知项明确 |
| PR-OBS-007 | 多机位 | 活动角度无法证明时返回 `UNKNOWN` |
| PR-OBS-008 | CFR/VFR/drop-frame/混合帧率/代理 | 与 S3 的 PTS/timebase 证据闭合 |
| PR-OBS-009 | Track lock/Targeting/A-V Link | 未公开字段不被推断 |
| PR-OBS-010 | 导出帧期间人工编辑 | S0/S1 不一致并返回 `PROJECT_DRIFT` |
| PR-OBS-011 | 25.6 与 26.3 | 版本差异进入 Capability 与 Snapshot |
| PR-OBS-012 | 100 次稳定重复捕获 | 结构摘要稳定、无项目副作用、资源无泄漏 |
| PR-OBS-013 | 同 tick C++ 内存帧与 UXP 文件帧 | 时间、尺寸、色彩转换和像素差异有解释且可重复 |
| PR-OBS-014 | 音量自动化 + 声像 + 轨道静音 + 音频效果 + 嵌套 | Sequence Audio 返回的最终混音与基准导出一致 |
| PR-OBS-015 | 有根/无根交付物 | 有根时全片进度正确；无根时不生成全片位置结论 |
| PR-OBS-016 | Cut、台词、音乐重拍和动作跨越多尺度邻域 | micro/local/scene/global 引用完整且不跨 Snapshot |
| PR-OBS-017 | UXP 结构捕获期间 C++ 渲染且人工修改时间线 | 跨桥 capture epoch 失效，帧和音频均不得进入 Context Package |

## 12. 通过条件

S1A 只有全部满足时才可 `ACCEPTED`：

1. Agent 能准确列出活动序列、播放头、轨道、Clip、源范围、速度、倒放、禁用、组件和 Marker 的已支持字段。
2. Agent 能在指定 tick 返回 Premiere 自身的 C++ 内存渲染帧，并能用 UXP 文件帧做正式归档或交叉验证。
3. Agent 能在指定时间范围读取经 Fixture 证明的最终序列音频；不支持的混音语义明确降级。
4. Snapshot、源媒体、帧、音频和 `TemporalLocus` 绑定同一 `snapshotId`、宿主时间和 fingerprint。
5. 有根时能说明当前点在全片、Scene 和 Shot 中的位置；无根时不会伪造全片进度。
6. 人工编辑导致的 UXP/C++ 跨桥漂移必定使整包证据失效，不继续进入写阶段。
7. 未公开字段均显式为 `UNKNOWN`，没有补猜。
8. 原项目、序列、选择、播放头和导出设置没有可观察副作用。
9. 100 次稳定 Fixture 捕获不产生结构漂移、重复对象、临时文件泄漏、未释放 `PPixHand`/renderer 或悬空句柄。
10. 25.6 与 26.3 的差异由版本矩阵记录，未用新版本能力冒充 25.6 基线。

候选验收指标：

- 结构字段完整率：对“声明支持”的字段为 100%。
- 稳定 Fixture 的结构 digest 重复一致率：100%。
- 最终帧时间命中：精确到指定 Premiere tick 对应的冻结帧，阈值由 S3 固定。
- 未授权 Adobe 写副作用：0。
- 观测中产生且未清理的临时工件：0。

## 13. No-Go

满足任一条件，S1A 失败，S1B 不得启动：

- 无法获得最终序列帧，只能截取源素材或屏幕 UI。
- 无法在目标版本合法取得或稳定管理 Sequence Render 的 `PPixHand`，却仍宣称支持低延迟内存画面感知。
- 只能读取源音频，无法证明最终序列混音，却宣称 Agent 已听到 Program 输出。
- 把 Transmit 的外部硬件推送描述成可任意查询的 Program Monitor framebuffer。
- 无法证明结构与最终帧来自同一工程状态。
- 无法证明 UXP 结构、C++ 帧和 C++ 音频属于同一 capture epoch。
- 无法检测导出期间的项目漂移。
- 必须改变用户序列、选择、播放头或设置且不能精确恢复。
- 将 Track lock、Targeting、A/V Link、字幕内部结构、多机位活动角度等未知字段伪造成确定事实。
- Premiere tick 与内部微秒/源 PTS 映射不可追踪。
- 缺少 `rootDeliverableId` 时仍声称知道当前点位于全片的比例。
- Context 只包含当前帧或当前 Clip，无法取得任务所需的前后 Cut、台词、音乐和 Scene 邻域。

失败时保留 EditPlan 审核和 EDL/XML/JSON 降级，不启用直接写入。

## 14. 计划证据包

以下路径只定义未来证据 ID，本轮不创建通过报告：

- `EV-S1A-001`：25.6/26.3 API 与 Capability 探测矩阵。
- `EV-S1A-002`：固定 Fixture 时间线 Snapshot 与字段完整性报告。
- `EV-S1A-003`：指定 tick 最终序列帧、Contact Sheet 和哈希。
- `EV-S1A-004`：S0/S1 漂移注入与 `PROJECT_DRIFT` 报告。
- `EV-S1A-005`：100 次重复捕获、副作用和临时资源清理报告。
- `EV-S1A-006`：Unknown 字段与降级行为审计。
- `EV-S1A-007`：C++ `PPixHand` 内存帧、UXP 文件帧和像素/色彩一致性报告。
- `EV-S1A-008`：Sequence Audio 最终混音、连续读取、声道和资源释放报告。
- `EV-S1A-009`：跨桥 capture epoch、TemporalLocus 输入和多尺度邻域报告。

## 15. 官方资料

- [Premiere UXP API](https://developer.adobe.com/premiere-pro/uxp/ppro-reference/)
- [Premiere UXP Changelog](https://developer.adobe.com/premiere-pro/uxp/changelog/)
- [Project API](https://developer.adobe.com/premiere-pro/uxp/ppro-reference/classes/project)
- [Sequence API](https://developer.adobe.com/premiere-pro/uxp/ppro-reference/classes/sequence)
- [VideoTrack API](https://developer.adobe.com/premiere-pro/uxp/ppro-reference/classes/videotrack)
- [VideoClipTrackItem API](https://developer.adobe.com/premiere-pro/uxp/ppro-reference/classes/videocliptrackitem)
- [ComponentParam API](https://developer.adobe.com/premiere-pro/uxp/ppro-reference/classes/componentparam)
- [Marker API](https://developer.adobe.com/premiere-pro/uxp/ppro-reference/classes/marker)
- [Exporter API](https://developer.adobe.com/premiere-pro/uxp/ppro-reference/classes/exporter)
- [Adobe Premiere UXP Samples](https://github.com/AdobeDocs/uxp-premiere-pro-samples)
- [Premiere C++ Exporter Suites: Sequence Render and Audio](https://ppro-plugins.docsforadobe.dev/exporters/suites/)
- [Premiere C++ Transmitters](https://ppro-plugins.docsforadobe.dev/transmitters/transmitters/)
- [FFprobe Documentation](https://ffmpeg.org/ffprobe.html)
- [OpenTimelineIO Time Ranges](https://opentimelineio.readthedocs.io/en/latest/tutorials/time-ranges.html)
