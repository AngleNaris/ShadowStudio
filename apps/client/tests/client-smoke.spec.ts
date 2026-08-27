import { expect, test, type Page } from '@playwright/test';

const pageIssues = new WeakMap<Page, string[]>();

function makeSamplingManifest(assetId: string, cacheHit = false) {
  const contactSheetFrames = Array.from({ length: 12 }, (_, index) => ({
    frameId: `${assetId}:frame:${index}`,
    probeId: `${assetId}:probe:${index}`,
    probeIndex: index,
    timestampUs: index * 500_000,
    timecode: `00:00:${String(Math.floor(index / 2)).padStart(2, '0')}:${String(
      (index % 2) * 12,
    ).padStart(2, '0')}`,
  }));
  return {
    samplingRunId: `${assetId}:sampling-run`,
    cacheKey: `${assetId}:cache-key`,
    assetId,
    sourceId: 'host-source',
    sourceRelativePath: `${assetId}.mp4`,
    sourceFileSizeBytes: 1_048_576,
    sourceModifiedUnixMs: 1_770_000_000_000,
    durationUs: 6_000_000,
    pipelineVersion: 'adaptive-sampling-v1',
    profile: 'GENERIC',
    mode: 'ADAPTIVE',
    probeIntervalUs: 500_000,
    frameWidth: 320,
    frameHeight: 180,
    frames: [],
    transitions: [],
    contactSheetFrames,
    frameTimeMapping: contactSheetFrames.map(({ frameId, timestampUs }) => ({
      frameId,
      timestampUs,
    })),
    contactSheetKey: `${assetId}:contact-sheet`,
    contactSheetSha256: 'a'.repeat(64),
    contactSheetWidth: 1280,
    contactSheetHeight: 612,
    degradationFlags: [],
    cacheHit,
  };
}

function makeSamplingProjection() {
  return {
    schemaVersion: 1,
    revision: 44,
    contextDigest: 'host:projection:44',
    assets: [
      {
        id: 'host-sample',
        name: 'HOST_自适应采样.mp4',
        type: '视频',
        duration: 250,
        size: '1.2 MB',
        resolution: '640x360',
        bins: ['host-bin'],
        ng: 0,
        people: [],
        source: '宿主索引',
        updated: '已索引',
        status: '已分析',
        mediaStatus: 'READY',
        mediaErrorCode: null,
        thumbnailAvailable: true,
      },
      {
        id: 'host-other',
        name: 'HOST_第二段.mp4',
        type: '视频',
        duration: 300,
        size: '1.6 MB',
        resolution: '640x360',
        bins: ['host-bin'],
        ng: 0,
        people: [],
        source: '宿主索引',
        updated: '已索引',
        status: '已分析',
        mediaStatus: 'READY',
        mediaErrorCode: null,
        thumbnailAvailable: false,
      },
    ],
    bins: [
      {
        id: 'host-bin',
        label: '宿主素材',
        assetIds: ['host-sample', 'host-other'],
      },
    ],
    smartBins: [],
    defaultUserBins: [],
    evidence: {},
    chatHistory: [],
    initialPositions: {
      'host-sample': { x: 64, y: 52, z: 1 },
      'host-other': { x: 300, y: 52, z: 2 },
    },
  };
}

function makeWorkspaceSearchProjection(revision = 80) {
  return {
    schemaVersion: 1,
    revision,
    contextDigest: `host:projection:${revision}`,
    assets: [
      {
        id: 'host-interview',
        name: 'HOST_人物采访.mp4',
        type: '视频',
        duration: 420,
        size: '128 MB',
        resolution: '1920x1080',
        bins: ['host-bin'],
        ng: 2,
        people: ['人物甲'],
        source: '宿主索引',
        updated: '刚刚',
        status: '已分析',
        mediaStatus: 'READY',
        mediaErrorCode: null,
        thumbnailAvailable: false,
      },
      {
        id: 'host-related',
        name: 'HOST_关联镜头.mp4',
        type: '视频',
        duration: 240,
        size: '96 MB',
        resolution: '1920x1080',
        bins: ['host-bin'],
        ng: 0,
        people: [],
        source: '宿主索引',
        updated: '刚刚',
        status: '已分析',
        mediaStatus: 'READY',
        mediaErrorCode: null,
        thumbnailAvailable: false,
      },
      {
        id: 'host-city',
        name: 'HOST_城市空镜.mp4',
        type: '视频',
        duration: 180,
        size: '80 MB',
        resolution: '1920x1080',
        bins: ['host-bin'],
        ng: 0,
        people: [],
        source: '宿主索引',
        updated: '刚刚',
        status: '已分析',
        mediaStatus: 'READY',
        mediaErrorCode: null,
        thumbnailAvailable: false,
      },
    ],
    bins: [
      {
        id: 'host-bin',
        label: '宿主素材',
        assetIds: ['host-interview', 'host-related', 'host-city'],
      },
    ],
    smartBins: [],
    defaultUserBins: [],
    evidence: {},
    chatHistory: [],
    initialPositions: {
      'host-interview': { x: 32, y: 32, z: 1 },
      'host-related': { x: 268, y: 32, z: 2 },
      'host-city': { x: 504, y: 32, z: 3 },
    },
  };
}

test.beforeEach(async ({ page }) => {
  const issues: string[] = [];
  pageIssues.set(page, issues);
  page.on('console', (message) => {
    if (message.type() === 'error' || message.type() === 'warning') {
      issues.push(`console:${message.type()}:${message.text()}`);
    }
  });
  page.on('pageerror', (error) => {
    issues.push(`pageerror:${error.message}`);
  });
  page.on('requestfailed', (request) => {
    issues.push(
      `requestfailed:${request.method()}:${request.url()}:${
        request.failure()?.errorText ?? 'unknown'
      }`,
    );
  });
  await page.goto('/');
  await page.waitForLoadState('networkidle');
});

test.afterEach(async ({ page }) => {
  expect(pageIssues.get(page) ?? []).toEqual([]);
});

test('projection provider preserves the deterministic browser fixture', async ({
  page,
}) => {
  const root = page.locator('.desktop-root');
  await expect(root).toHaveAttribute('data-projection-status', 'fixture');
  await expect(root).toHaveAttribute('data-projection-revision', '0');
  await expect(
    page.getByRole('contentinfo').getByText('素材 18 项', { exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole('button', {
      name: '选择素材 A001_C002_侧面采访.mp4',
      exact: true,
    }),
  ).toBeVisible();
  await page
    .getByRole('button', {
      name: '选择素材 A001_C001_采访开场.mp4',
      exact: true,
    })
    .click();
  await expect(
    page.getByRole('button', { name: '自适应采样需要桌面 Host' }),
  ).toBeDisabled();

  await page.getByRole('button', { name: '网格视图' }).click();
  await expect(page.locator('.asset-grid')).toHaveAttribute(
    'data-virtualized',
    'true',
  );
  await page.getByRole('button', { name: '列表视图' }).click();
  await expect(page.locator('.asset-list-view')).toHaveAttribute(
    'data-virtualized',
    'true',
  );
});

test('host projection replaces fixture assets across the client workspace', async ({
  page,
}) => {
  await page.addInitScript(() => {
    const hostWindow = window as Window & {
      shadowStudio?: {
        projection?: {
          read(): Promise<unknown>;
        };
      };
    };
    hostWindow.shadowStudio = {
      projection: {
        read: async () => ({
          schemaVersion: 1,
          revision: 42,
          contextDigest: 'host:projection:42',
          assets: [
            {
              id: 'host-a1',
              name: 'HOST_真实投影素材.mp4',
              type: '视频',
              duration: 240,
              size: '128 MB',
              resolution: '1920x1080',
              bins: ['host-bin'],
              ng: 0,
              people: ['人物甲'],
              source: '宿主索引',
              updated: '刚刚',
              status: '已分析',
            },
          ],
          bins: [
            {
              id: 'host-bin',
              label: '宿主素材',
              assetIds: ['host-a1'],
            },
          ],
          smartBins: [],
          defaultUserBins: [
            {
              id: 'host-user-bin',
              label: '宿主精选',
              assetIds: ['host-a1'],
            },
          ],
          evidence: {},
          chatHistory: ['宿主投影会话'],
          initialPositions: {
            'host-a1': { x: 64, y: 52, z: 1 },
          },
        }),
      },
    };
  });
  await page.reload();
  await page.waitForLoadState('networkidle');

  const root = page.locator('.desktop-root');
  await expect(root).toHaveAttribute('data-projection-status', 'host');
  await expect(root).toHaveAttribute('data-projection-revision', '42');
  await expect(
    page.getByRole('contentinfo').getByText('素材 1 项', { exact: true }),
  ).toBeVisible();
  await expect(page.getByText('宿主精选', { exact: true })).toBeVisible();
  await expect(
    page.getByRole('button', {
      name: '选择素材 HOST_真实投影素材.mp4',
      exact: true,
    }),
  ).toBeVisible();
  await expect(page.getByText('A001_C002_侧面采访.mp4', { exact: true })).toHaveCount(0);
});

test('host thumbnail bytes render in the canvas and source monitor', async ({
  page,
}) => {
  await page.addInitScript(() => {
    const hostWindow = window as Window & {
      __thumbnailCalls?: number;
    };
    hostWindow.__thumbnailCalls = 0;
    hostWindow.shadowStudio = {
      projection: {
        read: async () => ({
          schemaVersion: 1,
          revision: 43,
          contextDigest: 'host:projection:43',
          assets: [
            {
              id: 'host-thumb',
              name: 'HOST_真实缩略图.mp4',
              type: '视频',
              duration: 250,
              size: '1.2 MB',
              resolution: '640x360',
              bins: ['host-bin'],
              ng: 0,
              people: [],
              source: '宿主索引',
              updated: '已索引',
              status: '已分析',
              mediaStatus: 'READY',
              mediaErrorCode: null,
              thumbnailAvailable: true,
            },
          ],
          bins: [
            {
              id: 'host-bin',
              label: '宿主素材',
              assetIds: ['host-thumb'],
            },
          ],
          smartBins: [],
          defaultUserBins: [],
          evidence: {},
          chatHistory: [],
          initialPositions: {
            'host-thumb': { x: 64, y: 52, z: 1 },
          },
        }),
      },
      assets: {
        refresh: async () => {
          throw new Error('not used');
        },
        selectSource: async () => null,
        thumbnail: async () => {
          hostWindow.__thumbnailCalls = (hostWindow.__thumbnailCalls ?? 0) + 1;
          const response = await fetch('/media/interview-main.webp');
          return {
            mimeType: 'image/webp',
            bytes: Array.from(new Uint8Array(await response.arrayBuffer())),
          };
        },
        propose: async () => {
          throw new Error('not used');
        },
        confirm: async () => {
          throw new Error('not used');
        },
      },
    };
  });
  await page.reload();
  await page.waitForLoadState('networkidle');

  const canvasImage = page.locator('[data-asset-id="host-thumb"] .asset-thumbnail img');
  await expect(canvasImage).toBeVisible();
  await expect
    .poll(() => canvasImage.evaluate((image: HTMLImageElement) => image.naturalWidth))
    .toBeGreaterThan(0);
  await expect(canvasImage).toHaveCSS('object-fit', 'contain');
  expect(await canvasImage.getAttribute('src')).toMatch(/^blob:/);
  expect(await page.evaluate(() => window.__thumbnailCalls)).toBe(1);

  await page
    .getByRole('button', { name: '选择素材 HOST_真实缩略图.mp4' })
    .click();
  const monitorImage = page.locator('.source-preview img');
  await expect(monitorImage).toBeVisible();
  expect(await monitorImage.getAttribute('src')).toMatch(/^blob:/);
});

test('Tauri bridge forwards Asset ID only to sampling commands', async ({ page }) => {
  await page.addInitScript(
    ({ manifest }) => {
      const hostWindow = window as Window & {
        __tauriSamplingCalls?: Array<{
          command: string;
          args?: Record<string, unknown>;
        }>;
      };
      hostWindow.__tauriSamplingCalls = [];
      hostWindow.__TAURI__ = {
        core: {
          invoke: async <T,>(
            command: string,
            args?: Record<string, unknown>,
          ) => {
            if (command === 'projection_read') {
              return {
                schemaVersion: 1,
                revision: 1,
                contextDigest: 'host:projection:bridge',
                assets: [],
                bins: [],
                smartBins: [],
                defaultUserBins: [],
                evidence: {},
                chatHistory: [],
                initialPositions: {},
              } as T;
            }
            if (
              command === 'asset_sampling_run' ||
              command === 'asset_contact_sheet_read'
            ) {
              hostWindow.__tauriSamplingCalls!.push({ command, args });
            }
            if (command === 'asset_sampling_run') return manifest as T;
            if (command === 'asset_contact_sheet_read') {
              return { mimeType: 'image/webp', bytes: [82, 73, 70, 70] } as T;
            }
            throw new Error(`unexpected command: ${command}`);
          },
        },
      };
    },
    { manifest: makeSamplingManifest('host-sample') },
  );
  await page.reload();
  await page.waitForLoadState('networkidle');

  const result = await page.evaluate(async () => {
    const assets = window.shadowStudio?.assets;
    if (!assets?.samplingRun || !assets.contactSheet) {
      throw new Error('sampling bridge was not installed');
    }
    const manifest = await assets.samplingRun('host-sample');
    const sheet = await assets.contactSheet('host-sample');
    return {
      calls: (
        window as Window & {
          __tauriSamplingCalls?: Array<{
            command: string;
            args?: Record<string, unknown>;
          }>;
        }
      ).__tauriSamplingCalls,
      assetId: manifest.assetId,
      sourceRelativePath: manifest.sourceRelativePath,
      cacheHit: manifest.cacheHit,
      mimeType: sheet.mimeType,
    };
  });

  expect(result).toEqual({
    calls: [
      {
        command: 'asset_sampling_run',
        args: { assetId: 'host-sample' },
      },
      {
        command: 'asset_contact_sheet_read',
        args: { assetId: 'host-sample' },
      },
    ],
    assetId: 'host-sample',
    sourceRelativePath: 'host-sample.mp4',
    cacheHit: false,
    mimeType: 'image/webp',
  });
});

test('source monitor renders Contact Sheet cache and safe failure states', async ({
  page,
}) => {
  await page.addInitScript(
    ({ manifest, projection }) => {
      const hostWindow = window as Window & {
        __samplingCalls?: number;
        __contactSheetCalls?: number;
        __samplingFailure?: boolean;
        __revokedBlobUrls?: string[];
      };
      hostWindow.__samplingCalls = 0;
      hostWindow.__contactSheetCalls = 0;
      hostWindow.__samplingFailure = false;
      hostWindow.__revokedBlobUrls = [];
      const revokeObjectUrl = URL.revokeObjectURL.bind(URL);
      URL.revokeObjectURL = (url) => {
        hostWindow.__revokedBlobUrls!.push(url);
        revokeObjectUrl(url);
      };
      hostWindow.shadowStudio = {
        projection: {
          read: async () => projection,
        },
        assets: {
          refresh: async () => projection,
          selectSource: async () => null,
          thumbnail: async () => {
            const response = await fetch('/media/interview-main.webp');
            return {
              mimeType: 'image/webp',
              bytes: Array.from(new Uint8Array(await response.arrayBuffer())),
            };
          },
          samplingRun: async () => {
            hostWindow.__samplingCalls = (hostWindow.__samplingCalls ?? 0) + 1;
            await new Promise((resolve) => window.setTimeout(resolve, 80));
            if (hostWindow.__samplingFailure) {
              throw new Error(
                'CONTACT_SHEET_NOT_AVAILABLE: C:\\private\\source.mp4',
              );
            }
            return {
              ...manifest,
              cacheHit: (hostWindow.__samplingCalls ?? 0) > 1,
            };
          },
          contactSheet: async () => {
            hostWindow.__contactSheetCalls =
              (hostWindow.__contactSheetCalls ?? 0) + 1;
            const response = await fetch('/media/interview-main.webp');
            return {
              mimeType: 'image/webp',
              bytes: Array.from(new Uint8Array(await response.arrayBuffer())),
            };
          },
          propose: async () => {
            throw new Error('not used');
          },
          confirm: async () => {
            throw new Error('not used');
          },
        },
      };
    },
    {
      manifest: makeSamplingManifest('host-sample'),
      projection: makeSamplingProjection(),
    },
  );
  await page.reload();
  await page.waitForLoadState('networkidle');

  await page
    .getByRole('button', { name: '选择素材 HOST_自适应采样.mp4' })
    .click();
  const runButton = page.getByRole('button', { name: '运行自适应采样' });
  await expect(runButton).toBeEnabled();
  await runButton.evaluate((button: HTMLButtonElement) => {
    button.click();
    button.dispatchEvent(new MouseEvent('click', { bubbles: true }));
  });
  await expect(
    page.getByRole('button', { name: '正在生成 Temporal Contact Sheet' }),
  ).toBeDisabled();

  const sheet = page.locator(
    '.source-preview img[data-contact-sheet="true"]',
  );
  await expect(sheet).toBeVisible();
  await expect
    .poll(() => sheet.evaluate((image: HTMLImageElement) => image.naturalWidth))
    .toBeGreaterThan(0);
  await expect(sheet).toHaveCSS('object-fit', 'contain');
  await expect(page.locator('.source-sampling-status')).toContainText(
    '12 帧 · GENERIC · ADAPTIVE · 新生成',
  );
  expect(
    await page.evaluate(
      () => (window as Window & { __samplingCalls?: number }).__samplingCalls,
    ),
  ).toBe(1);

  const firstSheetSrc = await sheet.getAttribute('src');
  await page.getByRole('button', { name: '重新运行自适应采样' }).click();
  await expect(page.locator('.source-sampling-status')).toContainText('缓存命中');
  const lastGoodSrc = await sheet.getAttribute('src');
  expect(lastGoodSrc).toMatch(/^blob:/);
  expect(lastGoodSrc).not.toBe(firstSheetSrc);
  expect(
    await page.evaluate(
      () =>
        (window as Window & { __revokedBlobUrls?: string[] })
          .__revokedBlobUrls,
    ),
  ).toContain(firstSheetSrc);

  await page.evaluate(() => {
    (
      window as Window & {
        __samplingFailure?: boolean;
      }
    ).__samplingFailure = true;
  });
  await page.getByRole('button', { name: '重新运行自适应采样' }).click();
  const samplingAlert = page.locator('.source-sampling-status .error');
  await expect(samplingAlert).toHaveText(
    'CONTACT_SHEET_NOT_AVAILABLE',
  );
  await expect(samplingAlert).not.toContainText('private');
  expect(await sheet.getAttribute('src')).toBe(lastGoodSrc);
  expect(
    await page.evaluate(() => ({
      sampling: (window as Window & { __samplingCalls?: number }).__samplingCalls,
      contactSheet: (window as Window & { __contactSheetCalls?: number })
        .__contactSheetCalls,
    })),
  ).toEqual({ sampling: 3, contactSheet: 2 });
});

test('source monitor rejects malformed and unknown sampling responses safely', async ({
  page,
}) => {
  await page.addInitScript(
    ({ projection }) => {
      const hostWindow = window as Window & {
        __samplingMode?: 'wrong-asset' | 'unknown-error';
      };
      hostWindow.__samplingMode = 'wrong-asset';
      hostWindow.shadowStudio = {
        projection: {
          read: async () => projection,
        },
        assets: {
          refresh: async () => projection,
          selectSource: async () => null,
          samplingRun: async () => {
            if (hostWindow.__samplingMode === 'unknown-error') {
              throw new Error('C:\\PRIVATE\\source.mp4 failed unexpectedly');
            }
            return {
              assetId: 'another-asset',
              profile: 'GENERIC',
              mode: 'ADAPTIVE',
              cacheHit: false,
              frames: [],
              transitions: [],
              contactSheetFrames: [],
              frameTimeMapping: [],
              degradationFlags: [],
            } as never;
          },
          contactSheet: async () => {
            throw new Error('must not read malformed manifest');
          },
          propose: async () => {
            throw new Error('not used');
          },
          confirm: async () => {
            throw new Error('not used');
          },
        },
      };
    },
    { projection: makeSamplingProjection() },
  );
  await page.reload();
  await page.waitForLoadState('networkidle');

  await page
    .getByRole('button', { name: '选择素材 HOST_自适应采样.mp4' })
    .click();
  await page.getByRole('button', { name: '运行自适应采样' }).click();
  const samplingAlert = page.locator('.source-sampling-status .error');
  await expect(samplingAlert).toHaveText('SAMPLING_UNAVAILABLE');

  await page.evaluate(() => {
    (
      window as Window & {
        __samplingMode?: 'wrong-asset' | 'unknown-error';
      }
    ).__samplingMode = 'unknown-error';
  });
  await page.getByRole('button', { name: '运行自适应采样' }).click();
  await expect(samplingAlert).toHaveText('SAMPLING_UNAVAILABLE');
  await expect(samplingAlert).not.toContainText('PRIVATE');
  await expect(
    page.locator('.source-preview img[data-contact-sheet="true"]'),
  ).toHaveCount(0);
});

test('source monitor ignores a stale sampling result after asset switch', async ({
  page,
}) => {
  await page.addInitScript(
    ({ manifest, projection }) => {
      const hostWindow = window as Window & {
        __resolveSampling?: () => void;
        __samplingSettled?: boolean;
        __contactSheetCalls?: number;
      };
      hostWindow.__samplingSettled = false;
      hostWindow.__contactSheetCalls = 0;
      hostWindow.shadowStudio = {
        projection: {
          read: async () => projection,
        },
        assets: {
          refresh: async () => projection,
          selectSource: async () => null,
          samplingRun: async () =>
            new Promise<typeof manifest>((resolve) => {
              hostWindow.__resolveSampling = () => {
                hostWindow.__samplingSettled = true;
                resolve(manifest);
              };
            }),
          contactSheet: async () => {
            hostWindow.__contactSheetCalls =
              (hostWindow.__contactSheetCalls ?? 0) + 1;
            return { mimeType: 'image/webp', bytes: [82, 73, 70, 70] };
          },
          propose: async () => {
            throw new Error('not used');
          },
          confirm: async () => {
            throw new Error('not used');
          },
        },
      };
    },
    {
      manifest: makeSamplingManifest('host-sample'),
      projection: makeSamplingProjection(),
    },
  );
  await page.reload();
  await page.waitForLoadState('networkidle');

  await page
    .getByRole('button', { name: '选择素材 HOST_自适应采样.mp4' })
    .click();
  await page.getByRole('button', { name: '运行自适应采样' }).click();
  await expect(
    page.getByRole('button', { name: '正在生成 Temporal Contact Sheet' }),
  ).toBeDisabled();

  await page
    .getByRole('button', { name: '选择素材 HOST_第二段.mp4' })
    .click();
  await expect(page.locator('.source-title')).toContainText('HOST_第二段.mp4');
  await page.evaluate(() => {
    (
      window as Window & {
        __resolveSampling?: () => void;
      }
    ).__resolveSampling?.();
  });
  await expect
    .poll(
      () =>
        page.evaluate(
          () =>
            (window as Window & { __samplingSettled?: boolean })
              .__samplingSettled,
        ),
    )
    .toBe(true);
  await page.evaluate(() => new Promise(requestAnimationFrame));

  await expect(
    page.locator('.source-preview img[data-contact-sheet="true"]'),
  ).toHaveCount(0);
  await expect(page.locator('.source-sampling-status')).toHaveCount(0);
  expect(
    await page.evaluate(
      () =>
        (window as Window & { __contactSheetCalls?: number })
          .__contactSheetCalls,
    ),
  ).toBe(0);
});

test('source monitor blocks sampling for non-video and offline assets', async ({
  page,
}) => {
  await page.addInitScript(
    ({ projection }) => {
      const hostWindow = window as Window & {
        __samplingCalls?: number;
      };
      hostWindow.__samplingCalls = 0;
      hostWindow.shadowStudio = {
        projection: {
          read: async () => projection,
        },
        assets: {
          refresh: async () => projection,
          selectSource: async () => null,
          samplingRun: async () => {
            hostWindow.__samplingCalls = (hostWindow.__samplingCalls ?? 0) + 1;
            throw new Error('sampling must remain disabled');
          },
          contactSheet: async () => {
            throw new Error('contact sheet must remain disabled');
          },
          propose: async () => {
            throw new Error('not used');
          },
          confirm: async () => {
            throw new Error('not used');
          },
        },
      };
    },
    {
      projection: {
        ...makeSamplingProjection(),
        assets: [
          {
            ...makeSamplingProjection().assets[0],
            type: '图片',
            name: 'HOST_静帧.webp',
          },
          {
            ...makeSamplingProjection().assets[1],
            status: '离线',
          },
        ],
      },
    },
  );
  await page.reload();
  await page.waitForLoadState('networkidle');

  await page
    .getByRole('button', { name: '选择素材 HOST_静帧.webp' })
    .click();
  await expect(
    page.getByRole('button', { name: '仅视频素材支持自适应采样' }),
  ).toBeDisabled();

  await page
    .getByRole('button', { name: '选择素材 HOST_第二段.mp4' })
    .click();
  await expect(
    page.getByRole('button', { name: '离线素材无法采样' }),
  ).toBeDisabled();
  expect(
    await page.evaluate(
      () => (window as Window & { __samplingCalls?: number }).__samplingCalls,
    ),
  ).toBe(0);
});

test('projection read failure keeps the fixture and exposes degraded state', async ({
  page,
}) => {
  await page.addInitScript(() => {
    const hostWindow = window as Window & {
      shadowStudio?: {
        projection?: {
          read(): Promise<unknown>;
        };
      };
    };
    hostWindow.shadowStudio = {
      projection: {
        read: async () => {
          throw new Error('host projection unavailable');
        },
      },
    };
  });
  await page.reload();
  await page.waitForLoadState('networkidle');

  const root = page.locator('.desktop-root');
  await expect(root).toHaveAttribute('data-projection-status', 'degraded');
  await expect(root).toHaveAttribute('data-projection-revision', '0');
  await expect(
    page
      .getByRole('contentinfo')
      .getByText('素材 18 项 · 投影降级', { exact: true }),
  ).toBeVisible();
  await expect(page.getByRole('alert')).toContainText(
    '素材投影读取失败，已保留上一次可用内容',
  );
  await expect(page.getByRole('button', { name: '重试', exact: true })).toBeVisible();
  await expect(
    page.getByRole('button', {
      name: '选择素材 A001_C002_侧面采访.mp4',
      exact: true,
    }),
  ).toBeVisible();
});

test('native folder selection refreshes the authorized host projection', async ({
  page,
}) => {
  await page.addInitScript(() => {
    const makeSnapshot = (revision: number, names: string[]) => ({
      schemaVersion: 1,
      revision,
      contextDigest: `host:projection:${revision}`,
      assets: names.map((name, index) => ({
        id: `host-${index + 1}`,
        name,
        type: '视频',
        duration: 12,
        size: '未知',
        resolution: '未知',
        bins: ['host-bin'],
        ng: 0,
        people: [],
        source: '授权素材源',
        updated: '刚刚',
        status: '待分析',
      })),
      bins: [
        {
          id: 'host-bin',
          label: '授权素材源',
          assetIds: names.map((_, index) => `host-${index + 1}`),
        },
      ],
      smartBins: [],
      defaultUserBins: [],
      evidence: {},
      chatHistory: [],
      initialPositions: Object.fromEntries(
        names.map((_, index) => [
          `host-${index + 1}`,
          { x: 32 + index * 236, y: 32, z: index + 1 },
        ]),
      ),
    });
    const hostWindow = window as Window & {
      __shadowHostCalls?: { selectSource: number };
      __TAURI__?: {
        core?: {
          invoke<T>(
            command: string,
            args?: Record<string, unknown>,
          ): Promise<T>;
        };
      };
    };
    hostWindow.__shadowHostCalls = { selectSource: 0 };
    hostWindow.__TAURI__ = {
      core: {
        invoke: async <T,>(command: string) => {
          if (command === 'projection_read') {
            return makeSnapshot(50, ['HOST_初始素材.mp4']) as T;
          }
          if (command === 'asset_source_select_and_refresh') {
            hostWindow.__shadowHostCalls!.selectSource += 1;
            return makeSnapshot(51, [
              'HOST_初始素材.mp4',
              'HOST_选择新增素材.mp4',
            ]) as T;
          }
          throw new Error(`unexpected command: ${command}`);
        },
      },
    };
  });
  await page.reload();
  await page.waitForLoadState('networkidle');

  await page.getByRole('button', { name: '文件', exact: true }).click();
  await page
    .getByRole('menuitem', { name: '导入素材文件夹', exact: true })
    .click();
  await expect(page.getByText('已导入授权素材源，共 2 项', { exact: true })).toBeVisible();

  const root = page.locator('.desktop-root');
  await expect(root).toHaveAttribute('data-projection-status', 'host');
  await expect(root).toHaveAttribute('data-projection-revision', '51');
  await expect(
    page.getByRole('contentinfo').getByText('素材 2 项', { exact: true }),
  ).toBeVisible();
  await page
    .locator('.tree-folder-row')
    .filter({ hasText: '授权素材源' })
    .click();
  await expect(
    page.locator('.tree-file-row').filter({ hasText: 'HOST_选择新增素材.mp4' }),
  ).toBeVisible();
  await expect
    .poll(() =>
      page.evaluate(
        () =>
          (
            window as Window & {
              __shadowHostCalls?: { selectSource: number };
            }
          ).__shadowHostCalls?.selectSource,
      ),
    )
    .toBe(1);
});

test('native folder cancellation and failure preserve the last-good projection', async ({
  page,
}) => {
  await page.addInitScript(() => {
    const snapshot = {
      schemaVersion: 1,
      revision: 60,
      contextDigest: 'host:projection:60',
      assets: [
        {
          id: 'host-stable',
          name: 'HOST_稳定素材.mp4',
          type: '视频',
          duration: 12,
          size: '未知',
          resolution: '未知',
          bins: ['host-bin'],
          ng: 0,
          people: [],
          source: '授权素材源',
          updated: '刚刚',
          status: '待分析',
        },
      ],
      bins: [
        {
          id: 'host-bin',
          label: '授权素材源',
          assetIds: ['host-stable'],
        },
      ],
      smartBins: [],
      defaultUserBins: [],
      evidence: {},
      chatHistory: [],
      initialPositions: {
        'host-stable': { x: 32, y: 32, z: 1 },
      },
    };
    const hostWindow = window as Window & {
      __shadowSourceMode?: 'cancel' | 'fail';
      __TAURI__?: {
        core?: {
          invoke<T>(command: string): Promise<T>;
        };
      };
    };
    hostWindow.__shadowSourceMode = 'cancel';
    hostWindow.__TAURI__ = {
      core: {
        invoke: async <T,>(command: string) => {
          if (command === 'projection_read') return snapshot as T;
          if (command === 'asset_source_select_and_refresh') {
            if (hostWindow.__shadowSourceMode === 'cancel') return null as T;
            throw new Error('selected source scan failed');
          }
          throw new Error(`unexpected command: ${command}`);
        },
      },
    };
  });
  await page.reload();
  await page.waitForLoadState('networkidle');

  const root = page.locator('.desktop-root');
  const openImport = async () => {
    await page.getByRole('button', { name: '文件', exact: true }).click();
    await page
      .getByRole('menuitem', { name: '导入素材文件夹', exact: true })
      .click();
  };

  await openImport();
  await expect(root).toHaveAttribute('data-projection-status', 'host');
  await expect(root).toHaveAttribute('data-projection-revision', '60');
  await expect(page.getByText('已取消选择素材文件夹', { exact: true })).toBeVisible();
  await expect(page.locator('[data-asset-id="host-stable"]')).toBeVisible();

  await page.evaluate(() => {
    (
      window as Window & {
        __shadowSourceMode?: 'cancel' | 'fail';
      }
    ).__shadowSourceMode = 'fail';
  });
  await openImport();
  await expect(
    page.getByText('素材导入失败，已保留上一次可用投影', { exact: true }),
  ).toBeVisible();
  await expect(root).toHaveAttribute('data-projection-status', 'degraded');
  await expect(root).toHaveAttribute('data-projection-revision', '60');
  await expect(page.locator('[data-asset-id="host-stable"]')).toBeVisible();
});

test('collection navigation scopes the canvas and clears stale host bins', async ({
  page,
}) => {
  await page.addInitScript(() => {
    const snapshot = (revision: number, includeCollection: boolean) => ({
      schemaVersion: 1,
      revision,
      contextDigest: `host:projection:${revision}`,
      assets: [
        {
          id: 'host-a1',
          name: 'HOST_人物采访.mp4',
          type: '视频',
          duration: 30,
          size: '未知',
          resolution: '1920x1080',
          bins: includeCollection
            ? ['host-bin', 'collection-person']
            : ['host-bin'],
          ng: 2,
          people: ['人物甲'],
          source: '授权素材源',
          updated: '刚刚',
          status: '已分析',
        },
        {
          id: 'host-a2',
          name: 'HOST_城市空镜.mp4',
          type: '视频',
          duration: 20,
          size: '未知',
          resolution: '1920x1080',
          bins: ['host-bin'],
          ng: 0,
          people: [],
          source: '授权素材源',
          updated: '刚刚',
          status: '已分析',
        },
      ],
      bins: [
        {
          id: 'host-bin',
          label: '授权素材源',
          assetIds: ['host-a1', 'host-a2'],
        },
      ],
      smartBins: [],
      defaultUserBins: includeCollection
        ? [
            {
              id: 'collection-person',
              label: '人物采访',
              assetIds: ['host-a1'],
            },
          ]
        : [],
      evidence: {},
      chatHistory: [],
      initialPositions: {
        'host-a1': { x: 32, y: 32, z: 1 },
        'host-a2': { x: 268, y: 32, z: 2 },
      },
    });
    const hostWindow = window as Window & {
      __shadowHostCalls?: { refresh: number };
      __TAURI__?: {
        core?: {
          invoke<T>(command: string): Promise<T>;
        };
      };
    };
    hostWindow.__shadowHostCalls = { refresh: 0 };
    hostWindow.__TAURI__ = {
      core: {
        invoke: async <T,>(command: string) => {
          if (command === 'projection_read') return snapshot(70, true) as T;
          if (command === 'asset_source_select_and_refresh') {
            hostWindow.__shadowHostCalls!.refresh += 1;
            return snapshot(71, false) as T;
          }
          throw new Error(`unexpected command: ${command}`);
        },
      },
    };
  });
  await page.reload();
  await page.waitForLoadState('networkidle');

  const collection = page
    .locator('.tree-folder-row')
    .filter({ hasText: '人物采访' });
  const workspace = page.getByRole('region', { name: '素材画布' });
  const interview = page.locator('[data-asset-id="host-a1"]');
  const broll = page.locator('[data-asset-id="host-a2"]');

  await collection.click();
  await expect(collection).toHaveAttribute('aria-pressed', 'true');
  await expect(workspace).toHaveAttribute('data-active-bin-id', 'collection-person');
  await expect(interview).toHaveAttribute('data-filtered-out', 'false');
  await expect(broll).toHaveAttribute('data-filtered-out', 'true');
  await expect(broll).toHaveAttribute('aria-disabled', 'true');
  await expect(page.locator('.asset-card')).toHaveCount(2);
  await expect(page.locator('.toolbar-summary')).toContainText('1/2 · 人物采访');

  await broll.click({ force: true });
  await expect(broll).toHaveAttribute('aria-pressed', 'false');

  await page.getByPlaceholder('搜索本画布…').fill('不存在');
  await expect(page.locator('.toolbar-summary')).toContainText('0/2 · 人物采访');
  await page.getByPlaceholder('搜索本画布…').fill('');

  await collection.click();
  await expect(collection).toHaveAttribute('aria-pressed', 'false');
  await expect(workspace).toHaveAttribute('data-active-bin-id', '');
  await expect(broll).toHaveAttribute('data-filtered-out', 'false');

  await collection.click();
  await page.getByRole('button', { name: '文件', exact: true }).click();
  await page
    .getByRole('menuitem', { name: '导入素材文件夹', exact: true })
    .click();
  await expect(page.locator('.desktop-root')).toHaveAttribute(
    'data-projection-revision',
    '71',
  );
  await expect(collection).toHaveCount(0);
  await expect(workspace).toHaveAttribute('data-active-bin-id', '');
  await expect(broll).toHaveAttribute('data-filtered-out', 'false');
});

test('MediaWorkspace uses Host search results inside the current canvas', async ({
  page,
}) => {
  await page.addInitScript(
    ({ projection }) => {
      const hostWindow = window as Window & {
        __workspaceSearchCalls?: Array<Record<string, unknown>>;
      };
      hostWindow.__workspaceSearchCalls = [];
      window.shadowStudio = {
        projection: {
          read: async () => projection,
        },
        assets: {
          refresh: async () => projection,
          selectSource: async () => null,
          search: async (request) => {
            hostWindow.__workspaceSearchCalls!.push(request);
            return {
              query: request.query,
              status: 'MATCHED',
              revision: projection.revision,
              contextDigest: 'host:search:80',
              mode: 'FTS5',
              degradation: null,
              appliedFilters: {
                assetKinds: request.assetKinds ?? [],
                availabilities: request.availabilities ?? [],
                mediaStatuses: request.mediaStatuses ?? [],
              },
              sort: request.sort ?? 'RELEVANCE',
              matches: [
                {
                  assetId: 'host-related',
                  displayName: 'HOST_关联镜头.mp4',
                  reasonCodes: ['DISPLAY_NAME_FTS'],
                  evidenceRefs: ['projection:80:asset:host-related:display-name'],
                },
                {
                  assetId: 'host-interview',
                  displayName: 'HOST_人物采访.mp4',
                  reasonCodes: ['DISPLAY_NAME_FTS'],
                  evidenceRefs: ['projection:80:asset:host-interview:display-name'],
                },
                {
                  assetId: 'outside-current-projection',
                  displayName: '越界结果.mp4',
                  reasonCodes: ['DISPLAY_NAME_FTS'],
                  evidenceRefs: ['projection:80:asset:outside:display-name'],
                },
              ],
            };
          },
          propose: async () => {
            throw new Error('not used');
          },
          confirm: async () => {
            throw new Error('not used');
          },
        },
      };
    },
    { projection: makeWorkspaceSearchProjection() },
  );
  await page.reload();
  await page.waitForLoadState('networkidle');

  const workspace = page.getByRole('region', { name: '素材画布' });
  await page.getByPlaceholder('搜索本画布…').fill('采访');

  await expect(workspace).toHaveAttribute('data-search-state', 'ready');
  await expect(workspace).toHaveAttribute('data-search-mode', 'FTS5');
  await expect(page.locator('.toolbar-summary')).toContainText('2/3');
  await expect(page.locator('[data-asset-id="host-related"]')).toHaveAttribute(
    'data-filtered-out',
    'false',
  );
  await expect(page.locator('[data-asset-id="host-interview"]')).toHaveAttribute(
    'data-filtered-out',
    'false',
  );
  await expect(page.locator('[data-asset-id="host-city"]')).toHaveAttribute(
    'data-filtered-out',
    'true',
  );
  await expect(page.locator('[data-asset-id="host-city"]')).toHaveAttribute(
    'aria-disabled',
    'true',
  );

  await expect
    .poll(() =>
      page.evaluate(
        () =>
          (
            window as Window & {
              __workspaceSearchCalls?: Array<Record<string, unknown>>;
            }
          ).__workspaceSearchCalls,
      ),
    )
    .toEqual([
      {
        query: '采访',
        assetKinds: [],
        availabilities: [],
        mediaStatuses: [],
        sort: 'RELEVANCE',
        limit: 200,
      },
    ]);
});

test('MediaWorkspace ignores stale Host search responses', async ({ page }) => {
  await page.addInitScript(
    ({ projection }) => {
      const hostWindow = window as Window & {
        __workspaceSearchCalls?: string[];
      };
      hostWindow.__workspaceSearchCalls = [];
      window.shadowStudio = {
        projection: {
          read: async () => projection,
        },
        assets: {
          refresh: async () => projection,
          selectSource: async () => null,
          search: async (request) => {
            hostWindow.__workspaceSearchCalls!.push(request.query);
            const isFirst = request.query === 'first';
            await new Promise((resolve) => window.setTimeout(resolve, isFirst ? 360 : 20));
            const assetId = isFirst ? 'host-interview' : 'host-related';
            return {
              query: request.query,
              status: 'MATCHED',
              revision: projection.revision,
              contextDigest: `host:search:${request.query}`,
              mode: 'FTS5',
              degradation: null,
              appliedFilters: {
                assetKinds: [],
                availabilities: [],
                mediaStatuses: [],
              },
              sort: 'RELEVANCE',
              matches: [
                {
                  assetId,
                  displayName: assetId,
                  reasonCodes: ['DISPLAY_NAME_FTS'],
                  evidenceRefs: [`projection:81:asset:${assetId}:display-name`],
                },
              ],
            };
          },
          propose: async () => {
            throw new Error('not used');
          },
          confirm: async () => {
            throw new Error('not used');
          },
        },
      };
    },
    { projection: makeWorkspaceSearchProjection(81) },
  );
  await page.reload();
  await page.waitForLoadState('networkidle');

  const search = page.getByPlaceholder('搜索本画布…');
  await search.fill('first');
  await expect
    .poll(() =>
      page.evaluate(
        () =>
          (
            window as Window & {
              __workspaceSearchCalls?: string[];
            }
          ).__workspaceSearchCalls,
      ),
    )
    .toEqual(['first']);
  await search.fill('second');

  const workspace = page.getByRole('region', { name: '素材画布' });
  await expect(workspace).toHaveAttribute('data-search-state', 'ready');
  await expect(page.locator('[data-asset-id="host-related"]')).toHaveAttribute(
    'data-filtered-out',
    'false',
  );
  await expect(page.locator('[data-asset-id="host-interview"]')).toHaveAttribute(
    'data-filtered-out',
    'true',
  );
  await page.waitForTimeout(420);
  await expect(page.locator('[data-asset-id="host-related"]')).toHaveAttribute(
    'data-filtered-out',
    'false',
  );
  await expect(page.locator('[data-asset-id="host-interview"]')).toHaveAttribute(
    'data-filtered-out',
    'true',
  );
});

test('MediaWorkspace falls back to local filename matching after Host search failure', async ({
  page,
}) => {
  await page.addInitScript(
    ({ projection }) => {
      window.shadowStudio = {
        projection: {
          read: async () => projection,
        },
        assets: {
          refresh: async () => projection,
          selectSource: async () => null,
          search: () => {
            throw new Error('C:\\sensitive\\host-search.db is unavailable');
          },
          propose: async () => {
            throw new Error('not used');
          },
          confirm: async () => {
            throw new Error('not used');
          },
        },
      };
    },
    { projection: makeWorkspaceSearchProjection(82) },
  );
  await page.reload();
  await page.waitForLoadState('networkidle');

  const workspace = page.getByRole('region', { name: '素材画布' });
  await page.getByPlaceholder('搜索本画布…').fill('人物采访');
  await expect(workspace).toHaveAttribute('data-search-state', 'fallback');
  await expect(page.locator('.toolbar-summary')).toContainText('1/3');
  await expect(page.locator('.toolbar-summary')).toContainText('本地回退');
  await expect(page.locator('.toolbar-summary')).toHaveAttribute(
    'title',
    'Host 检索暂不可用，已显示本地名称匹配',
  );
  await expect(page.locator('.toolbar-summary')).not.toHaveAttribute(
    'title',
    /sensitive|host-search\.db/,
  );
  await expect(page.locator('[data-asset-id="host-interview"]')).toHaveAttribute(
    'data-filtered-out',
    'false',
  );
  await expect(page.locator('[data-asset-id="host-related"]')).toHaveAttribute(
    'data-filtered-out',
    'true',
  );
});

test('Tauri bridge forwards canonical search configuration to search and proposal commands', async ({
  page,
}) => {
  await page.addInitScript(() => {
    const hostWindow = window as Window & {
      __tauriAssetCalls?: Array<{
        command: string;
        args?: Record<string, unknown>;
      }>;
      __TAURI__?: {
        core?: {
          invoke<T>(
            command: string,
            args?: Record<string, unknown>,
          ): Promise<T>;
        };
      };
    };
    hostWindow.__tauriAssetCalls = [];
    hostWindow.__TAURI__ = {
      core: {
        invoke: async <T,>(
          command: string,
          args?: Record<string, unknown>,
        ) => {
          if (command === 'projection_read') {
            return {
              schemaVersion: 1,
              revision: 23,
              contextDigest: 'host:projection:23',
              assets: [],
              bins: [],
              smartBins: [],
              defaultUserBins: [],
              evidence: {},
              chatHistory: [],
              initialPositions: {},
            } as T;
          }
          if (
            command === 'asset_search' ||
            command === 'asset_organization_propose'
          ) {
            hostWindow.__tauriAssetCalls!.push({ command, args });
          }
          if (command === 'asset_search') {
            return {
              query: '采访',
              status: 'MATCHED',
              revision: 23,
              contextDigest: 'context-bridge-23',
              mode: 'FTS5',
              degradation: null,
              appliedFilters: {
                assetKinds: ['VIDEO'],
                availabilities: ['ONLINE'],
                mediaStatuses: ['READY'],
              },
              sort: 'DURATION_DESCENDING',
              matches: [
                {
                  assetId: 'host-1',
                  displayName: 'HOST_人物采访.mp4',
                  reasonCodes: ['DISPLAY_NAME_FTS'],
                  evidenceRefs: [
                    'projection:23:asset:host-1:display-name',
                  ],
                },
              ],
            } as T;
          }
          if (command === 'asset_organization_propose') {
            return {
              proposalId: 'proposal-bridge-23',
              contextDigest: 'context-bridge-23',
              physicalFileChanges: false,
              requiresApproval: true,
              collections: [],
            } as T;
          }
          throw new Error(`unexpected command: ${command}`);
        },
      },
    };
  });
  await page.reload();
  await page.waitForLoadState('networkidle');

  const calls = await page.evaluate(async () => {
    const assets = window.shadowStudio?.assets;
    if (!assets?.search) throw new Error('Tauri asset bridge was not installed');
    const search = await assets.search({
      query: '采访',
      assetKinds: ['VIDEO'],
      availabilities: ['ONLINE'],
      mediaStatuses: ['READY'],
      sort: 'DURATION_DESCENDING',
      limit: 37,
    });
    await assets.propose({
      query: search.query,
      assetKinds: search.appliedFilters.assetKinds,
      availabilities: search.appliedFilters.availabilities,
      mediaStatuses: search.appliedFilters.mediaStatuses,
      sort: search.sort,
      limit: 37,
      expectedRevision: search.revision,
      contextDigest: search.contextDigest,
    });
    return (
      window as Window & {
        __tauriAssetCalls?: Array<{
          command: string;
          args?: Record<string, unknown>;
        }>;
      }
    ).__tauriAssetCalls;
  });

  expect(calls).toEqual([
    {
      command: 'asset_search',
      args: {
        query: '采访',
        assetKinds: ['VIDEO'],
        availabilities: ['ONLINE'],
        mediaStatuses: ['READY'],
        sort: 'DURATION_DESCENDING',
        limit: 37,
      },
    },
    {
      command: 'asset_organization_propose',
      args: {
        query: '采访',
        assetKinds: ['VIDEO'],
        availabilities: ['ONLINE'],
        mediaStatuses: ['READY'],
        sort: 'DURATION_DESCENDING',
        limit: 37,
        expectedRevision: 23,
        contextDigest: 'context-bridge-23',
      },
    },
  ]);
});

test('Agent proposal requires explicit approval before host confirmation', async ({
  page,
}) => {
  await page.addInitScript(() => {
    const hostWindow = window as Window & {
      __shadowHostCalls?: {
        search: number;
        propose: number;
        confirm: number;
        read: number;
        order: string[];
        proposalRequest?: {
          query: string;
          assetKinds: string[];
          availabilities: string[];
          mediaStatuses: string[];
          sort: string;
          expectedRevision: number;
          contextDigest: string;
        };
      };
      __resolveInitialProjection?: () => void;
      shadowStudio?: {
        projection?: { read(): Promise<unknown> };
        assets?: {
          refresh(): Promise<unknown>;
          search(request: { query: string }): Promise<unknown>;
          propose(request: {
            query: string;
            expectedRevision: number;
            contextDigest: string;
          }): Promise<unknown>;
          confirm(request: { proposalId: string }): Promise<unknown>;
        };
      };
    };
    window.localStorage.setItem(
      'shadowstudio.client.user-bins.v1',
      JSON.stringify([
        { id: 'manual-bin', label: '手工素材箱', assetIds: ['host-2'] },
      ]),
    );
    hostWindow.__shadowHostCalls = {
      search: 0,
      propose: 0,
      confirm: 0,
      read: 0,
      order: [],
    };
    const assets = [
      {
        id: 'host-1',
        name: 'HOST_人物采访.mp4',
        type: '视频',
        duration: 30,
        size: '未知',
        resolution: '未知',
        bins: ['host-bin'],
        ng: 0,
        people: [],
        source: 'host-bin',
        updated: '刚刚',
        status: '待分析',
      },
      {
        id: 'host-2',
        name: 'HOST_环境空镜.mp4',
        type: '视频',
        duration: 12,
        size: '未知',
        resolution: '未知',
        bins: ['host-bin'],
        ng: 0,
        people: [],
        source: 'host-bin',
        updated: '刚刚',
        status: '待分析',
      },
    ];
    const projectionSnapshot = (confirmed: boolean) => ({
      schemaVersion: 1,
      revision: confirmed ? 8 : 7,
      contextDigest: `host:projection:${confirmed ? 8 : 7}`,
      assets: assets.map((asset) => ({
        ...asset,
        bins: confirmed ? [...asset.bins, 'collection-person'] : asset.bins,
      })),
      bins: [
        {
          id: 'host-bin',
          label: '授权素材源',
          assetIds: ['host-1', 'host-2'],
        },
      ],
      smartBins: [],
      defaultUserBins: confirmed
        ? [
            {
              id: 'collection-person',
              label: '人物采访',
              assetIds: ['host-1', 'host-2'],
            },
          ]
        : [],
      evidence: {},
      chatHistory: [],
      initialPositions: {
        'host-1': { x: 32, y: 32, z: 1 },
        'host-2': { x: 268, y: 32, z: 2 },
      },
    });
    hostWindow.shadowStudio = {
      projection: {
        read: () => {
          hostWindow.__shadowHostCalls!.read += 1;
          if (hostWindow.__shadowHostCalls!.read === 1) {
            return new Promise((resolve) => {
              hostWindow.__resolveInitialProjection = () =>
                resolve(projectionSnapshot(false));
            });
          }
          const confirmed = hostWindow.__shadowHostCalls!.confirm > 0;
          return Promise.resolve(projectionSnapshot(confirmed));
        },
      },
      assets: {
        refresh: async () => {
          throw new Error('not used');
        },
        search: async ({ query }) => {
          hostWindow.__shadowHostCalls!.search += 1;
          hostWindow.__shadowHostCalls!.order.push('search');
          if (query !== '按人物整理素材') throw new Error('unexpected query');
          return {
            query,
            status: 'MATCHED',
            revision: 7,
            contextDigest: 'context-ui-1',
            mode: 'FTS5',
            degradation: null,
            appliedFilters: {
              assetKinds: ['VIDEO'],
              availabilities: ['ONLINE'],
              mediaStatuses: ['READY'],
            },
            sort: 'DURATION_DESCENDING',
            matches: [
              {
                assetId: 'host-1',
                displayName: 'HOST_人物采访.mp4',
                reasonCodes: ['DISPLAY_NAME_FTS'],
                evidenceRefs: [
                  'projection:7:asset:host-1:display-name',
                ],
              },
              {
                assetId: 'host-2',
                displayName: 'HOST_环境空镜.mp4',
                reasonCodes: ['DISPLAY_NAME_SUBSTRING_FALLBACK'],
                evidenceRefs: [
                  'projection:7:asset:host-2:display-name',
                ],
              },
            ],
          };
        },
        propose: async ({
          query,
          assetKinds,
          availabilities,
          mediaStatuses,
          sort,
          expectedRevision,
          contextDigest,
        }) => {
          hostWindow.__shadowHostCalls!.propose += 1;
          hostWindow.__shadowHostCalls!.order.push('propose');
          hostWindow.__shadowHostCalls!.proposalRequest = {
            query,
            assetKinds,
            availabilities,
            mediaStatuses,
            sort,
            expectedRevision,
            contextDigest,
          };
          if (
            query !== '按人物整理素材' ||
            assetKinds.join(',') !== 'VIDEO' ||
            availabilities.join(',') !== 'ONLINE' ||
            mediaStatuses.join(',') !== 'READY' ||
            sort !== 'DURATION_DESCENDING' ||
            expectedRevision !== 7 ||
            contextDigest !== 'context-ui-1'
          ) {
            throw new Error('unexpected proposal context');
          }
          return {
            proposalId: 'proposal-ui-1',
            contextDigest: 'context-ui-1',
            physicalFileChanges: false,
            requiresApproval: true,
            collections: [
              {
                id: 'collection-person',
                label: '人物采访',
                assetIds: ['host-1', 'host-2'],
              },
            ],
          };
        },
        confirm: async ({ proposalId }) => {
          hostWindow.__shadowHostCalls!.confirm += 1;
          if (proposalId !== 'proposal-ui-1') {
            throw new Error('unexpected proposal');
          }
          return {
            proposalId,
            revision: 8,
            status: 'CONFIRMED',
          };
        },
      },
    };
  });
  await page.reload();
  await page.waitForLoadState('networkidle');
  await expect(page.getByText('手工素材箱', { exact: true })).toBeVisible();

  await page.getByRole('textbox', { name: '对话输入' }).fill('按人物整理素材');
  await page.getByRole('button', { name: '发送', exact: true }).click();

  const approve = page.getByRole('button', {
    name: '批准虚拟整理',
    exact: true,
  });
  await expect(approve).toBeVisible();
  await expect(page.getByText('人物采访 · 2 项', { exact: true })).toBeVisible();
  await expect
    .poll(() =>
      page.evaluate(
        () =>
          (
            window as Window & {
              __shadowHostCalls?: {
                search: number;
                propose: number;
                confirm: number;
                order: string[];
                proposalRequest?: {
                  query: string;
                  expectedRevision: number;
                  contextDigest: string;
                };
              };
            }
          ).__shadowHostCalls
            ? {
                search: (
                  window as Window & {
                    __shadowHostCalls?: { search: number };
                  }
                ).__shadowHostCalls!.search,
                propose: (
                  window as Window & {
                    __shadowHostCalls?: {
                      propose: number;
                      confirm: number;
                      read: number;
                    };
                  }
                ).__shadowHostCalls!.propose,
                confirm: (
                  window as Window & {
                    __shadowHostCalls?: {
                      propose: number;
                      confirm: number;
                      read: number;
                    };
                  }
                ).__shadowHostCalls!.confirm,
                order: (
                  window as Window & {
                    __shadowHostCalls?: { order: string[] };
                  }
                ).__shadowHostCalls!.order,
                proposalRequest: (
                  window as Window & {
                    __shadowHostCalls?: {
                      proposalRequest?: {
                        query: string;
                        assetKinds: string[];
                        availabilities: string[];
                        mediaStatuses: string[];
                        sort: string;
                        expectedRevision: number;
                        contextDigest: string;
                      };
                    };
                  }
                ).__shadowHostCalls!.proposalRequest,
              }
            : null,
      ),
    )
    .toEqual({
      search: 1,
      propose: 1,
      confirm: 0,
      order: ['search', 'propose'],
      proposalRequest: {
        query: '按人物整理素材',
        assetKinds: ['VIDEO'],
        availabilities: ['ONLINE'],
        mediaStatuses: ['READY'],
        sort: 'DURATION_DESCENDING',
        expectedRevision: 7,
        contextDigest: 'context-ui-1',
      },
    });

  await approve.click();
  await expect(
    page.getByRole('button', { name: '已批准', exact: true }),
  ).toBeDisabled();
  await expect(page.getByText(/审计修订 8/)).toBeVisible();
  await expect(page.locator('.desktop-root')).toHaveAttribute(
    'data-projection-revision',
    '8',
  );
  await expect(page.getByText('人物采访', { exact: true })).toBeVisible();
  await expect(page.getByText('手工素材箱', { exact: true })).toBeVisible();
  await expect
    .poll(() =>
      page.evaluate(
        () =>
          (
            window as Window & {
              __shadowHostCalls?: {
                search: number;
                propose: number;
                confirm: number;
                read: number;
              };
            }
          ).__shadowHostCalls
            ? {
                search: (
                  window as Window & {
                    __shadowHostCalls?: {
                      search: number;
                      propose: number;
                      confirm: number;
                      read: number;
                    };
                  }
                ).__shadowHostCalls!.search,
                propose: (
                  window as Window & {
                    __shadowHostCalls?: {
                      propose: number;
                      confirm: number;
                      read: number;
                    };
                  }
                ).__shadowHostCalls!.propose,
                confirm: (
                  window as Window & {
                    __shadowHostCalls?: {
                      propose: number;
                      confirm: number;
                      read: number;
                    };
                  }
                ).__shadowHostCalls!.confirm,
              }
            : null,
      ),
    )
    .toEqual({ search: 1, propose: 1, confirm: 1 });
  await page.evaluate(() => {
    (
      window as Window & {
        __resolveInitialProjection?: () => void;
      }
    ).__resolveInitialProjection?.();
  });
  await expect(page.locator('.desktop-root')).toHaveAttribute(
    'data-projection-revision',
    '8',
  );
  await expect(page.getByText('人物采访', { exact: true })).toBeVisible();
});

test('confirmed proposal keeps last-good bins and retries failed Projection readback', async ({
  page,
}) => {
  await page.addInitScript(() => {
    const hostWindow = window as Window & {
      __shadowHostCalls?: {
        search: number;
        propose: number;
        confirm: number;
        read: number;
      };
      shadowStudio?: {
        projection?: { read(): Promise<unknown> };
        assets?: {
          refresh(): Promise<unknown>;
          search(request: { query: string }): Promise<unknown>;
          propose(request: {
            query: string;
            expectedRevision: number;
            contextDigest: string;
          }): Promise<unknown>;
          confirm(request: { proposalId: string }): Promise<unknown>;
        };
      };
    };
    window.localStorage.setItem(
      'shadowstudio.client.user-bins.v1',
      JSON.stringify([
        { id: 'manual-bin', label: '手工素材箱', assetIds: ['host-1'] },
      ]),
    );
    hostWindow.__shadowHostCalls = {
      search: 0,
      propose: 0,
      confirm: 0,
      read: 0,
    };
    const projectionSnapshot = (confirmed: boolean) => ({
      schemaVersion: 1,
      revision: confirmed ? 8 : 7,
      contextDigest: `host:projection:${confirmed ? 8 : 7}`,
      assets: [
        {
          id: 'host-1',
          name: 'HOST_人物采访.mp4',
          type: '视频',
          duration: 30,
          size: '未知',
          resolution: '未知',
          bins: confirmed
            ? ['host-bin', 'existing-bin', 'collection-person']
            : ['host-bin', 'existing-bin'],
          ng: 0,
          people: [],
          source: 'host-bin',
          updated: '刚刚',
          status: '待分析',
        },
      ],
      bins: [
        {
          id: 'host-bin',
          label: '授权素材源',
          assetIds: ['host-1'],
        },
      ],
      smartBins: [],
      defaultUserBins: [
        {
          id: 'existing-bin',
          label: '既有确认集合',
          assetIds: ['host-1'],
        },
        ...(confirmed
          ? [
              {
                id: 'collection-person',
                label: '人物采访',
                assetIds: ['host-1'],
              },
            ]
          : []),
      ],
      evidence: {},
      chatHistory: [],
      initialPositions: {
        'host-1': { x: 32, y: 32, z: 1 },
      },
    });
    hostWindow.shadowStudio = {
      projection: {
        read: async () => {
          hostWindow.__shadowHostCalls!.read += 1;
          if (hostWindow.__shadowHostCalls!.read === 3) {
            throw new Error('readback unavailable');
          }
          return projectionSnapshot(hostWindow.__shadowHostCalls!.read >= 4);
        },
      },
      assets: {
        refresh: async () => {
          throw new Error('not used');
        },
        search: async ({ query }) => {
          hostWindow.__shadowHostCalls!.search += 1;
          if (query !== '按人物整理素材') throw new Error('unexpected query');
          return {
            query,
            status: 'MATCHED',
            revision: 7,
            contextDigest: 'context-ui-retry',
            mode: 'FTS5',
            degradation: null,
            appliedFilters: {
              assetKinds: [],
              availabilities: [],
              mediaStatuses: [],
            },
            sort: 'RELEVANCE',
            matches: [
              {
                assetId: 'host-1',
                displayName: 'HOST_人物采访.mp4',
                reasonCodes: ['DISPLAY_NAME_FTS'],
                evidenceRefs: [
                  'projection:7:asset:host-1:display-name',
                ],
              },
            ],
          };
        },
        propose: async ({ query, expectedRevision, contextDigest }) => {
          hostWindow.__shadowHostCalls!.propose += 1;
          if (
            query !== '按人物整理素材' ||
            expectedRevision !== 7 ||
            contextDigest !== 'context-ui-retry'
          ) {
            throw new Error('unexpected proposal context');
          }
          return {
            proposalId: 'proposal-ui-retry',
            contextDigest: 'context-ui-retry',
            physicalFileChanges: false,
            requiresApproval: true,
            collections: [
              {
                id: 'collection-person',
                label: '人物采访',
                assetIds: ['host-1'],
              },
            ],
          };
        },
        confirm: async ({ proposalId }) => {
          hostWindow.__shadowHostCalls!.confirm += 1;
          if (proposalId !== 'proposal-ui-retry') {
            throw new Error('unexpected proposal');
          }
          return {
            proposalId,
            revision: 8,
            status: 'CONFIRMED',
          };
        },
      },
    };
  });
  await page.reload();
  await page.waitForLoadState('networkidle');
  await expect(page.getByText('既有确认集合', { exact: true })).toBeVisible();
  await expect(page.getByText('手工素材箱', { exact: true })).toBeVisible();

  await page.getByRole('textbox', { name: '对话输入' }).fill('按人物整理素材');
  await page.getByRole('button', { name: '发送', exact: true }).click();
  await page
    .getByRole('button', { name: '批准虚拟整理', exact: true })
    .click();

  const retry = page.getByRole('button', { name: '重试回显', exact: true });
  await expect(retry).toBeEnabled();
  await expect(page.getByText(/Projection 回显失败：readback unavailable/)).toBeVisible();
  await expect(page.locator('.desktop-root')).toHaveAttribute(
    'data-projection-status',
    'degraded',
  );
  await expect(page.locator('.desktop-root')).toHaveAttribute(
    'data-projection-revision',
    '7',
  );
  await expect(page.getByText('既有确认集合', { exact: true })).toBeVisible();
  await expect(page.getByText('手工素材箱', { exact: true })).toBeVisible();

  await retry.click();
  await expect(
    page.getByRole('button', { name: '已批准', exact: true }),
  ).toBeDisabled();
  await expect(page.locator('.desktop-root')).toHaveAttribute(
    'data-projection-revision',
    '8',
  );
  await expect(page.getByText('人物采访', { exact: true })).toBeVisible();
  await expect
    .poll(() =>
      page.evaluate(
        () =>
          (
            window as Window & {
              __shadowHostCalls?: { confirm: number };
            }
          ).__shadowHostCalls?.confirm,
      ),
    )
    .toBe(1);
});

test('empty filename search never starts organization proposal generation', async ({
  page,
}) => {
  await page.addInitScript(() => {
    const hostWindow = window as Window & {
      __shadowHostCalls?: { search: number; propose: number };
    };
    hostWindow.__shadowHostCalls = { search: 0, propose: 0 };
    window.shadowStudio = {
      projection: {
        read: async () => {
          throw new Error('fixture fallback');
        },
      },
      assets: {
        refresh: async () => {
          throw new Error('not used');
        },
        selectSource: async () => null,
        search: async ({ query }) => {
          hostWindow.__shadowHostCalls!.search += 1;
          return {
            query,
            status: 'EMPTY',
            revision: 12,
            contextDigest: 'context-empty-12',
            mode: 'LIKE_FALLBACK',
            degradation: 'FTS5_UNAVAILABLE',
            appliedFilters: {
              assetKinds: [],
              availabilities: [],
              mediaStatuses: [],
            },
            sort: 'RELEVANCE',
            matches: [],
          };
        },
        propose: async () => {
          hostWindow.__shadowHostCalls!.propose += 1;
          throw new Error('propose must not be called');
        },
        confirm: async () => {
          throw new Error('not used');
        },
      },
    };
  });
  await page.reload();
  await page.waitForLoadState('networkidle');

  await page
    .getByRole('textbox', { name: '对话输入' })
    .fill('整理不存在的采访文件');
  await page.getByRole('button', { name: '发送', exact: true }).click();

  await expect(
    page.getByText(
      /当前文件名子串降级检索（本机 FTS5 不可用）未找到.*匹配的文件名/,
    ),
  ).toBeVisible();
  await expect(
    page.getByRole('button', { name: '批准虚拟整理', exact: true }),
  ).toHaveCount(0);
  await expect
    .poll(() =>
      page.evaluate(
        () =>
          (
            window as Window & {
              __shadowHostCalls?: { search: number; propose: number };
            }
          ).__shadowHostCalls,
      ),
    )
    .toEqual({ search: 1, propose: 0 });
});

test('stale search context is reported as proposal generation failure', async ({
  page,
}) => {
  await page.addInitScript(() => {
    const hostWindow = window as Window & {
      __shadowHostCalls?: { search: number; propose: number };
    };
    hostWindow.__shadowHostCalls = { search: 0, propose: 0 };
    window.shadowStudio = {
      projection: {
        read: async () => {
          throw new Error('fixture fallback');
        },
      },
      assets: {
        refresh: async () => {
          throw new Error('not used');
        },
        selectSource: async () => null,
        search: async ({ query }) => {
          hostWindow.__shadowHostCalls!.search += 1;
          return {
            query,
            status: 'MATCHED',
            revision: 12,
            contextDigest: 'context-stale-12',
            mode: 'FTS5',
            degradation: null,
            appliedFilters: {
              assetKinds: [],
              availabilities: [],
              mediaStatuses: [],
            },
            sort: 'RELEVANCE',
            matches: [
              {
                assetId: 'host-1',
                displayName: 'HOST_人物采访.mp4',
                reasonCodes: ['DISPLAY_NAME_FTS'],
                evidenceRefs: [
                  'projection:12:asset:host-1:display-name',
                ],
              },
            ],
          };
        },
        propose: async ({ expectedRevision, contextDigest }) => {
          hostWindow.__shadowHostCalls!.propose += 1;
          if (
            expectedRevision !== 12 ||
            contextDigest !== 'context-stale-12'
          ) {
            throw new Error('unexpected proposal context');
          }
          throw new Error(
            'asset search context is stale: expected Projection revision 12, current revision 13',
          );
        },
        confirm: async () => {
          throw new Error('not used');
        },
      },
    };
  });
  await page.reload();
  await page.waitForLoadState('networkidle');

  await page
    .getByRole('textbox', { name: '对话输入' })
    .fill('按人物整理素材');
  await page.getByRole('button', { name: '发送', exact: true }).click();

  await expect(
    page.getByText(
      /素材整理提案生成失败：asset search context is stale.*current revision 13/,
    ),
  ).toBeVisible();
  await expect
    .poll(() =>
      page.evaluate(
        () =>
          (
            window as Window & {
              __shadowHostCalls?: { search: number; propose: number };
            }
          ).__shadowHostCalls,
      ),
    )
    .toEqual({ search: 1, propose: 1 });
});

test('Provider settings expose safe host status and never persist the API key', async ({
  page,
}) => {
  await page.addInitScript(() => {
    const hostWindow = window as Window & {
      __providerCalls?: {
        stored: number;
        deleted: number;
        apiKey: string | null;
      };
      __TAURI__?: {
        core?: {
          invoke<T>(
            command: string,
            args?: Record<string, unknown>,
          ): Promise<T>;
        };
      };
    };
    hostWindow.__providerCalls = {
      stored: 0,
      deleted: 0,
      apiKey: null,
    };
    window.shadowStudio = {
      projection: {
        read: () => Promise.reject(new Error('fixture fallback')),
      },
    };
    hostWindow.__TAURI__ = {
      core: {
        invoke: async <T,>(
          command: string,
          args?: Record<string, unknown>,
        ) => {
          if (command === 'projection_read') {
            throw new Error('fixture fallback');
          }
          if (command === 'provider_status') {
            return {
              mode: 'openai_compatible',
              state: 'UNCONFIGURED',
              providerId: 'shadowstudio-openai-compatible',
              modelId: 'shadow-model',
              endpointHost: 'api.example.test',
              configured: false,
              dataLevel: 'TEXT_METADATA',
              safeErrorCode: 'PROVIDER_CREDENTIAL_MISSING',
            } as T;
          }
          if (command === 'provider_credential_store') {
            hostWindow.__providerCalls!.stored += 1;
            hostWindow.__providerCalls!.apiKey = String(args?.apiKey ?? '');
            return {
              mode: 'openai_compatible',
              state: 'READY',
              providerId: 'shadowstudio-openai-compatible',
              modelId: 'shadow-model',
              endpointHost: 'api.example.test',
              configured: true,
              dataLevel: 'TEXT_METADATA',
              safeErrorCode: null,
            } as T;
          }
          if (command === 'provider_credential_delete') {
            hostWindow.__providerCalls!.deleted += 1;
            hostWindow.__providerCalls!.apiKey = null;
            return {
              mode: 'openai_compatible',
              state: 'UNCONFIGURED',
              providerId: 'shadowstudio-openai-compatible',
              modelId: 'shadow-model',
              endpointHost: 'api.example.test',
              configured: false,
              dataLevel: 'TEXT_METADATA',
              safeErrorCode: 'PROVIDER_CREDENTIAL_MISSING',
            } as T;
          }
          throw new Error(`unexpected command: ${command}`);
        },
      },
    };
  });
  await page.reload();
  await page.waitForLoadState('networkidle');

  await page
    .getByRole('button', {
      name: '模型、思维强度与执行权限',
      exact: true,
    })
    .click();
  const provider = page.getByRole('region', {
    name: 'Provider 安全状态',
    exact: true,
  });
  await expect(provider).toContainText('等待凭据');
  await expect(provider).toContainText('shadow-model');
  await expect(provider).toContainText('api.example.test');
  await expect(provider).toContainText('PROVIDER_CREDENTIAL_MISSING');

  const apiKey = provider.getByLabel('API Key', { exact: true });
  await apiKey.fill('stage9-browser-test-secret');
  await provider.getByRole('button', { name: '保存', exact: true }).click();
  await expect(provider).toContainText('已安全配置');
  await expect(apiKey).toHaveValue('');
  await expect(provider).not.toContainText('stage9-browser-test-secret');
  expect(
    await page.evaluate(async () => {
      const databases =
        'databases' in indexedDB ? await indexedDB.databases() : [];
      const localStorageSnapshot = JSON.stringify(window.localStorage);
      const sessionStorageSnapshot = JSON.stringify(window.sessionStorage);
      return {
        localStorageContainsSecret: localStorageSnapshot.includes(
          'stage9-browser-test-secret',
        ),
        sessionStorageContainsSecret: sessionStorageSnapshot.includes(
          'stage9-browser-test-secret',
        ),
        urlContainsSecret: window.location.href.includes(
          'stage9-browser-test-secret',
        ),
        providerDatabase: databases.some((database) =>
          database.name?.toLowerCase().includes('provider'),
        ),
      };
    }),
  ).toEqual({
    localStorageContainsSecret: false,
    sessionStorageContainsSecret: false,
    urlContainsSecret: false,
    providerDatabase: false,
  });
  await expect
    .poll(() =>
      page.evaluate(
        () =>
          (
            window as Window & {
              __providerCalls?: {
                stored: number;
                deleted: number;
                apiKey: string | null;
              };
            }
          ).__providerCalls,
      ),
    )
    .toEqual({
      stored: 1,
      deleted: 0,
      apiKey: 'stage9-browser-test-secret',
    });

  await provider.getByRole('button', { name: '删除', exact: true }).click();
  await expect(provider).toContainText('等待凭据');
  await expect
    .poll(() =>
      page.evaluate(
        () =>
          (
            window as Window & {
              __providerCalls?: {
                stored: number;
                deleted: number;
                apiKey: string | null;
              };
            }
          ).__providerCalls,
      ),
    )
    .toEqual({
      stored: 1,
      deleted: 1,
      apiKey: null,
    });
});

test('Provider settings discard failed credentials and ignore stale status responses', async ({
  page,
}) => {
  await page.addInitScript(() => {
    const unconfigured = {
      mode: 'openai_compatible' as const,
      state: 'UNCONFIGURED' as const,
      providerId: 'shadowstudio-openai-compatible',
      modelId: 'shadow-model',
      endpointHost: 'api.example.test',
      configured: false,
      dataLevel: 'TEXT_METADATA' as const,
      safeErrorCode: 'PROVIDER_CREDENTIAL_MISSING',
    };
    const ready = {
      ...unconfigured,
      state: 'READY' as const,
      configured: true,
      safeErrorCode: null,
    };
    let statusCalls = 0;
    let resolveFirstStatus:
      | ((value: typeof unconfigured) => void)
      | undefined;
    (
      window as Window & {
        __providerRace?: {
          calls(): number;
          resolveFirst(): void;
        };
      }
    ).__providerRace = {
      calls: () => statusCalls,
      resolveFirst: () => resolveFirstStatus?.(unconfigured),
    };
    window.shadowStudio = {
      provider: {
        status: () => {
          statusCalls += 1;
          if (statusCalls === 1) {
            return new Promise((resolve) => {
              resolveFirstStatus = resolve;
            });
          }
          return Promise.resolve(ready);
        },
        storeCredential: () => Promise.reject(new Error('safe failure')),
        deleteCredential: () => Promise.resolve(unconfigured),
      },
    };
  });
  await page.reload();
  await page.waitForLoadState('networkidle');

  const settingsButton = page.getByRole('button', {
    name: '模型、思维强度与执行权限',
    exact: true,
  });
  await settingsButton.click();
  await expect
    .poll(() =>
      page.evaluate(
        () =>
          (
            window as Window & {
              __providerRace?: { calls(): number };
            }
          ).__providerRace?.calls(),
      ),
    )
    .toBe(1);
  await page.locator('.MuiBackdrop-root').click({ position: { x: 5, y: 5 } });
  await settingsButton.click();

  const provider = page.getByRole('region', {
    name: 'Provider 安全状态',
    exact: true,
  });
  const apiKey = provider.getByLabel('API Key', { exact: true });
  await expect(provider).toContainText('已安全配置');
  await expect(apiKey).toBeDisabled();
  await page.evaluate(() =>
    (
      window as Window & {
        __providerRace?: { resolveFirst(): void };
      }
    ).__providerRace?.resolveFirst(),
  );
  await expect(apiKey).toBeEnabled();
  await expect(provider).toContainText('已安全配置');

  await apiKey.fill('stage9-failed-secret');
  await provider.getByRole('button', { name: '保存', exact: true }).click();
  await expect(apiKey).toHaveValue('');
  await page.locator('.MuiBackdrop-root').click({ position: { x: 5, y: 5 } });
  await expect(provider).toBeHidden();
  await page.locator('.composer-config').click();
  await expect(apiKey).toHaveValue('');
  await expect(provider).not.toContainText('stage9-failed-secret');
});

test('Provider settings disable credential writes while the real host is unavailable', async ({
  page,
}) => {
  await page.addInitScript(() => {
    let storeCalls = 0;
    (
      window as Window & {
        __unavailableProviderStoreCalls?: () => number;
      }
    ).__unavailableProviderStoreCalls = () => storeCalls;
    window.shadowStudio = {
      provider: {
        status: () =>
          Promise.resolve({
            mode: 'openai_compatible',
            state: 'UNAVAILABLE',
            providerId: 'shadowstudio-openai-compatible',
            modelId: 'shadow-model',
            endpointHost: 'api.example.test',
            configured: false,
            dataLevel: 'TEXT_METADATA',
            safeErrorCode: 'PROVIDER_SECRET_STORE_UNAVAILABLE',
          }),
        storeCredential: () => {
          storeCalls += 1;
          return Promise.reject(new Error('must not be called'));
        },
        deleteCredential: () => Promise.reject(new Error('must not be called')),
      },
    };
  });
  await page.reload();
  await page.waitForLoadState('networkidle');
  await page
    .getByRole('button', {
      name: '模型、思维强度与执行权限',
      exact: true,
    })
    .click();

  const provider = page.getByRole('region', {
    name: 'Provider 安全状态',
    exact: true,
  });
  await expect(provider).toContainText('当前不可用');
  await expect(provider).toContainText('PROVIDER_SECRET_STORE_UNAVAILABLE');
  await expect(provider.getByLabel('API Key', { exact: true })).toBeDisabled();
  await expect(
    provider.getByRole('button', { name: '保存', exact: true }),
  ).toBeDisabled();
  expect(
    await page.evaluate(
      () =>
        (
          window as Window & {
            __unavailableProviderStoreCalls?: () => number;
          }
        ).__unavailableProviderStoreCalls?.(),
    ),
  ).toBe(0);
});

test('Agent tabs and history menu have deterministic keyboard focus', async ({
  page,
}) => {
  const chatTab = page.getByRole('tab', { name: '会话', exact: true });
  const taskTab = page.getByRole('tab', { name: '任务', exact: true });
  const historyTab = page.getByRole('tab', { name: '对话历史', exact: true });

  await chatTab.focus();
  await page.keyboard.press('ArrowRight');
  await expect(taskTab).toBeFocused();
  await expect(taskTab).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByRole('tabpanel', { name: '任务' })).toBeVisible();

  await page.waitForTimeout(220);
  await page.keyboard.press('End');
  await expect(historyTab).toBeFocused();
  await expect(historyTab).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByRole('tabpanel', { name: '对话历史' })).toBeVisible();

  await page.waitForTimeout(220);
  const firstHistory = page.locator('.history-row').first();
  await firstHistory.focus();
  await page.keyboard.press('Shift+F10');

  const historyMenu = page.getByRole('menu', {
    name: /对话历史操作/,
  });
  const restoreItem = page.getByRole('menuitem', {
    name: '恢复对话',
    exact: true,
  });
  const copyItem = page.getByRole('menuitem', {
    name: '复制标题',
    exact: true,
  });
  await expect(historyMenu).toBeVisible();
  await expect(restoreItem).toBeFocused();

  await page.keyboard.press('End');
  await expect(copyItem).toBeFocused();
  await page.keyboard.press('Home');
  await expect(restoreItem).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await expect(copyItem).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(historyMenu).toBeHidden();
  await expect(firstHistory).toBeFocused();

  await firstHistory.press('Shift+F10');
  await page.evaluate(() => {
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: {
        writeText: () => Promise.resolve(),
      },
    });
  });
  await copyItem.click();
  await expect(historyMenu).toBeHidden();
  await expect(firstHistory).toBeFocused();

  await firstHistory.press('Shift+F10');
  await restoreItem.click();
  await expect(historyMenu).toBeHidden();
  await expect(chatTab).toBeFocused();
  await expect(chatTab).toHaveAttribute('aria-selected', 'true');
});

test('Agent audit replay stays synchronized and isolated across tasks', async ({
  page,
}) => {
  await page
    .getByRole('button', { name: /任务 14 项 ·/ })
    .click();
  await expect(
    page.getByRole('tab', { name: '任务', exact: true }),
  ).toHaveAttribute('aria-selected', 'true');

  const taskDetail = page.getByRole('region', {
    name: '任务详情',
    exact: true,
  });
  await page
    .getByRole('button', { name: '回到起点', exact: true })
    .click();
  await expect(taskDetail).toContainText('0 / 4 已记录');

  await page.getByRole('button', { name: '下一步', exact: true }).click();
  await expect(taskDetail).toContainText('1 / 4 已记录');

  await page
    .getByRole('button', { name: '播放回放', exact: true })
    .click();
  await page.waitForTimeout(100);
  await page
    .getByRole('button', { name: '撤销窗口已过期 失败', exact: true })
    .click();
  await expect(taskDetail).toContainText('撤销窗口已过期');
  await page.waitForTimeout(1_300);
  await expect(taskDetail).toContainText('2 / 2 已记录');
  await expect(taskDetail).toContainText('第 2 / 2 个事件');
});

test('local canvas selection survives reload without layout drift', async ({
  page,
}) => {
  const assetButton = page.getByRole('button', {
    name: '选择素材 A001_C003_采访补充.mp4',
    exact: true,
  });
  await assetButton.click();
  await expect(assetButton).toHaveAttribute('aria-pressed', 'true');

  await page.reload();
  await page.waitForLoadState('networkidle');
  await expect(
    page.getByRole('button', {
      name: '选择素材 A001_C003_采访补充.mp4',
      exact: true,
    }),
  ).toHaveAttribute('aria-pressed', 'true');

  const metrics = await page.evaluate(() => {
    const ids = Array.from(document.querySelectorAll('[id]')).map(
      (element) => element.id,
    );
    return {
      viewport: [window.innerWidth, window.innerHeight],
      document: [
        document.documentElement.scrollWidth,
        document.documentElement.scrollHeight,
      ],
      duplicateIds: ids.length - new Set(ids).size,
      danglingControls: Array.from(
        document.querySelectorAll<HTMLElement>('[aria-controls]'),
      ).filter((element) => {
        const targetId = element.getAttribute('aria-controls');
        return targetId ? document.getElementById(targetId) === null : false;
      }).length,
      unstableMotion: document.querySelectorAll(
        '[data-motion]:not([data-motion="stable"])',
      ).length,
    };
  });

  expect(metrics).toEqual({
    viewport: [1920, 1080],
    document: [1920, 1080],
    duplicateIds: 0,
    danglingControls: 0,
    unstableMotion: 0,
  });
});
