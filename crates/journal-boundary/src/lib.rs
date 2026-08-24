use rusqlite::{
    Connection, OptionalExtension, Row, Transaction, TransactionBehavior, params, params_from_iter,
    types::Value as SqlValue,
};
use serde_json::{Value, json};
use sha2::{Digest, Sha256};
use shadowstudio_domain_kernel::{
    ApprovalEvidence, ApprovalId, ApproverId, AssetAvailability, AssetDescriptor, AssetEvent,
    AssetId, AssetKind, AssetSourceId, ContextDigest, DomainError, DomainEvent,
    OrganizationProposal, ProjectId, ProposalId, Revision, VirtualCollectionId,
    VirtualCollectionProposal,
};
use shadowstudio_ports::{
    AssetProjectionQuery, AssetProjectionSlice, AssetSearchQuery, JournalStore,
    OrganizationProposalQuery, OrganizationProposalState, OrganizationProposalStatus,
    VirtualCollectionProjection, VirtualCollectionProjectionQuery,
};
use std::error::Error;
use std::fmt::{Display, Formatter};
use std::path::Path;
use std::time::Duration;

pub struct JournalOwnerBoundary;

pub fn requires_journal_store_port<T: JournalStore>() {}

#[derive(Debug)]
pub enum SqliteAssetStoreError {
    Sqlite(rusqlite::Error),
    Domain(DomainError),
    RevisionConflict {
        expected: Revision,
        actual: Revision,
    },
    EmptyAppend,
    EventProjectMismatch,
    EventRevisionMismatch,
    SourceAssetMismatch {
        expected: AssetSourceId,
        actual: AssetSourceId,
    },
    SourceSnapshotContainsOffline(AssetId),
    DuplicateSourceAsset(AssetId),
    ProposalNotPending(ProposalId),
    IncompleteProposalConfirmation(ProposalId),
    NumericOutOfRange(&'static str),
    UnknownAssetKind(String),
    UnknownAvailability(String),
    UnknownMediaStatus(String),
    UnknownProposalStatus(String),
}

impl Display for SqliteAssetStoreError {
    fn fmt(&self, formatter: &mut Formatter<'_>) -> std::fmt::Result {
        match self {
            Self::Sqlite(error) => Display::fmt(error, formatter),
            Self::Domain(error) => Display::fmt(error, formatter),
            Self::RevisionConflict { expected, actual } => write!(
                formatter,
                "revision conflict: expected {}, actual {}",
                expected.value(),
                actual.value()
            ),
            Self::EmptyAppend => formatter.write_str("journal append must contain an event"),
            Self::EventProjectMismatch => {
                formatter.write_str("journal event belongs to another project")
            }
            Self::EventRevisionMismatch => {
                formatter.write_str("journal event revision does not match the append")
            }
            Self::SourceAssetMismatch { expected, actual } => write!(
                formatter,
                "source snapshot expected assets from {}, found {}",
                expected.as_str(),
                actual.as_str()
            ),
            Self::SourceSnapshotContainsOffline(asset_id) => write!(
                formatter,
                "source snapshot contains offline asset {}",
                asset_id.as_str()
            ),
            Self::DuplicateSourceAsset(asset_id) => write!(
                formatter,
                "source snapshot contains duplicate asset {}",
                asset_id.as_str()
            ),
            Self::ProposalNotPending(proposal_id) => write!(
                formatter,
                "organization proposal {} is missing or not pending",
                proposal_id.as_str()
            ),
            Self::IncompleteProposalConfirmation(proposal_id) => write!(
                formatter,
                "organization proposal {} has incomplete confirmation metadata",
                proposal_id.as_str()
            ),
            Self::NumericOutOfRange(field) => write!(formatter, "{field} exceeds SQLite i64"),
            Self::UnknownAssetKind(value) => write!(formatter, "unknown asset kind {value}"),
            Self::UnknownAvailability(value) => {
                write!(formatter, "unknown asset availability {value}")
            }
            Self::UnknownMediaStatus(value) => {
                write!(formatter, "unknown asset media status {value}")
            }
            Self::UnknownProposalStatus(value) => {
                write!(formatter, "unknown organization proposal status {value}")
            }
        }
    }
}

impl Error for SqliteAssetStoreError {
    fn source(&self) -> Option<&(dyn Error + 'static)> {
        match self {
            Self::Sqlite(error) => Some(error),
            Self::Domain(error) => Some(error),
            _ => None,
        }
    }
}

impl From<rusqlite::Error> for SqliteAssetStoreError {
    fn from(error: rusqlite::Error) -> Self {
        Self::Sqlite(error)
    }
}

impl From<DomainError> for SqliteAssetStoreError {
    fn from(error: DomainError) -> Self {
        Self::Domain(error)
    }
}

pub struct SqliteAssetStore {
    connection: Connection,
    fts5_available: bool,
}

impl SqliteAssetStore {
    pub fn open(path: impl AsRef<Path>) -> Result<Self, SqliteAssetStoreError> {
        let mut connection = Connection::open(path)?;
        connection.busy_timeout(Duration::from_secs(5))?;
        connection.pragma_update(None, "foreign_keys", "ON")?;
        connection.execute_batch(
            "
            PRAGMA journal_mode=WAL;
            PRAGMA synchronous=NORMAL;
            CREATE TABLE IF NOT EXISTS project_revision (
                project_id TEXT PRIMARY KEY,
                revision INTEGER NOT NULL CHECK (revision >= 0)
            );
            CREATE TABLE IF NOT EXISTS operation_journal (
                project_id TEXT NOT NULL,
                revision INTEGER NOT NULL CHECK (revision > 0),
                sequence INTEGER NOT NULL CHECK (sequence >= 0),
                event_type TEXT NOT NULL,
                payload TEXT NOT NULL,
                PRIMARY KEY (project_id, revision, sequence)
            );
            CREATE TABLE IF NOT EXISTS asset_projection (
                project_id TEXT NOT NULL,
                asset_id TEXT NOT NULL,
                source_id TEXT NOT NULL,
                display_name TEXT NOT NULL,
                kind TEXT NOT NULL,
                duration_us INTEGER,
                availability TEXT NOT NULL,
                source_relative_path TEXT,
                file_size_bytes INTEGER,
                modified_unix_ms INTEGER,
                media_status TEXT NOT NULL DEFAULT 'PENDING',
                media_error_code TEXT,
                pixel_width INTEGER,
                pixel_height INTEGER,
                audio_sample_rate_hz INTEGER,
                thumbnail_key TEXT,
                revision INTEGER NOT NULL CHECK (revision > 0),
                PRIMARY KEY (project_id, asset_id)
            );
            CREATE INDEX IF NOT EXISTS asset_projection_source
                ON asset_projection(project_id, source_id);
            CREATE INDEX IF NOT EXISTS asset_projection_name
                ON asset_projection(project_id, display_name COLLATE NOCASE, asset_id);
            CREATE TABLE IF NOT EXISTS organization_proposal (
                project_id TEXT NOT NULL,
                proposal_id TEXT NOT NULL,
                context_digest TEXT NOT NULL,
                status TEXT NOT NULL CHECK (status IN ('PENDING', 'CONFIRMED')),
                proposed_revision INTEGER NOT NULL CHECK (proposed_revision > 0),
                confirmed_revision INTEGER CHECK (confirmed_revision > 0),
                approval_id TEXT,
                approver_id TEXT,
                PRIMARY KEY (project_id, proposal_id)
            );
            CREATE TABLE IF NOT EXISTS organization_proposal_collection (
                project_id TEXT NOT NULL,
                proposal_id TEXT NOT NULL,
                collection_id TEXT NOT NULL,
                label TEXT NOT NULL,
                collection_order INTEGER NOT NULL CHECK (collection_order >= 0),
                PRIMARY KEY (project_id, proposal_id, collection_id),
                UNIQUE (project_id, proposal_id, collection_order),
                FOREIGN KEY (project_id, proposal_id)
                    REFERENCES organization_proposal(project_id, proposal_id)
                    ON DELETE CASCADE
            );
            CREATE TABLE IF NOT EXISTS organization_proposal_membership (
                project_id TEXT NOT NULL,
                proposal_id TEXT NOT NULL,
                collection_id TEXT NOT NULL,
                asset_id TEXT NOT NULL,
                asset_order INTEGER NOT NULL CHECK (asset_order >= 0),
                PRIMARY KEY (project_id, proposal_id, collection_id, asset_id),
                UNIQUE (project_id, proposal_id, collection_id, asset_order),
                FOREIGN KEY (project_id, proposal_id, collection_id)
                    REFERENCES organization_proposal_collection(project_id, proposal_id, collection_id)
                    ON DELETE CASCADE
            );
            CREATE TABLE IF NOT EXISTS virtual_collection_projection (
                project_id TEXT NOT NULL,
                collection_id TEXT NOT NULL,
                proposal_id TEXT NOT NULL,
                label TEXT NOT NULL,
                materialized_revision INTEGER NOT NULL CHECK (materialized_revision > 0),
                collection_order INTEGER NOT NULL CHECK (collection_order >= 0),
                PRIMARY KEY (project_id, collection_id),
                UNIQUE (project_id, proposal_id, collection_order),
                FOREIGN KEY (project_id, proposal_id)
                    REFERENCES organization_proposal(project_id, proposal_id)
            );
            CREATE TABLE IF NOT EXISTS virtual_collection_membership (
                project_id TEXT NOT NULL,
                collection_id TEXT NOT NULL,
                asset_id TEXT NOT NULL,
                asset_order INTEGER NOT NULL CHECK (asset_order >= 0),
                PRIMARY KEY (project_id, collection_id, asset_id),
                UNIQUE (project_id, collection_id, asset_order),
                FOREIGN KEY (project_id, collection_id)
                    REFERENCES virtual_collection_projection(project_id, collection_id)
                    ON DELETE CASCADE
            );
            CREATE INDEX IF NOT EXISTS organization_proposal_status
                ON organization_proposal(project_id, status, proposed_revision, proposal_id);
            CREATE INDEX IF NOT EXISTS virtual_collection_projection_order
                ON virtual_collection_projection(
                    project_id, materialized_revision, collection_order, collection_id
                );
            CREATE INDEX IF NOT EXISTS virtual_collection_membership_asset
                ON virtual_collection_membership(project_id, asset_id, collection_id);
            ",
        )?;
        ensure_asset_projection_columns(&connection)?;
        let fts5_available = initialize_asset_projection_fts(&mut connection);
        Ok(Self {
            connection,
            fts5_available,
        })
    }

    pub const fn fts5_available(&self) -> bool {
        self.fts5_available
    }

    pub fn journal_mode(&self) -> Result<String, SqliteAssetStoreError> {
        self.connection
            .query_row("PRAGMA journal_mode", [], |row| row.get(0))
            .map_err(Into::into)
    }

    pub fn journal_entry_count(
        &self,
        project_id: &ProjectId,
    ) -> Result<u64, SqliteAssetStoreError> {
        let count = self.connection.query_row(
            "SELECT COUNT(*) FROM operation_journal WHERE project_id = ?1",
            [project_id.as_str()],
            |row| row.get::<_, i64>(0),
        )?;
        u64::try_from(count).map_err(|_| SqliteAssetStoreError::NumericOutOfRange("journal count"))
    }

    pub fn asset_by_id(
        &self,
        project_id: &ProjectId,
        asset_id: &AssetId,
    ) -> Result<Option<AssetDescriptor>, SqliteAssetStoreError> {
        let row = self
            .connection
            .query_row(
                "
                SELECT
                    asset_id, source_id, display_name, kind, duration_us, availability,
                    source_relative_path, file_size_bytes, modified_unix_ms, media_status,
                    media_error_code, pixel_width, pixel_height, audio_sample_rate_hz,
                    thumbnail_key
                FROM asset_projection
                WHERE project_id = ?1 AND asset_id = ?2
                ",
                params![project_id.as_str(), asset_id.as_str()],
                read_asset_projection_row,
            )
            .optional()?;
        row.map(decode_asset_projection_row).transpose()
    }

    fn transaction_revision(
        transaction: &Transaction<'_>,
        project_id: &ProjectId,
    ) -> Result<Revision, SqliteAssetStoreError> {
        let revision = transaction
            .query_row(
                "SELECT revision FROM project_revision WHERE project_id = ?1",
                [project_id.as_str()],
                |row| row.get::<_, i64>(0),
            )
            .optional()?
            .unwrap_or(0);
        Ok(Revision::new(u64::try_from(revision).map_err(|_| {
            SqliteAssetStoreError::NumericOutOfRange("project revision")
        })?))
    }

    fn apply_source_index(
        transaction: &Transaction<'_>,
        project_id: &ProjectId,
        source_id: &AssetSourceId,
        assets: &[AssetDescriptor],
        resulting_revision: Revision,
    ) -> Result<(), SqliteAssetStoreError> {
        transaction.execute(
            "
            UPDATE asset_projection
            SET availability = 'OFFLINE', revision = ?3
            WHERE project_id = ?1 AND source_id = ?2
            ",
            params![
                project_id.as_str(),
                source_id.as_str(),
                to_i64(resulting_revision.value(), "resulting revision")?
            ],
        )?;

        for asset in assets {
            Self::upsert_asset(transaction, project_id, asset, resulting_revision)?;
        }
        Ok(())
    }

    fn upsert_asset(
        transaction: &Transaction<'_>,
        project_id: &ProjectId,
        asset: &AssetDescriptor,
        resulting_revision: Revision,
    ) -> Result<(), SqliteAssetStoreError> {
        let duration_us = asset
            .duration_us()
            .map(|value| to_i64(value, "asset duration"))
            .transpose()?;
        let file_size_bytes = asset
            .file_size_bytes()
            .map(|value| to_i64(value, "asset file size"))
            .transpose()?;
        let modified_unix_ms = asset
            .modified_unix_ms()
            .map(|value| to_i64(value, "asset modified time"))
            .transpose()?;
        transaction.execute(
            "
            INSERT INTO asset_projection (
                project_id, asset_id, source_id, display_name, kind,
                duration_us, availability, source_relative_path, file_size_bytes,
                modified_unix_ms, media_status, media_error_code, pixel_width,
                pixel_height, audio_sample_rate_hz, thumbnail_key, revision
            ) VALUES (
                ?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9,
                ?10, ?11, ?12, ?13, ?14, ?15, ?16, ?17
            )
            ON CONFLICT(project_id, asset_id) DO UPDATE SET
                source_id = excluded.source_id,
                display_name = excluded.display_name,
                kind = excluded.kind,
                duration_us = excluded.duration_us,
                availability = excluded.availability,
                source_relative_path = excluded.source_relative_path,
                file_size_bytes = excluded.file_size_bytes,
                modified_unix_ms = excluded.modified_unix_ms,
                media_status = excluded.media_status,
                media_error_code = excluded.media_error_code,
                pixel_width = excluded.pixel_width,
                pixel_height = excluded.pixel_height,
                audio_sample_rate_hz = excluded.audio_sample_rate_hz,
                thumbnail_key = excluded.thumbnail_key,
                revision = excluded.revision
            ",
            params![
                project_id.as_str(),
                asset.asset_id().as_str(),
                asset.source_id().as_str(),
                asset.display_name(),
                asset_kind_wire(asset.kind()),
                duration_us,
                availability_wire(asset.availability()),
                asset.source_relative_path(),
                file_size_bytes,
                modified_unix_ms,
                asset.media_status_code(),
                asset.media_safe_error_code(),
                asset.pixel_width(),
                asset.pixel_height(),
                asset.audio_sample_rate_hz(),
                asset.thumbnail_key(),
                to_i64(resulting_revision.value(), "resulting revision")?
            ],
        )?;
        Ok(())
    }

    fn persist_organization_proposal(
        transaction: &Transaction<'_>,
        project_id: &ProjectId,
        proposal: &OrganizationProposal,
        resulting_revision: Revision,
    ) -> Result<(), SqliteAssetStoreError> {
        transaction.execute(
            "
            INSERT INTO organization_proposal (
                project_id, proposal_id, context_digest, status, proposed_revision
            ) VALUES (?1, ?2, ?3, 'PENDING', ?4)
            ",
            params![
                project_id.as_str(),
                proposal.proposal_id().as_str(),
                proposal.context_digest().as_str(),
                to_i64(resulting_revision.value(), "proposal revision")?
            ],
        )?;
        for (collection_order, collection) in proposal.collections().iter().enumerate() {
            transaction.execute(
                "
                INSERT INTO organization_proposal_collection (
                    project_id, proposal_id, collection_id, label, collection_order
                ) VALUES (?1, ?2, ?3, ?4, ?5)
                ",
                params![
                    project_id.as_str(),
                    proposal.proposal_id().as_str(),
                    collection.collection_id().as_str(),
                    collection.label(),
                    to_i64(collection_order as u64, "collection order")?
                ],
            )?;
            for (asset_order, asset_id) in collection.asset_ids().iter().enumerate() {
                transaction.execute(
                    "
                    INSERT INTO organization_proposal_membership (
                        project_id, proposal_id, collection_id, asset_id, asset_order
                    ) VALUES (?1, ?2, ?3, ?4, ?5)
                    ",
                    params![
                        project_id.as_str(),
                        proposal.proposal_id().as_str(),
                        collection.collection_id().as_str(),
                        asset_id.as_str(),
                        to_i64(asset_order as u64, "asset order")?
                    ],
                )?;
            }
        }
        Ok(())
    }

    fn materialize_organization_proposal(
        transaction: &Transaction<'_>,
        project_id: &ProjectId,
        proposal_id: &ProposalId,
        approval: &ApprovalEvidence,
        resulting_revision: Revision,
    ) -> Result<(), SqliteAssetStoreError> {
        let updated = transaction.execute(
            "
            UPDATE organization_proposal
            SET status = 'CONFIRMED',
                confirmed_revision = ?4,
                approval_id = ?5,
                approver_id = ?6
            WHERE project_id = ?1
              AND proposal_id = ?2
              AND context_digest = ?3
              AND status = 'PENDING'
            ",
            params![
                project_id.as_str(),
                proposal_id.as_str(),
                approval.context_digest().as_str(),
                to_i64(resulting_revision.value(), "confirmation revision")?,
                approval.approval_id().as_str(),
                approval.approver_id().as_str()
            ],
        )?;
        if updated != 1 {
            return Err(SqliteAssetStoreError::ProposalNotPending(
                proposal_id.clone(),
            ));
        }

        transaction.execute(
            "
            INSERT INTO virtual_collection_projection (
                project_id, collection_id, proposal_id, label,
                materialized_revision, collection_order
            )
            SELECT
                project_id, collection_id, proposal_id, label, ?3, collection_order
            FROM organization_proposal_collection
            WHERE project_id = ?1 AND proposal_id = ?2
            ",
            params![
                project_id.as_str(),
                proposal_id.as_str(),
                to_i64(resulting_revision.value(), "materialized revision")?
            ],
        )?;
        transaction.execute(
            "
            INSERT INTO virtual_collection_membership (
                project_id, collection_id, asset_id, asset_order
            )
            SELECT project_id, collection_id, asset_id, asset_order
            FROM organization_proposal_membership
            WHERE project_id = ?1 AND proposal_id = ?2
            ",
            params![project_id.as_str(), proposal_id.as_str()],
        )?;
        Ok(())
    }
}

struct AssetProjectionRecord {
    asset_id: String,
    source_id: String,
    display_name: String,
    kind: String,
    duration_us: Option<i64>,
    availability: String,
    source_relative_path: Option<String>,
    file_size_bytes: Option<i64>,
    modified_unix_ms: Option<i64>,
    media_status: String,
    media_error_code: Option<String>,
    pixel_width: Option<i64>,
    pixel_height: Option<i64>,
    audio_sample_rate_hz: Option<i64>,
    thumbnail_key: Option<String>,
}

fn read_asset_projection_row(row: &Row<'_>) -> rusqlite::Result<AssetProjectionRecord> {
    Ok(AssetProjectionRecord {
        asset_id: row.get(0)?,
        source_id: row.get(1)?,
        display_name: row.get(2)?,
        kind: row.get(3)?,
        duration_us: row.get(4)?,
        availability: row.get(5)?,
        source_relative_path: row.get(6)?,
        file_size_bytes: row.get(7)?,
        modified_unix_ms: row.get(8)?,
        media_status: row.get(9)?,
        media_error_code: row.get(10)?,
        pixel_width: row.get(11)?,
        pixel_height: row.get(12)?,
        audio_sample_rate_hz: row.get(13)?,
        thumbnail_key: row.get(14)?,
    })
}

fn decode_asset_projection_row(
    row: AssetProjectionRecord,
) -> Result<AssetDescriptor, SqliteAssetStoreError> {
    let mut asset = AssetDescriptor::new_with_availability(
        AssetId::parse(row.asset_id)?,
        AssetSourceId::parse(row.source_id)?,
        row.display_name.clone(),
        parse_asset_kind(&row.kind)?,
        optional_u64(row.duration_us, "asset duration")?,
        parse_availability(&row.availability)?,
    )?;
    if let (Some(relative_path), Some(file_size_bytes), Some(modified_unix_ms)) = (
        row.source_relative_path,
        optional_u64(row.file_size_bytes, "asset file size")?,
        optional_u64(row.modified_unix_ms, "asset modified time")?,
    ) {
        asset = asset.with_source_facts(relative_path, file_size_bytes, modified_unix_ms)?;
    }
    asset = match row.media_status.as_str() {
        "PENDING" => asset,
        "READY" => asset.with_media_ready(
            optional_u32(row.pixel_width, "asset pixel width")?,
            optional_u32(row.pixel_height, "asset pixel height")?,
            optional_u32(row.audio_sample_rate_hz, "asset audio sample rate")?,
            row.thumbnail_key,
        ),
        "FAILED" => asset.with_media_failed(
            row.media_error_code
                .unwrap_or_else(|| "MEDIA_PROBE_FAILED".to_owned()),
        )?,
        "NOT_APPLICABLE" => asset.with_media_not_applicable(),
        value => return Err(SqliteAssetStoreError::UnknownMediaStatus(value.to_owned())),
    };
    Ok(asset)
}

fn ensure_asset_projection_columns(connection: &Connection) -> Result<(), SqliteAssetStoreError> {
    let mut statement = connection.prepare("PRAGMA table_info(asset_projection)")?;
    let columns = statement
        .query_map([], |row| row.get::<_, String>(1))?
        .collect::<Result<std::collections::HashSet<_>, _>>()?;
    let additions = [
        ("source_relative_path", "TEXT"),
        ("file_size_bytes", "INTEGER"),
        ("modified_unix_ms", "INTEGER"),
        ("media_status", "TEXT NOT NULL DEFAULT 'PENDING'"),
        ("media_error_code", "TEXT"),
        ("pixel_width", "INTEGER"),
        ("pixel_height", "INTEGER"),
        ("audio_sample_rate_hz", "INTEGER"),
        ("thumbnail_key", "TEXT"),
    ];
    for (column, definition) in additions {
        if !columns.contains(column) {
            connection.execute(
                &format!("ALTER TABLE asset_projection ADD COLUMN {column} {definition}"),
                [],
            )?;
        }
    }
    Ok(())
}

fn initialize_asset_projection_fts(connection: &mut Connection) -> bool {
    let compile_option_enabled = connection
        .query_row(
            "SELECT sqlite_compileoption_used('ENABLE_FTS5')",
            [],
            |row| row.get::<_, i64>(0),
        )
        .map(|value| value == 1)
        .unwrap_or(false);
    if !compile_option_enabled {
        return false;
    }

    let result = (|| -> Result<(), rusqlite::Error> {
        let transaction = connection.transaction_with_behavior(TransactionBehavior::Immediate)?;
        transaction.execute_batch(
            "
            CREATE VIRTUAL TABLE IF NOT EXISTS asset_projection_fts USING fts5(
                project_id UNINDEXED,
                asset_id UNINDEXED,
                display_name,
                tokenize = 'unicode61 remove_diacritics 2'
            );
            CREATE TRIGGER IF NOT EXISTS asset_projection_fts_insert
            AFTER INSERT ON asset_projection
            BEGIN
                INSERT INTO asset_projection_fts(project_id, asset_id, display_name)
                VALUES (new.project_id, new.asset_id, new.display_name);
            END;
            CREATE TRIGGER IF NOT EXISTS asset_projection_fts_delete
            AFTER DELETE ON asset_projection
            BEGIN
                DELETE FROM asset_projection_fts
                WHERE project_id = old.project_id AND asset_id = old.asset_id;
            END;
            CREATE TRIGGER IF NOT EXISTS asset_projection_fts_update
            AFTER UPDATE OF project_id, asset_id, display_name ON asset_projection
            BEGIN
                DELETE FROM asset_projection_fts
                WHERE project_id = old.project_id AND asset_id = old.asset_id;
                INSERT INTO asset_projection_fts(project_id, asset_id, display_name)
                VALUES (new.project_id, new.asset_id, new.display_name);
            END;
            DELETE FROM asset_projection_fts;
            INSERT INTO asset_projection_fts(project_id, asset_id, display_name)
            SELECT project_id, asset_id, display_name
            FROM asset_projection;
            ",
        )?;
        transaction.commit()
    })();
    result.is_ok()
}

impl JournalStore for SqliteAssetStore {
    type Error = SqliteAssetStoreError;

    fn current_revision(&self, project_id: &ProjectId) -> Result<Revision, Self::Error> {
        let revision = self
            .connection
            .query_row(
                "SELECT revision FROM project_revision WHERE project_id = ?1",
                [project_id.as_str()],
                |row| row.get::<_, i64>(0),
            )
            .optional()?
            .unwrap_or(0);
        Ok(Revision::new(u64::try_from(revision).map_err(|_| {
            SqliteAssetStoreError::NumericOutOfRange("project revision")
        })?))
    }

    fn append(
        &mut self,
        project_id: &ProjectId,
        expected_revision: Revision,
        events: &[DomainEvent],
    ) -> Result<Revision, Self::Error> {
        if events.is_empty() {
            return Err(SqliteAssetStoreError::EmptyAppend);
        }
        let resulting_revision = expected_revision.next()?;
        let transaction = self
            .connection
            .transaction_with_behavior(TransactionBehavior::Immediate)?;
        let actual_revision = Self::transaction_revision(&transaction, project_id)?;
        if actual_revision != expected_revision {
            return Err(SqliteAssetStoreError::RevisionConflict {
                expected: expected_revision,
                actual: actual_revision,
            });
        }

        for (sequence, event) in events.iter().enumerate() {
            validate_event(event, project_id, expected_revision, resulting_revision)?;
            let (event_type, payload) = event_payload(event)?;
            transaction.execute(
                "
                INSERT INTO operation_journal (
                    project_id, revision, sequence, event_type, payload
                ) VALUES (?1, ?2, ?3, ?4, ?5)
                ",
                params![
                    project_id.as_str(),
                    to_i64(resulting_revision.value(), "resulting revision")?,
                    to_i64(sequence as u64, "journal sequence")?,
                    event_type,
                    payload.to_string()
                ],
            )?;
            if let DomainEvent::Asset(AssetEvent::SourceIndexed {
                source_id, assets, ..
            }) = event
            {
                Self::apply_source_index(
                    &transaction,
                    project_id,
                    source_id,
                    assets,
                    resulting_revision,
                )?;
            } else if let DomainEvent::Asset(AssetEvent::Registered { asset, .. }) = event {
                Self::upsert_asset(&transaction, project_id, asset, resulting_revision)?;
            } else if let DomainEvent::Asset(AssetEvent::OrganizationProposed {
                proposal, ..
            }) = event
            {
                Self::persist_organization_proposal(
                    &transaction,
                    project_id,
                    proposal,
                    resulting_revision,
                )?;
            } else if let DomainEvent::Asset(AssetEvent::OrganizationConfirmed {
                proposal_id,
                approval,
                ..
            }) = event
            {
                Self::materialize_organization_proposal(
                    &transaction,
                    project_id,
                    proposal_id,
                    approval,
                    resulting_revision,
                )?;
            }
        }

        transaction.execute(
            "
            INSERT INTO project_revision(project_id, revision)
            VALUES (?1, ?2)
            ON CONFLICT(project_id) DO UPDATE SET revision = excluded.revision
            ",
            params![
                project_id.as_str(),
                to_i64(resulting_revision.value(), "resulting revision")?
            ],
        )?;
        transaction.commit()?;
        Ok(resulting_revision)
    }
}

impl AssetProjectionQuery for SqliteAssetStore {
    type Error = SqliteAssetStoreError;

    fn search_assets(
        &self,
        project_id: &ProjectId,
        query: &AssetSearchQuery,
    ) -> Result<AssetProjectionSlice, Self::Error> {
        let revision = self.current_revision(project_id)?;
        let fts_expression = fts_query_expression(query.text());
        let (search_mode, degradation) = if query.text().is_empty() {
            ("PROJECTION_SCAN", None)
        } else if self.fts5_available {
            if fts_expression.is_some() {
                ("FTS5", None)
            } else {
                ("LIKE_FALLBACK", Some("QUERY_NOT_TOKENIZABLE"))
            }
        } else {
            ("LIKE_FALLBACK", Some("FTS5_UNAVAILABLE"))
        };

        let use_fts = search_mode == "FTS5";
        let mut values = Vec::<SqlValue>::new();
        let mut sql = String::new();
        if use_fts {
            sql.push_str(
                "
                WITH fts_matches AS (
                    SELECT
                        project_id,
                        asset_id,
                        bm25(asset_projection_fts, 0.0, 0.0, 1.0) AS fts_rank
                    FROM asset_projection_fts
                    WHERE asset_projection_fts MATCH ?
                      AND project_id = ?
                )
                ",
            );
            values.push(SqlValue::Text(
                fts_expression.expect("FTS mode requires a query expression"),
            ));
            values.push(SqlValue::Text(project_id.as_str().to_owned()));
        }
        sql.push_str(
            "
            SELECT
                a.asset_id, a.source_id, a.display_name, a.kind, a.duration_us, a.availability,
                a.source_relative_path, a.file_size_bytes, a.modified_unix_ms, a.media_status,
                a.media_error_code, a.pixel_width, a.pixel_height, a.audio_sample_rate_hz,
                a.thumbnail_key,
            ",
        );
        if use_fts {
            sql.push_str(" CASE WHEN f.asset_id IS NULL THEN 0 ELSE 1 END AS fts_hit ");
        } else {
            sql.push_str(" 0 AS fts_hit ");
        }
        sql.push_str(" FROM asset_projection a ");
        if use_fts {
            sql.push_str(
                "
                LEFT JOIN fts_matches f
                  ON f.project_id = a.project_id AND f.asset_id = a.asset_id
                ",
            );
        }
        sql.push_str(" WHERE a.project_id = ?");
        values.push(SqlValue::Text(project_id.as_str().to_owned()));
        if !query.text().is_empty() {
            let pattern = format!("%{}%", escape_like(query.text()));
            if use_fts {
                sql.push_str(
                    " AND (f.asset_id IS NOT NULL OR a.display_name LIKE ? ESCAPE '\\' COLLATE NOCASE)",
                );
            } else {
                sql.push_str(" AND a.display_name LIKE ? ESCAPE '\\' COLLATE NOCASE");
            }
            values.push(SqlValue::Text(pattern));
        }
        append_search_filter(
            &mut sql,
            &mut values,
            "a.kind",
            query
                .asset_kinds()
                .iter()
                .map(|kind| asset_kind_wire(*kind)),
        );
        append_search_filter(
            &mut sql,
            &mut values,
            "a.availability",
            query
                .availabilities()
                .iter()
                .map(|availability| availability_wire(*availability)),
        );
        append_search_filter(
            &mut sql,
            &mut values,
            "a.media_status",
            query.media_statuses().iter().map(String::as_str),
        );
        sql.push_str(" ORDER BY ");
        match query.sort() {
            "RELEVANCE" if use_fts => sql.push_str(
                "CASE WHEN f.asset_id IS NULL THEN 1 ELSE 0 END, f.fts_rank,
                 CASE a.availability WHEN 'ONLINE' THEN 0 ELSE 1 END,
                 a.display_name COLLATE NOCASE, a.asset_id",
            ),
            "RELEVANCE" => sql.push_str(
                "CASE a.availability WHEN 'ONLINE' THEN 0 ELSE 1 END,
                 a.display_name COLLATE NOCASE, a.asset_id",
            ),
            "NAME_ASCENDING" => sql.push_str("a.display_name COLLATE NOCASE, a.asset_id"),
            "DURATION_DESCENDING" => sql.push_str(
                "CASE WHEN a.duration_us IS NULL THEN 1 ELSE 0 END,
                 a.duration_us DESC, a.display_name COLLATE NOCASE, a.asset_id",
            ),
            _ => sql.push_str(
                "CASE a.availability WHEN 'ONLINE' THEN 0 ELSE 1 END,
                 a.display_name COLLATE NOCASE, a.asset_id",
            ),
        }
        sql.push_str(" LIMIT ?");
        values.push(SqlValue::Integer(to_i64(
            query.limit() as u64,
            "query limit",
        )?));

        let mut statement = self.connection.prepare(&sql)?;
        let rows = statement.query_map(params_from_iter(values), |row| {
            Ok((read_asset_projection_row(row)?, row.get::<_, i64>(15)? == 1))
        })?;
        let mut assets = Vec::new();
        let mut match_reason_codes = Vec::new();
        for row in rows {
            let (record, fts_hit) = row?;
            assets.push(decode_asset_projection_row(record)?);
            match_reason_codes.push(vec![match search_mode {
                "PROJECTION_SCAN" => "PROJECTION_SCAN".to_owned(),
                "FTS5" if fts_hit => "DISPLAY_NAME_FTS".to_owned(),
                "FTS5" => "DISPLAY_NAME_SUBSTRING_FALLBACK".to_owned(),
                _ => "DISPLAY_NAME_SUBSTRING".to_owned(),
            }]);
        }
        let digest = projection_digest(
            project_id,
            revision,
            query,
            search_mode,
            degradation,
            &assets,
        )?;
        Ok(AssetProjectionSlice::with_execution(
            revision,
            digest,
            assets,
            search_mode.to_owned(),
            degradation.map(str::to_owned),
            match_reason_codes,
        ))
    }
}

impl OrganizationProposalQuery for SqliteAssetStore {
    type Error = SqliteAssetStoreError;

    fn organization_proposal_state(
        &self,
        project_id: &ProjectId,
        proposal_id: &ProposalId,
    ) -> Result<Option<OrganizationProposalState>, Self::Error> {
        let row = self
            .connection
            .query_row(
                "
                SELECT
                    context_digest, status, proposed_revision, confirmed_revision,
                    approval_id, approver_id
                FROM organization_proposal
                WHERE project_id = ?1 AND proposal_id = ?2
                ",
                params![project_id.as_str(), proposal_id.as_str()],
                |row| {
                    Ok((
                        row.get::<_, String>(0)?,
                        row.get::<_, String>(1)?,
                        row.get::<_, i64>(2)?,
                        row.get::<_, Option<i64>>(3)?,
                        row.get::<_, Option<String>>(4)?,
                        row.get::<_, Option<String>>(5)?,
                    ))
                },
            )
            .optional()?;
        row.map(
            |(
                context_digest,
                status,
                proposed_revision,
                confirmed_revision,
                approval_id,
                approver_id,
            )| {
                let context_digest = ContextDigest::parse(context_digest)?;
                let status = parse_proposal_status(&status)?;
                let proposed_revision =
                    Revision::new(u64::try_from(proposed_revision).map_err(|_| {
                        SqliteAssetStoreError::NumericOutOfRange("proposal revision")
                    })?);
                let confirmed_revision = confirmed_revision
                    .map(|revision| {
                        u64::try_from(revision).map(Revision::new).map_err(|_| {
                            SqliteAssetStoreError::NumericOutOfRange("confirmation revision")
                        })
                    })
                    .transpose()?;
                let approval = match (approval_id, approver_id) {
                    (Some(approval_id), Some(approver_id)) => Some(ApprovalEvidence::new(
                        ApprovalId::parse(approval_id)?,
                        ApproverId::parse(approver_id)?,
                        context_digest.clone(),
                    )),
                    (None, None) => None,
                    _ => {
                        return Err(SqliteAssetStoreError::IncompleteProposalConfirmation(
                            proposal_id.clone(),
                        ));
                    }
                };
                if (status == OrganizationProposalStatus::Confirmed)
                    != (confirmed_revision.is_some() && approval.is_some())
                {
                    return Err(SqliteAssetStoreError::IncompleteProposalConfirmation(
                        proposal_id.clone(),
                    ));
                }
                Ok(OrganizationProposalState::persisted(
                    project_id.clone(),
                    proposal_id.clone(),
                    context_digest,
                    status,
                    proposed_revision,
                    confirmed_revision,
                    approval,
                ))
            },
        )
        .transpose()
    }
}

impl VirtualCollectionProjectionQuery for SqliteAssetStore {
    type Error = SqliteAssetStoreError;

    fn confirmed_virtual_collections(
        &self,
        project_id: &ProjectId,
    ) -> Result<Vec<VirtualCollectionProjection>, Self::Error> {
        let mut statement = self.connection.prepare(
            "
            SELECT
                collection.collection_id,
                collection.proposal_id,
                collection.label,
                collection.materialized_revision
            FROM virtual_collection_projection AS collection
            INNER JOIN organization_proposal AS proposal
                ON proposal.project_id = collection.project_id
               AND proposal.proposal_id = collection.proposal_id
               AND proposal.status = 'CONFIRMED'
            WHERE collection.project_id = ?1
            ORDER BY
                collection.materialized_revision,
                collection.collection_order,
                collection.collection_id
            ",
        )?;
        let rows = statement.query_map([project_id.as_str()], |row| {
            Ok((
                row.get::<_, String>(0)?,
                row.get::<_, String>(1)?,
                row.get::<_, String>(2)?,
                row.get::<_, i64>(3)?,
            ))
        })?;
        let metadata = rows.collect::<Result<Vec<_>, _>>()?;
        drop(statement);

        let mut collections = Vec::with_capacity(metadata.len());
        for (collection_id, proposal_id, label, materialized_revision) in metadata {
            let mut membership_statement = self.connection.prepare(
                "
                SELECT asset_id
                FROM virtual_collection_membership
                WHERE project_id = ?1 AND collection_id = ?2
                ORDER BY asset_order, asset_id
                ",
            )?;
            let membership_rows = membership_statement
                .query_map(params![project_id.as_str(), collection_id], |row| {
                    row.get::<_, String>(0)
                })?;
            let asset_ids = membership_rows
                .collect::<Result<Vec<_>, _>>()?
                .into_iter()
                .map(AssetId::parse)
                .collect::<Result<Vec<_>, _>>()?;
            let collection = VirtualCollectionProposal::new(
                VirtualCollectionId::parse(collection_id)?,
                label,
                asset_ids,
            )?;
            collections.push(VirtualCollectionProjection::new(
                ProposalId::parse(proposal_id)?,
                collection,
                Revision::new(u64::try_from(materialized_revision).map_err(|_| {
                    SqliteAssetStoreError::NumericOutOfRange("materialized revision")
                })?),
            ));
        }
        Ok(collections)
    }
}

fn validate_event(
    event: &DomainEvent,
    project_id: &ProjectId,
    expected_revision: Revision,
    resulting_revision: Revision,
) -> Result<(), SqliteAssetStoreError> {
    let (event_project, base, result) = match event {
        DomainEvent::ObservationRecorded {
            project_id,
            base_revision,
            resulting_revision,
            ..
        } => (project_id, *base_revision, *resulting_revision),
        DomainEvent::Asset(event) => match event {
            AssetEvent::SourceIndexed {
                project_id,
                base_revision,
                resulting_revision,
                ..
            }
            | AssetEvent::Registered {
                project_id,
                base_revision,
                resulting_revision,
                ..
            }
            | AssetEvent::OrganizationProposed {
                project_id,
                base_revision,
                resulting_revision,
                ..
            }
            | AssetEvent::OrganizationConfirmed {
                project_id,
                base_revision,
                resulting_revision,
                ..
            } => (project_id, *base_revision, *resulting_revision),
        },
    };
    if event_project != project_id {
        return Err(SqliteAssetStoreError::EventProjectMismatch);
    }
    if base != expected_revision || result != resulting_revision {
        return Err(SqliteAssetStoreError::EventRevisionMismatch);
    }
    if let DomainEvent::Asset(AssetEvent::SourceIndexed {
        source_id, assets, ..
    }) = event
    {
        validate_source_snapshot(source_id, assets)?;
    }
    Ok(())
}

fn validate_source_snapshot(
    source_id: &AssetSourceId,
    assets: &[AssetDescriptor],
) -> Result<(), SqliteAssetStoreError> {
    let mut asset_ids = std::collections::HashSet::with_capacity(assets.len());
    for asset in assets {
        if asset.source_id() != source_id {
            return Err(SqliteAssetStoreError::SourceAssetMismatch {
                expected: source_id.clone(),
                actual: asset.source_id().clone(),
            });
        }
        if asset.availability() != AssetAvailability::Online {
            return Err(SqliteAssetStoreError::SourceSnapshotContainsOffline(
                asset.asset_id().clone(),
            ));
        }
        if !asset_ids.insert(asset.asset_id()) {
            return Err(SqliteAssetStoreError::DuplicateSourceAsset(
                asset.asset_id().clone(),
            ));
        }
    }
    Ok(())
}

fn event_payload(event: &DomainEvent) -> Result<(&'static str, Value), SqliteAssetStoreError> {
    Ok(match event {
        DomainEvent::ObservationRecorded { observation_id, .. } => (
            "OBSERVATION_RECORDED",
            json!({ "observationId": observation_id.as_str() }),
        ),
        DomainEvent::Asset(AssetEvent::SourceIndexed {
            source_id, assets, ..
        }) => (
            "ASSET_SOURCE_INDEXED",
            json!({
                "sourceId": source_id.as_str(),
                "assets": assets.iter().map(asset_json).collect::<Result<Vec<_>, _>>()?
            }),
        ),
        DomainEvent::Asset(AssetEvent::Registered { asset, .. }) => {
            ("ASSET_REGISTERED", asset_json(asset)?)
        }
        DomainEvent::Asset(AssetEvent::OrganizationProposed { proposal, .. }) => (
            "ASSET_ORGANIZATION_PROPOSED",
            json!({
                "proposalId": proposal.proposal_id().as_str(),
                "contextDigest": proposal.context_digest().as_str(),
                "collections": proposal.collections().iter().map(|collection| json!({
                    "collectionId": collection.collection_id().as_str(),
                    "label": collection.label(),
                    "assetIds": collection.asset_ids().iter().map(|id| id.as_str()).collect::<Vec<_>>()
                })).collect::<Vec<_>>()
            }),
        ),
        DomainEvent::Asset(AssetEvent::OrganizationConfirmed {
            proposal_id,
            approval,
            ..
        }) => (
            "ASSET_ORGANIZATION_CONFIRMED",
            json!({
                "proposalId": proposal_id.as_str(),
                "approvalId": approval.approval_id().as_str(),
                "approverId": approval.approver_id().as_str(),
                "contextDigest": approval.context_digest().as_str()
            }),
        ),
    })
}

fn asset_json(asset: &AssetDescriptor) -> Result<Value, SqliteAssetStoreError> {
    let duration_us = asset
        .duration_us()
        .map(|value| to_i64(value, "asset duration"))
        .transpose()?;
    Ok(json!({
        "assetId": asset.asset_id().as_str(),
        "sourceId": asset.source_id().as_str(),
        "displayName": asset.display_name(),
        "kind": asset_kind_wire(asset.kind()),
        "durationUs": duration_us,
        "availability": availability_wire(asset.availability()),
        "sourceRelativePath": asset.source_relative_path(),
        "fileSizeBytes": asset.file_size_bytes(),
        "modifiedUnixMs": asset.modified_unix_ms(),
        "mediaStatus": asset.media_status_code(),
        "mediaErrorCode": asset.media_safe_error_code(),
        "pixelWidth": asset.pixel_width(),
        "pixelHeight": asset.pixel_height(),
        "audioSampleRateHz": asset.audio_sample_rate_hz(),
        "thumbnailKey": asset.thumbnail_key()
    }))
}

fn projection_digest(
    project_id: &ProjectId,
    revision: Revision,
    query: &AssetSearchQuery,
    search_mode: &str,
    degradation: Option<&str>,
    assets: &[AssetDescriptor],
) -> Result<ContextDigest, SqliteAssetStoreError> {
    let mut digest = Sha256::new();
    digest.update(project_id.as_str().as_bytes());
    digest.update([0]);
    digest.update(revision.value().to_le_bytes());
    digest.update([0]);
    digest.update(query.text().as_bytes());
    digest.update(query.sort().as_bytes());
    digest.update((query.limit() as u64).to_le_bytes());
    for kind in query.asset_kinds() {
        digest.update([asset_kind_code(*kind)]);
    }
    digest.update([0]);
    for availability in query.availabilities() {
        digest.update([availability_code(*availability)]);
    }
    digest.update([0]);
    for status in query.media_statuses() {
        digest.update(status.as_bytes());
        digest.update([0]);
    }
    digest.update(search_mode.as_bytes());
    digest.update([0]);
    digest.update(degradation.unwrap_or_default().as_bytes());
    for asset in assets {
        digest.update([0]);
        digest.update(asset.asset_id().as_str().as_bytes());
        digest.update([0]);
        digest.update(asset.source_id().as_str().as_bytes());
        digest.update([0]);
        digest.update(asset.display_name().as_bytes());
        digest.update([asset_kind_code(asset.kind())]);
        digest.update([availability_code(asset.availability())]);
        digest.update(asset.duration_us().unwrap_or(u64::MAX).to_le_bytes());
        digest.update([0]);
        digest.update(asset.source_relative_path().unwrap_or_default().as_bytes());
        digest.update(asset.file_size_bytes().unwrap_or(u64::MAX).to_le_bytes());
        digest.update(asset.modified_unix_ms().unwrap_or(u64::MAX).to_le_bytes());
        digest.update(asset.media_status_code().as_bytes());
        digest.update([0]);
        digest.update(asset.media_safe_error_code().unwrap_or_default().as_bytes());
        digest.update(asset.pixel_width().unwrap_or(u32::MAX).to_le_bytes());
        digest.update(asset.pixel_height().unwrap_or(u32::MAX).to_le_bytes());
        digest.update(
            asset
                .audio_sample_rate_hz()
                .unwrap_or(u32::MAX)
                .to_le_bytes(),
        );
        digest.update([0]);
        digest.update(asset.thumbnail_key().unwrap_or_default().as_bytes());
    }
    Ok(ContextDigest::parse(format!(
        "sha256:{}",
        hex_bytes(&digest.finalize())
    ))?)
}

fn hex_bytes(bytes: &[u8]) -> String {
    let mut output = String::with_capacity(bytes.len() * 2);
    for byte in bytes {
        use std::fmt::Write;
        write!(&mut output, "{byte:02x}").expect("writing to String cannot fail");
    }
    output
}

fn asset_kind_wire(kind: AssetKind) -> &'static str {
    match kind {
        AssetKind::Video => "VIDEO",
        AssetKind::Audio => "AUDIO",
        AssetKind::Image => "IMAGE",
        AssetKind::Document => "DOCUMENT",
        AssetKind::Other => "OTHER",
    }
}

fn parse_asset_kind(value: &str) -> Result<AssetKind, SqliteAssetStoreError> {
    match value {
        "VIDEO" => Ok(AssetKind::Video),
        "AUDIO" => Ok(AssetKind::Audio),
        "IMAGE" => Ok(AssetKind::Image),
        "DOCUMENT" => Ok(AssetKind::Document),
        "OTHER" => Ok(AssetKind::Other),
        value => Err(SqliteAssetStoreError::UnknownAssetKind(value.to_owned())),
    }
}

fn asset_kind_code(kind: AssetKind) -> u8 {
    match kind {
        AssetKind::Video => 1,
        AssetKind::Audio => 2,
        AssetKind::Image => 3,
        AssetKind::Document => 4,
        AssetKind::Other => 5,
    }
}

fn availability_wire(availability: AssetAvailability) -> &'static str {
    match availability {
        AssetAvailability::Online => "ONLINE",
        AssetAvailability::Offline => "OFFLINE",
    }
}

fn parse_availability(value: &str) -> Result<AssetAvailability, SqliteAssetStoreError> {
    match value {
        "ONLINE" => Ok(AssetAvailability::Online),
        "OFFLINE" => Ok(AssetAvailability::Offline),
        value => Err(SqliteAssetStoreError::UnknownAvailability(value.to_owned())),
    }
}

fn parse_proposal_status(value: &str) -> Result<OrganizationProposalStatus, SqliteAssetStoreError> {
    match value {
        "PENDING" => Ok(OrganizationProposalStatus::Pending),
        "CONFIRMED" => Ok(OrganizationProposalStatus::Confirmed),
        value => Err(SqliteAssetStoreError::UnknownProposalStatus(
            value.to_owned(),
        )),
    }
}

fn availability_code(availability: AssetAvailability) -> u8 {
    match availability {
        AssetAvailability::Online => 1,
        AssetAvailability::Offline => 2,
    }
}

fn append_search_filter<'a>(
    sql: &mut String,
    values: &mut Vec<SqlValue>,
    column: &str,
    filters: impl Iterator<Item = &'a str>,
) {
    let filters = filters.collect::<Vec<_>>();
    if filters.is_empty() {
        return;
    }
    sql.push_str(" AND ");
    sql.push_str(column);
    sql.push_str(" IN (");
    for (index, filter) in filters.iter().enumerate() {
        if index > 0 {
            sql.push_str(", ");
        }
        sql.push('?');
        values.push(SqlValue::Text((*filter).to_owned()));
    }
    sql.push(')');
}

fn fts_query_expression(value: &str) -> Option<String> {
    let mut tokens = Vec::new();
    let mut current = String::new();
    for character in value.chars() {
        if character.is_alphanumeric() {
            current.push(character);
        } else if !current.is_empty() {
            tokens.push(std::mem::take(&mut current));
        }
    }
    if !current.is_empty() {
        tokens.push(current);
    }
    if tokens.is_empty() {
        return None;
    }
    Some(
        tokens
            .into_iter()
            .map(|token| format!("\"{token}\"*"))
            .collect::<Vec<_>>()
            .join(" AND "),
    )
}

fn escape_like(value: &str) -> String {
    value
        .replace('\\', "\\\\")
        .replace('%', "\\%")
        .replace('_', "\\_")
}

fn to_i64(value: u64, field: &'static str) -> Result<i64, SqliteAssetStoreError> {
    i64::try_from(value).map_err(|_| SqliteAssetStoreError::NumericOutOfRange(field))
}

fn optional_u64(
    value: Option<i64>,
    field: &'static str,
) -> Result<Option<u64>, SqliteAssetStoreError> {
    value
        .map(|value| {
            u64::try_from(value).map_err(|_| SqliteAssetStoreError::NumericOutOfRange(field))
        })
        .transpose()
}

fn optional_u32(
    value: Option<i64>,
    field: &'static str,
) -> Result<Option<u32>, SqliteAssetStoreError> {
    value
        .map(|value| {
            u32::try_from(value).map_err(|_| SqliteAssetStoreError::NumericOutOfRange(field))
        })
        .transpose()
}

#[cfg(test)]
mod tests {
    use super::{SqliteAssetStore, SqliteAssetStoreError};
    use rusqlite::Connection;
    use shadowstudio_app_core::{
        AssetQuery, AssetQueryResult, execute_asset_query, refresh_asset_index,
    };
    use shadowstudio_asset_source_adapter_boundary::AuthorizedFileSystemAssetSource;
    use shadowstudio_domain_kernel::{
        ApprovalEvidence, ApprovalId, ApproverId, AssetAvailability, AssetDescriptor, AssetEvent,
        AssetId, AssetKind, AssetSourceId, ContextDigest, DomainEvent, OrganizationProposal,
        ProjectId, ProposalId, Revision, VirtualCollectionId, VirtualCollectionProposal,
    };
    use shadowstudio_ports::{
        AssetProjectionQuery, AssetSearchQuery, JournalStore, OrganizationProposalQuery,
        OrganizationProposalStatus, VirtualCollectionProjectionQuery,
    };
    use std::fs;
    use std::path::PathBuf;
    use std::time::{SystemTime, UNIX_EPOCH};

    fn temp_dir(name: &str) -> PathBuf {
        let nonce = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .expect("clock after epoch")
            .as_nanos();
        let path = std::env::temp_dir().join(format!(
            "shadowstudio-sqlite-store-{}-{name}-{nonce}",
            std::process::id()
        ));
        fs::create_dir_all(&path).expect("create test directory");
        path
    }

    fn proposal(proposal_id: &str, collection_id: &str, asset_id: &str) -> OrganizationProposal {
        OrganizationProposal::new(
            ProposalId::parse(proposal_id).expect("valid proposal id"),
            ContextDigest::parse(format!("sha256:{proposal_id}")).expect("valid context digest"),
            vec![
                VirtualCollectionProposal::new(
                    VirtualCollectionId::parse(collection_id).expect("valid collection id"),
                    "Interview selects",
                    vec![AssetId::parse(asset_id).expect("valid asset id")],
                )
                .expect("valid collection"),
            ],
        )
        .expect("valid proposal")
    }

    fn approval(proposal_id: &str) -> ApprovalEvidence {
        ApprovalEvidence::new(
            ApprovalId::parse(format!("approval-{proposal_id}")).expect("valid approval id"),
            ApproverId::parse("tester").expect("valid approver id"),
            ContextDigest::parse(format!("sha256:{proposal_id}")).expect("valid context digest"),
        )
    }

    fn registered_events(
        project_id: &ProjectId,
        assets: Vec<AssetDescriptor>,
        base_revision: Revision,
        resulting_revision: Revision,
    ) -> Vec<DomainEvent> {
        assets
            .into_iter()
            .map(|asset| {
                DomainEvent::Asset(AssetEvent::Registered {
                    project_id: project_id.clone(),
                    asset,
                    base_revision,
                    resulting_revision,
                })
            })
            .collect()
    }

    #[test]
    fn opening_a_legacy_projection_adds_media_columns_without_losing_assets() {
        let task_dir = temp_dir("legacy-media-migration");
        let database_path = task_dir.join("project.sqlite3");
        let connection = Connection::open(&database_path).expect("open legacy database");
        connection
            .execute_batch(
                "
                CREATE TABLE asset_projection (
                    project_id TEXT NOT NULL,
                    asset_id TEXT NOT NULL,
                    source_id TEXT NOT NULL,
                    display_name TEXT NOT NULL,
                    kind TEXT NOT NULL,
                    duration_us INTEGER,
                    availability TEXT NOT NULL,
                    revision INTEGER NOT NULL CHECK (revision > 0),
                    PRIMARY KEY (project_id, asset_id)
                );
                INSERT INTO asset_projection (
                    project_id, asset_id, source_id, display_name, kind,
                    duration_us, availability, revision
                ) VALUES (
                    'legacy-project', 'legacy-asset', 'legacy-source',
                    'legacy.mp4', 'VIDEO', 1000000, 'ONLINE', 1
                );
                ",
            )
            .expect("create legacy projection");
        drop(connection);

        let store = SqliteAssetStore::open(&database_path).expect("migrate legacy database");
        assert!(store.fts5_available(), "bundled SQLite must enable FTS5");
        let columns = store
            .connection
            .prepare("PRAGMA table_info(asset_projection)")
            .expect("prepare table info")
            .query_map([], |row| row.get::<_, String>(1))
            .expect("query table info")
            .collect::<Result<std::collections::HashSet<_>, _>>()
            .expect("collect columns");
        for column in [
            "source_relative_path",
            "file_size_bytes",
            "modified_unix_ms",
            "media_status",
            "media_error_code",
            "pixel_width",
            "pixel_height",
            "audio_sample_rate_hz",
            "thumbnail_key",
        ] {
            assert!(columns.contains(column), "missing migrated column {column}");
        }
        let asset = store
            .asset_by_id(
                &ProjectId::parse("legacy-project").expect("project id"),
                &AssetId::parse("legacy-asset").expect("asset id"),
            )
            .expect("query migrated asset")
            .expect("migrated asset");
        assert_eq!(asset.display_name(), "legacy.mp4");
        assert_eq!(asset.media_status_code(), "PENDING");
        assert_eq!(asset.source_relative_path(), None);
        let search = store
            .search_assets(
                &ProjectId::parse("legacy-project").expect("project id"),
                &AssetSearchQuery::new("legacy".to_owned(), 10),
            )
            .expect("search migrated FTS projection");
        assert_eq!(search.search_mode(), "FTS5");
        assert_eq!(search.assets().len(), 1);
        drop(store);
        let reopened = SqliteAssetStore::open(&database_path).expect("reopen migrated database");
        assert!(reopened.fts5_available());
        assert_eq!(
            reopened
                .search_assets(
                    &ProjectId::parse("legacy-project").expect("project id"),
                    &AssetSearchQuery::new("legacy".to_owned(), 10),
                )
                .expect("search reopened FTS projection")
                .assets()
                .len(),
            1
        );
        drop(reopened);
        fs::remove_dir_all(task_dir).expect("remove test directory");
    }

    #[test]
    fn fts_search_handles_unicode_substrings_punctuation_and_trigger_updates() {
        let task_dir = temp_dir("fts-unicode");
        let database_path = task_dir.join("project.sqlite3");
        let project_id = ProjectId::parse("project-fts").expect("project id");
        let source_id = AssetSourceId::parse("source-fts").expect("source id");
        let initial_assets = vec![
            AssetDescriptor::new(
                AssetId::parse("asset-cn").expect("asset id"),
                source_id.clone(),
                "A001_人物采访.mp4",
                AssetKind::Video,
                Some(10_000_000),
            )
            .expect("asset"),
            AssetDescriptor::new(
                AssetId::parse("asset-percent").expect("asset id"),
                source_id.clone(),
                "take_100%_final.mov",
                AssetKind::Video,
                Some(20_000_000),
            )
            .expect("asset"),
        ];
        let mut store = SqliteAssetStore::open(&database_path).expect("open store");
        assert!(store.fts5_available());
        store
            .append(
                &project_id,
                Revision::INITIAL,
                &registered_events(
                    &project_id,
                    initial_assets,
                    Revision::INITIAL,
                    Revision::new(1),
                ),
            )
            .expect("register assets");

        let chinese = store
            .search_assets(&project_id, &AssetSearchQuery::new("采访".to_owned(), 10))
            .expect("search Chinese substring");
        assert_eq!(chinese.search_mode(), "FTS5");
        assert_eq!(chinese.assets()[0].asset_id().as_str(), "asset-cn");
        assert_eq!(
            chinese.match_reason_codes()[0],
            ["DISPLAY_NAME_SUBSTRING_FALLBACK"]
        );

        let punctuation = store
            .search_assets(&project_id, &AssetSearchQuery::new("%".to_owned(), 10))
            .expect("search literal punctuation");
        assert_eq!(punctuation.search_mode(), "LIKE_FALLBACK");
        assert_eq!(punctuation.degradation(), Some("QUERY_NOT_TOKENIZABLE"));
        assert_eq!(punctuation.assets()[0].asset_id().as_str(), "asset-percent");

        let renamed = AssetDescriptor::new(
            AssetId::parse("asset-cn").expect("asset id"),
            source_id,
            "B002_采访更新.mp4",
            AssetKind::Video,
            Some(10_000_000),
        )
        .expect("renamed asset");
        store
            .append(
                &project_id,
                Revision::new(1),
                &registered_events(
                    &project_id,
                    vec![renamed],
                    Revision::new(1),
                    Revision::new(2),
                ),
            )
            .expect("update asset");
        assert!(
            store
                .search_assets(&project_id, &AssetSearchQuery::new("人物".to_owned(), 10),)
                .expect("search old name")
                .assets()
                .is_empty()
        );
        assert_eq!(
            store
                .search_assets(&project_id, &AssetSearchQuery::new("更新".to_owned(), 10),)
                .expect("search updated name")
                .assets()[0]
                .asset_id()
                .as_str(),
            "asset-cn"
        );

        drop(store);
        fs::remove_dir_all(task_dir).expect("remove test directory");
    }

    #[test]
    fn metadata_filters_sorts_and_query_digest_are_deterministic() {
        let task_dir = temp_dir("search-filters");
        let database_path = task_dir.join("project.sqlite3");
        let project_id = ProjectId::parse("project-filters").expect("project id");
        let source_id = AssetSourceId::parse("source-filters").expect("source id");
        let assets = vec![
            AssetDescriptor::new(
                AssetId::parse("asset-a").expect("asset id"),
                source_id.clone(),
                "clip-same.mp4",
                AssetKind::Video,
                Some(10_000_000),
            )
            .expect("asset")
            .with_media_ready(Some(1920), Some(1080), None, None),
            AssetDescriptor::new(
                AssetId::parse("asset-b").expect("asset id"),
                source_id.clone(),
                "clip-same.wav",
                AssetKind::Audio,
                Some(30_000_000),
            )
            .expect("asset")
            .with_media_ready(None, None, Some(48_000), None),
            AssetDescriptor::new_with_availability(
                AssetId::parse("asset-c").expect("asset id"),
                source_id.clone(),
                "clip-offline.mp4",
                AssetKind::Video,
                Some(20_000_000),
                AssetAvailability::Offline,
            )
            .expect("asset")
            .with_media_failed("MEDIA_PROBE_FAILED")
            .expect("failed media"),
            AssetDescriptor::new(
                AssetId::parse("asset-d").expect("asset id"),
                source_id,
                "clip-notes.txt",
                AssetKind::Document,
                None,
            )
            .expect("asset")
            .with_media_not_applicable(),
        ];
        let mut store = SqliteAssetStore::open(&database_path).expect("open store");
        store
            .append(
                &project_id,
                Revision::INITIAL,
                &registered_events(&project_id, assets, Revision::INITIAL, Revision::new(1)),
            )
            .expect("register assets");

        let videos = AssetSearchQuery::configured(
            "clip".to_owned(),
            vec![AssetKind::Video],
            Vec::new(),
            Vec::new(),
            "NAME_ASCENDING".to_owned(),
            20,
        );
        let video_results = store
            .search_assets(&project_id, &videos)
            .expect("filter videos");
        assert_eq!(
            video_results
                .assets()
                .iter()
                .map(|asset| asset.asset_id().as_str())
                .collect::<Vec<_>>(),
            ["asset-c", "asset-a"]
        );

        let online_ready = AssetSearchQuery::configured(
            "clip".to_owned(),
            Vec::new(),
            vec![AssetAvailability::Online],
            vec!["READY".to_owned()],
            "DURATION_DESCENDING".to_owned(),
            20,
        );
        let first = store
            .search_assets(&project_id, &online_ready)
            .expect("filter online ready");
        let second = store
            .search_assets(&project_id, &online_ready)
            .expect("repeat deterministic search");
        assert_eq!(
            first
                .assets()
                .iter()
                .map(|asset| asset.asset_id().as_str())
                .collect::<Vec<_>>(),
            ["asset-b", "asset-a"]
        );
        assert_eq!(first.context_digest(), second.context_digest());

        let name_sorted = AssetSearchQuery::configured(
            "clip".to_owned(),
            Vec::new(),
            Vec::new(),
            Vec::new(),
            "NAME_ASCENDING".to_owned(),
            20,
        );
        assert_ne!(
            first.context_digest(),
            store
                .search_assets(&project_id, &name_sorted)
                .expect("different sort")
                .context_digest()
        );

        store.fts5_available = false;
        let fallback = store
            .search_assets(&project_id, &AssetSearchQuery::new("clip".to_owned(), 20))
            .expect("explicit fallback");
        assert_eq!(fallback.search_mode(), "LIKE_FALLBACK");
        assert_eq!(fallback.degradation(), Some("FTS5_UNAVAILABLE"));

        let unknown_status = AssetSearchQuery::configured(
            "clip".to_owned(),
            Vec::new(),
            Vec::new(),
            vec!["UNKNOWN".to_owned()],
            "RELEVANCE".to_owned(),
            20,
        );
        assert!(
            store
                .search_assets(&project_id, &unknown_status)
                .expect("unknown status fails closed")
                .assets()
                .is_empty()
        );

        drop(store);
        fs::remove_dir_all(task_dir).expect("remove test directory");
    }

    #[test]
    fn refresh_persists_projection_and_tracks_offline_recovery() {
        let task_dir = temp_dir("refresh");
        let media_root = task_dir.join("media");
        fs::create_dir(&media_root).expect("create media root");
        let clip_path = media_root.join("interview.mp4");
        fs::write(&clip_path, b"video").expect("write video");
        fs::write(media_root.join("notes.txt"), b"notes").expect("write notes");
        let database_path = task_dir.join("project.sqlite3");
        let project_id = ProjectId::parse("project-1").expect("valid project id");
        let source_id = AssetSourceId::parse("source-1").expect("valid source id");
        let source = AuthorizedFileSystemAssetSource::new([(
            project_id.clone(),
            source_id.clone(),
            media_root.clone(),
        )])
        .expect("authorized source");
        let mut store = SqliteAssetStore::open(&database_path).expect("open SQLite store");

        assert_eq!(
            store.journal_mode().expect("journal mode").to_lowercase(),
            "wal"
        );
        assert_eq!(
            refresh_asset_index(
                &source,
                &mut store,
                project_id.clone(),
                source_id.clone(),
                100,
                Revision::INITIAL,
            )
            .expect("initial refresh"),
            Revision::new(1)
        );
        let AssetQueryResult::Context(first_context) = execute_asset_query(
            &store,
            AssetQuery::CompileContext {
                project_id: project_id.clone(),
                text: "interview".to_owned(),
                limit: 10,
            },
        )
        .expect("query initial context");
        assert_eq!(first_context.projection_revision(), Revision::new(1));
        assert_eq!(first_context.assets().len(), 1);
        assert_eq!(
            first_context.assets()[0].availability(),
            AssetAvailability::Online
        );
        let first_digest = first_context.context_digest().clone();

        drop(store);
        let mut store = SqliteAssetStore::open(&database_path).expect("reopen SQLite store");
        assert_eq!(
            store
                .current_revision(&project_id)
                .expect("stored revision"),
            Revision::new(1)
        );
        let reopened = store
            .search_assets(
                &project_id,
                &AssetSearchQuery::new("interview".to_owned(), 10),
            )
            .expect("query reopened projection");
        assert_eq!(reopened.context_digest(), &first_digest);

        fs::remove_file(&clip_path).expect("remove source clip");
        assert_eq!(
            refresh_asset_index(
                &source,
                &mut store,
                project_id.clone(),
                source_id.clone(),
                100,
                Revision::new(1),
            )
            .expect("offline refresh"),
            Revision::new(2)
        );
        let offline = store
            .search_assets(
                &project_id,
                &AssetSearchQuery::new("interview".to_owned(), 10),
            )
            .expect("query offline projection");
        assert_eq!(offline.assets().len(), 1);
        assert_eq!(
            offline.assets()[0].availability(),
            AssetAvailability::Offline
        );

        fs::write(&clip_path, b"video restored").expect("restore source clip");
        assert_eq!(
            refresh_asset_index(
                &source,
                &mut store,
                project_id.clone(),
                source_id,
                100,
                Revision::new(2),
            )
            .expect("recovery refresh"),
            Revision::new(3)
        );
        let recovered = store
            .search_assets(
                &project_id,
                &AssetSearchQuery::new("interview".to_owned(), 10),
            )
            .expect("query recovered projection");
        assert_eq!(
            recovered.assets()[0].availability(),
            AssetAvailability::Online
        );
        assert_eq!(
            store
                .journal_entry_count(&project_id)
                .expect("journal count"),
            3
        );

        drop(store);
        fs::remove_dir_all(task_dir).expect("remove test directory");
    }

    #[test]
    fn failed_projection_write_rolls_back_journal_and_revision() {
        let task_dir = temp_dir("rollback");
        let database_path = task_dir.join("project.sqlite3");
        let project_id = ProjectId::parse("project-1").expect("valid project id");
        let source_id = AssetSourceId::parse("source-1").expect("valid source id");
        let oversized = AssetDescriptor::new(
            AssetId::parse("asset-1").expect("valid asset id"),
            source_id.clone(),
            "oversized.mp4",
            AssetKind::Video,
            Some(u64::MAX),
        )
        .expect("valid domain descriptor");
        let event = DomainEvent::Asset(AssetEvent::SourceIndexed {
            project_id: project_id.clone(),
            source_id,
            assets: vec![oversized],
            base_revision: Revision::INITIAL,
            resulting_revision: Revision::new(1),
        });
        let mut store = SqliteAssetStore::open(&database_path).expect("open SQLite store");

        assert!(matches!(
            store.append(&project_id, Revision::INITIAL, &[event]),
            Err(SqliteAssetStoreError::NumericOutOfRange("asset duration"))
        ));
        assert_eq!(
            store.current_revision(&project_id).expect("revision"),
            Revision::INITIAL
        );
        assert_eq!(
            store
                .journal_entry_count(&project_id)
                .expect("journal count"),
            0
        );

        drop(store);
        fs::remove_dir_all(task_dir).expect("remove test directory");
    }

    #[test]
    fn rejects_malformed_source_snapshots_without_committing() {
        let task_dir = temp_dir("invalid-snapshot");
        let database_path = task_dir.join("project.sqlite3");
        let project_id = ProjectId::parse("project-1").expect("valid project id");
        let source_id = AssetSourceId::parse("source-1").expect("valid source id");
        let other_source_id = AssetSourceId::parse("source-2").expect("valid source id");
        let mut store = SqliteAssetStore::open(&database_path).expect("open SQLite store");

        let mismatched_asset = AssetDescriptor::new(
            AssetId::parse("asset-mismatch").expect("valid asset id"),
            other_source_id.clone(),
            "mismatch.mp4",
            AssetKind::Video,
            None,
        )
        .expect("valid descriptor");
        let mismatched_event = DomainEvent::Asset(AssetEvent::SourceIndexed {
            project_id: project_id.clone(),
            source_id: source_id.clone(),
            assets: vec![mismatched_asset],
            base_revision: Revision::INITIAL,
            resulting_revision: Revision::new(1),
        });
        assert!(matches!(
            store.append(&project_id, Revision::INITIAL, &[mismatched_event]),
            Err(SqliteAssetStoreError::SourceAssetMismatch { expected, actual })
                if expected == source_id && actual == other_source_id
        ));

        let offline_asset = AssetDescriptor::new_with_availability(
            AssetId::parse("asset-offline").expect("valid asset id"),
            source_id.clone(),
            "offline.mp4",
            AssetKind::Video,
            None,
            AssetAvailability::Offline,
        )
        .expect("valid descriptor");
        let offline_event = DomainEvent::Asset(AssetEvent::SourceIndexed {
            project_id: project_id.clone(),
            source_id: source_id.clone(),
            assets: vec![offline_asset],
            base_revision: Revision::INITIAL,
            resulting_revision: Revision::new(1),
        });
        assert!(matches!(
            store.append(&project_id, Revision::INITIAL, &[offline_event]),
            Err(SqliteAssetStoreError::SourceSnapshotContainsOffline(asset_id))
                if asset_id.as_str() == "asset-offline"
        ));

        let duplicate_asset = AssetDescriptor::new(
            AssetId::parse("asset-duplicate").expect("valid asset id"),
            source_id.clone(),
            "duplicate.mp4",
            AssetKind::Video,
            None,
        )
        .expect("valid descriptor");
        let duplicate_event = DomainEvent::Asset(AssetEvent::SourceIndexed {
            project_id: project_id.clone(),
            source_id,
            assets: vec![duplicate_asset.clone(), duplicate_asset],
            base_revision: Revision::INITIAL,
            resulting_revision: Revision::new(1),
        });
        assert!(matches!(
            store.append(&project_id, Revision::INITIAL, &[duplicate_event]),
            Err(SqliteAssetStoreError::DuplicateSourceAsset(asset_id))
                if asset_id.as_str() == "asset-duplicate"
        ));
        assert_eq!(
            store.current_revision(&project_id).expect("revision"),
            Revision::INITIAL
        );
        assert_eq!(
            store
                .journal_entry_count(&project_id)
                .expect("journal count"),
            0
        );

        drop(store);
        fs::remove_dir_all(task_dir).expect("remove test directory");
    }

    #[test]
    fn registered_asset_updates_the_projection_in_the_same_transaction() {
        let task_dir = temp_dir("registered");
        let database_path = task_dir.join("project.sqlite3");
        let project_id = ProjectId::parse("project-1").expect("valid project id");
        let asset = AssetDescriptor::new(
            AssetId::parse("asset-registered").expect("valid asset id"),
            AssetSourceId::parse("source-1").expect("valid source id"),
            "registered.mp4",
            AssetKind::Video,
            Some(5_000_000),
        )
        .expect("valid descriptor");
        let event = DomainEvent::Asset(AssetEvent::Registered {
            project_id: project_id.clone(),
            asset,
            base_revision: Revision::INITIAL,
            resulting_revision: Revision::new(1),
        });
        let mut store = SqliteAssetStore::open(&database_path).expect("open SQLite store");

        assert_eq!(
            store
                .append(&project_id, Revision::INITIAL, &[event])
                .expect("append registration"),
            Revision::new(1)
        );
        let projection = store
            .search_assets(
                &project_id,
                &AssetSearchQuery::new("registered".to_owned(), 10),
            )
            .expect("query registered asset");
        assert_eq!(projection.revision(), Revision::new(1));
        assert_eq!(projection.assets().len(), 1);
        assert_eq!(
            projection.assets()[0].asset_id().as_str(),
            "asset-registered"
        );

        drop(store);
        fs::remove_dir_all(task_dir).expect("remove test directory");
    }

    #[test]
    fn proposal_and_confirmed_collections_survive_reopen() {
        let task_dir = temp_dir("organization-reopen");
        let database_path = task_dir.join("project.sqlite3");
        let project_id = ProjectId::parse("project-1").expect("valid project id");
        let proposal = proposal("proposal-1", "collection-1", "asset-1");
        let proposal_id = proposal.proposal_id().clone();
        let proposed = DomainEvent::Asset(AssetEvent::OrganizationProposed {
            project_id: project_id.clone(),
            proposal,
            base_revision: Revision::INITIAL,
            resulting_revision: Revision::new(1),
        });
        let mut store = SqliteAssetStore::open(&database_path).expect("open SQLite store");

        assert_eq!(
            store
                .append(&project_id, Revision::INITIAL, &[proposed])
                .expect("append proposal"),
            Revision::new(1)
        );
        assert!(
            store
                .confirmed_virtual_collections(&project_id)
                .expect("query pending collections")
                .is_empty()
        );

        drop(store);
        let mut store = SqliteAssetStore::open(&database_path).expect("reopen SQLite store");
        let pending = store
            .organization_proposal_state(&project_id, &proposal_id)
            .expect("query pending proposal")
            .expect("pending proposal exists");
        assert_eq!(pending.status(), OrganizationProposalStatus::Pending);
        assert_eq!(pending.context_digest().as_str(), "sha256:proposal-1");
        assert_eq!(pending.proposed_revision(), Some(Revision::new(1)));
        assert_eq!(pending.confirmed_revision(), None);
        assert_eq!(pending.approval(), None);

        let confirmed = DomainEvent::Asset(AssetEvent::OrganizationConfirmed {
            project_id: project_id.clone(),
            proposal_id: proposal_id.clone(),
            approval: approval("proposal-1"),
            base_revision: Revision::new(1),
            resulting_revision: Revision::new(2),
        });
        assert_eq!(
            store
                .append(&project_id, Revision::new(1), &[confirmed])
                .expect("append confirmation"),
            Revision::new(2)
        );

        drop(store);
        let store = SqliteAssetStore::open(&database_path).expect("reopen confirmed store");
        let state = store
            .organization_proposal_state(&project_id, &proposal_id)
            .expect("query confirmed proposal")
            .expect("confirmed proposal exists");
        assert_eq!(state.status(), OrganizationProposalStatus::Confirmed);
        assert_eq!(state.proposed_revision(), Some(Revision::new(1)));
        assert_eq!(state.confirmed_revision(), Some(Revision::new(2)));
        assert_eq!(
            state
                .approval()
                .expect("confirmation approval")
                .approval_id()
                .as_str(),
            "approval-proposal-1"
        );
        let approval = state.approval().expect("confirmation approval");
        assert_eq!(approval.approver_id().as_str(), "tester");
        assert_eq!(approval.context_digest().as_str(), "sha256:proposal-1");
        let collections = store
            .confirmed_virtual_collections(&project_id)
            .expect("query confirmed collections");
        assert_eq!(collections.len(), 1);
        assert_eq!(collections[0].proposal_id(), &proposal_id);
        assert_eq!(collections[0].collection_id().as_str(), "collection-1");
        assert_eq!(collections[0].asset_ids()[0].as_str(), "asset-1");
        assert_eq!(collections[0].materialized_revision(), Revision::new(2));

        drop(store);
        fs::remove_dir_all(task_dir).expect("remove test directory");
    }

    #[test]
    fn pending_projection_rows_are_not_exposed() {
        let task_dir = temp_dir("pending-projection");
        let database_path = task_dir.join("project.sqlite3");
        let project_id = ProjectId::parse("project-1").expect("valid project id");
        let proposed = DomainEvent::Asset(AssetEvent::OrganizationProposed {
            project_id: project_id.clone(),
            proposal: proposal("proposal-1", "collection-1", "asset-1"),
            base_revision: Revision::INITIAL,
            resulting_revision: Revision::new(1),
        });
        let mut store = SqliteAssetStore::open(&database_path).expect("open SQLite store");
        store
            .append(&project_id, Revision::INITIAL, &[proposed])
            .expect("append proposal");

        store
            .connection
            .execute(
                "
                INSERT INTO virtual_collection_projection (
                    project_id, collection_id, proposal_id, label,
                    materialized_revision, collection_order
                ) VALUES (?1, ?2, ?3, ?4, ?5, ?6)
                ",
                rusqlite::params![
                    project_id.as_str(),
                    "collection-1",
                    "proposal-1",
                    "Interview selects",
                    1_i64,
                    0_i64
                ],
            )
            .expect("insert malformed pending projection");

        assert!(
            store
                .confirmed_virtual_collections(&project_id)
                .expect("query confirmed collections")
                .is_empty()
        );

        drop(store);
        fs::remove_dir_all(task_dir).expect("remove test directory");
    }

    #[test]
    fn collection_id_conflict_rolls_back_confirmation_and_projection() {
        let task_dir = temp_dir("organization-rollback");
        let database_path = task_dir.join("project.sqlite3");
        let project_id = ProjectId::parse("project-1").expect("valid project id");
        let first = proposal("proposal-1", "shared-collection", "asset-1");
        let second = proposal("proposal-2", "shared-collection", "asset-2");
        let second_id = second.proposal_id().clone();
        let mut store = SqliteAssetStore::open(&database_path).expect("open SQLite store");

        store
            .append(
                &project_id,
                Revision::INITIAL,
                &[DomainEvent::Asset(AssetEvent::OrganizationProposed {
                    project_id: project_id.clone(),
                    proposal: first,
                    base_revision: Revision::INITIAL,
                    resulting_revision: Revision::new(1),
                })],
            )
            .expect("append first proposal");
        store
            .append(
                &project_id,
                Revision::new(1),
                &[DomainEvent::Asset(AssetEvent::OrganizationConfirmed {
                    project_id: project_id.clone(),
                    proposal_id: ProposalId::parse("proposal-1").expect("valid proposal id"),
                    approval: approval("proposal-1"),
                    base_revision: Revision::new(1),
                    resulting_revision: Revision::new(2),
                })],
            )
            .expect("confirm first proposal");
        store
            .append(
                &project_id,
                Revision::new(2),
                &[DomainEvent::Asset(AssetEvent::OrganizationProposed {
                    project_id: project_id.clone(),
                    proposal: second,
                    base_revision: Revision::new(2),
                    resulting_revision: Revision::new(3),
                })],
            )
            .expect("append second proposal");

        let result = store.append(
            &project_id,
            Revision::new(3),
            &[DomainEvent::Asset(AssetEvent::OrganizationConfirmed {
                project_id: project_id.clone(),
                proposal_id: second_id.clone(),
                approval: approval("proposal-2"),
                base_revision: Revision::new(3),
                resulting_revision: Revision::new(4),
            })],
        );
        assert!(matches!(result, Err(SqliteAssetStoreError::Sqlite(_))));
        assert_eq!(
            store.current_revision(&project_id).expect("revision"),
            Revision::new(3)
        );
        assert_eq!(
            store
                .journal_entry_count(&project_id)
                .expect("journal count"),
            3
        );
        assert_eq!(
            store
                .organization_proposal_state(&project_id, &second_id)
                .expect("query second proposal")
                .expect("second proposal exists")
                .status(),
            OrganizationProposalStatus::Pending
        );
        let collections = store
            .confirmed_virtual_collections(&project_id)
            .expect("query confirmed collections");
        assert_eq!(collections.len(), 1);
        assert_eq!(collections[0].proposal_id().as_str(), "proposal-1");

        drop(store);
        fs::remove_dir_all(task_dir).expect("remove test directory");
    }
}
