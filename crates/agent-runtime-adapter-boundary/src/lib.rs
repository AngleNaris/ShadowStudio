use serde::{Deserialize, Serialize};
use shadowstudio_domain_kernel::{
    AssetAvailability, AssetKind, ContextDigest, DomainError, OrganizationProposal, ProposalId,
    VirtualCollectionId, VirtualCollectionProposal,
};
use shadowstudio_ports::{AssetContextPackage, AssetOrganizationAgent};
use std::collections::BTreeMap;
use std::env;
use std::error::Error;
use std::ffi::OsString;
use std::fmt::{Display, Formatter};
use std::io::{BufRead, BufReader, Write};
use std::path::{Path, PathBuf};
use std::process::{Child, ChildStdin, Command, Stdio};
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::{Mutex, mpsc};
use std::thread::{self, JoinHandle};
use std::time::{Duration, Instant};

const PROTOCOL_VERSION: &str = "1";
const DEFAULT_REQUEST_TIMEOUT: Duration = Duration::from_secs(30);
const DEFAULT_SHUTDOWN_TIMEOUT: Duration = Duration::from_secs(2);

const PROVIDER_MODE_ENV: &str = "SHADOWSTUDIO_PROVIDER_MODE";
const PROVIDER_ID_ENV: &str = "SHADOWSTUDIO_PROVIDER_ID";
const PROVIDER_BASE_URL_ENV: &str = "SHADOWSTUDIO_PROVIDER_BASE_URL";
const PROVIDER_MODEL_ENV: &str = "SHADOWSTUDIO_PROVIDER_MODEL";
const PROVIDER_API_KEY_ENV: &str = "SHADOWSTUDIO_PROVIDER_API_KEY";
const PROVIDER_ALLOWED_HOSTS_ENV: &str = "SHADOWSTUDIO_PROVIDER_ALLOWED_HOSTS";
const PROVIDER_DATA_LEVEL_ENV: &str = "SHADOWSTUDIO_PROVIDER_DATA_LEVEL";
const PROVIDER_CONTEXT_WINDOW_ENV: &str = "SHADOWSTUDIO_PROVIDER_CONTEXT_WINDOW";
const PROVIDER_MAX_TOKENS_ENV: &str = "SHADOWSTUDIO_PROVIDER_MAX_TOKENS";

#[derive(Clone)]
pub struct PiAgentRuntimeConfig {
    node_program: PathBuf,
    host_script: PathBuf,
    working_directory: PathBuf,
    request_timeout: Duration,
    shutdown_timeout: Duration,
    child_environment: BTreeMap<OsString, OsString>,
}

#[derive(Clone)]
pub struct OpenAiCompatibleProviderConfig {
    provider_id: String,
    base_url: String,
    model_id: String,
    api_key: String,
    allowed_hosts: String,
    context_window: u64,
    max_tokens: u64,
}

impl OpenAiCompatibleProviderConfig {
    pub fn new(
        provider_id: impl Into<String>,
        base_url: impl Into<String>,
        model_id: impl Into<String>,
        api_key: impl Into<String>,
        allowed_hosts: impl Into<String>,
    ) -> Self {
        Self {
            provider_id: provider_id.into(),
            base_url: base_url.into(),
            model_id: model_id.into(),
            api_key: api_key.into(),
            allowed_hosts: allowed_hosts.into(),
            context_window: 128_000,
            max_tokens: 4_096,
        }
    }

    pub fn with_limits(mut self, context_window: u64, max_tokens: u64) -> Self {
        self.context_window = context_window;
        self.max_tokens = max_tokens;
        self
    }
}

impl PiAgentRuntimeConfig {
    pub fn new(
        node_program: impl Into<PathBuf>,
        host_script: impl Into<PathBuf>,
        working_directory: impl Into<PathBuf>,
    ) -> Self {
        Self {
            node_program: node_program.into(),
            host_script: host_script.into(),
            working_directory: working_directory.into(),
            request_timeout: DEFAULT_REQUEST_TIMEOUT,
            shutdown_timeout: DEFAULT_SHUTDOWN_TIMEOUT,
            child_environment: BTreeMap::from([(
                OsString::from(PROVIDER_MODE_ENV),
                OsString::from("deterministic"),
            )]),
        }
    }

    pub fn with_request_timeout(mut self, timeout: Duration) -> Self {
        self.request_timeout = timeout;
        self
    }

    pub fn with_shutdown_timeout(mut self, timeout: Duration) -> Self {
        self.shutdown_timeout = timeout;
        self
    }

    pub fn with_openai_compatible_provider(
        mut self,
        provider: OpenAiCompatibleProviderConfig,
    ) -> Self {
        self.child_environment = BTreeMap::from([
            (
                OsString::from(PROVIDER_MODE_ENV),
                OsString::from("openai_compatible"),
            ),
            (
                OsString::from(PROVIDER_ID_ENV),
                OsString::from(provider.provider_id),
            ),
            (
                OsString::from(PROVIDER_BASE_URL_ENV),
                OsString::from(provider.base_url),
            ),
            (
                OsString::from(PROVIDER_MODEL_ENV),
                OsString::from(provider.model_id),
            ),
            (
                OsString::from(PROVIDER_API_KEY_ENV),
                OsString::from(provider.api_key),
            ),
            (
                OsString::from(PROVIDER_ALLOWED_HOSTS_ENV),
                OsString::from(provider.allowed_hosts),
            ),
            (
                OsString::from(PROVIDER_DATA_LEVEL_ENV),
                OsString::from("TEXT_METADATA"),
            ),
            (
                OsString::from(PROVIDER_CONTEXT_WINDOW_ENV),
                OsString::from(provider.context_window.to_string()),
            ),
            (
                OsString::from(PROVIDER_MAX_TOKENS_ENV),
                OsString::from(provider.max_tokens.to_string()),
            ),
        ]);
        self
    }
}

pub struct PiAgentRuntime {
    config: PiAgentRuntimeConfig,
    process: Mutex<Option<ManagedPiProcess>>,
    next_job: AtomicU64,
}

impl PiAgentRuntime {
    pub fn new(config: PiAgentRuntimeConfig) -> Self {
        Self {
            config,
            process: Mutex::new(None),
            next_job: AtomicU64::new(1),
        }
    }

    pub fn active_process_id(&self) -> Option<u32> {
        self.process
            .lock()
            .unwrap_or_else(|poisoned| poisoned.into_inner())
            .as_ref()
            .map(ManagedPiProcess::id)
    }

    fn propose(
        &self,
        context: &AssetContextPackage,
    ) -> Result<OrganizationProposal, PiAgentRuntimeError> {
        let job_sequence = self.next_job.fetch_add(1, Ordering::Relaxed);
        let request = WireRequest::organize(job_sequence, context);
        let mut process_slot = self
            .process
            .lock()
            .map_err(|_| PiAgentRuntimeError::ProcessLockPoisoned)?;
        if process_slot.is_none() {
            *process_slot = Some(ManagedPiProcess::spawn(&self.config)?);
        }

        let result = process_slot
            .as_mut()
            .expect("process was initialized")
            .request(&request, self.config.request_timeout)
            .and_then(|response| proposal_from_response(response, context));
        if result.is_err()
            && let Some(mut process) = process_slot.take()
        {
            process.terminate();
        }
        result
    }
}

impl AssetOrganizationAgent for PiAgentRuntime {
    type Error = PiAgentRuntimeError;

    fn propose_virtual_organization(
        &self,
        context: &AssetContextPackage,
    ) -> Result<OrganizationProposal, Self::Error> {
        self.propose(context)
    }
}

impl Drop for PiAgentRuntime {
    fn drop(&mut self) {
        let process_slot = self
            .process
            .get_mut()
            .unwrap_or_else(|poisoned| poisoned.into_inner());
        if let Some(mut process) = process_slot.take() {
            process.shutdown();
        }
    }
}

struct ManagedPiProcess {
    child: Child,
    stdin: ChildStdin,
    responses: mpsc::Receiver<Result<WireResponse, String>>,
    stdout_thread: Option<JoinHandle<()>>,
    stderr_thread: Option<JoinHandle<()>>,
    shutdown_timeout: Duration,
}

impl ManagedPiProcess {
    fn spawn(config: &PiAgentRuntimeConfig) -> Result<Self, PiAgentRuntimeError> {
        let mut command = Command::new(&config.node_program);
        command
            .arg(&config.host_script)
            .current_dir(&config.working_directory)
            .stdin(Stdio::piped())
            .stdout(Stdio::piped())
            .stderr(Stdio::piped());
        command.env_clear();
        for name in [
            "PATH",
            "PATHEXT",
            "SYSTEMROOT",
            "WINDIR",
            "TEMP",
            "TMP",
            "TMPDIR",
            "HOME",
            "USERPROFILE",
            "APPDATA",
            "LOCALAPPDATA",
        ] {
            if let Some(value) = env::var_os(name) {
                command.env(name, value);
            }
        }
        for (name, value) in &config.child_environment {
            command.env(name, value);
        }
        #[cfg(windows)]
        {
            use std::os::windows::process::CommandExt;
            command.creation_flags(0x0800_0000);
        }

        let mut child = command
            .spawn()
            .map_err(|error| PiAgentRuntimeError::Spawn(error.to_string()))?;
        let stdin = child
            .stdin
            .take()
            .ok_or(PiAgentRuntimeError::MissingChildPipe("stdin"))?;
        let stdout = child
            .stdout
            .take()
            .ok_or(PiAgentRuntimeError::MissingChildPipe("stdout"))?;
        let stderr_pipe = child
            .stderr
            .take()
            .ok_or(PiAgentRuntimeError::MissingChildPipe("stderr"))?;

        let (sender, responses) = mpsc::channel();
        let stdout_thread = thread::spawn(move || {
            for line in BufReader::new(stdout).lines() {
                let response = match line {
                    Ok(line) => serde_json::from_str::<WireResponse>(&line)
                        .map_err(|error| format!("invalid Pi response JSON: {error}")),
                    Err(error) => Err(format!("failed reading Pi response: {error}")),
                };
                if sender.send(response).is_err() {
                    break;
                }
            }
        });

        let stderr_thread = thread::spawn(move || {
            let mut reader = BufReader::new(stderr_pipe);
            let mut line = String::new();
            loop {
                line.clear();
                match reader.read_line(&mut line) {
                    Ok(0) | Err(_) => break,
                    Ok(_) => {}
                }
            }
        });

        Ok(Self {
            child,
            stdin,
            responses,
            stdout_thread: Some(stdout_thread),
            stderr_thread: Some(stderr_thread),
            shutdown_timeout: config.shutdown_timeout,
        })
    }

    fn id(&self) -> u32 {
        self.child.id()
    }

    fn request(
        &mut self,
        request: &WireRequest,
        timeout: Duration,
    ) -> Result<WireResponse, PiAgentRuntimeError> {
        self.send(request)?;
        let deadline = Instant::now() + timeout;
        let mut accepted = false;
        loop {
            let remaining = deadline.saturating_duration_since(Instant::now());
            if remaining.is_zero() {
                return Err(PiAgentRuntimeError::Timeout(timeout));
            }
            let response = match self.responses.recv_timeout(remaining) {
                Ok(Ok(response)) => response,
                Ok(Err(message)) => return Err(PiAgentRuntimeError::Protocol(message)),
                Err(mpsc::RecvTimeoutError::Timeout) => {
                    return Err(PiAgentRuntimeError::Timeout(timeout));
                }
                Err(mpsc::RecvTimeoutError::Disconnected) => {
                    return Err(self.process_exit_error());
                }
            };
            validate_response_envelope(request, &response)?;
            match response.message_type.as_str() {
                "accepted" => {
                    if !response.ok {
                        return Err(PiAgentRuntimeError::Protocol(
                            "accepted response was not successful".to_owned(),
                        ));
                    }
                    accepted = true;
                }
                "result" => {
                    if !accepted && response.cached != Some(true) {
                        return Err(PiAgentRuntimeError::Protocol(
                            "Pi result arrived before acceptance".to_owned(),
                        ));
                    }
                    if !response.ok {
                        return Err(remote_error(&response));
                    }
                    return Ok(response);
                }
                "error" | "cancelled" => return Err(remote_error(&response)),
                other => {
                    return Err(PiAgentRuntimeError::Protocol(format!(
                        "unexpected Pi response type {other}"
                    )));
                }
            }
        }
    }

    fn send<T: Serialize>(&mut self, message: &T) -> Result<(), PiAgentRuntimeError> {
        let payload = serde_json::to_vec(message)
            .map_err(|error| PiAgentRuntimeError::Serialize(error.to_string()))?;
        self.stdin
            .write_all(&payload)
            .and_then(|()| self.stdin.write_all(b"\n"))
            .and_then(|()| self.stdin.flush())
            .map_err(|error| PiAgentRuntimeError::Io(error.to_string()))
    }

    fn shutdown(&mut self) {
        if matches!(self.child.try_wait(), Ok(Some(_))) {
            self.join_threads();
            return;
        }
        let request = WireRequest::control("shutdown", "shutdown");
        if self.send(&request).is_ok() {
            let deadline = Instant::now() + self.shutdown_timeout;
            while Instant::now() < deadline {
                let remaining = deadline.saturating_duration_since(Instant::now());
                match self
                    .responses
                    .recv_timeout(remaining.min(Duration::from_millis(50)))
                {
                    Ok(Ok(response)) if response.message_type == "shutdown_complete" => break,
                    Ok(_) | Err(mpsc::RecvTimeoutError::Timeout) => {}
                    Err(mpsc::RecvTimeoutError::Disconnected) => break,
                }
            }
        }
        self.wait_or_kill();
    }

    fn terminate(&mut self) {
        if !matches!(self.child.try_wait(), Ok(Some(_))) {
            let _ = self.child.kill();
        }
        let _ = self.child.wait();
        self.join_threads();
    }

    fn wait_or_kill(&mut self) {
        let deadline = Instant::now() + self.shutdown_timeout;
        loop {
            match self.child.try_wait() {
                Ok(Some(_)) => break,
                Ok(None) if Instant::now() < deadline => {
                    thread::sleep(Duration::from_millis(10));
                }
                Ok(None) | Err(_) => {
                    let _ = self.child.kill();
                    let _ = self.child.wait();
                    break;
                }
            }
        }
        self.join_threads();
    }

    fn join_threads(&mut self) {
        if let Some(thread) = self.stdout_thread.take() {
            let _ = thread.join();
        }
        if let Some(thread) = self.stderr_thread.take() {
            let _ = thread.join();
        }
    }

    fn process_exit_error(&mut self) -> PiAgentRuntimeError {
        let status = self
            .child
            .try_wait()
            .ok()
            .flatten()
            .map(|status| status.to_string())
            .unwrap_or_else(|| "unknown".to_owned());
        PiAgentRuntimeError::ProcessExited { status }
    }
}

impl Drop for ManagedPiProcess {
    fn drop(&mut self) {
        self.terminate();
    }
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct WireRequest {
    protocol_version: &'static str,
    job_id: String,
    correlation_id: String,
    idempotency_key: String,
    #[serde(rename = "type")]
    message_type: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    payload: Option<WireOrganizePayload>,
}

impl WireRequest {
    fn organize(sequence: u64, context: &AssetContextPackage) -> Self {
        let objective = context.query().text().to_owned();
        let idempotency_key = format!(
            "asset-organize:{}:{}:{}",
            context.context_digest().as_str(),
            context.projection_revision().value(),
            objective
        );
        Self {
            protocol_version: PROTOCOL_VERSION,
            job_id: format!("asset-organize-{sequence}"),
            correlation_id: format!("asset-organize-correlation-{sequence}"),
            idempotency_key,
            message_type: "organize_assets".to_owned(),
            payload: Some(WireOrganizePayload {
                objective,
                context: WireAssetContext::from(context),
            }),
        }
    }

    fn control(message_type: &str, suffix: &str) -> Self {
        Self {
            protocol_version: PROTOCOL_VERSION,
            job_id: format!("agent-runtime-{suffix}"),
            correlation_id: format!("agent-runtime-{suffix}"),
            idempotency_key: format!("agent-runtime-{suffix}"),
            message_type: message_type.to_owned(),
            payload: None,
        }
    }
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct WireOrganizePayload {
    objective: String,
    context: WireAssetContext,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct WireAssetContext {
    project_id: String,
    query: WireAssetQuery,
    projection_revision: u64,
    context_digest: String,
    assets: Vec<WireAsset>,
}

impl From<&AssetContextPackage> for WireAssetContext {
    fn from(context: &AssetContextPackage) -> Self {
        Self {
            project_id: context.project_id().as_str().to_owned(),
            query: WireAssetQuery {
                text: context.query().text().to_owned(),
                limit: context.query().limit(),
            },
            projection_revision: context.projection_revision().value(),
            context_digest: context.context_digest().as_str().to_owned(),
            assets: context
                .assets()
                .iter()
                .map(|asset| WireAsset {
                    asset_id: asset.asset_id().as_str().to_owned(),
                    source_id: asset.source_id().as_str().to_owned(),
                    display_name: asset.display_name().to_owned(),
                    kind: asset_kind_wire(asset.kind()),
                    duration_us: asset.duration_us(),
                    availability: availability_wire(asset.availability()),
                })
                .collect(),
        }
    }
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct WireAssetQuery {
    text: String,
    limit: usize,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct WireAsset {
    asset_id: String,
    source_id: String,
    display_name: String,
    kind: &'static str,
    duration_us: Option<u64>,
    availability: &'static str,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct WireResponse {
    protocol_version: String,
    job_id: String,
    correlation_id: String,
    idempotency_key: String,
    #[serde(rename = "type")]
    message_type: String,
    ok: bool,
    cached: Option<bool>,
    code: Option<String>,
    proposal: Option<WireProposal>,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct WireProposal {
    proposal_type: String,
    proposal_id: String,
    context_digest: String,
    collections: Vec<WireCollection>,
    physical_file_changes: bool,
    requires_approval: bool,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct WireCollection {
    collection_id: String,
    label: String,
    asset_ids: Vec<String>,
}

fn validate_response_envelope(
    request: &WireRequest,
    response: &WireResponse,
) -> Result<(), PiAgentRuntimeError> {
    if response.protocol_version != PROTOCOL_VERSION {
        return Err(PiAgentRuntimeError::Protocol(format!(
            "expected protocol version {PROTOCOL_VERSION}, received {}",
            response.protocol_version
        )));
    }
    if response.job_id != request.job_id
        || response.correlation_id != request.correlation_id
        || response.idempotency_key != request.idempotency_key
    {
        return Err(PiAgentRuntimeError::Protocol(
            "Pi response envelope did not match the active request".to_owned(),
        ));
    }
    Ok(())
}

fn remote_error(response: &WireResponse) -> PiAgentRuntimeError {
    let code = response
        .code
        .clone()
        .unwrap_or_else(|| "UNKNOWN".to_owned());
    PiAgentRuntimeError::Remote { code }
}

fn proposal_from_response(
    response: WireResponse,
    context: &AssetContextPackage,
) -> Result<OrganizationProposal, PiAgentRuntimeError> {
    let proposal = response.proposal.ok_or_else(|| {
        PiAgentRuntimeError::Protocol("Pi result did not contain a proposal".to_owned())
    })?;
    if proposal.proposal_type != "AssetOrganizationProposal" {
        return Err(PiAgentRuntimeError::Protocol(
            "Pi result used an unsupported proposal type".to_owned(),
        ));
    }
    if proposal.physical_file_changes || !proposal.requires_approval {
        return Err(PiAgentRuntimeError::UnsafeProposal);
    }
    if proposal.context_digest != context.context_digest().as_str() {
        return Err(PiAgentRuntimeError::ContextDigestMismatch);
    }

    let context_digest =
        ContextDigest::parse(proposal.context_digest).map_err(PiAgentRuntimeError::Domain)?;
    let collections = proposal
        .collections
        .into_iter()
        .map(|collection| {
            let asset_ids = collection
                .asset_ids
                .into_iter()
                .map(shadowstudio_domain_kernel::AssetId::parse)
                .collect::<Result<Vec<_>, _>>()?;
            VirtualCollectionProposal::new(
                VirtualCollectionId::parse(collection.collection_id)?,
                collection.label,
                asset_ids,
            )
        })
        .collect::<Result<Vec<_>, _>>()
        .map_err(PiAgentRuntimeError::Domain)?;
    OrganizationProposal::new(
        ProposalId::parse(proposal.proposal_id).map_err(PiAgentRuntimeError::Domain)?,
        context_digest,
        collections,
    )
    .map_err(PiAgentRuntimeError::Domain)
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

fn availability_wire(availability: AssetAvailability) -> &'static str {
    match availability {
        AssetAvailability::Online => "ONLINE",
        AssetAvailability::Offline => "OFFLINE",
    }
}

#[derive(Debug, Eq, PartialEq)]
pub enum PiAgentRuntimeError {
    Spawn(String),
    MissingChildPipe(&'static str),
    ProcessLockPoisoned,
    Io(String),
    Serialize(String),
    Protocol(String),
    Remote { code: String },
    Timeout(Duration),
    ProcessExited { status: String },
    UnsafeProposal,
    ContextDigestMismatch,
    Domain(DomainError),
}

impl Display for PiAgentRuntimeError {
    fn fmt(&self, formatter: &mut Formatter<'_>) -> std::fmt::Result {
        match self {
            Self::Spawn(message) => {
                write!(formatter, "failed to start Pi Agent process: {message}")
            }
            Self::MissingChildPipe(pipe) => {
                write!(formatter, "Pi Agent process has no {pipe} pipe")
            }
            Self::ProcessLockPoisoned => formatter.write_str("Pi Agent process lock was poisoned"),
            Self::Io(message) => write!(formatter, "Pi Agent IPC failed: {message}"),
            Self::Serialize(message) => {
                write!(formatter, "Pi Agent request failed to serialize: {message}")
            }
            Self::Protocol(message) => write!(formatter, "Pi Agent protocol error: {message}"),
            Self::Remote { code } => {
                write!(
                    formatter,
                    "Pi Agent error {code}: {}",
                    safe_remote_message(code)
                )
            }
            Self::Timeout(timeout) => write!(
                formatter,
                "Pi Agent request timed out after {} ms",
                timeout.as_millis()
            ),
            Self::ProcessExited { status } => {
                write!(formatter, "Pi Agent process exited with {status}")
            }
            Self::UnsafeProposal => formatter
                .write_str("Pi Agent returned a proposal outside the virtual-only boundary"),
            Self::ContextDigestMismatch => {
                formatter.write_str("Pi Agent proposal did not match the supplied context digest")
            }
            Self::Domain(error) => Display::fmt(error, formatter),
        }
    }
}

impl Error for PiAgentRuntimeError {}

fn safe_remote_message(code: &str) -> &'static str {
    match code {
        "CANCELLED" => "the request was cancelled",
        "PROVIDER_CONFIGURATION_INVALID" => "the model Provider configuration is invalid",
        "PROVIDER_REQUEST_FAILED" => "the configured model Provider request failed",
        "INVALID_PAYLOAD" => "the Agent request payload is invalid",
        "IDEMPOTENCY_KEY_REUSED" => "the Agent request conflicted with an earlier request",
        "JOB_ALREADY_ACTIVE" | "JOB_NOT_ACTIVE" => "the Agent job state is invalid",
        _ => "the Agent request failed",
    }
}

pub struct AgentRuntimeAdapterBoundary;

pub fn requires_asset_organization_agent<T: AssetOrganizationAgent>() {}

pub fn default_service_config(
    repository_root: &Path,
    node_program: impl Into<PathBuf>,
) -> PiAgentRuntimeConfig {
    let service_root = repository_root.join("services").join("pi-agent-core");
    PiAgentRuntimeConfig::new(
        node_program,
        service_root.join("src").join("agent-host.mjs"),
        service_root,
    )
}

#[cfg(test)]
mod tests {
    use super::{
        PiAgentRuntime, PiAgentRuntimeConfig, PiAgentRuntimeError, WireResponse,
        default_service_config, remote_error,
    };
    use shadowstudio_domain_kernel::{
        AssetAvailability, AssetDescriptor, AssetId, AssetKind, AssetSourceId, ContextDigest,
        ProjectId, Revision,
    };
    use shadowstudio_ports::{AssetContextPackage, AssetOrganizationAgent, AssetSearchQuery};
    use std::fs;
    use std::path::PathBuf;
    use std::sync::Mutex;
    use std::sync::atomic::{AtomicU64, Ordering};
    use std::time::Duration;

    static NEXT_TEMP: AtomicU64 = AtomicU64::new(1);
    static ENVIRONMENT_TEST_LOCK: Mutex<()> = Mutex::new(());

    fn context() -> AssetContextPackage {
        AssetContextPackage::new(
            ProjectId::parse("project-1").expect("valid project"),
            AssetSearchQuery::new("Group interview selects".to_owned(), 10),
            Revision::new(7),
            ContextDigest::parse("sha256:context-7").expect("valid digest"),
            vec![
                AssetDescriptor::new(
                    AssetId::parse("asset-001").expect("valid asset"),
                    AssetSourceId::parse("source-1").expect("valid source"),
                    "A001_C001_interview_opening.mp4",
                    AssetKind::Video,
                    Some(30_080_000),
                )
                .expect("valid descriptor"),
                AssetDescriptor::new_with_availability(
                    AssetId::parse("asset-002").expect("valid asset"),
                    AssetSourceId::parse("source-1").expect("valid source"),
                    "A001_C002_side_interview.mp4",
                    AssetKind::Video,
                    Some(48_040_000),
                    AssetAvailability::Offline,
                )
                .expect("valid descriptor"),
            ],
        )
    }

    fn node_program() -> PathBuf {
        std::env::var_os("NODE")
            .map(PathBuf::from)
            .unwrap_or_else(|| PathBuf::from("node"))
    }

    fn service_runtime() -> PiAgentRuntime {
        let repository_root = PathBuf::from(env!("CARGO_MANIFEST_DIR"))
            .join("..")
            .join("..");
        PiAgentRuntime::new(default_service_config(&repository_root, node_program()))
    }

    #[test]
    fn production_service_returns_a_context_bound_virtual_proposal() {
        let runtime = service_runtime();
        let first = runtime
            .propose_virtual_organization(&context())
            .expect("first proposal");
        let process_id = runtime.active_process_id().expect("active process");
        let replay = runtime
            .propose_virtual_organization(&context())
            .expect("idempotent replay");

        assert_eq!(first, replay);
        assert_eq!(first.context_digest().as_str(), "sha256:context-7");
        assert!(!first.physical_file_changes());
        assert!(first.requires_approval());
        assert_eq!(
            first
                .asset_ids()
                .map(|asset_id| asset_id.as_str())
                .collect::<Vec<_>>(),
            ["asset-001", "asset-002"]
        );
        assert_eq!(runtime.active_process_id(), Some(process_id));
    }

    #[test]
    fn timeout_invalidates_and_terminates_the_owned_process() {
        let temp_root = std::env::temp_dir().join(format!(
            "shadowstudio-pi-timeout-{}-{}",
            std::process::id(),
            NEXT_TEMP.fetch_add(1, Ordering::Relaxed)
        ));
        fs::create_dir_all(&temp_root).expect("create temp directory");
        let host_script = temp_root.join("timeout-host.mjs");
        fs::write(
            &host_script,
            "process.stdin.resume(); setTimeout(() => {}, 10000);\n",
        )
        .expect("write timeout host");
        let runtime = PiAgentRuntime::new(
            PiAgentRuntimeConfig::new(node_program(), &host_script, &temp_root)
                .with_request_timeout(Duration::from_millis(100))
                .with_shutdown_timeout(Duration::from_millis(100)),
        );

        let result = runtime.propose_virtual_organization(&context());

        assert_eq!(
            result,
            Err(PiAgentRuntimeError::Timeout(Duration::from_millis(100)))
        );
        assert_eq!(runtime.active_process_id(), None);
        drop(runtime);
        fs::remove_dir_all(&temp_root).expect("remove temp directory");
    }

    #[test]
    fn child_process_does_not_inherit_unapproved_parent_secrets() {
        let _guard = ENVIRONMENT_TEST_LOCK
            .lock()
            .unwrap_or_else(|poisoned| poisoned.into_inner());
        let sentinel_name = "SHADOWSTUDIO_PARENT_SENTINEL";
        unsafe {
            std::env::set_var(sentinel_name, "stage8-parent-secret");
        }

        let temp_root = std::env::temp_dir().join(format!(
            "shadowstudio-pi-environment-{}-{}",
            std::process::id(),
            NEXT_TEMP.fetch_add(1, Ordering::Relaxed)
        ));
        fs::create_dir_all(&temp_root).expect("create temp directory");
        let host_script = temp_root.join("environment-host.mjs");
        fs::write(
            &host_script,
            r#"import readline from "node:readline";
const input = readline.createInterface({ input: process.stdin, crlfDelay: Infinity });
input.on("line", (line) => {
  const request = JSON.parse(line);
  const leaked = process.env.SHADOWSTUDIO_PARENT_SENTINEL;
  process.stdout.write(`${JSON.stringify({
    protocolVersion: request.protocolVersion,
    jobId: request.jobId,
    correlationId: request.correlationId,
    idempotencyKey: request.idempotencyKey,
    type: "accepted",
    ok: true
  })}\n`);
  process.stdout.write(`${JSON.stringify({
    protocolVersion: request.protocolVersion,
    jobId: request.jobId,
    correlationId: request.correlationId,
    idempotencyKey: request.idempotencyKey,
    type: "error",
    ok: false,
    code: leaked ? "PARENT_SECRET_LEAKED" : "PARENT_SECRET_BLOCKED",
    message: leaked ?? "blocked"
  })}\n`);
});
"#,
        )
        .expect("write environment host");
        let runtime = PiAgentRuntime::new(
            PiAgentRuntimeConfig::new(node_program(), &host_script, &temp_root)
                .with_request_timeout(Duration::from_secs(2))
                .with_shutdown_timeout(Duration::from_millis(100)),
        );

        let result = runtime.propose_virtual_organization(&context());

        assert_eq!(
            result,
            Err(PiAgentRuntimeError::Remote {
                code: "PARENT_SECRET_BLOCKED".to_owned()
            })
        );
        assert!(!format!("{:?}", result).contains("stage8-parent-secret"));
        drop(runtime);
        unsafe {
            std::env::remove_var(sentinel_name);
        }
        fs::remove_dir_all(&temp_root).expect("remove temp directory");
    }

    #[test]
    fn remote_error_ignores_untrusted_provider_messages() {
        let response = WireResponse {
            protocol_version: "1".to_owned(),
            job_id: "job-1".to_owned(),
            correlation_id: "correlation-1".to_owned(),
            idempotency_key: "idempotency-1".to_owned(),
            message_type: "error".to_owned(),
            ok: false,
            cached: None,
            code: Some("PROVIDER_REQUEST_FAILED".to_owned()),
            proposal: None,
        };

        let error = remote_error(&response);

        assert_eq!(
            error,
            PiAgentRuntimeError::Remote {
                code: "PROVIDER_REQUEST_FAILED".to_owned()
            }
        );
        assert_eq!(
            error.to_string(),
            "Pi Agent error PROVIDER_REQUEST_FAILED: the configured model Provider request failed"
        );
    }
}
