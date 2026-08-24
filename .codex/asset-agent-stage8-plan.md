# Asset Agent Stage 8 Plan

1. Add a validated Provider configuration model owned by Rust, with deterministic default and explicit OpenAI-compatible activation.
2. Clear the Pi child environment and pass only a minimal system allowlist plus validated Provider variables.
3. Add the Pi 0.84.2 OpenAI-compatible Provider factory while retaining the deterministic faux runtime for verification.
4. Normalize Node and Rust errors so raw Provider diagnostics, stderr and secrets cannot cross IPC or reach React.
5. Add focused Node, Rust and Tauri coverage for Provider selection, invalid configuration, environment isolation, safe errors and existing proposal invariants.
6. Run scoped and full verification, record evidence, apply mancode review/verification and commit locally without pushing.
