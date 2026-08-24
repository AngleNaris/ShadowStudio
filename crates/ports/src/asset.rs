use shadowstudio_domain_kernel::{
    ApprovalEvidence, AssetDescriptor, AssetSourceId, ContextDigest, OrganizationProposal,
    ProjectId, ProposalId, Revision, VirtualCollectionId, VirtualCollectionProposal,
};

#[derive(Clone, Debug, Eq, PartialEq)]
pub struct AssetSearchQuery {
    text: String,
    limit: usize,
}

impl AssetSearchQuery {
    pub fn new(text: String, limit: usize) -> Self {
        Self { text, limit }
    }

    pub fn text(&self) -> &str {
        &self.text
    }

    pub const fn limit(&self) -> usize {
        self.limit
    }
}

#[derive(Clone, Debug, Eq, PartialEq)]
pub struct AssetProjectionSlice {
    revision: Revision,
    context_digest: ContextDigest,
    assets: Vec<AssetDescriptor>,
}

impl AssetProjectionSlice {
    pub fn new(
        revision: Revision,
        context_digest: ContextDigest,
        assets: Vec<AssetDescriptor>,
    ) -> Self {
        Self {
            revision,
            context_digest,
            assets,
        }
    }

    pub const fn revision(&self) -> Revision {
        self.revision
    }

    pub fn context_digest(&self) -> &ContextDigest {
        &self.context_digest
    }

    pub fn assets(&self) -> &[AssetDescriptor] {
        &self.assets
    }

    pub fn into_assets(self) -> Vec<AssetDescriptor> {
        self.assets
    }
}

#[derive(Clone, Debug, Eq, PartialEq)]
pub struct AssetContextPackage {
    project_id: ProjectId,
    query: AssetSearchQuery,
    projection_revision: Revision,
    context_digest: ContextDigest,
    assets: Vec<AssetDescriptor>,
}

impl AssetContextPackage {
    pub fn new(
        project_id: ProjectId,
        query: AssetSearchQuery,
        projection_revision: Revision,
        context_digest: ContextDigest,
        assets: Vec<AssetDescriptor>,
    ) -> Self {
        Self {
            project_id,
            query,
            projection_revision,
            context_digest,
            assets,
        }
    }

    pub fn project_id(&self) -> &ProjectId {
        &self.project_id
    }

    pub fn query(&self) -> &AssetSearchQuery {
        &self.query
    }

    pub const fn projection_revision(&self) -> Revision {
        self.projection_revision
    }

    pub fn context_digest(&self) -> &ContextDigest {
        &self.context_digest
    }

    pub fn assets(&self) -> &[AssetDescriptor] {
        &self.assets
    }
}

#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub enum OrganizationProposalStatus {
    Pending,
    Confirmed,
}

#[derive(Clone, Debug, Eq, PartialEq)]
pub struct OrganizationProposalState {
    project_id: ProjectId,
    proposal_id: ProposalId,
    context_digest: ContextDigest,
    status: OrganizationProposalStatus,
    proposed_revision: Option<Revision>,
    confirmed_revision: Option<Revision>,
    approval: Option<ApprovalEvidence>,
}

impl OrganizationProposalState {
    pub fn new(
        project_id: ProjectId,
        proposal_id: ProposalId,
        context_digest: ContextDigest,
        status: OrganizationProposalStatus,
    ) -> Self {
        Self {
            project_id,
            proposal_id,
            context_digest,
            status,
            proposed_revision: None,
            confirmed_revision: None,
            approval: None,
        }
    }

    pub fn persisted(
        project_id: ProjectId,
        proposal_id: ProposalId,
        context_digest: ContextDigest,
        status: OrganizationProposalStatus,
        proposed_revision: Revision,
        confirmed_revision: Option<Revision>,
        approval: Option<ApprovalEvidence>,
    ) -> Self {
        Self {
            project_id,
            proposal_id,
            context_digest,
            status,
            proposed_revision: Some(proposed_revision),
            confirmed_revision,
            approval,
        }
    }

    pub fn project_id(&self) -> &ProjectId {
        &self.project_id
    }

    pub fn proposal_id(&self) -> &ProposalId {
        &self.proposal_id
    }

    pub fn context_digest(&self) -> &ContextDigest {
        &self.context_digest
    }

    pub const fn status(&self) -> OrganizationProposalStatus {
        self.status
    }

    pub const fn proposed_revision(&self) -> Option<Revision> {
        self.proposed_revision
    }

    pub const fn confirmed_revision(&self) -> Option<Revision> {
        self.confirmed_revision
    }

    pub fn approval(&self) -> Option<&ApprovalEvidence> {
        self.approval.as_ref()
    }
}

#[derive(Clone, Debug, Eq, PartialEq)]
pub struct VirtualCollectionProjection {
    proposal_id: ProposalId,
    collection: VirtualCollectionProposal,
    materialized_revision: Revision,
}

impl VirtualCollectionProjection {
    pub fn new(
        proposal_id: ProposalId,
        collection: VirtualCollectionProposal,
        materialized_revision: Revision,
    ) -> Self {
        Self {
            proposal_id,
            collection,
            materialized_revision,
        }
    }

    pub fn proposal_id(&self) -> &ProposalId {
        &self.proposal_id
    }

    pub fn collection_id(&self) -> &VirtualCollectionId {
        self.collection.collection_id()
    }

    pub fn label(&self) -> &str {
        self.collection.label()
    }

    pub fn asset_ids(&self) -> &[shadowstudio_domain_kernel::AssetId] {
        self.collection.asset_ids()
    }

    pub const fn materialized_revision(&self) -> Revision {
        self.materialized_revision
    }
}

pub trait AssetSourcePort {
    type Error;

    fn inspect_authorized_source(
        &self,
        project_id: &ProjectId,
        source_id: &AssetSourceId,
        limit: usize,
    ) -> Result<Vec<AssetDescriptor>, Self::Error>;
}

pub trait AssetProjectionQuery {
    type Error;

    fn search_assets(
        &self,
        project_id: &ProjectId,
        query: &AssetSearchQuery,
    ) -> Result<AssetProjectionSlice, Self::Error>;
}

pub trait OrganizationProposalQuery {
    type Error;

    fn organization_proposal_state(
        &self,
        project_id: &ProjectId,
        proposal_id: &ProposalId,
    ) -> Result<Option<OrganizationProposalState>, Self::Error>;
}

pub trait VirtualCollectionProjectionQuery {
    type Error;

    fn confirmed_virtual_collections(
        &self,
        project_id: &ProjectId,
    ) -> Result<Vec<VirtualCollectionProjection>, Self::Error>;
}

pub trait AssetOrganizationAgent {
    type Error;

    fn propose_virtual_organization(
        &self,
        context: &AssetContextPackage,
    ) -> Result<OrganizationProposal, Self::Error>;
}
