use serde::{Deserialize, Deserializer};
use std::fmt;
use zeroize::Zeroize;

pub const PROVIDER_CREDENTIAL_TARGET_PREFIX: &str = "ShadowStudio/Provider/";
const MAX_CREDENTIAL_BLOB_SIZE: usize = 2_560;

pub struct SecretValue(String);

impl SecretValue {
    pub fn new(mut value: String) -> Result<Self, SecretStoreError> {
        if let Err(error) = validate_secret(&value) {
            value.zeroize();
            return Err(error);
        }
        Ok(Self(value))
    }

    pub fn expose(&self) -> &str {
        &self.0
    }
}

impl Drop for SecretValue {
    fn drop(&mut self) {
        self.0.zeroize();
    }
}

impl<'de> Deserialize<'de> for SecretValue {
    fn deserialize<D>(deserializer: D) -> Result<Self, D::Error>
    where
        D: Deserializer<'de>,
    {
        let value = String::deserialize(deserializer)?;
        Self::new(value).map_err(serde::de::Error::custom)
    }
}

#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub enum SecretStoreError {
    InvalidTarget,
    InvalidSecret,
    NotFound,
    AccessDenied,
    Unavailable,
    OperationFailed,
}

impl SecretStoreError {
    pub fn code(self) -> &'static str {
        match self {
            Self::InvalidTarget => "PROVIDER_CREDENTIAL_TARGET_INVALID",
            Self::InvalidSecret => "PROVIDER_CREDENTIAL_INVALID",
            Self::NotFound => "PROVIDER_CREDENTIAL_MISSING",
            Self::AccessDenied => "PROVIDER_SECRET_STORE_ACCESS_DENIED",
            Self::Unavailable => "PROVIDER_SECRET_STORE_UNAVAILABLE",
            Self::OperationFailed => "PROVIDER_SECRET_STORE_OPERATION_FAILED",
        }
    }
}

impl fmt::Display for SecretStoreError {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        formatter.write_str(self.code())
    }
}

pub trait SecretStore: Send + Sync {
    fn read(&self, target: &str) -> Result<SecretValue, SecretStoreError>;
    fn write(&self, target: &str, secret: &str) -> Result<(), SecretStoreError>;
    fn delete(&self, target: &str) -> Result<(), SecretStoreError>;
}

#[derive(Default)]
pub struct PlatformSecretStore;

fn validate_target(target: &str) -> Result<(), SecretStoreError> {
    if target.trim() != target
        || !target.starts_with(PROVIDER_CREDENTIAL_TARGET_PREFIX)
        || target.len() == PROVIDER_CREDENTIAL_TARGET_PREFIX.len()
        || target.contains('\0')
        || target.encode_utf16().count() > 32_767
    {
        return Err(SecretStoreError::InvalidTarget);
    }
    Ok(())
}

fn validate_secret(secret: &str) -> Result<(), SecretStoreError> {
    if secret.is_empty() || secret.contains('\0') || secret.len() > MAX_CREDENTIAL_BLOB_SIZE {
        return Err(SecretStoreError::InvalidSecret);
    }
    Ok(())
}

#[cfg(windows)]
mod windows {
    use super::{
        MAX_CREDENTIAL_BLOB_SIZE, PlatformSecretStore, SecretStore, SecretStoreError, SecretValue,
        validate_secret, validate_target,
    };
    use std::ptr;
    use std::slice;
    use windows_sys::Win32::Foundation::{
        ERROR_ACCESS_DENIED, ERROR_NOT_FOUND, ERROR_NOT_SUPPORTED, GetLastError,
    };
    use windows_sys::Win32::Security::Credentials::{
        CRED_PERSIST_LOCAL_MACHINE, CRED_TYPE_GENERIC, CREDENTIALW, CredDeleteW, CredFree,
        CredReadW, CredWriteW,
    };
    use zeroize::Zeroizing;

    struct CredentialGuard(*mut CREDENTIALW);

    impl Drop for CredentialGuard {
        fn drop(&mut self) {
            if !self.0.is_null() {
                unsafe { CredFree(self.0.cast()) };
            }
        }
    }

    fn wide(value: &str) -> Vec<u16> {
        value.encode_utf16().chain(Some(0)).collect()
    }

    fn last_error() -> SecretStoreError {
        match unsafe { GetLastError() } {
            ERROR_NOT_FOUND => SecretStoreError::NotFound,
            ERROR_ACCESS_DENIED => SecretStoreError::AccessDenied,
            ERROR_NOT_SUPPORTED => SecretStoreError::Unavailable,
            _ => SecretStoreError::OperationFailed,
        }
    }

    impl SecretStore for PlatformSecretStore {
        fn read(&self, target: &str) -> Result<SecretValue, SecretStoreError> {
            validate_target(target)?;
            let target = wide(target);
            let mut raw = ptr::null_mut::<CREDENTIALW>();
            if unsafe { CredReadW(target.as_ptr(), CRED_TYPE_GENERIC, 0, &mut raw) } == 0 {
                return Err(last_error());
            }
            if raw.is_null() {
                return Err(SecretStoreError::OperationFailed);
            }
            let credential = CredentialGuard(raw);
            let credential = unsafe { &*credential.0 };
            let size = credential.CredentialBlobSize as usize;
            if size == 0 || size > MAX_CREDENTIAL_BLOB_SIZE {
                return Err(SecretStoreError::InvalidSecret);
            }
            if credential.CredentialBlob.is_null() {
                return Err(SecretStoreError::OperationFailed);
            }
            let bytes = Zeroizing::new(unsafe {
                slice::from_raw_parts(credential.CredentialBlob, size).to_vec()
            });
            let value = std::str::from_utf8(bytes.as_slice())
                .map_err(|_| SecretStoreError::OperationFailed)?
                .to_owned();
            SecretValue::new(value)
        }

        fn write(&self, target: &str, secret: &str) -> Result<(), SecretStoreError> {
            validate_target(target)?;
            validate_secret(secret)?;
            let mut target = wide(target);
            let mut username = wide("ShadowStudio Provider");
            let mut secret = Zeroizing::new(secret.as_bytes().to_vec());
            let credential = CREDENTIALW {
                Type: CRED_TYPE_GENERIC,
                TargetName: target.as_mut_ptr(),
                CredentialBlobSize: secret.len() as u32,
                CredentialBlob: secret.as_mut_ptr(),
                Persist: CRED_PERSIST_LOCAL_MACHINE,
                UserName: username.as_mut_ptr(),
                ..Default::default()
            };
            let result = unsafe { CredWriteW(&credential, 0) };
            if result == 0 {
                return Err(last_error());
            }
            Ok(())
        }

        fn delete(&self, target: &str) -> Result<(), SecretStoreError> {
            validate_target(target)?;
            let target = wide(target);
            if unsafe { CredDeleteW(target.as_ptr(), CRED_TYPE_GENERIC, 0) } == 0 {
                return Err(last_error());
            }
            Ok(())
        }
    }
}

#[cfg(not(windows))]
impl SecretStore for PlatformSecretStore {
    fn read(&self, target: &str) -> Result<SecretValue, SecretStoreError> {
        validate_target(target)?;
        Err(SecretStoreError::Unavailable)
    }

    fn write(&self, target: &str, secret: &str) -> Result<(), SecretStoreError> {
        validate_target(target)?;
        validate_secret(secret)?;
        Err(SecretStoreError::Unavailable)
    }

    fn delete(&self, target: &str) -> Result<(), SecretStoreError> {
        validate_target(target)?;
        Err(SecretStoreError::Unavailable)
    }
}

#[cfg(test)]
mod tests {
    use super::{
        PROVIDER_CREDENTIAL_TARGET_PREFIX, PlatformSecretStore, SecretStore, SecretStoreError,
        validate_secret, validate_target,
    };

    #[cfg(windows)]
    struct CredentialCleanup<'a> {
        store: &'a PlatformSecretStore,
        target: &'a str,
    }

    #[cfg(windows)]
    impl Drop for CredentialCleanup<'_> {
        fn drop(&mut self) {
            let _ = self.store.delete(self.target);
        }
    }

    #[test]
    fn rejects_unsafe_targets_and_secrets() {
        assert_eq!(
            validate_target("provider/key"),
            Err(SecretStoreError::InvalidTarget)
        );
        assert_eq!(
            validate_target("ShadowStudio/Provider/\0key"),
            Err(SecretStoreError::InvalidTarget)
        );
        assert_eq!(validate_secret(""), Err(SecretStoreError::InvalidSecret));
        assert_eq!(
            validate_secret(&"x".repeat(2_561)),
            Err(SecretStoreError::InvalidSecret)
        );
    }

    #[cfg(windows)]
    #[test]
    fn windows_credential_manager_round_trip_is_bounded_and_cleaned() {
        let store = PlatformSecretStore;
        let target = format!(
            "{PROVIDER_CREDENTIAL_TARGET_PREFIX}test/{}-{}",
            std::process::id(),
            std::time::SystemTime::now()
                .duration_since(std::time::UNIX_EPOCH)
                .expect("system time")
                .as_nanos()
        );
        let secret = "stage9-test-secret-\u{661f}\u{5149}";

        let _ = store.delete(&target);
        store.write(&target, secret).expect("write test credential");
        let _cleanup = CredentialCleanup {
            store: &store,
            target: &target,
        };
        let stored = store.read(&target).expect("read test credential");
        assert_eq!(stored.expose(), secret);
        drop(stored);
        store.delete(&target).expect("delete test credential");
        assert_eq!(store.read(&target).err(), Some(SecretStoreError::NotFound));
    }
}
