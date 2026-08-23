/* Generated from contracts/. Do not edit. */
export const CONTRACT_SOURCE_DIGEST = "sha256:0b1333117510c7f506b75bcb59c67cfe4d620aba1ebe0bb06f0f95b86c619b5d" as const;
export const CONTRACT_SCHEMA_VERSION = "0.1.0-candidate.1" as const;
export const CONTRACT_SCHEMA_IDS = ["https://shadowstudio.local/contracts/schemas/baseline/gate-d-freeze-checklist.schema.json","https://shadowstudio.local/contracts/schemas/capability/capability-catalog.schema.json","https://shadowstudio.local/contracts/schemas/common/actor.schema.json","https://shadowstudio.local/contracts/schemas/common/evidence-ref.schema.json","https://shadowstudio.local/contracts/schemas/common/source-revision.schema.json","https://shadowstudio.local/contracts/schemas/common/version.schema.json","https://shadowstudio.local/contracts/schemas/context/context-package.schema.json","https://shadowstudio.local/contracts/schemas/context/context-projection.schema.json","https://shadowstudio.local/contracts/schemas/context/temporal-locus.schema.json","https://shadowstudio.local/contracts/schemas/context/world-snapshot-ref.schema.json","https://shadowstudio.local/contracts/schemas/error/error-catalog.schema.json","https://shadowstudio.local/contracts/schemas/fixture/fixture-catalog.schema.json","https://shadowstudio.local/contracts/schemas/fixture/fixture-scenario.schema.json","https://shadowstudio.local/contracts/schemas/intent/intent-contract.schema.json","https://shadowstudio.local/contracts/schemas/policy/policy-matrix.schema.json","https://shadowstudio.local/contracts/schemas/review/annotation-anchor.schema.json","https://shadowstudio.local/contracts/schemas/review/annotation-rebase.schema.json","https://shadowstudio.local/contracts/schemas/review/annotation.schema.json","https://shadowstudio.local/contracts/schemas/review/patch.schema.json","https://shadowstudio.local/contracts/schemas/review/review-session.schema.json"] as const;
export const SUPPORTED_SCHEMA_KEYWORDS = ["$id","$ref","$schema","additionalProperties","allOf","const","else","enum","format","if","items","maxItems","maximum","minItems","minLength","minimum","oneOf","pattern","properties","required","then","title","type","uniqueItems"] as const;
export const CONTRACT_SCHEMAS = {"https://shadowstudio.local/contracts/schemas/baseline/gate-d-freeze-checklist.schema.json":{"$schema":"https://json-schema.org/draft/2020-12/schema","$id":"https://shadowstudio.local/contracts/schemas/baseline/gate-d-freeze-checklist.schema.json","title":"ShadowStudio Gate D Freeze Checklist","type":"object","required":["schemaVersion","contractSchemaVersion","lifecycle","frozen","gateDPassed","readinessStatus","candidateBaseline","gateCReview","checks","formalGateDReview","approval"],"additionalProperties":false,"properties":{"schemaVersion":{"const":"gate-d-freeze-checklist/0.1"},"contractSchemaVersion":{"const":"0.1.0-candidate.1"},"lifecycle":{"type":"string","enum":["PRE_FREEZE","FROZEN"]},"frozen":{"type":"boolean"},"gateDPassed":{"type":"boolean"},"readinessStatus":{"type":"string","enum":["NOT_READY","READY"]},"candidateBaseline":{"type":"object","required":["path","baselineDigest","sourceDigest"],"additionalProperties":false,"properties":{"path":{"const":"contracts/baselines/m0a09-candidate-baseline.json"},"baselineDigest":{"type":"string","pattern":"^sha256:[a-f0-9]{64}$"},"sourceDigest":{"type":"string","pattern":"^sha256:[a-f0-9]{64}$"}}},"gateCReview":{"type":"object","required":["status","evidencePaths","approver","reviewedAt"],"additionalProperties":false,"properties":{"status":{"type":"string","enum":["PENDING","ACCEPTED"]},"evidencePaths":{"type":"array","minItems":1,"uniqueItems":true,"items":{"type":"string","minLength":1}},"approver":{"type":["string","null"]},"reviewedAt":{"type":["string","null"],"format":"date-time"}}},"checks":{"type":"array","minItems":10,"maxItems":10,"items":{"type":"object","required":["id","status","blocker","evidencePaths","detail"],"additionalProperties":false,"properties":{"id":{"type":"string","enum":["D1","D2","D3","D4","D5","D6","D7","D8","D9","D10"]},"status":{"type":"string","enum":["PASSED","ABSENCE_VERIFIED","PARTIAL","PENDING","FAILED"]},"blocker":{"type":"boolean"},"evidencePaths":{"type":"array","minItems":1,"uniqueItems":true,"items":{"type":"string","minLength":1}},"detail":{"type":"string","minLength":1}}}},"formalGateDReview":{"type":"object","required":["status","evidencePaths","approver","reviewedAt"],"additionalProperties":false,"properties":{"status":{"type":"string","enum":["PENDING","ACCEPTED"]},"evidencePaths":{"type":"array","minItems":1,"uniqueItems":true,"items":{"type":"string","minLength":1}},"approver":{"type":["string","null"]},"reviewedAt":{"type":["string","null"],"format":"date-time"}}},"approval":{"type":"object","required":["approver","reviewedAt"],"additionalProperties":false,"properties":{"approver":{"type":["string","null"]},"reviewedAt":{"type":["string","null"],"format":"date-time"}}}},"allOf":[{"if":{"properties":{"gateDPassed":{"const":true}}},"then":{"properties":{"lifecycle":{"const":"FROZEN"},"frozen":{"const":true},"readinessStatus":{"const":"READY"},"formalGateDReview":{"properties":{"status":{"const":"ACCEPTED"},"approver":{"type":"string","minLength":1},"reviewedAt":{"type":"string"}}},"approval":{"properties":{"approver":{"type":"string","minLength":1},"reviewedAt":{"type":"string"}}}}}},{"if":{"properties":{"frozen":{"const":true}}},"then":{"properties":{"lifecycle":{"const":"FROZEN"},"gateDPassed":{"const":true}}}},{"if":{"properties":{"readinessStatus":{"const":"READY"}}},"then":{"properties":{"gateDPassed":{"const":true},"checks":{"items":{"properties":{"status":{"const":"PASSED"},"blocker":{"const":false}}}},"gateCReview":{"properties":{"status":{"const":"ACCEPTED"}}}}}}]},"https://shadowstudio.local/contracts/schemas/capability/capability-catalog.schema.json":{"$schema":"https://json-schema.org/draft/2020-12/schema","$id":"https://shadowstudio.local/contracts/schemas/capability/capability-catalog.schema.json","title":"ShadowStudio Mock Capability Catalog Candidate","type":"object","required":["schemaVersion","lifecycle","frozen","tier2CapabilityIdsFrozen","adobeSupportClaimsAllowed","descriptors"],"properties":{"schemaVersion":{"const":"0.1.0-candidate.1"},"lifecycle":{"const":"PRE_FREEZE"},"frozen":{"const":false},"tier2CapabilityIdsFrozen":{"const":false},"adobeSupportClaimsAllowed":{"const":false},"descriptors":{"type":"array","minItems":1,"items":{"type":"object","required":["capabilityId","labelKey","maturity","availability","disabledReasonCode","degradationFlags","requiredPermissionAction","supportsPreview","executionMode","fallbackArtifactTypes","source","adobeCapability"],"properties":{"capabilityId":{"type":"string","pattern":"^mock\\."},"labelKey":{"type":"string"},"maturity":{"type":"string","enum":["MOCKED","CONTRACT_DEFINED"]},"availability":{"const":"AVAILABLE"},"disabledReasonCode":{"type":["string","null"]},"degradationFlags":{"type":"array","items":{"type":"string"}},"requiredPermissionAction":{"type":"string"},"supportsPreview":{"type":"boolean"},"executionMode":{"type":"string"},"fallbackArtifactTypes":{"type":"array","items":{"type":"string"}},"source":{"type":"object"},"adobeCapability":{"const":false}}}}}},"https://shadowstudio.local/contracts/schemas/common/actor.schema.json":{"$schema":"https://json-schema.org/draft/2020-12/schema","$id":"https://shadowstudio.local/contracts/schemas/common/actor.schema.json","title":"ShadowStudio Actor Candidate","type":"object","required":["type","id"],"additionalProperties":false,"properties":{"type":{"type":"string","enum":["HUMAN","AI","SYSTEM","ADOBE"]},"id":{"type":"string","minLength":1}}},"https://shadowstudio.local/contracts/schemas/common/evidence-ref.schema.json":{"$schema":"https://json-schema.org/draft/2020-12/schema","$id":"https://shadowstudio.local/contracts/schemas/common/evidence-ref.schema.json","title":"ShadowStudio Evidence Reference Candidate","type":"object","required":["evidenceId","kind","snapshotId","projectFingerprint","assetId","hostObjectId","rangeUs","revisionId","sha256"],"additionalProperties":false,"properties":{"evidenceId":{"type":"string","minLength":1},"kind":{"type":"string","enum":["FRAME","VIDEO","AUDIO","OVERLAY","STRUCTURE","TRANSCRIPT","SOURCE_MEDIA"]},"snapshotId":{"type":"string","minLength":1},"projectFingerprint":{"type":"string","pattern":"^sha256:[a-f0-9]{64}$"},"assetId":{"type":["string","null"]},"hostObjectId":{"type":"string","minLength":1},"rangeUs":{"type":"object","required":["startUs","endUs"],"additionalProperties":false,"properties":{"startUs":{"type":"integer","minimum":0},"endUs":{"type":"integer","minimum":0}}},"revisionId":{"type":"string","minLength":1},"sha256":{"type":"string","pattern":"^sha256:[a-f0-9]{64}$"}}},"https://shadowstudio.local/contracts/schemas/common/source-revision.schema.json":{"$schema":"https://json-schema.org/draft/2020-12/schema","$id":"https://shadowstudio.local/contracts/schemas/common/source-revision.schema.json","title":"ShadowStudio Source Revision Candidate","type":"object","required":["sourceRevisionId","snapshotId","projectFingerprint","capturedAt"],"additionalProperties":false,"properties":{"sourceRevisionId":{"type":"string","minLength":1},"snapshotId":{"type":"string","minLength":1},"projectFingerprint":{"type":"string","pattern":"^sha256:[a-f0-9]{64}$"},"capturedAt":{"type":"string","format":"date-time"}}},"https://shadowstudio.local/contracts/schemas/common/version.schema.json":{"$schema":"https://json-schema.org/draft/2020-12/schema","$id":"https://shadowstudio.local/contracts/schemas/common/version.schema.json","title":"ShadowStudio Object Version Candidate","type":"string","pattern":"^[a-z][a-z0-9-]*/[0-9]+\\.[0-9]+$"},"https://shadowstudio.local/contracts/schemas/context/context-package.schema.json":{"$schema":"https://json-schema.org/draft/2020-12/schema","$id":"https://shadowstudio.local/contracts/schemas/context/context-package.schema.json","title":"ShadowStudio Context Package Candidate","type":"object","required":["packageId","schemaVersion","compilerVersion","snapshotId","projectFingerprint","rootDeliverableId","rootDeliverableMissingReason","hostObjectId","intentContractRef","temporalLocus","worldDigest","canonicalRefs","projections","omissions","openAnnotationRefs","unknowns","degradationFlags","queryCapabilities","integrity"],"additionalProperties":false,"properties":{"packageId":{"type":"string","minLength":1},"schemaVersion":{"const":"context-package/0.1"},"compilerVersion":{"type":"string","minLength":1},"snapshotId":{"type":"string","minLength":1},"projectFingerprint":{"type":"string","pattern":"^sha256:[a-f0-9]{64}$"},"rootDeliverableId":{"type":["string","null"]},"rootDeliverableMissingReason":{"type":["string","null"],"enum":[null,"ROOT_DELIVERABLE_NOT_SELECTED","ROOT_DELIVERABLE_AMBIGUOUS","ROOT_MAPPING_UNAVAILABLE"]},"hostObjectId":{"type":"string","minLength":1},"intentContractRef":{"type":"object","required":["intentContractId","version"],"additionalProperties":false,"properties":{"intentContractId":{"type":"string","minLength":1},"version":{"type":"integer","minimum":1}}},"temporalLocus":{"$ref":"https://shadowstudio.local/contracts/schemas/context/temporal-locus.schema.json"},"worldDigest":{"type":"string","pattern":"^sha256:[a-f0-9]{64}$"},"canonicalRefs":{"type":"array","minItems":1,"uniqueItems":true,"items":{"type":"string","minLength":1}},"projections":{"type":"array","minItems":1,"items":{"$ref":"https://shadowstudio.local/contracts/schemas/context/context-projection.schema.json"}},"omissions":{"type":"array","items":{"type":"object","required":["kind","reasonCode","queryCapability"],"additionalProperties":false,"properties":{"kind":{"type":"string","minLength":1},"reasonCode":{"type":"string","minLength":1},"queryCapability":{"type":["string","null"]}}}},"openAnnotationRefs":{"type":"array","uniqueItems":true,"items":{"type":"string","minLength":1}},"unknowns":{"type":"array","items":{"type":"object","required":["code","scope","detail"],"additionalProperties":false,"properties":{"code":{"type":"string","minLength":1},"scope":{"type":"string","minLength":1},"detail":{"type":"string","minLength":1}}}},"degradationFlags":{"type":"array","uniqueItems":true,"items":{"type":"string","pattern":"^[A-Z][A-Z0-9]*(?:_[A-Z0-9]+)*$"}},"queryCapabilities":{"type":"array","uniqueItems":true,"items":{"type":"string","pattern":"^[a-z][a-z0-9]*(?:\\.[a-z][a-z0-9_]*)+$"}},"integrity":{"type":"object","required":["canonicalDigest","projectionManifestDigest","status","comparisonManifestRef"],"additionalProperties":false,"properties":{"canonicalDigest":{"type":"string","pattern":"^sha256:[a-f0-9]{64}$"},"projectionManifestDigest":{"type":"string","pattern":"^sha256:[a-f0-9]{64}$"},"status":{"type":"string","enum":["VALID","PROJECT_DRIFT"]},"comparisonManifestRef":{"type":["string","null"]}}}},"allOf":[{"if":{"properties":{"rootDeliverableId":{"type":"null"}}},"then":{"properties":{"rootDeliverableMissingReason":{"type":"string"}}},"else":{"properties":{"rootDeliverableMissingReason":{"type":"null"}}}}]},"https://shadowstudio.local/contracts/schemas/context/context-projection.schema.json":{"$schema":"https://json-schema.org/draft/2020-12/schema","$id":"https://shadowstudio.local/contracts/schemas/context/context-projection.schema.json","title":"ShadowStudio Context Projection Candidate","type":"object","required":["projectionId","kind","packageId","snapshotId","projectFingerprint","rootDeliverableId","rootDeliverableMissingReason","hostObjectId","hostTimeRangeUs","sourceEvidenceIds","generatorVersion","sha256","canonicalDigest"],"additionalProperties":false,"properties":{"projectionId":{"type":"string","minLength":1},"kind":{"type":"string","enum":["TEXT_SUMMARY","CANONICAL_GRAPH","TABLE","FRAME","OVERLAY","VIDEO","AUDIO","CONTACT_SHEET"]},"packageId":{"type":"string","minLength":1},"snapshotId":{"type":"string","minLength":1},"projectFingerprint":{"type":"string","pattern":"^sha256:[a-f0-9]{64}$"},"rootDeliverableId":{"type":["string","null"]},"rootDeliverableMissingReason":{"type":["string","null"],"enum":[null,"ROOT_DELIVERABLE_NOT_SELECTED","ROOT_DELIVERABLE_AMBIGUOUS","ROOT_MAPPING_UNAVAILABLE"]},"hostObjectId":{"type":"string","minLength":1},"hostTimeRangeUs":{"type":"object","required":["startUs","endUs"],"additionalProperties":false,"properties":{"startUs":{"type":"integer","minimum":0},"endUs":{"type":"integer","minimum":0}}},"sourceEvidenceIds":{"type":"array","minItems":1,"uniqueItems":true,"items":{"type":"string","minLength":1}},"generatorVersion":{"type":"string","minLength":1},"sha256":{"type":"string","pattern":"^sha256:[a-f0-9]{64}$"},"canonicalDigest":{"type":"string","pattern":"^sha256:[a-f0-9]{64}$"}},"allOf":[{"if":{"properties":{"rootDeliverableId":{"type":"null"}}},"then":{"properties":{"rootDeliverableMissingReason":{"type":"string"}}},"else":{"properties":{"rootDeliverableMissingReason":{"type":"null"}}}}]},"https://shadowstudio.local/contracts/schemas/context/temporal-locus.schema.json":{"$schema":"https://json-schema.org/draft/2020-12/schema","$id":"https://shadowstudio.local/contracts/schemas/context/temporal-locus.schema.json","title":"ShadowStudio Temporal Locus Candidate","type":"object","required":["rootDeliverableId","rootDeliverableMissingReason","hostObjectId","hostTime","normalizedProgress","hierarchy","semanticPosition","eventDeltasUs","neighborhoodRefs"],"additionalProperties":false,"properties":{"rootDeliverableId":{"type":["string","null"]},"rootDeliverableMissingReason":{"type":["string","null"],"enum":[null,"ROOT_DELIVERABLE_NOT_SELECTED","ROOT_DELIVERABLE_AMBIGUOUS","ROOT_MAPPING_UNAVAILABLE"]},"hostObjectId":{"type":"string","minLength":1},"hostTime":{"type":"object","required":["internalUs","source"],"additionalProperties":false,"properties":{"internalUs":{"type":"integer","minimum":0},"source":{"type":["object","null"],"required":["pts","timebase"],"additionalProperties":false,"properties":{"pts":{"type":"string","pattern":"^-?[0-9]+$"},"timebase":{"type":"string","pattern":"^[1-9][0-9]*/[1-9][0-9]*$"}}}}},"normalizedProgress":{"type":"object","required":["rootDeliverable","hostObject","scene","shot"],"additionalProperties":false,"properties":{"rootDeliverable":{"type":["number","null"],"minimum":0,"maximum":1},"hostObject":{"type":"number","minimum":0,"maximum":1},"scene":{"type":["number","null"],"minimum":0,"maximum":1},"shot":{"type":["number","null"],"minimum":0,"maximum":1}}},"hierarchy":{"type":"array","minItems":1,"items":{"type":"object","required":["type","id"],"additionalProperties":false,"properties":{"type":{"type":"string","enum":["DELIVERABLE","SEQUENCE","SCENE","SHOT","CLIP","COMP","PRECOMP","LAYER"]},"id":{"type":"string","minLength":1}}}},"semanticPosition":{"type":"object","required":["storyBeat","editorialFunction","motionPhase"],"additionalProperties":false,"properties":{"storyBeat":{"type":["string","null"]},"editorialFunction":{"type":["string","null"]},"motionPhase":{"type":["string","null"]}}},"eventDeltasUs":{"type":"object","required":["previousCut","nextCut","nextDialogueWord","nearestMusicBeat"],"additionalProperties":false,"properties":{"previousCut":{"type":["integer","null"]},"nextCut":{"type":["integer","null"]},"nextDialogueWord":{"type":["integer","null"]},"nearestMusicBeat":{"type":["integer","null"]}}},"neighborhoodRefs":{"type":"object","required":["micro","local","scene","global"],"additionalProperties":false,"properties":{"micro":{"type":["string","null"]},"local":{"type":["string","null"]},"scene":{"type":["string","null"]},"global":{"type":["string","null"]}}}},"allOf":[{"if":{"properties":{"rootDeliverableId":{"type":"null"}}},"then":{"properties":{"rootDeliverableMissingReason":{"type":"string"},"normalizedProgress":{"properties":{"rootDeliverable":{"type":"null"}}}}},"else":{"properties":{"rootDeliverableMissingReason":{"type":"null"},"normalizedProgress":{"properties":{"rootDeliverable":{"type":"number"}}}}}}]},"https://shadowstudio.local/contracts/schemas/context/world-snapshot-ref.schema.json":{"$schema":"https://json-schema.org/draft/2020-12/schema","$id":"https://shadowstudio.local/contracts/schemas/context/world-snapshot-ref.schema.json","title":"ShadowStudio World Snapshot Reference Candidate","type":"object","required":["snapshotId","projectFingerprint","hostObjectId","captureEpoch"],"additionalProperties":false,"properties":{"snapshotId":{"type":"string","minLength":1},"projectFingerprint":{"type":"string","pattern":"^sha256:[a-f0-9]{64}$"},"hostObjectId":{"type":"string","minLength":1},"captureEpoch":{"type":"integer","minimum":1}}},"https://shadowstudio.local/contracts/schemas/error/error-catalog.schema.json":{"$schema":"https://json-schema.org/draft/2020-12/schema","$id":"https://shadowstudio.local/contracts/schemas/error/error-catalog.schema.json","title":"ShadowStudio Error Catalog Candidate","type":"object","required":["schemaVersion","lifecycle","frozen","entries"],"additionalProperties":false,"properties":{"schemaVersion":{"const":"0.1.0-candidate.1"},"lifecycle":{"const":"PRE_FREEZE"},"frozen":{"const":false},"entries":{"type":"array","minItems":1,"items":{"type":"object","required":["code","entryStatus","messageKey","category","retryable","userAction","sensitiveDetailsAllowed"],"additionalProperties":false,"properties":{"code":{"type":"string","pattern":"^[A-Z]+\\.[A-Z]+\\.[A-Z_]+$"},"entryStatus":{"type":"string","enum":["DESIGN_BASELINE","CANDIDATE_PLACEHOLDER"]},"messageKey":{"type":"string","minLength":8},"category":{"type":"string"},"retryable":{"type":"boolean"},"userAction":{"type":"string"},"sensitiveDetailsAllowed":{"type":"boolean"}}}}}},"https://shadowstudio.local/contracts/schemas/fixture/fixture-catalog.schema.json":{"$schema":"https://json-schema.org/draft/2020-12/schema","$id":"https://shadowstudio.local/contracts/schemas/fixture/fixture-catalog.schema.json","title":"ShadowStudio Fixture Catalog Candidate","type":"object","required":["schemaVersion","lifecycle","frozen","sourceDesign","scenarios","uiStateCoverage","coverageSummary"],"additionalProperties":false,"properties":{"schemaVersion":{"const":"0.1.0-candidate.1"},"lifecycle":{"const":"PRE_FREEZE"},"frozen":{"const":false},"sourceDesign":{"const":"docs/fixtures/catalog.json"},"scenarios":{"type":"array","minItems":1,"items":{"type":"object","required":["scenarioId","kind","primaryState","views","entityDomains","fixtureFiles"],"additionalProperties":false,"properties":{"scenarioId":{"type":"string"},"kind":{"type":"string","enum":["HAPPY_PATH","NON_HAPPY_PATH"]},"primaryState":{"type":"string"},"views":{"type":"array","items":{"type":"string"}},"entityDomains":{"type":"array","minItems":1,"items":{"type":"string"}},"fixtureFiles":{"type":"array","minItems":1,"items":{"type":"string","pattern":"^[a-z0-9-]+/[a-z0-9-]+\\.json$"}}}}},"uiStateCoverage":{"type":"object"},"coverageSummary":{"type":"object","required":["scenarioCount","nonHappyScenarioCount","fixtureFileCount","applicableCells","coveredCells","coveragePercent","entityDomainCount"],"additionalProperties":false,"properties":{"scenarioCount":{"type":"integer","minimum":1},"nonHappyScenarioCount":{"type":"integer","minimum":1},"fixtureFileCount":{"type":"integer","minimum":1},"applicableCells":{"type":"integer","minimum":1},"coveredCells":{"type":"integer","minimum":1},"coveragePercent":{"type":"number","minimum":0,"maximum":100},"entityDomainCount":{"type":"integer","minimum":1}}}}},"https://shadowstudio.local/contracts/schemas/fixture/fixture-scenario.schema.json":{"$schema":"https://json-schema.org/draft/2020-12/schema","$id":"https://shadowstudio.local/contracts/schemas/fixture/fixture-scenario.schema.json","title":"ShadowStudio Fixture Scenario Candidate","type":"object","required":["scenarioId","schemaVersion","description","inputCommands","initialState","eventSequence","finalViewModels","errors","permissionDecisions","auditEntries","undoOutcome"],"additionalProperties":false,"properties":{"scenarioId":{"type":"string","pattern":"^[a-z0-9]+(?:-[a-z0-9]+)*$"},"schemaVersion":{"const":"0.1.0-candidate.1"},"description":{"type":"string","minLength":8},"inputCommands":{"type":"array","minItems":1,"uniqueItems":true,"items":{"type":"string","enum":["AddSearchResultsToPlan","ApprovePatch","ApproveGrant","ApprovePlan","CancelTask","CompileContextPackage","ConfirmAnnotationRebase","CreateAnnotation","CreateIntentContract","CreateReviewSession","DenyGrant","DiagnoseAnnotation","ExecutePlan","ImportFolder","MergeIdentityClusters","OpenProject","RefreshContextPackage","RefreshAssetIndex","ReopenAnnotation","RequestGrant","RequestAnnotationRebase","RequestTranscript","RequestUndo","ResolveConflict","ReviseIntentContract","ResumeRecovery","RetryTask","ReviewIdentityCandidate","ReviewNgCandidate","RunSearch","SelectRootDeliverable","SubmitPlan","UpdateAnnotation","UpdateCloudDataLevel"]}},"initialState":{"type":"object"},"eventSequence":{"type":"array","minItems":1,"items":{"type":"string","enum":["ASSET_DISCOVERED","ASSET_MARKED_OFFLINE","ASSET_REJECTED","ANNOTATION_CREATED","ANNOTATION_REBASED","ANNOTATION_REOPENED","CAPABILITY_SNAPSHOT_UPDATED","CONTEXT_PACKAGE_COMPILED","CONTEXT_PACKAGE_INVALIDATED","DEGRADATION_CHANGED","GRANT_CREATED","IDENTITY_CONFLICT_DETECTED","INTENT_CONTRACT_CREATED","PATCH_APPLIED","PATCH_PROPOSED","PATCH_VERIFIED","PERMISSION_DECIDED","PLAN_APPROVED","PLAN_CREATED","PLAN_VALIDATED","PROJECT_DRIFT_DETECTED","PROJECT_OPEN_REQUESTED","PROPOSAL_CREATED","ROOT_DELIVERABLE_SELECTED","SEARCH_COMPLETED","SEARCH_FAILED","SEARCH_REQUESTED","TASK_CANCEL_REQUESTED","TASK_PARTIAL","TASK_QUEUED","TASK_RECOVERY_REQUIRED","TASK_RECOVERY_STARTED","TASK_STARTED","TASK_SUCCEEDED","UNDO_REJECTED","UNDO_REQUESTED"]}},"finalViewModels":{"type":"array","minItems":1,"uniqueItems":true,"items":{"type":"string","enum":["AssetInspectorView","AssetLibraryView","AuditLogView","CapabilitySummaryView","ContextInspectorView","ExecutionTaskListView","ExecutionTaskView","IdentityWorkspaceView","PermissionRequestView","PlanDetailView","ProjectSummaryView","QualityCandidateListView","ReviewQueueView","ReviewWorkspaceView","SearchResultsView","SettingsDiagnosticsView"]}},"errors":{"type":"array","uniqueItems":true,"items":{"type":"string","enum":["ADOBE.PREMIERE.PROJECT_DRIFT","ADOBE.PREMIERE.UNMAPPED","ASSET.FILE.OFFLINE","ASSET.FORMAT.UNSUPPORTED","AUDIT.UNDO.EXPIRED","CONTEXT.PACKAGE.PROJECT_DRIFT","CONTEXT.PROJECTION.HASH_MISMATCH","CONTEXT.ROOT.UNKNOWN","IDENTITY.MATCH.CONFLICT","POLICY.CLOUD.BLOCKED","POLICY.EXECUTION.APPROVAL_REQUIRED","REVIEW.ANNOTATION.AMBIGUOUS","REVIEW.ANNOTATION.ORPHANED","REVIEW.PATCH.VERIFICATION_FAILED","SEARCH.INDEX.UNMAPPED","TASK.EXECUTION.PARTIAL","TASK.RECOVERY.REQUIRED"]}},"permissionDecisions":{"type":"array","uniqueItems":true,"items":{"type":"string","enum":["ALLOW","PLAN_ONLY","ASK","DENY"]}},"auditEntries":{"type":"array","uniqueItems":true,"items":{"type":"string","enum":["ASSET_DISCOVERED","ASSET_MARKED_OFFLINE","ASSET_REJECTED","ANNOTATION_CREATED","ANNOTATION_REBASED","ANNOTATION_REOPENED","CAPABILITY_SNAPSHOT_UPDATED","CONTEXT_PACKAGE_COMPILED","CONTEXT_PACKAGE_INVALIDATED","DEGRADATION_CHANGED","GRANT_CREATED","IDENTITY_CONFLICT_DETECTED","INTENT_CONTRACT_CREATED","PATCH_APPLIED","PATCH_PROPOSED","PATCH_VERIFIED","PERMISSION_DECIDED","PLAN_APPROVED","PLAN_CREATED","PLAN_VALIDATED","PROJECT_DRIFT_DETECTED","PROJECT_OPEN_REQUESTED","PROPOSAL_CREATED","ROOT_DELIVERABLE_SELECTED","SEARCH_COMPLETED","SEARCH_FAILED","SEARCH_REQUESTED","TASK_CANCEL_REQUESTED","TASK_PARTIAL","TASK_QUEUED","TASK_RECOVERY_REQUIRED","TASK_RECOVERY_STARTED","TASK_STARTED","TASK_SUCCEEDED","UNDO_REJECTED","UNDO_REQUESTED"]}},"undoOutcome":{"type":"object","required":["status","reasonCode"],"additionalProperties":false,"properties":{"status":{"type":"string","enum":["COMPENSATION_AVAILABLE","COMPENSATION_REQUIRED","EXPIRED","NOT_APPLICABLE","RECOVERY_IN_PROGRESS","REQUIRES_REVIEW"]},"reasonCode":{"type":["string","null"]}}}}},"https://shadowstudio.local/contracts/schemas/intent/intent-contract.schema.json":{"$schema":"https://json-schema.org/draft/2020-12/schema","$id":"https://shadowstudio.local/contracts/schemas/intent/intent-contract.schema.json","title":"ShadowStudio Intent Contract Candidate","type":"object","required":["intentContractId","schemaVersion","projectId","version","status","projectPurpose","audience","deliveryPlatform","deliverySpecs","message","desiredAudienceResponse","styleRefs","pacing","brandConstraints","forbiddenChanges","editableScope","acceptanceCriteria","unknownFields","createdBy","createdAt","updatedAt"],"additionalProperties":false,"properties":{"intentContractId":{"type":"string","minLength":1},"schemaVersion":{"const":"intent-contract/0.1"},"projectId":{"type":"string","minLength":1},"version":{"type":"integer","minimum":1},"status":{"type":"string","enum":["CANDIDATE","CONFIRMED","REVISED","SUPERSEDED"]},"projectPurpose":{"type":"string","minLength":1},"audience":{"type":"array","minItems":1,"uniqueItems":true,"items":{"type":"string","minLength":1}},"deliveryPlatform":{"type":["string","null"]},"deliverySpecs":{"type":"object"},"message":{"type":"string","minLength":1},"desiredAudienceResponse":{"type":["string","null"]},"styleRefs":{"type":"array","uniqueItems":true,"items":{"type":"string","minLength":1}},"pacing":{"type":["string","null"]},"brandConstraints":{"type":"array","uniqueItems":true,"items":{"type":"string","minLength":1}},"forbiddenChanges":{"type":"array","uniqueItems":true,"items":{"type":"string","minLength":1}},"editableScope":{"type":"array","minItems":1,"uniqueItems":true,"items":{"type":"string","minLength":1}},"acceptanceCriteria":{"type":"array","minItems":1,"uniqueItems":true,"items":{"type":"string","minLength":1}},"unknownFields":{"type":"array","uniqueItems":true,"items":{"type":"string","enum":["deliveryPlatform","deliverySpecs","desiredAudienceResponse","styleRefs","pacing","brandConstraints"]}},"createdBy":{"$ref":"https://shadowstudio.local/contracts/schemas/common/actor.schema.json"},"createdAt":{"type":"string","format":"date-time"},"updatedAt":{"type":"string","format":"date-time"}}},"https://shadowstudio.local/contracts/schemas/policy/policy-matrix.schema.json":{"$schema":"https://json-schema.org/draft/2020-12/schema","$id":"https://shadowstudio.local/contracts/schemas/policy/policy-matrix.schema.json","title":"ShadowStudio Policy Matrix Candidate","type":"object","required":["schemaVersion","lifecycle","frozen","precedence","executionModes","cloudLevels","contextRules"],"additionalProperties":false,"properties":{"schemaVersion":{"const":"0.1.0-candidate.1"},"lifecycle":{"const":"PRE_FREEZE"},"frozen":{"const":false},"precedence":{"type":"array","const":["DENY","ASK","PLAN_ONLY","ALLOW"]},"executionModes":{"type":"object"},"cloudLevels":{"type":"object"},"contextRules":{"type":"array"}}},"https://shadowstudio.local/contracts/schemas/review/annotation-anchor.schema.json":{"$schema":"https://json-schema.org/draft/2020-12/schema","$id":"https://shadowstudio.local/contracts/schemas/review/annotation-anchor.schema.json","title":"ShadowStudio Annotation Anchor Candidate","type":"object","required":["anchorState","snapshotId","projectFingerprint","rootDeliverableId","rootDeliverableMissingReason","hostObjectId","hostNativeRange","internalRangeUs","sourceTime","objectRefs","geometry","evidenceDimensions","evidenceHashes","objectCandidates","relationRefs","confidence"],"additionalProperties":false,"properties":{"anchorState":{"type":"string","enum":["VALID","REBASED","STALE","AMBIGUOUS","ORPHANED","PROJECT_DRIFT"]},"snapshotId":{"type":"string","minLength":1},"projectFingerprint":{"type":"string","pattern":"^sha256:[a-f0-9]{64}$"},"rootDeliverableId":{"type":["string","null"]},"rootDeliverableMissingReason":{"type":["string","null"],"enum":[null,"ROOT_DELIVERABLE_NOT_SELECTED","ROOT_DELIVERABLE_AMBIGUOUS","ROOT_MAPPING_UNAVAILABLE"]},"hostObjectId":{"type":"string","minLength":1},"hostNativeRange":{"type":"object","required":["unit","start","end"],"additionalProperties":false,"properties":{"unit":{"type":"string","enum":["HOST_NATIVE","SECONDS"]},"start":{"type":"string","minLength":1},"end":{"type":"string","minLength":1}}},"internalRangeUs":{"type":"object","required":["startUs","endUs"],"additionalProperties":false,"properties":{"startUs":{"type":"integer","minimum":0},"endUs":{"type":"integer","minimum":0}}},"sourceTime":{"type":["object","null"],"required":["pts","timebase"],"additionalProperties":false,"properties":{"pts":{"type":"string","pattern":"^-?[0-9]+$"},"timebase":{"type":"string","pattern":"^[1-9][0-9]*/[1-9][0-9]*$"}}},"objectRefs":{"type":"array","uniqueItems":true,"items":{"type":"object","required":["kind","id"],"additionalProperties":false,"properties":{"kind":{"type":"string","enum":["PROJECT","DELIVERABLE","SEQUENCE","TRACK","TRACK_ITEM","COMP","LAYER","PROPERTY","EVIDENCE"]},"id":{"type":"string","minLength":1}}}},"geometry":{"oneOf":[{"type":"null"},{"type":"object","required":["kind","points"],"additionalProperties":false,"properties":{"kind":{"type":"string","enum":["POINT","RECT","PATH"]},"points":{"type":"array","minItems":1,"items":{"type":"object","required":["x","y"],"additionalProperties":false,"properties":{"x":{"type":"number","minimum":0,"maximum":1},"y":{"type":"number","minimum":0,"maximum":1}}}}}}]},"evidenceDimensions":{"oneOf":[{"type":"null"},{"type":"object","required":["width","height"],"additionalProperties":false,"properties":{"width":{"type":"integer","minimum":1},"height":{"type":"integer","minimum":1}}}]},"evidenceHashes":{"type":"object","required":["before","at","after"],"additionalProperties":false,"properties":{"before":{"type":"array","uniqueItems":true,"items":{"type":"string","pattern":"^sha256:[a-f0-9]{64}$"}},"at":{"type":"array","minItems":1,"uniqueItems":true,"items":{"type":"string","pattern":"^sha256:[a-f0-9]{64}$"}},"after":{"type":"array","uniqueItems":true,"items":{"type":"string","pattern":"^sha256:[a-f0-9]{64}$"}}}},"objectCandidates":{"type":"array","items":{"type":"object","required":["objectRef","confidence","provenance"],"additionalProperties":false,"properties":{"objectRef":{"type":"string","minLength":1},"confidence":{"type":"number","minimum":0,"maximum":1},"provenance":{"type":"string","enum":["HOST_ID","VERSIONED_PATH","TIME_MAPPING","STRUCTURE_NEIGHBORHOOD","EVIDENCE_MATCH","MODEL_CANDIDATE"]}}}},"relationRefs":{"type":"array","uniqueItems":true,"items":{"type":"string","minLength":1}},"confidence":{"type":"number","minimum":0,"maximum":1}},"allOf":[{"if":{"properties":{"rootDeliverableId":{"type":"null"}}},"then":{"properties":{"rootDeliverableMissingReason":{"type":"string"}}},"else":{"properties":{"rootDeliverableMissingReason":{"type":"null"}}}},{"if":{"properties":{"geometry":{"type":"object"}}},"then":{"properties":{"evidenceDimensions":{"type":"object"}}}}]},"https://shadowstudio.local/contracts/schemas/review/annotation-rebase.schema.json":{"$schema":"https://json-schema.org/draft/2020-12/schema","$id":"https://shadowstudio.local/contracts/schemas/review/annotation-rebase.schema.json","title":"ShadowStudio Annotation Rebase Candidate","type":"object","required":["rebaseId","schemaVersion","annotationId","oldAnchor","newAnchor","oldSnapshotId","newSnapshotId","matchingSignals","rejectedCandidates","confidence","actor","decidedAt"],"additionalProperties":false,"properties":{"rebaseId":{"type":"string","minLength":1},"schemaVersion":{"const":"annotation-rebase/0.1"},"annotationId":{"type":"string","minLength":1},"oldAnchor":{"$ref":"https://shadowstudio.local/contracts/schemas/review/annotation-anchor.schema.json"},"newAnchor":{"$ref":"https://shadowstudio.local/contracts/schemas/review/annotation-anchor.schema.json"},"oldSnapshotId":{"type":"string","minLength":1},"newSnapshotId":{"type":"string","minLength":1},"matchingSignals":{"type":"array","minItems":1,"uniqueItems":true,"items":{"type":"string","enum":["HOST_ID","VERSIONED_PATH","TIME_MAPPING","STRUCTURE_NEIGHBORHOOD","EVIDENCE_MATCH","MODEL_CANDIDATE"]}},"rejectedCandidates":{"type":"array","uniqueItems":true,"items":{"type":"string","minLength":1}},"confidence":{"type":"number","minimum":0,"maximum":1},"actor":{"$ref":"https://shadowstudio.local/contracts/schemas/common/actor.schema.json"},"decidedAt":{"type":"string","format":"date-time"}}},"https://shadowstudio.local/contracts/schemas/review/annotation.schema.json":{"$schema":"https://json-schema.org/draft/2020-12/schema","$id":"https://shadowstudio.local/contracts/schemas/review/annotation.schema.json","title":"ShadowStudio Annotation Candidate","type":"object","required":["annotationId","schemaVersion","reviewSessionId","author","kind","severity","status","message","expectedOutcome","anchor","relation","evidenceRefs","createdAt","updatedAt"],"additionalProperties":false,"properties":{"annotationId":{"type":"string","minLength":1},"schemaVersion":{"const":"annotation/0.1"},"reviewSessionId":{"type":"string","minLength":1},"author":{"$ref":"https://shadowstudio.local/contracts/schemas/common/actor.schema.json"},"kind":{"type":"string","enum":["FRAME_POINT","FRAME_RECT","FRAME_PATH","TIME_RANGE","CUT_BOUNDARY","SHOT_RELATION","JL_CUT","OBJECT_MOTION","SPATIAL_RELATION","STORY_BEAT","AUDIO_EVENT"]},"severity":{"type":"string","enum":["MINOR","MAJOR","CRITICAL"]},"status":{"type":"string","enum":["OPEN","RESOLVED","REOPENED"]},"message":{"type":"string","minLength":1},"expectedOutcome":{"type":"string","minLength":1},"anchor":{"$ref":"https://shadowstudio.local/contracts/schemas/review/annotation-anchor.schema.json"},"relation":{"oneOf":[{"type":"null"},{"type":"object","required":["subjectRef","predicate","objectRef","value","unit"],"additionalProperties":false,"properties":{"subjectRef":{"type":"string","minLength":1},"predicate":{"type":"string","minLength":1},"objectRef":{"type":"string","minLength":1},"value":{"type":["number","string","null"]},"unit":{"type":["string","null"]}}}]},"evidenceRefs":{"type":"array","minItems":1,"uniqueItems":true,"items":{"type":"string","minLength":1}},"createdAt":{"type":"string","format":"date-time"},"updatedAt":{"type":"string","format":"date-time"}},"allOf":[{"if":{"properties":{"kind":{"enum":["SHOT_RELATION","SPATIAL_RELATION"]}}},"then":{"properties":{"relation":{"type":"object"}}}},{"if":{"properties":{"kind":{"enum":["FRAME_POINT","FRAME_RECT","FRAME_PATH"]}}},"then":{"properties":{"anchor":{"properties":{"geometry":{"type":"object"},"evidenceDimensions":{"type":"object"}}}}}}]},"https://shadowstudio.local/contracts/schemas/review/patch.schema.json":{"$schema":"https://json-schema.org/draft/2020-12/schema","$id":"https://shadowstudio.local/contracts/schemas/review/patch.schema.json","title":"ShadowStudio Patch Candidate","type":"object","required":["patchId","schemaVersion","reviewSessionId","annotationRefs","status","baseSnapshotId","baseProjectFingerprint","contextPackageRef","planHash","targetRefs","proposalDiff","approval","application","verification","createdAt","updatedAt"],"additionalProperties":false,"properties":{"patchId":{"type":"string","minLength":1},"schemaVersion":{"const":"patch/0.1"},"reviewSessionId":{"type":"string","minLength":1},"annotationRefs":{"type":"array","minItems":1,"uniqueItems":true,"items":{"type":"string","minLength":1}},"status":{"type":"string","enum":["OPEN","DIAGNOSED","PATCH_PROPOSED","APPROVED","APPLIED","VERIFIED","REOPENED","REJECTED","STALE","AMBIGUOUS","RECOVERY_REQUIRED","PROJECT_DRIFT"]},"baseSnapshotId":{"type":"string","minLength":1},"baseProjectFingerprint":{"type":"string","pattern":"^sha256:[a-f0-9]{64}$"},"contextPackageRef":{"type":"string","minLength":1},"planHash":{"type":"string","pattern":"^sha256:[a-f0-9]{64}$"},"targetRefs":{"type":"array","minItems":1,"uniqueItems":true,"items":{"type":"string","minLength":1}},"proposalDiff":{"type":"object","required":["summary","sideEffects","unknowns"],"additionalProperties":false,"properties":{"summary":{"type":"string","minLength":1},"sideEffects":{"type":"array","uniqueItems":true,"items":{"type":"string","minLength":1}},"unknowns":{"type":"array","uniqueItems":true,"items":{"type":"string","minLength":1}}}},"approval":{"oneOf":[{"type":"null"},{"type":"object","required":["actor","planHash","approvedAt"],"additionalProperties":false,"properties":{"actor":{"$ref":"https://shadowstudio.local/contracts/schemas/common/actor.schema.json"},"planHash":{"type":"string","pattern":"^sha256:[a-f0-9]{64}$"},"approvedAt":{"type":"string","format":"date-time"}}}]},"application":{"oneOf":[{"type":"null"},{"type":"object","required":["adapterReportedSuccess","appliedAt","resultSnapshotId","resultProjectFingerprint"],"additionalProperties":false,"properties":{"adapterReportedSuccess":{"type":"boolean"},"appliedAt":{"type":"string","format":"date-time"},"resultSnapshotId":{"type":"string","minLength":1},"resultProjectFingerprint":{"type":"string","pattern":"^sha256:[a-f0-9]{64}$"}}}]},"verification":{"oneOf":[{"type":"null"},{"type":"object","required":["observationRef","snapshotId","projectFingerprint","evidenceRefs","diffSatisfied","expectedOutcomeSatisfied","protectedConstraintsSatisfied","unresolvedUnknowns","temporaryResourcesReleased","verifiedAt"],"additionalProperties":false,"properties":{"observationRef":{"type":"string","minLength":1},"snapshotId":{"type":"string","minLength":1},"projectFingerprint":{"type":"string","pattern":"^sha256:[a-f0-9]{64}$"},"evidenceRefs":{"type":"array","minItems":1,"uniqueItems":true,"items":{"type":"string","minLength":1}},"diffSatisfied":{"type":"boolean"},"expectedOutcomeSatisfied":{"type":"boolean"},"protectedConstraintsSatisfied":{"type":"boolean"},"unresolvedUnknowns":{"type":"array","uniqueItems":true,"items":{"type":"string","minLength":1}},"temporaryResourcesReleased":{"type":"boolean"},"verifiedAt":{"type":"string","format":"date-time"}}}]},"createdAt":{"type":"string","format":"date-time"},"updatedAt":{"type":"string","format":"date-time"}},"allOf":[{"if":{"properties":{"status":{"enum":["APPROVED","APPLIED","VERIFIED"]}}},"then":{"properties":{"approval":{"type":"object"}}}},{"if":{"properties":{"status":{"enum":["APPLIED","VERIFIED"]}}},"then":{"properties":{"application":{"type":"object"}}}},{"if":{"properties":{"status":{"const":"VERIFIED"}}},"then":{"properties":{"application":{"properties":{"adapterReportedSuccess":{"const":true}}},"verification":{"type":"object","properties":{"diffSatisfied":{"const":true},"expectedOutcomeSatisfied":{"const":true},"protectedConstraintsSatisfied":{"const":true},"unresolvedUnknowns":{"maxItems":0},"temporaryResourcesReleased":{"const":true}}}}}}]},"https://shadowstudio.local/contracts/schemas/review/review-session.schema.json":{"$schema":"https://json-schema.org/draft/2020-12/schema","$id":"https://shadowstudio.local/contracts/schemas/review/review-session.schema.json","title":"ShadowStudio Review Session Candidate","type":"object","required":["reviewSessionId","schemaVersion","status","intentContractRef","contextPackageRef","snapshotId","projectFingerprint","rootDeliverableId","rootDeliverableMissingReason","reviewScope","beforePlanRef","beforeExecutionRef","beforeEvidenceRefs","openAnnotationRefs","resolvedAnnotationRefs","reopenedAnnotationRefs","createdAt","updatedAt"],"additionalProperties":false,"properties":{"reviewSessionId":{"type":"string","minLength":1},"schemaVersion":{"const":"review-session/0.1"},"status":{"type":"string","enum":["OPEN","STALE","COMPLETED"]},"intentContractRef":{"type":"object","required":["intentContractId","version"],"additionalProperties":false,"properties":{"intentContractId":{"type":"string","minLength":1},"version":{"type":"integer","minimum":1}}},"contextPackageRef":{"type":"string","minLength":1},"snapshotId":{"type":"string","minLength":1},"projectFingerprint":{"type":"string","pattern":"^sha256:[a-f0-9]{64}$"},"rootDeliverableId":{"type":["string","null"]},"rootDeliverableMissingReason":{"type":["string","null"],"enum":[null,"ROOT_DELIVERABLE_NOT_SELECTED","ROOT_DELIVERABLE_AMBIGUOUS","ROOT_MAPPING_UNAVAILABLE"]},"reviewScope":{"type":"object","required":["kind","targetRefs","rangeUs"],"additionalProperties":false,"properties":{"kind":{"type":"string","enum":["PROJECT","DELIVERABLE","SCENE","SHOT","HOST_RANGE"]},"targetRefs":{"type":"array","minItems":1,"uniqueItems":true,"items":{"type":"string","minLength":1}},"rangeUs":{"oneOf":[{"type":"null"},{"type":"object","required":["startUs","endUs"],"additionalProperties":false,"properties":{"startUs":{"type":"integer","minimum":0},"endUs":{"type":"integer","minimum":0}}}]}}},"beforePlanRef":{"type":["string","null"]},"beforeExecutionRef":{"type":["string","null"]},"beforeEvidenceRefs":{"type":"array","minItems":1,"uniqueItems":true,"items":{"type":"string","minLength":1}},"openAnnotationRefs":{"type":"array","uniqueItems":true,"items":{"type":"string","minLength":1}},"resolvedAnnotationRefs":{"type":"array","uniqueItems":true,"items":{"type":"string","minLength":1}},"reopenedAnnotationRefs":{"type":"array","uniqueItems":true,"items":{"type":"string","minLength":1}},"createdAt":{"type":"string","format":"date-time"},"updatedAt":{"type":"string","format":"date-time"}},"allOf":[{"if":{"properties":{"rootDeliverableId":{"type":"null"}}},"then":{"properties":{"rootDeliverableMissingReason":{"type":"string"}}},"else":{"properties":{"rootDeliverableMissingReason":{"type":"null"}}}}]}} as const;
export const ERROR_CODES = ["ADOBE.PREMIERE.PROJECT_DRIFT","ADOBE.PREMIERE.UNMAPPED","ASSET.FILE.OFFLINE","ASSET.FORMAT.UNSUPPORTED","AUDIT.UNDO.EXPIRED","CONTEXT.PACKAGE.PROJECT_DRIFT","CONTEXT.PROJECTION.HASH_MISMATCH","CONTEXT.ROOT.UNKNOWN","IDENTITY.MATCH.CONFLICT","POLICY.CLOUD.BLOCKED","POLICY.EXECUTION.APPROVAL_REQUIRED","REVIEW.ANNOTATION.AMBIGUOUS","REVIEW.ANNOTATION.ORPHANED","REVIEW.PATCH.VERIFICATION_FAILED","SEARCH.INDEX.UNMAPPED","TASK.EXECUTION.PARTIAL","TASK.RECOVERY.REQUIRED"] as const;
export type ErrorCode = (typeof ERROR_CODES)[number];

export function canonicalize(value: unknown): string {
  const seen = new Set<object>();
  const compareUtf16 = (left: string, right: string) =>
    left === right ? 0 : left < right ? -1 : 1;
  const serialize = (entry: unknown): string => {
    if (entry === null) return "null";
    if (typeof entry === "string") return JSON.stringify(entry.normalize("NFC"));
    if (typeof entry === "number") {
      if (!Number.isFinite(entry)) {
        throw new TypeError("Canonical JSON rejects non-finite numbers.");
      }
      if (Number.isInteger(entry) && !Number.isSafeInteger(entry)) {
        throw new TypeError("Canonical JSON rejects integers outside the safe-integer range.");
      }
      if (Object.is(entry, -0)) return "0";
      return JSON.stringify(entry);
    }
    if (typeof entry === "boolean") return entry ? "true" : "false";
    if (Array.isArray(entry)) {
      if (seen.has(entry)) {
        throw new TypeError("Canonical JSON rejects cyclic values.");
      }
      seen.add(entry);
      for (let index = 0; index < entry.length; index += 1) {
        if (!Object.hasOwn(entry, index)) {
          throw new TypeError("Canonical JSON rejects sparse arrays.");
        }
      }
      const result = `[${entry.map((item) => serialize(item)).join(",")}]`;
      seen.delete(entry);
      return result;
    }
    if (typeof entry === "object") {
      if (Object.getPrototypeOf(entry) !== Object.prototype) {
        throw new TypeError("Canonical JSON accepts only plain objects.");
      }
      if (Object.getOwnPropertySymbols(entry).length > 0) {
        throw new TypeError("Canonical JSON rejects symbol-keyed object properties.");
      }
      if (seen.has(entry)) {
        throw new TypeError("Canonical JSON rejects cyclic values.");
      }
      seen.add(entry);
      const normalizedKeys = new Set<string>();
      const entries = Object.entries(entry as Record<string, unknown>).map(
        ([rawKey, item]) => {
          if (
            item === undefined ||
            typeof item === "function" ||
            typeof item === "symbol" ||
            typeof item === "bigint"
          ) {
            throw new TypeError(
              `Canonical JSON rejects unsupported value at ${rawKey}.`
            );
          }
          const key = rawKey.normalize("NFC");
          if (normalizedKeys.has(key)) {
            throw new TypeError(
              `Canonical JSON rejects duplicate normalized object key ${key}.`
            );
          }
          normalizedKeys.add(key);
          return [key, item] as const;
        }
      );
      entries.sort(([left], [right]) => compareUtf16(left, right));
      const result = `{${entries
        .map(([key, item]) => `${JSON.stringify(key)}:${serialize(item)}`)
        .join(",")}}`;
      seen.delete(entry);
      return result;
    }
    throw new TypeError(`Canonical JSON rejects ${typeof entry} values.`);
  };
  return serialize(value);
}

type GeneratedJsonSchema = boolean | Readonly<Record<string, any>>;
function isSchemaObject(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}
function schemaDeepEqual(left: unknown, right: unknown): boolean {
  if (left === right) return true;
  if (Array.isArray(left) && Array.isArray(right)) {
    return (
      left.length === right.length &&
      left.every((entry, index) => schemaDeepEqual(entry, right[index]))
    );
  }
  if (isSchemaObject(left) && isSchemaObject(right)) {
    const leftKeys = Object.keys(left);
    const rightKeys = Object.keys(right);
    if (leftKeys.length !== rightKeys.length) return false;
    return leftKeys.every(
      (key) =>
        Object.hasOwn(right, key) &&
        schemaDeepEqual((left as Record<string, unknown>)[key], (right as Record<string, unknown>)[key])
    );
  }
  return false;
}
function matchesSchemaType(value: unknown, expected: string): boolean {
  switch (expected) {
    case "null":
      return value === null;
    case "boolean":
      return typeof value === "boolean";
    case "string":
      return typeof value === "string";
    case "number":
      return typeof value === "number" && Number.isFinite(value);
    case "integer":
      return (
        typeof value === "number" &&
        Number.isFinite(value) &&
        Number.isInteger(value)
      );
    case "array":
      return Array.isArray(value);
    case "object":
      return isSchemaObject(value);
    default:
      return false;
  }
}
function isRfc3339DateTime(value: string): boolean {
  const match =
    /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.\d+)?(?:Z|([+-])(\d{2}):(\d{2}))$/.exec(
      value
    );
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const hour = Number(match[4]);
  const minute = Number(match[5]);
  const second = Number(match[6]);
  const offsetHour = match[8] ? Number(match[8]) : 0;
  const offsetMinute = match[9] ? Number(match[9]) : 0;
  const leapYear = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
  const daysInMonth = [
    31,
    leapYear ? 29 : 28,
    31,
    30,
    31,
    30,
    31,
    31,
    30,
    31,
    30,
    31
  ];
  return (
    month >= 1 &&
    month <= 12 &&
    day >= 1 &&
    day <= daysInMonth[month - 1] &&
    hour <= 23 &&
    minute <= 59 &&
    second <= 59 &&
    offsetHour <= 23 &&
    offsetMinute <= 59
  );
}
function validateGeneratedSchema(schema: GeneratedJsonSchema, value: unknown, path: string, schemaRegistry: Readonly<Record<string, GeneratedJsonSchema>>, errors: string[]): void {
  if (schema === true) return;
  if (schema === false) {
    errors.push(`${path}: rejected by a false Schema.`);
    return;
  }
  if (typeof schema.$ref === "string") {
    const referenced = schemaRegistry[schema.$ref];
    if (referenced === undefined) {
      errors.push(`${path}: unresolved local Schema reference ${schema.$ref}.`);
    } else {
      validateGeneratedSchema(referenced, value, path, schemaRegistry, errors);
    }
  }
  if (Object.hasOwn(schema, "const") && !schemaDeepEqual(value, schema.const)) {
    errors.push(`${path}: value does not match const.`);
  }
  if (
    Array.isArray(schema.enum) &&
    !schema.enum.some((entry) => schemaDeepEqual(value, entry))
  ) {
    errors.push(`${path}: value is not in enum.`);
  }
  if (schema.type !== undefined) {
    const expectedTypes = Array.isArray(schema.type)
      ? schema.type
      : [schema.type];
    if (
      !expectedTypes.some(
        (expected) => typeof expected === "string" && matchesSchemaType(value, expected)
      )
    ) {
      errors.push(`${path}: expected type ${expectedTypes.join("|")}.`);
      return;
    }
  }
  if (Array.isArray(schema.allOf)) {
    for (const branch of schema.allOf) {
      validateGeneratedSchema((branch as GeneratedJsonSchema), value, path, schemaRegistry, errors);
    }
  }
  if (Array.isArray(schema.oneOf)) {
    let matchedBranches = 0;
    for (const branch of schema.oneOf) {
      const branchErrors: string[] = [];
      validateGeneratedSchema((branch as GeneratedJsonSchema), value, path, schemaRegistry, branchErrors);
      if (branchErrors.length === 0) matchedBranches += 1;
    }
    if (matchedBranches !== 1) {
      errors.push(`${path}: expected exactly one oneOf branch, matched ${matchedBranches}.`);
    }
  }
  if (schema.if !== undefined) {
    const conditionErrors: string[] = [];
    validateGeneratedSchema(
      (schema.if as GeneratedJsonSchema),
      value,
      path,
      schemaRegistry,
      conditionErrors
    );
    const selected =
      conditionErrors.length === 0 ? schema.then : schema.else;
    if (selected !== undefined) {
      validateGeneratedSchema(
        (selected as GeneratedJsonSchema),
        value,
        path,
        schemaRegistry,
        errors
      );
    }
  }
  if (isSchemaObject(value)) {
    const objectValue = (value as Record<string, unknown>);
    const properties = isSchemaObject(schema.properties)
      ? schema.properties
      : {};
    if (Array.isArray(schema.required)) {
      for (const key of schema.required) {
        if (typeof key === "string" && !Object.hasOwn(objectValue, key)) {
          errors.push(`${path}: missing required property ${key}.`);
        }
      }
    }
    for (const [key, propertySchema] of Object.entries(properties)) {
      if (Object.hasOwn(objectValue, key)) {
        validateGeneratedSchema(
          (propertySchema as GeneratedJsonSchema),
          objectValue[key],
          `${path}.${key}`,
          schemaRegistry,
          errors
        );
      }
    }
    for (const [key, entry] of Object.entries(objectValue)) {
      if (Object.hasOwn(properties, key)) continue;
      if (schema.additionalProperties === false) {
        errors.push(`${path}: additional property ${key} is not allowed.`);
      } else if (
        schema.additionalProperties === true ||
        isSchemaObject(schema.additionalProperties)
      ) {
        validateGeneratedSchema(
          (schema.additionalProperties as GeneratedJsonSchema),
          entry,
          `${path}.${key}`,
          schemaRegistry,
          errors
        );
      }
    }
  }
  if (Array.isArray(value)) {
    if (typeof schema.minItems === "number" && value.length < schema.minItems) {
      errors.push(`${path}: array is shorter than minItems ${schema.minItems}.`);
    }
    if (typeof schema.maxItems === "number" && value.length > schema.maxItems) {
      errors.push(`${path}: array is longer than maxItems ${schema.maxItems}.`);
    }
    if (schema.uniqueItems === true) {
      for (let left = 0; left < value.length; left += 1) {
        for (let right = left + 1; right < value.length; right += 1) {
          if (schemaDeepEqual(value[left], value[right])) {
            errors.push(`${path}: array items ${left} and ${right} are not unique.`);
          }
        }
      }
    }
    if (schema.items !== undefined) {
      for (let index = 0; index < value.length; index += 1) {
        validateGeneratedSchema(
          (schema.items as GeneratedJsonSchema),
          value[index],
          `${path}[${index}]`,
          schemaRegistry,
          errors
        );
      }
    }
  }
  if (typeof value === "string") {
    if (
      typeof schema.minLength === "number" &&
      Array.from(value).length < schema.minLength
    ) {
      errors.push(`${path}: string is shorter than minLength ${schema.minLength}.`);
    }
    if (typeof schema.pattern === "string") {
      try {
        if (!new RegExp(schema.pattern).test(value)) {
          errors.push(`${path}: string does not match pattern ${schema.pattern}.`);
        }
      } catch {
        errors.push(`${path}: Schema pattern ${schema.pattern} is invalid.`);
      }
    }
    if (schema.format === "date-time" && !isRfc3339DateTime(value)) {
      errors.push(`${path}: string is not an RFC 3339 date-time.`);
    }
  }
  if (typeof value === "number" && Number.isFinite(value)) {
    if (typeof schema.minimum === "number" && value < schema.minimum) {
      errors.push(`${path}: number is below minimum ${schema.minimum}.`);
    }
    if (typeof schema.maximum === "number" && value > schema.maximum) {
      errors.push(`${path}: number is above maximum ${schema.maximum}.`);
    }
  }
}
export function validateContract(schemaId: string, value: unknown): readonly string[] {
  const schemaRegistry: Readonly<Record<string, GeneratedJsonSchema>> = (CONTRACT_SCHEMAS as unknown as Readonly<Record<string, GeneratedJsonSchema>>);
  const schema = schemaRegistry[schemaId];
  if (schema === undefined) {
    return [`Unknown generated Schema ${schemaId}.`];
  }
  const errors: string[] = [];
  validateGeneratedSchema(schema, value, "$", schemaRegistry, errors);
  return errors;
}

export const ActorTypeValues = ["HUMAN","AI","SYSTEM","ADOBE"] as const;
export type ActorType = (typeof ActorTypeValues)[number];

export const AnnotationAnchorStateValues = ["VALID","REBASED","STALE","AMBIGUOUS","ORPHANED","PROJECT_DRIFT"] as const;
export type AnnotationAnchorState = (typeof AnnotationAnchorStateValues)[number];

export const CapabilityMaturityValues = ["MOCKED","CONTRACT_DEFINED","TECHNICALLY_VERIFIED","DISABLED"] as const;
export type CapabilityMaturity = (typeof CapabilityMaturityValues)[number];

export const CloudDataLevelValues = ["DISABLED","TEXT_METADATA","SELECTED_FRAMES","SELECTED_MEDIA_CLIPS"] as const;
export type CloudDataLevel = (typeof CloudDataLevelValues)[number];

export const ExecutionModeValues = ["READ_ONLY_PLAN","ASK_BEFORE_EXECUTE","FULL_ACCESS"] as const;
export type ExecutionMode = (typeof ExecutionModeValues)[number];

export const PatchStateValues = ["OPEN","DIAGNOSED","PATCH_PROPOSED","APPROVED","APPLIED","VERIFIED","REOPENED","REJECTED","STALE","AMBIGUOUS","RECOVERY_REQUIRED","PROJECT_DRIFT"] as const;
export type PatchState = (typeof PatchStateValues)[number];

export const PermissionDecisionValues = ["ALLOW","PLAN_ONLY","ASK","DENY"] as const;
export type PermissionDecision = (typeof PermissionDecisionValues)[number];

export const UiStateValues = ["READY","LOADING","EMPTY","FAILED","OFFLINE","PERMISSION_REQUIRED","DEGRADED","PARTIAL","RECOVERING"] as const;
export type UiState = (typeof UiStateValues)[number];

export const UndoStatusValues = ["COMPENSATION_AVAILABLE","COMPENSATION_REQUIRED","EXPIRED","NOT_APPLICABLE","RECOVERY_IN_PROGRESS","REQUIRES_REVIEW"] as const;
export type UndoStatus = (typeof UndoStatusValues)[number];

// Runtime validators consume the complete generated Draft 2020-12 Schema AST.
export type GateDFreezeChecklist = { readonly schemaVersion: "gate-d-freeze-checklist/0.1"; readonly contractSchemaVersion: "0.1.0-candidate.1"; readonly lifecycle: "PRE_FREEZE" | "FROZEN"; readonly frozen: boolean; readonly gateDPassed: boolean; readonly readinessStatus: "NOT_READY" | "READY"; readonly candidateBaseline: { readonly path: "contracts/baselines/m0a09-candidate-baseline.json"; readonly baselineDigest: string; readonly sourceDigest: string; }; readonly gateCReview: { readonly status: "PENDING" | "ACCEPTED"; readonly evidencePaths: ReadonlyArray<string>; readonly approver: string | null; readonly reviewedAt: string | null; }; readonly checks: ReadonlyArray<{ readonly id: "D1" | "D2" | "D3" | "D4" | "D5" | "D6" | "D7" | "D8" | "D9" | "D10"; readonly status: "PASSED" | "ABSENCE_VERIFIED" | "PARTIAL" | "PENDING" | "FAILED"; readonly blocker: boolean; readonly evidencePaths: ReadonlyArray<string>; readonly detail: string; }>; readonly formalGateDReview: { readonly status: "PENDING" | "ACCEPTED"; readonly evidencePaths: ReadonlyArray<string>; readonly approver: string | null; readonly reviewedAt: string | null; }; readonly approval: { readonly approver: string | null; readonly reviewedAt: string | null; }; };

export type MockCapabilityCatalog = { readonly schemaVersion: "0.1.0-candidate.1"; readonly lifecycle: "PRE_FREEZE"; readonly frozen: false; readonly tier2CapabilityIdsFrozen: false; readonly adobeSupportClaimsAllowed: false; readonly descriptors: ReadonlyArray<{ readonly capabilityId: string; readonly labelKey: string; readonly maturity: "MOCKED" | "CONTRACT_DEFINED"; readonly availability: "AVAILABLE"; readonly disabledReasonCode: string | null; readonly degradationFlags: ReadonlyArray<string>; readonly requiredPermissionAction: string; readonly supportsPreview: boolean; readonly executionMode: string; readonly fallbackArtifactTypes: ReadonlyArray<string>; readonly source: Readonly<Record<string, unknown>>; readonly adobeCapability: false; }>; };

export type Actor = { readonly type: "HUMAN" | "AI" | "SYSTEM" | "ADOBE"; readonly id: string; };

export type EvidenceReference = { readonly evidenceId: string; readonly kind: "FRAME" | "VIDEO" | "AUDIO" | "OVERLAY" | "STRUCTURE" | "TRANSCRIPT" | "SOURCE_MEDIA"; readonly snapshotId: string; readonly projectFingerprint: string; readonly assetId: string | null; readonly hostObjectId: string; readonly rangeUs: { readonly startUs: number; readonly endUs: number; }; readonly revisionId: string; readonly sha256: string; };

export type SourceRevision = { readonly sourceRevisionId: string; readonly snapshotId: string; readonly projectFingerprint: string; readonly capturedAt: string; };

export type ObjectVersion = string;

export type ContextPackage = { readonly packageId: string; readonly schemaVersion: "context-package/0.1"; readonly compilerVersion: string; readonly snapshotId: string; readonly projectFingerprint: string; readonly rootDeliverableId: string | null; readonly rootDeliverableMissingReason: null | "ROOT_DELIVERABLE_NOT_SELECTED" | "ROOT_DELIVERABLE_AMBIGUOUS" | "ROOT_MAPPING_UNAVAILABLE"; readonly hostObjectId: string; readonly intentContractRef: { readonly intentContractId: string; readonly version: number; }; readonly temporalLocus: TemporalLocus; readonly worldDigest: string; readonly canonicalRefs: ReadonlyArray<string>; readonly projections: ReadonlyArray<ContextProjection>; readonly omissions: ReadonlyArray<{ readonly kind: string; readonly reasonCode: string; readonly queryCapability: string | null; }>; readonly openAnnotationRefs: ReadonlyArray<string>; readonly unknowns: ReadonlyArray<{ readonly code: string; readonly scope: string; readonly detail: string; }>; readonly degradationFlags: ReadonlyArray<string>; readonly queryCapabilities: ReadonlyArray<string>; readonly integrity: { readonly canonicalDigest: string; readonly projectionManifestDigest: string; readonly status: "VALID" | "PROJECT_DRIFT"; readonly comparisonManifestRef: string | null; }; };

export type ContextProjection = { readonly projectionId: string; readonly kind: "TEXT_SUMMARY" | "CANONICAL_GRAPH" | "TABLE" | "FRAME" | "OVERLAY" | "VIDEO" | "AUDIO" | "CONTACT_SHEET"; readonly packageId: string; readonly snapshotId: string; readonly projectFingerprint: string; readonly rootDeliverableId: string | null; readonly rootDeliverableMissingReason: null | "ROOT_DELIVERABLE_NOT_SELECTED" | "ROOT_DELIVERABLE_AMBIGUOUS" | "ROOT_MAPPING_UNAVAILABLE"; readonly hostObjectId: string; readonly hostTimeRangeUs: { readonly startUs: number; readonly endUs: number; }; readonly sourceEvidenceIds: ReadonlyArray<string>; readonly generatorVersion: string; readonly sha256: string; readonly canonicalDigest: string; };

export type TemporalLocus = { readonly rootDeliverableId: string | null; readonly rootDeliverableMissingReason: null | "ROOT_DELIVERABLE_NOT_SELECTED" | "ROOT_DELIVERABLE_AMBIGUOUS" | "ROOT_MAPPING_UNAVAILABLE"; readonly hostObjectId: string; readonly hostTime: { readonly internalUs: number; readonly source: { readonly pts: string; readonly timebase: string; } | { readonly pts: string; readonly timebase: string; }; }; readonly normalizedProgress: { readonly rootDeliverable: number | null; readonly hostObject: number; readonly scene: number | null; readonly shot: number | null; }; readonly hierarchy: ReadonlyArray<{ readonly type: "DELIVERABLE" | "SEQUENCE" | "SCENE" | "SHOT" | "CLIP" | "COMP" | "PRECOMP" | "LAYER"; readonly id: string; }>; readonly semanticPosition: { readonly storyBeat: string | null; readonly editorialFunction: string | null; readonly motionPhase: string | null; }; readonly eventDeltasUs: { readonly previousCut: number | null; readonly nextCut: number | null; readonly nextDialogueWord: number | null; readonly nearestMusicBeat: number | null; }; readonly neighborhoodRefs: { readonly micro: string | null; readonly local: string | null; readonly scene: string | null; readonly global: string | null; }; };

export type WorldSnapshotReference = { readonly snapshotId: string; readonly projectFingerprint: string; readonly hostObjectId: string; readonly captureEpoch: number; };

export type ErrorCatalog = { readonly schemaVersion: "0.1.0-candidate.1"; readonly lifecycle: "PRE_FREEZE"; readonly frozen: false; readonly entries: ReadonlyArray<{ readonly code: string; readonly entryStatus: "DESIGN_BASELINE" | "CANDIDATE_PLACEHOLDER"; readonly messageKey: string; readonly category: string; readonly retryable: boolean; readonly userAction: string; readonly sensitiveDetailsAllowed: boolean; }>; };

export type FixtureCatalog = { readonly schemaVersion: "0.1.0-candidate.1"; readonly lifecycle: "PRE_FREEZE"; readonly frozen: false; readonly sourceDesign: "docs/fixtures/catalog.json"; readonly scenarios: ReadonlyArray<{ readonly scenarioId: string; readonly kind: "HAPPY_PATH" | "NON_HAPPY_PATH"; readonly primaryState: string; readonly views: ReadonlyArray<string>; readonly entityDomains: ReadonlyArray<string>; readonly fixtureFiles: ReadonlyArray<string>; }>; readonly uiStateCoverage: Readonly<Record<string, unknown>>; readonly coverageSummary: { readonly scenarioCount: number; readonly nonHappyScenarioCount: number; readonly fixtureFileCount: number; readonly applicableCells: number; readonly coveredCells: number; readonly coveragePercent: number; readonly entityDomainCount: number; }; };

export type FixtureScenario = { readonly scenarioId: string; readonly schemaVersion: "0.1.0-candidate.1"; readonly description: string; readonly inputCommands: ReadonlyArray<"AddSearchResultsToPlan" | "ApprovePatch" | "ApproveGrant" | "ApprovePlan" | "CancelTask" | "CompileContextPackage" | "ConfirmAnnotationRebase" | "CreateAnnotation" | "CreateIntentContract" | "CreateReviewSession" | "DenyGrant" | "DiagnoseAnnotation" | "ExecutePlan" | "ImportFolder" | "MergeIdentityClusters" | "OpenProject" | "RefreshContextPackage" | "RefreshAssetIndex" | "ReopenAnnotation" | "RequestGrant" | "RequestAnnotationRebase" | "RequestTranscript" | "RequestUndo" | "ResolveConflict" | "ReviseIntentContract" | "ResumeRecovery" | "RetryTask" | "ReviewIdentityCandidate" | "ReviewNgCandidate" | "RunSearch" | "SelectRootDeliverable" | "SubmitPlan" | "UpdateAnnotation" | "UpdateCloudDataLevel">; readonly initialState: Readonly<Record<string, unknown>>; readonly eventSequence: ReadonlyArray<"ASSET_DISCOVERED" | "ASSET_MARKED_OFFLINE" | "ASSET_REJECTED" | "ANNOTATION_CREATED" | "ANNOTATION_REBASED" | "ANNOTATION_REOPENED" | "CAPABILITY_SNAPSHOT_UPDATED" | "CONTEXT_PACKAGE_COMPILED" | "CONTEXT_PACKAGE_INVALIDATED" | "DEGRADATION_CHANGED" | "GRANT_CREATED" | "IDENTITY_CONFLICT_DETECTED" | "INTENT_CONTRACT_CREATED" | "PATCH_APPLIED" | "PATCH_PROPOSED" | "PATCH_VERIFIED" | "PERMISSION_DECIDED" | "PLAN_APPROVED" | "PLAN_CREATED" | "PLAN_VALIDATED" | "PROJECT_DRIFT_DETECTED" | "PROJECT_OPEN_REQUESTED" | "PROPOSAL_CREATED" | "ROOT_DELIVERABLE_SELECTED" | "SEARCH_COMPLETED" | "SEARCH_FAILED" | "SEARCH_REQUESTED" | "TASK_CANCEL_REQUESTED" | "TASK_PARTIAL" | "TASK_QUEUED" | "TASK_RECOVERY_REQUIRED" | "TASK_RECOVERY_STARTED" | "TASK_STARTED" | "TASK_SUCCEEDED" | "UNDO_REJECTED" | "UNDO_REQUESTED">; readonly finalViewModels: ReadonlyArray<"AssetInspectorView" | "AssetLibraryView" | "AuditLogView" | "CapabilitySummaryView" | "ContextInspectorView" | "ExecutionTaskListView" | "ExecutionTaskView" | "IdentityWorkspaceView" | "PermissionRequestView" | "PlanDetailView" | "ProjectSummaryView" | "QualityCandidateListView" | "ReviewQueueView" | "ReviewWorkspaceView" | "SearchResultsView" | "SettingsDiagnosticsView">; readonly errors: ReadonlyArray<"ADOBE.PREMIERE.PROJECT_DRIFT" | "ADOBE.PREMIERE.UNMAPPED" | "ASSET.FILE.OFFLINE" | "ASSET.FORMAT.UNSUPPORTED" | "AUDIT.UNDO.EXPIRED" | "CONTEXT.PACKAGE.PROJECT_DRIFT" | "CONTEXT.PROJECTION.HASH_MISMATCH" | "CONTEXT.ROOT.UNKNOWN" | "IDENTITY.MATCH.CONFLICT" | "POLICY.CLOUD.BLOCKED" | "POLICY.EXECUTION.APPROVAL_REQUIRED" | "REVIEW.ANNOTATION.AMBIGUOUS" | "REVIEW.ANNOTATION.ORPHANED" | "REVIEW.PATCH.VERIFICATION_FAILED" | "SEARCH.INDEX.UNMAPPED" | "TASK.EXECUTION.PARTIAL" | "TASK.RECOVERY.REQUIRED">; readonly permissionDecisions: ReadonlyArray<"ALLOW" | "PLAN_ONLY" | "ASK" | "DENY">; readonly auditEntries: ReadonlyArray<"ASSET_DISCOVERED" | "ASSET_MARKED_OFFLINE" | "ASSET_REJECTED" | "ANNOTATION_CREATED" | "ANNOTATION_REBASED" | "ANNOTATION_REOPENED" | "CAPABILITY_SNAPSHOT_UPDATED" | "CONTEXT_PACKAGE_COMPILED" | "CONTEXT_PACKAGE_INVALIDATED" | "DEGRADATION_CHANGED" | "GRANT_CREATED" | "IDENTITY_CONFLICT_DETECTED" | "INTENT_CONTRACT_CREATED" | "PATCH_APPLIED" | "PATCH_PROPOSED" | "PATCH_VERIFIED" | "PERMISSION_DECIDED" | "PLAN_APPROVED" | "PLAN_CREATED" | "PLAN_VALIDATED" | "PROJECT_DRIFT_DETECTED" | "PROJECT_OPEN_REQUESTED" | "PROPOSAL_CREATED" | "ROOT_DELIVERABLE_SELECTED" | "SEARCH_COMPLETED" | "SEARCH_FAILED" | "SEARCH_REQUESTED" | "TASK_CANCEL_REQUESTED" | "TASK_PARTIAL" | "TASK_QUEUED" | "TASK_RECOVERY_REQUIRED" | "TASK_RECOVERY_STARTED" | "TASK_STARTED" | "TASK_SUCCEEDED" | "UNDO_REJECTED" | "UNDO_REQUESTED">; readonly undoOutcome: { readonly status: "COMPENSATION_AVAILABLE" | "COMPENSATION_REQUIRED" | "EXPIRED" | "NOT_APPLICABLE" | "RECOVERY_IN_PROGRESS" | "REQUIRES_REVIEW"; readonly reasonCode: string | null; }; };

export type IntentContract = { readonly intentContractId: string; readonly schemaVersion: "intent-contract/0.1"; readonly projectId: string; readonly version: number; readonly status: "CANDIDATE" | "CONFIRMED" | "REVISED" | "SUPERSEDED"; readonly projectPurpose: string; readonly audience: ReadonlyArray<string>; readonly deliveryPlatform: string | null; readonly deliverySpecs: Readonly<Record<string, unknown>>; readonly message: string; readonly desiredAudienceResponse: string | null; readonly styleRefs: ReadonlyArray<string>; readonly pacing: string | null; readonly brandConstraints: ReadonlyArray<string>; readonly forbiddenChanges: ReadonlyArray<string>; readonly editableScope: ReadonlyArray<string>; readonly acceptanceCriteria: ReadonlyArray<string>; readonly unknownFields: ReadonlyArray<"deliveryPlatform" | "deliverySpecs" | "desiredAudienceResponse" | "styleRefs" | "pacing" | "brandConstraints">; readonly createdBy: Actor; readonly createdAt: string; readonly updatedAt: string; };

export type PolicyMatrix = { readonly schemaVersion: "0.1.0-candidate.1"; readonly lifecycle: "PRE_FREEZE"; readonly frozen: false; readonly precedence: readonly ["DENY", "ASK", "PLAN_ONLY", "ALLOW"]; readonly executionModes: Readonly<Record<string, unknown>>; readonly cloudLevels: Readonly<Record<string, unknown>>; readonly contextRules: ReadonlyArray<unknown>; };

export type AnnotationAnchor = { readonly anchorState: "VALID" | "REBASED" | "STALE" | "AMBIGUOUS" | "ORPHANED" | "PROJECT_DRIFT"; readonly snapshotId: string; readonly projectFingerprint: string; readonly rootDeliverableId: string | null; readonly rootDeliverableMissingReason: null | "ROOT_DELIVERABLE_NOT_SELECTED" | "ROOT_DELIVERABLE_AMBIGUOUS" | "ROOT_MAPPING_UNAVAILABLE"; readonly hostObjectId: string; readonly hostNativeRange: { readonly unit: "HOST_NATIVE" | "SECONDS"; readonly start: string; readonly end: string; }; readonly internalRangeUs: { readonly startUs: number; readonly endUs: number; }; readonly sourceTime: { readonly pts: string; readonly timebase: string; } | { readonly pts: string; readonly timebase: string; }; readonly objectRefs: ReadonlyArray<{ readonly kind: "PROJECT" | "DELIVERABLE" | "SEQUENCE" | "TRACK" | "TRACK_ITEM" | "COMP" | "LAYER" | "PROPERTY" | "EVIDENCE"; readonly id: string; }>; readonly geometry: null | { readonly kind: "POINT" | "RECT" | "PATH"; readonly points: ReadonlyArray<{ readonly x: number; readonly y: number; }>; }; readonly evidenceDimensions: null | { readonly width: number; readonly height: number; }; readonly evidenceHashes: { readonly before: ReadonlyArray<string>; readonly at: ReadonlyArray<string>; readonly after: ReadonlyArray<string>; }; readonly objectCandidates: ReadonlyArray<{ readonly objectRef: string; readonly confidence: number; readonly provenance: "HOST_ID" | "VERSIONED_PATH" | "TIME_MAPPING" | "STRUCTURE_NEIGHBORHOOD" | "EVIDENCE_MATCH" | "MODEL_CANDIDATE"; }>; readonly relationRefs: ReadonlyArray<string>; readonly confidence: number; };

export type AnnotationRebase = { readonly rebaseId: string; readonly schemaVersion: "annotation-rebase/0.1"; readonly annotationId: string; readonly oldAnchor: AnnotationAnchor; readonly newAnchor: AnnotationAnchor; readonly oldSnapshotId: string; readonly newSnapshotId: string; readonly matchingSignals: ReadonlyArray<"HOST_ID" | "VERSIONED_PATH" | "TIME_MAPPING" | "STRUCTURE_NEIGHBORHOOD" | "EVIDENCE_MATCH" | "MODEL_CANDIDATE">; readonly rejectedCandidates: ReadonlyArray<string>; readonly confidence: number; readonly actor: Actor; readonly decidedAt: string; };

export type Annotation = { readonly annotationId: string; readonly schemaVersion: "annotation/0.1"; readonly reviewSessionId: string; readonly author: Actor; readonly kind: "FRAME_POINT" | "FRAME_RECT" | "FRAME_PATH" | "TIME_RANGE" | "CUT_BOUNDARY" | "SHOT_RELATION" | "JL_CUT" | "OBJECT_MOTION" | "SPATIAL_RELATION" | "STORY_BEAT" | "AUDIO_EVENT"; readonly severity: "MINOR" | "MAJOR" | "CRITICAL"; readonly status: "OPEN" | "RESOLVED" | "REOPENED"; readonly message: string; readonly expectedOutcome: string; readonly anchor: AnnotationAnchor; readonly relation: null | { readonly subjectRef: string; readonly predicate: string; readonly objectRef: string; readonly value: number | string | null; readonly unit: string | null; }; readonly evidenceRefs: ReadonlyArray<string>; readonly createdAt: string; readonly updatedAt: string; };

export type Patch = { readonly patchId: string; readonly schemaVersion: "patch/0.1"; readonly reviewSessionId: string; readonly annotationRefs: ReadonlyArray<string>; readonly status: "OPEN" | "DIAGNOSED" | "PATCH_PROPOSED" | "APPROVED" | "APPLIED" | "VERIFIED" | "REOPENED" | "REJECTED" | "STALE" | "AMBIGUOUS" | "RECOVERY_REQUIRED" | "PROJECT_DRIFT"; readonly baseSnapshotId: string; readonly baseProjectFingerprint: string; readonly contextPackageRef: string; readonly planHash: string; readonly targetRefs: ReadonlyArray<string>; readonly proposalDiff: { readonly summary: string; readonly sideEffects: ReadonlyArray<string>; readonly unknowns: ReadonlyArray<string>; }; readonly approval: null | { readonly actor: Actor; readonly planHash: string; readonly approvedAt: string; }; readonly application: null | { readonly adapterReportedSuccess: boolean; readonly appliedAt: string; readonly resultSnapshotId: string; readonly resultProjectFingerprint: string; }; readonly verification: null | { readonly observationRef: string; readonly snapshotId: string; readonly projectFingerprint: string; readonly evidenceRefs: ReadonlyArray<string>; readonly diffSatisfied: boolean; readonly expectedOutcomeSatisfied: boolean; readonly protectedConstraintsSatisfied: boolean; readonly unresolvedUnknowns: ReadonlyArray<string>; readonly temporaryResourcesReleased: boolean; readonly verifiedAt: string; }; readonly createdAt: string; readonly updatedAt: string; };

export type ReviewSession = { readonly reviewSessionId: string; readonly schemaVersion: "review-session/0.1"; readonly status: "OPEN" | "STALE" | "COMPLETED"; readonly intentContractRef: { readonly intentContractId: string; readonly version: number; }; readonly contextPackageRef: string; readonly snapshotId: string; readonly projectFingerprint: string; readonly rootDeliverableId: string | null; readonly rootDeliverableMissingReason: null | "ROOT_DELIVERABLE_NOT_SELECTED" | "ROOT_DELIVERABLE_AMBIGUOUS" | "ROOT_MAPPING_UNAVAILABLE"; readonly reviewScope: { readonly kind: "PROJECT" | "DELIVERABLE" | "SCENE" | "SHOT" | "HOST_RANGE"; readonly targetRefs: ReadonlyArray<string>; readonly rangeUs: null | { readonly startUs: number; readonly endUs: number; }; }; readonly beforePlanRef: string | null; readonly beforeExecutionRef: string | null; readonly beforeEvidenceRefs: ReadonlyArray<string>; readonly openAnnotationRefs: ReadonlyArray<string>; readonly resolvedAnnotationRefs: ReadonlyArray<string>; readonly reopenedAnnotationRefs: ReadonlyArray<string>; readonly createdAt: string; readonly updatedAt: string; };

export interface ContractTypeBySchemaId {
  readonly "https://shadowstudio.local/contracts/schemas/baseline/gate-d-freeze-checklist.schema.json": GateDFreezeChecklist;
  readonly "https://shadowstudio.local/contracts/schemas/capability/capability-catalog.schema.json": MockCapabilityCatalog;
  readonly "https://shadowstudio.local/contracts/schemas/common/actor.schema.json": Actor;
  readonly "https://shadowstudio.local/contracts/schemas/common/evidence-ref.schema.json": EvidenceReference;
  readonly "https://shadowstudio.local/contracts/schemas/common/source-revision.schema.json": SourceRevision;
  readonly "https://shadowstudio.local/contracts/schemas/common/version.schema.json": ObjectVersion;
  readonly "https://shadowstudio.local/contracts/schemas/context/context-package.schema.json": ContextPackage;
  readonly "https://shadowstudio.local/contracts/schemas/context/context-projection.schema.json": ContextProjection;
  readonly "https://shadowstudio.local/contracts/schemas/context/temporal-locus.schema.json": TemporalLocus;
  readonly "https://shadowstudio.local/contracts/schemas/context/world-snapshot-ref.schema.json": WorldSnapshotReference;
  readonly "https://shadowstudio.local/contracts/schemas/error/error-catalog.schema.json": ErrorCatalog;
  readonly "https://shadowstudio.local/contracts/schemas/fixture/fixture-catalog.schema.json": FixtureCatalog;
  readonly "https://shadowstudio.local/contracts/schemas/fixture/fixture-scenario.schema.json": FixtureScenario;
  readonly "https://shadowstudio.local/contracts/schemas/intent/intent-contract.schema.json": IntentContract;
  readonly "https://shadowstudio.local/contracts/schemas/policy/policy-matrix.schema.json": PolicyMatrix;
  readonly "https://shadowstudio.local/contracts/schemas/review/annotation-anchor.schema.json": AnnotationAnchor;
  readonly "https://shadowstudio.local/contracts/schemas/review/annotation-rebase.schema.json": AnnotationRebase;
  readonly "https://shadowstudio.local/contracts/schemas/review/annotation.schema.json": Annotation;
  readonly "https://shadowstudio.local/contracts/schemas/review/patch.schema.json": Patch;
  readonly "https://shadowstudio.local/contracts/schemas/review/review-session.schema.json": ReviewSession;
}
