# Pi Agent Core Selection Verification

Date: 2026-08-21
Task: `local:01M0HW9DP4NV8FSTH48EAHEQPD`

## Acceptance

| Criterion | Result | Evidence |
| --- | --- | --- |
| AC-1 | PASS | ADR-016, CR-2026-004 and the current requirements define Pi Agent Core as the sole Agent engine while Rust Core Host owns Domain, Policy, Journal, Projection, Task, Undo, Capability Registry and external side effects. |
| AC-2 | PASS | The requirements, overall structure, project plan and README place the Asset Agent vertical slice before Adobe Observation and Mutation. |
| AC-3 | PASS | `spikes/pi-agent-core` uses `@earendil-works/pi-agent-core@0.84.2`, the real `Agent` loop, event subscription, a deterministic faux Provider and two typed tools. The result contains `physicalFileChanges: false` and `requiresApproval: true`. |
| AC-4 | PASS | The Spike verifies invalid JSON, non-object and missing-field envelopes, version rejection, completed and concurrent idempotent replay, key conflict rejection, cancellation and autonomous shutdown. Host PID `14540` exited after the final focused run. |
| AC-5 | PASS | Repository verification passes and Gate D remains `NOT_READY / PRE_FREEZE`. The strict readiness command exits 1 with the expected eight blockers. |

## Commands

| Command | Result |
| --- | --- |
| `node --check src/protocol.mjs`, `runtime.mjs`, `agent-host.mjs`, `verify.mjs` | PASS |
| `npm ci --ignore-scripts` in `spikes/pi-agent-core` | PASS |
| `npm audit --audit-level=high` in `spikes/pi-agent-core` | PASS, 0 vulnerabilities |
| `npm run verify` in `spikes/pi-agent-core` | PASS |
| `npm run verify:all` | PASS; 7 Rust tests, contract/sandbox/candidate checks and client production build pass |
| `npm run verify:gate-d:readiness -- --require-ready` | EXPECTED FAIL, exit 1; status remains `NOT_READY`, lifecycle `PRE_FREEZE`, blocker count 8 |
| `git diff --check` | PASS |

## Boundaries

- The Spike is isolated under `spikes/pi-agent-core` and is absent from the root
  package, Cargo workspace, React client and production dependency graph.
- No real model, API key, filesystem tool, database, Adobe integration, desktop
  shell or production IPC was added.
- The existing client build still reports the pre-existing Vite warning for a
  JavaScript chunk larger than 500 kB; it is non-blocking and unrelated.
- The preview process on port 18767 predated this task and was not modified.
