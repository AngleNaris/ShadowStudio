use crate::media::{MediaPipeline, MediaPipelineConfig, run_status_result};
use sha2::{Digest, Sha256};
use shadowstudio_domain_kernel::{AssetId, AssetKind, AssetSourceId};
use std::collections::BTreeSet;
use std::fs;
use std::io::Read;
use std::path::{Component, Path, PathBuf};
use std::process::{Command, Stdio};
use std::time::{SystemTime, UNIX_EPOCH};

pub const SAMPLING_PIPELINE_VERSION: &str = "s5-adaptive-v1";

const SCORE_SCALE: u32 = 1_000_000;
const HISTOGRAM_BINS: usize = 16;
const MAX_CONTACT_SHEET_BYTES: usize = 8 * 1024 * 1024;
const MAX_CONTACT_SHEET_PPM_BYTES: usize = 16 * 1024 * 1024;
const MAX_SAMPLING_DURATION_SECONDS: &str = "60.000000";
const CACHE_NAMESPACE: &str = "adaptive-v1";

const GLOBAL_MOTION_UNAVAILABLE: &str = "GLOBAL_MOTION_COMPENSATION_UNAVAILABLE";
const RESIDUAL_FLOW_UNAVAILABLE: &str = "RESIDUAL_OPTICAL_FLOW_UNAVAILABLE";
const OCR_UNAVAILABLE: &str = "OCR_CONFIRMATION_UNAVAILABLE";
const PERSON_UNAVAILABLE: &str = "PERSON_CONFIRMATION_UNAVAILABLE";
const EMBEDDING_UNAVAILABLE: &str = "EMBEDDING_CONFIRMATION_UNAVAILABLE";
const FIXED_TIME_SAMPLING: &str = "FIXED_TIME_SAMPLING";
const CONTACT_SHEET_PARTIAL: &str = "CONTACT_SHEET_PARTIAL";

#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub enum SamplingProfile {
    Generic,
    TalkingHead,
    FastAction,
    PanZoom,
    ScreenRecording,
    Slides,
    BlackFrame,
    LowLight,
}

impl SamplingProfile {
    fn code(self) -> &'static str {
        match self {
            Self::Generic => "GENERIC",
            Self::TalkingHead => "TALKING_HEAD",
            Self::FastAction => "FAST_ACTION",
            Self::PanZoom => "PAN_ZOOM",
            Self::ScreenRecording => "SCREEN_RECORDING",
            Self::Slides => "SLIDES",
            Self::BlackFrame => "BLACK_FRAME",
            Self::LowLight => "LOW_LIGHT",
        }
    }

    fn parse(value: &str) -> Option<Self> {
        match value {
            "GENERIC" => Some(Self::Generic),
            "TALKING_HEAD" => Some(Self::TalkingHead),
            "FAST_ACTION" => Some(Self::FastAction),
            "PAN_ZOOM" => Some(Self::PanZoom),
            "SCREEN_RECORDING" => Some(Self::ScreenRecording),
            "SLIDES" => Some(Self::Slides),
            "BLACK_FRAME" => Some(Self::BlackFrame),
            "LOW_LIGHT" => Some(Self::LowLight),
            _ => None,
        }
    }

    fn thresholds(self) -> SamplingThresholds {
        match self {
            Self::Generic => SamplingThresholds::new(80_000, 180_000, 350_000, 40_000),
            Self::TalkingHead => SamplingThresholds::new(120_000, 250_000, 470_000, 55_000),
            Self::FastAction => SamplingThresholds::new(55_000, 125_000, 260_000, 30_000),
            Self::PanZoom => SamplingThresholds::new(85_000, 175_000, 390_000, 35_000),
            Self::ScreenRecording => SamplingThresholds::new(45_000, 110_000, 280_000, 25_000),
            Self::Slides => SamplingThresholds::new(35_000, 95_000, 230_000, 20_000),
            Self::BlackFrame => SamplingThresholds::new(160_000, 330_000, 620_000, 70_000),
            Self::LowLight => SamplingThresholds::new(175_000, 340_000, 600_000, 80_000),
        }
    }
}

#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub enum SamplingState {
    Static,
    Watch,
    Active,
    Burst,
    Cooldown,
}

impl SamplingState {
    fn code(self) -> &'static str {
        match self {
            Self::Static => "STATIC",
            Self::Watch => "WATCH",
            Self::Active => "ACTIVE",
            Self::Burst => "BURST",
            Self::Cooldown => "COOLDOWN",
        }
    }

    fn parse(value: &str) -> Option<Self> {
        match value {
            "STATIC" => Some(Self::Static),
            "WATCH" => Some(Self::Watch),
            "ACTIVE" => Some(Self::Active),
            "BURST" => Some(Self::Burst),
            "COOLDOWN" => Some(Self::Cooldown),
            _ => None,
        }
    }
}

#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub enum SamplingRunMode {
    Adaptive,
    FixedTime,
}

impl SamplingRunMode {
    fn code(self) -> &'static str {
        match self {
            Self::Adaptive => "ADAPTIVE",
            Self::FixedTime => "FIXED_TIME",
        }
    }

    fn parse(value: &str) -> Option<Self> {
        match value {
            "ADAPTIVE" => Some(Self::Adaptive),
            "FIXED_TIME" => Some(Self::FixedTime),
            _ => None,
        }
    }
}

#[derive(Clone, Debug, Eq, PartialEq)]
pub struct AdaptiveSamplingConfig {
    pub probe_interval_us: u64,
    pub max_probe_frames: usize,
    pub frame_width: u32,
    pub frame_height: u32,
    pub sheet_columns: u32,
    pub sheet_rows: u32,
    pub label_height: u32,
    pub profile: SamplingProfile,
    pub change_detection_available: bool,
}

impl Default for AdaptiveSamplingConfig {
    fn default() -> Self {
        Self {
            probe_interval_us: 500_000,
            max_probe_frames: 120,
            frame_width: 320,
            frame_height: 180,
            sheet_columns: 4,
            sheet_rows: 3,
            label_height: 24,
            profile: SamplingProfile::Generic,
            change_detection_available: true,
        }
    }
}

impl AdaptiveSamplingConfig {
    fn validate(&self) -> Result<(), &'static str> {
        if self.probe_interval_us == 0
            || self.max_probe_frames == 0
            || self.max_probe_frames > 120
            || self.frame_width == 0
            || self.frame_height == 0
            || self.sheet_columns == 0
            || self.sheet_rows == 0
            || self.label_height == 0
        {
            return Err("SAMPLING_CONFIG_INVALID");
        }
        let capacity = self
            .sheet_columns
            .checked_mul(self.sheet_rows)
            .ok_or("SAMPLING_CONFIG_INVALID")?;
        if capacity == 0 || capacity > 16 {
            return Err("SAMPLING_CONFIG_INVALID");
        }
        let frame_pixels = self
            .frame_width
            .checked_mul(self.frame_height)
            .ok_or("SAMPLING_CONFIG_INVALID")?;
        if frame_pixels > 320 * 180 {
            return Err("SAMPLING_CONFIG_INVALID");
        }
        contact_sheet_dimensions(self).map_err(|_| "SAMPLING_CONFIG_INVALID")?;
        Ok(())
    }

    fn contact_capacity(&self) -> usize {
        usize::try_from(self.sheet_columns * self.sheet_rows)
            .expect("validated contact sheet capacity fits usize")
    }

    fn sample_rate_millihz(&self) -> u32 {
        u32::try_from(1_000_000_000_u64 / self.probe_interval_us).unwrap_or(u32::MAX)
    }

    fn update_digest(&self, digest: &mut Sha256) {
        digest.update(self.probe_interval_us.to_le_bytes());
        digest.update(
            u64::try_from(self.max_probe_frames)
                .unwrap_or(u64::MAX)
                .to_le_bytes(),
        );
        digest.update(self.frame_width.to_le_bytes());
        digest.update(self.frame_height.to_le_bytes());
        digest.update(self.sheet_columns.to_le_bytes());
        digest.update(self.sheet_rows.to_le_bytes());
        digest.update(self.label_height.to_le_bytes());
        digest.update(self.profile.code().as_bytes());
        digest.update([u8::from(self.change_detection_available)]);
    }
}

#[derive(Clone, Debug, Eq, PartialEq)]
pub struct FrameEvidence {
    pub probe_id: String,
    pub probe_index: usize,
    pub timestamp_us: u64,
    pub state: SamplingState,
    pub instant_histogram_ppm: u32,
    pub instant_ssim_loss_ppm: u32,
    pub cumulative_histogram_ppm: u32,
    pub cumulative_ssim_loss_ppm: u32,
    pub change_score_ppm: u32,
    pub retained: bool,
    pub retention_reason: String,
}

#[derive(Clone, Debug, Eq, PartialEq)]
pub struct StateTransition {
    pub probe_id: String,
    pub timestamp_us: u64,
    pub from: SamplingState,
    pub to: SamplingState,
    pub trigger_score_ppm: u32,
    pub threshold_ppm: u32,
    pub sample_rate_millihz: u32,
    pub pipeline_version: String,
}

#[derive(Clone, Debug, Eq, PartialEq)]
pub struct ContactSheetFrame {
    pub frame_id: String,
    pub probe_id: String,
    pub probe_index: usize,
    pub timestamp_us: u64,
    pub timecode: String,
}

#[derive(Clone, Debug, Eq, PartialEq)]
pub struct SamplingManifest {
    pub sampling_run_id: String,
    pub cache_key: String,
    pub asset_id: String,
    pub source_id: String,
    pub source_relative_path: String,
    pub source_file_size_bytes: u64,
    pub source_modified_unix_ms: u64,
    pub duration_us: u64,
    pub pipeline_version: String,
    pub profile: SamplingProfile,
    pub mode: SamplingRunMode,
    pub probe_interval_us: u64,
    pub frame_width: u32,
    pub frame_height: u32,
    pub frames: Vec<FrameEvidence>,
    pub transitions: Vec<StateTransition>,
    pub contact_sheet_frames: Vec<ContactSheetFrame>,
    pub contact_sheet_key: String,
    pub contact_sheet_sha256: String,
    pub contact_sheet_width: u32,
    pub contact_sheet_height: u32,
    pub degradation_flags: Vec<String>,
    pub cache_hit: bool,
}

impl SamplingManifest {
    pub fn frame_time_mapping(&self) -> Vec<(String, u64)> {
        self.contact_sheet_frames
            .iter()
            .map(|frame| (frame.frame_id.clone(), frame.timestamp_us))
            .collect()
    }
}

#[derive(Clone, Copy, Debug)]
pub struct AuthorizedVideoInput<'a> {
    authorized_root: &'a Path,
    source_relative_path: &'a str,
    absolute_path: &'a Path,
    source_file_size_bytes: u64,
    source_modified_unix_ms: u64,
}

impl<'a> AuthorizedVideoInput<'a> {
    pub fn new(
        authorized_root: &'a Path,
        source_relative_path: &'a str,
        absolute_path: &'a Path,
        source_file_size_bytes: u64,
        source_modified_unix_ms: u64,
    ) -> Result<Self, &'static str> {
        validate_authorized_video_source(
            authorized_root,
            source_relative_path,
            absolute_path,
            source_file_size_bytes,
            source_modified_unix_ms,
        )?;
        Ok(Self {
            authorized_root,
            source_relative_path,
            absolute_path,
            source_file_size_bytes,
            source_modified_unix_ms,
        })
    }

    fn validate(&self) -> Result<(), &'static str> {
        validate_authorized_video_source(
            self.authorized_root,
            self.source_relative_path,
            self.absolute_path,
            self.source_file_size_bytes,
            self.source_modified_unix_ms,
        )
    }
}

#[derive(Clone, Debug)]
pub struct AdaptiveSamplingPipeline {
    media_config: MediaPipelineConfig,
    sampling_config: AdaptiveSamplingConfig,
}

impl AdaptiveSamplingPipeline {
    pub fn new(
        media_config: MediaPipelineConfig,
        sampling_config: AdaptiveSamplingConfig,
    ) -> Result<Self, &'static str> {
        sampling_config.validate()?;
        Ok(Self {
            media_config,
            sampling_config,
        })
    }

    pub fn sample_video(
        &self,
        asset_id: &AssetId,
        source_id: &AssetSourceId,
        input: &AuthorizedVideoInput<'_>,
    ) -> Result<SamplingManifest, &'static str> {
        input.validate()?;
        let key = sampling_cache_key(
            asset_id,
            source_id,
            input.source_relative_path,
            input.source_file_size_bytes,
            input.source_modified_unix_ms,
            &self.sampling_config,
        );
        if let Some((record, _)) = self.read_cached_record(&key) {
            return Ok(record.into_manifest(
                asset_id,
                source_id,
                input.source_relative_path,
                input.source_file_size_bytes,
                input.source_modified_unix_ms,
                true,
            ));
        }

        let media_pipeline = MediaPipeline::new(self.media_config.clone());
        let inspection = media_pipeline.probe(input.absolute_path, AssetKind::Video)?;
        let duration_us = inspection
            .duration_us
            .ok_or("SAMPLING_DURATION_UNAVAILABLE")?;
        let probe_frames = self.extract_probe_frames(input.absolute_path)?;
        let mut analysis = analyze_probe_frames(&probe_frames, &self.sampling_config)?;
        let contact_indices =
            select_contact_frames(&analysis.frames, self.sampling_config.contact_capacity());
        if contact_indices.len() < self.sampling_config.contact_capacity() {
            analysis
                .degradation_flags
                .insert(CONTACT_SHEET_PARTIAL.to_owned());
        }
        let contact_frames = build_contact_frame_mapping(&analysis.frames, &contact_indices);
        let cache_root = self.cache_root();
        fs::create_dir_all(&cache_root).map_err(|_| "SAMPLING_CACHE_UNAVAILABLE")?;
        let render = self.render_contact_sheet(&key, &probe_frames, &contact_frames)?;
        let record = CachedSamplingRecord {
            duration_us,
            pipeline_version: SAMPLING_PIPELINE_VERSION.to_owned(),
            profile: self.sampling_config.profile,
            mode: analysis.mode,
            probe_interval_us: self.sampling_config.probe_interval_us,
            frame_width: self.sampling_config.frame_width,
            frame_height: self.sampling_config.frame_height,
            frames: analysis.frames,
            transitions: analysis.transitions,
            contact_sheet_frames: contact_frames,
            contact_sheet_key: key.clone(),
            contact_sheet_sha256: render.sha256,
            contact_sheet_width: render.width,
            contact_sheet_height: render.height,
            degradation_flags: analysis.degradation_flags.into_iter().collect(),
        };
        self.write_cached_record(&key, &record)?;
        Ok(record.into_manifest(
            asset_id,
            source_id,
            input.source_relative_path,
            input.source_file_size_bytes,
            input.source_modified_unix_ms,
            false,
        ))
    }

    pub fn read_contact_sheet(
        &self,
        asset_id: &AssetId,
        source_id: &AssetSourceId,
        input: &AuthorizedVideoInput<'_>,
    ) -> Result<Vec<u8>, &'static str> {
        input.validate()?;
        let key = sampling_cache_key(
            asset_id,
            source_id,
            input.source_relative_path,
            input.source_file_size_bytes,
            input.source_modified_unix_ms,
            &self.sampling_config,
        );
        self.read_cached_record(&key)
            .map(|(_, bytes)| bytes)
            .ok_or("CONTACT_SHEET_NOT_AVAILABLE")
    }

    fn cache_root(&self) -> PathBuf {
        self.media_config.cache_root.join(CACHE_NAMESPACE)
    }

    fn extract_probe_frames(
        &self,
        absolute_path: &Path,
    ) -> Result<Vec<RgbProbeFrame>, &'static str> {
        let cache_root = self.cache_root();
        fs::create_dir_all(&cache_root).map_err(|_| "SAMPLING_CACHE_UNAVAILABLE")?;
        let temporary = cache_root.join(format!(
            "probe-{}-{}.tmp.rgb",
            std::process::id(),
            unique_nonce()
        ));
        let fps = 1_000_000_f64 / self.sampling_config.probe_interval_us as f64;
        let filter = format!(
            "fps={fps:.6},scale={}:{}:force_original_aspect_ratio=decrease,pad={}:{}:(ow-iw)/2:(oh-ih)/2:black",
            self.sampling_config.frame_width,
            self.sampling_config.frame_height,
            self.sampling_config.frame_width,
            self.sampling_config.frame_height,
        );
        let mut command = Command::new(&self.media_config.ffmpeg_program);
        command
            .arg("-v")
            .arg("error")
            .arg("-nostdin")
            .arg("-y")
            .arg("-i")
            .arg(absolute_path)
            .arg("-t")
            .arg(MAX_SAMPLING_DURATION_SECONDS)
            .arg("-vf")
            .arg(filter)
            .arg("-frames:v")
            .arg(self.sampling_config.max_probe_frames.to_string())
            .arg("-an")
            .arg("-sn")
            .arg("-dn")
            .arg("-pix_fmt")
            .arg("rgb24")
            .arg("-f")
            .arg("rawvideo")
            .arg(&temporary)
            .stdin(Stdio::null())
            .stdout(Stdio::null())
            .stderr(Stdio::null());
        let result = run_status_result(command, self.media_config.timeout);
        if let Err(code) = result {
            let _ = fs::remove_file(&temporary);
            return Err(code);
        }

        let frame_bytes = frame_bytes(&self.sampling_config)?;
        let maximum_bytes = frame_bytes
            .checked_mul(self.sampling_config.max_probe_frames)
            .ok_or("SAMPLING_OUTPUT_TOO_LARGE")?;
        let metadata = match fs::metadata(&temporary) {
            Ok(metadata) => metadata,
            Err(_) => {
                let _ = fs::remove_file(&temporary);
                return Err("SAMPLING_OUTPUT_UNAVAILABLE");
            }
        };
        let output_length =
            usize::try_from(metadata.len()).map_err(|_| "SAMPLING_OUTPUT_TOO_LARGE")?;
        if output_length == 0 || output_length > maximum_bytes || output_length % frame_bytes != 0 {
            let _ = fs::remove_file(&temporary);
            return Err("SAMPLING_OUTPUT_INVALID");
        }
        let bytes = fs::read(&temporary).map_err(|_| "SAMPLING_OUTPUT_UNAVAILABLE");
        let _ = fs::remove_file(&temporary);
        let bytes = bytes?;
        let frames = bytes
            .chunks_exact(frame_bytes)
            .enumerate()
            .map(|(index, pixels)| RgbProbeFrame {
                timestamp_us: u64::try_from(index)
                    .unwrap_or(u64::MAX)
                    .saturating_mul(self.sampling_config.probe_interval_us),
                pixels: pixels.to_vec(),
            })
            .collect::<Vec<_>>();
        if frames.is_empty() {
            return Err("SAMPLING_NO_FRAMES");
        }
        Ok(frames)
    }

    fn render_contact_sheet(
        &self,
        key: &str,
        probe_frames: &[RgbProbeFrame],
        contact_frames: &[ContactSheetFrame],
    ) -> Result<ContactSheetRender, &'static str> {
        let cache_root = self.cache_root();
        let ppm_temporary = cache_root.join(format!(
            "{key}.{}-{}.tmp.ppm",
            std::process::id(),
            unique_nonce()
        ));
        let webp_temporary = cache_root.join(format!(
            "{key}.{}-{}.tmp.webp",
            std::process::id(),
            unique_nonce()
        ));
        let output = cache_root.join(format!("{key}.webp"));
        let dimensions = write_contact_sheet_ppm(
            &ppm_temporary,
            probe_frames,
            contact_frames,
            &self.sampling_config,
        );
        let (sheet_width, sheet_height) = match dimensions {
            Ok(dimensions) => dimensions,
            Err(code) => {
                let _ = fs::remove_file(&ppm_temporary);
                let _ = fs::remove_file(&webp_temporary);
                return Err(code);
            }
        };
        let filter = contact_frames
            .iter()
            .enumerate()
            .map(|(index, frame)| {
                let column =
                    u32::try_from(index).unwrap_or(u32::MAX) % self.sampling_config.sheet_columns;
                let row =
                    u32::try_from(index).unwrap_or(u32::MAX) / self.sampling_config.sheet_columns;
                let x = column
                    .checked_mul(self.sampling_config.frame_width)
                    .and_then(|value| value.checked_add(6))
                    .expect("validated contact sheet dimensions");
                let y = row
                    .checked_mul(
                        self.sampling_config
                            .frame_height
                            .checked_add(self.sampling_config.label_height)
                            .expect("validated contact sheet dimensions"),
                    )
                    .and_then(|value| value.checked_add(self.sampling_config.frame_height))
                    .and_then(|value| value.checked_add(4))
                    .expect("validated contact sheet dimensions");
                let label = format!("{} {}", frame.frame_id, frame.timecode).replace(':', "\\:");
                format!("drawtext=text='{label}':x={x}:y={y}:fontcolor=white:fontsize=14")
            })
            .collect::<Vec<_>>()
            .join(",");
        let mut command = Command::new(&self.media_config.ffmpeg_program);
        command
            .arg("-v")
            .arg("error")
            .arg("-nostdin")
            .arg("-y")
            .arg("-i")
            .arg(&ppm_temporary)
            .arg("-vf")
            .arg(filter)
            .arg("-frames:v")
            .arg("1")
            .arg("-c:v")
            .arg("libwebp")
            .arg("-lossless")
            .arg("1")
            .arg(&webp_temporary)
            .stdin(Stdio::null())
            .stdout(Stdio::null())
            .stderr(Stdio::null());
        let render_result = run_status_result(command, self.media_config.timeout)
            .and_then(|()| validate_contact_sheet_file(&webp_temporary));
        let _ = fs::remove_file(&ppm_temporary);
        if let Err(code) = render_result {
            let _ = fs::remove_file(&webp_temporary);
            return Err(match code {
                "MEDIA_TOOL_UNAVAILABLE" | "MEDIA_TOOL_TIMEOUT" => code,
                _ => "CONTACT_SHEET_RENDER_FAILED",
            });
        }
        if fs::rename(&webp_temporary, &output).is_err()
            && validate_contact_sheet_file(&output).is_err()
        {
            let _ = fs::remove_file(&webp_temporary);
            return Err("SAMPLING_CACHE_UNAVAILABLE");
        }
        let _ = fs::remove_file(&webp_temporary);
        let bytes = fs::read(&output).map_err(|_| "CONTACT_SHEET_UNAVAILABLE")?;
        Ok(ContactSheetRender {
            width: sheet_width,
            height: sheet_height,
            sha256: sha256_hex(&bytes),
        })
    }

    fn read_cached_record(&self, key: &str) -> Option<(CachedSamplingRecord, Vec<u8>)> {
        if !valid_cache_key(key) {
            return None;
        }
        let cache_root = self.cache_root();
        let record = CachedSamplingRecord::parse(
            &fs::read_to_string(cache_root.join(format!("{key}.manifest"))).ok()?,
        )?;
        if record.contact_sheet_key != key {
            return None;
        }
        if record.pipeline_version != SAMPLING_PIPELINE_VERSION
            || record.profile != self.sampling_config.profile
            || record.probe_interval_us != self.sampling_config.probe_interval_us
            || record.frame_width != self.sampling_config.frame_width
            || record.frame_height != self.sampling_config.frame_height
        {
            return None;
        }
        let (_, expected_sheet_width, expected_sheet_height, _) =
            contact_sheet_dimensions(&self.sampling_config).ok()?;
        if record.contact_sheet_width != expected_sheet_width
            || record.contact_sheet_height != expected_sheet_height
        {
            return None;
        }
        let sheet = cache_root.join(format!("{key}.webp"));
        validate_contact_sheet_file(&sheet).ok()?;
        let bytes = fs::read(sheet).ok()?;
        if sha256_hex(&bytes) != record.contact_sheet_sha256 {
            return None;
        }
        Some((record, bytes))
    }

    fn write_cached_record(
        &self,
        key: &str,
        record: &CachedSamplingRecord,
    ) -> Result<(), &'static str> {
        let cache_root = self.cache_root();
        let target = cache_root.join(format!("{key}.manifest"));
        let temporary = cache_root.join(format!(
            "{key}.{}-{}.tmp.manifest",
            std::process::id(),
            unique_nonce()
        ));
        let encoded = record.encode();
        if fs::write(&temporary, &encoded).is_err() {
            let _ = fs::remove_file(&temporary);
            return Err("SAMPLING_CACHE_UNAVAILABLE");
        }
        if fs::rename(&temporary, &target).is_err() {
            let _ = fs::remove_file(&temporary);
            if fs::read_to_string(&target).ok().as_deref() != Some(encoded.as_str()) {
                return Err("SAMPLING_CACHE_UNAVAILABLE");
            }
        }
        Ok(())
    }
}

pub fn read_cached_contact_sheet(
    media_cache_root: &Path,
    contact_sheet_key: &str,
) -> Result<Vec<u8>, &'static str> {
    if !valid_cache_key(contact_sheet_key) {
        return Err("CONTACT_SHEET_KEY_INVALID");
    }
    let path = media_cache_root
        .join(CACHE_NAMESPACE)
        .join(format!("{contact_sheet_key}.webp"));
    validate_contact_sheet_file(&path)?;
    fs::read(path).map_err(|_| "CONTACT_SHEET_UNAVAILABLE")
}

pub fn sampling_cache_key(
    asset_id: &AssetId,
    source_id: &AssetSourceId,
    source_relative_path: &str,
    source_file_size_bytes: u64,
    source_modified_unix_ms: u64,
    config: &AdaptiveSamplingConfig,
) -> String {
    let mut digest = Sha256::new();
    digest.update(SAMPLING_PIPELINE_VERSION.as_bytes());
    digest.update([0]);
    digest.update(asset_id.as_str().as_bytes());
    digest.update([0]);
    digest.update(source_id.as_str().as_bytes());
    digest.update([0]);
    digest.update(source_relative_path.as_bytes());
    digest.update([0]);
    digest.update(source_file_size_bytes.to_le_bytes());
    digest.update(source_modified_unix_ms.to_le_bytes());
    config.update_digest(&mut digest);
    hex_bytes(&digest.finalize())
}

fn validate_authorized_video_source(
    authorized_root: &Path,
    source_relative_path: &str,
    absolute_path: &Path,
    source_file_size_bytes: u64,
    source_modified_unix_ms: u64,
) -> Result<(), &'static str> {
    let root_metadata =
        fs::symlink_metadata(authorized_root).map_err(|_| "SAMPLING_SOURCE_UNAVAILABLE")?;
    if root_metadata.file_type().is_symlink() || !root_metadata.is_dir() {
        return Err("SAMPLING_SOURCE_UNAUTHORIZED");
    }
    let source_metadata =
        fs::symlink_metadata(absolute_path).map_err(|_| "SAMPLING_SOURCE_UNAVAILABLE")?;
    if source_metadata.file_type().is_symlink() || !source_metadata.is_file() {
        return Err("SAMPLING_SOURCE_UNAUTHORIZED");
    }
    let canonical_root =
        fs::canonicalize(authorized_root).map_err(|_| "SAMPLING_SOURCE_UNAVAILABLE")?;
    let canonical_source =
        fs::canonicalize(absolute_path).map_err(|_| "SAMPLING_SOURCE_UNAVAILABLE")?;
    if !canonical_source.starts_with(&canonical_root) {
        return Err("SAMPLING_SOURCE_UNAUTHORIZED");
    }
    let relative_path = Path::new(source_relative_path);
    if relative_path.is_absolute()
        || relative_path.components().any(|component| {
            matches!(
                component,
                Component::ParentDir | Component::RootDir | Component::Prefix(_)
            )
        })
    {
        return Err("SAMPLING_SOURCE_UNAUTHORIZED");
    }
    let expected_source = fs::canonicalize(canonical_root.join(relative_path))
        .map_err(|_| "SAMPLING_SOURCE_UNAVAILABLE")?;
    if expected_source != canonical_source {
        return Err("SAMPLING_SOURCE_UNAUTHORIZED");
    }
    let actual_modified_unix_ms = source_metadata
        .modified()
        .ok()
        .and_then(|modified| modified.duration_since(UNIX_EPOCH).ok())
        .and_then(|duration| u64::try_from(duration.as_millis()).ok())
        .ok_or("SAMPLING_SOURCE_FACTS_UNAVAILABLE")?;
    if source_metadata.len() != source_file_size_bytes
        || actual_modified_unix_ms != source_modified_unix_ms
    {
        return Err("SAMPLING_SOURCE_FACTS_MISMATCH");
    }
    Ok(())
}

#[derive(Clone, Debug)]
struct RgbProbeFrame {
    timestamp_us: u64,
    pixels: Vec<u8>,
}

#[derive(Clone, Copy)]
struct SamplingThresholds {
    watch_ppm: u32,
    active_ppm: u32,
    burst_ppm: u32,
    settle_ppm: u32,
}

impl SamplingThresholds {
    const fn new(watch_ppm: u32, active_ppm: u32, burst_ppm: u32, settle_ppm: u32) -> Self {
        Self {
            watch_ppm,
            active_ppm,
            burst_ppm,
            settle_ppm,
        }
    }
}

struct SamplingAnalysis {
    mode: SamplingRunMode,
    frames: Vec<FrameEvidence>,
    transitions: Vec<StateTransition>,
    degradation_flags: BTreeSet<String>,
}

fn analyze_probe_frames(
    frames: &[RgbProbeFrame],
    config: &AdaptiveSamplingConfig,
) -> Result<SamplingAnalysis, &'static str> {
    let expected_frame_bytes = frame_bytes(config)?;
    if frames.is_empty()
        || frames
            .iter()
            .any(|frame| frame.pixels.len() != expected_frame_bytes)
    {
        return Err("SAMPLING_FRAME_INVALID");
    }
    let mut degradation_flags = [
        GLOBAL_MOTION_UNAVAILABLE,
        RESIDUAL_FLOW_UNAVAILABLE,
        OCR_UNAVAILABLE,
        PERSON_UNAVAILABLE,
        EMBEDDING_UNAVAILABLE,
    ]
    .into_iter()
    .map(str::to_owned)
    .collect::<BTreeSet<_>>();
    if !config.change_detection_available {
        degradation_flags.insert(FIXED_TIME_SAMPLING.to_owned());
        return Ok(analyze_fixed_time(frames, config, degradation_flags));
    }

    let thresholds = config.profile.thresholds();
    let mut evidence = Vec::with_capacity(frames.len());
    let mut transitions = Vec::new();
    let mut current_state = SamplingState::Static;
    let mut last_retained_index = 0_usize;
    let mut stable_probes = 0_usize;

    for (index, frame) in frames.iter().enumerate() {
        let probe_id = format!("P{:03}", index + 1);
        if index == 0 {
            evidence.push(FrameEvidence {
                probe_id,
                probe_index: index,
                timestamp_us: frame.timestamp_us,
                state: current_state,
                instant_histogram_ppm: 0,
                instant_ssim_loss_ppm: 0,
                cumulative_histogram_ppm: 0,
                cumulative_ssim_loss_ppm: 0,
                change_score_ppm: 0,
                retained: true,
                retention_reason: "FIRST_FRAME".to_owned(),
            });
            continue;
        }
        let previous = &frames[index - 1].pixels;
        let retained = &frames[last_retained_index].pixels;
        let current = &frame.pixels;
        let instant_histogram_ppm = histogram_distance_ppm(previous, current);
        let instant_ssim_loss_ppm = ssim_loss_ppm(previous, current);
        let cumulative_histogram_ppm = histogram_distance_ppm(retained, current);
        let cumulative_ssim_loss_ppm = ssim_loss_ppm(retained, current);
        let change_score_ppm = instant_histogram_ppm
            .max(instant_ssim_loss_ppm)
            .max(cumulative_histogram_ppm)
            .max(cumulative_ssim_loss_ppm);

        if change_score_ppm <= thresholds.settle_ppm {
            stable_probes = stable_probes.saturating_add(1);
        } else {
            stable_probes = 0;
        }
        let next_state = next_state(current_state, change_score_ppm, stable_probes, thresholds);
        let transitioned = next_state != current_state;
        if transitioned {
            transitions.push(StateTransition {
                probe_id: probe_id.clone(),
                timestamp_us: frame.timestamp_us,
                from: current_state,
                to: next_state,
                trigger_score_ppm: change_score_ppm,
                threshold_ppm: transition_threshold(current_state, next_state, thresholds),
                sample_rate_millihz: config.sample_rate_millihz(),
                pipeline_version: SAMPLING_PIPELINE_VERSION.to_owned(),
            });
            current_state = next_state;
        }
        let since_retained = index.saturating_sub(last_retained_index);
        let (retain, retention_reason) = retention_decision(
            current_state,
            transitioned,
            since_retained,
            change_score_ppm,
            thresholds,
        );
        if retain {
            last_retained_index = index;
        }
        evidence.push(FrameEvidence {
            probe_id,
            probe_index: index,
            timestamp_us: frame.timestamp_us,
            state: current_state,
            instant_histogram_ppm,
            instant_ssim_loss_ppm,
            cumulative_histogram_ppm,
            cumulative_ssim_loss_ppm,
            change_score_ppm,
            retained: retain,
            retention_reason: retention_reason.to_owned(),
        });
    }

    Ok(SamplingAnalysis {
        mode: SamplingRunMode::Adaptive,
        frames: evidence,
        transitions,
        degradation_flags,
    })
}

fn analyze_fixed_time(
    frames: &[RgbProbeFrame],
    config: &AdaptiveSamplingConfig,
    degradation_flags: BTreeSet<String>,
) -> SamplingAnalysis {
    let capacity = config.contact_capacity().max(1);
    let stride = frames.len().div_ceil(capacity).max(1);
    let evidence = frames
        .iter()
        .enumerate()
        .map(|(index, frame)| {
            let retained = index == 0 || index + 1 == frames.len() || index % stride == 0;
            FrameEvidence {
                probe_id: format!("P{:03}", index + 1),
                probe_index: index,
                timestamp_us: frame.timestamp_us,
                state: SamplingState::Static,
                instant_histogram_ppm: 0,
                instant_ssim_loss_ppm: 0,
                cumulative_histogram_ppm: 0,
                cumulative_ssim_loss_ppm: 0,
                change_score_ppm: 0,
                retained,
                retention_reason: if retained {
                    "FIXED_INTERVAL".to_owned()
                } else {
                    "NOT_RETAINED".to_owned()
                },
            }
        })
        .collect();
    SamplingAnalysis {
        mode: SamplingRunMode::FixedTime,
        frames: evidence,
        transitions: Vec::new(),
        degradation_flags,
    }
}

fn next_state(
    current: SamplingState,
    score_ppm: u32,
    stable_probes: usize,
    thresholds: SamplingThresholds,
) -> SamplingState {
    match current {
        SamplingState::Static => {
            if score_ppm >= thresholds.watch_ppm {
                SamplingState::Watch
            } else {
                SamplingState::Static
            }
        }
        SamplingState::Watch => {
            if score_ppm >= thresholds.active_ppm {
                SamplingState::Active
            } else if stable_probes >= 2 {
                SamplingState::Static
            } else {
                SamplingState::Watch
            }
        }
        SamplingState::Active => {
            if score_ppm >= thresholds.burst_ppm {
                SamplingState::Burst
            } else if score_ppm < thresholds.watch_ppm {
                SamplingState::Cooldown
            } else {
                SamplingState::Active
            }
        }
        SamplingState::Burst => {
            if score_ppm < thresholds.active_ppm {
                SamplingState::Cooldown
            } else {
                SamplingState::Burst
            }
        }
        SamplingState::Cooldown => {
            if score_ppm >= thresholds.active_ppm {
                SamplingState::Active
            } else if score_ppm >= thresholds.watch_ppm {
                SamplingState::Watch
            } else if stable_probes >= 2 {
                SamplingState::Static
            } else {
                SamplingState::Cooldown
            }
        }
    }
}

fn transition_threshold(
    from: SamplingState,
    to: SamplingState,
    thresholds: SamplingThresholds,
) -> u32 {
    match (from, to) {
        (SamplingState::Static, SamplingState::Watch)
        | (SamplingState::Cooldown, SamplingState::Watch) => thresholds.watch_ppm,
        (SamplingState::Watch, SamplingState::Active)
        | (SamplingState::Cooldown, SamplingState::Active) => thresholds.active_ppm,
        (SamplingState::Active, SamplingState::Burst) => thresholds.burst_ppm,
        (SamplingState::Active, SamplingState::Cooldown) => thresholds.watch_ppm,
        (SamplingState::Burst, SamplingState::Cooldown) => thresholds.active_ppm,
        _ => thresholds.settle_ppm,
    }
}

fn retention_decision(
    state: SamplingState,
    transitioned: bool,
    since_retained: usize,
    score_ppm: u32,
    thresholds: SamplingThresholds,
) -> (bool, &'static str) {
    if transitioned {
        return (true, "STATE_TRANSITION");
    }
    match state {
        SamplingState::Burst => (true, "BURST_DENSITY"),
        SamplingState::Active if since_retained >= 2 => (true, "ACTIVE_CADENCE"),
        SamplingState::Watch if since_retained >= 3 && score_ppm >= thresholds.watch_ppm => {
            (true, "WATCH_ACCUMULATION")
        }
        SamplingState::Cooldown if since_retained >= 4 => (true, "COOLDOWN_CADENCE"),
        SamplingState::Static if since_retained >= 16 => (true, "STATIC_REPRESENTATIVE"),
        _ => (false, "NOT_RETAINED"),
    }
}

fn histogram_distance_ppm(left: &[u8], right: &[u8]) -> u32 {
    let left_histogram = luminance_histogram(left);
    let right_histogram = luminance_histogram(right);
    let difference = left_histogram
        .iter()
        .zip(right_histogram)
        .map(|(left, right)| left.abs_diff(right))
        .sum::<u64>();
    let pixels = u64::try_from(left.len() / 3).unwrap_or(u64::MAX).max(1);
    u32::try_from(difference.saturating_mul(u64::from(SCORE_SCALE)) / pixels.saturating_mul(2))
        .unwrap_or(SCORE_SCALE)
        .min(SCORE_SCALE)
}

fn luminance_histogram(pixels: &[u8]) -> [u64; HISTOGRAM_BINS] {
    let mut histogram = [0_u64; HISTOGRAM_BINS];
    for rgb in pixels.chunks_exact(3) {
        let luminance =
            (u32::from(rgb[0]) * 77 + u32::from(rgb[1]) * 150 + u32::from(rgb[2]) * 29) >> 8;
        let bin = usize::try_from(luminance / 16).unwrap_or(HISTOGRAM_BINS - 1);
        histogram[bin.min(HISTOGRAM_BINS - 1)] += 1;
    }
    histogram
}

fn ssim_loss_ppm(left: &[u8], right: &[u8]) -> u32 {
    let count = left.len() / 3;
    if count == 0 || count != right.len() / 3 {
        return SCORE_SCALE;
    }
    let mut sum_left = 0_f64;
    let mut sum_right = 0_f64;
    let mut luminance_pairs = Vec::with_capacity(count);
    for (left_rgb, right_rgb) in left.chunks_exact(3).zip(right.chunks_exact(3)) {
        let left_luma = rgb_luminance(left_rgb);
        let right_luma = rgb_luminance(right_rgb);
        sum_left += left_luma;
        sum_right += right_luma;
        luminance_pairs.push((left_luma, right_luma));
    }
    let count_f64 = count as f64;
    let mean_left = sum_left / count_f64;
    let mean_right = sum_right / count_f64;
    let mut variance_left = 0_f64;
    let mut variance_right = 0_f64;
    let mut covariance = 0_f64;
    for (left_luma, right_luma) in luminance_pairs {
        let left_delta = left_luma - mean_left;
        let right_delta = right_luma - mean_right;
        variance_left += left_delta * left_delta;
        variance_right += right_delta * right_delta;
        covariance += left_delta * right_delta;
    }
    let divisor = (count_f64 - 1.0).max(1.0);
    variance_left /= divisor;
    variance_right /= divisor;
    covariance /= divisor;
    let c1 = (0.01_f64 * 255.0).powi(2);
    let c2 = (0.03_f64 * 255.0).powi(2);
    let numerator = (2.0 * mean_left * mean_right + c1) * (2.0 * covariance + c2);
    let denominator =
        (mean_left.powi(2) + mean_right.powi(2) + c1) * (variance_left + variance_right + c2);
    let similarity = if denominator <= f64::EPSILON {
        1.0
    } else {
        (numerator / denominator).clamp(-1.0, 1.0)
    };
    ((1.0 - similarity).clamp(0.0, 1.0) * f64::from(SCORE_SCALE)).round() as u32
}

fn rgb_luminance(rgb: &[u8]) -> f64 {
    (f64::from(rgb[0]) * 77.0 + f64::from(rgb[1]) * 150.0 + f64::from(rgb[2]) * 29.0) / 256.0
}

fn select_contact_frames(frames: &[FrameEvidence], capacity: usize) -> Vec<usize> {
    if frames.is_empty() || capacity == 0 {
        return Vec::new();
    }
    let target = capacity.min(frames.len());
    let mut selected = frames
        .iter()
        .filter(|frame| frame.retained)
        .map(|frame| frame.probe_index)
        .collect::<BTreeSet<_>>();
    selected.insert(0);
    selected.insert(frames.len() - 1);
    for index in evenly_spaced_indices(frames.len(), target) {
        selected.insert(index);
    }
    let mut selected = selected.into_iter().collect::<Vec<_>>();
    if selected.len() > target {
        let positions = evenly_spaced_indices(selected.len(), target);
        selected = positions
            .into_iter()
            .map(|position| selected[position])
            .collect();
    }
    if selected.len() < target {
        for index in 0..frames.len() {
            if !selected.contains(&index) {
                selected.push(index);
                if selected.len() == target {
                    break;
                }
            }
        }
        selected.sort_unstable();
    }
    selected
}

fn evenly_spaced_indices(length: usize, count: usize) -> Vec<usize> {
    if length == 0 || count == 0 {
        return Vec::new();
    }
    if count == 1 {
        return vec![0];
    }
    (0..count)
        .map(|slot| slot.saturating_mul(length - 1) / (count - 1))
        .collect()
}

fn build_contact_frame_mapping(
    frames: &[FrameEvidence],
    selected_indices: &[usize],
) -> Vec<ContactSheetFrame> {
    selected_indices
        .iter()
        .enumerate()
        .filter_map(|(sheet_index, probe_index)| {
            frames.get(*probe_index).map(|frame| ContactSheetFrame {
                frame_id: format!("F{:02}", sheet_index + 1),
                probe_id: frame.probe_id.clone(),
                probe_index: *probe_index,
                timestamp_us: frame.timestamp_us,
                timecode: format_timecode(frame.timestamp_us),
            })
        })
        .collect()
}

fn write_contact_sheet_ppm(
    path: &Path,
    probe_frames: &[RgbProbeFrame],
    contact_frames: &[ContactSheetFrame],
    config: &AdaptiveSamplingConfig,
) -> Result<(u32, u32), &'static str> {
    let (cell_height, sheet_width, sheet_height, sheet_bytes) = contact_sheet_dimensions(config)?;
    let mut pixels = vec![0_u8; sheet_bytes];
    let frame_width =
        usize::try_from(config.frame_width).map_err(|_| "CONTACT_SHEET_DIMENSIONS_INVALID")?;
    let frame_height =
        usize::try_from(config.frame_height).map_err(|_| "CONTACT_SHEET_DIMENSIONS_INVALID")?;
    let sheet_width_usize =
        usize::try_from(sheet_width).map_err(|_| "CONTACT_SHEET_DIMENSIONS_INVALID")?;
    let cell_height_usize =
        usize::try_from(cell_height).map_err(|_| "CONTACT_SHEET_DIMENSIONS_INVALID")?;
    let columns =
        usize::try_from(config.sheet_columns).map_err(|_| "CONTACT_SHEET_DIMENSIONS_INVALID")?;
    for (sheet_index, contact_frame) in contact_frames.iter().enumerate() {
        let source = probe_frames
            .get(contact_frame.probe_index)
            .ok_or("CONTACT_SHEET_FRAME_INVALID")?;
        if source.pixels.len() != frame_width * frame_height * 3 {
            return Err("CONTACT_SHEET_FRAME_INVALID");
        }
        let column = sheet_index % columns;
        let row = sheet_index / columns;
        for source_row in 0..frame_height {
            let source_start = source_row * frame_width * 3;
            let destination_row = row * cell_height_usize + source_row;
            let destination_start =
                (destination_row * sheet_width_usize + column * frame_width) * 3;
            let length = frame_width * 3;
            pixels[destination_start..destination_start + length]
                .copy_from_slice(&source.pixels[source_start..source_start + length]);
        }
    }
    let mut ppm = format!("P6\n{sheet_width} {sheet_height}\n255\n").into_bytes();
    ppm.extend_from_slice(&pixels);
    fs::write(path, ppm).map_err(|_| "CONTACT_SHEET_CACHE_UNAVAILABLE")?;
    Ok((sheet_width, sheet_height))
}

fn contact_sheet_dimensions(
    config: &AdaptiveSamplingConfig,
) -> Result<(u32, u32, u32, usize), &'static str> {
    let cell_height = config
        .frame_height
        .checked_add(config.label_height)
        .ok_or("CONTACT_SHEET_DIMENSIONS_INVALID")?;
    let sheet_width = config
        .frame_width
        .checked_mul(config.sheet_columns)
        .ok_or("CONTACT_SHEET_DIMENSIONS_INVALID")?;
    let sheet_height = cell_height
        .checked_mul(config.sheet_rows)
        .ok_or("CONTACT_SHEET_DIMENSIONS_INVALID")?;
    let sheet_bytes = usize::try_from(sheet_width)
        .ok()
        .and_then(|width| {
            usize::try_from(sheet_height)
                .ok()
                .and_then(|height| width.checked_mul(height))
        })
        .and_then(|pixels| pixels.checked_mul(3))
        .filter(|bytes| *bytes <= MAX_CONTACT_SHEET_PPM_BYTES)
        .ok_or("CONTACT_SHEET_DIMENSIONS_INVALID")?;
    Ok((cell_height, sheet_width, sheet_height, sheet_bytes))
}

fn format_timecode(timestamp_us: u64) -> String {
    let total_ms = timestamp_us / 1_000;
    let hours = total_ms / 3_600_000;
    let minutes = total_ms % 3_600_000 / 60_000;
    let seconds = total_ms % 60_000 / 1_000;
    let milliseconds = total_ms % 1_000;
    format!("{hours:02}:{minutes:02}:{seconds:02}.{milliseconds:03}")
}

fn frame_bytes(config: &AdaptiveSamplingConfig) -> Result<usize, &'static str> {
    usize::try_from(config.frame_width)
        .ok()
        .and_then(|width| {
            usize::try_from(config.frame_height)
                .ok()
                .and_then(|height| width.checked_mul(height))
        })
        .and_then(|pixels| pixels.checked_mul(3))
        .ok_or("SAMPLING_CONFIG_INVALID")
}

fn validate_contact_sheet_file(path: &Path) -> Result<(), &'static str> {
    let metadata = fs::metadata(path).map_err(|_| "CONTACT_SHEET_UNAVAILABLE")?;
    let length = usize::try_from(metadata.len()).map_err(|_| "CONTACT_SHEET_INVALID")?;
    if !(12..=MAX_CONTACT_SHEET_BYTES).contains(&length) {
        return Err("CONTACT_SHEET_INVALID");
    }
    let mut header = [0_u8; 12];
    fs::File::open(path)
        .and_then(|mut file| file.read_exact(&mut header))
        .map_err(|_| "CONTACT_SHEET_INVALID")?;
    if &header[0..4] != b"RIFF" || &header[8..12] != b"WEBP" {
        return Err("CONTACT_SHEET_INVALID");
    }
    Ok(())
}

fn valid_cache_key(value: &str) -> bool {
    value.len() == 64
        && value
            .bytes()
            .all(|byte| byte.is_ascii_digit() || (b'a'..=b'f').contains(&byte))
}

fn unique_nonce() -> u128 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|duration| duration.as_nanos())
        .unwrap_or_default()
}

fn sha256_hex(bytes: &[u8]) -> String {
    hex_bytes(&Sha256::digest(bytes))
}

fn hex_bytes(bytes: &[u8]) -> String {
    let mut output = String::with_capacity(bytes.len() * 2);
    for byte in bytes {
        use std::fmt::Write;
        write!(&mut output, "{byte:02x}").expect("writing to String cannot fail");
    }
    output
}

struct ContactSheetRender {
    width: u32,
    height: u32,
    sha256: String,
}

#[derive(Clone)]
struct CachedSamplingRecord {
    duration_us: u64,
    pipeline_version: String,
    profile: SamplingProfile,
    mode: SamplingRunMode,
    probe_interval_us: u64,
    frame_width: u32,
    frame_height: u32,
    frames: Vec<FrameEvidence>,
    transitions: Vec<StateTransition>,
    contact_sheet_frames: Vec<ContactSheetFrame>,
    contact_sheet_key: String,
    contact_sheet_sha256: String,
    contact_sheet_width: u32,
    contact_sheet_height: u32,
    degradation_flags: Vec<String>,
}

impl CachedSamplingRecord {
    fn into_manifest(
        self,
        asset_id: &AssetId,
        source_id: &AssetSourceId,
        source_relative_path: &str,
        source_file_size_bytes: u64,
        source_modified_unix_ms: u64,
        cache_hit: bool,
    ) -> SamplingManifest {
        SamplingManifest {
            sampling_run_id: format!("sampling-{}", self.contact_sheet_key),
            cache_key: self.contact_sheet_key.clone(),
            asset_id: asset_id.as_str().to_owned(),
            source_id: source_id.as_str().to_owned(),
            source_relative_path: source_relative_path.to_owned(),
            source_file_size_bytes,
            source_modified_unix_ms,
            duration_us: self.duration_us,
            pipeline_version: self.pipeline_version,
            profile: self.profile,
            mode: self.mode,
            probe_interval_us: self.probe_interval_us,
            frame_width: self.frame_width,
            frame_height: self.frame_height,
            frames: self.frames,
            transitions: self.transitions,
            contact_sheet_frames: self.contact_sheet_frames,
            contact_sheet_key: self.contact_sheet_key,
            contact_sheet_sha256: self.contact_sheet_sha256,
            contact_sheet_width: self.contact_sheet_width,
            contact_sheet_height: self.contact_sheet_height,
            degradation_flags: self.degradation_flags,
            cache_hit,
        }
    }

    fn encode(&self) -> String {
        let mut output = String::new();
        push_field(&mut output, "schema", "1");
        push_field(&mut output, "duration_us", &self.duration_us.to_string());
        push_field(&mut output, "pipeline_version", &self.pipeline_version);
        push_field(&mut output, "profile", self.profile.code());
        push_field(&mut output, "mode", self.mode.code());
        push_field(
            &mut output,
            "probe_interval_us",
            &self.probe_interval_us.to_string(),
        );
        push_field(&mut output, "frame_width", &self.frame_width.to_string());
        push_field(&mut output, "frame_height", &self.frame_height.to_string());
        push_field(&mut output, "contact_sheet_key", &self.contact_sheet_key);
        push_field(
            &mut output,
            "contact_sheet_sha256",
            &self.contact_sheet_sha256,
        );
        push_field(
            &mut output,
            "contact_sheet_width",
            &self.contact_sheet_width.to_string(),
        );
        push_field(
            &mut output,
            "contact_sheet_height",
            &self.contact_sheet_height.to_string(),
        );
        push_field(
            &mut output,
            "degradation_flags",
            &self.degradation_flags.join(","),
        );
        for frame in &self.frames {
            output.push_str(&format!(
                "frame={}|{}|{}|{}|{}|{}|{}|{}|{}|{}|{}\n",
                frame.probe_id,
                frame.probe_index,
                frame.timestamp_us,
                frame.state.code(),
                frame.instant_histogram_ppm,
                frame.instant_ssim_loss_ppm,
                frame.cumulative_histogram_ppm,
                frame.cumulative_ssim_loss_ppm,
                frame.change_score_ppm,
                u8::from(frame.retained),
                frame.retention_reason,
            ));
        }
        for transition in &self.transitions {
            output.push_str(&format!(
                "transition={}|{}|{}|{}|{}|{}|{}|{}\n",
                transition.probe_id,
                transition.timestamp_us,
                transition.from.code(),
                transition.to.code(),
                transition.trigger_score_ppm,
                transition.threshold_ppm,
                transition.sample_rate_millihz,
                transition.pipeline_version,
            ));
        }
        for frame in &self.contact_sheet_frames {
            output.push_str(&format!(
                "contact={}|{}|{}|{}|{}\n",
                frame.frame_id,
                frame.probe_id,
                frame.probe_index,
                frame.timestamp_us,
                frame.timecode,
            ));
        }
        output
    }

    fn parse(text: &str) -> Option<Self> {
        let fields = text
            .lines()
            .filter_map(|line| line.split_once('='))
            .filter(|(key, _)| *key != "frame" && *key != "transition" && *key != "contact")
            .collect::<std::collections::HashMap<_, _>>();
        if fields.get("schema").copied()? != "1" {
            return None;
        }
        let frames = text
            .lines()
            .filter_map(|line| line.strip_prefix("frame="))
            .map(parse_frame)
            .collect::<Option<Vec<_>>>()?;
        let transitions = text
            .lines()
            .filter_map(|line| line.strip_prefix("transition="))
            .map(parse_transition)
            .collect::<Option<Vec<_>>>()?;
        let contact_sheet_frames = text
            .lines()
            .filter_map(|line| line.strip_prefix("contact="))
            .map(parse_contact_frame)
            .collect::<Option<Vec<_>>>()?;
        let contact_sheet_key = fields.get("contact_sheet_key").copied()?.to_owned();
        let contact_sheet_sha256 = fields.get("contact_sheet_sha256").copied()?.to_owned();
        if !valid_cache_key(&contact_sheet_key) || !valid_cache_key(&contact_sheet_sha256) {
            return None;
        }
        Some(Self {
            duration_us: fields.get("duration_us").copied()?.parse().ok()?,
            pipeline_version: fields.get("pipeline_version").copied()?.to_owned(),
            profile: SamplingProfile::parse(fields.get("profile").copied()?)?,
            mode: SamplingRunMode::parse(fields.get("mode").copied()?)?,
            probe_interval_us: fields.get("probe_interval_us").copied()?.parse().ok()?,
            frame_width: fields.get("frame_width").copied()?.parse().ok()?,
            frame_height: fields.get("frame_height").copied()?.parse().ok()?,
            frames,
            transitions,
            contact_sheet_frames,
            contact_sheet_key,
            contact_sheet_sha256,
            contact_sheet_width: fields.get("contact_sheet_width").copied()?.parse().ok()?,
            contact_sheet_height: fields.get("contact_sheet_height").copied()?.parse().ok()?,
            degradation_flags: fields
                .get("degradation_flags")
                .copied()
                .unwrap_or_default()
                .split(',')
                .filter(|value| !value.is_empty())
                .map(str::to_owned)
                .collect(),
        })
    }
}

fn push_field(output: &mut String, key: &str, value: &str) {
    output.push_str(key);
    output.push('=');
    output.push_str(value);
    output.push('\n');
}

fn parse_frame(value: &str) -> Option<FrameEvidence> {
    let values = value.split('|').collect::<Vec<_>>();
    if values.len() != 11 {
        return None;
    }
    Some(FrameEvidence {
        probe_id: values[0].to_owned(),
        probe_index: values[1].parse().ok()?,
        timestamp_us: values[2].parse().ok()?,
        state: SamplingState::parse(values[3])?,
        instant_histogram_ppm: values[4].parse().ok()?,
        instant_ssim_loss_ppm: values[5].parse().ok()?,
        cumulative_histogram_ppm: values[6].parse().ok()?,
        cumulative_ssim_loss_ppm: values[7].parse().ok()?,
        change_score_ppm: values[8].parse().ok()?,
        retained: match values[9] {
            "0" => false,
            "1" => true,
            _ => return None,
        },
        retention_reason: values[10].to_owned(),
    })
}

fn parse_transition(value: &str) -> Option<StateTransition> {
    let values = value.split('|').collect::<Vec<_>>();
    if values.len() != 8 {
        return None;
    }
    Some(StateTransition {
        probe_id: values[0].to_owned(),
        timestamp_us: values[1].parse().ok()?,
        from: SamplingState::parse(values[2])?,
        to: SamplingState::parse(values[3])?,
        trigger_score_ppm: values[4].parse().ok()?,
        threshold_ppm: values[5].parse().ok()?,
        sample_rate_millihz: values[6].parse().ok()?,
        pipeline_version: values[7].to_owned(),
    })
}

fn parse_contact_frame(value: &str) -> Option<ContactSheetFrame> {
    let values = value.split('|').collect::<Vec<_>>();
    if values.len() != 5 {
        return None;
    }
    Some(ContactSheetFrame {
        frame_id: values[0].to_owned(),
        probe_id: values[1].to_owned(),
        probe_index: values[2].parse().ok()?,
        timestamp_us: values[3].parse().ok()?,
        timecode: values[4].to_owned(),
    })
}

#[cfg(test)]
mod tests {
    use super::{
        AdaptiveSamplingConfig, AdaptiveSamplingPipeline, AuthorizedVideoInput,
        CONTACT_SHEET_PARTIAL, FIXED_TIME_SAMPLING, RgbProbeFrame, SAMPLING_PIPELINE_VERSION,
        SamplingProfile, SamplingRunMode, SamplingState, SamplingThresholds, analyze_probe_frames,
        format_timecode, read_cached_contact_sheet, sampling_cache_key, select_contact_frames,
        transition_threshold,
    };
    use crate::MediaPipelineConfig;
    use shadowstudio_domain_kernel::{AssetId, AssetSourceId};
    use std::collections::BTreeSet;
    use std::fs;
    use std::path::PathBuf;
    use std::process::Command;
    use std::time::{Duration, SystemTime, UNIX_EPOCH};

    struct TemporaryDirectory(PathBuf);

    impl TemporaryDirectory {
        fn new(label: &str) -> Self {
            let nonce = SystemTime::now()
                .duration_since(UNIX_EPOCH)
                .expect("clock")
                .as_nanos();
            let path = std::env::temp_dir().join(format!(
                "shadowstudio-{label}-{}-{nonce}",
                std::process::id()
            ));
            fs::create_dir_all(&path).expect("create temporary directory");
            Self(path)
        }
    }

    impl Drop for TemporaryDirectory {
        fn drop(&mut self) {
            let _ = fs::remove_dir_all(&self.0);
        }
    }

    #[derive(Clone, Copy)]
    enum FixtureKind {
        TalkingHead,
        FastAction,
        PanZoom,
        ScreenRecording,
        Slides,
        BlackFrame,
        LowLight,
    }

    impl FixtureKind {
        fn profile(self) -> SamplingProfile {
            match self {
                Self::TalkingHead => SamplingProfile::TalkingHead,
                Self::FastAction => SamplingProfile::FastAction,
                Self::PanZoom => SamplingProfile::PanZoom,
                Self::ScreenRecording => SamplingProfile::ScreenRecording,
                Self::Slides => SamplingProfile::Slides,
                Self::BlackFrame => SamplingProfile::BlackFrame,
                Self::LowLight => SamplingProfile::LowLight,
            }
        }
    }

    #[test]
    fn s5_fixture_suite_is_deterministic_and_covers_all_states() {
        let fixtures = [
            FixtureKind::TalkingHead,
            FixtureKind::FastAction,
            FixtureKind::PanZoom,
            FixtureKind::ScreenRecording,
            FixtureKind::Slides,
            FixtureKind::BlackFrame,
            FixtureKind::LowLight,
        ];
        let mut observed_states = BTreeSet::new();
        for fixture in fixtures {
            let config = fixture_config(fixture.profile());
            let frames = fixture_frames(fixture, &config);
            let first = analyze_probe_frames(&frames, &config).expect("first analysis");
            let second = analyze_probe_frames(&frames, &config).expect("second analysis");
            assert_eq!(first.frames, second.frames);
            assert_eq!(first.transitions, second.transitions);
            assert!(first.frames.first().is_some_and(|frame| frame.retained));
            assert!(first.frames.iter().all(|frame| !frame.probe_id.is_empty()));
            for frame in first.frames {
                observed_states.insert(frame.state.code());
            }
        }
        assert_eq!(
            observed_states,
            ["ACTIVE", "BURST", "COOLDOWN", "STATIC", "WATCH"]
                .into_iter()
                .collect()
        );
    }

    #[test]
    fn every_transition_records_metrics_rate_and_pipeline_version() {
        let config = fixture_config(SamplingProfile::FastAction);
        let analysis =
            analyze_probe_frames(&fixture_frames(FixtureKind::FastAction, &config), &config)
                .expect("analysis");
        assert!(!analysis.transitions.is_empty());
        assert!(analysis.transitions.iter().all(|transition| {
            transition.trigger_score_ppm >= transition.threshold_ppm
                || transition.to == SamplingState::Cooldown
                || transition.to == SamplingState::Static
        }));
        assert!(analysis.transitions.iter().all(|transition| {
            transition.sample_rate_millihz == 2_000
                && transition.pipeline_version == SAMPLING_PIPELINE_VERSION
        }));
    }

    #[test]
    fn fixed_time_fallback_is_explicit_and_stable() {
        let mut config = fixture_config(SamplingProfile::Generic);
        config.change_detection_available = false;
        let frames = fixture_frames(FixtureKind::Slides, &config);
        let analysis = analyze_probe_frames(&frames, &config).expect("fixed analysis");
        assert_eq!(analysis.mode, SamplingRunMode::FixedTime);
        assert!(analysis.degradation_flags.contains(FIXED_TIME_SAMPLING));
        assert!(analysis.transitions.is_empty());
        let selected = select_contact_frames(&analysis.frames, 12);
        assert_eq!(selected.len(), 12);
        assert_eq!(selected, select_contact_frames(&analysis.frames, 12));
    }

    #[test]
    fn cache_key_binds_source_config_and_pipeline() {
        let asset = AssetId::parse("asset-1").expect("asset id");
        let source = AssetSourceId::parse("source-1").expect("source id");
        let config = AdaptiveSamplingConfig::default();
        let first = sampling_cache_key(&asset, &source, "clip.mp4", 10, 20, &config);
        assert_eq!(
            first,
            sampling_cache_key(&asset, &source, "clip.mp4", 10, 20, &config)
        );
        assert_ne!(
            first,
            sampling_cache_key(&asset, &source, "clip.mp4", 11, 20, &config)
        );
        let mut changed = config.clone();
        changed.probe_interval_us = 1_000_000;
        assert_ne!(
            first,
            sampling_cache_key(&asset, &source, "clip.mp4", 10, 20, &changed)
        );
    }

    #[test]
    fn timecode_and_partial_selection_are_bounded() {
        assert_eq!(format_timecode(3_661_234_000), "01:01:01.234");
        let config = fixture_config(SamplingProfile::Generic);
        let short = fixture_frames(FixtureKind::BlackFrame, &config)
            .into_iter()
            .take(5)
            .collect::<Vec<_>>();
        let analysis = analyze_probe_frames(&short, &config).expect("short analysis");
        let selected = select_contact_frames(&analysis.frames, 12);
        assert_eq!(selected, vec![0, 1, 2, 3, 4]);
        assert_eq!(CONTACT_SHEET_PARTIAL, "CONTACT_SHEET_PARTIAL");
    }

    #[test]
    fn rejects_contact_sheet_configurations_above_the_memory_bound() {
        let config = AdaptiveSamplingConfig {
            label_height: u32::MAX,
            ..AdaptiveSamplingConfig::default()
        };
        let media_config = MediaPipelineConfig {
            ffprobe_program: PathBuf::from("ffprobe"),
            ffmpeg_program: PathBuf::from("ffmpeg"),
            cache_root: PathBuf::from("unused"),
            timeout: Duration::from_secs(1),
        };
        assert_eq!(
            AdaptiveSamplingPipeline::new(media_config, config)
                .expect_err("oversized contact sheet must be rejected"),
            "SAMPLING_CONFIG_INVALID"
        );
    }

    #[test]
    fn transition_evidence_uses_the_actual_state_boundary() {
        let thresholds = SamplingThresholds::new(10, 20, 30, 5);
        assert_eq!(
            transition_threshold(SamplingState::Active, SamplingState::Cooldown, thresholds),
            10
        );
        assert_eq!(
            transition_threshold(SamplingState::Burst, SamplingState::Cooldown, thresholds),
            20
        );
        assert_eq!(
            transition_threshold(SamplingState::Cooldown, SamplingState::Static, thresholds),
            5
        );
    }

    #[test]
    fn rejects_video_outside_the_authorized_root_before_media_tools_run() {
        let authorized = TemporaryDirectory::new("s5-authorized-root");
        let outside = TemporaryDirectory::new("s5-outside-root");
        let source_path = outside.0.join("outside.mp4");
        fs::write(&source_path, b"not-a-video").expect("write outside source");
        let metadata = fs::metadata(&source_path).expect("outside metadata");
        assert_eq!(
            AuthorizedVideoInput::new(
                &authorized.0,
                "outside.mp4",
                &source_path,
                metadata.len(),
                modified_unix_ms(&metadata),
            )
            .expect_err("outside path must be rejected"),
            "SAMPLING_SOURCE_UNAUTHORIZED"
        );
    }

    #[test]
    fn configured_ffmpeg_pipeline_builds_and_reuses_contact_sheet() {
        let Some(ffmpeg_program) = std::env::var_os("SHADOWSTUDIO_TEST_FFMPEG").map(PathBuf::from)
        else {
            return;
        };
        let Some(ffprobe_program) =
            std::env::var_os("SHADOWSTUDIO_TEST_FFPROBE").map(PathBuf::from)
        else {
            return;
        };
        let task_dir = TemporaryDirectory::new("s5-real-contact-sheet");
        let source_path = task_dir.0.join("s5-mixed.mp4");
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
            .arg(&source_path)
            .status()
            .expect("generate source");
        assert!(status.success());
        let metadata = fs::metadata(&source_path).expect("source metadata");
        let source_modified_unix_ms = modified_unix_ms(&metadata);
        let media_config = MediaPipelineConfig {
            ffprobe_program,
            ffmpeg_program,
            cache_root: task_dir.0.join("cache"),
            timeout: Duration::from_secs(20),
        };
        let pipeline =
            AdaptiveSamplingPipeline::new(media_config.clone(), AdaptiveSamplingConfig::default())
                .expect("pipeline");
        let asset = AssetId::parse("asset-s5").expect("asset id");
        let source = AssetSourceId::parse("source-s5").expect("source id");
        let source_input = AuthorizedVideoInput::new(
            &task_dir.0,
            "s5-mixed.mp4",
            &source_path,
            metadata.len(),
            source_modified_unix_ms,
        )
        .expect("authorized source input");
        let first = pipeline
            .sample_video(&asset, &source, &source_input)
            .expect("first sample");
        assert!(!first.cache_hit);
        assert_eq!(first.contact_sheet_frames.len(), 12);
        assert_eq!(first.contact_sheet_width, 1280);
        assert_eq!(first.contact_sheet_height, 612);
        assert_eq!(first.contact_sheet_sha256.len(), 64);
        assert_eq!(first.frame_time_mapping().len(), 12);
        let bytes = read_cached_contact_sheet(&media_config.cache_root, &first.contact_sheet_key)
            .expect("cached sheet");
        assert_eq!(&bytes[0..4], b"RIFF");
        assert_eq!(&bytes[8..12], b"WEBP");
        let second = pipeline
            .sample_video(&asset, &source, &source_input)
            .expect("cached sample");
        assert!(second.cache_hit);
        assert_eq!(first.cache_key, second.cache_key);
        assert_eq!(first.frames, second.frames);
        assert_eq!(first.contact_sheet_sha256, second.contact_sheet_sha256);

        let changed_config = AdaptiveSamplingConfig {
            probe_interval_us: 1_000_000,
            ..AdaptiveSamplingConfig::default()
        };
        let changed_pipeline =
            AdaptiveSamplingPipeline::new(media_config.clone(), changed_config).expect("changed");
        let changed_config_result = changed_pipeline
            .sample_video(&asset, &source, &source_input)
            .expect("changed config sample");
        assert!(!changed_config_result.cache_hit);
        assert_ne!(first.cache_key, changed_config_result.cache_key);

        let copied_path = task_dir.0.join("s5-mixed-copy.mp4");
        fs::copy(&source_path, &copied_path).expect("copy source");
        let copied_metadata = fs::metadata(&copied_path).expect("copied metadata");
        let copied_input = AuthorizedVideoInput::new(
            &task_dir.0,
            "s5-mixed-copy.mp4",
            &copied_path,
            copied_metadata.len(),
            modified_unix_ms(&copied_metadata),
        )
        .expect("copied source input");
        let changed_source_result = pipeline
            .sample_video(&asset, &source, &copied_input)
            .expect("changed source sample");
        assert!(!changed_source_result.cache_hit);
        assert_ne!(first.cache_key, changed_source_result.cache_key);
    }

    fn modified_unix_ms(metadata: &fs::Metadata) -> u64 {
        metadata
            .modified()
            .expect("modified")
            .duration_since(UNIX_EPOCH)
            .expect("after epoch")
            .as_millis() as u64
    }

    fn fixture_config(profile: SamplingProfile) -> AdaptiveSamplingConfig {
        AdaptiveSamplingConfig {
            probe_interval_us: 500_000,
            max_probe_frames: 24,
            frame_width: 32,
            frame_height: 18,
            sheet_columns: 4,
            sheet_rows: 3,
            label_height: 4,
            profile,
            change_detection_available: true,
        }
    }

    fn fixture_frames(kind: FixtureKind, config: &AdaptiveSamplingConfig) -> Vec<RgbProbeFrame> {
        (0..24)
            .map(|index| RgbProbeFrame {
                timestamp_us: u64::try_from(index).unwrap_or(u64::MAX) * config.probe_interval_us,
                pixels: fixture_pixels(kind, index, config.frame_width, config.frame_height),
            })
            .collect()
    }

    fn fixture_pixels(kind: FixtureKind, index: usize, width: u32, height: u32) -> Vec<u8> {
        let mut pixels = vec![0_u8; width as usize * height as usize * 3];
        for y in 0..height as usize {
            for x in 0..width as usize {
                let (red, green, blue) = match kind {
                    FixtureKind::TalkingHead => {
                        let mouth = y >= height as usize / 2
                            && y < height as usize / 2 + 2
                            && x >= width as usize / 2 - 3
                            && x < width as usize / 2 + 3
                            && index.is_multiple_of(2);
                        if mouth { (85, 45, 45) } else { (70, 64, 60) }
                    }
                    FixtureKind::FastAction => {
                        if index < 12 && (x + y + index).is_multiple_of(2) {
                            (245, 240, 30)
                        } else if index < 12 {
                            (15, 30, 240)
                        } else {
                            (90, 90, 90)
                        }
                    }
                    FixtureKind::PanZoom => {
                        let shifted = (x + index * 2) % width as usize;
                        let value = (shifted * 255 / width as usize) as u8;
                        (value, value / 2, 255_u8.saturating_sub(value))
                    }
                    FixtureKind::ScreenRecording => {
                        let active_panel = if index < 8 {
                            4
                        } else if index < 16 {
                            12
                        } else {
                            20
                        };
                        if x >= active_panel && x < active_panel + 8 && (4..14).contains(&y) {
                            (25, 75, 210)
                        } else {
                            (235, 235, 235)
                        }
                    }
                    FixtureKind::Slides => match index / 4 {
                        0 => (220, 40, 40),
                        1 => (40, 190, 70),
                        2 => (40, 80, 220),
                        3 => (230, 200, 40),
                        _ => (80, 80, 80),
                    },
                    FixtureKind::BlackFrame => (0, 0, 0),
                    FixtureKind::LowLight => {
                        let noise = ((x * 13 + y * 7 + index * 3) % 4) as u8;
                        (8 + noise, 7 + noise, 9 + noise)
                    }
                };
                let offset = (y * width as usize + x) * 3;
                pixels[offset] = red;
                pixels[offset + 1] = green;
                pixels[offset + 2] = blue;
            }
        }
        pixels
    }
}
