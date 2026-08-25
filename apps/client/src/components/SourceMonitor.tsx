import {
  Brackets,
  Film,
  Flag,
  LoaderCircle,
  MessageSquarePlus,
  Pause,
  Play,
  ScanSearch,
  SkipBack,
  SkipForward,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { type Asset } from '../data';
import { type SamplingManifestView } from '../host/tauriBridge';
import { useAssetProjection } from '../projection/AssetProjectionProvider';
import { PanelHeader, ToolButton } from './Controls';

interface SourceMonitorProps {
  asset: Asset | null;
  position: number;
  onPositionChange: (position: number) => void;
  onToast: (message: string) => void;
}

interface SourceMarks {
  in: number | null;
  out: number | null;
  markers: number[];
  notes: number[];
}

type SamplingStatus = 'idle' | 'running' | 'success' | 'error';

const SAMPLING_ERROR_CODES = new Set([
  'ASSET_SOURCE_NOT_SELECTED',
  'ASSET_NOT_FOUND',
  'ASSET_OFFLINE',
  'ASSET_NOT_VIDEO',
  'ASSET_SOURCE_MISMATCH',
  'ASSET_SOURCE_FACTS_MISSING',
  'CONTACT_SHEET_NOT_AVAILABLE',
  'MEDIA_TOOL_NOT_CONFIGURED',
  'MEDIA_TOOL_UNAVAILABLE',
  'MEDIA_TOOL_TIMEOUT',
  'MEDIA_TOOL_FAILED',
  'SAMPLING_UNAVAILABLE',
]);

const INITIAL_MARKS_BY_ASSET: Record<string, SourceMarks> = {
  a2: {
    in: null,
    out: null,
    markers: [336],
    notes: [937],
  },
};

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

function samplingIdentity(asset: Asset | null) {
  return asset
    ? [
        asset.id,
        asset.name,
        asset.source,
        asset.updated,
        asset.status,
        asset.mediaStatus ?? '',
        asset.duration,
        asset.size,
      ].join('\0')
    : '';
}

function isSamplingManifestForAsset(
  value: unknown,
  assetId: string,
): value is SamplingManifestView {
  if (!value || typeof value !== 'object') return false;
  const manifest = value as Partial<SamplingManifestView>;
  return (
    manifest.assetId === assetId &&
    typeof manifest.profile === 'string' &&
    typeof manifest.mode === 'string' &&
    typeof manifest.cacheHit === 'boolean' &&
    Array.isArray(manifest.frames) &&
    Array.isArray(manifest.transitions) &&
    Array.isArray(manifest.contactSheetFrames) &&
    Array.isArray(manifest.frameTimeMapping) &&
    Array.isArray(manifest.degradationFlags) &&
    manifest.degradationFlags.every((flag) => typeof flag === 'string')
  );
}

function isValidContactSheet(
  value: unknown,
): value is { mimeType: 'image/webp'; bytes: number[] } {
  if (!value || typeof value !== 'object') return false;
  const image = value as { mimeType?: unknown; bytes?: unknown };
  return (
    image.mimeType === 'image/webp' &&
    Array.isArray(image.bytes) &&
    image.bytes.length >= 12 &&
    image.bytes.every(
      (byte) => Number.isInteger(byte) && Number(byte) >= 0 && Number(byte) <= 255,
    ) &&
    String.fromCharCode(...image.bytes.slice(0, 4)) === 'RIFF' &&
    String.fromCharCode(...image.bytes.slice(8, 12)) === 'WEBP'
  );
}

function safeSamplingErrorCode(reason: unknown) {
  const record =
    reason && typeof reason === 'object'
      ? (reason as Record<string, unknown>)
      : null;
  const rawCode =
    typeof record?.code === 'string'
      ? record.code
      : (reason instanceof Error ? reason.message : String(reason)).match(
          /^([A-Z][A-Z0-9_]{2,})(?::|$)/,
        )?.[1];
  return rawCode && SAMPLING_ERROR_CODES.has(rawCode)
    ? rawCode
    : 'SAMPLING_UNAVAILABLE';
}

export function formatTimecode(frame: number) {
  const safe = Math.max(0, Math.round(frame));
  const fps = 25;
  const ff = safe % fps;
  const totalSeconds = Math.floor(safe / fps);
  const ss = totalSeconds % 60;
  const totalMinutes = Math.floor(totalSeconds / 60);
  const mm = totalMinutes % 60;
  const hh = Math.floor(totalMinutes / 60);
  return [hh, mm, ss, ff].map((value) => String(value).padStart(2, '0')).join(':');
}

export default function SourceMonitor({
  asset,
  position,
  onPositionChange,
  onToast,
}: SourceMonitorProps) {
  const {
    assets,
    evidence: evidenceByAsset,
    hostAvailable,
    hostSnapshotReady,
    thumbnailUrls,
  } = useAssetProjection();
  const samplingRun = window.shadowStudio?.assets?.samplingRun;
  const contactSheet = window.shadowStudio?.assets?.contactSheet;
  const [playing, setPlaying] = useState(false);
  const [proxy, setProxy] = useState(true);
  const [isScrubbing, setIsScrubbing] = useState(false);
  const [hoveredEvidenceId, setHoveredEvidenceId] = useState<string | null>(null);
  const [samplingStatus, setSamplingStatus] = useState<SamplingStatus>('idle');
  const [samplingManifest, setSamplingManifest] =
    useState<SamplingManifestView | null>(null);
  const [samplingError, setSamplingError] = useState<string | null>(null);
  const [contactSheetUrl, setContactSheetUrl] = useState<string | null>(null);
  const [marksByAsset, setMarksByAsset] = useState<Record<string, SourceMarks>>(
    () =>
      Object.fromEntries(
        Object.entries(INITIAL_MARKS_BY_ASSET).map(([assetId, marks]) => [
          assetId,
          { ...marks, markers: [...marks.markers], notes: [...marks.notes] },
        ]),
      ),
  );
  const scrubbing = useRef(false);
  const trackRef = useRef<HTMLDivElement | null>(null);
  const positionRef = useRef(position);
  const assetIdRef = useRef(asset?.id ?? null);
  const assetIdentity = samplingIdentity(asset);
  const assetIdentityRef = useRef(assetIdentity);
  const samplingGenerationRef = useRef(0);
  const samplingInFlightRef = useRef(false);
  const contactSheetUrlRef = useRef<string | null>(null);
  positionRef.current = position;
  assetIdRef.current = asset?.id ?? null;
  assetIdentityRef.current = assetIdentity;

  const evidence = useMemo(
    () => (asset ? evidenceByAsset[asset.id] ?? [] : []),
    [asset, evidenceByAsset],
  );
  const stripAssets = useMemo(
    () =>
      asset
        ? [
            asset,
            ...assets.filter(
              (candidate) =>
                candidate.id !== asset.id &&
                Boolean(thumbnailUrls[candidate.id] ?? candidate.media),
            ),
          ]
            .filter((candidate) =>
              Boolean(thumbnailUrls[candidate.id] ?? candidate.media),
            )
            .slice(0, 5)
        : [],
    [asset, assets, thumbnailUrls],
  );
  const marks: SourceMarks = asset
    ? marksByAsset[asset.id] ?? { in: null, out: null, markers: [], notes: [] }
    : { in: null, out: null, markers: [], notes: [] };

  useEffect(() => {
    setPlaying(false);
    setHoveredEvidenceId(null);
    samplingGenerationRef.current += 1;
    samplingInFlightRef.current = false;
    setSamplingStatus('idle');
    setSamplingManifest(null);
    setSamplingError(null);
    if (contactSheetUrlRef.current) {
      URL.revokeObjectURL(contactSheetUrlRef.current);
      contactSheetUrlRef.current = null;
    }
    setContactSheetUrl(null);
  }, [assetIdentity]);

  useEffect(
    () => () => {
      samplingGenerationRef.current += 1;
      samplingInFlightRef.current = false;
      if (contactSheetUrlRef.current) {
        URL.revokeObjectURL(contactSheetUrlRef.current);
        contactSheetUrlRef.current = null;
      }
    },
    [],
  );

  useEffect(() => {
    if (!playing || !asset?.duration) return;
    const timer = window.setInterval(() => {
      const next = positionRef.current >= asset.duration
        ? 0
        : Math.min(asset.duration, positionRef.current + 1);
      positionRef.current = next;
      onPositionChange(next);
    }, 40);
    return () => window.clearInterval(timer);
  }, [asset?.duration, onPositionChange, playing]);

  useEffect(() => {
    if (asset && position >= asset.duration) setPlaying(false);
  }, [asset, position]);

  const updateMarks = (updater: (current: SourceMarks) => SourceMarks) => {
    if (!asset) return;
    setMarksByAsset((current) => ({
      ...current,
      [asset.id]: updater(
        current[asset.id] ?? { in: null, out: null, markers: [], notes: [] },
      ),
    }));
  };

  const seekFromClientX = (clientX: number) => {
    if (!asset?.duration || !trackRef.current) return;
    const rect = trackRef.current.getBoundingClientRect();
    const ratio = rect.width ? clamp((clientX - rect.left) / rect.width, 0, 1) : 0;
    onPositionChange(Math.round(asset.duration * ratio));
  };

  const stepEvidence = (direction: -1 | 1) => {
    if (!asset || !evidence.length) {
      onToast('当前素材没有证据区间');
      return;
    }
    const ratio = asset.duration ? position / asset.duration : 0;
    const next =
      direction > 0
        ? evidence.find((item) => item.start > ratio + 0.002) ?? evidence.at(-1)!
        : [...evidence].reverse().find((item) => item.start < ratio - 0.002) ??
          evidence[0];
    setPlaying(false);
    onPositionChange(Math.round(next.start * asset.duration));
  };

  const canRunSampling = Boolean(
    asset &&
      asset.type === '视频' &&
      asset.status !== '离线' &&
      hostAvailable &&
      hostSnapshotReady &&
      samplingRun &&
      contactSheet,
  );
  const samplingLabel = !hostAvailable
    ? '自适应采样需要桌面 Host'
    : !hostSnapshotReady
      ? '等待 Host 素材投影'
      : asset?.status === '离线'
        ? '离线素材无法采样'
        : asset?.type !== '视频'
          ? '仅视频素材支持自适应采样'
          : !samplingRun || !contactSheet
            ? '当前 Host 不支持自适应采样'
            : samplingStatus === 'running'
              ? '正在生成 Temporal Contact Sheet'
              : samplingManifest
                ? '重新运行自适应采样'
                : '运行自适应采样';

  const runAdaptiveSampling = async () => {
    if (
      !asset ||
      !canRunSampling ||
      !samplingRun ||
      !contactSheet ||
      samplingInFlightRef.current
    ) {
      return;
    }

    const assetId = asset.id;
    const requestIdentity = assetIdentity;
    const generation = ++samplingGenerationRef.current;
    samplingInFlightRef.current = true;
    setPlaying(false);
    setSamplingStatus('running');
    setSamplingError(null);

    try {
      const manifest: unknown = await samplingRun(assetId);
      if (
        generation !== samplingGenerationRef.current ||
        assetIdRef.current !== assetId ||
        assetIdentityRef.current !== requestIdentity
      ) {
        return;
      }
      if (!isSamplingManifestForAsset(manifest, assetId)) {
        throw new Error('SAMPLING_UNAVAILABLE');
      }
      const image: unknown = await contactSheet(assetId);
      if (!isValidContactSheet(image)) {
        throw new Error('CONTACT_SHEET_NOT_AVAILABLE');
      }

      const nextUrl = URL.createObjectURL(
        new Blob([Uint8Array.from(image.bytes)], { type: image.mimeType }),
      );
      if (
        generation !== samplingGenerationRef.current ||
        assetIdRef.current !== assetId ||
        assetIdentityRef.current !== requestIdentity
      ) {
        URL.revokeObjectURL(nextUrl);
        return;
      }

      if (contactSheetUrlRef.current) {
        URL.revokeObjectURL(contactSheetUrlRef.current);
      }
      contactSheetUrlRef.current = nextUrl;
      setContactSheetUrl(nextUrl);
      setSamplingManifest(manifest);
      setSamplingStatus('success');
      onToast(
        manifest.cacheHit
          ? '已读取缓存 Contact Sheet'
          : '已生成 Temporal Contact Sheet',
      );
    } catch (reason: unknown) {
      if (
        generation !== samplingGenerationRef.current ||
        assetIdRef.current !== assetId ||
        assetIdentityRef.current !== requestIdentity
      ) {
        return;
      }
      const safeCode = safeSamplingErrorCode(reason);
      setSamplingError(safeCode);
      setSamplingStatus('error');
      onToast(`采样失败：${safeCode}`);
    } finally {
      if (generation === samplingGenerationRef.current) {
        samplingInFlightRef.current = false;
      }
    }
  };

  if (!asset) {
    return (
      <section className="source-monitor">
        <PanelHeader title={<span className="panel-title">源监视器</span>} />
        <div className="source-empty">
          在素材画布或项目树中选择素材
          <small>这里显示源素材证据，不是剪辑时间线</small>
        </div>
        <div className="transport-shell disabled">
          <span className="timecode">--:--:--:--</span>
          <div className="transport-center">
            <ToolButton label="上一个证据区间" icon={SkipBack} disabled />
            <ToolButton label="播放" icon={Play} disabled />
            <ToolButton label="下一个证据区间" icon={SkipForward} disabled />
          </div>
          <span className="timecode">--:--:--:--</span>
        </div>
        <div className="source-strip empty" />
      </section>
    );
  }

  const pct = asset.duration ? (position / asset.duration) * 100 : 0;
  const inPct = asset.duration
    ? ((marks.in ?? 0) / asset.duration) * 100
    : 0;
  const outPct = asset.duration
    ? ((marks.out ?? asset.duration) / asset.duration) * 100
    : 100;

  return (
    <section className="source-monitor">
      <PanelHeader
        title={
          <span className="source-title">
            <strong>源监视器</strong>
            <span>{asset.name}</span>
            {asset.status === '离线' ? <i>离线</i> : null}
          </span>
        }
        actions={
          <ToolButton
            label={samplingLabel}
            icon={samplingStatus === 'running' ? LoaderCircle : ScanSearch}
            className={samplingStatus === 'running' ? 'is-loading' : ''}
            active={Boolean(samplingManifest)}
            disabled={!canRunSampling || samplingStatus === 'running'}
            onClick={() => void runAdaptiveSampling()}
          />
        }
      />

      <div
        className={`source-preview ${contactSheetUrl ? 'contact-sheet-active' : ''}`}
      >
        {contactSheetUrl || thumbnailUrls[asset.id] || asset.media ? (
          <img
            src={contactSheetUrl ?? thumbnailUrls[asset.id] ?? asset.media}
            alt=""
            draggable={false}
            data-contact-sheet={contactSheetUrl ? 'true' : 'false'}
          />
        ) : (
          <div className="source-audio-placeholder">AUDIO</div>
        )}
        {playing ? <Play className="source-play-overlay" size={34} /> : null}
        {samplingStatus === 'running' || samplingManifest || samplingError ? (
          <div className="source-sampling-status" aria-live="polite">
            {samplingStatus === 'running' ? (
              <span>正在生成 Contact Sheet</span>
            ) : null}
            {samplingManifest ? (
              <span>
                {samplingManifest.contactSheetFrames.length} 帧 ·{' '}
                {samplingManifest.profile} · {samplingManifest.mode} ·{' '}
                {samplingManifest.cacheHit ? '缓存命中' : '新生成'}
                {samplingManifest.degradationFlags.length
                  ? ` · 降级 ${samplingManifest.degradationFlags.join(', ')}`
                  : ''}
              </span>
            ) : null}
            {samplingError ? (
              <span className="error" role="alert">
                {samplingError}
              </span>
            ) : null}
          </div>
        ) : null}
      </div>

      <div className="transport-shell">
        <div className="transport-side left">
          <span className="timecode">{formatTimecode(position)}</span>
          <div className="source-tools">
            <ToolButton
              label={`代理媒体：${proxy ? '已启用' : '已停用'}`}
              icon={Film}
              active={proxy}
              compact
              onClick={() => setProxy((current) => !current)}
            />
            <ToolButton
              label={`设置入点${
                marks.in == null ? '' : `，当前 ${formatTimecode(marks.in)}`
              }`}
              icon={Brackets}
              compact
              onClick={() => {
                updateMarks((current) => ({ ...current, in: position }));
                onToast(`入点 ${formatTimecode(position)}`);
              }}
            />
          </div>
        </div>

        <div className="transport-center">
          <ToolButton
            label="上一个证据区间"
            icon={SkipBack}
            onClick={() => stepEvidence(-1)}
          />
          <ToolButton
            label={playing ? '暂停' : '播放'}
            icon={playing ? Pause : Play}
            active={playing}
            onClick={() => setPlaying((current) => !current)}
          />
          <ToolButton
            label="下一个证据区间"
            icon={SkipForward}
            onClick={() => stepEvidence(1)}
          />
        </div>

        <div className="transport-side right">
          <div className="source-tools">
            <ToolButton
              label={`设置出点${
                marks.out == null ? '' : `，当前 ${formatTimecode(marks.out)}`
              }`}
              icon={Brackets}
              className="bracket-out"
              compact
              onClick={() => {
                updateMarks((current) => ({ ...current, out: position }));
                onToast(`出点 ${formatTimecode(position)}`);
              }}
            />
            <ToolButton
              label="在当前位置添加标记"
              icon={Flag}
              compact
              onClick={() => {
                updateMarks((current) => ({
                  ...current,
                  markers: [...current.markers, position],
                }));
                onToast(`已添加标记 ${formatTimecode(position)}`);
              }}
            />
            <ToolButton
              label="在当前位置添加注释"
              icon={MessageSquarePlus}
              compact
              onClick={() => {
                updateMarks((current) => ({
                  ...current,
                  notes: [...current.notes, position],
                }));
                onToast(`已添加注释 ${formatTimecode(position)}`);
              }}
            />
          </div>
          <span className="timecode">{formatTimecode(asset.duration)}</span>
        </div>
      </div>

      <div className="source-strip" aria-label="源素材播放位置与证据区间">
        <div
          className={`source-scrubber ${isScrubbing ? 'scrubbing' : ''} ${
            hoveredEvidenceId ? 'evidence-active' : ''
          }`}
          ref={trackRef}
          role="slider"
          tabIndex={0}
          aria-valuemin={0}
          aria-valuemax={asset.duration}
          aria-valuenow={Math.round(position)}
          aria-valuetext={formatTimecode(position)}
          onPointerDown={(event) => {
            if (
              event.button !== 0 ||
              (event.target as Element).closest('.evidence-range, .user-mark')
            ) {
              return;
            }
            event.preventDefault();
            setPlaying(false);
            scrubbing.current = true;
            setIsScrubbing(true);
            event.currentTarget.setPointerCapture(event.pointerId);
            seekFromClientX(event.clientX);
          }}
          onPointerMove={(event) => {
            if (scrubbing.current) seekFromClientX(event.clientX);
          }}
          onPointerUp={(event) => {
            scrubbing.current = false;
            setIsScrubbing(false);
            if (event.currentTarget.hasPointerCapture(event.pointerId)) {
              event.currentTarget.releasePointerCapture(event.pointerId);
            }
          }}
          onPointerCancel={() => {
            scrubbing.current = false;
            setIsScrubbing(false);
          }}
          onKeyDown={(event) => {
            const step = event.shiftKey ? 25 : 1;
            let next: number | null = null;
            if (event.key === 'ArrowLeft') next = position - step;
            if (event.key === 'ArrowRight') next = position + step;
            if (event.key === 'Home') next = 0;
            if (event.key === 'End') next = asset.duration;
            if (next == null) return;
            event.preventDefault();
            setPlaying(false);
            onPositionChange(clamp(next, 0, asset.duration));
          }}
        >
          {stripAssets.length ? (
            <div className="filmstrip">
              {stripAssets.map((stripAsset, index) => (
                <span
                  className={index === 0 ? 'active' : ''}
                  key={stripAsset.id}
                  style={{
                    backgroundImage: `url(${
                      thumbnailUrls[stripAsset.id] ?? stripAsset.media
                    })`,
                  }}
                />
              ))}
            </div>
          ) : null}
          <span
            className="source-in-out"
            style={{ left: `${inPct}%`, width: `${Math.max(0, outPct - inPct)}%` }}
          />
          <div className="evidence-lanes">
            {(['quality', 'person', 'transcript', 'review'] as const).map((lane) => (
              <div className={`evidence-lane ${lane}`} key={lane}>
                {evidence
                  .filter((item) => item.lane === lane)
                  .map((item) => (
                    <button
                      className={`evidence-range ${item.tone} ${
                        hoveredEvidenceId === item.id ? 'active' : ''
                      } ${item.start < 0.16 ? 'align-start' : ''} ${
                        item.end > 0.74 ? 'align-end' : ''
                      }`}
                      type="button"
                      key={item.id}
                      style={{
                        left: `${item.start * 100}%`,
                        width: `${Math.max(1, (item.end - item.start) * 100)}%`,
                      }}
                      aria-label={`${item.title}，${item.detail}，${formatTimecode(
                        item.start * asset.duration,
                      )} 至 ${formatTimecode(item.end * asset.duration)}`}
                      onPointerEnter={() => setHoveredEvidenceId(item.id)}
                      onPointerLeave={() => setHoveredEvidenceId(null)}
                      onFocus={() => setHoveredEvidenceId(item.id)}
                      onBlur={() => setHoveredEvidenceId(null)}
                      onClick={(event) => {
                        event.stopPropagation();
                        setPlaying(false);
                        onPositionChange(Math.round(item.start * asset.duration));
                      }}
                    >
                      <span className="evidence-popover" aria-hidden="true">
                        <strong>{item.title}</strong>
                        <span>{item.detail}</span>
                        <code>
                          {formatTimecode(item.start * asset.duration)} -{' '}
                          {formatTimecode(item.end * asset.duration)}
                        </code>
                      </span>
                    </button>
                  ))}
              </div>
            ))}
          </div>
          {marks.markers.map((marker, index) => (
            <button
              type="button"
              className="user-mark marker"
              key={`marker-${marker}-${index}`}
              style={{ left: `${(marker / asset.duration) * 100}%` }}
              title={`标记 ${formatTimecode(marker)}`}
              aria-label={`跳转到标记 ${formatTimecode(marker)}`}
              onClick={(event) => {
                event.stopPropagation();
                setPlaying(false);
                onPositionChange(marker);
              }}
            >
              <Flag size={9} />
            </button>
          ))}
          {marks.notes.map((note, index) => (
            <button
              type="button"
              className="user-mark note"
              key={`note-${note}-${index}`}
              style={{ left: `${(note / asset.duration) * 100}%` }}
              title={`注释 ${formatTimecode(note)}`}
              aria-label={`跳转到注释 ${formatTimecode(note)}`}
              onClick={(event) => {
                event.stopPropagation();
                setPlaying(false);
                onPositionChange(note);
              }}
            >
              <MessageSquarePlus size={9} />
            </button>
          ))}
          <span className="playhead" style={{ left: `${pct}%` }} />
        </div>
      </div>
    </section>
  );
}
