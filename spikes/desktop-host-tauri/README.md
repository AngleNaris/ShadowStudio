# ShadowStudio Tauri Host Spike

This isolated M0B-04 candidate wraps the existing React client and assembles the
real Rust asset index, SQLite Projection and Pi Agent runtime behind typed Tauri
commands. It is not the production desktop shell.

Required environment variables:

- `SHADOWSTUDIO_SPIKE_DB`
- `SHADOWSTUDIO_SPIKE_SOURCE_ROOT`
- `SHADOWSTUDIO_PI_HOST_SCRIPT`
- `SHADOWSTUDIO_PI_WORKDIR`

Optional:

- `SHADOWSTUDIO_NODE_PROGRAM` (defaults to `node`)
- `SHADOWSTUDIO_SPIKE_PROJECT_ID` (defaults to `shadowstudio-spike`)
- `SHADOWSTUDIO_SPIKE_SOURCE_ID` (defaults to `local-media`)

Run focused tests:

```powershell
npm install --prefix spikes/desktop-host-tauri
npm --prefix spikes/desktop-host-tauri run verify
```
