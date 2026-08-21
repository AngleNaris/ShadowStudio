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

## 2026-08-21 Gate D Option A

- The operator approved evidence-only structural skeletons before Gate D.
- The implementation adds four zero-IO boundary crates and an Asset
  Domain/Ports/Application slice; no UI, filesystem, database, network, model,
  Adobe or Pi production runtime is connected.
- D3-D6 now use Cargo-derived source graphs plus existing negative vectors.
  Their `PASSED` status is structural evidence only.
- Gate D remains blocked by Gate C acceptance, formal review, approval metadata
  and the PRE_FREEZE contract lifecycle.
- Independent review found that proposal confirmation trusted arbitrary IDs,
  domain fields could bypass constructors, context lacked provenance and Cargo
  discovery ignored external dependencies.
- The correction made asset fields private, added source/revision/digest
  provenance, proposal membership checks, approval evidence and proposal-state
  validation. Cargo production modules now use explicit external dependency
  allowlists, with a synthetic `rusqlite` rejection probe.
- The Journal boundary now carries only the owner-boundary tag. The historical
  D3 vector is normalized in the candidate verifier without rewriting its
  point-in-time source file.
- Final review found two remaining bypasses. Recording a proposal now revalidates
  its project, digest and asset membership against the supplied Asset Context,
  and D4 now rejects a synthetic Adobe Bridge dependency on the Journal owner
  boundary.
