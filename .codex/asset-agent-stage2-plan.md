# Asset Agent Stage 2 Plan

1. Promote the verified Pi loop into an independent production service package without importing the Spike, replacing in-memory assets with a bounded Asset Context Package supplied by Rust over versioned JSONL stdio.
2. Implement the agent-runtime Adapter as the Rust owner of Pi process lifecycle, request correlation, stable idempotency, timeout recovery, response validation and Domain proposal reconstruction.
3. Add cross-language integration tests that run the actual Node service, prove the context and proposal boundary, exercise idempotent replay and cancellation, and verify owned-child shutdown.
4. Introduce a typed React Projection Provider and read-only host bridge facade with deterministic fixture fallback and degraded readback state.
5. Route App, ProjectPanel, MediaWorkspace, SourceMonitor, InspectorPanel and AgentPanel data reads through the Provider while preserving the accepted UI behavior and visual system.
6. Add Playwright coverage for fixture fallback, host-injected projection readback and failure fallback without creating a desktop shell or backend listener.
7. Run focused and full Rust, Node, client, architecture, Gate D and repository verification; record evidence, complete mancode review/verification and commit the Stage 2 slice without pushing.
