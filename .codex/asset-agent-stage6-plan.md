# Asset Agent Stage 6 Plan

1. Make the isolated Tauri Host source binding optional at startup while preserving the existing environment-variable prebind path.
2. Add the official native dialog plugin and a Rust-only select-and-refresh command that never serializes the selected path to React or Pi.
3. Refresh through a candidate authorized source and replace the current session source only after the SQLite transaction succeeds.
4. Extend the React host facade and Projection Provider with selection-aware readback, preserving cancellation, last-good and revision ordering semantics.
5. Route the existing file-menu command through native selection in host mode while retaining the browser directory-input fallback.
6. Add focused Rust and Playwright coverage for successful selection, cancellation, failure rollback, readback and source-byte preservation.
7. Run scoped and full verification, record evidence, apply mancode review/verification, and commit without pushing.
