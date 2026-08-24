import {
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Menu,
  MenuItem,
  Snackbar,
  TextField,
} from '@mui/material';
import {
  Check,
  ChevronDown,
  FolderInput,
  FolderPlus,
  LayoutPanelTop,
  Maximize2,
  Minus,
  PanelRightOpen,
  RotateCcw,
  Save,
  ScanLine,
  Settings2,
  ShieldCheck,
  Sparkles,
  SquarePlus,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import AgentPanel, {
  type AgentTaskSummary,
} from './components/AgentPanel';
import { ToolButton } from './components/Controls';
import InspectorPanel from './components/InspectorPanel';
import MediaWorkspace, {
  type WorkspaceCommand,
  type WorkspaceCommandAction,
} from './components/MediaWorkspace';
import ProjectPanel from './components/ProjectPanel';
import SourceMonitor from './components/SourceMonitor';
import { type BinNode } from './data';
import { useAssetProjection } from './projection/AssetProjectionProvider';

type ExecMode = 'plan' | 'ask' | 'full';

interface LayoutState {
  agentWidth: number;
  binWidth: number;
  inspectorWidth: number;
  topHeight: number;
  inspectorOpen: boolean;
}

interface SavedLayout {
  name: string;
  state: LayoutState;
}

type MenuKey =
  | 'project'
  | 'file'
  | 'settings'
  | 'window'
  | 'help'
  | 'exec'
  | 'layout';

const DEFAULT_LAYOUT: LayoutState = {
  agentWidth: 250,
  binWidth: 230,
  inspectorWidth: 292,
  topHeight: 46,
  inspectorOpen: true,
};

const LAYOUT_KEY = 'shadowstudio.client.layout.v1';
const SAVED_LAYOUTS_KEY = 'shadowstudio.client.saved-layouts.v1';
const ACTIVE_LAYOUT_KEY = 'shadowstudio.client.active-layout.v1';
const SELECTED_ASSET_KEY = 'shadowstudio.client.selected-asset.v1';
const USER_BINS_KEY = 'shadowstudio.client.user-bins.v1';

function readLayout(): LayoutState {
  try {
    const raw = window.localStorage.getItem(LAYOUT_KEY);
    if (!raw) return DEFAULT_LAYOUT;
    return { ...DEFAULT_LAYOUT, ...(JSON.parse(raw) as Partial<LayoutState>) };
  } catch {
    return DEFAULT_LAYOUT;
  }
}

function readSavedLayouts(): SavedLayout[] {
  try {
    const raw = window.localStorage.getItem(SAVED_LAYOUTS_KEY);
    if (!raw) return [];
    const value = JSON.parse(raw);
    return Array.isArray(value) ? value : [];
  } catch {
    return [];
  }
}

function readActiveLayoutName() {
  return window.localStorage.getItem(ACTIVE_LAYOUT_KEY) || '默认';
}

function readSelectedAssetId() {
  return window.localStorage.getItem(SELECTED_ASSET_KEY) || 'a2';
}

interface UserBinState {
  bins: BinNode[];
  customized: boolean;
}

function sanitizeUserBins(value: unknown, fallback: BinNode[]): BinNode[] {
  if (!Array.isArray(value)) return fallback;
  return value.flatMap((item) => {
    if (!item || typeof item !== 'object') return [];
    const candidate = item as Partial<BinNode>;
    if (typeof candidate.id !== 'string' || typeof candidate.label !== 'string') {
      return [];
    }
    const assetIds = Array.isArray(candidate.assetIds)
      ? candidate.assetIds.filter((assetId): assetId is string => typeof assetId === 'string')
      : [];
    return [{ id: candidate.id, label: candidate.label, assetIds }];
  });
}

function readUserBinState(defaultUserBins: BinNode[]): UserBinState {
  try {
    const raw = window.localStorage.getItem(USER_BINS_KEY);
    if (!raw) return { bins: defaultUserBins, customized: false };
    const bins = sanitizeUserBins(JSON.parse(raw) as unknown, defaultUserBins);
    return {
      bins,
      customized: JSON.stringify(bins) !== JSON.stringify(defaultUserBins),
    };
  } catch {
    return { bins: defaultUserBins, customized: false };
  }
}

function mergeProjectedBins(localBins: BinNode[], projectedBins: BinNode[]) {
  const projectedIds = new Set(projectedBins.map((bin) => bin.id));
  return [
    ...localBins.filter((bin) => !projectedIds.has(bin.id)),
    ...projectedBins,
  ];
}

export default function App() {
  const {
    assets,
    bins,
    smartBins,
    defaultUserBins,
    revision: projectionRevision,
    status: projectionStatus,
    error: projectionError,
    hostAvailable,
    hostSnapshotReady,
    selectSourceFromHost,
  } = useAssetProjection();
  const [layout, setLayout] = useState<LayoutState>(readLayout);
  const [savedLayouts, setSavedLayouts] = useState<SavedLayout[]>(readSavedLayouts);
  const [activeLayoutName, setActiveLayoutName] = useState(readActiveLayoutName);
  const [selectedAssetId, setSelectedAssetId] = useState<string | null>(
    readSelectedAssetId,
  );
  const [activeBinId, setActiveBinId] = useState<string | null>(null);
  const [previewPosition, setPreviewPosition] = useState(0);
  const [execMode, setExecMode] = useState<ExecMode>('ask');
  const [initialUserBinState] = useState(() => readUserBinState(defaultUserBins));
  const userBinsCustomizedRef = useRef(initialUserBinState.customized);
  const [localUserBins, setLocalUserBins] = useState<BinNode[]>(
    initialUserBinState.customized ? initialUserBinState.bins : [],
  );
  const [workspaceCommand, setWorkspaceCommand] =
    useState<WorkspaceCommand | null>(null);
  const [agentSettingsRequest, setAgentSettingsRequest] = useState(0);
  const [agentTaskRequest, setAgentTaskRequest] = useState(0);
  const [agentTaskSummary, setAgentTaskSummary] =
    useState<AgentTaskSummary | null>(null);
  const [menu, setMenu] = useState<{ key: MenuKey; anchor: HTMLElement } | null>(
    null,
  );
  const [layoutDialogOpen, setLayoutDialogOpen] = useState(false);
  const [layoutName, setLayoutName] = useState('');
  const [binDialogOpen, setBinDialogOpen] = useState(false);
  const [binName, setBinName] = useState('');
  const [assetRefreshPending, setAssetRefreshPending] = useState(false);
  const [toast, setToast] = useState<{ id: number; message: string } | null>(null);
  const [appSurface, setAppSurface] = useState<'open' | 'leaving' | 'closed' | 'entering'>(
    'open',
  );
  const dragRef = useRef<{
    kind: 'agent' | 'bin' | 'inspector' | 'horizontal';
    startX: number;
    startY: number;
    initial: LayoutState;
    pointerId: number;
    element: HTMLElement;
  } | null>(null);
  const importInputRef = useRef<HTMLInputElement | null>(null);
  const execButtonRef = useRef<HTMLButtonElement | null>(null);
  const toastSequenceRef = useRef(0);

  const selectedAsset = useMemo(
    () => assets.find((asset) => asset.id === selectedAssetId) ?? null,
    [assets, selectedAssetId],
  );
  const userBins = useMemo(
    () =>
      mergeProjectedBins(
        localUserBins,
        hostSnapshotReady || !userBinsCustomizedRef.current
          ? defaultUserBins
          : [],
      ),
    [defaultUserBins, hostSnapshotReady, localUserBins],
  );
  const availableBins = useMemo(
    () => [...bins, ...smartBins, ...userBins],
    [bins, smartBins, userBins],
  );
  const activeBin = useMemo(
    () => availableBins.find((bin) => bin.id === activeBinId) ?? null,
    [activeBinId, availableBins],
  );

  useEffect(() => {
    const knownAssetIds = new Set(assets.map((asset) => asset.id));
    setSelectedAssetId((current) =>
      current && knownAssetIds.has(current) ? current : (assets[0]?.id ?? null),
    );
    setLocalUserBins((current) =>
      current.map((bin) => ({
        ...bin,
        assetIds: bin.assetIds.filter((assetId) => knownAssetIds.has(assetId)),
      })),
    );
  }, [assets]);

  useEffect(() => {
    if (activeBinId && !activeBin) setActiveBinId(null);
  }, [activeBin, activeBinId]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      window.localStorage.setItem(LAYOUT_KEY, JSON.stringify(layout));
    }, 120);
    return () => window.clearTimeout(timer);
  }, [layout]);

  useEffect(() => {
    window.localStorage.setItem(SAVED_LAYOUTS_KEY, JSON.stringify(savedLayouts));
  }, [savedLayouts]);

  useEffect(() => {
    window.localStorage.setItem(ACTIVE_LAYOUT_KEY, activeLayoutName);
  }, [activeLayoutName]);

  useEffect(() => {
    if (userBinsCustomizedRef.current) {
      window.localStorage.setItem(USER_BINS_KEY, JSON.stringify(localUserBins));
    } else {
      window.localStorage.removeItem(USER_BINS_KEY);
    }
  }, [localUserBins]);

  useEffect(() => {
    if (selectedAssetId) {
      window.localStorage.setItem(SELECTED_ASSET_KEY, selectedAssetId);
    } else {
      window.localStorage.removeItem(SELECTED_ASSET_KEY);
    }
  }, [selectedAssetId]);

  useEffect(() => {
    setPreviewPosition(0);
  }, [selectedAssetId]);

  const showToast = useCallback((message: string) => {
    toastSequenceRef.current += 1;
    setToast({ id: toastSequenceRef.current, message });
  }, []);

  const openMenu = (key: MenuKey, anchor: HTMLElement) => {
    setMenu((current) => (current?.key === key ? null : { key, anchor }));
  };

  const closeMenu = () => setMenu(null);

  const requestWorkspaceCommand = (action: WorkspaceCommandAction) => {
    setWorkspaceCommand((current) => ({
      id: (current?.id ?? 0) + 1,
      action,
    }));
    closeMenu();
  };

  const openBinDialog = () => {
    setBinName(`素材箱 ${userBins.length + 1}`);
    setBinDialogOpen(true);
    closeMenu();
  };

  const importAssets = async () => {
    closeMenu();
    if (!hostAvailable) {
      importInputRef.current?.click();
      return;
    }
    setAssetRefreshPending(true);
    try {
      const next = await selectSourceFromHost();
      showToast(
        next
          ? `已导入授权素材源，共 ${next.assets.length} 项`
          : '已取消选择素材文件夹',
      );
    } catch {
      showToast('素材导入失败，已保留上一次可用投影');
    } finally {
      setAssetRefreshPending(false);
    }
  };

  const createUserBin = () => {
    const label = binName.trim();
    if (!label) return;
    const id = `user-${Date.now().toString(36)}`;
    userBinsCustomizedRef.current = true;
    setLocalUserBins((current) => [...current, { id, label, assetIds: [] }]);
    setBinDialogOpen(false);
    setBinName('');
    showToast(`已创建用户素材箱「${label}」`);
  };

  const toggleInspector = () => {
    setLayout((current) => ({ ...current, inspectorOpen: !current.inspectorOpen }));
    setActiveLayoutName('自定义');
  };

  const saveLayout = () => {
    const name = layoutName.trim();
    if (!name) return;
    setSavedLayouts((current) => [
      { name, state: layout },
      ...current.filter((item) => item.name !== name),
    ]);
    setActiveLayoutName(name);
    setLayoutDialogOpen(false);
    setLayoutName('');
    showToast(`已保存布局「${name}」`);
  };

  const restoreLayout = (saved: SavedLayout) => {
    setLayout(saved.state);
    setActiveLayoutName(saved.name);
    closeMenu();
    showToast(`已恢复布局「${saved.name}」`);
  };

  const deleteLayout = (name: string) => {
    setSavedLayouts((current) => current.filter((item) => item.name !== name));
    if (activeLayoutName === name) setActiveLayoutName('自定义');
    showToast(`已删除布局「${name}」`);
  };

  const beginResize = (
    event: React.PointerEvent<HTMLDivElement>,
    kind: 'agent' | 'bin' | 'inspector' | 'horizontal',
  ) => {
    event.preventDefault();
    dragRef.current = {
      kind,
      startX: event.clientX,
      startY: event.clientY,
      initial: layout,
      pointerId: event.pointerId,
      element: event.currentTarget,
    };
    event.currentTarget.setPointerCapture(event.pointerId);
    document.body.classList.add(kind === 'horizontal' ? 'resizing-row' : 'resizing-col');
  };

  const moveResize = (event: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    const dx = event.clientX - drag.startX;
    const dy = event.clientY - drag.startY;
    setLayout((current) => {
      if (drag.kind === 'agent') {
        return { ...current, agentWidth: Math.min(360, Math.max(220, drag.initial.agentWidth + dx)) };
      }
      if (drag.kind === 'bin') {
        return { ...current, binWidth: Math.min(340, Math.max(190, drag.initial.binWidth + dx)) };
      }
      if (drag.kind === 'inspector') {
        return {
          ...current,
          inspectorWidth: Math.min(
            520,
            Math.max(250, drag.initial.inspectorWidth - dx),
          ),
        };
      }
      return {
        ...current,
        topHeight: Math.min(70, Math.max(32, drag.initial.topHeight + (dy / window.innerHeight) * 100)),
      };
    });
  };

  const endResize = (event: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    if (drag.element.hasPointerCapture(event.pointerId)) {
      drag.element.releasePointerCapture(event.pointerId);
    }
    dragRef.current = null;
    document.body.classList.remove('resizing-col', 'resizing-row');
    setActiveLayoutName('自定义');
  };

  const closeApp = (kind: 'minimize' | 'close') => {
    setAppSurface('leaving');
    window.setTimeout(() => {
      setAppSurface('closed');
      showToast(kind === 'minimize' ? '窗口已最小化' : '窗口已关闭，可从返回面板重新打开');
    }, 220);
  };

  const reopenApp = () => {
    setAppSurface('entering');
    window.setTimeout(() => setAppSurface('open'), 20);
  };

  const execLabels: Record<ExecMode, string> = {
    plan: '只读计划',
    ask: '执行前询问',
    full: '完全访问',
  };

  return (
    <div
      className="desktop-root"
      data-projection-status={projectionStatus}
      data-projection-revision={String(projectionRevision)}
    >
      <div
        className={`app-shell surface-${appSurface}`}
        style={{
          '--agent-width': `${layout.agentWidth}px`,
          '--bin-width': `${layout.binWidth}px`,
          '--inspector-width': layout.inspectorOpen ? `${layout.inspectorWidth}px` : '0px',
          '--top-height': `${layout.topHeight}%`,
        } as React.CSSProperties}
        aria-hidden={appSurface === 'closed'}
      >
        <header className="menubar">
          <div className="brand" aria-label="ShadowStudio">
            <span className="brand-mark">SS</span>
            <strong>ShadowStudio</strong>
          </div>

          <button className="menu-trigger" type="button" onClick={(event) => openMenu('project', event.currentTarget)}>
            项目
          </button>
          <button className="menu-trigger" type="button" onClick={(event) => openMenu('file', event.currentTarget)}>
            文件
          </button>
          <button className="menu-trigger" type="button" onClick={(event) => openMenu('settings', event.currentTarget)}>
            设置
          </button>
          <button className="menu-trigger" type="button" onClick={(event) => openMenu('window', event.currentTarget)}>
            窗口
          </button>
          <button className="menu-trigger" type="button" onClick={(event) => openMenu('help', event.currentTarget)}>
            帮助
          </button>

          <div className="menubar-spacer" />

          <button
            ref={execButtonRef}
            className="status-chip"
            type="button"
            onClick={(event) => openMenu('exec', event.currentTarget)}
          >
            <ShieldCheck size={13} />
            <span>执行权限</span>
            <strong>{execLabels[execMode]}</strong>
            <ChevronDown size={12} />
          </button>
          <button
            className="status-chip"
            type="button"
            onClick={(event) => openMenu('layout', event.currentTarget)}
          >
            <LayoutPanelTop size={13} />
            <span>布局</span>
            <strong>{activeLayoutName}</strong>
            <ChevronDown size={12} />
          </button>

          <div className="window-actions" aria-label="窗口控制">
            <ToolButton label="最小化" icon={Minus} compact onClick={() => closeApp('minimize')} />
            <ToolButton label="关闭窗口" icon={X} compact onClick={() => closeApp('close')} />
          </div>
        </header>

        <div className={`body-columns ${layout.inspectorOpen ? 'inspector-open' : 'inspector-closed'}`}>
          <AgentPanel
            execMode={execMode}
            onExecModeChange={setExecMode}
            onToast={showToast}
            settingsRequest={agentSettingsRequest}
            taskTabRequest={agentTaskRequest}
            onTaskSummaryChange={setAgentTaskSummary}
          />
          <div
            className="splitter-v"
            role="separator"
            aria-label="调整 Agent 面板宽度"
            tabIndex={0}
            onPointerDown={(event) => beginResize(event, 'agent')}
            onPointerMove={moveResize}
            onPointerUp={endResize}
            onPointerCancel={endResize}
          />

          <ProjectPanel
            selectedAssetId={selectedAssetId}
            onSelectAsset={setSelectedAssetId}
            userBins={userBins}
            onCreateUserBin={openBinDialog}
            activeBinId={activeBinId}
            onSelectBin={setActiveBinId}
          />
          <div
            className="splitter-v"
            role="separator"
            aria-label="调整项目树宽度"
            tabIndex={0}
            onPointerDown={(event) => beginResize(event, 'bin')}
            onPointerMove={moveResize}
            onPointerUp={endResize}
            onPointerCancel={endResize}
          />

          <main
            className={`main-region ${layout.inspectorOpen ? 'inspector-open' : 'inspector-closed'}`}
            aria-label="媒体管理工作区"
          >
            <div className={`top-band ${layout.inspectorOpen ? 'inspector-open' : 'inspector-closed'}`}>
              <SourceMonitor
                asset={selectedAsset}
                position={previewPosition}
                onPositionChange={setPreviewPosition}
                onToast={showToast}
              />

              <div
                className="splitter-v inspector-splitter"
                role="separator"
                aria-label="调整检查器宽度"
                tabIndex={layout.inspectorOpen ? 0 : -1}
                onPointerDown={(event) => beginResize(event, 'inspector')}
                onPointerMove={moveResize}
                onPointerUp={endResize}
                onPointerCancel={endResize}
              />

              <aside
                className={`inspector-slot ${layout.inspectorOpen ? 'open' : 'closed'}`}
                aria-label="素材检查器"
                aria-hidden={!layout.inspectorOpen}
              >
                <InspectorPanel
                  asset={selectedAsset}
                  onClose={toggleInspector}
                  onJump={setPreviewPosition}
                />
              </aside>
            </div>

            <div
                className="splitter-h"
                role="separator"
                aria-label="调整播放器与素材画布分界"
                tabIndex={0}
                onPointerDown={(event) => beginResize(event, 'horizontal')}
                onPointerMove={moveResize}
                onPointerUp={endResize}
                onPointerCancel={endResize}
            />

            <MediaWorkspace
              selectedAssetId={selectedAssetId}
              onSelectAsset={setSelectedAssetId}
              onToast={showToast}
              command={workspaceCommand}
              activeBin={activeBin}
            />
          </main>
        </div>

        <footer className="statusbar">
          <span
            className="status-segment"
            title={projectionError ?? undefined}
          >
            <i
              className={`status-dot ${
                projectionStatus === 'degraded' ? 'warn' : 'success'
              }`}
            />
            素材 {assets.length} 项
            {projectionStatus === 'degraded' ? ' · 投影降级' : ''}
          </span>
          <span className="status-segment">
            <i className={`status-dot ${selectedAsset ? 'success' : 'muted'}`} />
            {selectedAsset ? selectedAsset.name : '未选择素材'}
          </span>
          <button
            className="status-segment status-task-button"
            type="button"
            title={
              agentTaskSummary
                ? `打开 Agent 任务：${agentTaskSummary.label}`
                : '打开 Agent 任务'
            }
            onClick={() => setAgentTaskRequest((request) => request + 1)}
          >
            <i className={`status-dot ${agentTaskSummary?.tone ?? 'muted'}`} />
            {agentTaskSummary
              ? `任务 ${agentTaskSummary.count} 项 · ${agentTaskSummary.status}`
              : '任务载入中'}
          </button>
          <span className="status-spacer" />
        </footer>
      </div>

      <div className={`window-return ${appSurface === 'closed' ? 'open' : 'closed'}`}>
        <div className="window-return-panel">
          <span className="brand-mark">SS</span>
          <div>
            <strong>ShadowStudio</strong>
            <small>窗口已关闭，工作位置仍保留</small>
          </div>
          <ToolButton label="重新打开 ShadowStudio" icon={Maximize2} onClick={reopenApp} />
        </div>
      </div>

      <input
        ref={(node) => {
          importInputRef.current = node;
          if (node) node.setAttribute('webkitdirectory', '');
        }}
        className="native-file-input"
        type="file"
        multiple
        tabIndex={-1}
        aria-hidden="true"
        onChange={(event) => {
          const count = event.target.files?.length ?? 0;
          if (count) showToast(`已选择 ${count} 个本地素材`);
          event.target.value = '';
        }}
      />

      <Menu anchorEl={menu?.anchor ?? null} open={menu?.key === 'project'} onClose={closeMenu}>
        <MenuItem onClick={() => requestWorkspaceCommand('new-canvas')}>
          <SquarePlus size={14} />
          新建素材画布
        </MenuItem>
        <MenuItem onClick={() => requestWorkspaceCommand('auto-arrange')}>
          <Sparkles size={14} />
          自动排列当前画布
        </MenuItem>
        <MenuItem onClick={() => requestWorkspaceCommand('fit-canvas')}>
          <ScanLine size={14} />
          适配全部素材
        </MenuItem>
      </Menu>

      <Menu anchorEl={menu?.anchor ?? null} open={menu?.key === 'file'} onClose={closeMenu}>
        <MenuItem
          disabled={assetRefreshPending}
          onClick={() => void importAssets()}
        >
          <FolderInput size={14} />
          {assetRefreshPending ? '正在刷新素材…' : '导入素材文件夹'}
        </MenuItem>
        <MenuItem onClick={openBinDialog}>
          <FolderPlus size={14} />
          新建用户素材箱
        </MenuItem>
      </Menu>

      <Menu anchorEl={menu?.anchor ?? null} open={menu?.key === 'settings'} onClose={closeMenu}>
        <MenuItem
          onClick={() => {
            closeMenu();
            setAgentSettingsRequest((current) => current + 1);
          }}
        >
          <Settings2 size={14} />
          Agent 设置
        </MenuItem>
        <MenuItem
          onClick={() => {
            const anchor = execButtonRef.current;
            if (anchor) setMenu({ key: 'exec', anchor });
          }}
        >
          <ShieldCheck size={14} />
          执行权限
        </MenuItem>
        <MenuItem
          onClick={() => {
            closeMenu();
            setLayoutDialogOpen(true);
          }}
        >
          <Save size={14} />
          保存当前布局
        </MenuItem>
      </Menu>

      <Menu anchorEl={menu?.anchor ?? null} open={menu?.key === 'window'} onClose={closeMenu}>
        <MenuItem
          onClick={() => {
            closeMenu();
            toggleInspector();
          }}
        >
          {layout.inspectorOpen ? <Check size={14} /> : <PanelRightOpen size={14} />}
          元数据面板
        </MenuItem>
        <MenuItem
          onClick={() => {
            closeMenu();
            setLayout(DEFAULT_LAYOUT);
            setActiveLayoutName('默认');
          }}
        >
          <RotateCcw size={14} />
          恢复默认布局
        </MenuItem>
      </Menu>

      <Menu anchorEl={menu?.anchor ?? null} open={menu?.key === 'help'} onClose={closeMenu}>
        <MenuItem onClick={() => { closeMenu(); showToast('ShadowStudio 0.1.0'); }}>
          关于 ShadowStudio
        </MenuItem>
      </Menu>

      <Menu anchorEl={menu?.anchor ?? null} open={menu?.key === 'exec'} onClose={closeMenu}>
        {(
          [
            ['plan', '只读计划'],
            ['ask', '执行前询问'],
            ['full', '完全访问'],
          ] as const
        ).map(([value, label]) => (
          <MenuItem
            selected={execMode === value}
            key={value}
            onClick={() => {
              setExecMode(value);
              closeMenu();
            }}
          >
            {execMode === value ? <Check size={14} /> : <span className="menu-icon-space" />}
            {label}
          </MenuItem>
        ))}
      </Menu>

      <Menu anchorEl={menu?.anchor ?? null} open={menu?.key === 'layout'} onClose={closeMenu}>
        <MenuItem
          onClick={() => {
            closeMenu();
            setLayoutDialogOpen(true);
          }}
        >
          <Save size={14} />
          保存当前布局
        </MenuItem>
        <MenuItem
          onClick={() => {
            setLayout(DEFAULT_LAYOUT);
            setActiveLayoutName('默认');
            closeMenu();
          }}
        >
          <RotateCcw size={14} />
          默认布局
        </MenuItem>
        {savedLayouts.map((saved) => (
          <MenuItem key={saved.name} className="saved-layout-menu-item">
            <button type="button" onClick={() => restoreLayout(saved)}>
              {activeLayoutName === saved.name ? <Check size={14} /> : <span className="menu-icon-space" />}
              {saved.name}
            </button>
            <button
              type="button"
              className="delete-layout"
              aria-label={`删除布局${saved.name}`}
              onClick={() => deleteLayout(saved.name)}
            >
              <X size={13} />
            </button>
          </MenuItem>
        ))}
      </Menu>

      <Dialog
        open={binDialogOpen}
        onClose={() => setBinDialogOpen(false)}
        fullWidth
        maxWidth="xs"
      >
        <DialogTitle>新建用户素材箱</DialogTitle>
        <DialogContent>
          <TextField
            autoFocus
            fullWidth
            size="small"
            label="素材箱名称"
            value={binName}
            onChange={(event) => setBinName(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter') createUserBin();
            }}
          />
        </DialogContent>
        <DialogActions>
          <button className="dialog-button" type="button" onClick={() => setBinDialogOpen(false)}>
            取消
          </button>
          <button className="dialog-button primary" type="button" disabled={!binName.trim()} onClick={createUserBin}>
            创建
          </button>
        </DialogActions>
      </Dialog>

      <Dialog
        open={layoutDialogOpen}
        onClose={() => setLayoutDialogOpen(false)}
        fullWidth
        maxWidth="xs"
      >
        <DialogTitle>保存用户布局</DialogTitle>
        <DialogContent>
          <TextField
            autoFocus
            fullWidth
            size="small"
            label="布局名称"
            value={layoutName}
            onChange={(event) => setLayoutName(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter') saveLayout();
            }}
          />
          <p className="dialog-help">
            保存面板宽度、上下分区和元数据面板开关。素材画布、标签和层级会自动保存。
          </p>
        </DialogContent>
        <DialogActions>
          <button className="dialog-button" type="button" onClick={() => setLayoutDialogOpen(false)}>
            取消
          </button>
          <button className="dialog-button primary" type="button" disabled={!layoutName.trim()} onClick={saveLayout}>
            保存
          </button>
        </DialogActions>
      </Dialog>

      <Snackbar
        key={toast?.id ?? 0}
        open={Boolean(toast)}
        autoHideDuration={2600}
        onClose={() => setToast(null)}
        message={toast?.message ?? ''}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
      />
    </div>
  );
}
