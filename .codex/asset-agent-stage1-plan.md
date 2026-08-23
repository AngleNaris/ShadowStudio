# Asset Agent Stage 1 Plan

1. Separate immutable Tier-1 freeze evidence from post-freeze Rust implementation drift: keep the approved candidate baseline unchanged, preserve exact checks for contract-facing groups, and continue running current D1-D10 and architecture guards.
2. Extend the asset domain and ports with availability-aware descriptors, a bounded source refresh result, and an atomic AssetIndexStore contract while preserving existing constructors and query contracts.
3. Expand the asset-source boundary into a real authorized read-only filesystem adapter with deterministic relative-path IDs, media-kind classification, bounded traversal, and symlink rejection.
4. Expand the journal boundary into a SQLite WAL implementation that commits append-only source refresh Journal records, Projection rows, offline transitions, and revision changes in one transaction.
5. Add app-core orchestration for refresh and retain the existing Projection-only query and Asset Context Package path.
6. Add focused unit and integration tests for authorization, scan stability, offline recovery, transaction rollback, restart persistence, search ordering, revision, and digest.
7. Run the scoped Rust, architecture, Gate D, contract, client build, and full repository verification; record evidence and complete mancode review and verification.
