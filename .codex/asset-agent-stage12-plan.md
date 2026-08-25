# Asset Agent Stage 12 Plan

1. Add an isolated adaptive-sampling module beside the existing media pipeline with bounded configuration, source/config/version cache keys, quantized frame metrics, the five-state machine and explicit degradation codes.
2. Decode authorized local video into bounded low-resolution RGB probe frames through the existing direct FFmpeg process boundary, then analyze each frame against both the previous probe and previous retained frame.
3. Build deterministic Frame Evidence and transition manifests, select up to twelve representative frames, compose a 4x3 PPM with reserved label bands and encode a labeled WebP Temporal Contact Sheet through FFmpeg.
4. Add seven deterministic S5 fixture profiles plus focused tests for double comparison, state transitions, fixed-time fallback, cache invalidation, stable IDs/timecodes and Contact Sheet selection.
5. Add a configured real-FFmpeg vertical test for decode, WebP generation, validation, digest and cache reuse without introducing SQLite, Journal, Tauri, React, Pi, cloud or Adobe changes.
6. Record the S5 Spike design, observed limitations and non-frozen Recall boundary, run full verification, apply mancode review/verification and commit locally without pushing while retaining the live preview on port 18767.
