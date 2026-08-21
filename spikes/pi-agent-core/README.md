# Pi Agent Core Windows Spike

This isolated Spike validates Pi Agent Core as ShadowStudio's sole Agent
runtime. It is not a production module and is not part of Gate D readiness.

The Spike makes no network request and uses no API keys, filesystem tools,
database, Adobe integration or product UI. It uses deterministic in-memory
asset context and a local stream function to exercise Pi's real Agent loop and
typed tool path. The installed Provider dependency tree is not a network
sandbox; production network policy remains owned by the Rust host.

Run:

```powershell
npm ci --ignore-scripts
npm run verify
```
