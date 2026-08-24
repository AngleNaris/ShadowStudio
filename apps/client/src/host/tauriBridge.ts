export interface AssetRefreshRequest {
  limit?: number;
}

export interface OrganizationProposalRequest {
  query: string;
  limit?: number;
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

export interface ShadowStudioHostBridge {
  projection: {
    read(): Promise<unknown>;
  };
  assets: {
    refresh(request?: AssetRefreshRequest): Promise<unknown>;
    selectSource(request?: AssetRefreshRequest): Promise<unknown | null>;
    propose(
      request: OrganizationProposalRequest,
    ): Promise<OrganizationProposalView>;
    confirm(
      request: OrganizationConfirmationRequest,
    ): Promise<OrganizationConfirmationView>;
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
    };
  }
}

export function installTauriHostBridge() {
  const invoke = window.__TAURI__?.core?.invoke;
  if (!invoke || window.shadowStudio) return;
  window.shadowStudio = {
    projection: {
      read: () => invoke('projection_read'),
    },
    assets: {
      refresh: (request: AssetRefreshRequest = {}) =>
        invoke('asset_source_refresh', {
          limit: request.limit ?? 10_000,
        }),
      selectSource: (request: AssetRefreshRequest = {}) =>
        invoke<unknown | null>('asset_source_select_and_refresh', {
          limit: request.limit ?? 10_000,
        }),
      propose: (request: OrganizationProposalRequest) =>
        invoke<OrganizationProposalView>('asset_organization_propose', {
          query: request.query,
          limit: request.limit ?? 200,
        }),
      confirm: (request: OrganizationConfirmationRequest) =>
        invoke<OrganizationConfirmationView>('asset_organization_confirm', {
          proposalId: request.proposalId,
          approvalId: request.approvalId,
          approverId: request.approverId,
        }),
    },
  };
}
