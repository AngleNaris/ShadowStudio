use crate::ApplicationError;
use shadowstudio_domain_kernel::{
    ApprovalEvidence, AssetAvailability, AssetDescriptor, AssetEvent, AssetId, AssetSourceId,
    DomainError, DomainEvent, OrganizationProposal, ProjectId, ProposalId, Revision,
};
use shadowstudio_ports::{
    AssetContextPackage, AssetOrganizationAgent, AssetProjectionQuery, AssetSearchQuery,
    AssetSourcePort, JournalStore, OrganizationProposalQuery, OrganizationProposalStatus,
};
use std::collections::HashSet;
use std::error::Error;
use std::fmt::{Display, Formatter};

pub const MAX_ASSET_CONTEXT_ITEMS: usize = 200;
pub const MAX_ASSET_SCAN_ITEMS: usize = 10_000;

pub fn refresh_asset_index<A, S>(
    source: &A,
    store: &mut S,
    project_id: ProjectId,
    source_id: AssetSourceId,
    limit: usize,
    base_revision: Revision,
) -> Result<Revision, AssetRefreshError<A::Error, S::Error>>
where
    A: AssetSourcePort,
    S: JournalStore,
{
    if limit == 0 || limit > MAX_ASSET_SCAN_ITEMS {
        return Err(AssetRefreshError::InvalidLimit(limit));
    }
    let current_revision = store
        .current_revision(&project_id)
        .map_err(AssetRefreshError::Store)?;
    if current_revision != base_revision {
        return Err(AssetRefreshError::RevisionConflict {
            expected: base_revision,
            actual: current_revision,
        });
    }

    let assets = source
        .inspect_authorized_source(&project_id, &source_id, limit)
        .map_err(AssetRefreshError::Source)?;
    if assets.len() > limit {
        return Err(AssetRefreshError::SourceLimitExceeded {
            limit,
            actual: assets.len(),
        });
    }
    let mut asset_ids = HashSet::new();
    for asset in &assets {
        if asset.source_id() != &source_id {
            return Err(AssetRefreshError::SourceMismatch(asset.asset_id().clone()));
        }
        if asset.availability() != AssetAvailability::Online {
            return Err(AssetRefreshError::SourceReturnedOfflineAsset(
                asset.asset_id().clone(),
            ));
        }
        if !asset_ids.insert(asset.asset_id().clone()) {
            return Err(AssetRefreshError::DuplicateAsset(asset.asset_id().clone()));
        }
    }

    let resulting_revision = base_revision.next().map_err(AssetRefreshError::Domain)?;
    let event = DomainEvent::Asset(AssetEvent::SourceIndexed {
        project_id: project_id.clone(),
        source_id,
        assets,
        base_revision,
        resulting_revision,
    });
    let stored_revision = store
        .append(&project_id, base_revision, std::slice::from_ref(&event))
        .map_err(AssetRefreshError::Store)?;
    if stored_revision != resulting_revision {
        return Err(AssetRefreshError::StoreRevisionMismatch {
            expected: resulting_revision,
            actual: stored_revision,
        });
    }
    Ok(stored_revision)
}

#[derive(Clone, Debug, Eq, PartialEq)]
pub enum AssetCommand {
    Register {
        project_id: ProjectId,
        asset: AssetDescriptor,
        base_revision: Revision,
    },
    RecordOrganizationProposal {
        project_id: ProjectId,
        context: AssetContextPackage,
        proposal: OrganizationProposal,
        base_revision: Revision,
    },
    ConfirmOrganizationProposal {
        project_id: ProjectId,
        proposal_id: ProposalId,
        approval: ApprovalEvidence,
        base_revision: Revision,
    },
}

pub fn handle_asset_command<S, Q>(
    store: &mut S,
    proposals: &Q,
    command: AssetCommand,
) -> Result<Revision, AssetCommandError<S::Error, Q::Error>>
where
    S: JournalStore,
    Q: OrganizationProposalQuery,
{
    let (project_id, base_revision) = match &command {
        AssetCommand::Register {
            project_id,
            base_revision,
            ..
        }
        | AssetCommand::RecordOrganizationProposal {
            project_id,
            base_revision,
            ..
        }
        | AssetCommand::ConfirmOrganizationProposal {
            project_id,
            base_revision,
            ..
        } => (project_id.clone(), *base_revision),
    };
    let current_revision = store
        .current_revision(&project_id)
        .map_err(|error| AssetCommandError::Application(ApplicationError::Store(error)))?;
    if current_revision != base_revision {
        return Err(AssetCommandError::Application(
            ApplicationError::RevisionConflict {
                expected: base_revision,
                actual: current_revision,
            },
        ));
    }
    let resulting_revision = base_revision
        .next()
        .map_err(|error| AssetCommandError::Application(ApplicationError::Domain(error)))?;
    let event = match command {
        AssetCommand::Register {
            project_id, asset, ..
        } => AssetEvent::Registered {
            project_id,
            asset,
            base_revision,
            resulting_revision,
        },
        AssetCommand::RecordOrganizationProposal {
            project_id,
            context,
            proposal,
            ..
        } => {
            if context.projection_revision() != base_revision {
                return Err(AssetCommandError::InvalidProposal(
                    AssetProposalValidationError::ContextRevisionMismatch {
                        expected: base_revision,
                        actual: context.projection_revision(),
                    },
                ));
            }
            validate_organization_proposal(&project_id, &context, &proposal)
                .map_err(AssetCommandError::InvalidProposal)?;
            AssetEvent::OrganizationProposed {
                project_id,
                proposal,
                base_revision,
                resulting_revision,
            }
        }
        AssetCommand::ConfirmOrganizationProposal {
            project_id,
            proposal_id,
            approval,
            ..
        } => {
            let state = proposals
                .organization_proposal_state(&project_id, &proposal_id)
                .map_err(AssetCommandError::ProposalQuery)?
                .ok_or(AssetCommandError::ProposalNotFound)?;
            if state.project_id() != &project_id {
                return Err(AssetCommandError::ProposalProjectMismatch);
            }
            if state.proposal_id() != &proposal_id {
                return Err(AssetCommandError::ProposalIdMismatch);
            }
            if state.status() == OrganizationProposalStatus::Confirmed {
                return Err(AssetCommandError::ProposalAlreadyConfirmed);
            }
            if state.context_digest() != approval.context_digest() {
                return Err(AssetCommandError::ApprovalContextMismatch);
            }
            AssetEvent::OrganizationConfirmed {
                project_id,
                proposal_id,
                approval,
                base_revision,
                resulting_revision,
            }
        }
    };
    let stored_revision = store
        .append(
            &project_id,
            base_revision,
            std::slice::from_ref(&DomainEvent::Asset(event)),
        )
        .map_err(|error| AssetCommandError::Application(ApplicationError::Store(error)))?;
    if stored_revision != resulting_revision {
        return Err(AssetCommandError::Application(
            ApplicationError::StoreRevisionMismatch {
                expected: resulting_revision,
                actual: stored_revision,
            },
        ));
    }
    Ok(stored_revision)
}

#[derive(Clone, Debug, Eq, PartialEq)]
pub enum AssetQuery {
    CompileContext {
        project_id: ProjectId,
        text: String,
        limit: usize,
    },
    CompileConfiguredContext {
        project_id: ProjectId,
        text: String,
        asset_kinds: Vec<shadowstudio_domain_kernel::AssetKind>,
        availabilities: Vec<AssetAvailability>,
        media_statuses: Vec<String>,
        sort: String,
        limit: usize,
    },
}

#[derive(Clone, Debug, Eq, PartialEq)]
pub enum AssetQueryResult {
    Context(AssetContextPackage),
}

pub fn execute_asset_query<Q: AssetProjectionQuery>(
    projection: &Q,
    query: AssetQuery,
) -> Result<AssetQueryResult, AssetQueryError<Q::Error>> {
    let (project_id, search_query) = match query {
        AssetQuery::CompileContext {
            project_id,
            text,
            limit,
        } => (project_id, AssetSearchQuery::new(text, limit)),
        AssetQuery::CompileConfiguredContext {
            project_id,
            text,
            asset_kinds,
            availabilities,
            media_statuses,
            sort,
            limit,
        } => {
            if !matches!(
                sort.as_str(),
                "RELEVANCE" | "NAME_ASCENDING" | "DURATION_DESCENDING"
            ) {
                return Err(AssetQueryError::InvalidSort(sort));
            }
            if let Some(status) = media_statuses.iter().find(|status| {
                !matches!(
                    status.as_str(),
                    "PENDING" | "READY" | "FAILED" | "NOT_APPLICABLE"
                )
            }) {
                return Err(AssetQueryError::InvalidMediaStatus(status.clone()));
            }
            (
                project_id,
                AssetSearchQuery::configured(
                    text,
                    asset_kinds,
                    availabilities,
                    media_statuses,
                    sort,
                    limit,
                ),
            )
        }
    };
    if search_query.text().trim().is_empty() {
        return Err(AssetQueryError::EmptySearchText);
    }
    if search_query.text().trim() != search_query.text() {
        return Err(AssetQueryError::SearchTextWhitespace);
    }
    if search_query.limit() == 0 || search_query.limit() > MAX_ASSET_CONTEXT_ITEMS {
        return Err(AssetQueryError::InvalidLimit(search_query.limit()));
    }
    let limit = search_query.limit();
    let projection_slice = projection
        .search_assets(&project_id, &search_query)
        .map_err(AssetQueryError::Projection)?;
    if projection_slice.assets().len() > limit {
        return Err(AssetQueryError::ProjectionLimitExceeded {
            limit,
            actual: projection_slice.assets().len(),
        });
    }
    Ok(AssetQueryResult::Context(
        AssetContextPackage::from_projection(project_id, search_query, projection_slice),
    ))
}

pub fn request_organization_proposal<A: AssetOrganizationAgent>(
    agent: &A,
    context: &AssetContextPackage,
) -> Result<OrganizationProposal, AssetAgentError<A::Error>> {
    let proposal = agent
        .propose_virtual_organization(context)
        .map_err(AssetAgentError::Agent)?;
    if proposal.physical_file_changes() || !proposal.requires_approval() {
        return Err(AssetAgentError::UnsafeProposal);
    }
    validate_organization_proposal(context.project_id(), context, &proposal)
        .map_err(AssetAgentError::InvalidProposal)?;
    Ok(proposal)
}

fn validate_organization_proposal(
    project_id: &ProjectId,
    context: &AssetContextPackage,
    proposal: &OrganizationProposal,
) -> Result<(), AssetProposalValidationError> {
    if context.project_id() != project_id {
        return Err(AssetProposalValidationError::ContextProjectMismatch);
    }
    if proposal.context_digest() != context.context_digest() {
        return Err(AssetProposalValidationError::ContextDigestMismatch);
    }
    let context_asset_ids = context
        .assets()
        .iter()
        .map(AssetDescriptor::asset_id)
        .collect::<HashSet<_>>();
    if let Some(asset_id) = proposal
        .asset_ids()
        .find(|asset_id| !context_asset_ids.contains(asset_id))
    {
        return Err(AssetProposalValidationError::UnknownAsset(asset_id.clone()));
    }
    Ok(())
}

#[derive(Debug, Eq, PartialEq)]
pub enum AssetProposalValidationError {
    ContextProjectMismatch,
    ContextRevisionMismatch {
        expected: Revision,
        actual: Revision,
    },
    ContextDigestMismatch,
    UnknownAsset(AssetId),
}

impl Display for AssetProposalValidationError {
    fn fmt(&self, formatter: &mut Formatter<'_>) -> std::fmt::Result {
        match self {
            Self::ContextProjectMismatch => {
                formatter.write_str("asset context belongs to another project")
            }
            Self::ContextRevisionMismatch { expected, actual } => write!(
                formatter,
                "asset context projection revision {} does not match command revision {}",
                actual.value(),
                expected.value()
            ),
            Self::ContextDigestMismatch => {
                formatter.write_str("asset organization proposal used a different context digest")
            }
            Self::UnknownAsset(asset_id) => write!(
                formatter,
                "asset organization proposal referenced unknown asset {}",
                asset_id.as_str()
            ),
        }
    }
}

#[derive(Debug, Eq, PartialEq)]
pub enum AssetCommandError<StoreError, ProposalError> {
    Application(ApplicationError<StoreError>),
    ProposalQuery(ProposalError),
    InvalidProposal(AssetProposalValidationError),
    ProposalNotFound,
    ProposalProjectMismatch,
    ProposalIdMismatch,
    ProposalAlreadyConfirmed,
    ApprovalContextMismatch,
}

impl<StoreError: Display, ProposalError: Display> Display
    for AssetCommandError<StoreError, ProposalError>
{
    fn fmt(&self, formatter: &mut Formatter<'_>) -> std::fmt::Result {
        match self {
            Self::Application(error) => Display::fmt(error, formatter),
            Self::ProposalQuery(error) => write!(formatter, "proposal query error: {error}"),
            Self::InvalidProposal(error) => Display::fmt(error, formatter),
            Self::ProposalNotFound => formatter.write_str("organization proposal was not found"),
            Self::ProposalProjectMismatch => {
                formatter.write_str("organization proposal belongs to another project")
            }
            Self::ProposalIdMismatch => {
                formatter.write_str("organization proposal query returned a mismatched id")
            }
            Self::ProposalAlreadyConfirmed => {
                formatter.write_str("organization proposal was already confirmed")
            }
            Self::ApprovalContextMismatch => {
                formatter.write_str("approval evidence does not match the proposal context digest")
            }
        }
    }
}

impl<StoreError: Error + 'static, ProposalError: Error + 'static> Error
    for AssetCommandError<StoreError, ProposalError>
{
}

#[derive(Debug, Eq, PartialEq)]
pub enum AssetQueryError<E> {
    EmptySearchText,
    SearchTextWhitespace,
    InvalidLimit(usize),
    InvalidSort(String),
    InvalidMediaStatus(String),
    Projection(E),
    ProjectionLimitExceeded { limit: usize, actual: usize },
}

impl<E: Display> Display for AssetQueryError<E> {
    fn fmt(&self, formatter: &mut Formatter<'_>) -> std::fmt::Result {
        match self {
            Self::EmptySearchText => formatter.write_str("asset search text must not be empty"),
            Self::SearchTextWhitespace => {
                formatter.write_str("asset search text must not contain surrounding whitespace")
            }
            Self::InvalidLimit(limit) => write!(
                formatter,
                "asset context limit {limit} must be between 1 and {MAX_ASSET_CONTEXT_ITEMS}"
            ),
            Self::InvalidSort(sort) => write!(formatter, "unknown asset search sort {sort}"),
            Self::InvalidMediaStatus(status) => {
                write!(formatter, "unknown asset media status filter {status}")
            }
            Self::Projection(error) => write!(formatter, "asset projection error: {error}"),
            Self::ProjectionLimitExceeded { limit, actual } => write!(
                formatter,
                "asset projection returned {actual} items for limit {limit}"
            ),
        }
    }
}

impl<E: Error + 'static> Error for AssetQueryError<E> {}

#[derive(Debug, Eq, PartialEq)]
pub enum AssetAgentError<E> {
    Agent(E),
    UnsafeProposal,
    InvalidProposal(AssetProposalValidationError),
}

impl<E: Display> Display for AssetAgentError<E> {
    fn fmt(&self, formatter: &mut Formatter<'_>) -> std::fmt::Result {
        match self {
            Self::Agent(error) => write!(formatter, "asset organization agent error: {error}"),
            Self::UnsafeProposal => {
                formatter.write_str("asset organization proposal crossed the virtual-only boundary")
            }
            Self::InvalidProposal(error) => Display::fmt(error, formatter),
        }
    }
}

impl<E: Error + 'static> Error for AssetAgentError<E> {}

#[derive(Debug, Eq, PartialEq)]
pub enum AssetRefreshError<SourceError, StoreError> {
    InvalidLimit(usize),
    RevisionConflict {
        expected: Revision,
        actual: Revision,
    },
    Source(SourceError),
    Store(StoreError),
    Domain(DomainError),
    SourceLimitExceeded {
        limit: usize,
        actual: usize,
    },
    SourceMismatch(AssetId),
    SourceReturnedOfflineAsset(AssetId),
    DuplicateAsset(AssetId),
    StoreRevisionMismatch {
        expected: Revision,
        actual: Revision,
    },
}

impl<SourceError: Display, StoreError: Display> Display
    for AssetRefreshError<SourceError, StoreError>
{
    fn fmt(&self, formatter: &mut Formatter<'_>) -> std::fmt::Result {
        match self {
            Self::InvalidLimit(limit) => write!(
                formatter,
                "asset scan limit {limit} must be between 1 and {MAX_ASSET_SCAN_ITEMS}"
            ),
            Self::RevisionConflict { expected, actual } => write!(
                formatter,
                "revision conflict: expected {}, actual {}",
                expected.value(),
                actual.value()
            ),
            Self::Source(error) => write!(formatter, "asset source error: {error}"),
            Self::Store(error) => write!(formatter, "asset index store error: {error}"),
            Self::Domain(error) => Display::fmt(error, formatter),
            Self::SourceLimitExceeded { limit, actual } => write!(
                formatter,
                "asset source returned {actual} items for limit {limit}"
            ),
            Self::SourceMismatch(asset_id) => write!(
                formatter,
                "asset {} belongs to another source",
                asset_id.as_str()
            ),
            Self::SourceReturnedOfflineAsset(asset_id) => write!(
                formatter,
                "asset source returned offline asset {}",
                asset_id.as_str()
            ),
            Self::DuplicateAsset(asset_id) => {
                write!(
                    formatter,
                    "asset source returned duplicate {}",
                    asset_id.as_str()
                )
            }
            Self::StoreRevisionMismatch { expected, actual } => write!(
                formatter,
                "asset index store returned revision {}, expected {}",
                actual.value(),
                expected.value()
            ),
        }
    }
}

impl<SourceError: Error + 'static, StoreError: Error + 'static> Error
    for AssetRefreshError<SourceError, StoreError>
{
}

#[cfg(test)]
mod tests {
    use super::{
        AssetAgentError, AssetCommand, AssetCommandError, AssetProposalValidationError, AssetQuery,
        AssetQueryError, AssetQueryResult, execute_asset_query, handle_asset_command,
        request_organization_proposal,
    };
    use crate::{
        ApplicationError,
        tests::{FakeJournalStore, FakeStoreError},
    };
    use shadowstudio_domain_kernel::{
        ApprovalEvidence, ApprovalId, ApproverId, AssetDescriptor, AssetEvent, AssetId, AssetKind,
        AssetSourceId, ContextDigest, DomainError, DomainEvent, OrganizationProposal, ProjectId,
        ProposalId, Revision, VirtualCollectionId, VirtualCollectionProposal,
    };
    use shadowstudio_ports::{
        AssetContextPackage, AssetOrganizationAgent, AssetProjectionQuery, AssetProjectionSlice,
        AssetSearchQuery, OrganizationProposalQuery, OrganizationProposalState,
        OrganizationProposalStatus,
    };

    struct FakeProjection {
        revision: Revision,
        context_digest: ContextDigest,
        assets: Vec<AssetDescriptor>,
    }

    impl AssetProjectionQuery for FakeProjection {
        type Error = FakeStoreError;

        fn search_assets(
            &self,
            _project_id: &ProjectId,
            _query: &AssetSearchQuery,
        ) -> Result<AssetProjectionSlice, Self::Error> {
            Ok(AssetProjectionSlice::new(
                self.revision,
                self.context_digest.clone(),
                self.assets.clone(),
            ))
        }
    }

    struct FakeAgent {
        proposal: OrganizationProposal,
    }

    impl AssetOrganizationAgent for FakeAgent {
        type Error = FakeStoreError;

        fn propose_virtual_organization(
            &self,
            _context: &AssetContextPackage,
        ) -> Result<OrganizationProposal, Self::Error> {
            Ok(self.proposal.clone())
        }
    }

    struct FakeProposalQuery {
        state: Option<OrganizationProposalState>,
    }

    impl OrganizationProposalQuery for FakeProposalQuery {
        type Error = FakeStoreError;

        fn organization_proposal_state(
            &self,
            _project_id: &ProjectId,
            _proposal_id: &ProposalId,
        ) -> Result<Option<OrganizationProposalState>, Self::Error> {
            Ok(self.state.clone())
        }
    }

    fn project_id() -> ProjectId {
        ProjectId::parse("project-1").expect("valid project id")
    }

    fn context_digest() -> ContextDigest {
        ContextDigest::parse("sha256:context-1").expect("valid context digest")
    }

    fn asset() -> AssetDescriptor {
        asset_with_id("asset-1")
    }

    fn asset_with_id(asset_id: &str) -> AssetDescriptor {
        AssetDescriptor::new(
            AssetId::parse(asset_id).expect("valid asset id"),
            AssetSourceId::parse("source-1").expect("valid source id"),
            "Interview opening.mp4",
            AssetKind::Video,
            Some(30_000_000),
        )
        .expect("valid asset")
    }

    fn proposal() -> OrganizationProposal {
        proposal_with(
            context_digest(),
            vec![AssetId::parse("asset-1").expect("valid asset id")],
        )
    }

    fn proposal_with(
        context_digest: ContextDigest,
        asset_ids: Vec<AssetId>,
    ) -> OrganizationProposal {
        OrganizationProposal::new(
            ProposalId::parse("proposal-1").expect("valid proposal id"),
            context_digest,
            vec![
                VirtualCollectionProposal::new(
                    VirtualCollectionId::parse("collection-1").expect("valid collection id"),
                    "Interview selects",
                    asset_ids,
                )
                .expect("valid collection"),
            ],
        )
        .expect("valid proposal")
    }

    fn context() -> AssetContextPackage {
        context_at(Revision::new(7))
    }

    fn context_at(revision: Revision) -> AssetContextPackage {
        AssetContextPackage::new(
            project_id(),
            AssetSearchQuery::new("interview".to_owned(), 10),
            revision,
            context_digest(),
            vec![asset()],
        )
    }

    fn approval() -> ApprovalEvidence {
        ApprovalEvidence::new(
            ApprovalId::parse("approval-1").expect("valid approval id"),
            ApproverId::parse("user-1").expect("valid approver id"),
            context_digest(),
        )
    }

    fn proposal_state(
        project_id: ProjectId,
        proposal_id: ProposalId,
        status: OrganizationProposalStatus,
        context_digest: ContextDigest,
    ) -> OrganizationProposalState {
        OrganizationProposalState::new(project_id, proposal_id, context_digest, status)
    }

    fn pending_proposal_query() -> FakeProposalQuery {
        FakeProposalQuery {
            state: Some(proposal_state(
                project_id(),
                ProposalId::parse("proposal-1").expect("valid proposal id"),
                OrganizationProposalStatus::Pending,
                context_digest(),
            )),
        }
    }

    #[test]
    fn registers_asset_through_the_journal_port() {
        let mut store = FakeJournalStore::at_revision(Revision::new(2));
        let result = handle_asset_command(
            &mut store,
            &pending_proposal_query(),
            AssetCommand::Register {
                project_id: project_id(),
                asset: asset(),
                base_revision: Revision::new(2),
            },
        );

        assert_eq!(result, Ok(Revision::new(3)));
        assert!(matches!(
            &store.appended[0],
            DomainEvent::Asset(AssetEvent::Registered { asset, .. })
                if asset.asset_id().as_str() == "asset-1"
                    && asset.source_id().as_str() == "source-1"
        ));
    }

    #[test]
    fn compiles_a_bounded_asset_context() {
        let result = execute_asset_query(
            &FakeProjection {
                revision: Revision::new(7),
                context_digest: context_digest(),
                assets: vec![asset()],
            },
            AssetQuery::CompileContext {
                project_id: project_id(),
                text: "interview".to_owned(),
                limit: 10,
            },
        );

        assert!(matches!(
            result,
            Ok(AssetQueryResult::Context(context))
                if context.assets().len() == 1
                    && context.query().limit() == 10
                    && context.projection_revision() == Revision::new(7)
                    && context.context_digest() == &context_digest()
        ));
    }

    #[test]
    fn rejects_projection_results_that_exceed_the_context_limit() {
        let result = execute_asset_query(
            &FakeProjection {
                revision: Revision::new(7),
                context_digest: context_digest(),
                assets: vec![asset(), asset()],
            },
            AssetQuery::CompileContext {
                project_id: project_id(),
                text: "interview".to_owned(),
                limit: 1,
            },
        );

        assert_eq!(
            result,
            Err(AssetQueryError::ProjectionLimitExceeded {
                limit: 1,
                actual: 2,
            })
        );
    }

    #[test]
    fn rejects_invalid_asset_queries_before_projection_access() {
        let projection = FakeProjection {
            revision: Revision::new(7),
            context_digest: context_digest(),
            assets: vec![],
        };

        assert_eq!(
            execute_asset_query(
                &projection,
                AssetQuery::CompileContext {
                    project_id: project_id(),
                    text: " ".to_owned(),
                    limit: 10,
                },
            ),
            Err(AssetQueryError::EmptySearchText)
        );
        assert_eq!(
            execute_asset_query(
                &projection,
                AssetQuery::CompileContext {
                    project_id: project_id(),
                    text: " interview".to_owned(),
                    limit: 10,
                },
            ),
            Err(AssetQueryError::SearchTextWhitespace)
        );
        assert_eq!(
            execute_asset_query(
                &projection,
                AssetQuery::CompileContext {
                    project_id: project_id(),
                    text: "interview".to_owned(),
                    limit: 0,
                },
            ),
            Err(AssetQueryError::InvalidLimit(0))
        );
        assert_eq!(
            execute_asset_query(
                &projection,
                AssetQuery::CompileConfiguredContext {
                    project_id: project_id(),
                    text: "interview".to_owned(),
                    asset_kinds: Vec::new(),
                    availabilities: Vec::new(),
                    media_statuses: Vec::new(),
                    sort: "UNKNOWN".to_owned(),
                    limit: 10,
                },
            ),
            Err(AssetQueryError::InvalidSort("UNKNOWN".to_owned()))
        );
        assert_eq!(
            execute_asset_query(
                &projection,
                AssetQuery::CompileConfiguredContext {
                    project_id: project_id(),
                    text: "interview".to_owned(),
                    asset_kinds: Vec::new(),
                    availabilities: Vec::new(),
                    media_statuses: vec!["UNKNOWN".to_owned()],
                    sort: "RELEVANCE".to_owned(),
                    limit: 10,
                },
            ),
            Err(AssetQueryError::InvalidMediaStatus("UNKNOWN".to_owned()))
        );
    }

    #[test]
    fn agent_proposal_preserves_the_virtual_only_boundary() {
        let context = context();

        let result = request_organization_proposal(
            &FakeAgent {
                proposal: proposal(),
            },
            &context,
        )
        .expect("safe proposal");

        assert!(!result.physical_file_changes());
        assert!(result.requires_approval());
    }

    #[test]
    fn agent_proposal_must_match_the_supplied_context() {
        let result = request_organization_proposal(
            &FakeAgent {
                proposal: proposal_with(
                    ContextDigest::parse("sha256:other").expect("valid digest"),
                    vec![AssetId::parse("asset-1").expect("valid asset id")],
                ),
            },
            &context(),
        );
        assert_eq!(
            result,
            Err(AssetAgentError::InvalidProposal(
                AssetProposalValidationError::ContextDigestMismatch
            ))
        );

        let result = request_organization_proposal(
            &FakeAgent {
                proposal: proposal_with(
                    context_digest(),
                    vec![AssetId::parse("asset-2").expect("valid asset id")],
                ),
            },
            &context(),
        );
        assert_eq!(
            result,
            Err(AssetAgentError::InvalidProposal(
                AssetProposalValidationError::UnknownAsset(
                    AssetId::parse("asset-2").expect("valid asset id")
                )
            ))
        );
    }

    #[test]
    fn records_only_proposals_validated_against_the_command_context() {
        let mut store = FakeJournalStore::at_revision(Revision::new(3));
        let result = handle_asset_command(
            &mut store,
            &pending_proposal_query(),
            AssetCommand::RecordOrganizationProposal {
                project_id: project_id(),
                context: context_at(Revision::new(3)),
                proposal: proposal(),
                base_revision: Revision::new(3),
            },
        );
        assert_eq!(result, Ok(Revision::new(4)));
        assert!(matches!(
            &store.appended[0],
            DomainEvent::Asset(AssetEvent::OrganizationProposed { proposal, .. })
                if proposal.proposal_id().as_str() == "proposal-1"
        ));

        let mut store = FakeJournalStore::at_revision(Revision::new(3));
        let result = handle_asset_command(
            &mut store,
            &pending_proposal_query(),
            AssetCommand::RecordOrganizationProposal {
                project_id: project_id(),
                context: context_at(Revision::new(3)),
                proposal: proposal_with(
                    context_digest(),
                    vec![AssetId::parse("asset-2").expect("valid asset id")],
                ),
                base_revision: Revision::new(3),
            },
        );
        assert_eq!(
            result,
            Err(AssetCommandError::InvalidProposal(
                AssetProposalValidationError::UnknownAsset(
                    AssetId::parse("asset-2").expect("valid asset id")
                )
            ))
        );
        assert!(store.appended.is_empty());
    }

    #[test]
    fn rejects_recording_a_proposal_from_a_stale_projection_revision() {
        let mut store = FakeJournalStore::at_revision(Revision::new(8));
        let result = handle_asset_command(
            &mut store,
            &pending_proposal_query(),
            AssetCommand::RecordOrganizationProposal {
                project_id: project_id(),
                context: context_at(Revision::new(7)),
                proposal: proposal(),
                base_revision: Revision::new(8),
            },
        );

        assert_eq!(
            result,
            Err(AssetCommandError::InvalidProposal(
                AssetProposalValidationError::ContextRevisionMismatch {
                    expected: Revision::new(8),
                    actual: Revision::new(7),
                }
            ))
        );
        assert!(store.appended.is_empty());
    }

    #[test]
    fn rejects_recording_a_proposal_with_another_projects_context() {
        let mut store = FakeJournalStore::at_revision(Revision::new(3));
        let result = handle_asset_command(
            &mut store,
            &pending_proposal_query(),
            AssetCommand::RecordOrganizationProposal {
                project_id: ProjectId::parse("project-2").expect("valid project id"),
                context: context_at(Revision::new(3)),
                proposal: proposal(),
                base_revision: Revision::new(3),
            },
        );
        assert_eq!(
            result,
            Err(AssetCommandError::InvalidProposal(
                AssetProposalValidationError::ContextProjectMismatch
            ))
        );
        assert!(store.appended.is_empty());
    }

    #[test]
    fn confirms_a_proposal_through_the_journal_port() {
        let mut store = FakeJournalStore::at_revision(Revision::new(4));
        let result = handle_asset_command(
            &mut store,
            &pending_proposal_query(),
            AssetCommand::ConfirmOrganizationProposal {
                project_id: project_id(),
                proposal_id: ProposalId::parse("proposal-1").expect("valid proposal id"),
                approval: approval(),
                base_revision: Revision::new(4),
            },
        );

        assert_eq!(result, Ok(Revision::new(5)));
        assert!(matches!(
            &store.appended[0],
            DomainEvent::Asset(AssetEvent::OrganizationConfirmed {
                proposal_id,
                approval,
                ..
            }) if proposal_id.as_str() == "proposal-1"
                && approval.approver_id().as_str() == "user-1"
        ));
    }

    #[test]
    fn rejects_unknown_or_already_confirmed_proposals() {
        let mut store = FakeJournalStore::at_revision(Revision::new(4));
        let result = handle_asset_command(
            &mut store,
            &FakeProposalQuery { state: None },
            AssetCommand::ConfirmOrganizationProposal {
                project_id: project_id(),
                proposal_id: ProposalId::parse("proposal-1").expect("valid proposal id"),
                approval: approval(),
                base_revision: Revision::new(4),
            },
        );
        assert_eq!(result, Err(AssetCommandError::ProposalNotFound));
        assert!(store.appended.is_empty());

        let result = handle_asset_command(
            &mut store,
            &FakeProposalQuery {
                state: Some(proposal_state(
                    project_id(),
                    ProposalId::parse("proposal-1").expect("valid proposal id"),
                    OrganizationProposalStatus::Confirmed,
                    context_digest(),
                )),
            },
            AssetCommand::ConfirmOrganizationProposal {
                project_id: project_id(),
                proposal_id: ProposalId::parse("proposal-1").expect("valid proposal id"),
                approval: approval(),
                base_revision: Revision::new(4),
            },
        );
        assert_eq!(result, Err(AssetCommandError::ProposalAlreadyConfirmed));
        assert!(store.appended.is_empty());
    }

    #[test]
    fn rejects_mismatched_proposal_ownership_and_approval_context() {
        let mut store = FakeJournalStore::at_revision(Revision::new(4));
        let result = handle_asset_command(
            &mut store,
            &FakeProposalQuery {
                state: Some(proposal_state(
                    ProjectId::parse("project-2").expect("valid project id"),
                    ProposalId::parse("proposal-1").expect("valid proposal id"),
                    OrganizationProposalStatus::Pending,
                    context_digest(),
                )),
            },
            AssetCommand::ConfirmOrganizationProposal {
                project_id: project_id(),
                proposal_id: ProposalId::parse("proposal-1").expect("valid proposal id"),
                approval: approval(),
                base_revision: Revision::new(4),
            },
        );
        assert_eq!(result, Err(AssetCommandError::ProposalProjectMismatch));
        assert!(store.appended.is_empty());

        let result = handle_asset_command(
            &mut store,
            &pending_proposal_query(),
            AssetCommand::ConfirmOrganizationProposal {
                project_id: project_id(),
                proposal_id: ProposalId::parse("proposal-1").expect("valid proposal id"),
                approval: ApprovalEvidence::new(
                    ApprovalId::parse("approval-1").expect("valid approval id"),
                    ApproverId::parse("user-1").expect("valid approver id"),
                    ContextDigest::parse("sha256:other").expect("valid digest"),
                ),
                base_revision: Revision::new(4),
            },
        );
        assert_eq!(result, Err(AssetCommandError::ApprovalContextMismatch));
        assert!(store.appended.is_empty());
    }

    #[test]
    fn rejects_mismatched_proposal_id() {
        let mut store = FakeJournalStore::at_revision(Revision::new(4));
        let result = handle_asset_command(
            &mut store,
            &FakeProposalQuery {
                state: Some(proposal_state(
                    project_id(),
                    ProposalId::parse("proposal-2").expect("valid proposal id"),
                    OrganizationProposalStatus::Pending,
                    context_digest(),
                )),
            },
            AssetCommand::ConfirmOrganizationProposal {
                project_id: project_id(),
                proposal_id: ProposalId::parse("proposal-1").expect("valid proposal id"),
                approval: approval(),
                base_revision: Revision::new(4),
            },
        );
        assert_eq!(result, Err(AssetCommandError::ProposalIdMismatch));
        assert!(store.appended.is_empty());
    }

    #[test]
    fn rejects_revision_overflow_and_store_revision_mismatch() {
        let mut store = FakeJournalStore::at_revision(Revision::new(u64::MAX));
        let result = handle_asset_command(
            &mut store,
            &pending_proposal_query(),
            AssetCommand::Register {
                project_id: project_id(),
                asset: asset(),
                base_revision: Revision::new(u64::MAX),
            },
        );
        assert_eq!(
            result,
            Err(AssetCommandError::Application(ApplicationError::Domain(
                DomainError::RevisionOverflow
            )))
        );
        assert!(store.appended.is_empty());

        let mut store = FakeJournalStore {
            revision: Revision::new(4),
            appended: vec![],
            returned_revision: Some(Revision::new(6)),
            append_error: None,
        };
        let result = handle_asset_command(
            &mut store,
            &pending_proposal_query(),
            AssetCommand::Register {
                project_id: project_id(),
                asset: asset(),
                base_revision: Revision::new(4),
            },
        );
        assert_eq!(
            result,
            Err(AssetCommandError::Application(
                ApplicationError::StoreRevisionMismatch {
                    expected: Revision::new(5),
                    actual: Revision::new(6),
                }
            ))
        );
    }
}
