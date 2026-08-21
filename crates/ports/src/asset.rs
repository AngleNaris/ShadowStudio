use shadowstudio_domain_kernel::{
    AssetDescriptor, AssetSourceId, ContextDigest, OrganizationProposal, ProjectId, ProposalId,
    Revision,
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

pub trait AssetOrganizationAgent {
    type Error;

    fn propose_virtual_organization(
        &self,
        context: &AssetContextPackage,
    ) -> Result<OrganizationProposal, Self::Error>;
}
