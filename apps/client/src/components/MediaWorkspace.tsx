import {
  AlertTriangle,
  Check,
  Film,
  Grid2X2,
  Image,
  List,
  LoaderCircle,
  Maximize,
  MousePointer2,
  Music2,
  Plus,
  Redo2,
  RefreshCw,
  Search,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {
  Menu,
  MenuItem,
  Select,
  Slider,
  type SelectChangeEvent,
} from '@mui/material';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  type Asset,
  type AssetType,
  type BinNode,
} from '../data';
import {
  type AssetKindFilter,
  type AssetSearchDegradation,
  type AssetSearchMode,
  type AssetSearchSort,
} from '../host/tauriBridge';
import { useAssetProjection } from '../projection/AssetProjectionProvider';
import { getDevelopmentAssetStressCount } from '../projection/developmentStressProjection';
import { PanelHeader, ToolButton } from './Controls';
import { TREE_MIME } from './ProjectPanel';
import { formatTimecode } from './SourceMonitor';

type ViewMode = 'freeform' | 'grid' | 'list';
type Facet = 'people' | 'quality' | 'ng' | 'offline' | null;
type WorkspaceSearchState = 'idle' | 'loading' | 'ready' | 'fallback';

interface HostSearchResult {
  signature: string;
  revision: number;
  assetIds: string[];
  mode: AssetSearchMode;
  degradation: AssetSearchDegradation | null;
}

interface Position {
  x: number;
  y: number;
  z: number;
}

interface CanvasState {
  id: string;
  label: string;
  assetIds: string[];
  positions: Record<string, Position>;
  transform: { x: number; y: number; scale: number };
  selectedAssetIds: string[];
  primaryAssetId: string | null;
}

interface ClosedCanvas {
  canvas: CanvasState;
  index: number;
}

interface ContextTarget {
  mouseX: number;
  mouseY: number;
  kind: 'asset' | 'surface';
  assetId?: string;
  assetIds?: string[];
}

interface PersistedWorkspaceState {
  canvases: CanvasState[];
  activeCanvasId: string;
  closedCanvases: ClosedCanvas[];
  canvasSequence: number;
  mode: ViewMode;
  facet: Facet;
  type: 'all' | AssetType;
  sort: 'manual' | 'name' | 'type' | 'duration';
  thumbSize: number;
}

interface MediaWorkspaceProps {
  selectedAssetId: string | null;
  onSelectAsset: (assetId: string | null) => void;
  onToast: (message: string) => void;
  command: WorkspaceCommand | null;
  activeBin: BinNode | null;
}

export type WorkspaceCommandAction =
  | 'new-canvas'
  | 'auto-arrange'
  | 'fit-canvas';

export interface WorkspaceCommand {
  id: number;
  action: WorkspaceCommandAction;
}

interface SelectionMarquee {
  left: number;
  top: number;
  width: number;
  height: number;
}

interface VirtualWindow {
  start: number;
  end: number;
  offset: number;
  totalSize: number;
}

function useVirtualWindow(
  itemCount: number,
  itemSize: number,
  columns: number,
  viewportRef: React.MutableRefObject<HTMLDivElement | null>,
): VirtualWindow {
  const [scrollTop, setScrollTop] = useState(0);
  const [viewportHeight, setViewportHeight] = useState(640);
  const rowCount = Math.ceil(itemCount / Math.max(1, columns));

  useEffect(() => {
    const viewport = viewportRef.current;
    if (!viewport) return;
    const update = () => {
      setScrollTop(viewport.scrollTop);
      setViewportHeight(viewport.clientHeight || 640);
    };
    update();
    viewport.addEventListener('scroll', update, { passive: true });
    const observer = new ResizeObserver(update);
    observer.observe(viewport);
    return () => {
      viewport.removeEventListener('scroll', update);
      observer.disconnect();
    };
  }, [viewportRef, itemCount, itemSize, columns]);

  useEffect(() => {
    const viewport = viewportRef.current;
    if (!viewport) return;
    viewport.scrollTop = 0;
    setScrollTop(0);
  }, [viewportRef, itemCount, columns, itemSize]);

  const overscan = 3;
  const firstRow = Math.max(0, Math.floor(scrollTop / itemSize) - overscan);
  const visibleRows = Math.ceil(viewportHeight / itemSize) + overscan * 2;
  const endRow = Math.min(rowCount, firstRow + visibleRows);
  return {
    start: firstRow * columns,
    end: Math.min(itemCount, endRow * columns),
    offset: firstRow * itemSize,
    totalSize: rowCount * itemSize,
  };
}

const FIXTURE_DEFAULT_ASSET_IDS = ['a1', 'a2', 'a3', 'a4', 'a5', 'a6', 'a13'];
const DEVELOPMENT_ASSET_STRESS_COUNT = getDevelopmentAssetStressCount();
const WORKSPACE_KEY = DEVELOPMENT_ASSET_STRESS_COUNT
  ? `shadowstudio.client.media-workspace.stress-${DEVELOPMENT_ASSET_STRESS_COUNT}.v1`
  : 'shadowstudio.client.media-workspace.v1';
const MIN_CANVAS_SCALE = 0.45;
const MAX_CANVAS_SCALE = 2.2;
const CANVAS_ZOOM_STEP = 0.1;
const CANVAS_ZOOM_FRAME_STEP = 0.01;
const HOST_SEARCH_DEBOUNCE_MS = 140;
const ASSET_KIND_BY_TYPE: Record<AssetType, AssetKindFilter> = {
  视频: 'VIDEO',
  音频: 'AUDIO',
  图片: 'IMAGE',
  文档: 'DOCUMENT',
};

function toHostSearchSort(
  sort: PersistedWorkspaceState['sort'],
): AssetSearchSort {
  if (sort === 'name') return 'NAME_ASCENDING';
  if (sort === 'duration') return 'DURATION_DESCENDING';
  return 'RELEVANCE';
}

function pickDefaultAssetIds(assets: Asset[]) {
  if (DEVELOPMENT_ASSET_STRESS_COUNT) {
    return assets.map((asset) => asset.id);
  }
  const knownAssetIds = new Set(assets.map((asset) => asset.id));
  const preferred = FIXTURE_DEFAULT_ASSET_IDS.filter((id) => knownAssetIds.has(id));
  const remaining = assets
    .map((asset) => asset.id)
    .filter((id) => !preferred.includes(id));
  return [...preferred, ...remaining].slice(0, 7);
}

function cloneInitialPositions(
  initialPositions: Record<string, Position>,
  assetIds: string[],
) {
  return Object.fromEntries(
    assetIds.map((id, index) => [
      id,
      { ...(initialPositions[id] ?? nextPosition(index)) },
    ]),
  );
}

function createDefaultCanvas(
  assets: Asset[],
  initialPositions: Record<string, Position>,
): CanvasState {
  const assetIds = pickDefaultAssetIds(assets);
  const primaryAssetId = assetIds.includes('a2') ? 'a2' : (assetIds[0] ?? null);
  return {
    id: 'canvas-1',
    label: '素材画布 1',
    assetIds,
    positions: cloneInitialPositions(initialPositions, assetIds),
    transform: { x: 0, y: 0, scale: 1 },
    selectedAssetIds: primaryAssetId ? [primaryAssetId] : [],
    primaryAssetId,
  };
}

function sanitizePosition(value: unknown, fallback: Position): Position {
  if (!value || typeof value !== 'object') return fallback;
  const candidate = value as Partial<Position>;
  return {
    x: Number.isFinite(candidate.x) ? clamp(Number(candidate.x), 0, 2240) : fallback.x,
    y: Number.isFinite(candidate.y) ? clamp(Number(candidate.y), 0, 1260) : fallback.y,
    z: Number.isFinite(candidate.z) ? Math.max(1, Number(candidate.z)) : fallback.z,
  };
}

function sanitizeCanvas(
  value: unknown,
  index: number,
  knownAssetIds: Set<string>,
  initialPositions: Record<string, Position>,
): CanvasState | null {
  if (!value || typeof value !== 'object') return null;
  const candidate = value as Partial<CanvasState>;
  const assetIds = Array.isArray(candidate.assetIds)
    ? [...new Set(candidate.assetIds.filter((id): id is string => knownAssetIds.has(id)))]
    : [];
  const positions = Object.fromEntries(
    assetIds.map((id, assetIndex) => [
      id,
      sanitizePosition(
        candidate.positions?.[id],
        initialPositions[id] ?? nextPosition(assetIndex),
      ),
    ]),
  );
  const selectedAssetIds = Array.isArray(candidate.selectedAssetIds)
    ? [...new Set(candidate.selectedAssetIds.filter((id): id is string => assetIds.includes(id)))]
    : [];
  const primaryAssetId =
    typeof candidate.primaryAssetId === 'string' &&
    selectedAssetIds.includes(candidate.primaryAssetId)
      ? candidate.primaryAssetId
      : (selectedAssetIds[0] ?? null);
  const transform = candidate.transform;
  return {
    id:
      typeof candidate.id === 'string' && candidate.id
        ? candidate.id
        : `canvas-${index + 1}`,
    label:
      typeof candidate.label === 'string' && candidate.label
        ? candidate.label
        : `素材画布 ${index + 1}`,
    assetIds,
    positions,
    selectedAssetIds,
    primaryAssetId,
    transform: {
      x: Number.isFinite(transform?.x) ? Number(transform?.x) : 0,
      y: Number.isFinite(transform?.y) ? Number(transform?.y) : 0,
      scale: Number.isFinite(transform?.scale)
        ? clamp(Number(transform?.scale), MIN_CANVAS_SCALE, MAX_CANVAS_SCALE)
        : 1,
    },
  };
}

function readWorkspaceState(
  assets: Asset[],
  initialPositions: Record<string, Position>,
): PersistedWorkspaceState {
  const knownAssetIds = new Set(assets.map((asset) => asset.id));
  const fallback: PersistedWorkspaceState = {
    canvases: [createDefaultCanvas(assets, initialPositions)],
    activeCanvasId: 'canvas-1',
    closedCanvases: [],
    canvasSequence: 1,
    mode: DEVELOPMENT_ASSET_STRESS_COUNT ? 'grid' : 'freeform',
    facet: null,
    type: 'all',
    sort: 'manual',
    thumbSize: 144,
  };
  try {
    const raw = window.localStorage.getItem(WORKSPACE_KEY);
    if (!raw) return fallback;
    const candidate = JSON.parse(raw) as Partial<PersistedWorkspaceState>;
    const canvases = Array.isArray(candidate.canvases)
      ? candidate.canvases
          .map((canvas, index) =>
            sanitizeCanvas(canvas, index, knownAssetIds, initialPositions),
          )
          .filter((canvas): canvas is CanvasState => Boolean(canvas))
      : [];
    if (!canvases.length) return fallback;
    const activeCanvasId = canvases.some((canvas) => canvas.id === candidate.activeCanvasId)
      ? candidate.activeCanvasId!
      : canvases[0].id;
    const closedCanvases = Array.isArray(candidate.closedCanvases)
      ? candidate.closedCanvases.flatMap((entry, index) => {
          if (!entry || typeof entry !== 'object') return [];
          const canvas = sanitizeCanvas(
            (entry as Partial<ClosedCanvas>).canvas,
            canvases.length + index,
            knownAssetIds,
            initialPositions,
          );
          if (!canvas) return [];
          const rawIndex = (entry as Partial<ClosedCanvas>).index;
          return [{
            canvas,
            index: Number.isInteger(rawIndex)
              ? clamp(Number(rawIndex), 0, canvases.length)
              : canvases.length,
          }];
        })
      : [];
    return {
      canvases,
      activeCanvasId,
      closedCanvases,
      canvasSequence: Number.isInteger(candidate.canvasSequence)
        ? Math.max(1, Number(candidate.canvasSequence))
        : canvases.length,
      mode: ['freeform', 'grid', 'list'].includes(candidate.mode ?? '')
        ? candidate.mode!
        : 'freeform',
      facet: ['people', 'quality', 'ng', 'offline'].includes(candidate.facet ?? '')
        ? candidate.facet!
        : null,
      type: ['all', '视频', '音频', '图片', '文档'].includes(candidate.type ?? '')
        ? candidate.type!
        : 'all',
      sort: ['manual', 'name', 'type', 'duration'].includes(candidate.sort ?? '')
        ? candidate.sort!
        : 'manual',
      thumbSize: Number.isFinite(candidate.thumbSize)
        ? clamp(Number(candidate.thumbSize), 104, 200)
        : 144,
    };
  } catch {
    return fallback;
  }
}

function fileIcon(asset: Asset) {
  if (asset.type === '视频') return <Film size={14} />;
  if (asset.type === '音频') return <Music2 size={14} />;
  return <Image size={14} />;
}

function nextPosition(index: number): Position {
  return {
    x: 42 + (index % 4) * 190,
    y: 42 + Math.floor(index / 4) * 185,
    z: index + 1,
  };
}

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

export default function MediaWorkspace({
  selectedAssetId,
  onSelectAsset,
  onToast,
  command,
  activeBin,
}: MediaWorkspaceProps) {
  const {
    assets,
    bins,
    error: projectionError,
    hostSnapshotReady,
    initialPositions,
    reloadFromHost,
    revision,
    status: projectionStatus,
    thumbnailUrls,
  } = useAssetProjection();
  const knownAssetIds = useMemo(
    () => new Set(assets.map((asset) => asset.id)),
    [assets],
  );
  const [initialWorkspace] = useState(() =>
    readWorkspaceState(assets, initialPositions),
  );
  const [canvases, setCanvases] = useState<CanvasState[]>(initialWorkspace.canvases);
  const [activeCanvasId, setActiveCanvasId] = useState(initialWorkspace.activeCanvasId);
  const [closedCanvases, setClosedCanvases] = useState<ClosedCanvas[]>(
    initialWorkspace.closedCanvases,
  );
  const [canvasSequence, setCanvasSequence] = useState(initialWorkspace.canvasSequence);
  const [closingCanvasId, setClosingCanvasId] = useState<string | null>(null);
  const [enteringCanvasId, setEnteringCanvasId] = useState<string | null>(null);
  const [mode, setMode] = useState<ViewMode>(initialWorkspace.mode);
  const [search, setSearch] = useState('');
  const [facet, setFacet] = useState<Facet>(initialWorkspace.facet);
  const [type, setType] = useState<'all' | AssetType>(initialWorkspace.type);
  const [sort, setSort] = useState<'manual' | 'name' | 'type' | 'duration'>(
    initialWorkspace.sort,
  );
  const [thumbSize, setThumbSize] = useState(initialWorkspace.thumbSize);
  const [hostSearchStatus, setHostSearchStatus] =
    useState<WorkspaceSearchState>('idle');
  const [hostSearchResult, setHostSearchResult] =
    useState<HostSearchResult | null>(null);
  const [hostSearchError, setHostSearchError] = useState<string | null>(null);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(
    () => {
      const canvas =
        initialWorkspace.canvases.find(
          (candidate) => candidate.id === initialWorkspace.activeCanvasId,
        ) ?? initialWorkspace.canvases[0];
      if (canvas.selectedAssetIds.length) return new Set(canvas.selectedAssetIds);
      return new Set(
        selectedAssetId && canvas.assetIds.includes(selectedAssetId)
          ? [selectedAssetId]
          : [],
      );
    },
  );
  const [isPanning, setIsPanning] = useState(false);
  const [draggingIds, setDraggingIds] = useState<Set<string>>(() => new Set());
  const [selectionMarquee, setSelectionMarquee] = useState<SelectionMarquee | null>(
    null,
  );
  const [dropActive, setDropActive] = useState(false);
  const [autoArranging, setAutoArranging] = useState(false);
  const [toolbarMenuPosition, setToolbarMenuPosition] = useState<{
    top: number;
    left: number;
  } | null>(null);
  const [context, setContext] = useState<ContextTarget | null>(null);
  const toolbarRef = useRef<HTMLDivElement | null>(null);
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const collectionViewportRef = useRef<HTMLDivElement | null>(null);
  const [gridColumns, setGridColumns] = useState(4);
  const dragRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    originals: Record<string, Pick<Position, 'x' | 'y'>>;
  } | null>(null);
  const panRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    originX: number;
    originY: number;
  } | null>(null);
  const marqueeRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    additive: boolean;
  } | null>(null);
  const localSelectionRef = useRef<string | null>(null);
  const previousCanvasIdRef = useRef(activeCanvasId);
  const initialSelectionSyncedRef = useRef(false);
  const arrangeTimerRef = useRef<number | null>(null);
  const wheelDeltaRef = useRef(0);
  const hostSearchGenerationRef = useRef(0);
  const zoomAnimationRef = useRef<{
    frameId: number;
    canvasId: string;
    targetScale: number;
    anchorX: number;
    anchorY: number;
    scale: number;
    x: number;
    y: number;
  } | null>(null);
  const lastCommandRef = useRef(command?.id ?? 0);

  const activeCanvas =
    canvases.find((canvas) => canvas.id === activeCanvasId) ?? canvases[0];
  const activeCanvasRef = useRef(activeCanvas);
  activeCanvasRef.current = activeCanvas;
  const normalizedSearch = search.trim();
  const hostSearchOfflineOnly = facet === 'offline';
  const hostSearchSort = toHostSearchSort(sort);
  const hostSearchSignature = useMemo(
    () =>
      JSON.stringify({
        query: normalizedSearch,
        assetKind: type === 'all' ? null : ASSET_KIND_BY_TYPE[type],
        availability: hostSearchOfflineOnly ? 'OFFLINE' : null,
        sort: hostSearchSort,
        revision,
      }),
    [
      hostSearchOfflineOnly,
      hostSearchSort,
      normalizedSearch,
      revision,
      type,
    ],
  );

  useEffect(() => {
    setCanvases((current) => {
      const next = current
        .map((canvas, index) => {
          const sanitized = sanitizeCanvas(
            canvas,
            index,
            knownAssetIds,
            initialPositions,
          );
          if (
            sanitized &&
            canvas.assetIds.length > 0 &&
            sanitized.assetIds.length === 0 &&
            assets.length > 0
          ) {
            const replacement = createDefaultCanvas(assets, initialPositions);
            return {
              ...sanitized,
              assetIds: replacement.assetIds,
              positions: replacement.positions,
              selectedAssetIds: [],
              primaryAssetId: null,
            };
          }
          return sanitized;
        })
        .filter((canvas): canvas is CanvasState => Boolean(canvas));
      return next.length ? next : [createDefaultCanvas(assets, initialPositions)];
    });
    setClosedCanvases((current) =>
      current.flatMap((entry, index) => {
        const canvas = sanitizeCanvas(
          entry.canvas,
          index,
          knownAssetIds,
          initialPositions,
        );
        return canvas ? [{ ...entry, canvas }] : [];
      }),
    );
  }, [assets, initialPositions, knownAssetIds]);

  useEffect(() => {
    if (canvases.some((canvas) => canvas.id === activeCanvasId)) return;
    setActiveCanvasId(canvases[0]?.id ?? 'canvas-1');
  }, [activeCanvasId, canvases]);

  useEffect(() => {
    const state: PersistedWorkspaceState = {
      canvases,
      activeCanvasId,
      closedCanvases,
      canvasSequence,
      mode,
      facet,
      type,
      sort,
      thumbSize,
    };
    window.localStorage.setItem(WORKSPACE_KEY, JSON.stringify(state));
  }, [
    activeCanvasId,
    canvasSequence,
    canvases,
    closedCanvases,
    facet,
    mode,
    sort,
    thumbSize,
    type,
  ]);

  useEffect(() => {
    const toolbar = toolbarRef.current;
    if (!toolbar) return;
    const observer = new ResizeObserver(([entry]) => {
      if (entry.contentRect.width > 720) setToolbarMenuPosition(null);
    });
    observer.observe(toolbar);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const generation = hostSearchGenerationRef.current + 1;
    hostSearchGenerationRef.current = generation;
    const searchAssets = window.shadowStudio?.assets?.search;

    if (!normalizedSearch) {
      setHostSearchStatus('idle');
      setHostSearchResult(null);
      setHostSearchError(null);
      return;
    }
    if (!searchAssets) {
      setHostSearchStatus('fallback');
      setHostSearchResult(null);
      setHostSearchError(null);
      return;
    }

    setHostSearchStatus('loading');
    setHostSearchResult(null);
    setHostSearchError(null);
    const timer = window.setTimeout(() => {
      const request = {
        query: normalizedSearch,
        assetKinds: type === 'all' ? [] : [ASSET_KIND_BY_TYPE[type]],
        availabilities: hostSearchOfflineOnly ? ['OFFLINE' as const] : [],
        mediaStatuses: [],
        sort: hostSearchSort,
        limit: 200,
      };
      void Promise.resolve()
        .then(() => searchAssets(request))
        .then((result) => {
          if (hostSearchGenerationRef.current !== generation) return;
          if (result.revision !== revision) {
            setHostSearchStatus('fallback');
            setHostSearchError('检索结果已过期，已显示本地名称匹配');
            return;
          }
          const responseShapeValid =
            result.query === normalizedSearch &&
            result.sort === hostSearchSort &&
            ((result.status === 'EMPTY' && result.matches.length === 0) ||
              (result.status === 'MATCHED' && result.matches.length > 0));
          if (!responseShapeValid) {
            setHostSearchStatus('fallback');
            setHostSearchError('Host 检索结果无效，已显示本地名称匹配');
            return;
          }
          setHostSearchResult({
            signature: hostSearchSignature,
            revision: result.revision,
            assetIds: result.matches.map((match) => match.assetId),
            mode: result.mode,
            degradation: result.degradation,
          });
          setHostSearchStatus('ready');
        })
        .catch(() => {
          if (hostSearchGenerationRef.current !== generation) return;
          setHostSearchStatus('fallback');
          setHostSearchResult(null);
          setHostSearchError('Host 检索暂不可用，已显示本地名称匹配');
        });
    }, HOST_SEARCH_DEBOUNCE_MS);

    return () => {
      window.clearTimeout(timer);
      if (hostSearchGenerationRef.current === generation) {
        hostSearchGenerationRef.current += 1;
      }
    };
  }, [
    hostSearchOfflineOnly,
    hostSearchSignature,
    hostSearchSort,
    normalizedSearch,
    revision,
    type,
  ]);

  const updateActiveCanvas = (updater: (canvas: CanvasState) => CanvasState) => {
    setCanvases((current) =>
      current.map((canvas) => (canvas.id === activeCanvasId ? updater(canvas) : canvas)),
    );
  };

  const canvasAssets = useMemo(() => {
    const members = new Set(activeCanvas.assetIds);
    let items = assets.filter((asset) => members.has(asset.id));
    if (sort === 'name') items = [...items].sort((a, b) => a.name.localeCompare(b.name));
    if (sort === 'type') items = [...items].sort((a, b) => a.type.localeCompare(b.type));
    if (sort === 'duration') items = [...items].sort((a, b) => b.duration - a.duration);
    return items;
  }, [activeCanvas.assetIds, assets, sort]);

  const effectiveHostSearch =
    hostSearchResult?.signature === hostSearchSignature &&
    hostSearchResult.revision === revision
      ? hostSearchResult
      : null;

  const visibleAssets = useMemo(() => {
    let items = canvasAssets;
    if (activeBin) {
      const memberIds = new Set(activeBin.assetIds);
      items = items.filter((asset) => memberIds.has(asset.id));
    }
    if (normalizedSearch) {
      if (effectiveHostSearch) {
        const scopedAssets = new Map(items.map((asset) => [asset.id, asset]));
        const matchedIds = new Set(effectiveHostSearch.assetIds);
        if (sort === 'name' || sort === 'duration') {
          items = effectiveHostSearch.assetIds.flatMap((assetId) => {
            const asset = scopedAssets.get(assetId);
            return asset ? [asset] : [];
          });
        } else {
          items = items.filter((asset) => matchedIds.has(asset.id));
        }
      } else {
        const normalized = normalizedSearch.toLocaleLowerCase();
        items = items.filter((asset) =>
          asset.name.toLocaleLowerCase().includes(normalized),
        );
      }
    }
    if (facet === 'people') items = items.filter((asset) => asset.people.length);
    if (facet === 'quality') items = items.filter((asset) => asset.ng > 0);
    if (facet === 'ng') items = items.filter((asset) => asset.ng > 0);
    if (facet === 'offline') items = items.filter((asset) => asset.status === '离线');
    if (type !== 'all') items = items.filter((asset) => asset.type === type);
    return items;
  }, [
    activeBin,
    canvasAssets,
    effectiveHostSearch,
    facet,
    normalizedSearch,
    sort,
    type,
  ]);

  const visibleAssetIds = useMemo(
    () => new Set(visibleAssets.map((asset) => asset.id)),
    [visibleAssets],
  );
  const visibleSelectedCount = useMemo(
    () => [...selectedIds].filter((assetId) => visibleAssetIds.has(assetId)).length,
    [selectedIds, visibleAssetIds],
  );
  const offlineVisibleCount = useMemo(
    () => visibleAssets.filter((asset) => asset.status === '离线').length,
    [visibleAssets],
  );
  useEffect(() => {
    const viewport = collectionViewportRef.current;
    if (!viewport) return;
    const updateColumns = () => {
      const availableWidth = Math.max(1, viewport.clientWidth - 20);
      setGridColumns(Math.max(1, Math.floor((availableWidth + 8) / (thumbSize + 8))));
    };
    updateColumns();
    const observer = new ResizeObserver(updateColumns);
    observer.observe(viewport);
    return () => observer.disconnect();
  }, [mode, thumbSize]);
  const virtualWindow = useVirtualWindow(
    visibleAssets.length,
    mode === 'grid' ? Math.round(thumbSize * 0.58) + 58 : 28,
    gridColumns,
    collectionViewportRef,
  );
  const virtualAssets =
    mode === 'freeform'
      ? visibleAssets
      : visibleAssets.slice(virtualWindow.start, virtualWindow.end);

  const raiseAsset = (assetId: string) => {
    updateActiveCanvas((canvas) => {
      const maxZ = Math.max(
        0,
        ...canvas.assetIds.map(
          (id, index) => (canvas.positions[id] ?? nextPosition(index)).z,
        ),
      );
      const current = canvas.positions[assetId] ?? nextPosition(canvas.assetIds.indexOf(assetId));
      const topCount = canvas.assetIds.filter(
        (id, index) => (canvas.positions[id] ?? nextPosition(index)).z === maxZ,
      ).length;
      if (current.z === maxZ && topCount === 1) return canvas;
      return {
        ...canvas,
        positions: {
          ...canvas.positions,
          [assetId]: { ...current, z: maxZ + 1 },
        },
      };
    });
  };

  const commitSelection = (ids: Set<string>, primaryId: string | null) => {
    const next = new Set(
      [...ids].filter((assetId) => activeCanvas.assetIds.includes(assetId)),
    );
    const primary =
      primaryId && next.has(primaryId) ? primaryId : (next.values().next().value ?? null);
    setSelectedIds(next);
    updateActiveCanvas((canvas) => ({
      ...canvas,
      selectedAssetIds: [...next],
      primaryAssetId: primary,
    }));
    localSelectionRef.current =
      primary && primary !== selectedAssetId ? `${activeCanvasId}:${primary}` : null;
    onSelectAsset(primary);
    if (primary) raiseAsset(primary);
  };

  const selectAsset = (assetId: string, additive = false) => {
    if (!visibleAssetIds.has(assetId)) return;
    const next = additive ? new Set(selectedIds) : new Set<string>();
    if (additive && next.has(assetId)) next.delete(assetId);
    else next.add(assetId);
    const primary = next.has(assetId) ? assetId : (next.values().next().value ?? null);
    commitSelection(next, primary);
  };

  useEffect(() => {
    const memberIds = new Set(activeCanvas.assetIds);
    const storedIds = activeCanvas.selectedAssetIds.filter((id) => memberIds.has(id));
    const storedPrimary =
      activeCanvas.primaryAssetId && storedIds.includes(activeCanvas.primaryAssetId)
        ? activeCanvas.primaryAssetId
        : (storedIds[0] ?? null);

    if (!initialSelectionSyncedRef.current) {
      initialSelectionSyncedRef.current = true;
      const initialIds = new Set(
        storedIds.length
          ? storedIds
          : selectedAssetId && memberIds.has(selectedAssetId)
            ? [selectedAssetId]
            : [],
      );
      const initialPrimary =
        storedPrimary && initialIds.has(storedPrimary)
          ? storedPrimary
          : (initialIds.values().next().value ?? null);
      setSelectedIds(initialIds);
      updateActiveCanvas((canvas) => ({
        ...canvas,
        selectedAssetIds: [...initialIds],
        primaryAssetId: initialPrimary,
      }));
      if (initialPrimary && initialPrimary !== selectedAssetId) {
        localSelectionRef.current = `${activeCanvasId}:${initialPrimary}`;
        onSelectAsset(initialPrimary);
      }
      return;
    }

    if (previousCanvasIdRef.current !== activeCanvasId) {
      previousCanvasIdRef.current = activeCanvasId;
      const restored = new Set(storedIds);
      setSelectedIds(restored);
      localSelectionRef.current =
        storedPrimary && storedPrimary !== selectedAssetId
          ? `${activeCanvasId}:${storedPrimary}`
          : null;
      onSelectAsset(storedPrimary);
      return;
    }

    if (!selectedAssetId) {
      setSelectedIds(new Set());
      localSelectionRef.current = null;
      updateActiveCanvas((canvas) => ({
        ...canvas,
        selectedAssetIds: [],
        primaryAssetId: null,
      }));
      return;
    }

    const key = `${activeCanvasId}:${selectedAssetId}`;
    if (localSelectionRef.current === key) {
      localSelectionRef.current = null;
      return;
    }

    if (!memberIds.has(selectedAssetId)) {
      setSelectedIds(new Set());
      updateActiveCanvas((canvas) => ({
        ...canvas,
        selectedAssetIds: [],
        primaryAssetId: null,
      }));
      return;
    }

    setSelectedIds(new Set([selectedAssetId]));
    updateActiveCanvas((canvas) => ({
      ...canvas,
      selectedAssetIds: [selectedAssetId],
      primaryAssetId: selectedAssetId,
    }));
    raiseAsset(selectedAssetId);
  }, [activeCanvasId, activeCanvas.assetIds, selectedAssetId]);

  const beginAssetDrag = (event: React.PointerEvent, assetId: string) => {
    if (event.button !== 0) return;
    event.stopPropagation();
    event.preventDefault();
    if (!visibleAssetIds.has(assetId)) return;

    let next = new Set(selectedIds);
    if (event.shiftKey) {
      if (next.has(assetId)) next.delete(assetId);
      else next.add(assetId);
    } else if (!next.has(assetId)) {
      next = new Set([assetId]);
    }
    const primary = next.has(assetId) ? assetId : (next.values().next().value ?? null);
    commitSelection(next, primary);
    if (!next.has(assetId)) return;

    const dragIds = [...next];
    const originals = Object.fromEntries(
      dragIds.map((id) => [
        id,
        {
          x:
            activeCanvas.positions[id]?.x ??
            nextPosition(activeCanvas.assetIds.indexOf(id)).x,
          y:
            activeCanvas.positions[id]?.y ??
            nextPosition(activeCanvas.assetIds.indexOf(id)).y,
        },
      ]),
    );
    dragRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      originals,
    };
    setDraggingIds(new Set(dragIds));
    event.currentTarget.setPointerCapture(event.pointerId);
  };

  const moveAssetDrag = (event: React.PointerEvent) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    const dx = (event.clientX - drag.startX) / activeCanvas.transform.scale;
    const dy = (event.clientY - drag.startY) / activeCanvas.transform.scale;
    updateActiveCanvas((canvas) => {
      const positions = { ...canvas.positions };
      Object.entries(drag.originals).forEach(([id, original]) => {
        const current =
          positions[id] ?? nextPosition(canvas.assetIds.indexOf(id));
        positions[id] = {
          ...current,
          x: clamp(original.x + dx, 0, 2240),
          y: clamp(original.y + dy, 0, 1260),
        };
      });
      return { ...canvas, positions };
    });
  };

  const endAssetDrag = (event: React.PointerEvent) => {
    if (!dragRef.current || dragRef.current.pointerId !== event.pointerId) return;
    dragRef.current = null;
    setDraggingIds(new Set());
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
  };

  const cancelZoomAnimation = () => {
    const animation = zoomAnimationRef.current;
    if (animation) window.cancelAnimationFrame(animation.frameId);
    zoomAnimationRef.current = null;
  };

  const beginPan = (event: React.PointerEvent) => {
    cancelZoomAnimation();
    if ((event.target as Element).closest('.canvas-controls')) return;
    if (event.button !== 1) {
      if (event.button !== 0) return;
      event.preventDefault();
      const viewport = viewportRef.current;
      if (!viewport) return;
      const rect = viewport.getBoundingClientRect();
      marqueeRef.current = {
        pointerId: event.pointerId,
        startX: event.clientX - rect.left,
        startY: event.clientY - rect.top,
        additive: event.shiftKey,
      };
      setSelectionMarquee({
        left: event.clientX - rect.left,
        top: event.clientY - rect.top,
        width: 0,
        height: 0,
      });
      viewport.setPointerCapture(event.pointerId);
      return;
    }
    event.preventDefault();
    const viewport = viewportRef.current;
    if (!viewport) return;
    panRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      originX: activeCanvas.transform.x,
      originY: activeCanvas.transform.y,
    };
    setIsPanning(true);
    viewport.setPointerCapture(event.pointerId);
  };

  const movePan = (event: React.PointerEvent<HTMLDivElement>) => {
    const marquee = marqueeRef.current;
    if (marquee && marquee.pointerId === event.pointerId) {
      const viewport = viewportRef.current;
      if (!viewport) return;
      const rect = viewport.getBoundingClientRect();
      const x = clamp(event.clientX - rect.left, 0, rect.width);
      const y = clamp(event.clientY - rect.top, 0, rect.height);
      setSelectionMarquee({
        left: Math.min(marquee.startX, x),
        top: Math.min(marquee.startY, y),
        width: Math.abs(x - marquee.startX),
        height: Math.abs(y - marquee.startY),
      });
      return;
    }
    const pan = panRef.current;
    if (!pan || pan.pointerId !== event.pointerId) return;
    updateActiveCanvas((canvas) => ({
      ...canvas,
      transform: {
        ...canvas.transform,
        x: pan.originX + event.clientX - pan.startX,
        y: pan.originY + event.clientY - pan.startY,
      },
    }));
  };

  const endPan = (event: React.PointerEvent<HTMLDivElement>) => {
    const marquee = marqueeRef.current;
    if (marquee && marquee.pointerId === event.pointerId) {
      const viewport = viewportRef.current;
      if (!viewport) return;
      const rect = viewport.getBoundingClientRect();
      const endX = clamp(event.clientX - rect.left, 0, rect.width);
      const endY = clamp(event.clientY - rect.top, 0, rect.height);
      const box = {
        left: Math.min(marquee.startX, endX),
        top: Math.min(marquee.startY, endY),
        right: Math.max(marquee.startX, endX),
        bottom: Math.max(marquee.startY, endY),
      };
      const next = marquee.additive ? new Set(selectedIds) : new Set<string>();
      viewport.querySelectorAll<HTMLElement>('.asset-card').forEach((node) => {
        if (node.dataset.filteredOut === 'true') return;
        const cardRect = node.getBoundingClientRect();
        const local = {
          left: cardRect.left - rect.left,
          top: cardRect.top - rect.top,
          right: cardRect.right - rect.left,
          bottom: cardRect.bottom - rect.top,
        };
        if (
          local.right >= box.left &&
          local.left <= box.right &&
          local.bottom >= box.top &&
          local.top <= box.bottom
        ) {
          const assetId = node.dataset.assetId;
          if (assetId) next.add(assetId);
        }
      });
      commitSelection(next, next.values().next().value ?? null);
      marqueeRef.current = null;
      setSelectionMarquee(null);
      if (event.currentTarget.hasPointerCapture(event.pointerId)) {
        event.currentTarget.releasePointerCapture(event.pointerId);
      }
      return;
    }
    if (!panRef.current || panRef.current.pointerId !== event.pointerId) return;
    panRef.current = null;
    setIsPanning(false);
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
  };

  const cancelCanvasPointer = (event: React.PointerEvent<HTMLDivElement>) => {
    if (marqueeRef.current?.pointerId === event.pointerId) {
      marqueeRef.current = null;
      setSelectionMarquee(null);
      if (event.currentTarget.hasPointerCapture(event.pointerId)) {
        event.currentTarget.releasePointerCapture(event.pointerId);
      }
      return;
    }
    endPan(event);
  };

  const zoomCanvas = (delta: number, clientX?: number, clientY?: number) => {
    const viewport = viewportRef.current;
    if (!viewport) return;
    const currentCanvas = activeCanvasRef.current;
    const rect = viewport.getBoundingClientRect();
    const anchorX = clientX == null ? rect.width / 2 : clientX - rect.left;
    const anchorY = clientY == null ? rect.height / 2 : clientY - rect.top;
    const currentAnimation = zoomAnimationRef.current;
    const baseScale =
      currentAnimation?.canvasId === currentCanvas.id
        ? currentAnimation.targetScale
        : currentCanvas.transform.scale;
    const targetScale = clamp(
      Math.round((baseScale + delta) * 100) / 100,
      MIN_CANVAS_SCALE,
      MAX_CANVAS_SCALE,
    );
    if (targetScale === baseScale) return;

    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      cancelZoomAnimation();
      updateActiveCanvas((canvas) => {
        const worldX = (anchorX - canvas.transform.x) / canvas.transform.scale;
        const worldY = (anchorY - canvas.transform.y) / canvas.transform.scale;
        return {
          ...canvas,
          transform: {
            scale: targetScale,
            x: anchorX - worldX * targetScale,
            y: anchorY - worldY * targetScale,
          },
        };
      });
      return;
    }

    if (currentAnimation?.canvasId === currentCanvas.id) {
      currentAnimation.targetScale = targetScale;
      currentAnimation.anchorX = anchorX;
      currentAnimation.anchorY = anchorY;
      return;
    }

    const animation = {
      frameId: 0,
      canvasId: currentCanvas.id,
      targetScale,
      anchorX,
      anchorY,
      scale: currentCanvas.transform.scale,
      x: currentCanvas.transform.x,
      y: currentCanvas.transform.y,
    };
    zoomAnimationRef.current = animation;

    const animate = () => {
      if (zoomAnimationRef.current !== animation) return;
      const difference = animation.targetScale - animation.scale;
      const nextScale =
        Math.abs(difference) <= CANVAS_ZOOM_FRAME_STEP
          ? animation.targetScale
          : animation.scale + Math.sign(difference) * CANVAS_ZOOM_FRAME_STEP;
      const worldX = (animation.anchorX - animation.x) / animation.scale;
      const worldY = (animation.anchorY - animation.y) / animation.scale;
      animation.x = animation.anchorX - worldX * nextScale;
      animation.y = animation.anchorY - worldY * nextScale;
      animation.scale = nextScale;
      updateActiveCanvas((canvas) => ({
        ...canvas,
        transform: {
          scale: animation.scale,
          x: animation.x,
          y: animation.y,
        },
      }));
      if (animation.scale === animation.targetScale) {
        zoomAnimationRef.current = null;
        return;
      }
      animation.frameId = window.requestAnimationFrame(animate);
    };

    animation.frameId = window.requestAnimationFrame(animate);
  };

  useEffect(() => {
    if (mode !== 'freeform') return;
    const viewport = viewportRef.current;
    if (!viewport) return;
    const handleWheel = (event: WheelEvent) => {
      event.preventDefault();
      wheelDeltaRef.current += clamp(event.deltaY, -100, 100);
      if (Math.abs(wheelDeltaRef.current) < 50) return;
      const direction = wheelDeltaRef.current < 0 ? 1 : -1;
      wheelDeltaRef.current = 0;
      zoomCanvas(direction * CANVAS_ZOOM_STEP, event.clientX, event.clientY);
    };
    viewport.addEventListener('wheel', handleWheel, { passive: false });
    return () => {
      viewport.removeEventListener('wheel', handleWheel);
      wheelDeltaRef.current = 0;
      cancelZoomAnimation();
    };
  }, [activeCanvasId, mode]);

  const autoArrange = () => {
    const items = visibleAssets;
    if (!items.length) {
      onToast('当前条件下没有可排列的素材');
      return;
    }
    if (arrangeTimerRef.current) window.clearTimeout(arrangeTimerRef.current);
    setAutoArranging(true);
    window.requestAnimationFrame(() => {
      window.requestAnimationFrame(() => {
        updateActiveCanvas((canvas) => {
          const maxZ = Math.max(
            0,
            ...Object.values(canvas.positions).map((item) => item.z),
          );
          const positions = { ...canvas.positions };
          items.forEach((asset, index) => {
            positions[asset.id] = {
              x: 44 + (index % 4) * (thumbSize + 34),
              y: 44 + Math.floor(index / 4) * (thumbSize * 0.7 + 88),
              z: maxZ + index + 1,
            };
          });
          return { ...canvas, positions };
        });
      });
    });
    arrangeTimerRef.current = window.setTimeout(() => {
      setAutoArranging(false);
      arrangeTimerRef.current = null;
    }, 260);
    onToast('已按当前筛选条件自动排列');
  };

  const fitCanvas = () => {
    const viewport = viewportRef.current;
    if (!viewport || !canvasAssets.length) return;
    cancelZoomAnimation();
    const positions = canvasAssets.map(
      (asset) =>
        activeCanvas.positions[asset.id] ??
        nextPosition(activeCanvas.assetIds.indexOf(asset.id)),
    );
    const minX = Math.min(...positions.map((item) => item.x));
    const minY = Math.min(...positions.map((item) => item.y));
    const maxX = Math.max(...positions.map((item) => item.x + thumbSize));
    const maxY = Math.max(...positions.map((item) => item.y + thumbSize * 0.72 + 58));
    const width = Math.max(1, maxX - minX);
    const height = Math.max(1, maxY - minY);
    const scale = clamp(
      Math.min((viewport.clientWidth - 80) / width, (viewport.clientHeight - 80) / height),
      0.45,
      1.35,
    );
    updateActiveCanvas((canvas) => ({
      ...canvas,
      transform: {
        scale,
        x: (viewport.clientWidth - width * scale) / 2 - minX * scale,
        y: (viewport.clientHeight - height * scale) / 2 - minY * scale,
      },
    }));
  };

  const addAssetIds = (assetIds: string[], clientX?: number, clientY?: number) => {
    const validAssetIds = [...new Set(assetIds.filter((id) => knownAssetIds.has(id)))];
    if (!validAssetIds.length) {
      onToast('拖入内容不包含可用素材');
      return;
    }
    const uniqueIds = validAssetIds.filter((id) => !activeCanvas.assetIds.includes(id));
    if (!uniqueIds.length) {
      onToast('素材已在当前画布');
      return;
    }
    const primaryId = uniqueIds[0];
    const viewport = viewportRef.current;
    updateActiveCanvas((canvas) => {
      let worldX = 54;
      let worldY = 54;
      if (viewport && clientX != null && clientY != null) {
        const rect = viewport.getBoundingClientRect();
        worldX = (clientX - rect.left - canvas.transform.x) / canvas.transform.scale;
        worldY = (clientY - rect.top - canvas.transform.y) / canvas.transform.scale;
      }
      const maxZ = Math.max(0, ...Object.values(canvas.positions).map((item) => item.z));
      const positions = { ...canvas.positions };
      uniqueIds.forEach((id, index) => {
        positions[id] = {
          x: worldX + (index % 3) * 28,
          y: worldY + Math.floor(index / 3) * 28,
          z: maxZ + index + 1,
        };
      });
      const primaryPosition =
        positions[primaryId] ?? nextPosition(canvas.assetIds.length + uniqueIds.length);
      positions[primaryId] = {
        ...primaryPosition,
        z: maxZ + uniqueIds.length + 1,
      };
      return {
        ...canvas,
        assetIds: [...canvas.assetIds, ...uniqueIds],
        positions,
        selectedAssetIds: uniqueIds,
        primaryAssetId: primaryId,
      };
    });
    setSelectedIds(new Set(uniqueIds));
    localSelectionRef.current =
      primaryId !== selectedAssetId ? `${activeCanvasId}:${primaryId}` : null;
    onSelectAsset(primaryId);
    onToast(`已向画布添加 ${uniqueIds.length} 项素材`);
  };

  const createCanvas = () => {
    const nextSequence = canvasSequence + 1;
    const id = `canvas-${nextSequence}`;
    const assetIds = pickDefaultAssetIds(assets);
    const canvas: CanvasState = {
      id,
      label: `素材画布 ${nextSequence}`,
      assetIds,
      positions: cloneInitialPositions(initialPositions, assetIds),
      transform: { x: 0, y: 0, scale: 1 },
      selectedAssetIds: [],
      primaryAssetId: null,
    };
    setCanvasSequence(nextSequence);
    setCanvases((current) => [...current, canvas]);
    setActiveCanvasId(id);
    setEnteringCanvasId(id);
    window.setTimeout(() => setEnteringCanvasId(null), 220);
    onToast(`已新增「${canvas.label}」`);
  };

  const closeCanvas = (id: string) => {
    if (canvases.length === 1 || closingCanvasId) {
      onToast('至少保留一个素材画布');
      return;
    }
    const index = canvases.findIndex((canvas) => canvas.id === id);
    if (index < 0) return;
    setClosingCanvasId(id);
    window.setTimeout(() => {
      setCanvases((current) => {
        const liveIndex = current.findIndex((canvas) => canvas.id === id);
        if (liveIndex < 0) return current;
        const closing = current[liveIndex];
        const next = current.filter((canvas) => canvas.id !== id);
        setClosedCanvases((closed) => [{ canvas: closing, index: liveIndex }, ...closed]);
        if (activeCanvasId === id) {
          setActiveCanvasId(next[Math.min(liveIndex, next.length - 1)].id);
        }
        return next;
      });
      setClosingCanvasId(null);
    }, 170);
  };

  const reopenCanvas = () => {
    const entry = closedCanvases[0];
    if (!entry) return;
    setClosedCanvases((current) => current.slice(1));
    setCanvases((current) => {
      const next = [...current];
      next.splice(clamp(entry.index, 0, next.length), 0, entry.canvas);
      return next;
    });
    setActiveCanvasId(entry.canvas.id);
    setEnteringCanvasId(entry.canvas.id);
    window.setTimeout(() => setEnteringCanvasId(null), 220);
    onToast(`已重新打开「${entry.canvas.label}」`);
  };

  const removeFromCanvas = (assetIds: string[]) => {
    const removeIds = new Set(
      assetIds.filter((assetId) => activeCanvas.assetIds.includes(assetId)),
    );
    if (!removeIds.size) return;
    const next = new Set([...selectedIds].filter((assetId) => !removeIds.has(assetId)));
    const primary =
      activeCanvas.primaryAssetId && next.has(activeCanvas.primaryAssetId)
        ? activeCanvas.primaryAssetId
        : (next.values().next().value ?? null);
    setSelectedIds(next);
    localSelectionRef.current =
      primary && primary !== selectedAssetId ? `${activeCanvasId}:${primary}` : null;
    onSelectAsset(primary);
    updateActiveCanvas((canvas) => ({
      ...canvas,
      assetIds: canvas.assetIds.filter((id) => !removeIds.has(id)),
      positions: Object.fromEntries(
        Object.entries(canvas.positions).filter(([id]) => !removeIds.has(id)),
      ),
      selectedAssetIds: [...next],
      primaryAssetId: primary,
    }));
    onToast(`已从当前画布移除 ${removeIds.size} 项素材`);
  };

  const contextAction = (action: string) => {
    const current = context;
    setContext(null);
    if (!current) return;
    if (action === 'preview' && current.assetId) {
      selectAsset(current.assetId);
      return;
    }
    if (action === 'remove' && current.assetId) {
      removeFromCanvas(current.assetIds?.length ? current.assetIds : [current.assetId]);
      return;
    }
    if (action === 'arrange') autoArrange();
    if (action === 'fit') fitCanvas();
    if (action === 'new') createCanvas();
  };

  useEffect(() => {
    if (!command || command.id === lastCommandRef.current) return;
    lastCommandRef.current = command.id;
    if (command.action === 'new-canvas') createCanvas();
    if (command.action === 'auto-arrange') autoArrange();
    if (command.action === 'fit-canvas') fitCanvas();
  }, [command]);

  useEffect(
    () => () => {
      if (arrangeTimerRef.current) window.clearTimeout(arrangeTimerRef.current);
      cancelZoomAnimation();
    },
    [],
  );

  return (
    <section
      className="media-workspace"
      aria-label="素材画布"
      data-active-bin-id={activeBin?.id ?? ''}
      data-search-state={normalizedSearch ? hostSearchStatus : 'idle'}
      data-search-mode={effectiveHostSearch?.mode ?? ''}
      data-search-degradation={effectiveHostSearch?.degradation ?? ''}
    >
      <PanelHeader className="canvas-tab-header">
        <div className="canvas-tabs" role="tablist" aria-label="素材画布标签">
          {canvases.map((canvas) => (
            <div
              className={`canvas-tab ${activeCanvasId === canvas.id ? 'active' : ''} ${
                closingCanvasId === canvas.id ? 'leaving' : ''
              } ${enteringCanvasId === canvas.id ? 'entering' : ''}`}
              key={canvas.id}
            >
              <button
                type="button"
                role="tab"
                aria-selected={activeCanvasId === canvas.id}
                className="canvas-tab-main"
                onClick={() => setActiveCanvasId(canvas.id)}
                onContextMenu={(event) => {
                  event.preventDefault();
                  setActiveCanvasId(canvas.id);
                  setContext({
                    mouseX: event.clientX + 2,
                    mouseY: event.clientY - 6,
                    kind: 'surface',
                  });
                }}
              >
                <span>{canvas.label}</span>
              </button>
              {canvases.length > 1 ? (
                <button
                  type="button"
                  className="canvas-tab-close"
                  aria-label={`关闭${canvas.label}`}
                  onClick={() => closeCanvas(canvas.id)}
                >
                  <X size={12} />
                </button>
              ) : null}
            </div>
          ))}
        </div>
        <ToolButton label="新增素材画布" icon={Plus} compact onClick={createCanvas} />
        <ToolButton
          label={
            closedCanvases[0]
              ? `重新打开「${closedCanvases[0].canvas.label}」`
              : '没有最近关闭的画布'
          }
          icon={Redo2}
          compact
          disabled={!closedCanvases.length}
          onClick={reopenCanvas}
        />
      </PanelHeader>

      <div className="asset-toolbar" ref={toolbarRef}>
        <div className="asset-toolbar-primary">
          <div className="asset-search">
            <Search size={13} />
            <input
              type="search"
              value={search}
              placeholder="搜索本画布…"
              onChange={(event) => setSearch(event.target.value)}
            />
          </div>
          <div className="filter-group" aria-label="素材筛选">
            {(
              [
                ['people', '人物'],
                ['quality', '质量'],
                ['ng', 'NG'],
                ['offline', '离线'],
              ] as const
            ).map(([value, label]) => (
              <button
                className={`filter-button ${facet === value ? 'active' : ''}`}
                type="button"
                key={value}
                onClick={() => setFacet((current) => (current === value ? null : value))}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="asset-toolbar-secondary">
          <div className="toolbar-filter-group">
            <span className="toolbar-label">范围</span>
            <Select
              size="small"
              value={type}
              className="toolbar-select type-select"
              onChange={(event: SelectChangeEvent) =>
                setType(event.target.value as 'all' | AssetType)
              }
              aria-label="素材类型"
            >
              <MenuItem value="all">全部类型</MenuItem>
              <MenuItem value="视频">视频</MenuItem>
              <MenuItem value="音频">音频</MenuItem>
              <MenuItem value="图片">图片</MenuItem>
              <MenuItem value="文档">文档</MenuItem>
            </Select>
            <Select
              size="small"
              value={sort}
              className="toolbar-select sort-select"
              onChange={(event: SelectChangeEvent) =>
                setSort(event.target.value as typeof sort)
              }
              aria-label="素材排序"
            >
              <MenuItem value="manual">画布顺序</MenuItem>
              <MenuItem value="name">名称</MenuItem>
              <MenuItem value="type">类型</MenuItem>
              <MenuItem value="duration">时长</MenuItem>
            </Select>
          </div>
          <span
            className="toolbar-summary"
            aria-live="polite"
            title={hostSearchError ?? undefined}
          >
            {visibleAssets.length}/{activeCanvas.assetIds.length}
            {activeBin ? ` · ${activeBin.label}` : ''}
            {visibleSelectedCount ? ` · 已选 ${visibleSelectedCount}` : ''}
            {normalizedSearch && hostSearchStatus === 'loading' ? ' · 检索中' : ''}
            {normalizedSearch && hostSearchStatus === 'fallback' && hostSearchError
              ? ' · 本地回退'
              : ''}
          </span>
        </div>

        <div className="asset-toolbar-actions">
          <div className="view-switcher" role="group" aria-label="素材视图">
            <ToolButton
              label="自由画布"
              icon={MousePointer2}
              active={mode === 'freeform'}
              compact
              onClick={() => setMode('freeform')}
            />
            <ToolButton
              label="网格视图"
              icon={Grid2X2}
              active={mode === 'grid'}
              compact
              onClick={() => setMode('grid')}
            />
            <ToolButton
              label="列表视图"
              icon={List}
              active={mode === 'list'}
              compact
              onClick={() => setMode('list')}
            />
          </div>
          <ToolButton label="按当前条件自动排列" icon={Sparkles} compact onClick={autoArrange} />
          <span className="toolbar-overflow-control">
            <ToolButton
              label="筛选、排序与缩略图设置"
              icon={SlidersHorizontal}
              compact
              onClick={(event) => {
                const rect = event.currentTarget.getBoundingClientRect();
                setToolbarMenuPosition({
                  top: Math.round(rect.bottom + 4),
                  left: Math.round(rect.right),
                });
              }}
            />
          </span>
          <div className="thumb-control" title="缩略图大小">
            <span>尺寸</span>
            <Slider
              size="small"
              min={104}
              max={200}
              step={8}
              value={thumbSize}
              onChange={(_, value) => setThumbSize(value as number)}
              aria-label="缩略图大小"
            />
          </div>
        </div>
      </div>

      <div
        className={`asset-content mode-${mode} ${dropActive ? 'drop-active' : ''}`}
        onDragOver={(event) => {
          if (
            event.dataTransfer.types.includes(TREE_MIME) ||
            event.dataTransfer.types.includes('text/plain')
          ) {
            event.preventDefault();
            event.dataTransfer.dropEffect = 'copy';
            setDropActive(true);
          }
        }}
        onDragLeave={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget as Node)) setDropActive(false);
        }}
        onDrop={(event) => {
          event.preventDefault();
          setDropActive(false);
          try {
            const raw = event.dataTransfer.getData(TREE_MIME);
            const payload = JSON.parse(raw) as
              | { kind: 'asset'; id: string }
              | { kind: 'bin'; id: string; assetIds?: string[] };
            if (payload.kind === 'asset') {
              addAssetIds([payload.id], event.clientX, event.clientY);
            } else {
              const bin = bins.find((item) => item.id === payload.id);
              addAssetIds(
                payload.assetIds ?? bin?.assetIds ?? [],
                event.clientX,
                event.clientY,
              );
            }
          } catch {
            const id = event.dataTransfer.getData('text/plain');
            if (assets.some((asset) => asset.id === id)) {
              addAssetIds([id], event.clientX, event.clientY);
            }
          }
        }}
      >
        {projectionStatus === 'loading' ? (
          <div
            className={`asset-runtime-status ${
              hostSnapshotReady ? 'is-refreshing' : 'is-loading'
            }`}
            role="status"
            aria-live="polite"
          >
            <LoaderCircle className="spinning" size={14} />
            <span>
              {hostSnapshotReady ? '正在刷新素材投影' : '正在读取素材投影'}
            </span>
          </div>
        ) : null}

        {projectionStatus === 'degraded' ? (
          <div className="asset-runtime-status is-error" role="alert">
            <AlertTriangle size={14} />
            <span title={projectionError ?? undefined}>
              素材投影读取失败，已保留上一次可用内容
            </span>
            <button
              type="button"
              onClick={() => {
                void reloadFromHost().catch(() => {
                  onToast('素材投影重试失败，已继续保留当前内容');
                });
              }}
            >
              <RefreshCw size={12} />
              重试
            </button>
          </div>
        ) : null}

        {projectionStatus !== 'loading' &&
        projectionStatus !== 'degraded' &&
        offlineVisibleCount > 0 ? (
          <div className="asset-runtime-status is-offline" role="status">
            <AlertTriangle size={14} />
            <span>
              当前结果包含 {offlineVisibleCount} 项离线素材，可整理但无法读取媒体
            </span>
          </div>
        ) : null}

        {mode === 'freeform' ? (
          <div
            className={`canvas-viewport ${isPanning ? 'panning' : ''}`}
            ref={viewportRef}
            onPointerDown={beginPan}
            onPointerMove={movePan}
            onPointerUp={endPan}
            onPointerCancel={cancelCanvasPointer}
            onContextMenu={(event) => {
              if ((event.target as Element).closest('.asset-card')) return;
              event.preventDefault();
              setContext({
                mouseX: event.clientX + 2,
                mouseY: event.clientY - 6,
                kind: 'surface',
              });
            }}
          >
            <div
              className={`canvas-world ${autoArranging ? 'auto-arranging' : ''}`}
              style={{
                transform: `translate(${activeCanvas.transform.x}px, ${activeCanvas.transform.y}px) scale(${activeCanvas.transform.scale})`,
              }}
            >
              {canvasAssets.map((asset) => {
                const position =
                  activeCanvas.positions[asset.id] ??
                  nextPosition(activeCanvas.assetIds.indexOf(asset.id));
                const filteredOut = !visibleAssetIds.has(asset.id);
                return (
                  <article
                    className={`asset-card ${
                      selectedIds.has(asset.id) ? 'selected' : ''
                    } ${draggingIds.has(asset.id) ? 'dragging' : ''} ${
                      filteredOut ? 'filtered-out' : ''
                    }`}
                    key={asset.id}
                    role="button"
                    tabIndex={filteredOut ? -1 : 0}
                    aria-label={`选择素材 ${asset.name}`}
                    aria-pressed={selectedIds.has(asset.id)}
                    aria-disabled={filteredOut}
                    data-asset-id={asset.id}
                    data-filtered-out={filteredOut}
                    style={{
                      left: position.x,
                      top: position.y,
                      zIndex: position.z,
                      width: thumbSize,
                    }}
                    onPointerDown={(event) => beginAssetDrag(event, asset.id)}
                    onPointerMove={moveAssetDrag}
                    onPointerUp={endAssetDrag}
                    onPointerCancel={endAssetDrag}
                    onKeyDown={(event) => {
                      if (filteredOut) return;
                      if (event.key === 'Enter' || event.key === ' ') {
                        event.preventDefault();
                        selectAsset(asset.id, event.shiftKey);
                      }
                    }}
                    onContextMenu={(event) => {
                      event.preventDefault();
                      event.stopPropagation();
                      if (filteredOut) return;
                      const contextSelection = selectedIds.has(asset.id)
                        ? new Set(selectedIds)
                        : new Set([asset.id]);
                      commitSelection(contextSelection, asset.id);
                      setContext({
                        mouseX: event.clientX + 2,
                        mouseY: event.clientY - 6,
                        kind: 'asset',
                        assetId: asset.id,
                        assetIds: [...contextSelection],
                      });
                    }}
                  >
                    <div
                      className="asset-thumbnail"
                      style={{ height: Math.round(thumbSize * 0.58) }}
                    >
                      {thumbnailUrls[asset.id] || asset.media ? (
                        <img
                          src={thumbnailUrls[asset.id] ?? asset.media}
                          alt=""
                          draggable={false}
                        />
                      ) : fileIcon(asset)}
                      <span className="asset-type-icon">{fileIcon(asset)}</span>
                      {asset.status === '离线' ? <span className="offline-label">离线</span> : null}
                    </div>
                    <div className="asset-card-copy">
                      <strong title={asset.name}>{asset.name}</strong>
                      <small>
                        {asset.type}
                        {asset.duration ? ` · ${formatTimecode(asset.duration)}` : ''}
                      </small>
                    </div>
                  </article>
                );
              })}
            </div>
            {selectionMarquee ? (
              <div
                className="selection-marquee"
                style={{
                  left: selectionMarquee.left,
                  top: selectionMarquee.top,
                  width: selectionMarquee.width,
                  height: selectionMarquee.height,
                }}
              />
            ) : null}

            <div className="canvas-controls">
              <ToolButton
                label="缩小"
                icon={ZoomOut}
                compact
                onClick={() => zoomCanvas(-CANVAS_ZOOM_STEP)}
              />
              <span className="zoom-readout">
                {Math.round(activeCanvas.transform.scale * 100)}%
              </span>
              <ToolButton
                label="放大"
                icon={ZoomIn}
                compact
                onClick={() => zoomCanvas(CANVAS_ZOOM_STEP)}
              />
              <ToolButton label="适配全部素材" icon={Maximize} compact onClick={fitCanvas} />
            </div>
            <div className="drop-hint">释放以添加到当前素材画布</div>
          </div>
        ) : null}

        {mode === 'grid' ? (
          <div
            className="asset-grid"
            ref={collectionViewportRef}
            data-virtualized="true"
            style={{ gridTemplateColumns: `repeat(${gridColumns}, minmax(0, 1fr))` }}
          >
            <div className="asset-virtual-spacer" style={{ height: virtualWindow.totalSize }}>
              <div
                className="asset-virtual-window"
                style={{
                  transform: `translateY(${virtualWindow.offset}px)`,
                  gridAutoRows: `${Math.round(thumbSize * 0.58) + 58}px`,
                  gridTemplateColumns: `repeat(${gridColumns}, minmax(0, 1fr))`,
                }}
              >
                {virtualAssets.map((asset) => (
                  <button
                    type="button"
                    className={`grid-asset ${selectedIds.has(asset.id) ? 'selected' : ''}`}
                    key={asset.id}
                    onClick={(event) => selectAsset(asset.id, event.shiftKey)}
                  >
                    <span className="grid-thumb" style={{ height: Math.round(thumbSize * 0.58) }}>
                      {thumbnailUrls[asset.id] || asset.media ? (
                        <img src={thumbnailUrls[asset.id] ?? asset.media} alt="" />
                      ) : fileIcon(asset)}
                    </span>
                    <strong>{asset.name}</strong>
                    <small>{asset.type} · {asset.size}</small>
                  </button>
                ))}
              </div>
            </div>
          </div>
        ) : null}

        {mode === 'list' ? (
          <div className="asset-list-view" ref={collectionViewportRef} data-virtualized="true">
            <div className="asset-list-head">
              <span>名称</span>
              <span>类型</span>
              <span>时长</span>
              <span>状态</span>
              <span>更新时间</span>
            </div>
            <div className="asset-virtual-spacer" style={{ height: virtualWindow.totalSize }}>
              <div
                className="asset-virtual-window"
                style={{
                  transform: `translateY(${virtualWindow.offset}px)`,
                  gridAutoRows: `${Math.round(thumbSize * 0.58) + 58}px`,
                  gridTemplateColumns: `repeat(${gridColumns}, minmax(0, 1fr))`,
                }}
              >
                {virtualAssets.map((asset) => (
                  <button
                    type="button"
                    className={`asset-list-row ${selectedIds.has(asset.id) ? 'selected' : ''}`}
                    key={asset.id}
                    onClick={(event) => selectAsset(asset.id, event.shiftKey)}
                  >
                    <span>{fileIcon(asset)} <b>{asset.name}</b></span>
                    <span>{asset.type}</span>
                    <span>{asset.duration ? formatTimecode(asset.duration) : '—'}</span>
                    <span>{asset.status}</span>
                    <span>{asset.updated}</span>
                  </button>
                ))}
              </div>
            </div>
          </div>
        ) : null}

        {!canvasAssets.length ? (
          <div className="asset-empty">
            <Film size={24} strokeWidth={1.3} />
            <span>当前素材画布为空</span>
            <small>从左侧项目树拖入素材或素材箱</small>
          </div>
        ) : null}

        {canvasAssets.length && !visibleAssets.length && mode !== 'freeform' ? (
          <div className="asset-empty">
            <SlidersHorizontal size={24} strokeWidth={1.3} />
            <span>当前条件下没有素材</span>
            <button
              type="button"
              onClick={() => {
                setSearch('');
                setFacet(null);
                setType('all');
              }}
            >
              清除筛选
            </button>
          </div>
        ) : null}
      </div>

      <footer className="asset-footer">
        <span>素材 {activeCanvas.assetIds.length} 项</span>
        <span>
          显示 {visibleAssets.length} 项
          {activeBin ? ` · ${activeBin.label}` : ''}
          {visibleSelectedCount ? ` · 已选 ${visibleSelectedCount}` : ''}
        </span>
      </footer>

      <Menu
        open={Boolean(toolbarMenuPosition)}
        onClose={() => setToolbarMenuPosition(null)}
        anchorReference="anchorPosition"
        anchorPosition={toolbarMenuPosition ?? undefined}
        transformOrigin={{ vertical: 'top', horizontal: 'right' }}
      >
        <div
          className="toolbar-overflow-panel"
          onClick={(event) => event.stopPropagation()}
        >
          <label className="toolbar-overflow-field">
            <span>素材类型</span>
            <Select
              size="small"
              value={type}
              onChange={(event: SelectChangeEvent) =>
                setType(event.target.value as 'all' | AssetType)
              }
              aria-label="窄面板素材类型"
            >
              <MenuItem value="all">全部类型</MenuItem>
              <MenuItem value="视频">视频</MenuItem>
              <MenuItem value="音频">音频</MenuItem>
              <MenuItem value="图片">图片</MenuItem>
              <MenuItem value="文档">文档</MenuItem>
            </Select>
          </label>

          <label className="toolbar-overflow-field">
            <span>排序方式</span>
            <Select
              size="small"
              value={sort}
              onChange={(event: SelectChangeEvent) =>
                setSort(event.target.value as typeof sort)
              }
              aria-label="窄面板素材排序"
            >
              <MenuItem value="manual">画布顺序</MenuItem>
              <MenuItem value="name">名称</MenuItem>
              <MenuItem value="type">类型</MenuItem>
              <MenuItem value="duration">时长</MenuItem>
            </Select>
          </label>

          <label className="toolbar-overflow-field">
            <span>缩略图尺寸</span>
            <Slider
              size="small"
              min={104}
              max={200}
              step={8}
              value={thumbSize}
              onChange={(_, value) => setThumbSize(value as number)}
              aria-label="窄面板缩略图大小"
            />
          </label>

          <span className="toolbar-overflow-summary">
            显示 {visibleAssets.length}/{activeCanvas.assetIds.length}
            {activeBin ? ` · ${activeBin.label}` : ''}
            {visibleSelectedCount ? ` · 已选 ${visibleSelectedCount}` : ''}
          </span>
        </div>
      </Menu>

      <Menu
        open={Boolean(context)}
        onClose={() => setContext(null)}
        anchorReference="anchorPosition"
        anchorPosition={
          context ? { top: context.mouseY, left: context.mouseX } : undefined
        }
      >
        {context?.kind === 'asset' ? (
          <>
            <MenuItem onClick={() => contextAction('preview')}>
              <Check size={14} />
              在源监视器中打开
            </MenuItem>
            <MenuItem onClick={() => contextAction('arrange')}>
              <Sparkles size={14} />
              重新排列画布
            </MenuItem>
            <MenuItem className="danger-menu-item" onClick={() => contextAction('remove')}>
              <Trash2 size={14} />
              {context.assetIds && context.assetIds.length > 1
                ? `从当前画布移除 ${context.assetIds.length} 项`
                : '从当前画布移除'}
            </MenuItem>
          </>
        ) : (
          <>
            <MenuItem onClick={() => contextAction('arrange')}>
              <Sparkles size={14} />
              自动排列
            </MenuItem>
            <MenuItem onClick={() => contextAction('fit')}>
              <Maximize size={14} />
              适配全部素材
            </MenuItem>
            <MenuItem onClick={() => contextAction('new')}>
              <Plus size={14} />
              新增素材画布
            </MenuItem>
          </>
        )}
      </Menu>
    </section>
  );
}
