use shadowstudio_domain_kernel::{
    ApprovalEvidence, AssetAvailability, AssetDescriptor, AssetKind, AssetSourceId, ContextDigest,
    OrganizationProposal, ProjectId, ProposalId, Revision, VirtualCollectionId,
    VirtualCollectionProposal,
};

#[derive(Clone, Debug, Eq, PartialEq)]
pub struct AssetSearchQuery {
    text: String,
    asset_kinds: Vec<AssetKind>,
    availabilities: Vec<AssetAvailability>,
    media_statuses: Vec<String>,
    sort: String,
    limit: usize,
}

impl AssetSearchQuery {
    pub fn new(text: String, limit: usize) -> Self {
        Self::configured(
            text,
            Vec::new(),
            Vec::new(),
            Vec::new(),
            "RELEVANCE".to_owned(),
            limit,
        )
    }

    pub fn configured(
        text: String,
        asset_kinds: Vec<AssetKind>,
        availabilities: Vec<AssetAvailability>,
        media_statuses: Vec<String>,
        sort: String,
        limit: usize,
    ) -> Self {
        Self {
            text,
            asset_kinds: canonical_asset_kinds(&asset_kinds),
            availabilities: canonical_availabilities(&availabilities),
            media_statuses: canonical_media_statuses(&media_statuses),
            sort,
            limit,
        }
    }

    pub fn text(&self) -> &str {
        &self.text
    }

    pub fn asset_kinds(&self) -> &[AssetKind] {
        &self.asset_kinds
    }

    pub fn availabilities(&self) -> &[AssetAvailability] {
        &self.availabilities
    }

    pub fn media_statuses(&self) -> &[String] {
        &self.media_statuses
    }

    pub fn sort(&self) -> &str {
        &self.sort
    }

    pub const fn limit(&self) -> usize {
        self.limit
    }
}

fn canonical_asset_kinds(values: &[AssetKind]) -> Vec<AssetKind> {
    [
        AssetKind::Video,
        AssetKind::Audio,
        AssetKind::Image,
        AssetKind::Document,
        AssetKind::Other,
    ]
    .into_iter()
    .filter(|value| values.contains(value))
    .collect()
}

fn canonical_availabilities(values: &[AssetAvailability]) -> Vec<AssetAvailability> {
    [AssetAvailability::Online, AssetAvailability::Offline]
        .into_iter()
        .filter(|value| values.contains(value))
        .collect()
}

fn canonical_media_statuses(values: &[String]) -> Vec<String> {
    let mut canonical = ["PENDING", "READY", "FAILED", "NOT_APPLICABLE"]
        .into_iter()
        .filter(|value| values.iter().any(|candidate| candidate == value))
        .map(str::to_owned)
        .collect::<Vec<_>>();
    let mut unknown = values
        .iter()
        .filter(|value| {
            !matches!(
                value.as_str(),
                "PENDING" | "READY" | "FAILED" | "NOT_APPLICABLE"
            )
        })
        .cloned()
        .collect::<Vec<_>>();
    unknown.sort();
    unknown.dedup();
    canonical.extend(unknown);
    canonical
}

#[derive(Clone, Debug, Eq, PartialEq)]
pub struct AssetProjectionSlice {
    revision: Revision,
    context_digest: ContextDigest,
    assets: Vec<AssetDescriptor>,
    search_mode: String,
    degradation: Option<String>,
    match_reason_codes: Vec<Vec<String>>,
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
            search_mode: "PROJECTION_SCAN".to_owned(),
            degradation: None,
            match_reason_codes: Vec::new(),
        }
    }

    pub fn with_execution(
        revision: Revision,
        context_digest: ContextDigest,
        assets: Vec<AssetDescriptor>,
        search_mode: String,
        degradation: Option<String>,
        match_reason_codes: Vec<Vec<String>>,
    ) -> Self {
        Self {
            revision,
            context_digest,
            assets,
            search_mode,
            degradation,
            match_reason_codes,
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

    pub fn search_mode(&self) -> &str {
        &self.search_mode
    }

    pub fn degradation(&self) -> Option<&str> {
        self.degradation.as_deref()
    }

    pub fn match_reason_codes(&self) -> &[Vec<String>] {
        &self.match_reason_codes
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
    search_mode: String,
    degradation: Option<String>,
    match_reason_codes: Vec<Vec<String>>,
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
            search_mode: "PROJECTION_SCAN".to_owned(),
            degradation: None,
            match_reason_codes: Vec::new(),
        }
    }

    pub fn from_projection(
        project_id: ProjectId,
        query: AssetSearchQuery,
        projection: AssetProjectionSlice,
    ) -> Self {
        Self {
            project_id,
            query,
            projection_revision: projection.revision,
            context_digest: projection.context_digest,
            assets: projection.assets,
            search_mode: projection.search_mode,
            degradation: projection.degradation,
            match_reason_codes: projection.match_reason_codes,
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

    pub fn search_mode(&self) -> &str {
        &self.search_mode
    }

    pub fn degradation(&self) -> Option<&str> {
        self.degradation.as_deref()
    }

    pub fn match_reason_codes(&self) -> &[Vec<String>] {
        &self.match_reason_codes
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
