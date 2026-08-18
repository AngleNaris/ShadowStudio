# Tier-1 Candidate Baselines

This directory contains deterministic review baselines generated from the
current Tier-1 candidate sources, fixtures, generated bindings, and guard
scripts.

`m0a09-candidate-baseline.json` is not a frozen Gate D baseline. Its lifecycle
remains `PRE_FREEZE`, and it explicitly records the open dependency and codegen
gates that prevent Tier-1 freeze.

`gate-d-freeze-checklist.json` is the Schema-backed review checklist. It records
all D1-D10 states, evidence paths, candidate digests, Gate C review state, and
formal approval fields. `ABSENCE_VERIFIED` remains a blocker and never counts as
`PASSED`.

Run `npm run build:baseline` after changing any candidate contract, fixture,
generated binding, or guard source. The M0A-09 verifier rejects manual or stale
baseline edits.

Run `npm run verify:gate-d:readiness` for a non-blocking readiness audit. Add
`-- --require-ready` only when Gate D is expected to be fully accepted and
frozen.
