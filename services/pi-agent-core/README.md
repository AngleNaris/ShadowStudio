# ShadowStudio Pi Agent Core Service

This package is the production process boundary for ShadowStudio's sole Agent
engine. Rust owns process supervision, Domain validation, Policy, Journal and
Projection. The Node service receives a bounded Asset Context Package over
JSON-lines stdio and can only inspect that supplied context or propose virtual
collections that require approval.

The default runtime uses Pi's deterministic faux Provider and makes no network
requests. The Rust host can explicitly activate one OpenAI-compatible Provider.
That path uses Pi's `createProvider`, `createModels`,
`openAICompletionsApi` and bound `models.streamSimple` implementation while
retaining the same two allowlisted tools and virtual-only proposal validation.

The Node process accepts only the dedicated `SHADOWSTUDIO_PROVIDER_*`
environment supplied by Rust. Provider errors are normalized before JSONL IPC;
raw SDK errors, stderr, credentials and full endpoint URLs are never returned
to the client or persisted.

Verification keeps deterministic mode and injects an in-memory fake `fetch` for
the OpenAI streaming/tool-call path, so tests make no external request.

Run:

```powershell
npm ci --ignore-scripts
npm run verify
```
