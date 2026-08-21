# Gate D Structural Skeleton and Asset Core Plan

1. Record ADR-017 and CR-2026-005 for the approved PRE_FREEZE structural-skeleton exception and its zero-IO boundary.
2. Update the requirements, architecture, project plan and README so D3-D6 structural evidence is distinct from runtime capability and formal Gate D approval.
3. Add asset value objects, proposal invariants, typed query/Agent ports and Journal-backed application commands to the existing Rust Core crates.
4. Add four boundary-only Rust crates for Journal ownership, Adobe Bridge, Asset Source Adapter and Agent Runtime Adapter dependency evidence.
5. Extend Cargo-derived production graph discovery and candidate verification so D3-D6 pass only when the required structural nodes, adapter identities, allowed dependencies and negative vectors all pass.
6. Regenerate the deterministic candidate baseline, update the Gate D checklist without changing PRE_FREEZE/NOT_READY, and add EV-M0A-09-004.
7. Run focused Rust and architecture checks, then the full repository verification and client production build.
8. Apply mancode review and verification ledgers, complete the governed task and commit the verified checkpoint.
