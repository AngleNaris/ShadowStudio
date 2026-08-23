import { invoke, isTauri } from '@tauri-apps/api/core';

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

export interface ShadowStudioHostBridge {
  projection: {
    read(): Promise<unknown>;
  };
  assets: {
    refresh(request?: AssetRefreshRequest): Promise<unknown>;
    propose(request: OrganizationProposalRequest): Promise<unknown>;
    confirm(request: OrganizationConfirmationRequest): Promise<unknown>;
  };
}

declare global {
  interface Window {
    shadowStudio?: {
      projection?: ShadowStudioHostBridge['projection'];
      assets?: ShadowStudioHostBridge['assets'];
    };
  }
}

export function installTauriHostBridge() {
  if (!isTauri() || window.shadowStudio) return;
  window.shadowStudio = {
    projection: {
      read: () => invoke('projection_read'),
    },
    assets: {
      refresh: (request: AssetRefreshRequest = {}) =>
        invoke('asset_source_refresh', {
          limit: request.limit ?? 10_000,
        }),
      propose: (request: OrganizationProposalRequest) =>
        invoke('asset_organization_propose', {
          query: request.query,
          limit: request.limit ?? 200,
        }),
      confirm: (request: OrganizationConfirmationRequest) =>
        invoke('asset_organization_confirm', {
          proposalId: request.proposalId,
          approvalId: request.approvalId,
          approverId: request.approverId,
        }),
    },
  };
}
