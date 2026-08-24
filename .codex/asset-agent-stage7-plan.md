# Asset Agent Stage 7 Plan

1. Add the app-core invariant that a recorded organization proposal must use the same Projection revision as its AssetContextPackage.
2. Add a Tauri Host search ViewModel and command over the existing bounded SQLite AssetProjectionQuery.
3. Require proposal requests to carry the Host-issued expected revision and context digest, then recompile and validate the context before starting Pi.
4. Extend the React host facade and AgentPanel with search-before-propose, explicit MATCHED context reporting and an EMPTY path that never calls Pi.
5. Add focused app-core, Tauri and Playwright tests for matched search, zero results, locked context and stale revision rejection.
6. Run scoped and full verification, record evidence, apply mancode review/verification, and commit locally without pushing.
