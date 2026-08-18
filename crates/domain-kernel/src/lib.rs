use std::error::Error;
use std::fmt::{Display, Formatter};

#[derive(Clone, Debug, Eq, Hash, PartialEq)]
pub struct ProjectId(String);

impl ProjectId {
    pub fn parse(value: impl Into<String>) -> Result<Self, DomainError> {
        let value = value.into();
        if value.trim().is_empty() {
            return Err(DomainError::EmptyIdentifier("project"));
        }
        if value.trim() != value {
            return Err(DomainError::SurroundingWhitespace("project"));
        }
        Ok(Self(value))
    }

    pub fn as_str(&self) -> &str {
        &self.0
    }
}

#[derive(Clone, Debug, Eq, Hash, PartialEq)]
pub struct ObservationId(String);

impl ObservationId {
    pub fn parse(value: impl Into<String>) -> Result<Self, DomainError> {
        let value = value.into();
        if value.trim().is_empty() {
            return Err(DomainError::EmptyIdentifier("observation"));
        }
        if value.trim() != value {
            return Err(DomainError::SurroundingWhitespace("observation"));
        }
        Ok(Self(value))
    }

    pub fn as_str(&self) -> &str {
        &self.0
    }
}

#[derive(Clone, Copy, Debug, Default, Eq, Ord, PartialEq, PartialOrd)]
pub struct Revision(u64);

impl Revision {
    pub const INITIAL: Self = Self(0);

    pub const fn new(value: u64) -> Self {
        Self(value)
    }

    pub const fn value(self) -> u64 {
        self.0
    }

    pub fn next(self) -> Result<Self, DomainError> {
        self.0
            .checked_add(1)
            .map(Self)
            .ok_or(DomainError::RevisionOverflow)
    }
}

#[derive(Clone, Debug, Eq, PartialEq)]
pub enum DomainEvent {
    ObservationRecorded {
        project_id: ProjectId,
        observation_id: ObservationId,
        base_revision: Revision,
        resulting_revision: Revision,
    },
}

#[derive(Clone, Debug, Eq, PartialEq)]
pub enum DomainError {
    EmptyIdentifier(&'static str),
    SurroundingWhitespace(&'static str),
    RevisionOverflow,
}

impl Display for DomainError {
    fn fmt(&self, formatter: &mut Formatter<'_>) -> std::fmt::Result {
        match self {
            Self::EmptyIdentifier(kind) => write!(formatter, "{kind} identifier must not be empty"),
            Self::SurroundingWhitespace(kind) => {
                write!(
                    formatter,
                    "{kind} identifier must not contain surrounding whitespace"
                )
            }
            Self::RevisionOverflow => formatter.write_str("revision overflowed u64"),
        }
    }
}

impl Error for DomainError {}

#[cfg(test)]
mod tests {
    use super::{DomainError, ObservationId, ProjectId, Revision};

    #[test]
    fn identifiers_reject_blank_values() {
        assert_eq!(
            ProjectId::parse("   "),
            Err(DomainError::EmptyIdentifier("project"))
        );
        assert_eq!(
            ObservationId::parse(""),
            Err(DomainError::EmptyIdentifier("observation"))
        );
    }

    #[test]
    fn identifiers_reject_surrounding_whitespace() {
        assert_eq!(
            ProjectId::parse(" project-1"),
            Err(DomainError::SurroundingWhitespace("project"))
        );
        assert_eq!(
            ObservationId::parse("observation-1 "),
            Err(DomainError::SurroundingWhitespace("observation"))
        );
    }

    #[test]
    fn revision_increment_is_checked() {
        assert_eq!(Revision::new(41).next(), Ok(Revision::new(42)));
        assert_eq!(
            Revision::new(u64::MAX).next(),
            Err(DomainError::RevisionOverflow)
        );
    }
}
