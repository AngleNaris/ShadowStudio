# Pi Agent Core and Asset-Agent-First Plan

1. Record ADR-016 and CR-2026-004 for the sole Pi Agent Core decision, the Rust Core authority boundary and the Asset-Agent-first schedule.
2. Update the current README, requirements, overall structure, project plan and ADR index at their decision and sequencing entry points.
3. Add an isolated `spikes/pi-agent-core` Node project pinned to Pi Agent Core 0.84.2 with deterministic custom tools and no external side effects.
4. Add a Windows verification runner covering success, event streaming, schema rejection, protocol mismatch, cancellation, idempotency and child-process cleanup.
5. Install the Spike dependency locally, inspect the installed type declarations, implement against the verified API and run the Spike verification.
6. Run repository Rust, contract, Gate D and full verification without changing the existing Gate D readiness claim.
7. Record verification evidence and complete mancode review and verification ledgers.
