use crate::{DomainError, ProjectId, Revision};
use std::collections::HashSet;

fn parse_identifier(value: impl Into<String>, kind: &'static str) -> Result<String, DomainError> {
    let value = value.into();
    if value.trim().is_empty() {
        return Err(DomainError::EmptyIdentifier(kind));
    }
    if value.trim() != value {
        return Err(DomainError::SurroundingWhitespace(kind));
    }
    Ok(value)
}

macro_rules! identifier {
    ($name:ident, $kind:literal) => {
        #[derive(Clone, Debug, Eq, Hash, PartialEq)]
        pub struct $name(String);

        impl $name {
            pub fn parse(value: impl Into<String>) -> Result<Self, DomainError> {
                parse_identifier(value, $kind).map(Self)
            }

            pub fn as_str(&self) -> &str {
                &self.0
            }
        }
    };
}

identifier!(AssetId, "asset");
identifier!(AssetSourceId, "asset source");
identifier!(ProposalId, "organization proposal");
identifier!(VirtualCollectionId, "virtual collection");
identifier!(ApprovalId, "approval");
identifier!(ApproverId, "approver");
identifier!(ContextDigest, "asset context digest");

#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub enum AssetKind {
    Video,
    Audio,
    Image,
    Document,
    Other,
}

#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub enum AssetAvailability {
    Online,
    Offline,
}

#[derive(Clone, Copy, Debug, Eq, PartialEq)]
enum MediaAnalysisStatus {
    Pending,
    Ready,
    Failed,
    NotApplicable,
}

#[derive(Clone, Debug, Eq, PartialEq)]
struct AssetMediaMetadata {
    status: MediaAnalysisStatus,
    safe_error_code: Option<String>,
    pixel_width: Option<u32>,
    pixel_height: Option<u32>,
    audio_sample_rate_hz: Option<u32>,
    thumbnail_key: Option<String>,
}

impl AssetMediaMetadata {
    pub fn pending() -> Self {
        Self {
            status: MediaAnalysisStatus::Pending,
            safe_error_code: None,
            pixel_width: None,
            pixel_height: None,
            audio_sample_rate_hz: None,
            thumbnail_key: None,
        }
    }

    pub fn ready(
        pixel_width: Option<u32>,
        pixel_height: Option<u32>,
        audio_sample_rate_hz: Option<u32>,
        thumbnail_key: Option<String>,
    ) -> Self {
        Self {
            status: MediaAnalysisStatus::Ready,
            safe_error_code: None,
            pixel_width,
            pixel_height,
            audio_sample_rate_hz,
            thumbnail_key,
        }
    }

    pub fn failed(
        safe_error_code: impl Into<String>,
        pixel_width: Option<u32>,
        pixel_height: Option<u32>,
        audio_sample_rate_hz: Option<u32>,
    ) -> Result<Self, DomainError> {
        let safe_error_code = safe_error_code.into();
        if safe_error_code.trim().is_empty() {
            return Err(DomainError::EmptyValue("media safe error code"));
        }
        if safe_error_code.trim() != safe_error_code {
            return Err(DomainError::SurroundingWhitespace("media safe error code"));
        }
        Ok(Self {
            status: MediaAnalysisStatus::Failed,
            safe_error_code: Some(safe_error_code),
            pixel_width,
            pixel_height,
            audio_sample_rate_hz,
            thumbnail_key: None,
        })
    }

    pub fn not_applicable() -> Self {
        Self {
            status: MediaAnalysisStatus::NotApplicable,
            safe_error_code: None,
            pixel_width: None,
            pixel_height: None,
            audio_sample_rate_hz: None,
            thumbnail_key: None,
        }
    }

    pub const fn status(&self) -> MediaAnalysisStatus {
        self.status
    }

    pub fn safe_error_code(&self) -> Option<&str> {
        self.safe_error_code.as_deref()
    }

    pub const fn pixel_width(&self) -> Option<u32> {
        self.pixel_width
    }

    pub const fn pixel_height(&self) -> Option<u32> {
        self.pixel_height
    }

    pub const fn audio_sample_rate_hz(&self) -> Option<u32> {
        self.audio_sample_rate_hz
    }

    pub fn thumbnail_key(&self) -> Option<&str> {
        self.thumbnail_key.as_deref()
    }
}

#[derive(Clone, Debug, Eq, PartialEq)]
pub struct AssetDescriptor {
    asset_id: AssetId,
    source_id: AssetSourceId,
    display_name: String,
    kind: AssetKind,
    duration_us: Option<u64>,
    availability: AssetAvailability,
    source_relative_path: Option<String>,
    file_size_bytes: Option<u64>,
    modified_unix_ms: Option<u64>,
    media_metadata: Box<AssetMediaMetadata>,
}

impl AssetDescriptor {
    pub fn new(
        asset_id: AssetId,
        source_id: AssetSourceId,
        display_name: impl Into<String>,
        kind: AssetKind,
        duration_us: Option<u64>,
    ) -> Result<Self, DomainError> {
        Self::new_with_availability(
            asset_id,
            source_id,
            display_name,
            kind,
            duration_us,
            AssetAvailability::Online,
        )
    }

    pub fn new_with_availability(
        asset_id: AssetId,
        source_id: AssetSourceId,
        display_name: impl Into<String>,
        kind: AssetKind,
        duration_us: Option<u64>,
        availability: AssetAvailability,
    ) -> Result<Self, DomainError> {
        let display_name = display_name.into();
        if display_name.trim().is_empty() {
            return Err(DomainError::EmptyValue("asset display name"));
        }
        if display_name.trim() != display_name {
            return Err(DomainError::SurroundingWhitespace("asset display name"));
        }
        Ok(Self {
            asset_id,
            source_id,
            display_name,
            kind,
            duration_us,
            availability,
            source_relative_path: None,
            file_size_bytes: None,
            modified_unix_ms: None,
            media_metadata: Box::new(AssetMediaMetadata::pending()),
        })
    }

    pub fn with_source_facts(
        mut self,
        source_relative_path: impl Into<String>,
        file_size_bytes: u64,
        modified_unix_ms: u64,
    ) -> Result<Self, DomainError> {
        let source_relative_path = source_relative_path.into();
        if source_relative_path.trim().is_empty() {
            return Err(DomainError::EmptyValue("asset source relative path"));
        }
        if source_relative_path.trim() != source_relative_path {
            return Err(DomainError::SurroundingWhitespace(
                "asset source relative path",
            ));
        }
        self.source_relative_path = Some(source_relative_path);
        self.file_size_bytes = Some(file_size_bytes);
        self.modified_unix_ms = Some(modified_unix_ms);
        Ok(self)
    }

    fn with_media_metadata(mut self, media_metadata: AssetMediaMetadata) -> Self {
        self.media_metadata = Box::new(media_metadata);
        self
    }

    pub fn with_media_ready(
        self,
        pixel_width: Option<u32>,
        pixel_height: Option<u32>,
        audio_sample_rate_hz: Option<u32>,
        thumbnail_key: Option<String>,
    ) -> Self {
        self.with_media_metadata(AssetMediaMetadata::ready(
            pixel_width,
            pixel_height,
            audio_sample_rate_hz,
            thumbnail_key,
        ))
    }

    pub fn with_media_failed(
        self,
        safe_error_code: impl Into<String>,
    ) -> Result<Self, DomainError> {
        self.with_media_failed_details(safe_error_code, None, None, None)
    }

    pub fn with_media_failed_details(
        self,
        safe_error_code: impl Into<String>,
        pixel_width: Option<u32>,
        pixel_height: Option<u32>,
        audio_sample_rate_hz: Option<u32>,
    ) -> Result<Self, DomainError> {
        AssetMediaMetadata::failed(
            safe_error_code,
            pixel_width,
            pixel_height,
            audio_sample_rate_hz,
        )
        .map(|metadata| self.with_media_metadata(metadata))
    }

    pub fn with_media_not_applicable(self) -> Self {
        self.with_media_metadata(AssetMediaMetadata::not_applicable())
    }

    pub fn asset_id(&self) -> &AssetId {
        &self.asset_id
    }

    pub fn source_id(&self) -> &AssetSourceId {
        &self.source_id
    }

    pub fn display_name(&self) -> &str {
        &self.display_name
    }

    pub const fn kind(&self) -> AssetKind {
        self.kind
    }

    pub const fn duration_us(&self) -> Option<u64> {
        self.duration_us
    }

    pub const fn availability(&self) -> AssetAvailability {
        self.availability
    }

    pub fn source_relative_path(&self) -> Option<&str> {
        self.source_relative_path.as_deref()
    }

    pub const fn file_size_bytes(&self) -> Option<u64> {
        self.file_size_bytes
    }

    pub const fn modified_unix_ms(&self) -> Option<u64> {
        self.modified_unix_ms
    }

    pub const fn media_status_code(&self) -> &'static str {
        match self.media_metadata.status() {
            MediaAnalysisStatus::Pending => "PENDING",
            MediaAnalysisStatus::Ready => "READY",
            MediaAnalysisStatus::Failed => "FAILED",
            MediaAnalysisStatus::NotApplicable => "NOT_APPLICABLE",
        }
    }

    pub fn media_safe_error_code(&self) -> Option<&str> {
        self.media_metadata.safe_error_code()
    }

    pub const fn pixel_width(&self) -> Option<u32> {
        self.media_metadata.pixel_width()
    }

    pub const fn pixel_height(&self) -> Option<u32> {
        self.media_metadata.pixel_height()
    }

    pub const fn audio_sample_rate_hz(&self) -> Option<u32> {
        self.media_metadata.audio_sample_rate_hz()
    }

    pub fn thumbnail_key(&self) -> Option<&str> {
        self.media_metadata.thumbnail_key()
    }
}

#[derive(Clone, Debug, Eq, PartialEq)]
pub struct VirtualCollectionProposal {
    collection_id: VirtualCollectionId,
    label: String,
    asset_ids: Vec<AssetId>,
}

impl VirtualCollectionProposal {
    pub fn new(
        collection_id: VirtualCollectionId,
        label: impl Into<String>,
        asset_ids: Vec<AssetId>,
    ) -> Result<Self, DomainError> {
        let label = label.into();
        if label.trim().is_empty() {
            return Err(DomainError::EmptyValue("virtual collection label"));
        }
        if label.trim() != label {
            return Err(DomainError::SurroundingWhitespace(
                "virtual collection label",
            ));
        }
        if asset_ids.is_empty() {
            return Err(DomainError::EmptyAssetSelection);
        }
        let mut unique_asset_ids = HashSet::new();
        if asset_ids
            .iter()
            .any(|asset_id| !unique_asset_ids.insert(asset_id.clone()))
        {
            return Err(DomainError::DuplicateAssetSelection);
        }
        Ok(Self {
            collection_id,
            label,
            asset_ids,
        })
    }

    pub fn collection_id(&self) -> &VirtualCollectionId {
        &self.collection_id
    }

    pub fn label(&self) -> &str {
        &self.label
    }

    pub fn asset_ids(&self) -> &[AssetId] {
        &self.asset_ids
    }
}

#[derive(Clone, Debug, Eq, PartialEq)]
pub struct OrganizationProposal {
    proposal_id: ProposalId,
    context_digest: ContextDigest,
    collections: Vec<VirtualCollectionProposal>,
}

impl OrganizationProposal {
    pub fn new(
        proposal_id: ProposalId,
        context_digest: ContextDigest,
        collections: Vec<VirtualCollectionProposal>,
    ) -> Result<Self, DomainError> {
        if collections.is_empty() {
            return Err(DomainError::EmptyOrganizationProposal);
        }
        let mut collection_ids = HashSet::new();
        let mut asset_ids = HashSet::new();
        for collection in &collections {
            if !collection_ids.insert(collection.collection_id().clone()) {
                return Err(DomainError::DuplicateVirtualCollection);
            }
            if collection
                .asset_ids()
                .iter()
                .any(|asset_id| !asset_ids.insert(asset_id.clone()))
            {
                return Err(DomainError::DuplicateAssetSelection);
            }
        }
        Ok(Self {
            proposal_id,
            context_digest,
            collections,
        })
    }

    pub fn proposal_id(&self) -> &ProposalId {
        &self.proposal_id
    }

    pub fn context_digest(&self) -> &ContextDigest {
        &self.context_digest
    }

    pub fn collections(&self) -> &[VirtualCollectionProposal] {
        &self.collections
    }

    pub fn asset_ids(&self) -> impl Iterator<Item = &AssetId> {
        self.collections
            .iter()
            .flat_map(VirtualCollectionProposal::asset_ids)
    }

    pub const fn physical_file_changes(&self) -> bool {
        false
    }

    pub const fn requires_approval(&self) -> bool {
        true
    }
}

#[derive(Clone, Debug, Eq, PartialEq)]
pub struct ApprovalEvidence {
    approval_id: ApprovalId,
    approver_id: ApproverId,
    context_digest: ContextDigest,
}

impl ApprovalEvidence {
    pub fn new(
        approval_id: ApprovalId,
        approver_id: ApproverId,
        context_digest: ContextDigest,
    ) -> Self {
        Self {
            approval_id,
            approver_id,
            context_digest,
        }
    }

    pub fn approval_id(&self) -> &ApprovalId {
        &self.approval_id
    }

    pub fn approver_id(&self) -> &ApproverId {
        &self.approver_id
    }

    pub fn context_digest(&self) -> &ContextDigest {
        &self.context_digest
    }
}

#[derive(Clone, Debug, Eq, PartialEq)]
pub enum AssetEvent {
    SourceIndexed {
        project_id: ProjectId,
        source_id: AssetSourceId,
        assets: Vec<AssetDescriptor>,
        base_revision: Revision,
        resulting_revision: Revision,
    },
    Registered {
        project_id: ProjectId,
        asset: AssetDescriptor,
        base_revision: Revision,
        resulting_revision: Revision,
    },
    OrganizationProposed {
        project_id: ProjectId,
        proposal: OrganizationProposal,
        base_revision: Revision,
        resulting_revision: Revision,
    },
    OrganizationConfirmed {
        project_id: ProjectId,
        proposal_id: ProposalId,
        approval: ApprovalEvidence,
        base_revision: Revision,
        resulting_revision: Revision,
    },
}

#[cfg(test)]
mod tests {
    use super::{
        AssetDescriptor, AssetId, AssetKind, AssetSourceId, ContextDigest, OrganizationProposal,
        ProposalId, VirtualCollectionId, VirtualCollectionProposal,
    };
    use crate::DomainError;

    #[test]
    fn asset_descriptor_rejects_blank_display_name() {
        assert_eq!(
            AssetDescriptor::new(
                AssetId::parse("asset-1").expect("valid id"),
                AssetSourceId::parse("source-1").expect("valid source id"),
                " ",
                AssetKind::Video,
                Some(1_000_000),
            ),
            Err(DomainError::EmptyValue("asset display name"))
        );
    }

    #[test]
    fn organization_proposal_is_virtual_and_requires_approval() {
        let collection = VirtualCollectionProposal::new(
            VirtualCollectionId::parse("collection-1").expect("valid id"),
            "Interview selects",
            vec![AssetId::parse("asset-1").expect("valid id")],
        )
        .expect("valid collection");
        let proposal = OrganizationProposal::new(
            ProposalId::parse("proposal-1").expect("valid id"),
            ContextDigest::parse("sha256:context-1").expect("valid context digest"),
            vec![collection],
        )
        .expect("valid proposal");

        assert!(!proposal.physical_file_changes());
        assert!(proposal.requires_approval());
    }

    #[test]
    fn virtual_collection_rejects_duplicate_assets() {
        let asset_id = AssetId::parse("asset-1").expect("valid id");
        assert_eq!(
            VirtualCollectionProposal::new(
                VirtualCollectionId::parse("collection-1").expect("valid id"),
                "Interview selects",
                vec![asset_id.clone(), asset_id],
            ),
            Err(DomainError::DuplicateAssetSelection)
        );
    }

    #[test]
    fn organization_proposal_rejects_duplicate_collection_ids() {
        let collection_id = VirtualCollectionId::parse("collection-1").expect("valid id");
        let first = VirtualCollectionProposal::new(
            collection_id.clone(),
            "Interview selects",
            vec![AssetId::parse("asset-1").expect("valid id")],
        )
        .expect("valid collection");
        let second = VirtualCollectionProposal::new(
            collection_id,
            "B-roll",
            vec![AssetId::parse("asset-2").expect("valid id")],
        )
        .expect("valid collection");

        assert_eq!(
            OrganizationProposal::new(
                ProposalId::parse("proposal-1").expect("valid id"),
                ContextDigest::parse("sha256:context-1").expect("valid context digest"),
                vec![first, second],
            ),
            Err(DomainError::DuplicateVirtualCollection)
        );
    }

    #[test]
    fn organization_proposal_rejects_assets_reused_across_collections() {
        let asset_id = AssetId::parse("asset-1").expect("valid id");
        let first = VirtualCollectionProposal::new(
            VirtualCollectionId::parse("collection-1").expect("valid id"),
            "Interview selects",
            vec![asset_id.clone()],
        )
        .expect("valid collection");
        let second = VirtualCollectionProposal::new(
            VirtualCollectionId::parse("collection-2").expect("valid id"),
            "B-roll",
            vec![asset_id],
        )
        .expect("valid collection");

        assert_eq!(
            OrganizationProposal::new(
                ProposalId::parse("proposal-1").expect("valid id"),
                ContextDigest::parse("sha256:context-1").expect("valid context digest"),
                vec![first, second],
            ),
            Err(DomainError::DuplicateAssetSelection)
        );
    }
}
