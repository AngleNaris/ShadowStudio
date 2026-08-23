import { X } from 'lucide-react';
import { type Asset } from '../data';
import { useAssetProjection } from '../projection/AssetProjectionProvider';
import { formatTimecode } from './SourceMonitor';
import { PanelHeader, SourceBadge, ToolButton } from './Controls';

interface InspectorPanelProps {
  asset: Asset | null;
  onClose: () => void;
  onJump: (position: number) => void;
}

function durationLabel(start: number, end: number, duration: number) {
  const seconds = Math.max(0, (end - start) * duration) / 25;
  return `${Number(seconds.toFixed(seconds >= 10 ? 1 : 2))} 秒`;
}

export default function InspectorPanel({
  asset,
  onClose,
  onJump,
}: InspectorPanelProps) {
  const { evidence: evidenceByAsset } = useAssetProjection();
  const evidence = asset ? evidenceByAsset[asset.id] ?? [] : [];

  return (
    <section className="panel inspector-panel" aria-label="素材详情与识别结果">
      <PanelHeader
        title={<span className="panel-title">详情</span>}
        actions={<ToolButton label="关闭检查器" icon={X} compact onClick={onClose} />}
      />
      <div className="inspector-scroll">
        {asset ? (
          <>
            <section className="inspector-section inspector-identity">
              <span className="inspector-kicker">当前素材</span>
              <h2 title={asset.name}>{asset.name}</h2>
              <span className="inspector-status">{asset.status} · {asset.type}</span>
            </section>
            <section className="inspector-section">
              <h3>文件事实</h3>
              <dl className="metadata-grid">
                <dt>时长</dt>
                <dd>{asset.duration ? formatTimecode(asset.duration) : '静态素材'}</dd>
                <dt>规格</dt>
                <dd>{asset.resolution}</dd>
                <dt>大小</dt>
                <dd>{asset.size}</dd>
                <dt>来源</dt>
                <dd>{asset.source}</dd>
              </dl>
            </section>
            <section className="inspector-section">
              <h3>素材摘要</h3>
              <div className="summary-line">
                <SourceBadge source="AI" tone="ai" />
                <p>
                  {asset.people.length
                    ? `${asset.people.join('、')} 出现在素材中，识别到 ${asset.ng} 个质量候选。`
                    : `未识别主要人物，当前有 ${asset.ng} 个质量候选。`}
                </p>
              </div>
            </section>
            <section className="inspector-section evidence-section">
              <div className="inspector-section-heading">
                <div>
                  <span className="inspector-kicker">识别结果</span>
                  <h3>证据区间</h3>
                </div>
                <span className="inspector-count">{evidence.length}</span>
              </div>
              {evidence.length ? (
                <div className="evidence-list">
                  {evidence.map((item) => {
                    const start = Math.round(item.start * asset.duration);
                    const end = Math.round(item.end * asset.duration);
                    return (
                      <button
                        type="button"
                        className="evidence-row"
                        key={item.id}
                        title={`${formatTimecode(start)} - ${formatTimecode(end)} · 置信度 ${item.confidence}%`}
                        onClick={() => onJump(start)}
                      >
                        <span className={`evidence-dot ${item.tone}`} />
                        <span className="evidence-copy">
                          <strong>{item.title}</strong>
                          <small>{item.detail}</small>
                        </span>
                        <span className="evidence-duration">
                          {durationLabel(item.start, item.end, asset.duration)}
                        </span>
                      </button>
                    );
                  })}
                </div>
              ) : (
                <div className="inspector-empty">当前素材暂无识别区间</div>
              )}
            </section>
          </>
        ) : (
          <div className="inspector-empty centered">
            <span>选择素材后查看详情</span>
            <small>从左侧树或下方画布选择一个素材</small>
          </div>
        )}
      </div>
    </section>
  );
}
