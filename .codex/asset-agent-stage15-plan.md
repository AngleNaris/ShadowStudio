# Asset Agent Stage 15 Plan

1. Reuse the existing optional `window.shadowStudio.assets.search` bridge for non-empty MediaWorkspace queries without changing Rust, Tauri or frozen contracts.
2. Map the supported type, offline and sort controls to the canonical Host request while retaining local-only people, quality, NG, manual-order and type-order behavior.
3. Intersect Host match IDs with the current Projection, active canvas and active bin; keep filtered freeform assets dimmed and non-selectable.
4. Add debounce, Projection-revision validation, response-shape checks, stale-request isolation and safe local filename fallback.
5. Cover Host results, out-of-order responses and synchronous Host failures in Playwright, then run client and workspace verification and commit locally without pushing.
