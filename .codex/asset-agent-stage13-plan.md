# Asset Agent Stage 13 Plan

1. Extend the authorized filesystem adapter with a narrow canonical-root lookup for the active Project and Asset Source, preserving all existing scan and symlink boundaries.
2. Assemble the default AdaptiveSamplingPipeline in HostCore and resolve each request from the registered Projection AssetDescriptor instead of accepting client paths, source facts, profiles or cache keys.
3. Add a read-only AdaptiveSamplingPipeline cache API that validates the derived manifest, pipeline/config fields, dimensions, WebP header and SHA-256 without launching FFmpeg.
4. Add serializable Sampling Manifest DTOs plus asset_sampling_run and asset_contact_sheet_read Tauri commands; keep absolute paths and adapter internals inside the Host process.
5. Add deterministic Host rejection and cache-tamper tests plus a configured Hermes FFmpeg vertical test for first run, cache hit, validated WebP readback and unchanged Projection revision.
6. Record M1-05 verification, run the full workspace/Tauri/browser/Gate D gates, complete mancode review and verification, then commit locally without pushing while retaining the live preview on port 18767.
