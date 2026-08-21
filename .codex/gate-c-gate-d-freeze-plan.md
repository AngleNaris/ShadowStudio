# Gate C Acceptance and Gate D Freeze Candidate Plan

1. Refactor the Tier-1 candidate verifier into an import-safe reusable function while preserving the existing CLI output and exit behavior.
2. Make Gate D readiness invoke the current candidate semantic verifier exactly once, expose the candidate result, and convert failures into a stable blocker.
3. Add focused Node tests for import safety, one-call success, semantic failure, and the PRE_FREEZE readiness boundary.
4. Record the approved Gate C boundary: accept the current UI interaction baseline without inventing deferred Adobe Tier-2 capability identifiers.
5. Add current Gate C and formal Gate D candidate evidence, update the project status, and regenerate the deterministic candidate baseline with only the formal Gate D gate remaining.
6. Run focused tests, strict PRE_FREEZE negative verification, the complete repository verification, and diff checks.
7. Present the freeze candidate to 繁星. Keep the manifest and checklist PRE_FREEZE / NOT_READY until explicit final Gate D approval.
8. After explicit approval, perform the separate FROZEN / READY transition, rerun strict readiness and full verification, then review, complete, and commit the governed task.
