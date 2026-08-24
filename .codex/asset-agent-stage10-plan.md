# Asset Agent Stage 10 Plan

1. Extend the internal AssetDescriptor and SQLite Projection with source-relative identity, bounded media metadata, analysis state, safe error code and thumbnail cache key while preserving old database compatibility.
2. Add an injectable ffprobe/ffmpeg media pipeline to the authorized filesystem adapter with direct argument execution, timeout cleanup, deterministic cache keys and atomic cache writes.
3. Configure the Tauri Host with media tools/cache, map persisted metadata into the existing Asset ViewModel and expose a narrow registered-thumbnail read command by Asset ID.
4. Extend the client bridge and Projection parser, add reusable Host thumbnail loading with Object URL cleanup, and use contain rendering in the media workspace and source monitor.
5. Add focused Rust, Tauri and Playwright coverage for valid media, cache hits, corrupt files, migration, path containment, UI fallback and existing Agent/Provider invariants.
6. Run full verification, record Stage 10 evidence, apply mancode review/verification and commit locally without pushing while keeping the preview server on port 18767 running.
