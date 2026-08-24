use shadowstudio_domain_kernel::{DomainEvent, ProjectId, Revision};

mod asset;

pub use asset::{
    AssetContextPackage, AssetOrganizationAgent, AssetProjectionQuery, AssetProjectionSlice,
    AssetSearchQuery, AssetSourcePort, OrganizationProposalQuery, OrganizationProposalState,
    OrganizationProposalStatus, VirtualCollectionProjection, VirtualCollectionProjectionQuery,
};

pub trait JournalStore {
    type Error;

    fn current_revision(&self, project_id: &ProjectId) -> Result<Revision, Self::Error>;

    /// Atomically appends all events only when the stored revision still equals
    /// `expected_revision`. Implementations must reject a concurrent change
    /// without persisting any event.
    fn append(
        &mut self,
        project_id: &ProjectId,
        expected_revision: Revision,
        events: &[DomainEvent],
    ) -> Result<Revision, Self::Error>;
}
