# ShadowStudio Verification

Date: 2026-08-21
Task: `local:01M0HW9DP4NV8FSTH48EAHEQPD`

## Previous Pi Agent Core Checkpoint

The following acceptance and command results preserve the completed Pi selection
checkpoint as it stood before the Gate D structural-skeleton task.

## Acceptance

| Criterion | Result | Evidence |
| --- | --- | --- |
| AC-1 | PASS | ADR-016, CR-2026-004 and the current requirements define Pi Agent Core as the sole Agent engine while Rust Core Host owns Domain, Policy, Journal, Projection, Task, Undo, Capability Registry and external side effects. |
| AC-2 | PASS | The requirements, overall structure, project plan and README place the Asset Agent vertical slice before Adobe Observation and Mutation. |
| AC-3 | PASS | `spikes/pi-agent-core` uses `@earendil-works/pi-agent-core@0.84.2`, the real `Agent` loop, event subscription, a deterministic faux Provider and two typed tools. The result contains `physicalFileChanges: false` and `requiresApproval: true`. |
| AC-4 | PASS | The Spike verifies invalid JSON, non-object and missing-field envelopes, version rejection, completed and concurrent idempotent replay, key conflict rejection, cancellation and autonomous shutdown. Host PID `14540` exited after the final focused run. |
| AC-5 | PASS | At that checkpoint, repository verification passed and Gate D remained `NOT_READY / PRE_FREEZE`; the strict readiness command exited 1 with the then-current eight blockers. |

## Commands

| Command | Result |
| --- | --- |
| `node --check src/protocol.mjs`, `runtime.mjs`, `agent-host.mjs`, `verify.mjs` | PASS |
| `npm ci --ignore-scripts` in `spikes/pi-agent-core` | PASS |
| `npm audit --audit-level=high` in `spikes/pi-agent-core` | PASS, 0 vulnerabilities |
| `npm run verify` in `spikes/pi-agent-core` | PASS |
| `npm run verify:all` | PASS; 7 Rust tests, contract/sandbox/candidate checks and client production build pass |
| `npm run verify:gate-d:readiness -- --require-ready` | EXPECTED FAIL at the Pi checkpoint, exit 1; status `NOT_READY`, lifecycle `PRE_FREEZE`, blocker count 8 |
| `git diff --check` | PASS |

## Boundaries

- The Spike is isolated under `spikes/pi-agent-core` and is absent from the root
  package, Cargo workspace, React client and production dependency graph.
- No real model, API key, filesystem tool, database, Adobe integration, desktop
  shell or production IPC was added.
- The existing client build still reports the pre-existing Vite warning for a
  JavaScript chunk larger than 500 kB; it is non-blocking and unrelated.
- The preview process on port 18767 predated this task and was not modified.

## Gate D Structural Skeleton and Asset Core

- `cargo fmt --all -- --check`: passed.
- `cargo test --workspace --locked`: passed, 25 unit tests across 7 packages.
- `npm run verify:core`: passed with 7 workspace packages, 6 production
  dependency edges and 0 violations.
- `npm run build:baseline`: passed; candidate baseline now contains 198 files.
- `npm run verify:tier1:candidate`: passed; D1-D10 automated candidate evidence
  is `PASSED`.
- Gate C/M0A-06 is accepted without inventing Tier-2 `capabilityId`.
- Gate D remains `PRE_FREEZE / NOT_READY` with three current blockers: formal
  Gate D review, approval metadata and contract freeze.

## Gate C Acceptance and Gate D Freeze Candidate

Task: `local:01M0JF2ZP0TCSF1P3SJ087FB7N`

- `verify-tier1-candidate.mjs` is import-safe and exports one reusable semantic
  verifier while preserving direct CLI JSON output.
- Gate D readiness invokes that verifier once with `emit: false`; thrown and
  resolved non-passing results both become
  `TIER1_CANDIDATE_SEMANTICS_FAILED`.
- `npm run verify:gate-d:tests`: passed, 5 tests.
- `npm run verify:tier1:candidate`: passed; D1-D10 are `PASSED`, the candidate
  baseline contains 198 files, and its digest is
  `sha256:e164f309b7eddaaa36c7fa4bfad4a6d781d5065db7373baf7c7fbc19d1c42b5a`.
- `npm run verify:gate-d:readiness`: completed in audit mode with
  `NOT_READY / PRE_FREEZE` and exactly 3 blockers.
- `npm run verify:gate-d:readiness -- --require-ready`: expected failure,
  exit 1, proving the candidate cannot freeze without explicit approval.
- `npm run verify:all`: passed, including 25 Rust tests, contract generation,
  the sandbox, D1-D10, readiness tests, readiness audit, client typecheck and
  production build.
- `git diff --check`: passed.
- The client build retains the pre-existing Vite warning for a JavaScript
  chunk larger than 500 kB; it remains non-blocking and unrelated.
- No persistent process was started. The existing preview on port 18767
  predates this task and was not modified.

## Final Gate D Freeze

Date: 2026-08-23

- Final evidence: `docs/verification/EV-M0A-09-006.md`.
- Product approval: `繁星`, reviewed at `2026-08-23T09:50:39Z`.
- Manifest and checklist: `FROZEN / READY`, `frozen=true`,
  `gateDPassed=true`.
- `m0a09-candidate-baseline.json` retains its `PRE_FREEZE` candidate-governance
  envelope with 198 files; its hash inventory captures the final
  freeze-compatible source set rather than an archived pre-approval Git tree.
- Frozen contract source digest:
  `sha256:0b1333117510c7f506b75bcb59c67cfe4d620aba1ebe0bb06f0f95b86c619b5d`.
- Candidate baseline digest:
  `sha256:5f9e7045d094818ecddfae4f871060280e314b99d17a32de0c8613fef05e9329`.
- `npm run verify:gate-d:tests`: passed, 5 tests.
- `npm run verify:tier1:candidate`: passed; D1-D10 are `PASSED`.
- `npm run verify:gate-d:readiness -- --require-ready`: passed, exit 0,
  `READY / FROZEN`, 0 blockers.
- `npm run verify:all`: passed, including 25 Rust tests, deterministic
  generation, cross-language runtime checks, React typecheck and production
  build.
- No real Pi process, IPC, SQLite, filesystem scan, Journal persistence,
  model/network access, Adobe integration or React business-data wiring is
  claimed by this freeze.

## Asset Agent Stage 1

Date: 2026-08-23

- Evidence: `docs/verification/EV-PA0-04-001.md`.
- Task: `local:01M0Q1Q6FGPNW7NYQ5TXF7622T`.
- Implemented a project-scoped authorized read-only filesystem source, stable
  path-derived Asset IDs, SQLite WAL Journal/Projection persistence, atomic
  revision updates, offline retention and persisted Asset Context readback.
- Frozen Tier-1 contract groups and the approved candidate baseline remain
  unchanged. `build:baseline` verifies the frozen snapshot without rewriting it.
- `cargo test --workspace --locked`: passed, 32 tests.
- `cargo clippy --workspace --all-targets -- -D warnings`: passed.
- `npm run verify:core`: passed, 8 production dependency edges and 0
  violations.
- `npm run verify:gate-d:tests`: passed, 7 tests.
- Strict readiness: `READY / FROZEN`, D1-D10 passed, 0 blockers.
- `npm run verify:all`: passed, including client typecheck and production build.
- No Pi process, Agent IPC, React business-data wiring, Adobe integration,
  source-file mutation or persistent task-owned process is included.

## Asset Agent Stage 2

Date: 2026-08-23

- Evidence: `docs/verification/EV-PA0-05-001.md`.
- Task: `local:01M0Q4J3W10HDDX4JN52FFXNV7`.
- Added the production Pi Agent Core service and a Rust-owned, typed JSONL
  runtime Adapter with idempotency, cancellation, timeout invalidation and
  exact child cleanup.
- Added the typed React Projection Provider and migrated the primary asset
  surfaces to fixture, host and degraded readback states.
- Persisted canvas and user-bin state now reconciles valid references when a
  host projection replaces the deterministic fixture.
- `cargo test --workspace --locked`: passed, 34 tests.
- `cargo clippy --workspace --all-targets -- -D warnings`: passed.
- `npm run verify:client:browser`: passed, 6 tests.
- `npm run verify:core`: passed, 9 production dependency edges and 0
  violations.
- Strict readiness remains `READY / FROZEN`, D1-D10 passed, 0 blockers.
- `npm run verify:all`: passed, including Pi service verification, frozen
  baseline verification and the client production build.
- No model credentials, network Provider, desktop shell, formal P1-P2 IPC,
  Adobe integration or physical source-file mutation is included.
- All task-owned Pi and Vite processes exited and test port `18768` was
  released. The existing preview on port `18767` was not modified.

## Asset Agent Stage 3 / M0B-04 Desktop Host

Date: 2026-08-23

- Evidence: `docs/verification/EV-M0B-04-001.md`.
- Task: `local:01M0Q73XWEYRF93J7BC03K4WJY`.
- Added an isolated Tauri 2 desktop-host candidate around the existing React
  client and Rust Asset Agent stack.
- Added typed host commands for Projection readback, authorized source refresh,
  virtual organization proposal and explicit confirmation.
- React now refreshes the host Projection from the file-import entry and exposes
  approval-required virtual organization proposals in the Agent panel.
- Browser fixture and degraded/last-good behavior remain available without a
  host.
- Removed `@tauri-apps/api` from the production client after strict Gate D
  correctly rejected it; the isolated host installs the existing facade through
  `window.__TAURI__.core.invoke`.
- Tauri focused test: 1 passed. Rust workspace: 34 tests passed.
- Playwright: 8 tests passed, including global Tauri bridge refresh and
  confirmation only after explicit approval.
- Tauri release executable: 10,846,720 bytes.
- Strict readiness remains `READY / FROZEN`, D1-D10 passed, 0 blockers.
- Launch probe root PID `28160` and seven WebView2 descendants were all
  terminated; task-owned SQLite/WAL/SHM and media probe files were removed.
- ADR-008 accepts Tauri 2 as the current baseline and retains Electron 43.x as a
  fallback. Packaging/updater, Named Pipe ACL, GPU Worker, Adobe debugging,
  release performance and stronger crash tests remain open production gates.

## Asset Agent Stage 4

Date: 2026-08-24

- Evidence: `docs/verification/EV-PA0-06-001.md`.
- Task: `local:01M0RJJPQ7GG0M4QDV6E5KA2ZX`.
- SQLite now persists complete organization proposals, memberships, status,
  revisions and approval metadata, then materializes only confirmed virtual
  collections in the same transaction as Journal and revision updates.
- The Tauri host uses SQLite instead of an in-memory proposal map and recovers
  Pending proposals and confirmed collections across restart.
- Confirmed collections populate `defaultUserBins` and corresponding
  `AssetView.bins`; Pending rows are excluded even when malformed Projection
  data exists.
- React refreshes `projection.read()` after confirmation, rejects stale reads,
  keeps last-good host bins during degraded states and supports readback retry
  without duplicate confirmation.
- Rust workspace: 37 tests passed. Tauri focused test: 1 passed. Playwright:
  9 tests passed.
- Workspace and Tauri fmt/clippy, client typecheck/build, `verify:core`, strict
  Gate D, `verify:all` and `git diff --check` passed.
- Strict readiness remains `READY / FROZEN`, D1-D10 passed, 0 blockers; frozen
  contract and Pi protocol surfaces have no diff.
- Source media bytes remain unchanged. All task-owned Pi, Vite and browser
  processes exited and test port `18768` was released.
- Multi-writer read-snapshot consistency and low-level Journal membership
  validation remain explicit follow-up hardening, not blockers for the current
  single-host app-core path.

## Asset Agent Stage 5

Date: 2026-08-24

- Evidence: `docs/verification/EV-PA0-07-001.md`.
- Task: `local:01M0RNRHR5NE4GVVDTWTNPJWYB`.
- Project, smart and merged user bins now drive an App-owned active collection
  range into the media workspace.
- Clicking a collection selects and expands it; clicking it again or clicking
  the project root clears the range.
- Freeform non-members remain in place with `filtered-out`, `aria-disabled` and
  selection guards, while search, facet and type filters compose by
  intersection.
- Projection refresh automatically clears a selected collection that no longer
  exists, avoiding stale host-bin navigation.
- Client typecheck passed. Playwright: 10 tests passed. `verify:all` passed,
  including 37 Rust tests, Pi cleanup, the production client build and strict
  Gate D `READY / FROZEN` with 0 blockers.

## Asset Agent Stage 6

Date: 2026-08-24

- Evidence: `docs/verification/EV-PA0-08-001.md`.
- Task: `local:01M0RPRTHTX1A0X558ECZ753VY`.
- The Tauri host can now start without a prebound source root and expose an
  empty or persisted Projection.
- The existing import command opens the native Windows folder chooser; Rust
  creates the session authorization, performs the bounded read-only scan and
  returns only the refreshed Projection.
- Successful selection immediately updates React. Cancellation preserves the
  current Projection, revision and selection. Scan failure retains the
  last-good Projection and prior authorized source.
- The browser retains its `webkitdirectory` fallback. React and Pi never receive
  the selected absolute path.
- Focused Tauri tests: 2 passed. Rust workspace: 37 tests passed. Playwright:
  11 tests passed.
- Tauri fmt/test/clippy/release build, client typecheck/build, `verify:all`,
  strict Gate D and `git diff --check` passed.
- Strict readiness remains `READY / FROZEN`, D1-D10 passed, 0 blockers; frozen
  contract and excluded source surfaces have no Stage 6 diff.
- Native release-window smoke opened the real folder chooser without
  `SHADOWSTUDIO_SPIKE_SOURCE_ROOT`; cancelling with `Escape` preserved the empty
  Projection and left the window interactive.
- Recorded release-window and Pi PIDs exited, temporary SQLite directories were
  removed, port `18768` is free, and the pre-existing preview on `18767` was not
  modified.

## Asset Agent Stage 7

Date: 2026-08-24

- Evidence: `docs/verification/EV-PA0-09-001.md`.
- Task: `local:01M0RSKW88MMD7F31B8PN7FYZ2`.
- Added bounded real SQLite display-name search to the Tauri Host and exposed a
  typed `asset_search` ViewModel with `MATCHED / EMPTY`, revision, context
  digest, deterministic reason codes and Projection name evidence references.
- AgentPanel now searches before proposing, reports matched count and Projection
  revision, and forwards the exact Host-issued revision/digest.
- Empty searches show a filename-keyword state without starting Pi. Tampered or
  stale contexts are rejected before Pi, and app-core independently rejects
  ContextPackage/base revision mismatch before Journal append.
- Rust workspace: 38 tests passed. Focused Tauri: 3 tests passed. Playwright:
  13 tests passed.
- Workspace and Tauri fmt/clippy, Tauri release build, client typecheck/build,
  `verify:all`, strict Gate D and `git diff --check` passed.
- Strict Gate D remains `READY / FROZEN`, D1-D10 passed, 0 blockers; frozen
  contracts, baselines, Pi service, Adobe and excluded client surfaces have no
  Stage 7 source diff.
- Recorded Playwright/Vite and Pi verification PIDs exited; port `18768` is
  free. Port `18767` was not touched and had no listener at final cleanup.

## Asset Agent Stage 8

Date: 2026-08-24

- Evidence: `docs/verification/EV-PA0-10-001.md`.
- Task: `local:01M0S2D6QNVPRD62FY10YV3F0Q`.
- Added one OpenAI-compatible Provider inside the existing Pi Agent Core engine
  while retaining deterministic, network-free behavior as the default.
- Rust owns Provider activation and validates HTTPS, the exact host allowlist,
  model ID, `TEXT_METADATA`, process-scoped API key and bounded model limits.
- The Pi child starts with a cleared environment and receives only a minimal
  system allowlist plus validated Provider values.
- Node and Rust normalize Provider failures; API keys, raw Provider messages,
  full endpoint URLs and stderr do not cross IPC or reach React.
- Real streamed Provider verification exercised `inspect_asset_context` and
  `propose_virtual_organization` without external network access. Proposals
  remain context-bound, virtual-only and approval-required.
- Rust workspace: 40 tests passed. Focused Tauri: 4 tests passed. Playwright:
  13 tests passed.
- Workspace and Tauri fmt/clippy, Tauri release build, Pi verification, client
  typecheck/build, `verify:all`, strict Gate D and `git diff --check` passed.
- Strict Gate D remains `READY / FROZEN`, D1-D10 passed, 0 blockers. React,
  frozen contracts/baselines, Journal, Adobe and the legacy Pi Spike have no
  Stage 8 source diff.
- Recorded Playwright/Vite and Pi verification PIDs exited; ports `18768` and
  `18767` are free.
- Windows Credential Manager persistence and a Provider settings UI remain
  release hardening and are not claimed by Stage 8.

## Asset Agent Stage 9

Date: 2026-08-24

- Evidence: `docs/verification/EV-PA0-11-001.md`.
- Added a Windows Credential Manager SecretStore and replaced the real Provider
  API-key environment variable with an explicit credential target owned by the
  Rust Host.
- Added safe Provider status, credential store and credential delete Tauri
  commands. Mutations are serialized and rebuild the Host runtime before
  returning.
- Win32 credential reads validate blob size and pointers before copying.
  SecretStore-owned transient values and buffers use reliable zeroization,
  including invalid-input and UTF-8 failure paths.
- Host initialization failures now report `UNAVAILABLE` instead of retaining a
  stale `READY` status.
- Agent settings display only non-sensitive Provider facts, clear submitted or
  failed keys, reject stale asynchronous status responses and keep controls
  pending until every overlapping request has settled.
- The client bridge now completes missing top-level Tauri surfaces without
  replacing an existing complete surface.
- Rust workspace: 40 tests passed. Focused Tauri host: 8 tests passed.
  Playwright: 16 tests passed.
- Workspace and Tauri fmt/clippy, Tauri build, client typecheck/build,
  `verify:all`, strict Gate D and `git diff --check` passed.
- Strict Gate D remains `READY / FROZEN`, D1-D10 passed, 0 blockers. Frozen
  contracts, baselines and generated bindings have no Stage 9 source diff.
- Playwright test port `18768` is free and Pi verification PIDs `41688` and
  `38484` exited. The live preview remains intentionally available on
  `127.0.0.1:18767`, PID `37980`, for ongoing review.
- The existing Provider runtime still uses short-lived ordinary
  `String`/`OsString` key copies while configuring the owned Pi child; erasing
  those process-memory copies remains a later production hardening gate.

## Asset Agent Stage 10

Date: 2026-08-24

- Evidence: `docs/verification/EV-PA0-12-001.md`.
- Task: `local:01M0SCJDJ6EZPYPTCG7HVRAYYK`.
- Added a bounded real `ffprobe`/`ffmpeg` pipeline to the authorized filesystem
  adapter with direct process arguments, timeout cleanup, deterministic cache
  keys, atomic WebP writes and safe normalized errors.
- SQLite now migrates and persists source-relative file facts, duration,
  dimensions, audio sample rate, media analysis status, safe error code and
  thumbnail key while keeping thumbnail bytes outside the database and Journal.
- Tauri exposes real formatted media facts and serves cached thumbnail bytes only
  for registered Asset IDs.
- React loads and revokes managed thumbnail Object URLs, and the canvas and source
  monitor render complete contain thumbnails with fixture and icon fallbacks.
- Rust workspace: 45 tests passed. Focused Tauri host: 9 tests passed using the
  configured Hermes `ffmpeg` and `ffprobe`. Playwright: 17 tests passed.
- Workspace and Tauri fmt/clippy, Tauri release build, `verify:all`, strict Gate D
  and `git diff --check` passed.
- Strict Gate D remains `READY / FROZEN`, D1-D10 passed, 0 blockers; frozen
  contracts, baselines, generated bindings, Pi protocol and Adobe surfaces have
  no Stage 10 source diff.
- Corrupt media remains indexed with `MEDIA_PROBE_FAILED` and does not block valid
  assets. Absolute paths, raw stderr and low-level IO errors do not cross IPC.
- Test port `18768` is free. The live preview remains intentionally available on
  `127.0.0.1:18767`, PID `37980`, for ongoing review.

## Asset Agent Stage 11

Date: 2026-08-24

- Evidence: `docs/verification/EV-PA0-13-001.md`.
- Task: `local:01M0SGDPQ8ESQ1HV952EFNX9KF`.
- SQLite now maintains an idempotent FTS5 filename index with transactional
  legacy backfill and INSERT, UPDATE and DELETE trigger synchronization.
- Controlled Unicode prefix MATCH and escaped LIKE substring supplementation
  support English, Chinese, mixed-case and punctuation queries while exposing
  explicit `FTS5_UNAVAILABLE` and `QUERY_NOT_TOKENIZABLE` degradation.
- AssetKind, availability and media-status filters compose with relevance, name
  ascending and duration descending stable sorting; Asset ID is the final
  tie-break and the complete query configuration enters the context digest.
- Tauri, TypeScript and AgentPanel now expose mode, degradation, applied filters
  and per-result reason codes, and proposals reuse the Host-issued canonical
  query configuration.
- Rust workspace: 47 tests passed. Journal boundary: 10 tests passed. App core:
  18 tests passed. Focused Tauri host: 10 tests passed. Playwright: 18 tests
  passed.
- Workspace and Tauri clippy, Tauri release build, `verify:all`, strict Gate D
  and `git diff --check` passed.
- Strict Gate D remains `READY / FROZEN`, D1-D10 passed, 0 blockers. Frozen
  contracts, baselines, generated bindings, Pi protocol, Adobe surfaces and
  `MediaWorkspace.tsx` have no Stage 11 diff.
- Embeddings, a vector database, LLM reranking, people/event indexing and the
  full MediaWorkspace Host filter controls remain later stages.
- Test port `18768` is free. The live preview remains intentionally available on
  `127.0.0.1:18767`, PID `37980`, for ongoing review.

## Asset Agent Stage 12

Date: 2026-08-25

- Evidence: `docs/verification/EV-PA0-14-001.md`.
- Task: `local:01M0VBVZ6C3MQ05KN3E3FTW928`.
- Added an isolated S5 adaptive-sampling module beside the authorized media
  pipeline without wiring Tauri, React, Pi Agent, SQLite, Journal or Adobe.
- Bounded FFmpeg RGB probes are compared against both the previous probe and the
  previous retained frame using quantized histogram and SSIM-loss metrics.
- Seven deterministic fixtures collectively cover `STATIC`, `WATCH`, `ACTIVE`,
  `BURST` and `COOLDOWN`; fixed-time fallback and unavailable advanced analysis
  stages remain explicit degradation evidence.
- The real Hermes FFmpeg test generated a 1280x612, 4x3, 12-frame lossless WebP
  Temporal Contact Sheet with Frame IDs, absolute-time mapping, SHA-256 and
  deterministic cache reuse.
- Rust workspace: 56 tests passed. Asset source adapter: 16 tests passed.
  Focused Tauri host: 10 tests passed. Playwright: 18 tests passed.
- Workspace and Tauri fmt/clippy, Tauri release build, `verify:all`, strict Gate
  D and `git diff --check` passed.
- Recall `>= 0.90` remains an unmeasured candidate until the S5 dataset,
  annotations, metrics and thresholds are frozen. Contact Sheets remain
  screening evidence and require original-frame or short-clip review.
- The Playwright-owned Vite process exited, port `18768` is free, and the live
  preview remains intentionally available on `127.0.0.1:18767`, PID `37980`.

## Asset Agent Stage 13

Date: 2026-08-25

- Evidence: `docs/verification/EV-PA0-15-001.md`.
- Task: `local:01M0VEZNJRVQXN6ZB824VYB0QS`.
- The Tauri Host now assembles the default S5 adaptive-sampling pipeline and
  resolves requests only from registered, online VIDEO assets in the active
  authorized source.
- Clients submit only Asset ID. Projection-owned relative path, size and
  modification-time facts are reconstructed and revalidated inside the Host;
  absolute paths, custom profiles, source facts and arbitrary cache keys do not
  cross IPC.
- `asset_sampling_run` exposes a complete serializable Sampling Manifest.
  `asset_contact_sheet_read` re-derives the cache key and validates manifest,
  pipeline/configuration fields, dimensions, WebP header and SHA-256 without
  launching FFmpeg.
- The real Hermes Host test proved first-run generation, deterministic cache
  reuse, 12 Frame Evidence entries and mappings, a 1280x612 Contact Sheet,
  tampered/orphaned cache rejection and unchanged Projection revision and
  Journal count.
- Rust workspace: 57 tests passed. Asset source adapter: 17 tests passed.
  Focused Tauri Host: 12 tests passed. Playwright: 18 tests passed.
- Workspace and Tauri fmt/clippy, Tauri release build, `verify:all`, strict Gate
  D and `git diff --check` passed.
- Strict Gate D remains `READY / FROZEN`, D1-D10 passed, 0 blockers. React, Pi,
  SQLite, Journal, Domain, Adobe, frozen contracts and generated bindings have
  no Stage 13 diff.
- The Pi verification child and Playwright-owned Vite process exited, port
  `18768` is free, and the live preview remains intentionally available on
  `127.0.0.1:18767`, PID `37980`.
- Existing local path TOCTOU and stronger hostile-cache manifest authentication
  remain later production hardening.

## Asset Agent Stage 14

Date: 2026-08-25

- Evidence: `docs/verification/EV-PA0-16-001.md`.
- Task: `local:01M0WM1MMPP8GZ9BBJ3TYWM5ZK`.
- The TypeScript Host bridge now exposes optional Asset-ID-only adaptive
  sampling and Contact Sheet readback methods with the complete Stage 13 wire
  types.
- Source Monitor owns the transient sampling lifecycle: capability gating,
  explicit sequential run/readback, duplicate-submit protection, manifest and
  WebP validation, stale-result isolation and Blob URL cleanup.
- A validated Contact Sheet replaces the preview without cropping and exposes
  frame count, profile, mode, generated/cache-hit state and degradation flags.
  A later failed run preserves the last verified image.
- Stable allowlisted Host codes remain visible. Unknown, malformed or
  path-bearing failures collapse to `SAMPLING_UNAVAILABLE`.
- Playwright covers exact bridge forwarding, success/cache/Blob replacement,
  safe failures, stale asset switching and disabled Fixture/non-video/offline
  states.
- Client typecheck and production build passed. The final full Playwright suite
  passed with no console warnings/errors, page errors or failed requests.
- `npm run verify:all` passed, including 57 Rust workspace tests, Pi Agent
  verification and cleanup, frozen baselines, client build and strict Gate D
  `READY / FROZEN`, D1-D10, zero blockers.
- `git diff --check` and scope inspection passed; Rust, Tauri, contracts,
  generated bindings, Pi, SQLite, Journal, Domain and Adobe have no Stage 14
  diff.
- Playwright/Pi temporary processes exited, port `18768` is free, and the live
  preview remains intentionally available on `127.0.0.1:18767`, root PID
  `20016`, listener PID `20240`.
- Contact Sheets remain screening evidence rather than identity, final-frame
  or measured-recall evidence.

## Asset Agent Stage 15

Date: 2026-08-26

- Evidence: `docs/verification/EV-PA0-17-001.md`.
- Execution mode: default Solo.
- MediaWorkspace non-empty queries now use the existing optional Host
  `asset_search` capability with canonical type, offline and sort mapping.
- Host matches are mapped back through the current Projection and intersected
  with the active canvas and bin. Unknown Asset IDs never enter the workspace.
- People, quality, NG, manual order and type order remain local. Freeform
  non-matches remain visible, dimmed and non-selectable.
- A 140 ms debounce, generation token, Projection revision check and response
  contract validation prevent stale or malformed results from committing.
- Missing Host search, synchronous throws and rejected requests retain local
  filename matching and expose only a generic fallback state.
- Client typecheck and production build passed. Three focused MediaWorkspace
  tests and the full 26-test Playwright suite passed.
- `npm run verify:all` passed, including 57 Rust workspace tests, Pi Agent
  verification and cleanup, frozen baselines and the client build.
- Strict Gate D remains `READY / FROZEN`, D1-D10 passed, 0 blockers.
- `git diff --check` and scope inspection passed; Rust, Tauri, contracts,
  generated bindings, Pi, SQLite, Journal, Domain and Adobe have no Stage 15
  diff.
- Automated in-app-browser reload was blocked by the local URL policy, so it
  was not bypassed. The preview still returns HTTP 200 on port `18767`, and
  Playwright port `18768` is free.

## Asset Agent Stage 16

Date: 2026-08-26

- Evidence: `docs/verification/EV-PA0-18-001.md`.
- Execution mode: default Solo.
- A real Tauri/WebView2-to-Host vertical slice imported the bounded
  `docs/ui/low-fidelity/assets/media` source through the Windows native folder
  dialog and rendered all eight assets in React.
- SQLite revision 1 contained 8 Projection rows, 8 FTS5 rows and the
  `ASSET_SOURCE_INDEXED` Journal event. All assets were `IMAGE / ONLINE /
  READY`, and the selected source displayed real media dimensions and size.
- The Agent query `interview` used Host search to match four files and started
  the deterministic Pi child. Revision 2 recorded a `PENDING` virtual-only
  proposal while materialized collection tables remained empty.
- Explicit UI approval produced revision 3 and
  `ASSET_ORGANIZATION_CONFIRMED`, changed the proposal to `CONFIRMED`, and
  materialized one `interview` collection with four ordered memberships.
- The UI reloaded that confirmed Projection into
  `用户自定义素材箱 -> interview -> 4` and displayed the approval toast and
  audit revision.
- The focused Tauri suite passed 12 tests. `npm run verify:all` passed with 57
  Rust workspace tests, Pi Agent verification and cleanup, frozen baseline
  checks, client typecheck and the production build.
- Strict Gate D remains `READY / FROZEN`; D1-D10 passed with zero blockers.
  The existing 559.68 kB Vite chunk warning remains non-blocking.
- All eight source files retained the same names, lengths and SHA-256 values.
  Their sorted aggregate digest remained
  `BD016030F4302FC6CCBB016AAE101F6A02538D7C66FBDB885450E4579CE1AC03`.
- The authorized absolute path stayed inside the Rust Host; React displayed
  only `local-media` and relative names. No source file or Adobe Bin changed.
- The existing preview remains on `127.0.0.1:18767`. The isolated Tauri runtime
  remains on `127.0.0.1:18769` with root PID `9240`, native PID `20444`,
  listener PID `18024`, Pi child PID `5600`, and its dedicated live database
  under `output/runtime/stage16-tauri-live/`.
- The Tauri candidate is not the production desktop shell, and M1-06 500+ item
  virtualization remains separate follow-up work.

## Asset Agent Stage 17

Date: 2026-08-27

- Execution mode: default Solo.
- M1-06 grid and list views now render through a bounded virtual window with
  overscan. The freeform canvas retains full absolute-position rendering for
  drag, marquee and stacking behavior.
- Grid column count follows the live container width and thumbnail size.
  View, filter, sort, thumbnail and selection state continue to persist through
  the existing workspace state contract.
- MediaWorkspace now exposes initial Projection loading, last-good degraded
  state with retry, empty-canvas guidance and visible offline-result status.
  Offline filtering continues to dim and disable non-matches instead of
  removing them from the freeform canvas.
- Focused browser assertions cover grid/list virtualization markers and the
  degraded Projection alert. Browser interaction verification used the Codex
  in-app browser against the retained `127.0.0.1:18767` preview.
- In-app verification confirmed:
  - offline filtering retained 7 cards, dimmed 6 and left 1 selectable;
  - the offline status reported one unavailable asset and stayed inside the
    workspace at 255 x 28 pixels;
  - grid and list views exposed `data-virtualized="true"`;
  - list mode and one selected row survived reload;
  - no new browser warning or error was recorded after the Vite HMR host fix.
- `npm run verify:all` passed, including 57 Rust workspace tests, Pi Agent
  verification and cleanup, frozen baseline checks, Gate D D1-D10 and the
  client production build.
- Client typecheck, production build, `git diff --check` and scoped diff review
  passed. The existing Vite chunk-size warning remains non-blocking.
- A development-only `?assetStress=600` fixture now provides deterministic
  500+ item pressure evidence without changing production or ordinary preview
  behavior. Stress workspace state uses an isolated local-storage key.
- Codex in-app browser pressure verification confirmed:
  - the grid mounted 54 items initially and 36 at the bottom while reaching
    `STRESS_0600`; its scroll extent remained stable at 15,020 pixels;
  - the list mounted 18 rows initially and 14 at the bottom while reaching
    `STRESS_0600`; its scroll extent remained stable at 16,828 pixels;
  - switching views and reloading preserved the stress workspace view;
  - the browser console reported zero warnings and errors.
- Pressure interaction exposed and fixed two virtualization defects: list mode
  now uses one virtual column, and grid row stepping includes the existing
  8-pixel row gap. M1-06 quantitative 500+ item acceptance is now covered.
- The stale Stage 16 native Host tree was removed. The retained browser preview
  returns HTTP 200 on port `18767` with listener PID `30648`; the restored
  Tauri client returns HTTP 200 on port `18769` with listener PID `6200` and
  native Host PID `12660`.
- `output/runtime/` remains intentionally untracked. No source media, SQLite
  schema, Journal contract, Pi Agent behavior or Adobe integration changed.
