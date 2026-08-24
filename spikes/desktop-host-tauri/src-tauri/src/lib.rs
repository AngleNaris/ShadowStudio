use serde::Serialize;
use shadowstudio_agent_runtime_adapter_boundary::{
    OpenAiCompatibleProviderConfig, PiAgentRuntime, PiAgentRuntimeConfig,
};
use shadowstudio_app_core::{
    AssetCommand, AssetQuery, AssetQueryResult, execute_asset_query, handle_asset_command,
    refresh_asset_index, request_organization_proposal,
};
use shadowstudio_asset_source_adapter_boundary::AuthorizedFileSystemAssetSource;
use shadowstudio_domain_kernel::{
    ApprovalEvidence, ApprovalId, ApproverId, AssetAvailability, AssetKind, AssetSourceId,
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
use tauri::State;
use tauri_plugin_dialog::DialogExt;

const DEFAULT_PROJECT_ID: &str = "shadowstudio-spike";
const DEFAULT_SOURCE_ID: &str = "local-media";
const MAX_PROJECTION_ITEMS: usize = 200;

#[derive(Clone)]
pub struct HostConfig {
    pub database_path: PathBuf,
    pub source_root: Option<PathBuf>,
    pub node_program: PathBuf,
    pub pi_host_script: PathBuf,
    pub pi_working_directory: PathBuf,
    pub project_id: String,
    pub source_id: String,
    pub provider: Option<OpenAiCompatibleProviderConfig>,
}

impl HostConfig {
    fn from_environment() -> Result<Self, String> {
        Ok(Self {
            database_path: required_path("SHADOWSTUDIO_SPIKE_DB")?,
            source_root: env::var_os("SHADOWSTUDIO_SPIKE_SOURCE_ROOT").map(PathBuf::from),
            node_program: env::var_os("SHADOWSTUDIO_NODE_PROGRAM")
                .map(PathBuf::from)
                .unwrap_or_else(|| PathBuf::from("node")),
            pi_host_script: required_path("SHADOWSTUDIO_PI_HOST_SCRIPT")?,
            pi_working_directory: required_path("SHADOWSTUDIO_PI_WORKDIR")?,
            project_id: env::var("SHADOWSTUDIO_SPIKE_PROJECT_ID")
                .unwrap_or_else(|_| DEFAULT_PROJECT_ID.to_owned()),
            source_id: env::var("SHADOWSTUDIO_SPIKE_SOURCE_ID")
                .unwrap_or_else(|_| DEFAULT_SOURCE_ID.to_owned()),
            provider: provider_from_environment()?,
        })
    }
}

fn required_path(name: &'static str) -> Result<PathBuf, String> {
    env::var_os(name)
        .map(PathBuf::from)
        .ok_or_else(|| format!("{name} is required for the desktop-host spike"))
}

fn provider_from_environment() -> Result<Option<OpenAiCompatibleProviderConfig>, String> {
    provider_from_lookup(|name| env::var(name).ok())
}

fn provider_from_lookup(
    mut read: impl FnMut(&str) -> Option<String>,
) -> Result<Option<OpenAiCompatibleProviderConfig>, String> {
    let mode = read("SHADOWSTUDIO_PROVIDER_MODE")
        .filter(|value| !value.trim().is_empty())
        .unwrap_or_else(|| "deterministic".to_owned());
    if mode == "deterministic" {
        return Ok(None);
    }
    if mode != "openai_compatible" {
        return Err(
            "SHADOWSTUDIO_PROVIDER_MODE must be deterministic or openai_compatible".to_owned(),
        );
    }
    if required_text(&mut read, "SHADOWSTUDIO_PROVIDER_DATA_LEVEL")? != "TEXT_METADATA" {
        return Err(
            "openai_compatible Provider requires SHADOWSTUDIO_PROVIDER_DATA_LEVEL=TEXT_METADATA"
                .to_owned(),
        );
    }
    if read("SHADOWSTUDIO_PROVIDER_MAX_RETRIES").is_some_and(|value| value.trim() != "0") {
        return Err("SHADOWSTUDIO_PROVIDER_MAX_RETRIES must be 0 in Stage 8".to_owned());
    }

    let base_url = required_text(&mut read, "SHADOWSTUDIO_PROVIDER_BASE_URL")?;
    let host = validated_https_host(&base_url)?;
    let allowed_hosts = required_text(&mut read, "SHADOWSTUDIO_PROVIDER_ALLOWED_HOSTS")?;
    let normalized_hosts = allowed_hosts
        .split(',')
        .map(|value| value.trim().to_ascii_lowercase())
        .filter(|value| !value.is_empty())
        .collect::<Vec<_>>();
    if !normalized_hosts.iter().any(|allowed| allowed == &host) {
        return Err("SHADOWSTUDIO_PROVIDER_BASE_URL host is not allowlisted".to_owned());
    }

    let provider_id = read("SHADOWSTUDIO_PROVIDER_ID")
        .filter(|value| !value.trim().is_empty())
        .unwrap_or_else(|| "shadowstudio-openai-compatible".to_owned());
    validate_identifier("SHADOWSTUDIO_PROVIDER_ID", &provider_id)?;
    let model = required_text(&mut read, "SHADOWSTUDIO_PROVIDER_MODEL")?;
    validate_identifier("SHADOWSTUDIO_PROVIDER_MODEL", &model)?;
    let api_key = required_text(&mut read, "SHADOWSTUDIO_PROVIDER_API_KEY")?;
    let context_window = bounded_positive_integer(
        read("SHADOWSTUDIO_PROVIDER_CONTEXT_WINDOW"),
        "SHADOWSTUDIO_PROVIDER_CONTEXT_WINDOW",
        128_000,
        2_000_000,
    )?;
    let max_tokens = bounded_positive_integer(
        read("SHADOWSTUDIO_PROVIDER_MAX_TOKENS"),
        "SHADOWSTUDIO_PROVIDER_MAX_TOKENS",
        4_096,
        131_072,
    )?;
    if max_tokens > context_window {
        return Err("SHADOWSTUDIO_PROVIDER_MAX_TOKENS cannot exceed the context window".to_owned());
    }

    Ok(Some(
        OpenAiCompatibleProviderConfig::new(
            provider_id,
            base_url.trim_end_matches('/'),
            model,
            api_key,
            normalized_hosts.join(","),
        )
        .with_limits(context_window, max_tokens),
    ))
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
}

impl HostCore {
    pub fn open(config: HostConfig) -> Result<Self, String> {
        let project_id = ProjectId::parse(config.project_id).map_err(display_error)?;
        let source_id = AssetSourceId::parse(config.source_id).map_err(display_error)?;
        let source = config
            .source_root
            .map(|source_root| {
                AuthorizedFileSystemAssetSource::new([(
                    project_id.clone(),
                    source_id.clone(),
                    source_root,
                )])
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
        .map_err(display_error)?;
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
        let query = text.clone();
        let AssetQueryResult::Context(context) = execute_asset_query(
            &self.store,
            AssetQuery::CompileContext {
                project_id: self.project_id.clone(),
                text,
                limit,
            },
        )
        .map_err(display_error)?;
        let revision = context.projection_revision().value();
        let context_digest = context.context_digest().as_str().to_owned();
        let matches = context
            .assets()
            .iter()
            .map(|asset| AssetSearchMatchView {
                asset_id: asset.asset_id().as_str().to_owned(),
                display_name: asset.display_name().to_owned(),
                reason_codes: vec!["DISPLAY_NAME_MATCH"],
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
        let AssetQueryResult::Context(context) = execute_asset_query(
            &self.store,
            AssetQuery::CompileContext {
                project_id: self.project_id.clone(),
                text,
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
    size: &'static str,
    resolution: &'static str,
    bins: Vec<String>,
    ng: u8,
    people: Vec<String>,
    source: String,
    updated: &'static str,
    status: &'static str,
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
            duration: asset.duration_us().unwrap_or(0) as f64 / 1_000_000.0,
            size: "未知",
            resolution: "未知",
            bins,
            ng: 0,
            people: Vec::new(),
            source: asset.source_id().as_str().to_owned(),
            updated: "刚刚",
            status: match asset.availability() {
                AssetAvailability::Online => "待分析",
                AssetAvailability::Offline => "离线",
            },
        }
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
    matches: Vec<AssetSearchMatchView>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct AssetSearchMatchView {
    asset_id: String,
    display_name: String,
    reason_codes: Vec<&'static str>,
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

struct HostState {
    core: Mutex<Result<HostCore, String>>,
}

impl HostState {
    fn from_environment() -> Self {
        let core = HostConfig::from_environment().and_then(HostCore::open);
        Self {
            core: Mutex::new(core),
        }
    }

    fn with_core<T>(
        &self,
        action: impl FnOnce(&mut HostCore) -> Result<T, String>,
    ) -> Result<T, String> {
        let mut state = self
            .core
            .lock()
            .map_err(|_| "desktop host state lock was poisoned".to_owned())?;
        match state.as_mut() {
            Ok(core) => action(core),
            Err(error) => Err(error.clone()),
        }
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
fn asset_organization_propose(
    query: String,
    limit: usize,
    expected_revision: u64,
    context_digest: String,
    state: State<'_, HostState>,
) -> Result<ProposalView, String> {
    state.with_core(|core| core.propose(query, limit, expected_revision, context_digest))
}

#[tauri::command]
fn asset_search(
    query: String,
    limit: usize,
    state: State<'_, HostState>,
) -> Result<AssetSearchView, String> {
    state.with_core(|core| core.search(query, limit))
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

pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .manage(HostState::from_environment())
        .invoke_handler(tauri::generate_handler![
            projection_read,
            asset_source_refresh,
            asset_source_select_and_refresh,
            asset_search,
            asset_organization_propose,
            asset_organization_confirm
        ])
        .run(tauri::generate_context!())
        .expect("failed to run ShadowStudio desktop-host spike");
}

#[cfg(test)]
mod tests {
    use super::{HostConfig, HostCore, provider_from_lookup};
    use shadowstudio_domain_kernel::ProjectId;
    use shadowstudio_journal_boundary::SqliteAssetStore;
    use shadowstudio_ports::{JournalStore, OrganizationProposalQuery};
    use std::collections::BTreeMap;
    use std::fs;
    use std::path::PathBuf;
    use std::time::{SystemTime, UNIX_EPOCH};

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
                "SHADOWSTUDIO_PROVIDER_API_KEY".to_owned(),
                "stage8-test-secret".to_owned(),
            ),
        ])
    }

    #[test]
    fn provider_configuration_requires_explicit_safe_cloud_settings() {
        let deterministic =
            provider_from_lookup(|_| None).expect("deterministic Provider configuration");
        assert!(deterministic.is_none());

        let values = provider_values();
        let configured = provider_from_lookup(|name| values.get(name).cloned())
            .expect("valid OpenAI-compatible Provider configuration");
        assert!(configured.is_some());

        let mut invalid = provider_values();
        invalid.insert(
            "SHADOWSTUDIO_PROVIDER_BASE_URL".to_owned(),
            "http://api.example.test/v1".to_owned(),
        );
        assert!(
            provider_from_lookup(|name| invalid.get(name).cloned())
                .err()
                .expect("HTTP Provider URL must be rejected")
                .contains("HTTPS")
        );

        let mut invalid = provider_values();
        invalid.insert(
            "SHADOWSTUDIO_PROVIDER_ALLOWED_HOSTS".to_owned(),
            "other.example.test".to_owned(),
        );
        assert!(
            provider_from_lookup(|name| invalid.get(name).cloned())
                .err()
                .expect("non-allowlisted Provider host must be rejected")
                .contains("not allowlisted")
        );

        let mut invalid = provider_values();
        invalid.remove("SHADOWSTUDIO_PROVIDER_API_KEY");
        let error = provider_from_lookup(|name| invalid.get(name).cloned())
            .err()
            .expect("missing Provider key must be rejected");
        assert!(error.contains("SHADOWSTUDIO_PROVIDER_API_KEY"));
        assert!(!error.contains("stage8-test-secret"));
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
            node_program: PathBuf::from("node"),
            pi_host_script: repo_root.join("services/pi-agent-core/src/agent-host.mjs"),
            pi_working_directory: repo_root.join("services/pi-agent-core"),
            project_id: "shadowstudio-spike".to_owned(),
            source_id: "local-media".to_owned(),
            provider: None,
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
        assert_eq!(search.matches.len(), 1);
        assert_eq!(search.matches[0].display_name, "interview.mp4");
        assert_eq!(search.matches[0].reason_codes, ["DISPLAY_NAME_MATCH"]);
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
            node_program: PathBuf::from("node"),
            pi_host_script: repo_root.join("services/pi-agent-core/src/agent-host.mjs"),
            pi_working_directory: repo_root.join("services/pi-agent-core"),
            project_id: "shadowstudio-search-context".to_owned(),
            source_id: "local-media".to_owned(),
            provider: None,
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
            node_program: PathBuf::from("node"),
            pi_host_script: repo_root.join("services/pi-agent-core/src/agent-host.mjs"),
            pi_working_directory: repo_root.join("services/pi-agent-core"),
            project_id: "shadowstudio-source-selection".to_owned(),
            source_id: "local-media".to_owned(),
            provider: None,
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
