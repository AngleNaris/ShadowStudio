# Asset Agent Stage 14 Plan

1. Extend the TypeScript Tauri bridge with complete Sampling Manifest and Contact Sheet wire types plus optional Asset-ID-only commands.
2. Add SourceMonitor-local sampling state with explicit capability gating, sequential sampling/readback, stale-request isolation, Blob URL cleanup and safe error handling.
3. Render the validated Contact Sheet without cropping and expose compact loading, frame-count, mode/profile, cache-hit and degradation feedback using the existing workstation controls and tokens.
4. Add focused Playwright coverage for exact bridge forwarding, happy-path Contact Sheet display/cache state, safe failure retention and asset-switch stale-result rejection.
5. Run client and workspace verification, inspect the changed UI in a real browser, record Stage 14 evidence, complete mancode review and verification, then commit locally without pushing while retaining port 18767.
