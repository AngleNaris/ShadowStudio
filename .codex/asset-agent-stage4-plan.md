# Asset Agent Stage 4 Plan

1. Extend the existing asset ports with a confirmed virtual collection read model while preserving the virtual-only and explicit-approval domain boundary.
2. Add additive SQLite proposal, proposal collection, proposal membership, confirmed collection and confirmed membership tables; apply proposal and confirmation projection updates inside the existing Journal transaction.
3. Implement SQLite proposal-state and confirmed-collection queries with reopen coverage, stable ordering and atomic rollback tests.
4. Remove the Tauri Host proposal HashMap, read proposal state from SQLite, and map confirmed collections into `defaultUserBins` plus each matching asset's `bins`.
5. Refresh the React Projection immediately after confirmation and merge host-projected virtual collections with local manual bins without allowing localStorage to hide authoritative host results.
6. Verify propose -> host restart -> confirm -> host restart -> Projection readback, focused UI behavior, source-file immutability and owned-process cleanup.
7. Run focused and full Rust/client/repository verification, apply mancode review and verification ledgers, update evidence, and commit without pushing.
