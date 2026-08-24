# Asset Agent Stage 11 Plan

1. Extend the Asset search Port with canonical typed filters, stable sort modes, execution mode and degradation metadata while preserving the existing default constructor and empty Projection scan.
2. Add transactional SQLite FTS5 setup, trigger synchronization and legacy backfill, then implement safe tokenized MATCH plus escaped substring fallback, filters and deterministic ordering.
3. Bind canonical query configuration, search mode and degradation into the Projection context digest and extend app-core validation without changing proposal safety.
4. Extend HostCore, Tauri commands and the TypeScript bridge so search and proposal requests share the same typed query configuration and responses expose applied filters, mode and reason codes.
5. Update AgentPanel result wording and add focused Rust, Tauri and client tests for migration, Unicode/punctuation, fallback, filters, sorting, digest stability and exact bridge arguments.
6. Run full verification, record Stage 11 evidence, apply mancode review/verification and commit locally without pushing while keeping the preview server on port 18767 running.
