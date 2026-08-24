# ShadowStudio Tauri Host Spike

This isolated M0B-04 candidate wraps the existing React client and assembles the
real Rust asset index, SQLite Projection and Pi Agent runtime behind typed Tauri
commands. It is not the production desktop shell.

Required environment variables:

- `SHADOWSTUDIO_SPIKE_DB`
- `SHADOWSTUDIO_PI_HOST_SCRIPT`
- `SHADOWSTUDIO_PI_WORKDIR`

Optional:

- `SHADOWSTUDIO_NODE_PROGRAM` (defaults to `node`)
- `SHADOWSTUDIO_SPIKE_PROJECT_ID` (defaults to `shadowstudio-spike`)
- `SHADOWSTUDIO_SPIKE_SOURCE_ID` (defaults to `local-media`)
- `SHADOWSTUDIO_SPIKE_SOURCE_ROOT` prebinds a source; otherwise choose one from
  `File -> 导入素材文件夹` after launch.

The Agent Provider defaults to `deterministic`, which makes no network request.
To explicitly enable one OpenAI-compatible Provider, set:

- `SHADOWSTUDIO_PROVIDER_MODE=openai_compatible`
- `SHADOWSTUDIO_PROVIDER_BASE_URL` to an HTTPS endpoint without query,
  fragment or embedded credentials
- `SHADOWSTUDIO_PROVIDER_ALLOWED_HOSTS` to a comma-separated exact host
  allowlist containing the endpoint host
- `SHADOWSTUDIO_PROVIDER_MODEL`
- `SHADOWSTUDIO_PROVIDER_CREDENTIAL_TARGET` to a Windows Credential Manager
  generic credential target under the `ShadowStudio/Provider/` prefix
- `SHADOWSTUDIO_PROVIDER_DATA_LEVEL=TEXT_METADATA`

Optional Provider values:

- `SHADOWSTUDIO_PROVIDER_ID` (defaults to
  `shadowstudio-openai-compatible`)
- `SHADOWSTUDIO_PROVIDER_CONTEXT_WINDOW` (defaults to `128000`)
- `SHADOWSTUDIO_PROVIDER_MAX_TOKENS` (defaults to `4096`)
- `SHADOWSTUDIO_PROVIDER_MAX_RETRIES` must remain `0`

The API key is persisted only in Windows Credential Manager. Use the Provider
controls in the Agent settings menu to write or delete the credential at the
configured target. React receives only safe Provider status fields and never
receives the target or a stored key. At runtime the Rust Provider configuration
and its cleared child-process environment contain short-lived key copies; these
copies are not written to config, SQLite, Journal, Projection, browser storage
or logs. Non-Windows builds report the SecretStore as unavailable and real
Provider mode fails closed.

The selected absolute path stays inside the Rust host for the current session.
React and Pi receive only the bounded Projection and organization context.
Real Provider mode sends only that bounded `TEXT_METADATA`; it does not send
media bytes, thumbnails, audio, transcripts or Adobe project data.

The Agent organization path is search-first:

- `asset_search` performs bounded, case-insensitive display-name matching over
  the SQLite Projection and returns `MATCHED` or `EMPTY`, the Projection
  revision, context digest and deterministic `DISPLAY_NAME_MATCH` evidence.
- `asset_organization_propose` requires that Host-issued revision and digest,
  recompiles the same context, and rejects empty or stale searches before Pi
  starts.
- The recorded proposal must retain the same Projection revision as its
  compiled context. Search does not currently claim semantic person, quality,
  transcript or embedding matches.

Run focused tests:

```powershell
npm install --prefix spikes/desktop-host-tauri
npm --prefix spikes/desktop-host-tauri run verify
```
