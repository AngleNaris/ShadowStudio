# ShadowStudio Tier-1 Candidate Contracts

> Lifecycle: `PRE_FREEZE`
>
> Frozen: `false`
>
> Work package: M0A-08 / M0A-09

This directory is the candidate language-neutral source for the M0A contract
sandbox. It is executable enough to validate fixtures and drive the browser
sandbox. M0A-09 also validates candidate Intent, Context, Review/Patch and
canonicalization semantics, but this is not the Gate D frozen contract set.

Rules:

- JSON Schema uses draft 2020-12.
- Runtime fixtures reference only codes present in `errors/catalog.json`.
- Policy decisions come from `policy/matrix.json`; UI code does not reproduce
  permission rules.
- Capability descriptors are explicitly Mock-only and do not claim Premiere or
  After Effects support.
- Client dependencies are checked against the M0A D2 allowlist.
- Prompt, Journal, diagnostics, and log serialization share the D8 candidate
  whitelist/redaction runtime.
- TypeScript, Rust, Python, and UXP candidate bindings are generated into
  `generated/`; manual drift is rejected. All four targets execute the same
  canonicalization vectors and conditional Schema vectors.
- Code generation rejects Schema keywords, formats, or absolute references
  outside the generated current-model registry.
- The Rust codegen harness disables default file/network resolution features
  and runs with `cargo --offline --locked`; it is build-time verification, not
  a product runtime dependency.
- `baselines/m0a09-candidate-baseline.json` records the deterministic
  `PRE_FREEZE` review set and must not be presented as a frozen Gate D baseline.
- No file system, database, network, Adobe, or model adapter is defined here.

Run `npm test` from the repository root to rebuild language bindings, browser
bundles, fixtures, and the candidate baseline; exercise the Policy Kernel; run
the four generated runtimes; and execute the M0A-09 semantic, dependency,
redaction, canonicalization, and drift guards.
