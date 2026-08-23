use shadowstudio_domain_kernel::{DomainError, DomainEvent, ObservationId, ProjectId, Revision};
use shadowstudio_ports::JournalStore;
use std::error::Error;
use std::fmt::{Display, Formatter};

mod asset;

pub use asset::{
    AssetAgentError, AssetCommand, AssetCommandError, AssetProposalValidationError, AssetQuery,
    AssetQueryError, AssetQueryResult, AssetRefreshError, MAX_ASSET_CONTEXT_ITEMS,
    MAX_ASSET_SCAN_ITEMS, execute_asset_query, handle_asset_command, refresh_asset_index,
    request_organization_proposal,
};

#[derive(Clone, Debug, Eq, PartialEq)]
pub struct RecordObservation {
    pub project_id: ProjectId,
    pub observation_id: ObservationId,
    pub base_revision: Revision,
}

pub fn record_observation<S: JournalStore>(
    store: &mut S,
    command: RecordObservation,
) -> Result<Revision, ApplicationError<S::Error>> {
    let current_revision = store
        .current_revision(&command.project_id)
        .map_err(ApplicationError::Store)?;
    if current_revision != command.base_revision {
        return Err(ApplicationError::RevisionConflict {
            expected: command.base_revision,
            actual: current_revision,
        });
    }

    let resulting_revision = command
        .base_revision
        .next()
        .map_err(ApplicationError::Domain)?;
    let event = DomainEvent::ObservationRecorded {
        project_id: command.project_id.clone(),
        observation_id: command.observation_id,
        base_revision: command.base_revision,
        resulting_revision,
    };
    let stored_revision = store
        .append(
            &command.project_id,
            command.base_revision,
            std::slice::from_ref(&event),
        )
        .map_err(ApplicationError::Store)?;
    if stored_revision != resulting_revision {
        return Err(ApplicationError::StoreRevisionMismatch {
            expected: resulting_revision,
            actual: stored_revision,
        });
    }
    Ok(stored_revision)
}

#[derive(Debug, Eq, PartialEq)]
pub enum ApplicationError<E> {
    Domain(DomainError),
    RevisionConflict {
        expected: Revision,
        actual: Revision,
    },
    Store(E),
    StoreRevisionMismatch {
        expected: Revision,
        actual: Revision,
    },
}

impl<E: Display> Display for ApplicationError<E> {
    fn fmt(&self, formatter: &mut Formatter<'_>) -> std::fmt::Result {
        match self {
            Self::Domain(error) => Display::fmt(error, formatter),
            Self::RevisionConflict { expected, actual } => write!(
                formatter,
                "revision conflict: expected {}, actual {}",
                expected.value(),
                actual.value()
            ),
            Self::Store(error) => write!(formatter, "journal store error: {error}"),
            Self::StoreRevisionMismatch { expected, actual } => write!(
                formatter,
                "journal store returned revision {}, expected {}",
                actual.value(),
                expected.value()
            ),
        }
    }
}

impl<E: Error + 'static> Error for ApplicationError<E> {}

#[cfg(test)]
pub(crate) mod tests {
    use super::{ApplicationError, RecordObservation, record_observation};
    use shadowstudio_domain_kernel::{DomainEvent, ObservationId, ProjectId, Revision};
    use shadowstudio_ports::JournalStore;
    use std::error::Error;
    use std::fmt::{Display, Formatter};

    #[derive(Clone, Copy, Debug, Eq, PartialEq)]
    pub(crate) enum FakeStoreError {
        ConcurrentWrite,
    }

    impl Display for FakeStoreError {
        fn fmt(&self, formatter: &mut Formatter<'_>) -> std::fmt::Result {
            match self {
                Self::ConcurrentWrite => formatter.write_str("concurrent write"),
            }
        }
    }

    impl Error for FakeStoreError {}

    pub(crate) struct FakeJournalStore {
        pub(crate) revision: Revision,
        pub(crate) appended: Vec<DomainEvent>,
        pub(crate) returned_revision: Option<Revision>,
        pub(crate) append_error: Option<FakeStoreError>,
    }

    impl FakeJournalStore {
        pub(crate) fn at_revision(revision: Revision) -> Self {
            Self {
                revision,
                appended: Vec::new(),
                returned_revision: None,
                append_error: None,
            }
        }
    }

    impl JournalStore for FakeJournalStore {
        type Error = FakeStoreError;

        fn current_revision(&self, _project_id: &ProjectId) -> Result<Revision, Self::Error> {
            Ok(self.revision)
        }

        fn append(
            &mut self,
            _project_id: &ProjectId,
            _expected_revision: Revision,
            events: &[DomainEvent],
        ) -> Result<Revision, Self::Error> {
            if let Some(error) = self.append_error {
                return Err(error);
            }
            self.appended.extend_from_slice(events);
            Ok(self
                .returned_revision
                .unwrap_or_else(|| self.revision.next().expect("test revision must increment")))
        }
    }

    fn command(base_revision: u64) -> RecordObservation {
        RecordObservation {
            project_id: ProjectId::parse("project-1").expect("valid project id"),
            observation_id: ObservationId::parse("observation-1").expect("valid observation id"),
            base_revision: Revision::new(base_revision),
        }
    }

    #[test]
    fn appends_one_domain_event_at_the_expected_revision() {
        let mut store = FakeJournalStore {
            revision: Revision::new(7),
            appended: Vec::new(),
            returned_revision: None,
            append_error: None,
        };

        let result = record_observation(&mut store, command(7));

        assert_eq!(result, Ok(Revision::new(8)));
        assert_eq!(store.appended.len(), 1);
        assert!(matches!(
            &store.appended[0],
            DomainEvent::ObservationRecorded {
                base_revision,
                resulting_revision,
                ..
            } if *base_revision == Revision::new(7)
                && *resulting_revision == Revision::new(8)
        ));
    }

    #[test]
    fn rejects_a_stale_command_without_appending() {
        let mut store = FakeJournalStore {
            revision: Revision::new(9),
            appended: Vec::new(),
            returned_revision: None,
            append_error: None,
        };

        let result = record_observation(&mut store, command(8));

        assert_eq!(
            result,
            Err(ApplicationError::RevisionConflict {
                expected: Revision::new(8),
                actual: Revision::new(9),
            })
        );
        assert!(store.appended.is_empty());
    }

    #[test]
    fn rejects_a_store_revision_that_breaks_the_append_contract() {
        let mut store = FakeJournalStore {
            revision: Revision::new(3),
            appended: Vec::new(),
            returned_revision: Some(Revision::new(5)),
            append_error: None,
        };

        let result = record_observation(&mut store, command(3));

        assert_eq!(
            result,
            Err(ApplicationError::StoreRevisionMismatch {
                expected: Revision::new(4),
                actual: Revision::new(5),
            })
        );
    }

    #[test]
    fn propagates_an_atomic_append_conflict_without_persisting() {
        let mut store = FakeJournalStore {
            revision: Revision::new(11),
            appended: Vec::new(),
            returned_revision: None,
            append_error: Some(FakeStoreError::ConcurrentWrite),
        };

        let result = record_observation(&mut store, command(11));

        assert_eq!(
            result,
            Err(ApplicationError::Store(FakeStoreError::ConcurrentWrite))
        );
        assert!(store.appended.is_empty());
    }
}
