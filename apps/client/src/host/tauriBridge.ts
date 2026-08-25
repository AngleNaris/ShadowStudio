export interface AssetRefreshRequest {
  limit?: number;
}

export interface AssetSearchRequest {
  query: string;
  assetKinds?: AssetKindFilter[];
  availabilities?: AssetAvailabilityFilter[];
  mediaStatuses?: AssetMediaStatusFilter[];
  sort?: AssetSearchSort;
  limit?: number;
}

export type AssetKindFilter =
  | 'VIDEO'
  | 'AUDIO'
  | 'IMAGE'
  | 'DOCUMENT'
  | 'OTHER';
export type AssetAvailabilityFilter = 'ONLINE' | 'OFFLINE';
export type AssetMediaStatusFilter =
  | 'PENDING'
  | 'READY'
  | 'FAILED'
  | 'NOT_APPLICABLE';
export type AssetSearchSort =
  | 'RELEVANCE'
  | 'NAME_ASCENDING'
  | 'DURATION_DESCENDING';
export type AssetSearchMode = 'PROJECTION_SCAN' | 'FTS5' | 'LIKE_FALLBACK';
export type AssetSearchDegradation =
  | 'FTS5_UNAVAILABLE'
  | 'QUERY_NOT_TOKENIZABLE';

export interface AssetThumbnailView {
  mimeType: 'image/webp';
  bytes: number[];
}

export interface FrameEvidenceView {
  probeId: string;
  probeIndex: number;
  timestampUs: number;
  state: string;
  instantHistogramPpm: number;
  instantSsimLossPpm: number;
  cumulativeHistogramPpm: number;
  cumulativeSsimLossPpm: number;
  changeScorePpm: number;
  retained: boolean;
  retentionReason: string;
}

export interface StateTransitionView {
  probeId: string;
  timestampUs: number;
  from: string;
  to: string;
  triggerScorePpm: number;
  thresholdPpm: number;
  sampleRateMillihz: number;
  pipelineVersion: string;
}

export interface ContactSheetFrameView {
  frameId: string;
  probeId: string;
  probeIndex: number;
  timestampUs: number;
  timecode: string;
}

export interface FrameTimeMappingView {
  frameId: string;
  timestampUs: number;
}

export interface SamplingManifestView {
  samplingRunId: string;
  cacheKey: string;
  assetId: string;
  sourceId: string;
  sourceRelativePath: string;
  sourceFileSizeBytes: number;
  sourceModifiedUnixMs: number;
  durationUs: number;
  pipelineVersion: string;
  profile: string;
  mode: string;
  probeIntervalUs: number;
  frameWidth: number;
  frameHeight: number;
  frames: FrameEvidenceView[];
  transitions: StateTransitionView[];
  contactSheetFrames: ContactSheetFrameView[];
  frameTimeMapping: FrameTimeMappingView[];
  contactSheetKey: string;
  contactSheetSha256: string;
  contactSheetWidth: number;
  contactSheetHeight: number;
  degradationFlags: string[];
  cacheHit: boolean;
}

export interface AssetContactSheetView {
  mimeType: 'image/webp';
  bytes: number[];
}

export interface OrganizationProposalRequest {
  query: string;
  assetKinds?: AssetKindFilter[];
  availabilities?: AssetAvailabilityFilter[];
  mediaStatuses?: AssetMediaStatusFilter[];
  sort?: AssetSearchSort;
  limit?: number;
  expectedRevision: number;
  contextDigest: string;
}

export interface OrganizationConfirmationRequest {
  proposalId: string;
  approvalId: string;
  approverId: string;
}

export interface OrganizationCollectionView {
  id: string;
  label: string;
  assetIds: string[];
}

export interface AssetSearchMatchView {
  assetId: string;
  displayName: string;
  reasonCodes: (
    | 'DISPLAY_NAME_FTS'
    | 'DISPLAY_NAME_SUBSTRING_FALLBACK'
    | 'DISPLAY_NAME_SUBSTRING'
    | 'PROJECTION_SCAN'
  )[];
  evidenceRefs: string[];
}

export interface AssetSearchView {
  query: string;
  status: 'MATCHED' | 'EMPTY';
  revision: number;
  contextDigest: string;
  mode: AssetSearchMode;
  degradation: AssetSearchDegradation | null;
  appliedFilters: {
    assetKinds: AssetKindFilter[];
    availabilities: AssetAvailabilityFilter[];
    mediaStatuses: AssetMediaStatusFilter[];
  };
  sort: AssetSearchSort;
  matches: AssetSearchMatchView[];
}

export interface OrganizationProposalView {
  proposalId: string;
  contextDigest: string;
  physicalFileChanges: false;
  requiresApproval: true;
  collections: OrganizationCollectionView[];
}

export interface OrganizationConfirmationView {
  proposalId: string;
  revision: number;
  status: 'CONFIRMED';
}

export type ProviderRuntimeState =
  | 'DETERMINISTIC'
  | 'READY'
  | 'UNCONFIGURED'
  | 'MISCONFIGURED'
  | 'UNAVAILABLE';

export interface ProviderStatusView {
  mode: 'deterministic' | 'openai_compatible';
  state: ProviderRuntimeState;
  providerId: string | null;
  modelId: string | null;
  endpointHost: string | null;
  configured: boolean;
  dataLevel: 'DISABLED' | 'TEXT_METADATA';
  safeErrorCode: string | null;
}

export interface ShadowStudioHostBridge {
  projection: {
    read(): Promise<unknown>;
  };
  assets: {
    refresh(request?: AssetRefreshRequest): Promise<unknown>;
    selectSource(request?: AssetRefreshRequest): Promise<unknown | null>;
    thumbnail?(assetId: string): Promise<AssetThumbnailView>;
    samplingRun?(assetId: string): Promise<SamplingManifestView>;
    contactSheet?(assetId: string): Promise<AssetContactSheetView>;
    search?(request: AssetSearchRequest): Promise<AssetSearchView>;
    propose(
      request: OrganizationProposalRequest,
    ): Promise<OrganizationProposalView>;
    confirm(
      request: OrganizationConfirmationRequest,
    ): Promise<OrganizationConfirmationView>;
  };
  provider: {
    status(): Promise<ProviderStatusView>;
    storeCredential(apiKey: string): Promise<ProviderStatusView>;
    deleteCredential(): Promise<ProviderStatusView>;
  };
}

declare global {
  interface Window {
    __TAURI__?: {
      core?: {
        invoke<T>(command: string, args?: Record<string, unknown>): Promise<T>;
      };
    };
    shadowStudio?: {
      projection?: ShadowStudioHostBridge['projection'];
      assets?: ShadowStudioHostBridge['assets'];
      provider?: ShadowStudioHostBridge['provider'];
    };
  }
}

export function installTauriHostBridge() {
  const invoke = window.__TAURI__?.core?.invoke;
  if (!invoke) return;
  const existing = window.shadowStudio ?? {};
  window.shadowStudio = {
    projection:
      existing.projection ??
      ({
        read: () => invoke('projection_read'),
      } satisfies ShadowStudioHostBridge['projection']),
    assets:
      existing.assets ??
      ({
        refresh: (request: AssetRefreshRequest = {}) =>
          invoke('asset_source_refresh', {
            limit: request.limit ?? 10_000,
          }),
        selectSource: (request: AssetRefreshRequest = {}) =>
          invoke<unknown | null>('asset_source_select_and_refresh', {
            limit: request.limit ?? 10_000,
          }),
        thumbnail: (assetId: string) =>
          invoke<AssetThumbnailView>('asset_thumbnail_read', { assetId }),
        samplingRun: (assetId: string) =>
          invoke<SamplingManifestView>('asset_sampling_run', { assetId }),
        contactSheet: (assetId: string) =>
          invoke<AssetContactSheetView>('asset_contact_sheet_read', { assetId }),
        search: (request: AssetSearchRequest) =>
          invoke<AssetSearchView>('asset_search', {
            query: request.query,
            assetKinds: request.assetKinds ?? [],
            availabilities: request.availabilities ?? [],
            mediaStatuses: request.mediaStatuses ?? [],
            sort: request.sort ?? 'RELEVANCE',
            limit: request.limit ?? 200,
          }),
        propose: (request: OrganizationProposalRequest) =>
          invoke<OrganizationProposalView>('asset_organization_propose', {
            query: request.query,
            assetKinds: request.assetKinds ?? [],
            availabilities: request.availabilities ?? [],
            mediaStatuses: request.mediaStatuses ?? [],
            sort: request.sort ?? 'RELEVANCE',
            limit: request.limit ?? 200,
            expectedRevision: request.expectedRevision,
            contextDigest: request.contextDigest,
          }),
        confirm: (request: OrganizationConfirmationRequest) =>
          invoke<OrganizationConfirmationView>('asset_organization_confirm', {
            proposalId: request.proposalId,
            approvalId: request.approvalId,
            approverId: request.approverId,
          }),
      } satisfies ShadowStudioHostBridge['assets']),
    provider:
      existing.provider ??
      ({
        status: () => invoke<ProviderStatusView>('provider_status'),
        storeCredential: (apiKey: string) =>
          invoke<ProviderStatusView>('provider_credential_store', { apiKey }),
        deleteCredential: () =>
          invoke<ProviderStatusView>('provider_credential_delete'),
      } satisfies ShadowStudioHostBridge['provider']),
  };
}
