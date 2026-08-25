mod secret_store;

use serde::Serialize;
use shadowstudio_agent_runtime_adapter_boundary::{
    OpenAiCompatibleProviderConfig, PiAgentRuntime, PiAgentRuntimeConfig,
};
use shadowstudio_app_core::{
    AssetCommand, AssetQuery, AssetQueryResult, execute_asset_query, handle_asset_command,
    refresh_asset_index, request_organization_proposal,
};
use shadowstudio_asset_source_adapter_boundary::{
    AdaptiveSamplingConfig, AdaptiveSamplingPipeline, AuthorizedFileSystemAssetSource,
    AuthorizedVideoInput, ContactSheetFrame, FrameEvidence, MediaPipeline, MediaPipelineConfig,
    SamplingManifest, SamplingProfile, SamplingRunMode, SamplingState, StateTransition,
    read_cached_thumbnail,
};
use shadowstudio_domain_kernel::{
    ApprovalEvidence, ApprovalId, ApproverId, AssetAvailability, AssetId, AssetKind, AssetSourceId,
    OrganizationProposal, ProjectId, ProposalId,
};
use shadowstudio_journal_boundary::SqliteAssetStore;
use shadowstudio_ports::{
    AssetProjectionQuery, AssetSearchQuery, JournalStore, OrganizationProposalQuery,
    OrganizationProposalState, VirtualCollectionProjectionQuery,
};
use std::collections::BTreeMap;
use std::env;
use std::path::PathBuf;
use std::sync::Mutex;
use std::time::Duration;
use tauri::State;
use tauri_plugin_dialog::DialogExt;

use secret_store::{PlatformSecretStore, SecretStore, SecretStoreError, SecretValue};

const DEFAULT_PROJECT_ID: &str = "shadowstudio-spike";
const DEFAULT_SOURCE_ID: &str = "local-media";
const MAX_PROJECTION_ITEMS: usize = 200;
const MAX_MEDIA_PROBES: usize = 200;
const MEDIA_TOOL_TIMEOUT: Duration = Duration::from_secs(8);

#[derive(Clone, Debug)]
struct HostAssetSearchOptions {
    asset_kinds: Vec<AssetKind>,
    availabilities: Vec<AssetAvailability>,
    media_statuses: Vec<String>,
    sort: String,
}

impl Default for HostAssetSearchOptions {
    fn default() -> Self {
        Self {
            asset_kinds: Vec::new(),
            availabilities: Vec::new(),
            media_statuses: Vec::new(),
            sort: "RELEVANCE".to_owned(),
        }
    }
}

impl HostAssetSearchOptions {
    fn from_wire(
        asset_kinds: Vec<String>,
        availabilities: Vec<String>,
        media_statuses: Vec<String>,
        sort: String,
    ) -> Result<Self, String> {
        Ok(Self {
            asset_kinds: asset_kinds
                .into_iter()
                .map(|value| parse_asset_kind_filter(&value))
                .collect::<Result<_, _>>()?,
            availabilities: availabilities
                .into_iter()
                .map(|value| parse_availability_filter(&value))
                .collect::<Result<_, _>>()?,
            media_statuses: media_statuses
                .into_iter()
                .map(|value| parse_media_status_filter(&value))
                .collect::<Result<_, _>>()?,
            sort: parse_asset_search_sort(&sort)?,
        })
    }
}

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ProviderStatusView {
    mode: &'static str,
    state: &'static str,
    provider_id: Option<String>,
    model_id: Option<String>,
    endpoint_host: Option<String>,
    configured: bool,
    data_level: &'static str,
    safe_error_code: Option<&'static str>,
}

impl ProviderStatusView {
    fn deterministic() -> Self {
        Self {
            mode: "deterministic",
            state: "DETERMINISTIC",
            provider_id: None,
            model_id: None,
            endpoint_host: None,
            configured: true,
            data_level: "DISABLED",
            safe_error_code: None,
        }
    }

    fn real(
        state: &'static str,
        provider_id: Option<String>,
        model_id: Option<String>,
        endpoint_host: Option<String>,
        configured: bool,
        safe_error_code: Option<&'static str>,
    ) -> Self {
        Self {
            mode: "openai_compatible",
            state,
            provider_id,
            model_id,
            endpoint_host,
            configured,
            data_level: "TEXT_METADATA",
            safe_error_code,
        }
    }

    fn host_unavailable(mut self) -> Self {
        self.state = "UNAVAILABLE";
        self.configured = false;
        self.safe_error_code = Some("HOST_CONFIGURATION_INVALID");
        self
    }

    fn host_configuration_invalid(mode: Option<&str>) -> Self {
        if mode == Some("openai_compatible") {
            Self::real(
                "UNAVAILABLE",
                None,
                None,
                None,
                false,
                Some("HOST_CONFIGURATION_INVALID"),
            )
        } else {
            Self::deterministic().host_unavailable()
        }
    }
}

struct ProviderActivation {
    provider: Option<OpenAiCompatibleProviderConfig>,
    status: ProviderStatusView,
    credential_target: Option<String>,
    initialization_error: Option<&'static str>,
}

impl ProviderActivation {
    fn deterministic() -> Self {
        Self {
            provider: None,
            status: ProviderStatusView::deterministic(),
            credential_target: None,
            initialization_error: None,
        }
    }

    fn blocked(
        state: &'static str,
        safe_error_code: &'static str,
        provider_id: Option<String>,
        model_id: Option<String>,
        endpoint_host: Option<String>,
        credential_target: Option<String>,
    ) -> Self {
        Self {
            provider: None,
            status: ProviderStatusView::real(
                state,
                provider_id,
                model_id,
                endpoint_host,
                false,
                Some(safe_error_code),
            ),
            credential_target,
            initialization_error: Some(safe_error_code),
        }
    }
}

#[derive(Clone)]
pub struct HostConfig {
    pub database_path: PathBuf,
    pub source_root: Option<PathBuf>,
    pub media_cache_root: PathBuf,
    pub ffprobe_program: PathBuf,
    pub ffmpeg_program: PathBuf,
    pub node_program: PathBuf,
    pub pi_host_script: PathBuf,
    pub pi_working_directory: PathBuf,
    pub project_id: String,
    pub source_id: String,
    pub provider: Option<OpenAiCompatibleProviderConfig>,
    provider_status: ProviderStatusView,
    provider_credential_target: Option<String>,
    provider_initialization_error: Option<&'static str>,
}

impl HostConfig {
    fn from_environment_with(secret_store: &dyn SecretStore) -> Result<Self, String> {
        let activation = provider_from_lookup(|name| env::var(name).ok(), secret_store);
        let database_path = required_path("SHADOWSTUDIO_SPIKE_DB")?;
        let media_cache_root = env::var_os("SHADOWSTUDIO_MEDIA_CACHE_DIR")
            .map(PathBuf::from)
            .unwrap_or_else(|| {
                database_path
                    .parent()
                    .unwrap_or_else(|| std::path::Path::new("."))
                    .join("shadowstudio-derived")
                    .join("media-v1")
            });
        Ok(Self {
            database_path,
            source_root: env::var_os("SHADOWSTUDIO_SPIKE_SOURCE_ROOT").map(PathBuf::from),
            media_cache_root,
            ffprobe_program: env::var_os("SHADOWSTUDIO_FFPROBE_PROGRAM")
                .map(PathBuf::from)
                .unwrap_or_else(|| PathBuf::from("ffprobe")),
            ffmpeg_program: env::var_os("SHADOWSTUDIO_FFMPEG_PROGRAM")
                .map(PathBuf::from)
                .unwrap_or_else(|| PathBuf::from("ffmpeg")),
            node_program: env::var_os("SHADOWSTUDIO_NODE_PROGRAM")
                .map(PathBuf::from)
                .unwrap_or_else(|| PathBuf::from("node")),
            pi_host_script: required_path("SHADOWSTUDIO_PI_HOST_SCRIPT")?,
            pi_working_directory: required_path("SHADOWSTUDIO_PI_WORKDIR")?,
            project_id: env::var("SHADOWSTUDIO_SPIKE_PROJECT_ID")
                .unwrap_or_else(|_| DEFAULT_PROJECT_ID.to_owned()),
            source_id: env::var("SHADOWSTUDIO_SPIKE_SOURCE_ID")
                .unwrap_or_else(|_| DEFAULT_SOURCE_ID.to_owned()),
            provider: activation.provider,
            provider_status: activation.status,
            provider_credential_target: activation.credential_target,
            provider_initialization_error: activation.initialization_error,
        })
    }
}

fn required_path(name: &'static str) -> Result<PathBuf, String> {
    env::var_os(name)
        .map(PathBuf::from)
        .ok_or_else(|| format!("{name} is required for the desktop-host spike"))
}

fn provider_from_lookup(
    mut read: impl FnMut(&str) -> Option<String>,
    secret_store: &dyn SecretStore,
) -> ProviderActivation {
    let mode = read("SHADOWSTUDIO_PROVIDER_MODE")
        .filter(|value| !value.trim().is_empty())
        .unwrap_or_else(|| "deterministic".to_owned());
    if mode == "deterministic" {
        return ProviderActivation::deterministic();
    }
    if mode != "openai_compatible" {
        return ProviderActivation::blocked(
            "MISCONFIGURED",
            "PROVIDER_MODE_INVALID",
            None,
            None,
            None,
            None,
        );
    }
    if required_text(&mut read, "SHADOWSTUDIO_PROVIDER_DATA_LEVEL").as_deref()
        != Ok("TEXT_METADATA")
    {
        return ProviderActivation::blocked(
            "MISCONFIGURED",
            "PROVIDER_DATA_LEVEL_INVALID",
            None,
            None,
            None,
            None,
        );
    }
    if read("SHADOWSTUDIO_PROVIDER_MAX_RETRIES").is_some_and(|value| value.trim() != "0") {
        return ProviderActivation::blocked(
            "MISCONFIGURED",
            "PROVIDER_RETRY_POLICY_INVALID",
            None,
            None,
            None,
            None,
        );
    }

    let Ok(base_url) = required_text(&mut read, "SHADOWSTUDIO_PROVIDER_BASE_URL") else {
        return ProviderActivation::blocked(
            "MISCONFIGURED",
            "PROVIDER_ENDPOINT_INVALID",
            None,
            None,
            None,
            None,
        );
    };
    let Ok(host) = validated_https_host(&base_url) else {
        return ProviderActivation::blocked(
            "MISCONFIGURED",
            "PROVIDER_ENDPOINT_INVALID",
            None,
            None,
            None,
            None,
        );
    };
    let Ok(allowed_hosts) = required_text(&mut read, "SHADOWSTUDIO_PROVIDER_ALLOWED_HOSTS") else {
        return ProviderActivation::blocked(
            "MISCONFIGURED",
            "PROVIDER_HOST_NOT_ALLOWLISTED",
            None,
            None,
            Some(host),
            None,
        );
    };
    let normalized_hosts = allowed_hosts
        .split(',')
        .map(|value| value.trim().to_ascii_lowercase())
        .filter(|value| !value.is_empty())
        .collect::<Vec<_>>();
    if !normalized_hosts.iter().any(|allowed| allowed == &host) {
        return ProviderActivation::blocked(
            "MISCONFIGURED",
            "PROVIDER_HOST_NOT_ALLOWLISTED",
            None,
            None,
            Some(host),
            None,
        );
    }

    let provider_id = read("SHADOWSTUDIO_PROVIDER_ID")
        .filter(|value| !value.trim().is_empty())
        .unwrap_or_else(|| "shadowstudio-openai-compatible".to_owned());
    if validate_identifier("SHADOWSTUDIO_PROVIDER_ID", &provider_id).is_err() {
        return ProviderActivation::blocked(
            "MISCONFIGURED",
            "PROVIDER_IDENTIFIER_INVALID",
            None,
            None,
            Some(host),
            None,
        );
    }
    let Ok(model) = required_text(&mut read, "SHADOWSTUDIO_PROVIDER_MODEL") else {
        return ProviderActivation::blocked(
            "MISCONFIGURED",
            "PROVIDER_IDENTIFIER_INVALID",
            Some(provider_id),
            None,
            Some(host),
            None,
        );
    };
    if validate_identifier("SHADOWSTUDIO_PROVIDER_MODEL", &model).is_err() {
        return ProviderActivation::blocked(
            "MISCONFIGURED",
            "PROVIDER_IDENTIFIER_INVALID",
            Some(provider_id),
            None,
            Some(host),
            None,
        );
    }
    let Ok(context_window) = bounded_positive_integer(
        read("SHADOWSTUDIO_PROVIDER_CONTEXT_WINDOW"),
        "SHADOWSTUDIO_PROVIDER_CONTEXT_WINDOW",
        128_000,
        2_000_000,
    ) else {
        return ProviderActivation::blocked(
            "MISCONFIGURED",
            "PROVIDER_LIMIT_INVALID",
            Some(provider_id),
            Some(model),
            Some(host),
            None,
        );
    };
    let Ok(max_tokens) = bounded_positive_integer(
        read("SHADOWSTUDIO_PROVIDER_MAX_TOKENS"),
        "SHADOWSTUDIO_PROVIDER_MAX_TOKENS",
        4_096,
        131_072,
    ) else {
        return ProviderActivation::blocked(
            "MISCONFIGURED",
            "PROVIDER_LIMIT_INVALID",
            Some(provider_id),
            Some(model),
            Some(host),
            None,
        );
    };
    if max_tokens > context_window {
        return ProviderActivation::blocked(
            "MISCONFIGURED",
            "PROVIDER_LIMIT_INVALID",
            Some(provider_id),
            Some(model),
            Some(host),
            None,
        );
    }

    let credential_target =
        match required_text(&mut read, "SHADOWSTUDIO_PROVIDER_CREDENTIAL_TARGET") {
            Ok(target) => target,
            Err(_) => {
                return ProviderActivation::blocked(
                    "UNCONFIGURED",
                    "PROVIDER_CREDENTIAL_TARGET_MISSING",
                    Some(provider_id),
                    Some(model),
                    Some(host),
                    None,
                );
            }
        };
    let api_key = match secret_store.read(&credential_target) {
        Ok(secret) => secret,
        Err(error) => {
            let state = match error {
                SecretStoreError::NotFound => "UNCONFIGURED",
                SecretStoreError::Unavailable
                | SecretStoreError::AccessDenied
                | SecretStoreError::OperationFailed => "UNAVAILABLE",
                SecretStoreError::InvalidTarget | SecretStoreError::InvalidSecret => {
                    "MISCONFIGURED"
                }
            };
            return ProviderActivation::blocked(
                state,
                error.code(),
                Some(provider_id),
                Some(model),
                Some(host),
                Some(credential_target),
            );
        }
    };
    let provider = OpenAiCompatibleProviderConfig::new(
        provider_id.clone(),
        base_url.trim_end_matches('/'),
        model.clone(),
        api_key.expose(),
        normalized_hosts.join(","),
    )
    .with_limits(context_window, max_tokens);
    ProviderActivation {
        provider: Some(provider),
        status: ProviderStatusView::real(
            "READY",
            Some(provider_id),
            Some(model),
            Some(host),
            true,
            None,
        ),
        credential_target: Some(credential_target),
        initialization_error: None,
    }
}

fn required_text(
    read: &mut impl FnMut(&str) -> Option<String>,
    name: &'static str,
) -> Result<String, String> {
    read(name)
        .map(|value| value.trim().to_owned())
        .filter(|value| !value.is_empty())
        .ok_or_else(|| format!("{name} is required for openai_compatible Provider"))
}

fn validated_https_host(base_url: &str) -> Result<String, String> {
    let remainder = base_url
        .strip_prefix("https://")
        .ok_or_else(|| "SHADOWSTUDIO_PROVIDER_BASE_URL must use HTTPS".to_owned())?;
    if remainder.is_empty()
        || remainder.chars().any(char::is_whitespace)
        || remainder.contains(['@', '?', '#'])
    {
        return Err(
            "SHADOWSTUDIO_PROVIDER_BASE_URL cannot contain credentials, query or fragment"
                .to_owned(),
        );
    }
    let authority = remainder.split('/').next().unwrap_or_default();
    let host = authority.split(':').next().unwrap_or_default();
    if host.is_empty() {
        return Err("SHADOWSTUDIO_PROVIDER_BASE_URL must contain a host".to_owned());
    }
    Ok(host.to_ascii_lowercase())
}

fn validate_identifier(name: &'static str, value: &str) -> Result<(), String> {
    let mut characters = value.chars();
    let Some(first) = characters.next() else {
        return Err(format!("{name} is required"));
    };
    if value.len() > 128
        || !first.is_ascii_alphanumeric()
        || !characters.all(|character| {
            character.is_ascii_alphanumeric() || matches!(character, '.' | '_' | ':' | '/' | '-')
        })
    {
        return Err(format!("{name} is not a valid identifier"));
    }
    Ok(())
}

fn bounded_positive_integer(
    value: Option<String>,
    name: &'static str,
    fallback: u64,
    maximum: u64,
) -> Result<u64, String> {
    let Some(value) = value.filter(|value| !value.trim().is_empty()) else {
        return Ok(fallback);
    };
    let parsed = value
        .trim()
        .parse::<u64>()
        .map_err(|_| format!("{name} must be a positive integer"))?;
    if parsed == 0 || parsed > maximum {
        return Err(format!("{name} is outside the supported range"));
    }
    Ok(parsed)
}

pub struct HostCore {
    project_id: ProjectId,
    source_id: AssetSourceId,
    source: Option<AuthorizedFileSystemAssetSource>,
    store: SqliteAssetStore,
    agent: PiAgentRuntime,
    provider_status: ProviderStatusView,
    media_pipeline: MediaPipeline,
    sampling_pipeline: AdaptiveSamplingPipeline,
    media_cache_root: PathBuf,
}

impl HostCore {
    pub fn open(config: HostConfig) -> Result<Self, String> {
        if let Some(error) = config.provider_initialization_error {
            return Err(error.to_owned());
        }
        let project_id = ProjectId::parse(config.project_id).map_err(display_error)?;
        let source_id = AssetSourceId::parse(config.source_id).map_err(display_error)?;
        let media_config = MediaPipelineConfig {
            ffprobe_program: config.ffprobe_program,
            ffmpeg_program: config.ffmpeg_program,
            cache_root: config.media_cache_root.clone(),
            timeout: MEDIA_TOOL_TIMEOUT,
        };
        let media_pipeline = MediaPipeline::new(media_config.clone());
        let sampling_pipeline =
            AdaptiveSamplingPipeline::new(media_config, AdaptiveSamplingConfig::default())
                .map_err(str::to_owned)?;
        let source = config
            .source_root
            .map(|source_root| {
                AuthorizedFileSystemAssetSource::new([(
                    project_id.clone(),
                    source_id.clone(),
                    source_root,
                )])
                .map(|source| source.with_media_pipeline(media_pipeline.clone(), MAX_MEDIA_PROBES))
            })
            .transpose()
            .map_err(display_error)?;
        let store = SqliteAssetStore::open(config.database_path).map_err(display_error)?;
        let mut agent_config = PiAgentRuntimeConfig::new(
            config.node_program,
            config.pi_host_script,
            config.pi_working_directory,
        );
        if let Some(provider) = config.provider {
            agent_config = agent_config.with_openai_compatible_provider(provider);
        }
        let agent = PiAgentRuntime::new(agent_config);
        Ok(Self {
            project_id,
            source_id,
            source,
            store,
            agent,
            provider_status: config.provider_status,
            media_pipeline,
            sampling_pipeline,
            media_cache_root: config.media_cache_root,
        })
    }

    pub fn refresh(&mut self, limit: usize) -> Result<ProjectionSnapshot, String> {
        let source = self
            .source
            .as_ref()
            .ok_or_else(|| "no authorized asset source is selected".to_owned())?;
        let revision = self
            .store
            .current_revision(&self.project_id)
            .map_err(display_error)?;
        refresh_asset_index(
            source,
            &mut self.store,
            self.project_id.clone(),
            self.source_id.clone(),
            limit,
            revision,
        )
        .map_err(display_error)?;
        self.projection()
    }

    pub fn select_source_and_refresh(
        &mut self,
        source_root: PathBuf,
        limit: usize,
    ) -> Result<ProjectionSnapshot, String> {
        let source = AuthorizedFileSystemAssetSource::new([(
            self.project_id.clone(),
            self.source_id.clone(),
            source_root,
        )])
        .map_err(display_error)?
        .with_media_pipeline(self.media_pipeline.clone(), MAX_MEDIA_PROBES);
        let revision = self
            .store
            .current_revision(&self.project_id)
            .map_err(display_error)?;
        refresh_asset_index(
            &source,
            &mut self.store,
            self.project_id.clone(),
            self.source_id.clone(),
            limit,
            revision,
        )
        .map_err(display_error)?;
        self.source = Some(source);
        self.projection()
    }

    pub fn projection(&self) -> Result<ProjectionSnapshot, String> {
        let slice = self
            .store
            .search_assets(
                &self.project_id,
                &AssetSearchQuery::new(String::new(), MAX_PROJECTION_ITEMS),
            )
            .map_err(display_error)?;
        let revision = slice.revision().value();
        let context_digest = slice.context_digest().as_str().to_owned();
        let assets = slice.into_assets();
        let virtual_collections = self
            .store
            .confirmed_virtual_collections(&self.project_id)
            .map_err(display_error)?;
        let mut virtual_bins_by_asset = BTreeMap::<String, Vec<String>>::new();
        let default_user_bins = virtual_collections
            .iter()
            .map(|collection| {
                let collection_id = collection.collection_id().as_str().to_owned();
                let asset_ids = collection
                    .asset_ids()
                    .iter()
                    .map(|asset_id| {
                        virtual_bins_by_asset
                            .entry(asset_id.as_str().to_owned())
                            .or_default()
                            .push(collection_id.clone());
                        asset_id.as_str().to_owned()
                    })
                    .collect();
                BinView {
                    id: collection_id,
                    label: collection.label().to_owned(),
                    asset_ids,
                }
            })
            .collect();
        let asset_ids = assets
            .iter()
            .map(|asset| asset.asset_id().as_str().to_owned())
            .collect::<Vec<_>>();
        let positions = assets
            .iter()
            .enumerate()
            .map(|(index, asset)| {
                (
                    asset.asset_id().as_str().to_owned(),
                    CanvasPosition {
                        x: 32.0 + (index % 4) as f64 * 236.0,
                        y: 32.0 + (index / 4) as f64 * 164.0,
                        z: index as f64 + 1.0,
                    },
                )
            })
            .collect();
        Ok(ProjectionSnapshot {
            schema_version: 1,
            revision,
            context_digest,
            assets: assets
                .into_iter()
                .map(|asset| {
                    let virtual_bins = virtual_bins_by_asset
                        .remove(asset.asset_id().as_str())
                        .unwrap_or_default();
                    AssetView::from_projection(asset, virtual_bins)
                })
                .collect(),
            bins: if self.source.is_some() || !asset_ids.is_empty() {
                vec![BinView {
                    id: self.source_id.as_str().to_owned(),
                    label: "本地素材".to_owned(),
                    asset_ids,
                }]
            } else {
                Vec::new()
            },
            smart_bins: Vec::new(),
            default_user_bins,
            evidence: BTreeMap::new(),
            chat_history: Vec::new(),
            initial_positions: positions,
        })
    }

    pub fn search(&self, text: String, limit: usize) -> Result<AssetSearchView, String> {
        self.search_configured(text, limit, HostAssetSearchOptions::default())
    }

    fn search_configured(
        &self,
        text: String,
        limit: usize,
        options: HostAssetSearchOptions,
    ) -> Result<AssetSearchView, String> {
        let AssetQueryResult::Context(context) = execute_asset_query(
            &self.store,
            AssetQuery::CompileConfiguredContext {
                project_id: self.project_id.clone(),
                text,
                asset_kinds: options.asset_kinds,
                availabilities: options.availabilities,
                media_statuses: options.media_statuses,
                sort: options.sort,
                limit,
            },
        )
        .map_err(display_error)?;
        let query = context.query().text().to_owned();
        let revision = context.projection_revision().value();
        let context_digest = context.context_digest().as_str().to_owned();
        let matches = context
            .assets()
            .iter()
            .enumerate()
            .map(|(index, asset)| AssetSearchMatchView {
                asset_id: asset.asset_id().as_str().to_owned(),
                display_name: asset.display_name().to_owned(),
                reason_codes: context
                    .match_reason_codes()
                    .get(index)
                    .cloned()
                    .unwrap_or_else(|| search_reason_codes(context.search_mode())),
                evidence_refs: vec![format!(
                    "projection:{revision}:asset:{}:display-name",
                    asset.asset_id().as_str()
                )],
            })
            .collect::<Vec<_>>();
        Ok(AssetSearchView {
            query,
            status: if matches.is_empty() {
                "EMPTY"
            } else {
                "MATCHED"
            },
            revision,
            context_digest,
            mode: asset_search_mode_wire(context.search_mode()),
            degradation: context.degradation().map(asset_search_degradation_wire),
            applied_filters: AssetSearchFiltersView {
                asset_kinds: context
                    .query()
                    .asset_kinds()
                    .iter()
                    .map(|kind| asset_kind_filter_wire(*kind))
                    .collect(),
                availabilities: context
                    .query()
                    .availabilities()
                    .iter()
                    .map(|availability| availability_filter_wire(*availability))
                    .collect(),
                media_statuses: context
                    .query()
                    .media_statuses()
                    .iter()
                    .map(|status| media_status_filter_wire(status))
                    .collect(),
            },
            sort: asset_search_sort_wire(context.query().sort()),
            matches,
        })
    }

    pub fn propose(
        &mut self,
        text: String,
        limit: usize,
        expected_revision: u64,
        context_digest: String,
    ) -> Result<ProposalView, String> {
        self.propose_configured(
            text,
            limit,
            expected_revision,
            context_digest,
            HostAssetSearchOptions::default(),
        )
    }

    fn propose_configured(
        &mut self,
        text: String,
        limit: usize,
        expected_revision: u64,
        context_digest: String,
        options: HostAssetSearchOptions,
    ) -> Result<ProposalView, String> {
        let AssetQueryResult::Context(context) = execute_asset_query(
            &self.store,
            AssetQuery::CompileConfiguredContext {
                project_id: self.project_id.clone(),
                text,
                asset_kinds: options.asset_kinds,
                availabilities: options.availabilities,
                media_statuses: options.media_statuses,
                sort: options.sort,
                limit,
            },
        )
        .map_err(display_error)?;
        if context.assets().is_empty() {
            return Err(
                "asset search returned no filename matches; choose another keyword".to_owned(),
            );
        }
        let actual_revision = context.projection_revision();
        if actual_revision.value() != expected_revision {
            return Err(format!(
                "asset search context is stale: expected Projection revision {expected_revision}, current revision {}",
                actual_revision.value()
            ));
        }
        if context.context_digest().as_str() != context_digest {
            return Err("asset search context digest no longer matches the Projection".to_owned());
        }
        let proposal =
            request_organization_proposal(&self.agent, &context).map_err(display_error)?;
        handle_asset_command(
            &mut self.store,
            &StoredProposalQuery { state: None },
            AssetCommand::RecordOrganizationProposal {
                project_id: self.project_id.clone(),
                context,
                proposal: proposal.clone(),
                base_revision: actual_revision,
            },
        )
        .map_err(display_error)?;
        Ok(ProposalView::from(&proposal))
    }

    pub fn confirm(
        &mut self,
        proposal_id: String,
        approval_id: String,
        approver_id: String,
    ) -> Result<ConfirmationView, String> {
        let proposal_id = ProposalId::parse(proposal_id).map_err(display_error)?;
        let state = self
            .store
            .organization_proposal_state(&self.project_id, &proposal_id)
            .map_err(display_error)?
            .ok_or_else(|| "organization proposal was not found".to_owned())?;
        let approval = ApprovalEvidence::new(
            ApprovalId::parse(approval_id).map_err(display_error)?,
            ApproverId::parse(approver_id).map_err(display_error)?,
            state.context_digest().clone(),
        );
        let current_revision = self
            .store
            .current_revision(&self.project_id)
            .map_err(display_error)?;
        let resulting_revision = handle_asset_command(
            &mut self.store,
            &StoredProposalQuery { state: Some(state) },
            AssetCommand::ConfirmOrganizationProposal {
                project_id: self.project_id.clone(),
                proposal_id: proposal_id.clone(),
                approval,
                base_revision: current_revision,
            },
        )
        .map_err(display_error)?;
        Ok(ConfirmationView {
            proposal_id: proposal_id.as_str().to_owned(),
            revision: resulting_revision.value(),
            status: "CONFIRMED",
        })
    }

    pub fn active_pi_process_id(&self) -> Option<u32> {
        self.agent.active_process_id()
    }

    pub fn provider_status(&self) -> ProviderStatusView {
        self.provider_status.clone()
    }

    pub fn thumbnail(&self, asset_id: String) -> Result<AssetThumbnailView, String> {
        let asset_id = AssetId::parse(asset_id).map_err(|_| "ASSET_ID_INVALID".to_owned())?;
        let asset = self
            .store
            .asset_by_id(&self.project_id, &asset_id)
            .map_err(|_| "THUMBNAIL_UNAVAILABLE".to_owned())?
            .ok_or_else(|| "ASSET_NOT_FOUND".to_owned())?;
        if asset.availability() != AssetAvailability::Online {
            return Err("ASSET_OFFLINE".to_owned());
        }
        let thumbnail_key = asset
            .thumbnail_key()
            .ok_or_else(|| "THUMBNAIL_NOT_AVAILABLE".to_owned())?;
        let bytes =
            read_cached_thumbnail(&self.media_cache_root, thumbnail_key).map_err(str::to_owned)?;
        Ok(AssetThumbnailView {
            mime_type: "image/webp",
            bytes,
        })
    }

    pub fn run_sampling(&self, asset_id: String) -> Result<SamplingManifestView, String> {
        let asset = self.resolve_sampling_asset(asset_id)?;
        let input = asset.authorized_input()?;
        self.sampling_pipeline
            .sample_video(&asset.asset_id, &asset.source_id, &input)
            .map(SamplingManifestView::from)
            .map_err(str::to_owned)
    }

    pub fn contact_sheet(&self, asset_id: String) -> Result<AssetContactSheetView, String> {
        let asset = self.resolve_sampling_asset(asset_id)?;
        let input = asset.authorized_input()?;
        let bytes = self
            .sampling_pipeline
            .read_contact_sheet(&asset.asset_id, &asset.source_id, &input)
            .map_err(|_| "CONTACT_SHEET_NOT_AVAILABLE".to_owned())?;
        Ok(AssetContactSheetView {
            mime_type: "image/webp",
            bytes,
        })
    }

    fn resolve_sampling_asset(&self, asset_id: String) -> Result<ResolvedSamplingAsset, String> {
        let asset_id = AssetId::parse(asset_id).map_err(|_| "ASSET_ID_INVALID".to_owned())?;
        let source = self
            .source
            .as_ref()
            .ok_or_else(|| "ASSET_SOURCE_NOT_SELECTED".to_owned())?;
        let asset = self
            .store
            .asset_by_id(&self.project_id, &asset_id)
            .map_err(|_| "SAMPLING_UNAVAILABLE".to_owned())?
            .ok_or_else(|| "ASSET_NOT_FOUND".to_owned())?;
        if asset.availability() != AssetAvailability::Online {
            return Err("ASSET_OFFLINE".to_owned());
        }
        if asset.kind() != AssetKind::Video {
            return Err("ASSET_NOT_VIDEO".to_owned());
        }
        if asset.source_id() != &self.source_id {
            return Err("ASSET_SOURCE_MISMATCH".to_owned());
        }
        let source_relative_path = asset
            .source_relative_path()
            .ok_or_else(|| "ASSET_SOURCE_FACTS_MISSING".to_owned())?
            .to_owned();
        let source_file_size_bytes = asset
            .file_size_bytes()
            .ok_or_else(|| "ASSET_SOURCE_FACTS_MISSING".to_owned())?;
        let source_modified_unix_ms = asset
            .modified_unix_ms()
            .ok_or_else(|| "ASSET_SOURCE_FACTS_MISSING".to_owned())?;
        let authorized_root = source
            .authorized_root(&self.project_id, &self.source_id)
            .map_err(|_| "ASSET_SOURCE_NOT_SELECTED".to_owned())?
            .to_path_buf();
        let absolute_path = authorized_root.join(&source_relative_path);
        Ok(ResolvedSamplingAsset {
            asset_id,
            source_id: self.source_id.clone(),
            authorized_root,
            source_relative_path,
            absolute_path,
            source_file_size_bytes,
            source_modified_unix_ms,
        })
    }
}

struct ResolvedSamplingAsset {
    asset_id: AssetId,
    source_id: AssetSourceId,
    authorized_root: PathBuf,
    source_relative_path: String,
    absolute_path: PathBuf,
    source_file_size_bytes: u64,
    source_modified_unix_ms: u64,
}

impl ResolvedSamplingAsset {
    fn authorized_input(&self) -> Result<AuthorizedVideoInput<'_>, String> {
        AuthorizedVideoInput::new(
            &self.authorized_root,
            &self.source_relative_path,
            &self.absolute_path,
            self.source_file_size_bytes,
            self.source_modified_unix_ms,
        )
        .map_err(str::to_owned)
    }
}

struct StoredProposalQuery {
    state: Option<OrganizationProposalState>,
}

impl OrganizationProposalQuery for StoredProposalQuery {
    type Error = String;

    fn organization_proposal_state(
        &self,
        project_id: &ProjectId,
        proposal_id: &ProposalId,
    ) -> Result<Option<OrganizationProposalState>, Self::Error> {
        Ok(self
            .state
            .as_ref()
            .filter(|state| state.project_id() == project_id && state.proposal_id() == proposal_id)
            .cloned())
    }
}

fn display_error(error: impl std::fmt::Display) -> String {
    error.to_string()
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ProjectionSnapshot {
    schema_version: u8,
    revision: u64,
    context_digest: String,
    assets: Vec<AssetView>,
    bins: Vec<BinView>,
    smart_bins: Vec<BinView>,
    default_user_bins: Vec<BinView>,
    evidence: BTreeMap<String, Vec<NeverEvidence>>,
    chat_history: Vec<String>,
    initial_positions: BTreeMap<String, CanvasPosition>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct AssetView {
    id: String,
    name: String,
    #[serde(rename = "type")]
    asset_type: &'static str,
    duration: f64,
    size: String,
    resolution: String,
    bins: Vec<String>,
    ng: u8,
    people: Vec<String>,
    source: String,
    updated: &'static str,
    status: &'static str,
    media_status: &'static str,
    media_error_code: Option<String>,
    thumbnail_available: bool,
}

impl AssetView {
    fn from_projection(
        asset: shadowstudio_domain_kernel::AssetDescriptor,
        virtual_bins: Vec<String>,
    ) -> Self {
        let mut bins = vec![asset.source_id().as_str().to_owned()];
        bins.extend(virtual_bins);
        Self {
            id: asset.asset_id().as_str().to_owned(),
            name: asset.display_name().to_owned(),
            asset_type: match asset.kind() {
                AssetKind::Video => "视频",
                AssetKind::Audio => "音频",
                AssetKind::Image => "图片",
                AssetKind::Document | AssetKind::Other => "文档",
            },
            duration: asset.duration_us().unwrap_or(0) as f64 / 1_000_000.0 * 25.0,
            size: format_file_size(asset.file_size_bytes()),
            resolution: format_media_resolution(&asset),
            bins,
            ng: 0,
            people: Vec::new(),
            source: asset.source_id().as_str().to_owned(),
            updated: "已索引",
            status: match asset.availability() {
                AssetAvailability::Online if asset.media_status_code() == "READY" => "已分析",
                AssetAvailability::Online => "待分析",
                AssetAvailability::Offline => "离线",
            },
            media_status: asset.media_status_code(),
            media_error_code: asset.media_safe_error_code().map(str::to_owned),
            thumbnail_available: asset.thumbnail_key().is_some(),
        }
    }
}

fn format_file_size(value: Option<u64>) -> String {
    let Some(bytes) = value else {
        return "未知".to_owned();
    };
    const KIB: f64 = 1024.0;
    const MIB: f64 = KIB * 1024.0;
    const GIB: f64 = MIB * 1024.0;
    let bytes = bytes as f64;
    if bytes >= GIB {
        format!("{:.1} GB", bytes / GIB)
    } else if bytes >= MIB {
        format!("{:.1} MB", bytes / MIB)
    } else if bytes >= KIB {
        format!("{:.1} KB", bytes / KIB)
    } else {
        format!("{} B", bytes as u64)
    }
}

fn format_media_resolution(asset: &shadowstudio_domain_kernel::AssetDescriptor) -> String {
    match (asset.pixel_width(), asset.pixel_height()) {
        (Some(width), Some(height)) => format!("{width}x{height}"),
        _ => asset
            .audio_sample_rate_hz()
            .map(|sample_rate| {
                if sample_rate % 1_000 == 0 {
                    format!("{} kHz", sample_rate / 1_000)
                } else {
                    format!("{:.1} kHz", sample_rate as f64 / 1_000.0)
                }
            })
            .unwrap_or_else(|| "未知".to_owned()),
    }
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AssetThumbnailView {
    mime_type: &'static str,
    bytes: Vec<u8>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AssetContactSheetView {
    mime_type: &'static str,
    bytes: Vec<u8>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SamplingManifestView {
    sampling_run_id: String,
    cache_key: String,
    asset_id: String,
    source_id: String,
    source_relative_path: String,
    source_file_size_bytes: u64,
    source_modified_unix_ms: u64,
    duration_us: u64,
    pipeline_version: String,
    profile: &'static str,
    mode: &'static str,
    probe_interval_us: u64,
    frame_width: u32,
    frame_height: u32,
    frames: Vec<FrameEvidenceView>,
    transitions: Vec<StateTransitionView>,
    contact_sheet_frames: Vec<ContactSheetFrameView>,
    frame_time_mapping: Vec<FrameTimeMappingView>,
    contact_sheet_key: String,
    contact_sheet_sha256: String,
    contact_sheet_width: u32,
    contact_sheet_height: u32,
    degradation_flags: Vec<String>,
    cache_hit: bool,
}

impl From<SamplingManifest> for SamplingManifestView {
    fn from(manifest: SamplingManifest) -> Self {
        let frame_time_mapping = manifest
            .frame_time_mapping()
            .into_iter()
            .map(|(frame_id, timestamp_us)| FrameTimeMappingView {
                frame_id,
                timestamp_us,
            })
            .collect();
        Self {
            sampling_run_id: manifest.sampling_run_id,
            cache_key: manifest.cache_key,
            asset_id: manifest.asset_id,
            source_id: manifest.source_id,
            source_relative_path: manifest.source_relative_path,
            source_file_size_bytes: manifest.source_file_size_bytes,
            source_modified_unix_ms: manifest.source_modified_unix_ms,
            duration_us: manifest.duration_us,
            pipeline_version: manifest.pipeline_version,
            profile: sampling_profile_wire(manifest.profile),
            mode: sampling_mode_wire(manifest.mode),
            probe_interval_us: manifest.probe_interval_us,
            frame_width: manifest.frame_width,
            frame_height: manifest.frame_height,
            frames: manifest
                .frames
                .into_iter()
                .map(FrameEvidenceView::from)
                .collect(),
            transitions: manifest
                .transitions
                .into_iter()
                .map(StateTransitionView::from)
                .collect(),
            contact_sheet_frames: manifest
                .contact_sheet_frames
                .into_iter()
                .map(ContactSheetFrameView::from)
                .collect(),
            frame_time_mapping,
            contact_sheet_key: manifest.contact_sheet_key,
            contact_sheet_sha256: manifest.contact_sheet_sha256,
            contact_sheet_width: manifest.contact_sheet_width,
            contact_sheet_height: manifest.contact_sheet_height,
            degradation_flags: manifest.degradation_flags,
            cache_hit: manifest.cache_hit,
        }
    }
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct FrameEvidenceView {
    probe_id: String,
    probe_index: usize,
    timestamp_us: u64,
    state: &'static str,
    instant_histogram_ppm: u32,
    instant_ssim_loss_ppm: u32,
    cumulative_histogram_ppm: u32,
    cumulative_ssim_loss_ppm: u32,
    change_score_ppm: u32,
    retained: bool,
    retention_reason: String,
}

impl From<FrameEvidence> for FrameEvidenceView {
    fn from(frame: FrameEvidence) -> Self {
        Self {
            probe_id: frame.probe_id,
            probe_index: frame.probe_index,
            timestamp_us: frame.timestamp_us,
            state: sampling_state_wire(frame.state),
            instant_histogram_ppm: frame.instant_histogram_ppm,
            instant_ssim_loss_ppm: frame.instant_ssim_loss_ppm,
            cumulative_histogram_ppm: frame.cumulative_histogram_ppm,
            cumulative_ssim_loss_ppm: frame.cumulative_ssim_loss_ppm,
            change_score_ppm: frame.change_score_ppm,
            retained: frame.retained,
            retention_reason: frame.retention_reason,
        }
    }
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct StateTransitionView {
    probe_id: String,
    timestamp_us: u64,
    from: &'static str,
    to: &'static str,
    trigger_score_ppm: u32,
    threshold_ppm: u32,
    sample_rate_millihz: u32,
    pipeline_version: String,
}

impl From<StateTransition> for StateTransitionView {
    fn from(transition: StateTransition) -> Self {
        Self {
            probe_id: transition.probe_id,
            timestamp_us: transition.timestamp_us,
            from: sampling_state_wire(transition.from),
            to: sampling_state_wire(transition.to),
            trigger_score_ppm: transition.trigger_score_ppm,
            threshold_ppm: transition.threshold_ppm,
            sample_rate_millihz: transition.sample_rate_millihz,
            pipeline_version: transition.pipeline_version,
        }
    }
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct ContactSheetFrameView {
    frame_id: String,
    probe_id: String,
    probe_index: usize,
    timestamp_us: u64,
    timecode: String,
}

impl From<ContactSheetFrame> for ContactSheetFrameView {
    fn from(frame: ContactSheetFrame) -> Self {
        Self {
            frame_id: frame.frame_id,
            probe_id: frame.probe_id,
            probe_index: frame.probe_index,
            timestamp_us: frame.timestamp_us,
            timecode: frame.timecode,
        }
    }
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct FrameTimeMappingView {
    frame_id: String,
    timestamp_us: u64,
}

fn sampling_profile_wire(profile: SamplingProfile) -> &'static str {
    match profile {
        SamplingProfile::Generic => "GENERIC",
        SamplingProfile::TalkingHead => "TALKING_HEAD",
        SamplingProfile::FastAction => "FAST_ACTION",
        SamplingProfile::PanZoom => "PAN_ZOOM",
        SamplingProfile::ScreenRecording => "SCREEN_RECORDING",
        SamplingProfile::Slides => "SLIDES",
        SamplingProfile::BlackFrame => "BLACK_FRAME",
        SamplingProfile::LowLight => "LOW_LIGHT",
    }
}

fn sampling_state_wire(state: SamplingState) -> &'static str {
    match state {
        SamplingState::Static => "STATIC",
        SamplingState::Watch => "WATCH",
        SamplingState::Active => "ACTIVE",
        SamplingState::Burst => "BURST",
        SamplingState::Cooldown => "COOLDOWN",
    }
}

fn sampling_mode_wire(mode: SamplingRunMode) -> &'static str {
    match mode {
        SamplingRunMode::Adaptive => "ADAPTIVE",
        SamplingRunMode::FixedTime => "FIXED_TIME",
    }
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct BinView {
    id: String,
    label: String,
    asset_ids: Vec<String>,
}

#[derive(Serialize)]
struct CanvasPosition {
    x: f64,
    y: f64,
    z: f64,
}

#[derive(Serialize)]
struct NeverEvidence;

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ProposalView {
    proposal_id: String,
    context_digest: String,
    physical_file_changes: bool,
    requires_approval: bool,
    collections: Vec<CollectionView>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AssetSearchView {
    query: String,
    status: &'static str,
    revision: u64,
    context_digest: String,
    mode: &'static str,
    degradation: Option<&'static str>,
    applied_filters: AssetSearchFiltersView,
    sort: &'static str,
    matches: Vec<AssetSearchMatchView>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct AssetSearchFiltersView {
    asset_kinds: Vec<&'static str>,
    availabilities: Vec<&'static str>,
    media_statuses: Vec<&'static str>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct AssetSearchMatchView {
    asset_id: String,
    display_name: String,
    reason_codes: Vec<String>,
    evidence_refs: Vec<String>,
}

impl From<&OrganizationProposal> for ProposalView {
    fn from(proposal: &OrganizationProposal) -> Self {
        Self {
            proposal_id: proposal.proposal_id().as_str().to_owned(),
            context_digest: proposal.context_digest().as_str().to_owned(),
            physical_file_changes: proposal.physical_file_changes(),
            requires_approval: proposal.requires_approval(),
            collections: proposal
                .collections()
                .iter()
                .map(|collection| CollectionView {
                    id: collection.collection_id().as_str().to_owned(),
                    label: collection.label().to_owned(),
                    asset_ids: collection
                        .asset_ids()
                        .iter()
                        .map(|asset_id| asset_id.as_str().to_owned())
                        .collect(),
                })
                .collect(),
        }
    }
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct CollectionView {
    id: String,
    label: String,
    asset_ids: Vec<String>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ConfirmationView {
    proposal_id: String,
    revision: u64,
    status: &'static str,
}

fn parse_asset_kind_filter(value: &str) -> Result<AssetKind, String> {
    match value {
        "VIDEO" => Ok(AssetKind::Video),
        "AUDIO" => Ok(AssetKind::Audio),
        "IMAGE" => Ok(AssetKind::Image),
        "DOCUMENT" => Ok(AssetKind::Document),
        "OTHER" => Ok(AssetKind::Other),
        _ => Err(format!("unknown asset kind filter {value}")),
    }
}

fn asset_kind_filter_wire(value: AssetKind) -> &'static str {
    match value {
        AssetKind::Video => "VIDEO",
        AssetKind::Audio => "AUDIO",
        AssetKind::Image => "IMAGE",
        AssetKind::Document => "DOCUMENT",
        AssetKind::Other => "OTHER",
    }
}

fn parse_availability_filter(value: &str) -> Result<AssetAvailability, String> {
    match value {
        "ONLINE" => Ok(AssetAvailability::Online),
        "OFFLINE" => Ok(AssetAvailability::Offline),
        _ => Err(format!("unknown asset availability filter {value}")),
    }
}

fn availability_filter_wire(value: AssetAvailability) -> &'static str {
    match value {
        AssetAvailability::Online => "ONLINE",
        AssetAvailability::Offline => "OFFLINE",
    }
}

fn parse_media_status_filter(value: &str) -> Result<String, String> {
    match value {
        "PENDING" | "READY" | "FAILED" | "NOT_APPLICABLE" => Ok(value.to_owned()),
        _ => Err(format!("unknown asset media status filter {value}")),
    }
}

fn media_status_filter_wire(value: &str) -> &'static str {
    match value {
        "PENDING" => "PENDING",
        "READY" => "READY",
        "FAILED" => "FAILED",
        "NOT_APPLICABLE" => "NOT_APPLICABLE",
        _ => unreachable!("app-core only permits known media status filters"),
    }
}

fn parse_asset_search_sort(value: &str) -> Result<String, String> {
    match value {
        "RELEVANCE" | "NAME_ASCENDING" | "DURATION_DESCENDING" => Ok(value.to_owned()),
        _ => Err(format!("unknown asset search sort {value}")),
    }
}

fn asset_search_sort_wire(value: &str) -> &'static str {
    match value {
        "RELEVANCE" => "RELEVANCE",
        "NAME_ASCENDING" => "NAME_ASCENDING",
        "DURATION_DESCENDING" => "DURATION_DESCENDING",
        _ => unreachable!("app-core only permits known asset search sorts"),
    }
}

fn asset_search_mode_wire(value: &str) -> &'static str {
    match value {
        "PROJECTION_SCAN" => "PROJECTION_SCAN",
        "FTS5" => "FTS5",
        "LIKE_FALLBACK" => "LIKE_FALLBACK",
        _ => unreachable!("Projection only returns known asset search modes"),
    }
}

fn asset_search_degradation_wire(value: &str) -> &'static str {
    match value {
        "FTS5_UNAVAILABLE" => "FTS5_UNAVAILABLE",
        "QUERY_NOT_TOKENIZABLE" => "QUERY_NOT_TOKENIZABLE",
        _ => unreachable!("Projection only returns known asset search degradation reasons"),
    }
}

fn search_reason_codes(mode: &str) -> Vec<String> {
    match mode {
        "PROJECTION_SCAN" => vec!["PROJECTION_SCAN".to_owned()],
        "FTS5" => vec!["DISPLAY_NAME_FTS".to_owned()],
        "LIKE_FALLBACK" => vec!["DISPLAY_NAME_SUBSTRING".to_owned()],
        _ => unreachable!("Projection only returns known asset search modes"),
    }
}

struct HostRuntimeState {
    core: Mutex<Result<HostCore, String>>,
    provider_status: ProviderStatusView,
    provider_credential_target: Option<String>,
}

impl HostRuntimeState {
    fn load(secret_store: &dyn SecretStore) -> Self {
        let provider_mode = env::var("SHADOWSTUDIO_PROVIDER_MODE").ok();
        match HostConfig::from_environment_with(secret_store) {
            Ok(config) => Self::from_config(config),
            Err(_) => Self {
                core: Mutex::new(Err("HOST_CONFIGURATION_INVALID".to_owned())),
                provider_status: ProviderStatusView::host_configuration_invalid(
                    provider_mode.as_deref(),
                ),
                provider_credential_target: None,
            },
        }
    }

    fn from_config(config: HostConfig) -> Self {
        let provider_status = config.provider_status.clone();
        let provider_credential_target = config.provider_credential_target.clone();
        let provider_initialization_error = config.provider_initialization_error;
        match HostCore::open(config) {
            Ok(core) => Self {
                core: Mutex::new(Ok(core)),
                provider_status,
                provider_credential_target,
            },
            Err(error) => Self {
                core: Mutex::new(Err(error)),
                provider_status: if provider_initialization_error.is_some() {
                    provider_status
                } else {
                    provider_status.host_unavailable()
                },
                provider_credential_target,
            },
        }
    }
}

struct HostState {
    runtime: Mutex<HostRuntimeState>,
    provider_mutation: Mutex<()>,
    secret_store: Box<dyn SecretStore>,
}

impl HostState {
    fn from_environment() -> Self {
        Self::with_secret_store(Box::new(PlatformSecretStore))
    }

    fn with_secret_store(secret_store: Box<dyn SecretStore>) -> Self {
        let runtime = HostRuntimeState::load(secret_store.as_ref());
        Self {
            runtime: Mutex::new(runtime),
            provider_mutation: Mutex::new(()),
            secret_store,
        }
    }

    fn with_core<T>(
        &self,
        action: impl FnOnce(&mut HostCore) -> Result<T, String>,
    ) -> Result<T, String> {
        let mut runtime = self
            .runtime
            .lock()
            .map_err(|_| "desktop host state lock was poisoned".to_owned())?;
        let state = runtime
            .core
            .get_mut()
            .map_err(|_| "desktop host core lock was poisoned".to_owned())?;
        match state.as_mut() {
            Ok(core) => action(core),
            Err(error) => Err(error.clone()),
        }
    }

    fn provider_status(&self) -> Result<ProviderStatusView, String> {
        let runtime = self
            .runtime
            .lock()
            .map_err(|_| "desktop host state lock was poisoned".to_owned())?;
        Ok(runtime.provider_status.clone())
    }

    fn thumbnail(&self, asset_id: String) -> Result<AssetThumbnailView, String> {
        self.with_core(|core| core.thumbnail(asset_id))
    }

    fn store_provider_credential(
        &self,
        api_key: SecretValue,
    ) -> Result<ProviderStatusView, String> {
        let _mutation = self
            .provider_mutation
            .lock()
            .map_err(|_| "Provider mutation lock was poisoned".to_owned())?;
        let credential_target = {
            let runtime = self
                .runtime
                .lock()
                .map_err(|_| "desktop host state lock was poisoned".to_owned())?;
            runtime
                .provider_credential_target
                .clone()
                .ok_or_else(|| "PROVIDER_CREDENTIAL_TARGET_MISSING".to_owned())?
        };
        self.secret_store
            .write(&credential_target, api_key.expose())
            .map_err(|error| error.code().to_owned())?;
        self.reload()
    }

    fn delete_provider_credential(&self) -> Result<ProviderStatusView, String> {
        let _mutation = self
            .provider_mutation
            .lock()
            .map_err(|_| "Provider mutation lock was poisoned".to_owned())?;
        let credential_target = {
            let runtime = self
                .runtime
                .lock()
                .map_err(|_| "desktop host state lock was poisoned".to_owned())?;
            runtime
                .provider_credential_target
                .clone()
                .ok_or_else(|| "PROVIDER_CREDENTIAL_TARGET_MISSING".to_owned())?
        };
        match self.secret_store.delete(&credential_target) {
            Ok(()) | Err(SecretStoreError::NotFound) => {}
            Err(error) => return Err(error.code().to_owned()),
        }
        self.reload()
    }

    fn reload(&self) -> Result<ProviderStatusView, String> {
        let next = HostRuntimeState::load(self.secret_store.as_ref());
        let status = next.provider_status.clone();
        let mut runtime = self
            .runtime
            .lock()
            .map_err(|_| "desktop host state lock was poisoned".to_owned())?;
        *runtime = next;
        Ok(status)
    }
}

#[tauri::command]
fn projection_read(state: State<'_, HostState>) -> Result<ProjectionSnapshot, String> {
    state.with_core(|core| core.projection())
}

#[tauri::command]
fn asset_source_refresh(
    limit: usize,
    state: State<'_, HostState>,
) -> Result<ProjectionSnapshot, String> {
    state.with_core(|core| core.refresh(limit))
}

#[tauri::command]
fn asset_thumbnail_read(
    asset_id: String,
    state: State<'_, HostState>,
) -> Result<AssetThumbnailView, String> {
    state.thumbnail(asset_id)
}

#[tauri::command]
fn asset_sampling_run(
    asset_id: String,
    state: State<'_, HostState>,
) -> Result<SamplingManifestView, String> {
    state.with_core(|core| core.run_sampling(asset_id))
}

#[tauri::command]
fn asset_contact_sheet_read(
    asset_id: String,
    state: State<'_, HostState>,
) -> Result<AssetContactSheetView, String> {
    state.with_core(|core| core.contact_sheet(asset_id))
}

#[tauri::command]
async fn asset_source_select_and_refresh(
    limit: usize,
    app: tauri::AppHandle,
    state: State<'_, HostState>,
) -> Result<Option<ProjectionSnapshot>, String> {
    let Some(source_root) = app.dialog().file().blocking_pick_folder() else {
        return Ok(None);
    };
    let source_root = source_root.into_path().map_err(display_error)?;
    state
        .with_core(|core| core.select_source_and_refresh(source_root, limit))
        .map(Some)
}

#[tauri::command]
#[allow(clippy::too_many_arguments)] // Keep the verified flat Tauri IPC argument contract.
fn asset_organization_propose(
    query: String,
    asset_kinds: Vec<String>,
    availabilities: Vec<String>,
    media_statuses: Vec<String>,
    sort: String,
    limit: usize,
    expected_revision: u64,
    context_digest: String,
    state: State<'_, HostState>,
) -> Result<ProposalView, String> {
    let options =
        HostAssetSearchOptions::from_wire(asset_kinds, availabilities, media_statuses, sort)?;
    state.with_core(|core| {
        core.propose_configured(query, limit, expected_revision, context_digest, options)
    })
}

#[tauri::command]
fn asset_search(
    query: String,
    asset_kinds: Vec<String>,
    availabilities: Vec<String>,
    media_statuses: Vec<String>,
    sort: String,
    limit: usize,
    state: State<'_, HostState>,
) -> Result<AssetSearchView, String> {
    let options =
        HostAssetSearchOptions::from_wire(asset_kinds, availabilities, media_statuses, sort)?;
    state.with_core(|core| core.search_configured(query, limit, options))
}

#[tauri::command]
fn asset_organization_confirm(
    proposal_id: String,
    approval_id: String,
    approver_id: String,
    state: State<'_, HostState>,
) -> Result<ConfirmationView, String> {
    state.with_core(|core| core.confirm(proposal_id, approval_id, approver_id))
}

#[tauri::command]
fn provider_status(state: State<'_, HostState>) -> Result<ProviderStatusView, String> {
    state.provider_status()
}

#[tauri::command]
fn provider_credential_store(
    api_key: SecretValue,
    state: State<'_, HostState>,
) -> Result<ProviderStatusView, String> {
    state.store_provider_credential(api_key)
}

#[tauri::command]
fn provider_credential_delete(state: State<'_, HostState>) -> Result<ProviderStatusView, String> {
    state.delete_provider_credential()
}

pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .manage(HostState::from_environment())
        .invoke_handler(tauri::generate_handler![
            projection_read,
            asset_source_refresh,
            asset_source_select_and_refresh,
            asset_thumbnail_read,
            asset_sampling_run,
            asset_contact_sheet_read,
            asset_search,
            asset_organization_propose,
            asset_organization_confirm,
            provider_status,
            provider_credential_store,
            provider_credential_delete
        ])
        .run(tauri::generate_context!())
        .expect("failed to run ShadowStudio desktop-host spike");
}

#[cfg(test)]
mod tests {
    use super::{
        HostAssetSearchOptions, HostConfig, HostCore, HostRuntimeState, ProviderStatusView,
        provider_from_lookup,
    };
    use crate::secret_store::{SecretStore, SecretStoreError, SecretValue};
    use shadowstudio_domain_kernel::{
        AssetDescriptor, AssetEvent, AssetId, AssetKind, AssetSourceId, DomainEvent, ProjectId,
        Revision,
    };
    use shadowstudio_journal_boundary::SqliteAssetStore;
    use shadowstudio_ports::{JournalStore, OrganizationProposalQuery};
    use std::collections::BTreeMap;
    use std::fs;
    use std::path::PathBuf;
    use std::process::Command;
    use std::sync::Mutex;
    use std::time::{SystemTime, UNIX_EPOCH};

    #[derive(Default)]
    struct MemorySecretStore {
        values: Mutex<BTreeMap<String, String>>,
    }

    impl SecretStore for MemorySecretStore {
        fn read(&self, target: &str) -> Result<SecretValue, SecretStoreError> {
            self.values
                .lock()
                .expect("memory secret store lock")
                .get(target)
                .cloned()
                .ok_or(SecretStoreError::NotFound)
                .and_then(SecretValue::new)
        }

        fn write(&self, target: &str, secret: &str) -> Result<(), SecretStoreError> {
            self.values
                .lock()
                .expect("memory secret store lock")
                .insert(target.to_owned(), secret.to_owned());
            Ok(())
        }

        fn delete(&self, target: &str) -> Result<(), SecretStoreError> {
            if self
                .values
                .lock()
                .expect("memory secret store lock")
                .remove(target)
                .is_some()
            {
                Ok(())
            } else {
                Err(SecretStoreError::NotFound)
            }
        }
    }

    fn provider_values() -> BTreeMap<String, String> {
        BTreeMap::from([
            (
                "SHADOWSTUDIO_PROVIDER_MODE".to_owned(),
                "openai_compatible".to_owned(),
            ),
            (
                "SHADOWSTUDIO_PROVIDER_DATA_LEVEL".to_owned(),
                "TEXT_METADATA".to_owned(),
            ),
            (
                "SHADOWSTUDIO_PROVIDER_BASE_URL".to_owned(),
                "https://api.example.test/v1".to_owned(),
            ),
            (
                "SHADOWSTUDIO_PROVIDER_ALLOWED_HOSTS".to_owned(),
                "api.example.test".to_owned(),
            ),
            (
                "SHADOWSTUDIO_PROVIDER_MODEL".to_owned(),
                "shadow-model".to_owned(),
            ),
            (
                "SHADOWSTUDIO_PROVIDER_CREDENTIAL_TARGET".to_owned(),
                "ShadowStudio/Provider/test".to_owned(),
            ),
        ])
    }

    #[test]
    fn provider_configuration_requires_explicit_safe_cloud_settings() {
        let store = MemorySecretStore::default();
        let deterministic = provider_from_lookup(|_| None, &store);
        assert_eq!(deterministic.status.state, "DETERMINISTIC");
        assert!(deterministic.provider.is_none());

        let values = provider_values();
        store
            .write(
                values["SHADOWSTUDIO_PROVIDER_CREDENTIAL_TARGET"].as_str(),
                "stage9-test-secret",
            )
            .expect("seed Provider credential");
        let configured = provider_from_lookup(|name| values.get(name).cloned(), &store);
        assert_eq!(configured.status.state, "READY");
        assert!(configured.status.configured);
        assert!(configured.provider.is_some());

        let mut invalid = provider_values();
        invalid.insert(
            "SHADOWSTUDIO_PROVIDER_BASE_URL".to_owned(),
            "http://api.example.test/v1".to_owned(),
        );
        assert_eq!(
            provider_from_lookup(|name| invalid.get(name).cloned(), &store)
                .status
                .safe_error_code,
            Some("PROVIDER_ENDPOINT_INVALID")
        );

        let mut invalid = provider_values();
        invalid.insert(
            "SHADOWSTUDIO_PROVIDER_ALLOWED_HOSTS".to_owned(),
            "other.example.test".to_owned(),
        );
        assert_eq!(
            provider_from_lookup(|name| invalid.get(name).cloned(), &store)
                .status
                .safe_error_code,
            Some("PROVIDER_HOST_NOT_ALLOWLISTED")
        );

        let mut invalid = provider_values();
        invalid.insert(
            "SHADOWSTUDIO_PROVIDER_CREDENTIAL_TARGET".to_owned(),
            "ShadowStudio/Provider/missing".to_owned(),
        );
        let missing = provider_from_lookup(|name| invalid.get(name).cloned(), &store);
        assert_eq!(missing.status.state, "UNCONFIGURED");
        assert_eq!(
            missing.status.safe_error_code,
            Some("PROVIDER_CREDENTIAL_MISSING")
        );
        assert!(!format!("{:?}", missing.status.safe_error_code).contains("stage9-test-secret"));
    }

    #[test]
    fn host_runtime_does_not_report_provider_ready_when_core_open_fails() {
        let task_dir = task_directory("invalid-host-runtime");
        let values = provider_values();
        let store = MemorySecretStore::default();
        store
            .write(
                values["SHADOWSTUDIO_PROVIDER_CREDENTIAL_TARGET"].as_str(),
                "stage9-test-secret",
            )
            .expect("seed Provider credential");
        let activation = provider_from_lookup(|name| values.get(name).cloned(), &store);
        assert_eq!(activation.status.state, "READY");

        let repo_root = PathBuf::from(env!("CARGO_MANIFEST_DIR"))
            .join("..")
            .join("..")
            .join("..");
        let runtime = HostRuntimeState::from_config(HostConfig {
            database_path: task_dir.join("project.sqlite3"),
            source_root: None,
            media_cache_root: task_dir.join("media-cache"),
            ffprobe_program: PathBuf::from("ffprobe"),
            ffmpeg_program: PathBuf::from("ffmpeg"),
            node_program: PathBuf::from("node"),
            pi_host_script: repo_root.join("services/pi-agent-core/src/agent-host.mjs"),
            pi_working_directory: repo_root.join("services/pi-agent-core"),
            project_id: String::new(),
            source_id: "local-media".to_owned(),
            provider: activation.provider,
            provider_status: activation.status,
            provider_credential_target: activation.credential_target,
            provider_initialization_error: activation.initialization_error,
        });

        assert_eq!(runtime.provider_status.state, "UNAVAILABLE");
        assert!(!runtime.provider_status.configured);
        assert_eq!(
            runtime.provider_status.safe_error_code,
            Some("HOST_CONFIGURATION_INVALID")
        );
        if task_dir.exists() {
            fs::remove_dir_all(&task_dir).expect("remove task directory");
        }
    }

    #[test]
    fn host_configuration_failure_preserves_the_deterministic_provider_mode() {
        let status = ProviderStatusView::host_configuration_invalid(None);
        assert_eq!(status.mode, "deterministic");
        assert_eq!(status.state, "UNAVAILABLE");
        assert_eq!(status.data_level, "DISABLED");
        assert!(!status.configured);
        assert_eq!(status.safe_error_code, Some("HOST_CONFIGURATION_INVALID"));
    }

    #[test]
    fn real_asset_agent_slice_refreshes_proposes_and_confirms() {
        let task_dir = task_directory("vertical-slice");
        let media_root = task_dir.join("media");
        fs::create_dir_all(&media_root).expect("create media root");
        fs::write(media_root.join("interview.mp4"), b"video").expect("write video");
        fs::write(media_root.join("notes.txt"), b"notes").expect("write notes");

        let repo_root = PathBuf::from(env!("CARGO_MANIFEST_DIR"))
            .join("..")
            .join("..")
            .join("..");
        let database_path = task_dir.join("project.sqlite3");
        let config = HostConfig {
            database_path: database_path.clone(),
            source_root: Some(media_root.clone()),
            media_cache_root: task_dir.join("media-cache"),
            ffprobe_program: PathBuf::from("ffprobe"),
            ffmpeg_program: PathBuf::from("ffmpeg"),
            node_program: PathBuf::from("node"),
            pi_host_script: repo_root.join("services/pi-agent-core/src/agent-host.mjs"),
            pi_working_directory: repo_root.join("services/pi-agent-core"),
            project_id: "shadowstudio-spike".to_owned(),
            source_id: "local-media".to_owned(),
            provider: None,
            provider_status: ProviderStatusView::deterministic(),
            provider_credential_target: None,
            provider_initialization_error: None,
        };
        let mut core = HostCore::open(config.clone()).expect("open host core");

        let projection = core.refresh(100).expect("refresh assets");
        assert_eq!(projection.assets.len(), 2);
        let search = core
            .search("interview".to_owned(), 20)
            .expect("search assets");
        assert_eq!(search.query, "interview");
        assert_eq!(search.status, "MATCHED");
        assert_eq!(search.revision, projection.revision);
        assert_eq!(search.mode, "FTS5");
        assert_eq!(search.degradation, None);
        assert_eq!(search.sort, "RELEVANCE");
        assert!(search.applied_filters.asset_kinds.is_empty());
        assert_eq!(search.matches.len(), 1);
        assert_eq!(search.matches[0].display_name, "interview.mp4");
        assert_eq!(search.matches[0].reason_codes, ["DISPLAY_NAME_FTS"]);
        assert_eq!(
            search.matches[0].evidence_refs,
            [format!(
                "projection:{}:asset:{}:display-name",
                search.revision, search.matches[0].asset_id
            )]
        );
        let proposal = core
            .propose(
                "interview".to_owned(),
                20,
                search.revision,
                search.context_digest,
            )
            .expect("create proposal");
        assert!(!proposal.physical_file_changes);
        assert!(proposal.requires_approval);
        assert_eq!(proposal.collections.len(), 1);
        assert!(core.active_pi_process_id().is_some());
        assert!(
            core.projection()
                .expect("pending projection")
                .default_user_bins
                .is_empty()
        );
        let proposal_id = proposal.proposal_id;
        let collection_id = proposal.collections[0].id.clone();

        drop(core);
        let mut core = HostCore::open(config.clone()).expect("reopen host after proposal");
        let confirmation = core
            .confirm(
                proposal_id.clone(),
                "approval-1".to_owned(),
                "tester".to_owned(),
            )
            .expect("confirm proposal");
        assert_eq!(confirmation.status, "CONFIRMED");

        drop(core);
        let core = HostCore::open(config).expect("reopen host after confirmation");
        let projection = core.projection().expect("read materialized projection");
        assert_eq!(projection.default_user_bins.len(), 1);
        assert_eq!(projection.default_user_bins[0].id, collection_id);
        assert_eq!(projection.default_user_bins[0].asset_ids.len(), 1);
        let organized_asset_id = &projection.default_user_bins[0].asset_ids[0];
        let organized_asset = projection
            .assets
            .iter()
            .find(|asset| &asset.id == organized_asset_id)
            .expect("organized asset");
        assert!(organized_asset.bins.contains(&collection_id));
        drop(core);

        let store = SqliteAssetStore::open(&database_path).expect("reopen store");
        let project_id = ProjectId::parse("shadowstudio-spike").expect("valid project id");
        assert_eq!(
            store
                .current_revision(&project_id)
                .expect("read revision")
                .value(),
            3
        );
        assert_eq!(
            store
                .journal_entry_count(&project_id)
                .expect("journal count"),
            3
        );
        assert_eq!(
            store
                .organization_proposal_state(
                    &project_id,
                    &shadowstudio_domain_kernel::ProposalId::parse(proposal_id)
                        .expect("valid proposal id")
                )
                .expect("query proposal")
                .expect("proposal exists")
                .status(),
            shadowstudio_ports::OrganizationProposalStatus::Confirmed
        );
        drop(store);
        assert_eq!(
            fs::read(media_root.join("interview.mp4")).expect("read source video"),
            b"video"
        );
        assert_eq!(
            fs::read(media_root.join("notes.txt")).expect("read source notes"),
            b"notes"
        );
        fs::remove_dir_all(&task_dir).expect("remove task directory");
    }

    #[test]
    fn configured_search_rejects_unknown_wire_values() {
        assert!(
            HostAssetSearchOptions::from_wire(
                vec!["UNKNOWN".to_owned()],
                Vec::new(),
                Vec::new(),
                "RELEVANCE".to_owned(),
            )
            .is_err()
        );
        assert!(
            HostAssetSearchOptions::from_wire(
                Vec::new(),
                Vec::new(),
                vec!["UNKNOWN".to_owned()],
                "RELEVANCE".to_owned(),
            )
            .is_err()
        );
        assert!(
            HostAssetSearchOptions::from_wire(
                Vec::new(),
                Vec::new(),
                Vec::new(),
                "UNKNOWN".to_owned(),
            )
            .is_err()
        );
    }

    #[test]
    fn search_context_blocks_empty_and_stale_proposals_before_pi() {
        let task_dir = task_directory("search-context");
        let media_root = task_dir.join("media");
        fs::create_dir_all(&media_root).expect("create media root");
        fs::write(media_root.join("interview.mp4"), b"video").expect("write video");

        let repo_root = PathBuf::from(env!("CARGO_MANIFEST_DIR"))
            .join("..")
            .join("..")
            .join("..");
        let database_path = task_dir.join("project.sqlite3");
        let config = HostConfig {
            database_path: database_path.clone(),
            source_root: Some(media_root.clone()),
            media_cache_root: task_dir.join("media-cache"),
            ffprobe_program: PathBuf::from("ffprobe"),
            ffmpeg_program: PathBuf::from("ffmpeg"),
            node_program: PathBuf::from("node"),
            pi_host_script: repo_root.join("services/pi-agent-core/src/agent-host.mjs"),
            pi_working_directory: repo_root.join("services/pi-agent-core"),
            project_id: "shadowstudio-search-context".to_owned(),
            source_id: "local-media".to_owned(),
            provider: None,
            provider_status: ProviderStatusView::deterministic(),
            provider_credential_target: None,
            provider_initialization_error: None,
        };
        let mut core = HostCore::open(config).expect("open host core");
        core.refresh(100).expect("refresh assets");

        let empty = core.search("missing".to_owned(), 20).expect("empty search");
        assert_eq!(empty.status, "EMPTY");
        assert!(empty.matches.is_empty());
        let empty_error = core
            .propose(empty.query, 20, empty.revision, empty.context_digest)
            .err()
            .expect("empty context must be rejected");
        assert!(empty_error.contains("no filename matches"));
        assert!(core.active_pi_process_id().is_none());

        let matched = core
            .search("interview".to_owned(), 20)
            .expect("matched search");
        let digest_error = core
            .propose(
                matched.query.clone(),
                20,
                matched.revision,
                "sha256:tampered".to_owned(),
            )
            .err()
            .expect("mismatched digest must be rejected");
        assert!(digest_error.contains("digest no longer matches"));
        assert!(core.active_pi_process_id().is_none());

        fs::write(media_root.join("broll.mov"), b"broll").expect("extend source");
        core.refresh(100).expect("advance Projection");
        let stale_error = core
            .propose(matched.query, 20, matched.revision, matched.context_digest)
            .err()
            .expect("stale context must be rejected");
        assert!(stale_error.contains("context is stale"));
        assert!(core.active_pi_process_id().is_none());
        drop(core);

        let store = SqliteAssetStore::open(&database_path).expect("reopen store");
        let project_id = ProjectId::parse("shadowstudio-search-context").expect("valid project id");
        assert_eq!(
            store
                .journal_entry_count(&project_id)
                .expect("journal count"),
            2
        );
        drop(store);
        fs::remove_dir_all(&task_dir).expect("remove task directory");
    }

    #[test]
    fn source_selection_starts_empty_and_keeps_last_good_source_after_failure() {
        let task_dir = task_directory("source-selection");
        let media_root = task_dir.join("media");
        fs::create_dir_all(&media_root).expect("create media root");
        fs::write(media_root.join("interview.mp4"), b"video").expect("write video");

        let repo_root = PathBuf::from(env!("CARGO_MANIFEST_DIR"))
            .join("..")
            .join("..")
            .join("..");
        let config = HostConfig {
            database_path: task_dir.join("project.sqlite3"),
            source_root: None,
            media_cache_root: task_dir.join("media-cache"),
            ffprobe_program: PathBuf::from("ffprobe"),
            ffmpeg_program: PathBuf::from("ffmpeg"),
            node_program: PathBuf::from("node"),
            pi_host_script: repo_root.join("services/pi-agent-core/src/agent-host.mjs"),
            pi_working_directory: repo_root.join("services/pi-agent-core"),
            project_id: "shadowstudio-source-selection".to_owned(),
            source_id: "local-media".to_owned(),
            provider: None,
            provider_status: ProviderStatusView::deterministic(),
            provider_credential_target: None,
            provider_initialization_error: None,
        };
        let mut core = HostCore::open(config).expect("open host without source");
        let initial = core.projection().expect("read empty projection");
        assert!(initial.assets.is_empty());
        assert!(initial.bins.is_empty());

        let selected = core
            .select_source_and_refresh(media_root.clone(), 100)
            .expect("select source");
        assert_eq!(selected.assets.len(), 1);
        assert_eq!(selected.bins.len(), 1);
        assert_eq!(
            fs::read(media_root.join("interview.mp4")).expect("read source after selection"),
            b"video"
        );

        let missing_root = task_dir.join("missing");
        assert!(core.select_source_and_refresh(missing_root, 100).is_err());
        fs::write(media_root.join("broll.mov"), b"broll").expect("extend old source");
        let refreshed = core.refresh(100).expect("refresh last good source");
        assert_eq!(refreshed.assets.len(), 2);
        assert_eq!(
            fs::read(media_root.join("broll.mov")).expect("read appended source"),
            b"broll"
        );

        drop(core);
        fs::remove_dir_all(&task_dir).expect("remove task directory");
    }

    #[test]
    fn sampling_rejects_unregistered_or_unauthorized_assets_before_media_tools_run() {
        let task_dir = task_directory("sampling-rejections");
        let media_root = task_dir.join("media");
        fs::create_dir_all(&media_root).expect("create media root");
        fs::write(media_root.join("clip.mp4"), b"not real media").expect("write video");
        fs::write(media_root.join("notes.txt"), b"notes").expect("write document");
        let repo_root = PathBuf::from(env!("CARGO_MANIFEST_DIR"))
            .join("..")
            .join("..")
            .join("..");
        let config = HostConfig {
            database_path: task_dir.join("project.sqlite3"),
            source_root: Some(media_root.clone()),
            media_cache_root: task_dir.join("media-cache"),
            ffprobe_program: PathBuf::from("stage13-ffprobe-must-not-run"),
            ffmpeg_program: PathBuf::from("stage13-ffmpeg-must-not-run"),
            node_program: PathBuf::from("node"),
            pi_host_script: repo_root.join("services/pi-agent-core/src/agent-host.mjs"),
            pi_working_directory: repo_root.join("services/pi-agent-core"),
            project_id: "shadowstudio-sampling-rejections".to_owned(),
            source_id: "local-media".to_owned(),
            provider: None,
            provider_status: ProviderStatusView::deterministic(),
            provider_credential_target: None,
            provider_initialization_error: None,
        };
        let mut core = HostCore::open(config.clone()).expect("open host core");
        let projection = core.refresh(100).expect("refresh assets");
        let clip_id = projection
            .assets
            .iter()
            .find(|asset| asset.name == "clip.mp4")
            .expect("video asset")
            .id
            .clone();
        let notes_id = projection
            .assets
            .iter()
            .find(|asset| asset.name == "notes.txt")
            .expect("document asset")
            .id
            .clone();
        assert_eq!(
            core.run_sampling("unknown-asset".to_owned())
                .err()
                .expect("unknown asset rejection"),
            "ASSET_NOT_FOUND"
        );
        assert_eq!(
            core.run_sampling(notes_id)
                .err()
                .expect("non-video rejection"),
            "ASSET_NOT_VIDEO"
        );
        assert_eq!(
            core.contact_sheet(clip_id.clone())
                .err()
                .expect("missing contact sheet rejection"),
            "CONTACT_SHEET_NOT_AVAILABLE"
        );
        drop(core);

        let mut mismatched_config = config.clone();
        mismatched_config.source_id = "other-media".to_owned();
        let mismatched_core =
            HostCore::open(mismatched_config).expect("open host with mismatched source");
        assert_eq!(
            mismatched_core
                .run_sampling(clip_id.clone())
                .err()
                .expect("source mismatch rejection"),
            "ASSET_SOURCE_MISMATCH"
        );
        drop(mismatched_core);

        let mut core = HostCore::open(config.clone()).expect("reopen host core");
        fs::remove_file(media_root.join("clip.mp4")).expect("remove indexed video");
        core.refresh(100).expect("mark video offline");
        assert_eq!(
            core.run_sampling(clip_id.clone())
                .err()
                .expect("offline asset rejection"),
            "ASSET_OFFLINE"
        );
        drop(core);

        let mut no_source_config = config.clone();
        no_source_config.source_root = None;
        let no_source_core = HostCore::open(no_source_config).expect("open host without source");
        assert_eq!(
            no_source_core
                .run_sampling(clip_id)
                .err()
                .expect("missing source rejection"),
            "ASSET_SOURCE_NOT_SELECTED"
        );
        drop(no_source_core);

        let missing_facts_database = task_dir.join("missing-facts.sqlite3");
        let project_id = ProjectId::parse("shadowstudio-missing-facts").expect("valid project id");
        let source_id = AssetSourceId::parse("local-media").expect("valid source id");
        let asset = AssetDescriptor::new(
            AssetId::parse("asset-missing-facts").expect("valid asset id"),
            source_id.clone(),
            "missing-facts.mp4",
            AssetKind::Video,
            None,
        )
        .expect("asset without source facts");
        let mut store =
            SqliteAssetStore::open(&missing_facts_database).expect("open missing-facts store");
        store
            .append(
                &project_id,
                Revision::INITIAL,
                &[DomainEvent::Asset(AssetEvent::SourceIndexed {
                    project_id: project_id.clone(),
                    source_id,
                    assets: vec![asset],
                    base_revision: Revision::INITIAL,
                    resulting_revision: Revision::new(1),
                })],
            )
            .expect("seed asset without source facts");
        drop(store);
        let mut missing_facts_config = config;
        missing_facts_config.database_path = missing_facts_database;
        missing_facts_config.project_id = project_id.as_str().to_owned();
        let missing_facts_core =
            HostCore::open(missing_facts_config).expect("open missing-facts host");
        assert_eq!(
            missing_facts_core
                .run_sampling("asset-missing-facts".to_owned())
                .err()
                .expect("missing facts rejection"),
            "ASSET_SOURCE_FACTS_MISSING"
        );
        drop(missing_facts_core);
        fs::remove_dir_all(task_dir).expect("remove task directory");
    }

    #[test]
    fn configured_media_tools_sample_and_reuse_contact_sheet_without_projection_writes() {
        let Some(ffmpeg_program) = std::env::var_os("SHADOWSTUDIO_TEST_FFMPEG").map(PathBuf::from)
        else {
            return;
        };
        let Some(ffprobe_program) =
            std::env::var_os("SHADOWSTUDIO_TEST_FFPROBE").map(PathBuf::from)
        else {
            return;
        };
        let task_dir = task_directory("host-adaptive-sampling");
        let media_root = task_dir.join("media");
        fs::create_dir_all(&media_root).expect("create media root");
        let clip_path = media_root.join("synthetic.mp4");
        let status = Command::new(&ffmpeg_program)
            .args([
                "-v",
                "error",
                "-nostdin",
                "-y",
                "-f",
                "lavfi",
                "-i",
                "testsrc2=size=320x180:rate=25",
                "-t",
                "6",
                "-c:v",
                "mpeg4",
            ])
            .arg(&clip_path)
            .status()
            .expect("run configured ffmpeg");
        assert!(
            status.success(),
            "configured ffmpeg must generate the sampling fixture"
        );

        let repo_root = PathBuf::from(env!("CARGO_MANIFEST_DIR"))
            .join("..")
            .join("..")
            .join("..");
        let config = HostConfig {
            database_path: task_dir.join("project.sqlite3"),
            source_root: Some(media_root),
            media_cache_root: task_dir.join("media-cache"),
            ffprobe_program,
            ffmpeg_program,
            node_program: PathBuf::from("node"),
            pi_host_script: repo_root.join("services/pi-agent-core/src/agent-host.mjs"),
            pi_working_directory: repo_root.join("services/pi-agent-core"),
            project_id: "shadowstudio-host-sampling".to_owned(),
            source_id: "local-media".to_owned(),
            provider: None,
            provider_status: ProviderStatusView::deterministic(),
            provider_credential_target: None,
            provider_initialization_error: None,
        };
        let mut core = HostCore::open(config).expect("open host core");
        let projection = core.refresh(100).expect("refresh real media");
        let revision_before = projection.revision;
        let journal_count_before = core
            .store
            .journal_entry_count(&core.project_id)
            .expect("journal count before sampling");
        let asset_id = projection.assets[0].id.clone();
        assert_eq!(
            core.contact_sheet(asset_id.clone())
                .err()
                .expect("contact sheet must not start sampling"),
            "CONTACT_SHEET_NOT_AVAILABLE"
        );

        let first = core
            .run_sampling(asset_id.clone())
            .expect("first host sampling run");
        assert!(!first.cache_hit);
        assert_eq!(first.asset_id, asset_id);
        assert_eq!(first.profile, "GENERIC");
        assert_eq!(first.mode, "ADAPTIVE");
        assert_eq!(first.frames.len(), 12);
        assert_eq!(first.contact_sheet_frames.len(), 12);
        assert_eq!(first.frame_time_mapping.len(), 12);
        assert_eq!(first.contact_sheet_sha256.len(), 64);
        assert_eq!(first.contact_sheet_width, 1280);
        assert_eq!(first.contact_sheet_height, 612);
        assert!(
            first
                .contact_sheet_frames
                .iter()
                .zip(&first.frame_time_mapping)
                .all(|(frame, mapping)| {
                    frame.frame_id == mapping.frame_id && frame.timestamp_us == mapping.timestamp_us
                })
        );
        assert!(!first.source_relative_path.contains(':'));

        let contact_sheet = core
            .contact_sheet(asset_id.clone())
            .expect("read generated contact sheet");
        assert_eq!(contact_sheet.mime_type, "image/webp");
        assert_eq!(&contact_sheet.bytes[0..4], b"RIFF");
        assert_eq!(&contact_sheet.bytes[8..12], b"WEBP");

        let second = core
            .run_sampling(asset_id)
            .expect("cached host sampling run");
        assert!(second.cache_hit);
        assert_eq!(second.cache_key, first.cache_key);
        assert_eq!(second.contact_sheet_key, first.contact_sheet_key);
        assert_eq!(second.contact_sheet_sha256, first.contact_sheet_sha256);
        assert_eq!(
            second
                .frame_time_mapping
                .iter()
                .map(|mapping| (&mapping.frame_id, mapping.timestamp_us))
                .collect::<Vec<_>>(),
            first
                .frame_time_mapping
                .iter()
                .map(|mapping| (&mapping.frame_id, mapping.timestamp_us))
                .collect::<Vec<_>>()
        );

        let cache_root = core.media_cache_root.join("adaptive-v1");
        let contact_sheet_path = cache_root.join(format!("{}.webp", first.contact_sheet_key));
        let manifest_path = cache_root.join(format!("{}.manifest", first.contact_sheet_key));
        let mut tampered_bytes = contact_sheet.bytes.clone();
        let tamper_index = tampered_bytes.len() / 2;
        tampered_bytes[tamper_index] ^= 0x01;
        fs::write(&contact_sheet_path, &tampered_bytes).expect("tamper cached contact sheet");
        assert_eq!(
            core.contact_sheet(first.asset_id.clone())
                .err()
                .expect("tampered contact sheet rejection"),
            "CONTACT_SHEET_NOT_AVAILABLE"
        );
        assert_eq!(
            fs::read(&contact_sheet_path).expect("read tampered cache"),
            tampered_bytes,
            "readback must not invoke FFmpeg to repair a tampered cache"
        );

        fs::write(&contact_sheet_path, &contact_sheet.bytes).expect("restore cached contact sheet");
        fs::remove_file(&manifest_path).expect("remove cached manifest");
        assert_eq!(
            core.contact_sheet(first.asset_id)
                .err()
                .expect("orphaned contact sheet rejection"),
            "CONTACT_SHEET_NOT_AVAILABLE"
        );
        assert_eq!(
            fs::read(&contact_sheet_path).expect("read orphaned cache"),
            contact_sheet.bytes,
            "readback must not invoke FFmpeg to repair an orphaned cache"
        );
        assert_eq!(
            core.projection()
                .expect("projection after sampling")
                .revision,
            revision_before
        );
        assert_eq!(
            core.store
                .journal_entry_count(&core.project_id)
                .expect("journal count after sampling"),
            journal_count_before
        );
        drop(core);
        fs::remove_dir_all(task_dir).expect("remove task directory");
    }

    #[test]
    fn configured_media_tools_persist_real_metadata_and_serve_thumbnail_by_asset_id() {
        let Some(ffmpeg_program) = std::env::var_os("SHADOWSTUDIO_TEST_FFMPEG").map(PathBuf::from)
        else {
            return;
        };
        let Some(ffprobe_program) =
            std::env::var_os("SHADOWSTUDIO_TEST_FFPROBE").map(PathBuf::from)
        else {
            return;
        };
        let task_dir = task_directory("real-media");
        let media_root = task_dir.join("media");
        fs::create_dir_all(&media_root).expect("create media root");
        let clip_path = media_root.join("synthetic.mp4");
        fs::write(media_root.join("corrupt.mp4"), b"not a media file")
            .expect("write corrupt media");
        let status = Command::new(&ffmpeg_program)
            .args([
                "-v",
                "error",
                "-nostdin",
                "-y",
                "-f",
                "lavfi",
                "-i",
                "testsrc=size=160x90:rate=25",
                "-f",
                "lavfi",
                "-i",
                "sine=frequency=1000:sample_rate=48000",
                "-t",
                "1",
                "-c:v",
                "mpeg4",
                "-c:a",
                "aac",
                "-shortest",
            ])
            .arg(&clip_path)
            .status()
            .expect("run configured ffmpeg");
        assert!(
            status.success(),
            "configured ffmpeg must generate the fixture"
        );

        let repo_root = PathBuf::from(env!("CARGO_MANIFEST_DIR"))
            .join("..")
            .join("..")
            .join("..");
        let config = HostConfig {
            database_path: task_dir.join("project.sqlite3"),
            source_root: Some(media_root),
            media_cache_root: task_dir.join("media-cache"),
            ffprobe_program,
            ffmpeg_program,
            node_program: PathBuf::from("node"),
            pi_host_script: repo_root.join("services/pi-agent-core/src/agent-host.mjs"),
            pi_working_directory: repo_root.join("services/pi-agent-core"),
            project_id: "shadowstudio-real-media".to_owned(),
            source_id: "local-media".to_owned(),
            provider: None,
            provider_status: ProviderStatusView::deterministic(),
            provider_credential_target: None,
            provider_initialization_error: None,
        };
        let mut core = HostCore::open(config.clone()).expect("open host core");
        let projection = core.refresh(100).expect("refresh real media");
        assert_eq!(projection.assets.len(), 2);
        let asset = projection
            .assets
            .iter()
            .find(|asset| asset.name == "synthetic.mp4")
            .expect("synthetic asset");
        assert_eq!(asset.name, "synthetic.mp4");
        assert_eq!(asset.resolution, "160x90");
        assert_ne!(asset.size, "未知");
        assert_eq!(asset.media_status, "READY");
        assert_eq!(asset.media_error_code, None);
        assert!(asset.thumbnail_available);
        assert!((22.5..=27.5).contains(&asset.duration));
        let corrupt = projection
            .assets
            .iter()
            .find(|asset| asset.name == "corrupt.mp4")
            .expect("corrupt asset");
        assert_eq!(corrupt.media_status, "FAILED");
        assert_eq!(
            corrupt.media_error_code.as_deref(),
            Some("MEDIA_PROBE_FAILED")
        );
        assert!(!corrupt.thumbnail_available);
        let asset_id = asset.id.clone();
        let thumbnail = core.thumbnail(asset_id.clone()).expect("read thumbnail");
        assert_eq!(thumbnail.mime_type, "image/webp");
        assert_eq!(&thumbnail.bytes[0..4], b"RIFF");
        assert_eq!(&thumbnail.bytes[8..12], b"WEBP");
        drop(core);

        let core = HostCore::open(config).expect("reopen host core");
        let persisted = core.projection().expect("read persisted projection");
        let persisted_asset = persisted
            .assets
            .iter()
            .find(|asset| asset.id == asset_id)
            .expect("persisted asset");
        assert_eq!(persisted_asset.media_status, "READY");
        assert_eq!(persisted_asset.resolution, "160x90");
        assert!(core.thumbnail(asset_id).is_ok());
        let unknown_error = match core.thumbnail("unknown-asset".to_owned()) {
            Ok(_) => panic!("unknown asset must not return a thumbnail"),
            Err(error) => error,
        };
        assert_eq!(unknown_error, "ASSET_NOT_FOUND");
        drop(core);
        fs::remove_dir_all(task_dir).expect("remove task directory");
    }

    fn task_directory(label: &str) -> PathBuf {
        let suffix = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .expect("system time")
            .as_nanos();
        std::env::temp_dir().join(format!(
            "shadowstudio-desktop-host-{label}-{}-{suffix}",
            std::process::id()
        ))
    }
}
