# S5 Adaptive Sampling Spike v0.1

> Evidence ID: `SPK-S5-001`
> Date: 2026-08-25
> Status: `SPIKE_PASSED / NOT_PRODUCTION`
> Platform: Windows 11 x64

## Goal

验证 ShadowStudio 能否在授权本地视频和现有 FFmpeg 派生缓存边界内，
生成可复现的自适应采样证据与 Temporal Contact Sheet，为后续
M1-05 Host 接入和 M1-06 素材 UI 集成提供已校准的底层能力。

本 Spike 不接入 Tauri、React 或 Pi Agent，也不改变 SQLite、Journal、
Domain Projection、冻结契约或 Adobe 边界。

## Implemented Slice

`asset-source-adapter-boundary` 新增独立 `adaptive_sampling` 模块：

- 通过 `AuthorizedVideoInput` 校验授权根、无符号链接的本地文件、
  规范化相对路径、文件大小和 mtime，再按 `VIDEO` 进入媒体探测。
- 通过现有直接进程边界调用 ffprobe 与 FFmpeg，不经 shell。
- 以默认 2 Hz、320x180 RGB、最多 120 帧的有界配置提取探测帧。
- 每帧同时比较上一个探测帧和上一个已保留帧。
- 使用量化亮度直方图距离与全局 SSIM loss 形成确定性变化分数。
- 执行 `STATIC -> WATCH -> ACTIVE -> BURST -> COOLDOWN` 状态机。
- 记录探测帧、状态、瞬时/累计指标、保留原因和状态转换证据。
- 选择最多 12 个代表帧，生成 4x3 Temporal Contact Sheet。
- 每格保留独立 `Frame ID` 和 `HH:MM:SS.mmm` 绝对时间映射。
- Rust 先生成带标签区的 PPM，FFmpeg 再绘制标签并编码无损 WebP。
- 工件写入独立 `adaptive-v1` 派生缓存，不进入数据库或 Journal。

缓存键绑定 Asset ID、Source ID、源相对路径、文件大小、mtime、完整采样
配置和 `s5-adaptive-v1` 管线版本。缓存读取同时校验 manifest 版本、profile、
采样间隔、帧尺寸、Contact Sheet 尺寸、WebP 头和 SHA-256。

## Fixture Calibration

纯 Rust 确定性夹具覆盖：

| Fixture | Profile intent |
| --- | --- |
| 静态口播 | 抑制局部嘴部微运动，保留累积变化 |
| 快动作 | 进入 ACTIVE/BURST 并提高保留密度 |
| 摇镜/缩放 | 观察连续构图漂移与累计变化 |
| 屏幕录制 | 观察局部面板变化 |
| 幻灯片 | 观察离散页面变化 |
| 黑帧 | 证明无变化素材保持稳定 |
| 低照 | 使用更高阈值抑制低幅噪声 |

七类夹具的重复分析产生完全一致的 Frame Evidence 和 transitions，合计观察到
全部五个状态。状态转换记录包含触发分数、实际判定阈值、采样率和管线版本。

## Degradation

当变化检测不可用但探测帧有效时，管线显式切换为
`FIXED_TIME_SAMPLING`。当前未实现的高阶确认能力不会伪装成完成，而是通过
稳定 degradation flags 暴露：

- `GLOBAL_MOTION_COMPENSATION_UNAVAILABLE`
- `RESIDUAL_OPTICAL_FLOW_UNAVAILABLE`
- `OCR_CONFIRMATION_UNAVAILABLE`
- `PERSON_CONFIRMATION_UNAVAILABLE`
- `EMBEDDING_CONFIRMATION_UNAVAILABLE`

探测帧不足 12 个时返回实际可用数量，并记录
`CONTACT_SHEET_PARTIAL`。

## Executable Evidence

Hermes FFmpeg/ffprobe 的配置测试现场生成 6 秒、320x180、25 fps 视频，
随后验证：

```text
authorized video facts -> ffprobe duration -> bounded RGB probes
-> double-comparison state machine -> 12 frame mapping
-> 1280x612 labeled lossless WebP -> SHA-256 -> cache reuse
```

生成的 Contact Sheet 通过 RIFF/WEBP 头、8 MiB 大小上限和 SHA-256 校验。
第二次相同输入返回同一缓存键、相同 Frame Evidence 和相同 WebP digest，
并明确标记 `cache_hit=true`。修改采样配置或改用授权根内的另一源相对路径
都会产生新缓存键并重新采样。测试报告中的两条真实媒体用例总耗时约
1.67 秒；该数字只描述当前合成夹具运行，不是产品级性能承诺。

## Safety And Resource Bounds

- Contact Sheet 原始 PPM 分配通过 checked arithmetic 限制在 16 MiB。
- WebP 缓存读取限制在 8 MiB，并验证文件签名。
- 探测输出必须是完整 RGB frame 的整数倍，且不能超过配置帧数预算。
- FFmpeg 输入窗口被硬限制为最多 60 秒。
- 临时探测、PPM 和 WebP 文件在成功与错误路径均执行清理。
- 同一缓存键的并发 manifest 写入可以复用已经完成的相同记录。
- 绝对路径、媒体字节、stderr、API 密钥和模型输入不进入 manifest、
  Journal、Agent 或云端。

## Boundaries

本 Spike 没有证明：

- 全局运动补偿、残差光流、OCR、人物或 embedding 确认已经实现；
- Contact Sheet 可以替代原帧、连续帧、短片段或人物向量；
- 已达到候选重要区间 Recall `>= 0.90`；
- 已具备生产批处理、任务取消、Windows Job Object、文件监听或后台 Worker；
- Tauri、React、Pi Agent、Adobe 或用户工作流已经接入此能力。

Recall 仍需冻结带人工重要区间标注的数据集、统计口径、阈值和回源复核流程。
后续 Host/UI 只能把 Contact Sheet 当作语义筛查证据；任何区间选择必须回到
原帧或短片段复核。

## Conclusion

S5 的最小算法与证据边界已经通过本地 Spike。下一阶段可以进入 M1-05 的
窄 Host 读取接口和运行编排，但不应直接跨越到完整素材 UI 或把未实现的
高级视觉能力包装成产品能力。
