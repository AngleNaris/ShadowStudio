use sha2::{Digest, Sha256};
use shadowstudio_domain_kernel::{AssetKind, AssetSourceId};
use std::fs;
use std::io::Read;
use std::path::{Path, PathBuf};
use std::process::{Command, Stdio};
use std::thread;
use std::time::{Duration, Instant};

const MAX_THUMBNAIL_BYTES: usize = 2 * 1024 * 1024;

#[derive(Clone, Debug)]
pub struct MediaPipelineConfig {
    pub ffprobe_program: PathBuf,
    pub ffmpeg_program: PathBuf,
    pub cache_root: PathBuf,
    pub timeout: Duration,
}

#[derive(Clone, Debug)]
pub struct MediaInspection {
    pub duration_us: Option<u64>,
    pub pixel_width: Option<u32>,
    pub pixel_height: Option<u32>,
    pub audio_sample_rate_hz: Option<u32>,
    pub thumbnail_key: Option<String>,
    pub safe_error_code: Option<&'static str>,
}

impl MediaInspection {
    fn failed(safe_error_code: &'static str) -> Self {
        Self {
            duration_us: None,
            pixel_width: None,
            pixel_height: None,
            audio_sample_rate_hz: None,
            thumbnail_key: None,
            safe_error_code: Some(safe_error_code),
        }
    }
}

#[derive(Clone, Debug)]
pub struct MediaPipeline {
    config: MediaPipelineConfig,
}

impl MediaPipeline {
    pub fn new(config: MediaPipelineConfig) -> Self {
        Self { config }
    }

    pub fn inspect(
        &self,
        source_id: &AssetSourceId,
        relative_path: &str,
        absolute_path: &Path,
        kind: AssetKind,
        file_size_bytes: u64,
        modified_unix_ms: u64,
    ) -> MediaInspection {
        let key = cache_key(source_id, relative_path, file_size_bytes, modified_unix_ms);
        if let Some(cached) = self.read_cached_record(&key) {
            return cached.into_inspection();
        }
        let inspection = match self.probe(absolute_path, kind) {
            Ok(mut inspection) => {
                if matches!(kind, AssetKind::Video | AssetKind::Image) {
                    inspection.thumbnail_key = self
                        .generate_thumbnail(absolute_path, kind, inspection.duration_us, &key)
                        .then_some(key.clone());
                }
                inspection
            }
            Err(code) => MediaInspection::failed(code),
        };
        self.write_cached_record(&key, &CachedMediaRecord::from_inspection(&inspection));
        inspection
    }

    pub(crate) fn probe(
        &self,
        absolute_path: &Path,
        kind: AssetKind,
    ) -> Result<MediaInspection, &'static str> {
        let output = run_output(
            &self.config.ffprobe_program,
            [
                "-v",
                "error",
                "-of",
                "flat",
                "-show_entries",
                "format=duration:stream=codec_type,width,height,sample_rate",
                "-i",
            ],
            absolute_path,
            self.config.timeout,
        )?;
        let parsed = parse_probe_output(&output)?;
        let duration_us = parsed.duration_us;
        let pixel_width = parsed.pixel_width;
        let pixel_height = parsed.pixel_height;
        let audio_sample_rate_hz = parsed.audio_sample_rate_hz;
        if matches!(kind, AssetKind::Video | AssetKind::Image)
            && (pixel_width.is_none() || pixel_height.is_none())
        {
            return Err("MEDIA_DIMENSIONS_UNAVAILABLE");
        }
        Ok(MediaInspection {
            duration_us,
            pixel_width,
            pixel_height,
            audio_sample_rate_hz,
            thumbnail_key: None,
            safe_error_code: None,
        })
    }

    fn generate_thumbnail(
        &self,
        absolute_path: &Path,
        kind: AssetKind,
        duration_us: Option<u64>,
        key: &str,
    ) -> bool {
        if fs::create_dir_all(&self.config.cache_root).is_err() {
            return false;
        }
        let output = self.config.cache_root.join(format!("{key}.webp"));
        if validate_thumbnail_file(&output).is_ok() {
            return true;
        }
        let temporary = self
            .config
            .cache_root
            .join(format!("{key}.{}.tmp.webp", std::process::id()));
        let mut command = Command::new(&self.config.ffmpeg_program);
        command.arg("-v").arg("error").arg("-nostdin").arg("-y");
        if kind == AssetKind::Video {
            let seek_seconds = duration_us
                .map(|duration| (duration as f64 / 1_000_000.0 * 0.1).min(30.0))
                .unwrap_or(0.0);
            command.arg("-ss").arg(format!("{seek_seconds:.3}"));
        }
        command
            .arg("-i")
            .arg(absolute_path)
            .arg("-frames:v")
            .arg("1")
            .arg("-vf")
            .arg("scale=640:360:force_original_aspect_ratio=decrease")
            .arg("-an")
            .arg(&temporary)
            .stdin(Stdio::null())
            .stdout(Stdio::null())
            .stderr(Stdio::null());
        let succeeded = run_status(command, self.config.timeout)
            && validate_thumbnail_file(&temporary).is_ok()
            && fs::rename(&temporary, &output).is_ok();
        let _ = fs::remove_file(&temporary);
        succeeded && validate_thumbnail_file(&output).is_ok()
    }

    fn read_cached_record(&self, key: &str) -> Option<CachedMediaRecord> {
        let text = fs::read_to_string(self.config.cache_root.join(format!("{key}.meta"))).ok()?;
        CachedMediaRecord::parse(&text)
    }

    fn write_cached_record(&self, key: &str, record: &CachedMediaRecord) {
        if fs::create_dir_all(&self.config.cache_root).is_err() {
            return;
        }
        let target = self.config.cache_root.join(format!("{key}.meta"));
        let temporary = self
            .config
            .cache_root
            .join(format!("{key}.{}.tmp.meta", std::process::id()));
        if fs::write(&temporary, record.encode()).is_ok() {
            let _ = fs::rename(&temporary, target);
        }
        let _ = fs::remove_file(temporary);
    }
}

pub fn read_cached_thumbnail(
    cache_root: &Path,
    thumbnail_key: &str,
) -> Result<Vec<u8>, &'static str> {
    if thumbnail_key.len() != 64
        || !thumbnail_key
            .bytes()
            .all(|value| value.is_ascii_digit() || (b'a'..=b'f').contains(&value))
    {
        return Err("THUMBNAIL_KEY_INVALID");
    }
    let path = cache_root.join(format!("{thumbnail_key}.webp"));
    validate_thumbnail_file(&path)?;
    fs::read(path).map_err(|_| "THUMBNAIL_UNAVAILABLE")
}

fn validate_thumbnail_file(path: &Path) -> Result<(), &'static str> {
    let metadata = fs::metadata(path).map_err(|_| "THUMBNAIL_UNAVAILABLE")?;
    let length = usize::try_from(metadata.len()).map_err(|_| "THUMBNAIL_INVALID")?;
    if !(12..=MAX_THUMBNAIL_BYTES).contains(&length) {
        return Err("THUMBNAIL_INVALID");
    }
    let mut header = [0_u8; 12];
    fs::File::open(path)
        .and_then(|mut file| file.read_exact(&mut header))
        .map_err(|_| "THUMBNAIL_INVALID")?;
    if &header[0..4] != b"RIFF" || &header[8..12] != b"WEBP" {
        return Err("THUMBNAIL_INVALID");
    }
    Ok(())
}

fn run_output<const N: usize>(
    program: &Path,
    args: [&str; N],
    input: &Path,
    timeout: Duration,
) -> Result<Vec<u8>, &'static str> {
    let mut command = Command::new(program);
    command
        .args(args)
        .arg(input)
        .stdin(Stdio::null())
        .stdout(Stdio::piped())
        .stderr(Stdio::null());
    let mut child = command.spawn().map_err(|_| "MEDIA_TOOL_UNAVAILABLE")?;
    let status = wait_for_child(&mut child, timeout)?;
    let mut output = Vec::new();
    if let Some(mut stdout) = child.stdout.take() {
        stdout
            .read_to_end(&mut output)
            .map_err(|_| "MEDIA_TOOL_FAILED")?;
    }
    if !status.success() {
        return Err("MEDIA_PROBE_FAILED");
    }
    Ok(output)
}

fn run_status(command: Command, timeout: Duration) -> bool {
    run_status_result(command, timeout).is_ok()
}

pub(crate) fn run_status_result(
    mut command: Command,
    timeout: Duration,
) -> Result<(), &'static str> {
    let Ok(mut child) = command.spawn() else {
        return Err("MEDIA_TOOL_UNAVAILABLE");
    };
    let status = wait_for_child(&mut child, timeout)?;
    if status.success() {
        Ok(())
    } else {
        Err("MEDIA_TOOL_FAILED")
    }
}

fn wait_for_child(
    child: &mut std::process::Child,
    timeout: Duration,
) -> Result<std::process::ExitStatus, &'static str> {
    let started = Instant::now();
    loop {
        match child.try_wait() {
            Ok(Some(status)) => return Ok(status),
            Ok(None) if started.elapsed() < timeout => {
                thread::sleep(Duration::from_millis(10));
            }
            Ok(None) => {
                let _ = child.kill();
                let _ = child.wait();
                return Err("MEDIA_TOOL_TIMEOUT");
            }
            Err(_) => {
                let _ = child.kill();
                let _ = child.wait();
                return Err("MEDIA_TOOL_FAILED");
            }
        }
    }
}

fn cache_key(
    source_id: &AssetSourceId,
    relative_path: &str,
    file_size_bytes: u64,
    modified_unix_ms: u64,
) -> String {
    let mut digest = Sha256::new();
    digest.update(source_id.as_str().as_bytes());
    digest.update([0]);
    digest.update(relative_path.as_bytes());
    digest.update([0]);
    digest.update(file_size_bytes.to_le_bytes());
    digest.update(modified_unix_ms.to_le_bytes());
    hex_bytes(&digest.finalize())
}

fn hex_bytes(bytes: &[u8]) -> String {
    let mut output = String::with_capacity(bytes.len() * 2);
    for byte in bytes {
        use std::fmt::Write;
        write!(&mut output, "{byte:02x}").expect("writing to String cannot fail");
    }
    output
}

#[derive(Default)]
struct ParsedProbe {
    duration_us: Option<u64>,
    pixel_width: Option<u32>,
    pixel_height: Option<u32>,
    audio_sample_rate_hz: Option<u32>,
}

fn parse_probe_output(output: &[u8]) -> Result<ParsedProbe, &'static str> {
    let text = std::str::from_utf8(output).map_err(|_| "MEDIA_PROBE_INVALID_OUTPUT")?;
    let mut parsed = ParsedProbe::default();
    for line in text.lines() {
        let Some((key, raw_value)) = line.split_once('=') else {
            continue;
        };
        let value = raw_value.trim().trim_matches('"');
        if key == "format.duration" || key == "format_duration" {
            parsed.duration_us = value
                .parse::<f64>()
                .ok()
                .filter(|duration| duration.is_finite() && *duration >= 0.0)
                .map(|duration| (duration * 1_000_000.0).round() as u64);
        } else if (key.ends_with(".width") || key.ends_with("_width"))
            && parsed.pixel_width.is_none()
        {
            parsed.pixel_width = value.parse().ok();
        } else if (key.ends_with(".height") || key.ends_with("_height"))
            && parsed.pixel_height.is_none()
        {
            parsed.pixel_height = value.parse().ok();
        } else if (key.ends_with(".sample_rate") || key.ends_with("_sample_rate"))
            && parsed.audio_sample_rate_hz.is_none()
        {
            parsed.audio_sample_rate_hz = value.parse().ok();
        }
    }
    if parsed.duration_us.is_none()
        && parsed.pixel_width.is_none()
        && parsed.audio_sample_rate_hz.is_none()
    {
        return Err("MEDIA_PROBE_INVALID_OUTPUT");
    }
    Ok(parsed)
}

#[derive(Debug)]
struct CachedMediaRecord {
    duration_us: Option<u64>,
    pixel_width: Option<u32>,
    pixel_height: Option<u32>,
    audio_sample_rate_hz: Option<u32>,
    thumbnail_key: Option<String>,
    safe_error_code: Option<String>,
}

impl CachedMediaRecord {
    fn from_inspection(inspection: &MediaInspection) -> Self {
        Self {
            duration_us: inspection.duration_us,
            pixel_width: inspection.pixel_width,
            pixel_height: inspection.pixel_height,
            audio_sample_rate_hz: inspection.audio_sample_rate_hz,
            thumbnail_key: inspection.thumbnail_key.clone(),
            safe_error_code: inspection.safe_error_code.map(str::to_owned),
        }
    }

    fn into_inspection(self) -> MediaInspection {
        MediaInspection {
            duration_us: self.duration_us,
            pixel_width: self.pixel_width,
            pixel_height: self.pixel_height,
            audio_sample_rate_hz: self.audio_sample_rate_hz,
            thumbnail_key: self.thumbnail_key,
            safe_error_code: self.safe_error_code.map(|code| match code.as_str() {
                "MEDIA_TOOL_UNAVAILABLE" => "MEDIA_TOOL_UNAVAILABLE",
                "MEDIA_TOOL_FAILED" => "MEDIA_TOOL_FAILED",
                "MEDIA_TOOL_TIMEOUT" => "MEDIA_TOOL_TIMEOUT",
                "MEDIA_PROBE_FAILED" => "MEDIA_PROBE_FAILED",
                "MEDIA_PROBE_INVALID_OUTPUT" => "MEDIA_PROBE_INVALID_OUTPUT",
                "MEDIA_DIMENSIONS_UNAVAILABLE" => "MEDIA_DIMENSIONS_UNAVAILABLE",
                _ => "MEDIA_PROBE_FAILED",
            }),
        }
    }

    fn encode(&self) -> String {
        format!(
            "duration_us={}\npixel_width={}\npixel_height={}\naudio_sample_rate_hz={}\nthumbnail_key={}\nsafe_error_code={}\n",
            encode_optional(self.duration_us),
            encode_optional(self.pixel_width),
            encode_optional(self.pixel_height),
            encode_optional(self.audio_sample_rate_hz),
            self.thumbnail_key.as_deref().unwrap_or_default(),
            self.safe_error_code.as_deref().unwrap_or_default(),
        )
    }

    fn parse(text: &str) -> Option<Self> {
        let values = text
            .lines()
            .filter_map(|line| line.split_once('='))
            .collect::<std::collections::HashMap<_, _>>();
        Some(Self {
            duration_us: parse_optional(values.get("duration_us").copied())?,
            pixel_width: parse_optional(values.get("pixel_width").copied())?,
            pixel_height: parse_optional(values.get("pixel_height").copied())?,
            audio_sample_rate_hz: parse_optional(values.get("audio_sample_rate_hz").copied())?,
            thumbnail_key: non_empty(values.get("thumbnail_key").copied()),
            safe_error_code: non_empty(values.get("safe_error_code").copied()),
        })
    }
}

fn encode_optional(value: Option<impl std::fmt::Display>) -> String {
    value.map(|value| value.to_string()).unwrap_or_default()
}

fn parse_optional<T: std::str::FromStr>(value: Option<&str>) -> Option<Option<T>> {
    let value = value?;
    if value.is_empty() {
        Some(None)
    } else {
        value.parse().ok().map(Some)
    }
}

fn non_empty(value: Option<&str>) -> Option<String> {
    value.filter(|value| !value.is_empty()).map(str::to_owned)
}

#[cfg(test)]
mod tests {
    use super::{
        MediaPipeline, MediaPipelineConfig, cache_key, parse_probe_output, read_cached_thumbnail,
    };
    use shadowstudio_domain_kernel::{AssetKind, AssetSourceId};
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

    #[test]
    fn cache_key_changes_with_source_facts() {
        let source = AssetSourceId::parse("source-1").expect("source id");
        assert_ne!(
            cache_key(&source, "clip.mp4", 10, 20),
            cache_key(&source, "clip.mp4", 11, 20)
        );
    }

    #[test]
    fn parses_real_ffprobe_flat_keys() {
        let parsed = parse_probe_output(
            br#"streams.stream.0.codec_type="video"
streams.stream.0.width=160
streams.stream.0.height=90
streams.stream.1.codec_type="audio"
streams.stream.1.sample_rate="48000"
format.duration="1.000000"
"#,
        )
        .expect("parse flat probe output");
        assert_eq!(parsed.duration_us, Some(1_000_000));
        assert_eq!(parsed.pixel_width, Some(160));
        assert_eq!(parsed.pixel_height, Some(90));
        assert_eq!(parsed.audio_sample_rate_hz, Some(48_000));
    }

    #[test]
    fn thumbnail_reader_rejects_unregistered_shapes_and_invalid_files() {
        let nonce = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .expect("clock")
            .as_nanos();
        let root = std::env::temp_dir().join(format!(
            "shadowstudio-thumbnail-cache-{}-{nonce}",
            std::process::id()
        ));
        fs::create_dir_all(&root).expect("cache root");
        assert_eq!(
            read_cached_thumbnail(&root, "../secret").unwrap_err(),
            "THUMBNAIL_KEY_INVALID"
        );
        let key = "a".repeat(64);
        fs::write(root.join(format!("{key}.webp")), b"not-webp").expect("invalid thumbnail");
        assert_eq!(
            read_cached_thumbnail(&root, &key).unwrap_err(),
            "THUMBNAIL_INVALID"
        );
        fs::remove_dir_all(root).expect("remove cache");
    }

    #[test]
    fn configured_ffmpeg_pipeline_extracts_real_metadata_and_thumbnail() {
        let Some(ffmpeg_program) = std::env::var_os("SHADOWSTUDIO_TEST_FFMPEG").map(PathBuf::from)
        else {
            return;
        };
        let Some(ffprobe_program) =
            std::env::var_os("SHADOWSTUDIO_TEST_FFPROBE").map(PathBuf::from)
        else {
            return;
        };
        let task_dir = TemporaryDirectory::new("real-media-pipeline");
        let source_path = task_dir.0.join("synthetic.mp4");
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
            .arg(&source_path)
            .status()
            .expect("run configured ffmpeg");
        assert!(
            status.success(),
            "configured ffmpeg must generate the fixture"
        );

        let metadata = fs::metadata(&source_path).expect("read generated media metadata");
        let modified_unix_ms = metadata
            .modified()
            .expect("read modified time")
            .duration_since(UNIX_EPOCH)
            .expect("modified time after epoch")
            .as_millis() as u64;
        let cache_root = task_dir.0.join("cache");
        let pipeline = MediaPipeline::new(MediaPipelineConfig {
            ffprobe_program,
            ffmpeg_program,
            cache_root: cache_root.clone(),
            timeout: Duration::from_secs(10),
        });
        let source_id = AssetSourceId::parse("integration-media").expect("source id");
        let inspection = pipeline.inspect(
            &source_id,
            "synthetic.mp4",
            &source_path,
            AssetKind::Video,
            metadata.len(),
            modified_unix_ms,
        );

        assert_eq!(inspection.safe_error_code, None);
        assert_eq!(inspection.pixel_width, Some(160));
        assert_eq!(inspection.pixel_height, Some(90));
        assert_eq!(inspection.audio_sample_rate_hz, Some(48_000));
        assert!(
            inspection
                .duration_us
                .is_some_and(|duration| (900_000..=1_100_000).contains(&duration))
        );
        let thumbnail_key = inspection.thumbnail_key.expect("thumbnail key");
        let thumbnail =
            read_cached_thumbnail(&cache_root, &thumbnail_key).expect("cached thumbnail");
        assert_eq!(&thumbnail[0..4], b"RIFF");
        assert_eq!(&thumbnail[8..12], b"WEBP");

        let cached_pipeline = MediaPipeline::new(MediaPipelineConfig {
            ffprobe_program: task_dir.0.join("missing-ffprobe"),
            ffmpeg_program: task_dir.0.join("missing-ffmpeg"),
            cache_root,
            timeout: Duration::from_millis(1),
        });
        let cached = cached_pipeline.inspect(
            &source_id,
            "synthetic.mp4",
            &source_path,
            AssetKind::Video,
            metadata.len(),
            modified_unix_ms,
        );
        assert_eq!(cached.safe_error_code, None);
        assert_eq!(cached.duration_us, inspection.duration_us);
        assert_eq!(
            cached.thumbnail_key.as_deref(),
            Some(thumbnail_key.as_str())
        );
    }
}
