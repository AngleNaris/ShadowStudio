# Pi Agent Core Windows Spike v0.1

> Evidence ID: `SPK-PI-001`
> Date: 2026-08-21
> Status: `SPIKE_PASSED / NOT_PRODUCTION`
> Runtime: Windows 11 x64, Node 24.18.0
> Package: `@earendil-works/pi-agent-core@0.84.2`

## Goal

Verify that Pi Agent Core can serve as ShadowStudio's sole Agent runtime without
owning product permissions, domain state, Journal data or external side effects.

## Isolation

The Spike lives in `spikes/pi-agent-core/` with its own package manifest and
lockfile. It is not imported by the Rust workspace, React client, root package
or Gate D production dependency graph.

The Spike uses:

- Pi's real `Agent` loop and event subscription.
- Pi's deterministic faux model provider.
- `inspect_asset_context` and `propose_virtual_organization` typed tools.
- In-memory fixture assets only.
- A JSON-line stdio child process.

It does not use:

- API keys or network requests.
- `pi-coding-agent`, Shell, arbitrary file read/write/edit or paths.
- SQLite, JournalStore, Adobe, desktop shell or product UI.
- Physical file moves, renames, deletes or overwrites.

## Protocol

Each request contains:

- `protocolVersion`
- `jobId`
- `correlationId`
- `idempotencyKey`
- `type`

The Spike rejects invalid JSON, non-object messages, missing fields and
unsupported protocol versions while preserving a complete response envelope.
Repeated `idempotencyKey` values reuse the in-flight or cached result without
another Agent run. Reusing a key with a different payload is rejected.

## Verified Behavior

```text
PASS: protocol validation and complete error envelopes
PASS: Pi Agent Core tool loop and event stream
PASS: virtual-only proposal and approval requirement
PASS: completed and concurrent idempotent replay
PASS: cancellation and self-terminating owned child cleanup
```

The organization proposal has `physicalFileChanges: false` and
`requiresApproval: true`. Two `tool_execution_end` events prove that both typed
tools ran through Pi Agent Core.

Cancellation uses `Agent.abort()`. The installed faux provider represents an
abort as an assistant error message whose `errorMessage` contains "aborted";
the host normalizes this into the ShadowStudio `CANCELLED` result.

The installed `pi-ai` dependency tree includes optional cloud Provider SDKs.
This Spike imports only the deterministic faux Provider and makes no network
request; production isolation still requires Rust-owned network policy and
process supervision rather than relying on package selection alone.

## Commands

```powershell
cd spikes/pi-agent-core
npm ci --ignore-scripts
npm run verify
```

## Conclusion

The selection Spike passes. Production integration remains blocked on Gate D,
the Rust Core Host lifecycle, typed IPC contracts, Policy/Grant mapping,
Journal/Projection implementation and the first Asset Agent vertical slice.
