import {
  Brackets,
  Film,
  Flag,
  MessageSquarePlus,
  Pause,
  Play,
  SkipBack,
  SkipForward,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { type Asset } from '../data';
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
    thumbnailUrls,
  } = useAssetProjection();
  const [playing, setPlaying] = useState(false);
  const [proxy, setProxy] = useState(true);
  const [isScrubbing, setIsScrubbing] = useState(false);
  const [hoveredEvidenceId, setHoveredEvidenceId] = useState<string | null>(null);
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
  positionRef.current = position;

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
  }, [asset?.id]);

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
      />

      <div className="source-preview">
        {thumbnailUrls[asset.id] || asset.media ? (
          <img
            src={thumbnailUrls[asset.id] ?? asset.media}
            alt=""
            draggable={false}
          />
        ) : (
          <div className="source-audio-placeholder">AUDIO</div>
        )}
        {playing ? <Play className="source-play-overlay" size={34} /> : null}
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
                  style={{ backgroundImage: `url(${stripAsset.media})` }}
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
