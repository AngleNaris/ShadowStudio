# M0B-04 Desktop Host Spike Plan

1. Freeze the Spike boundary: keep Tauri/Electron outside the production workspace, preserve the browser fixture path, and record the current version and official architecture evidence.
2. Build an isolated Tauri 2 candidate around the existing Vite React client and existing Rust Core crates, with typed commands for projection readback, bounded source refresh, organization proposal and explicit confirmation.
3. Add a replaceable React Tauri bridge that installs the existing `window.shadowStudio` facade only inside the desktop host; keep browser fixture and degraded behavior unchanged.
4. Add end-to-end fixture tests using a task-owned media directory and SQLite database, proving scan -> Journal/Projection -> React readback -> Pi proposal -> Rust validation -> explicit confirmation without physical file mutation.
5. Exercise startup, handshake, normal exit, command failure, Pi timeout and forced-window-close cleanup; record exact owned PIDs, temporary paths, build size and observed resource use.
6. Compare the empirical Tauri result with Electron 43.x official process, IPC and security requirements, then update ADR-008 and M0B-04 evidence with a bounded recommendation or fallback.
7. Run focused and full Rust, Node, client, architecture, Gate D and repository verification; complete mancode review/verification and commit without pushing.
