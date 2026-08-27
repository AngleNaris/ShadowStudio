import type { Asset } from '../data';
import type { AssetProjectionSnapshot } from './AssetProjectionProvider';

const MIN_STRESS_ASSETS = 500;
const MAX_STRESS_ASSETS = 2_000;

export function getDevelopmentAssetStressCount() {
  if (!import.meta.env.DEV) return null;
  const raw = new URLSearchParams(window.location.search).get('assetStress');
  const count = Number(raw);
  if (
    !Number.isSafeInteger(count) ||
    count < MIN_STRESS_ASSETS ||
    count > MAX_STRESS_ASSETS
  ) {
    return null;
  }
  return count;
}

export function buildDevelopmentStressProjection(
  base: AssetProjectionSnapshot,
  count: number,
): AssetProjectionSnapshot {
  const assets = Array.from({ length: count }, (_, index) => {
    const source = base.assets[index % base.assets.length];
    const sequence = String(index + 1).padStart(4, '0');
    const status: Asset['status'] = (index + 1) % 37 === 0 ? '离线' : source.status;
    return {
      ...source,
      id: `stress-${sequence}`,
      name: `STRESS_${sequence}_${source.name}`,
      bins: ['stress-all'],
      source: '开发压力夹具',
      updated: `序号 ${sequence}`,
      status,
    };
  });
  const assetIds = assets.map((asset) => asset.id);
  return {
    ...base,
    revision: count,
    contextDigest: `fixture:asset-stress:${count}`,
    assets,
    bins: [
      {
        id: 'stress-all',
        label: `压力素材 ${count}`,
        assetIds,
      },
    ],
    smartBins: [
      {
        id: 'stress-offline',
        label: '离线素材',
        assetIds: assets
          .filter((asset) => asset.status === '离线')
          .map((asset) => asset.id),
      },
    ],
    defaultUserBins: [],
    evidence: {},
    chatHistory: [],
    initialPositions: Object.fromEntries(
      assetIds.map((assetId, index) => [
        assetId,
        {
          x: 32 + (index % 12) * 176,
          y: 32 + Math.floor(index / 12) * 132,
          z: index + 1,
        },
      ]),
    ),
  };
}
