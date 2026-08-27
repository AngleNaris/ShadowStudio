import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import {
  ASSETS,
  BINS,
  CHAT_HISTORY,
  DEFAULT_USER_BINS,
  EVIDENCE,
  INITIAL_POSITIONS,
  SMART_BINS,
  type Asset,
  type BinNode,
  type Evidence,
} from '../data';
import {
  buildDevelopmentStressProjection,
  getDevelopmentAssetStressCount,
} from './developmentStressProjection';

export type ProjectionStatus = 'fixture' | 'loading' | 'host' | 'degraded';

export interface AssetProjectionSnapshot {
  schemaVersion: 1;
  revision: number;
  contextDigest: string;
  assets: Asset[];
  bins: BinNode[];
  smartBins: BinNode[];
  defaultUserBins: BinNode[];
  evidence: Record<string, Evidence[]>;
  chatHistory: string[];
  initialPositions: Record<string, { x: number; y: number; z: number }>;
}

interface AssetProjectionContextValue extends AssetProjectionSnapshot {
  status: ProjectionStatus;
  error: string | null;
  hostAvailable: boolean;
  hostSnapshotReady: boolean;
  thumbnailUrls: Record<string, string>;
  reloadFromHost(): Promise<AssetProjectionSnapshot | null>;
  refreshFromHost(): Promise<AssetProjectionSnapshot | null>;
  selectSourceFromHost(): Promise<AssetProjectionSnapshot | null>;
}

export const FIXTURE_PROJECTION: AssetProjectionSnapshot = {
  schemaVersion: 1,
  revision: 0,
  contextDigest: 'fixture:asset-projection-v1',
  assets: ASSETS,
  bins: BINS,
  smartBins: SMART_BINS,
  defaultUserBins: DEFAULT_USER_BINS,
  evidence: EVIDENCE,
  chatHistory: CHAT_HISTORY,
  initialPositions: INITIAL_POSITIONS,
};

const ProjectionContext = createContext<AssetProjectionContextValue | null>(null);
const ASSET_TYPES = new Set(['视频', '音频', '图片', '文档']);
const ASSET_STATUSES = new Set(['已分析', '待分析', '离线']);
const MEDIA_STATUSES = new Set([
  'PENDING',
  'READY',
  'FAILED',
  'NOT_APPLICABLE',
]);

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function isStringArray(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((item) => typeof item === 'string');
}

function isAsset(value: unknown): value is Asset {
  if (!isRecord(value)) return false;
  return (
    typeof value.id === 'string' &&
    typeof value.name === 'string' &&
    ASSET_TYPES.has(String(value.type)) &&
    typeof value.duration === 'number' &&
    typeof value.size === 'string' &&
    typeof value.resolution === 'string' &&
    isStringArray(value.bins) &&
    typeof value.ng === 'number' &&
    isStringArray(value.people) &&
    typeof value.source === 'string' &&
    typeof value.updated === 'string' &&
    ASSET_STATUSES.has(String(value.status)) &&
    (value.mediaStatus === undefined ||
      MEDIA_STATUSES.has(String(value.mediaStatus))) &&
    (value.mediaErrorCode === undefined ||
      value.mediaErrorCode === null ||
      typeof value.mediaErrorCode === 'string') &&
    (value.thumbnailAvailable === undefined ||
      typeof value.thumbnailAvailable === 'boolean') &&
    (value.media === undefined || typeof value.media === 'string')
  );
}

function isBin(value: unknown): value is BinNode {
  return (
    isRecord(value) &&
    typeof value.id === 'string' &&
    typeof value.label === 'string' &&
    isStringArray(value.assetIds)
  );
}

function isEvidence(value: unknown): value is Evidence {
  if (!isRecord(value)) return false;
  return (
    typeof value.id === 'string' &&
    typeof value.title === 'string' &&
    typeof value.detail === 'string' &&
    ['quality', 'person', 'transcript', 'review'].includes(String(value.lane)) &&
    ['warn', 'info', 'accent', 'success'].includes(String(value.tone)) &&
    typeof value.start === 'number' &&
    typeof value.end === 'number' &&
    typeof value.confidence === 'number'
  );
}

function isEvidenceMap(value: unknown): value is Record<string, Evidence[]> {
  return (
    isRecord(value) &&
    Object.values(value).every(
      (entries) => Array.isArray(entries) && entries.every(isEvidence),
    )
  );
}

function isPositionMap(
  value: unknown,
): value is Record<string, { x: number; y: number; z: number }> {
  return (
    isRecord(value) &&
    Object.values(value).every(
      (position) =>
        isRecord(position) &&
        typeof position.x === 'number' &&
        typeof position.y === 'number' &&
        typeof position.z === 'number',
    )
  );
}

function parseProjectionSnapshot(value: unknown): AssetProjectionSnapshot {
  if (!isRecord(value)) throw new Error('Projection snapshot must be an object.');
  if (
    value.schemaVersion !== 1 ||
    !Number.isSafeInteger(value.revision) ||
    Number(value.revision) < 0 ||
    typeof value.contextDigest !== 'string' ||
    !Array.isArray(value.assets) ||
    !value.assets.every(isAsset) ||
    !Array.isArray(value.bins) ||
    !value.bins.every(isBin) ||
    !Array.isArray(value.smartBins) ||
    !value.smartBins.every(isBin) ||
    !Array.isArray(value.defaultUserBins) ||
    !value.defaultUserBins.every(isBin) ||
    !isEvidenceMap(value.evidence) ||
    !isStringArray(value.chatHistory) ||
    !isPositionMap(value.initialPositions)
  ) {
    throw new Error('Projection snapshot did not match the client ViewModel contract.');
  }
  const assetIds = new Set(value.assets.map((asset) => asset.id));
  if (assetIds.size !== value.assets.length) {
    throw new Error('Projection snapshot contains duplicate asset ids.');
  }
  return value as unknown as AssetProjectionSnapshot;
}

export function AssetProjectionProvider({ children }: { children: ReactNode }) {
  const bridge = window.shadowStudio?.projection;
  const assetBridge = window.shadowStudio?.assets;
  const [initialProjection] = useState(() => {
    const stressCount = bridge ? null : getDevelopmentAssetStressCount();
    return stressCount
      ? buildDevelopmentStressProjection(FIXTURE_PROJECTION, stressCount)
      : FIXTURE_PROJECTION;
  });
  const [snapshot, setSnapshot] = useState(initialProjection);
  const [status, setStatus] = useState<ProjectionStatus>(
    bridge ? 'loading' : 'fixture',
  );
  const [error, setError] = useState<string | null>(null);
  const [hostSnapshotReady, setHostSnapshotReady] = useState(false);
  const [thumbnailUrls, setThumbnailUrls] = useState<Record<string, string>>({});
  const snapshotRef = useRef(initialProjection);
  const hostSnapshotReadyRef = useRef(false);
  const requestGenerationRef = useRef(0);
  const thumbnailGenerationRef = useRef(0);
  const thumbnailUrlsRef = useRef<Record<string, string>>({});
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      requestGenerationRef.current += 1;
      thumbnailGenerationRef.current += 1;
      Object.values(thumbnailUrlsRef.current).forEach(URL.revokeObjectURL);
      thumbnailUrlsRef.current = {};
    };
  }, []);

  useEffect(() => {
    const readThumbnail = assetBridge?.thumbnail;
    if (!hostSnapshotReady || !readThumbnail) return;

    const generation = ++thumbnailGenerationRef.current;
    const candidates = snapshot.assets.filter(
      (asset) => asset.thumbnailAvailable && !asset.media,
    );
    void Promise.all(
      candidates.map(async (asset) => {
        try {
          const thumbnail = await readThumbnail(asset.id);
          if (
            thumbnail.mimeType !== 'image/webp' ||
            !Array.isArray(thumbnail.bytes) ||
            thumbnail.bytes.length === 0
          ) {
            return null;
          }
          const url = URL.createObjectURL(
            new Blob([Uint8Array.from(thumbnail.bytes)], {
              type: thumbnail.mimeType,
            }),
          );
          return [asset.id, url] as const;
        } catch {
          return null;
        }
      }),
    ).then((entries) => {
      const nextUrls = Object.fromEntries(
        entries.filter((entry): entry is readonly [string, string] => entry !== null),
      );
      if (
        !mountedRef.current ||
        generation !== thumbnailGenerationRef.current
      ) {
        Object.values(nextUrls).forEach(URL.revokeObjectURL);
        return;
      }
      Object.values(thumbnailUrlsRef.current).forEach(URL.revokeObjectURL);
      thumbnailUrlsRef.current = nextUrls;
      setThumbnailUrls(nextUrls);
    });
  }, [assetBridge, hostSnapshotReady, snapshot.assets]);

  const loadProjection = useCallback(async (load: () => Promise<unknown>) => {
    const requestGeneration = ++requestGenerationRef.current;
    setStatus('loading');
    setError(null);
    try {
      const next = parseProjectionSnapshot(await load());
      if (
        !mountedRef.current ||
        requestGeneration !== requestGenerationRef.current
      ) {
        return hostSnapshotReadyRef.current ? snapshotRef.current : null;
      }
      if (
        hostSnapshotReadyRef.current &&
        next.revision < snapshotRef.current.revision
      ) {
        setStatus('host');
        return snapshotRef.current;
      }
      thumbnailGenerationRef.current += 1;
      snapshotRef.current = next;
      hostSnapshotReadyRef.current = true;
      setSnapshot(next);
      setHostSnapshotReady(true);
      setStatus('host');
      return next;
    } catch (reason: unknown) {
      if (
        !mountedRef.current ||
        requestGeneration !== requestGenerationRef.current
      ) {
        return hostSnapshotReadyRef.current ? snapshotRef.current : null;
      }
      setStatus('degraded');
      setError(reason instanceof Error ? reason.message : String(reason));
      throw reason;
    }
  }, []);

  useEffect(() => {
    if (!bridge) return;
    void loadProjection(() => bridge.read()).catch(() => undefined);
  }, [bridge, loadProjection]);

  const reloadFromHost = useCallback(async () => {
    if (!bridge) return null;
    return loadProjection(() => bridge.read());
  }, [bridge, loadProjection]);

  const refreshFromHost = useCallback(async () => {
    if (!assetBridge) return null;
    return loadProjection(() => assetBridge.refresh());
  }, [assetBridge, loadProjection]);

  const selectSourceFromHost = useCallback(async () => {
    if (!assetBridge) return null;
    try {
      const selected = await assetBridge.selectSource();
      if (selected === null) return null;
      return loadProjection(() => Promise.resolve(selected));
    } catch (reason: unknown) {
      if (mountedRef.current) {
        setStatus('degraded');
        setError(reason instanceof Error ? reason.message : String(reason));
      }
      throw reason;
    }
  }, [assetBridge, loadProjection]);

  const value = useMemo(
    () => ({
      ...snapshot,
      status,
      error,
      hostAvailable: Boolean(assetBridge),
      hostSnapshotReady,
      thumbnailUrls,
      reloadFromHost,
      refreshFromHost,
      selectSourceFromHost,
    }),
    [
      assetBridge,
      error,
      hostSnapshotReady,
      refreshFromHost,
      reloadFromHost,
      selectSourceFromHost,
      snapshot,
      status,
      thumbnailUrls,
    ],
  );

  return (
    <ProjectionContext.Provider value={value}>
      {children}
    </ProjectionContext.Provider>
  );
}

export function useAssetProjection() {
  const context = useContext(ProjectionContext);
  if (!context) {
    throw new Error('useAssetProjection must be used within AssetProjectionProvider.');
  }
  return context;
}
