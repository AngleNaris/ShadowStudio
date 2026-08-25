mod adaptive_sampling;
mod media;

pub use adaptive_sampling::{
    AdaptiveSamplingConfig, AdaptiveSamplingPipeline, AuthorizedVideoInput, ContactSheetFrame,
    FrameEvidence, SAMPLING_PIPELINE_VERSION, SamplingManifest, SamplingProfile, SamplingRunMode,
    SamplingState, StateTransition, read_cached_contact_sheet, sampling_cache_key,
};
pub use media::{MediaPipeline, MediaPipelineConfig, read_cached_thumbnail};

use sha2::{Digest, Sha256};
use shadowstudio_domain_kernel::{
    AssetDescriptor, AssetId, AssetKind, AssetSourceId, DomainError, ProjectId,
};
use shadowstudio_ports::AssetSourcePort;
use std::collections::HashMap;
use std::error::Error;
use std::fmt::{Display, Formatter};
use std::fs;
use std::path::{Path, PathBuf};
use std::time::UNIX_EPOCH;

pub struct AssetSourceAdapterBoundary;

pub fn requires_asset_source_port<T: AssetSourcePort>() {}

#[derive(Debug)]
pub enum FileSystemAssetSourceError {
    DuplicateSource {
        project_id: ProjectId,
        source_id: AssetSourceId,
    },
    RootUnavailable(PathBuf),
    RootIsSymlink(PathBuf),
    UnknownSource(AssetSourceId),
    Io(std::io::Error),
    Domain(DomainError),
}

impl Display for FileSystemAssetSourceError {
    fn fmt(&self, formatter: &mut Formatter<'_>) -> std::fmt::Result {
        match self {
            Self::DuplicateSource {
                project_id,
                source_id,
            } => {
                write!(
                    formatter,
                    "duplicate authorized source {} for project {}",
                    source_id.as_str(),
                    project_id.as_str()
                )
            }
            Self::RootIsSymlink(path) => {
                write!(
                    formatter,
                    "authorized source root must not be a symbolic link: {}",
                    path.display()
                )
            }
            Self::RootUnavailable(path) => {
                write!(
                    formatter,
                    "authorized source root is unavailable: {}",
                    path.display()
                )
            }
            Self::UnknownSource(source_id) => {
                write!(
                    formatter,
                    "unknown authorized source {}",
                    source_id.as_str()
                )
            }
            Self::Io(error) => Display::fmt(error, formatter),
            Self::Domain(error) => Display::fmt(error, formatter),
        }
    }
}

impl Error for FileSystemAssetSourceError {
    fn source(&self) -> Option<&(dyn Error + 'static)> {
        match self {
            Self::Io(error) => Some(error),
            Self::Domain(error) => Some(error),
            _ => None,
        }
    }
}

impl From<std::io::Error> for FileSystemAssetSourceError {
    fn from(error: std::io::Error) -> Self {
        Self::Io(error)
    }
}

impl From<DomainError> for FileSystemAssetSourceError {
    fn from(error: DomainError) -> Self {
        Self::Domain(error)
    }
}

#[derive(Debug)]
pub struct AuthorizedFileSystemAssetSource {
    roots: HashMap<(ProjectId, AssetSourceId), PathBuf>,
    media_pipeline: Option<MediaPipeline>,
    max_media_probes: usize,
}

impl AuthorizedFileSystemAssetSource {
    pub fn new(
        sources: impl IntoIterator<Item = (ProjectId, AssetSourceId, PathBuf)>,
    ) -> Result<Self, FileSystemAssetSourceError> {
        let mut roots = HashMap::new();
        for (project_id, source_id, root) in sources {
            let root_metadata = fs::symlink_metadata(&root)
                .map_err(|_| FileSystemAssetSourceError::RootUnavailable(root.clone()))?;
            if root_metadata.file_type().is_symlink() {
                return Err(FileSystemAssetSourceError::RootIsSymlink(root));
            }
            let root = fs::canonicalize(&root)
                .map_err(|_| FileSystemAssetSourceError::RootUnavailable(root.clone()))?;
            if !root.is_dir() {
                return Err(FileSystemAssetSourceError::RootUnavailable(root));
            }
            if roots
                .insert((project_id.clone(), source_id.clone()), root)
                .is_some()
            {
                return Err(FileSystemAssetSourceError::DuplicateSource {
                    project_id,
                    source_id,
                });
            }
        }
        Ok(Self {
            roots,
            media_pipeline: None,
            max_media_probes: 0,
        })
    }

    pub fn with_media_pipeline(
        mut self,
        media_pipeline: MediaPipeline,
        max_media_probes: usize,
    ) -> Self {
        self.media_pipeline = Some(media_pipeline);
        self.max_media_probes = max_media_probes;
        self
    }

    pub fn authorized_root(
        &self,
        project_id: &ProjectId,
        source_id: &AssetSourceId,
    ) -> Result<&Path, FileSystemAssetSourceError> {
        self.roots
            .get(&(project_id.clone(), source_id.clone()))
            .map(PathBuf::as_path)
            .ok_or_else(|| FileSystemAssetSourceError::UnknownSource(source_id.clone()))
    }

    fn scan_root(
        &self,
        source_id: &AssetSourceId,
        root: &Path,
        limit: usize,
    ) -> Result<Vec<AssetDescriptor>, FileSystemAssetSourceError> {
        let mut discovered = Vec::new();
        let mut pending = vec![root.to_path_buf()];
        while let Some(directory) = pending.pop() {
            let mut entries = fs::read_dir(&directory)?.collect::<Result<Vec<_>, _>>()?;
            entries.sort_by_key(|entry| entry.path());
            for entry in entries.into_iter().rev() {
                let path = entry.path();
                let metadata = fs::symlink_metadata(&path)?;
                if metadata.file_type().is_symlink() {
                    continue;
                }
                if metadata.is_dir() {
                    pending.push(path);
                    continue;
                }
                if !metadata.is_file() || discovered.len() >= limit {
                    continue;
                }
                let relative_path = path
                    .strip_prefix(root)
                    .map_err(|_| FileSystemAssetSourceError::RootUnavailable(root.to_path_buf()))?;
                let normalized_relative_path = relative_path.to_string_lossy().replace('\\', "/");
                let asset_id = stable_asset_id(source_id, relative_path)?;
                let display_name = path
                    .file_name()
                    .map(|name| name.to_string_lossy().into_owned())
                    .unwrap_or_else(|| normalized_relative_path.clone());
                let modified_unix_ms = metadata
                    .modified()
                    .ok()
                    .and_then(|modified| modified.duration_since(UNIX_EPOCH).ok())
                    .map(|duration| u64::try_from(duration.as_millis()).unwrap_or(u64::MAX))
                    .unwrap_or(0);
                discovered.push(DiscoveredAsset {
                    asset_id,
                    path,
                    relative_path: normalized_relative_path,
                    display_name,
                    kind: classify_asset_kind(&entry.path()),
                    file_size_bytes: metadata.len(),
                    modified_unix_ms,
                });
            }
            if discovered.len() >= limit {
                break;
            }
        }
        discovered.sort_by(|left, right| {
            left.display_name
                .to_lowercase()
                .cmp(&right.display_name.to_lowercase())
                .then_with(|| left.asset_id.as_str().cmp(right.asset_id.as_str()))
        });
        let mut assets = Vec::with_capacity(discovered.len());
        for (index, file) in discovered.into_iter().enumerate() {
            let inspection = self
                .media_pipeline
                .as_ref()
                .filter(|_| {
                    index < self.max_media_probes
                        && matches!(
                            file.kind,
                            AssetKind::Video | AssetKind::Audio | AssetKind::Image
                        )
                })
                .map(|pipeline| {
                    pipeline.inspect(
                        source_id,
                        &file.relative_path,
                        &file.path,
                        file.kind,
                        file.file_size_bytes,
                        file.modified_unix_ms,
                    )
                });
            let mut asset = AssetDescriptor::new(
                file.asset_id,
                source_id.clone(),
                file.display_name,
                file.kind,
                inspection.as_ref().and_then(|value| value.duration_us),
            )?
            .with_source_facts(
                file.relative_path,
                file.file_size_bytes,
                file.modified_unix_ms,
            )?;
            asset = match inspection {
                Some(inspection) => match inspection.safe_error_code {
                    Some(code) => asset.with_media_failed_details(
                        code,
                        inspection.pixel_width,
                        inspection.pixel_height,
                        inspection.audio_sample_rate_hz,
                    )?,
                    None => asset.with_media_ready(
                        inspection.pixel_width,
                        inspection.pixel_height,
                        inspection.audio_sample_rate_hz,
                        inspection.thumbnail_key,
                    ),
                },
                None if matches!(file.kind, AssetKind::Document | AssetKind::Other) => {
                    asset.with_media_not_applicable()
                }
                None => asset,
            };
            assets.push(asset);
        }
        Ok(assets)
    }
}

#[derive(Debug)]
struct DiscoveredAsset {
    asset_id: AssetId,
    path: PathBuf,
    relative_path: String,
    display_name: String,
    kind: AssetKind,
    file_size_bytes: u64,
    modified_unix_ms: u64,
}

impl AssetSourcePort for AuthorizedFileSystemAssetSource {
    type Error = FileSystemAssetSourceError;

    fn inspect_authorized_source(
        &self,
        project_id: &ProjectId,
        source_id: &AssetSourceId,
        limit: usize,
    ) -> Result<Vec<AssetDescriptor>, Self::Error> {
        let root = self
            .roots
            .get(&(project_id.clone(), source_id.clone()))
            .ok_or_else(|| FileSystemAssetSourceError::UnknownSource(source_id.clone()))?;
        self.scan_root(source_id, root, limit)
    }
}

fn stable_asset_id(
    source_id: &AssetSourceId,
    relative_path: &Path,
) -> Result<AssetId, DomainError> {
    let mut digest = Sha256::new();
    digest.update(source_id.as_str().as_bytes());
    digest.update([0]);
    update_path_digest(&mut digest, relative_path);
    AssetId::parse(format!("asset-{}", hex_bytes(&digest.finalize())))
}

#[cfg(windows)]
fn update_path_digest(digest: &mut Sha256, path: &Path) {
    use std::os::windows::ffi::OsStrExt;
    for value in path.as_os_str().encode_wide() {
        digest.update(value.to_le_bytes());
    }
}

#[cfg(unix)]
fn update_path_digest(digest: &mut Sha256, path: &Path) {
    use std::os::unix::ffi::OsStrExt;
    digest.update(path.as_os_str().as_bytes());
}

fn hex_bytes(bytes: &[u8]) -> String {
    let mut output = String::with_capacity(bytes.len() * 2);
    for byte in bytes {
        use std::fmt::Write;
        write!(&mut output, "{byte:02x}").expect("writing to String cannot fail");
    }
    output
}

fn classify_asset_kind(path: &Path) -> AssetKind {
    let extension = path
        .extension()
        .and_then(|value| value.to_str())
        .unwrap_or_default()
        .to_ascii_lowercase();
    match extension.as_str() {
        "3gp" | "avi" | "m4v" | "mkv" | "mov" | "mp4" | "mpeg" | "mpg" | "webm" => AssetKind::Video,
        "aac" | "aiff" | "flac" | "m4a" | "mp3" | "ogg" | "wav" | "wma" => AssetKind::Audio,
        "avif" | "bmp" | "gif" | "heic" | "jpeg" | "jpg" | "png" | "tif" | "tiff" | "webp" => {
            AssetKind::Image
        }
        "doc" | "docx" | "md" | "pdf" | "ppt" | "pptx" | "rtf" | "txt" | "xls" | "xlsx" => {
            AssetKind::Document
        }
        _ => AssetKind::Other,
    }
}

#[cfg(test)]
mod tests {
    use super::{AuthorizedFileSystemAssetSource, FileSystemAssetSourceError};
    use shadowstudio_domain_kernel::{AssetKind, AssetSourceId, ProjectId};
    use shadowstudio_ports::AssetSourcePort;
    use std::fs;
    use std::path::PathBuf;
    use std::time::{SystemTime, UNIX_EPOCH};

    fn temp_dir(name: &str) -> PathBuf {
        let nonce = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .expect("clock after epoch")
            .as_nanos();
        let path = std::env::temp_dir().join(format!(
            "shadowstudio-asset-source-{}-{name}-{nonce}",
            std::process::id()
        ));
        fs::create_dir_all(&path).expect("create test directory");
        path
    }

    #[test]
    fn scans_only_an_authorized_root_with_stable_ids_and_kinds() {
        let root = temp_dir("scan");
        fs::create_dir(root.join("nested")).expect("create nested directory");
        fs::write(root.join("clip.mp4"), b"video").expect("write video");
        fs::write(root.join("nested").join("notes.txt"), b"notes").expect("write document");
        let source_id = AssetSourceId::parse("source-1").expect("valid source id");
        let project_id = ProjectId::parse("project-1").expect("valid project id");
        let source = AuthorizedFileSystemAssetSource::new([(
            project_id.clone(),
            source_id.clone(),
            root.clone(),
        )])
        .expect("authorized source");

        let first = source
            .inspect_authorized_source(&project_id, &source_id, 10)
            .expect("first scan");
        let second = source
            .inspect_authorized_source(&project_id, &source_id, 10)
            .expect("second scan");

        assert_eq!(first, second);
        assert_eq!(first.len(), 2);
        assert!(first.iter().any(|asset| asset.kind() == AssetKind::Video));
        assert!(
            first
                .iter()
                .any(|asset| asset.kind() == AssetKind::Document)
        );
        fs::remove_dir_all(root).expect("remove test directory");
    }

    #[test]
    fn rejects_unknown_sources() {
        let root = temp_dir("unknown");
        let source_id = AssetSourceId::parse("source-1").expect("valid source id");
        let project_id = ProjectId::parse("project-1").expect("valid project id");
        let source =
            AuthorizedFileSystemAssetSource::new([(project_id.clone(), source_id, root.clone())])
                .expect("authorized source");
        let unknown = AssetSourceId::parse("source-2").expect("valid source id");

        assert!(matches!(
            source.inspect_authorized_source(&project_id, &unknown, 10),
            Err(FileSystemAssetSourceError::UnknownSource(source_id))
                if source_id == unknown
        ));
        fs::remove_dir_all(root).expect("remove test directory");
    }

    #[test]
    fn resolves_only_the_canonical_root_for_the_authorized_project_source_pair() {
        let root = temp_dir("authorized-root");
        let canonical_root = fs::canonicalize(&root).expect("canonical root");
        let project_id = ProjectId::parse("project-1").expect("valid project id");
        let source_id = AssetSourceId::parse("source-1").expect("valid source id");
        let other_project = ProjectId::parse("project-2").expect("valid project id");
        let source = AuthorizedFileSystemAssetSource::new([(
            project_id.clone(),
            source_id.clone(),
            root.clone(),
        )])
        .expect("authorized source");

        assert_eq!(
            source
                .authorized_root(&project_id, &source_id)
                .expect("authorized root"),
            canonical_root
        );
        assert!(matches!(
            source.authorized_root(&other_project, &source_id),
            Err(FileSystemAssetSourceError::UnknownSource(unknown))
                if unknown == source_id
        ));
        fs::remove_dir_all(root).expect("remove test directory");
    }

    #[test]
    fn authorization_is_scoped_to_the_project() {
        let root = temp_dir("project-scope");
        fs::write(root.join("clip.mp4"), b"video").expect("write video");
        let project_id = ProjectId::parse("project-1").expect("valid project id");
        let other_project = ProjectId::parse("project-2").expect("valid project id");
        let source_id = AssetSourceId::parse("source-1").expect("valid source id");
        let source =
            AuthorizedFileSystemAssetSource::new([(project_id, source_id.clone(), root.clone())])
                .expect("authorized source");

        assert!(matches!(
            source.inspect_authorized_source(&other_project, &source_id, 10),
            Err(FileSystemAssetSourceError::UnknownSource(unknown))
                if unknown == source_id
        ));
        fs::remove_dir_all(root).expect("remove test directory");
    }
}
