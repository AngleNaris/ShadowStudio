# Asset Agent Stage 9 Plan

1. Add a narrow Windows Credential Manager SecretStore adapter with injectable tests and stable safe errors.
2. Replace real Provider API-key environment lookup with a Rust-owned credential target while preserving deterministic default behavior.
3. Add non-sensitive Provider status plus credential store/delete Tauri commands that rebuild the Host runtime after an explicit change.
4. Extend the existing client bridge and Agent settings menu with Provider status and bounded credential controls without changing the established workstation layout.
5. Add focused Rust and client coverage for state transitions, missing credentials, redaction, unavailable Host behavior and existing Agent invariants.
6. Run scoped and full verification, record evidence, apply mancode review/verification and commit locally without pushing while keeping the preview server running.
