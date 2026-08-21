# Pi Agent Core Operations Log

Date: 2026-08-21

- Fixed the governed implementation boundary after the first scope input used an
  extra `implementationScope` wrapper. The accepted scope is the flat
  `include` / `exclude` / `modules` object in `pi-agent-scope.json`.
- Context7 lookup failed with `TypeError: fetch failed`. Package selection and
  API use were checked against the official Pi repository material and the
  installed 0.84.2 type declarations instead.
- Two early cancellation test iterations exposed that Pi's faux Provider records
  abort as an assistant error containing `aborted`. The host now normalizes this
  representation to `CANCELLED`.
- Independent review found incomplete error envelopes, a non-object input crash,
  concurrent duplicate execution, shutdown dependence on parent stdin closure
  and a delayed success path with no proposal. The host and verification runner
  were tightened before final verification.
- The Pi dependency tree contains cloud Provider SDKs. The Spike imports only
  the deterministic faux Provider and performs no network request; production
  network isolation remains a Rust policy and process-supervision concern.
