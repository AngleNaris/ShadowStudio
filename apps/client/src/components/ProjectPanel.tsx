import {
  Boxes,
  ChevronDown,
  ChevronRight,
  FileText,
  Folder,
  FolderPlus,
  Image,
  Library,
  Music2,
  Search,
  Sparkles,
  Video,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { type Asset, type BinNode } from '../data';
import { useAssetProjection } from '../projection/AssetProjectionProvider';
import { PanelHeader, ToolButton } from './Controls';

interface ProjectPanelProps {
  selectedAssetId: string | null;
  onSelectAsset: (assetId: string) => void;
  userBins: BinNode[];
  onCreateUserBin: () => void;
  activeBinId: string | null;
  onSelectBin: (binId: string | null) => void;
}

interface TreeGroup {
  id: string;
  label: string;
  bins: BinNode[];
  icon: typeof Folder;
}

const TREE_MIME = 'application/x-shadowstudio-tree-item';

function AssetIcon({ asset }: { asset: Asset }) {
  if (asset.type === '视频') return <Video size={13} />;
  if (asset.type === '音频') return <Music2 size={13} />;
  if (asset.type === '图片') return <Image size={13} />;
  return <FileText size={13} />;
}

export default function ProjectPanel({
  selectedAssetId,
  onSelectAsset,
  userBins,
  onCreateUserBin,
  activeBinId,
  onSelectBin,
}: ProjectPanelProps) {
  const { assets, bins, smartBins } = useAssetProjection();
  const [search, setSearch] = useState('');
  const [expanded, setExpanded] = useState(
    () =>
      new Set([
        'group-project',
        'group-smart',
        'group-user',
        'interview',
        'smart-ng',
        'user-selected-answers',
      ]),
  );

  const normalized = search.trim().toLocaleLowerCase();
  const groups = useMemo<TreeGroup[]>(
    () => [
      { id: 'group-project', label: '项目文件夹', bins, icon: Folder },
      { id: 'group-smart', label: '智能素材箱', bins: smartBins, icon: Sparkles },
      {
        id: 'group-user',
        label: '用户自定义素材箱',
        bins: userBins,
        icon: Library,
      },
    ],
    [bins, smartBins, userBins],
  );
  const visibleGroups = useMemo(
    () =>
      groups
        .map((group) => {
          const groupMatches =
            Boolean(normalized) &&
            group.label.toLocaleLowerCase().includes(normalized);
          const bins = group.bins
            .map((bin) => {
              const binMatches =
                Boolean(normalized) &&
                bin.label.toLocaleLowerCase().includes(normalized);
              const binAssets = assets.filter((asset) => {
                if (!bin.assetIds.includes(asset.id)) return false;
                return (
                  !normalized ||
                  groupMatches ||
                  binMatches ||
                  asset.name.toLocaleLowerCase().includes(normalized)
                );
              });
              return { ...bin, assets: binAssets };
            })
            .filter(
              (bin) =>
                !normalized ||
                groupMatches ||
                bin.label.toLocaleLowerCase().includes(normalized) ||
                bin.assets.length > 0,
            );
          return { ...group, bins };
        })
        .filter(
          (group) =>
            !normalized ||
            group.label.toLocaleLowerCase().includes(normalized) ||
            group.bins.length > 0,
        ),
    [assets, groups, normalized],
  );

  useEffect(() => {
    const newest = userBins.at(-1);
    if (!newest) return;
    setExpanded((current) => {
      if (current.has('group-user') && current.has(newest.id)) return current;
      return new Set([...current, 'group-user', newest.id]);
    });
  }, [userBins]);

  const toggle = (id: string) => {
    setExpanded((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const beginDrag = (
    event: React.DragEvent,
    payload:
      | { kind: 'asset'; id: string }
      | { kind: 'bin'; id: string; assetIds: string[] },
  ) => {
    event.dataTransfer.effectAllowed = 'copy';
    event.dataTransfer.setData(TREE_MIME, JSON.stringify(payload));
    event.dataTransfer.setData('text/plain', payload.id);
  };

  return (
    <section className="panel project-panel" aria-label="项目文件夹">
      <PanelHeader
        className="project-search-header"
        actions={
          <ToolButton
            label="新建用户素材箱"
            icon={FolderPlus}
            compact
            onClick={onCreateUserBin}
          />
        }
      >
        <div className="tree-search">
          <Search size={13} />
          <input
            type="search"
            value={search}
            placeholder="搜索目录或文件…"
            aria-label="搜索项目目录或文件"
            onChange={(event) => setSearch(event.target.value)}
          />
        </div>
      </PanelHeader>

      <nav className="project-tree" aria-label="项目文件夹树">
        <button
          type="button"
          className={`project-root ${activeBinId === null ? 'selected' : ''}`}
          aria-pressed={activeBinId === null}
          onClick={() => onSelectBin(null)}
        >
          <Folder size={14} />
          <span>纪录片《城与人》</span>
          <small>{assets.length}</small>
        </button>

        {visibleGroups.map((group) => {
          const GroupIcon = group.icon;
          const groupExpanded = expanded.has(group.id) || Boolean(normalized);
          return (
            <section className="tree-section" key={group.id}>
              <button
                type="button"
                className="tree-group-row"
                aria-expanded={groupExpanded}
                onClick={() => toggle(group.id)}
              >
                {groupExpanded ? (
                  <ChevronDown size={13} />
                ) : (
                  <ChevronRight size={13} />
                )}
                <GroupIcon size={13} />
                <span>{group.label}</span>
                <small>{group.bins.length}</small>
              </button>

              <div className={`tree-group-body ${groupExpanded ? 'open' : ''}`}>
                <div className="tree-group-inner" role="group">
                  {group.bins.map((bin) => {
                    const binExpanded = expanded.has(bin.id) || Boolean(normalized);
                    return (
                      <div className="tree-folder" key={bin.id}>
                        <button
                          type="button"
                          className={`tree-folder-row ${
                            activeBinId === bin.id ? 'selected' : ''
                          }`}
                          draggable
                          aria-expanded={binExpanded}
                          aria-pressed={activeBinId === bin.id}
                          onDragStart={(event) =>
                            beginDrag(event, {
                              kind: 'bin',
                              id: bin.id,
                              assetIds: bin.assetIds,
                            })
                          }
                          onClick={() => {
                            toggle(bin.id);
                            onSelectBin(activeBinId === bin.id ? null : bin.id);
                          }}
                        >
                          {binExpanded ? (
                            <ChevronDown size={13} />
                          ) : (
                            <ChevronRight size={13} />
                          )}
                          <Boxes size={13} />
                          <span>{bin.label}</span>
                          <small>{bin.assets.length}</small>
                        </button>

                        <div className={`tree-children ${binExpanded ? 'open' : ''}`}>
                          <div className="tree-children-inner" role="group">
                            {bin.assets.map((asset) => (
                              <button
                                type="button"
                                className={`tree-file-row ${
                                  selectedAssetId === asset.id ? 'selected' : ''
                                }`}
                                key={`${bin.id}-${asset.id}`}
                                draggable
                                onDragStart={(event) =>
                                  beginDrag(event, { kind: 'asset', id: asset.id })
                                }
                                onClick={() => onSelectAsset(asset.id)}
                                title={asset.name}
                              >
                                <AssetIcon asset={asset} />
                                <span>{asset.name}</span>
                                {asset.status === '离线' ? <i>离线</i> : null}
                              </button>
                            ))}
                            {!bin.assets.length ? (
                              <div className="tree-empty">空素材箱</div>
                            ) : null}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                  {!group.bins.length ? (
                    <div className="tree-empty group-empty">没有匹配的素材箱</div>
                  ) : null}
                </div>
              </div>
            </section>
          );
        })}

        {!visibleGroups.length ? (
          <div className="tree-empty search-empty">未找到匹配的目录或文件</div>
        ) : null}
      </nav>
    </section>
  );
}

export { TREE_MIME };
