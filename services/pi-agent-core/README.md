# ShadowStudio Pi Agent Core Service

This package is the production process boundary for ShadowStudio's sole Agent
engine. Rust owns process supervision, Domain validation, Policy, Journal and
Projection. The Node service receives a bounded Asset Context Package over
JSON-lines stdio and can only inspect that supplied context or propose virtual
collections that require approval.

The bundled verification runtime uses Pi's deterministic faux Provider and
makes no network requests. A real model Provider, credentials and network
policy are intentionally deferred.

Run:

```powershell
npm ci --ignore-scripts
npm run verify
```
