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
