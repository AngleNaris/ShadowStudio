import {
  Box,
  FormControl,
  Menu,
  MenuItem,
  Select,
  type SelectChangeEvent,
} from '@mui/material';
import {
  Bot,
  ChevronLeft,
  ChevronRight,
  CircleAlert,
  CheckCircle2,
  CircleDashed,
  CirclePause,
  Copy,
  KeyRound,
  Pause,
  Play,
  RefreshCw,
  RotateCcw,
  Save,
  Send,
  Settings2,
  SquarePen,
  Trash2,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  CLIENT_FIXTURE_TASKS,
  type ClientFixtureTaskProjection,
} from '../../../../contracts/generated/typescript/client-fixtures';
import {
  POLICY_ACTIONS,
  decideClientPolicy,
  type ExecutionMode,
  type PermissionDecision,
  type PolicyActionId,
} from '../../../../contracts/generated/typescript/client-policy';
import type {
  AssetSearchView,
  OrganizationConfirmationView,
  OrganizationProposalView,
  ProviderStatusView,
} from '../host/tauriBridge';
import { useAssetProjection } from '../projection/AssetProjectionProvider';
import { PanelHeader, ToolButton } from './Controls';

type AgentTab = 'chat' | 'tasks' | 'history';
type ExecMode = 'plan' | 'ask' | 'full';
type HistoryMenuState = {
  anchor: HTMLButtonElement;
  mouseX: number;
  mouseY: number;
  title: string;
};

interface Message {
  id: string;
  author: 'agent' | 'user';
  body: string;
  policy?: {
    actionLabel: string;
    decision: PermissionDecision;
  };
  proposal?: {
    view: OrganizationProposalView;
    status: 'pending' | 'confirming' | 'confirmed' | 'projection-failed';
    confirmation?: OrganizationConfirmationView;
    error?: string;
  };
}

interface AgentPanelProps {
  execMode: ExecMode;
  onExecModeChange: (mode: ExecMode) => void;
  onToast: (message: string) => void;
  settingsRequest: number;
  taskTabRequest: number;
  onTaskSummaryChange: (summary: AgentTaskSummary) => void;
}

export interface AgentTaskSummary {
  count: number;
  label: string;
  status: string;
  tone: 'success' | 'warn' | 'danger' | 'muted';
}

const INITIAL_MESSAGES: Message[] = [
  {
    id: 'm1',
    author: 'agent',
    body: '已载入《城与人》的素材。你可以整理画布、检查人物与 NG 候选。',
  },
  {
    id: 'm2',
    author: 'user',
    body: '先按人物和拍摄段落排开，离线素材放到右边。',
  },
  {
    id: 'm3',
    author: 'agent',
    body: '已按人物和拍摄段落完成画布排列，离线素材位于右侧。',
  },
];

const executionModes: Record<ExecMode, ExecutionMode> = {
  plan: 'READ_ONLY_PLAN',
  ask: 'ASK_BEFORE_EXECUTE',
  full: 'FULL_ACCESS',
};

const decisionLabels: Record<PermissionDecision, string> = {
  ALLOW: '允许',
  ASK: '需要确认',
  PLAN_ONLY: '仅计划',
  DENY: '已阻止',
};

const actionLabels = new Map<PolicyActionId, string>(
  POLICY_ACTIONS.actions.map((action) => [action.actionId, action.label]),
);

type TaskTone =
  | 'complete'
  | 'running'
  | 'attention'
  | 'failed'
  | 'recovering'
  | 'muted';

interface TaskPresentation {
  label: string;
  tone: TaskTone;
  progress: number;
}

const taskLabels: Readonly<Record<string, string>> = {
  'happy-path': '搜索、计划与执行闭环',
  loading: '载入项目与素材索引',
  empty: '查询无匹配结果',
  'query-failed': '素材查询失败',
  'source-offline': '源素材离线',
  'unsupported-media': '不支持的媒体',
  'low-confidence': '低置信度候选复核',
  'identity-conflict': '人物身份冲突',
  'permission-denied': '执行权限被拒绝',
  'adobe-unavailable': 'Adobe 当前不可用',
  'task-partial': '复合任务部分完成',
  'cancel-and-recover': '取消后恢复任务',
  'project-drift': '工程漂移恢复',
  'undo-expired': '撤销窗口已过期',
};

const taskSummaries: Readonly<Record<string, string>> = {
  'happy-path': '从素材搜索到计划、授权、执行与审计的完整演示流程。',
  loading: '项目仍在载入，当前范围保持稳定，执行操作暂不可用。',
  empty: '查询已完成但没有匹配实体，可调整条件后重新尝试。',
  'query-failed': '素材查询失败，可依据错误码重试或返回上一步。',
  'source-offline': '源素材当前不可达，已保留索引并等待重新定位。',
  'unsupported-media': '媒体格式不受支持，已进入失败清单且未被静默跳过。',
  'low-confidence': '识别结果置信度不足，需要人工复核后才能继续。',
  'identity-conflict': '人物身份存在冲突，需要确认归属后再更新结果。',
  'permission-denied': '执行权限未获批准，任何外部副作用都没有开始。',
  'adobe-unavailable': 'Adobe 当前不可用，仅保留计划与标准工件路径。',
  'task-partial': '复合任务部分成功，已保留完成步骤与后续恢复依据。',
  'cancel-and-recover': '取消后保留已完成结果，正在核验外部状态并恢复。',
  'project-drift': '检测到 Adobe 工程指纹变化，已停止后续写入并进入复核。',
  'undo-expired': '撤销请求已超过有效期，系统不会伪造恢复结果。',
};

const CLIENT_TASKS = CLIENT_FIXTURE_TASKS.filter(
  (task) => task.scenarioId !== 'cloud-blocked',
);
const AGENT_TAB_ORDER: readonly AgentTab[] = ['chat', 'tasks', 'history'];
const HOST_UNAVAILABLE_PROVIDER_STATUS: ProviderStatusView = {
  mode: 'deterministic',
  state: 'UNAVAILABLE',
  providerId: null,
  modelId: null,
  endpointHost: null,
  configured: false,
  dataLevel: 'DISABLED',
  safeErrorCode: 'HOST_UNAVAILABLE',
};

const providerStateLabels: Readonly<
  Record<ProviderStatusView['state'], string>
> = {
  DETERMINISTIC: '确定性本地模式',
  READY: '已安全配置',
  UNCONFIGURED: '等待凭据',
  MISCONFIGURED: '配置不完整',
  UNAVAILABLE: '当前不可用',
};

function taskPresentation(
  task: ClientFixtureTaskProjection,
): TaskPresentation {
  const events = new Set(task.eventSequence);
  const errors = new Set(task.errors);

  if (events.has('TASK_SUCCEEDED')) {
    return { label: '已完成', tone: 'complete', progress: 100 };
  }
  if (
    errors.has('TASK.RECOVERY.REQUIRED') ||
    errors.has('ADOBE.PREMIERE.PROJECT_DRIFT')
  ) {
    return { label: '恢复中', tone: 'recovering', progress: 72 };
  }
  if (errors.has('TASK.EXECUTION.PARTIAL')) {
    return { label: '部分完成', tone: 'attention', progress: 64 };
  }
  if (task.primaryState === 'PERMISSION_REQUIRED') {
    return { label: '需要权限', tone: 'attention', progress: 28 };
  }
  if (
    task.primaryState === 'FAILED' ||
    task.errors.some((code) =>
      /(?:FAILED|UNSUPPORTED|CONFLICT|EXPIRED)/.test(code),
    )
  ) {
    return { label: '失败', tone: 'failed', progress: 100 };
  }
  if (
    task.primaryState === 'OFFLINE' ||
    task.primaryState === 'DEGRADED' ||
    task.errors.length > 0
  ) {
    return { label: '受限', tone: 'attention', progress: 42 };
  }
  if (task.primaryState === 'EMPTY') {
    return { label: '无结果', tone: 'muted', progress: 100 };
  }
  if (task.primaryState === 'LOADING') {
    return { label: '处理中', tone: 'running', progress: 18 };
  }
  return { label: '已准备', tone: 'muted', progress: 0 };
}

function replayPresentation(
  task: ClientFixtureTaskProjection,
  cursor: number,
): TaskPresentation {
  const lastIndex = Math.max(0, task.eventSequence.length - 1);
  if (cursor >= lastIndex) return taskPresentation(task);
  return {
    label: cursor === 0 ? '回放起点' : '回放中',
    tone: cursor === 0 ? 'muted' : 'running',
    progress: Math.round(((cursor + 1) / task.eventSequence.length) * 100),
  };
}

const eventLabels: Readonly<Record<string, string>> = {
  ASSET_DISCOVERED: '发现素材',
  ASSET_MARKED_OFFLINE: '标记素材离线',
  ASSET_REJECTED: '拒绝不支持的素材',
  CAPABILITY_SNAPSHOT_UPDATED: '更新能力快照',
  DEGRADATION_CHANGED: '更新受限状态',
  GRANT_CREATED: '创建执行授权',
  IDENTITY_CONFLICT_DETECTED: '发现人物身份冲突',
  PERMISSION_DECIDED: '完成权限决策',
  PLAN_APPROVED: '批准计划',
  PLAN_CREATED: '创建计划',
  PLAN_VALIDATED: '校验计划',
  PROJECT_DRIFT_DETECTED: '检测到工程漂移',
  PROJECT_OPEN_REQUESTED: '请求打开工程',
  PROPOSAL_CREATED: '生成候选方案',
  SEARCH_COMPLETED: '完成素材搜索',
  SEARCH_FAILED: '素材搜索失败',
  SEARCH_REQUESTED: '请求素材搜索',
  TASK_CANCEL_REQUESTED: '请求取消任务',
  TASK_PARTIAL: '任务部分完成',
  TASK_QUEUED: '任务进入队列',
  TASK_RECOVERY_REQUIRED: '任务需要恢复',
  TASK_RECOVERY_STARTED: '开始恢复任务',
  TASK_STARTED: '开始任务',
  TASK_SUCCEEDED: '任务完成',
  UNDO_REJECTED: '撤销请求被拒绝',
  UNDO_REQUESTED: '请求撤销',
};

const errorLabels: Readonly<Record<string, string>> = {
  'ADOBE.PREMIERE.PROJECT_DRIFT': 'Premiere 工程已发生变化',
  'ADOBE.PREMIERE.UNMAPPED': 'Premiere 对象尚未映射',
  'ASSET.FILE.OFFLINE': '源素材离线',
  'ASSET.FORMAT.UNSUPPORTED': '媒体格式不受支持',
  'AUDIT.UNDO.EXPIRED': '撤销窗口已过期',
  'CONTEXT.PACKAGE.PROJECT_DRIFT': '上下文包与工程不一致',
  'CONTEXT.PROJECTION.HASH_MISMATCH': '上下文投影校验失败',
  'CONTEXT.ROOT.UNKNOWN': '上下文根对象未知',
  'IDENTITY.MATCH.CONFLICT': '人物身份匹配冲突',
  'POLICY.CLOUD.BLOCKED': '数据策略已阻止操作',
  'POLICY.EXECUTION.APPROVAL_REQUIRED': '执行需要人工批准',
  'REVIEW.ANNOTATION.AMBIGUOUS': '批注意图存在歧义',
  'REVIEW.ANNOTATION.ORPHANED': '批注失去对应对象',
  'REVIEW.PATCH.VERIFICATION_FAILED': '候选修改校验失败',
  'SEARCH.INDEX.UNMAPPED': '素材索引尚未映射',
  'TASK.EXECUTION.PARTIAL': '任务仅部分完成',
  'TASK.RECOVERY.REQUIRED': '任务需要恢复',
};

const undoStatusLabels: Readonly<Record<string, string>> = {
  COMPENSATION_AVAILABLE: '可执行补偿',
  COMPENSATION_REQUIRED: '需要补偿',
  EXPIRED: '已过期',
  NOT_APPLICABLE: '不适用',
  RECOVERY_IN_PROGRESS: '恢复中',
  REQUIRES_REVIEW: '需要复核',
};

const undoReasonLabels: Readonly<Record<string, string>> = {
  EXECUTION_NOT_STARTED: '执行尚未开始',
  EXTERNAL_PROJECT_CHANGED: '外部工程已发生变化',
  EXTERNAL_SOURCE_UNAVAILABLE: '外部源当前不可用',
  MERGE_NOT_APPLIED: '身份合并尚未应用',
  NO_IMPORTED_ENTITY: '没有创建导入实体',
  NO_SIDE_EFFECT: '没有产生外部副作用',
  PARTIAL_EXTERNAL_EFFECTS: '存在部分外部结果',
  PROPOSAL_NOT_CONFIRMED: '候选方案尚未确认',
  READ_ONLY_QUERY: '本次操作仅为只读查询',
  UNDO_WINDOW_EXPIRED: '已超过撤销有效期',
  VERIFY_EXTERNAL_EFFECTS: '需要核验外部结果',
};

function formatEvent(value: string) {
  return eventLabels[value] ?? value.replaceAll('_', ' ');
}

function formatError(value: string) {
  return errorLabels[value] ?? value;
}

function formatUndoStatus(value: string) {
  return undoStatusLabels[value] ?? value.replaceAll('_', ' ');
}

function formatUndoReason(value: string) {
  return undoReasonLabels[value] ?? value.replaceAll('_', ' ');
}

function summaryTone(tone: TaskTone): AgentTaskSummary['tone'] {
  if (tone === 'complete') return 'success';
  if (tone === 'failed') return 'danger';
  if (tone === 'running' || tone === 'attention' || tone === 'recovering') {
    return 'warn';
  }
  return 'muted';
}

function TaskStateIcon({ tone }: { tone: TaskTone }) {
  if (tone === 'complete') {
    return <CheckCircle2 size={15} />;
  }
  if (tone === 'recovering') {
    return <RefreshCw size={15} />;
  }
  if (tone === 'failed') {
    return <CircleAlert size={15} />;
  }
  if (tone === 'attention') {
    return <CirclePause size={15} />;
  }
  return <CircleDashed size={15} />;
}

function inferCandidateAction(body: string): PolicyActionId {
  const normalized = body.toLowerCase();
  if (/删除|覆盖|物理移动|重命名|delete|overwrite|rename/.test(normalized)) {
    return 'filesystem.destructive_mutation';
  }
  if (/脚本|命令|代码|script|command|code/.test(normalized)) {
    return 'system.execute_generated_code';
  }
  if (/premiere|after effects|\bae\b|序列|时间线|合成|comp/.test(normalized)) {
    return 'adobe.modify_user_object';
  }
  if (/分析|检查|识别|搜索|转写|analy|inspect|search|transcript/.test(normalized)) {
    return 'asset.read_analyze';
  }
  return 'domain.confirm_local_metadata';
}

function policyReply(actionLabel: string, decision: PermissionDecision) {
  const messages: Record<PermissionDecision, string> = {
    ALLOW: `候选动作「${actionLabel}」在当前权限下允许继续。当前客户端只预览本地候选结果，不会执行真实副作用。`,
    ASK: `候选动作「${actionLabel}」需要执行前确认。当前没有产生任何副作用。`,
    PLAN_ONLY: `候选动作「${actionLabel}」当前只能生成计划，不会执行。`,
    DENY: `候选动作「${actionLabel}」已被当前策略阻止。`,
  };
  return messages[decision];
}

function proposalReply(
  proposal: OrganizationProposalView,
  search: AssetSearchView,
) {
  const collections = proposal.collections
    .map(
      (collection) =>
        `「${collection.label}」${collection.assetIds.length} 项`,
    )
    .join('、');
  return `在 Projection 修订 ${search.revision} 的 ${search.matches.length} 个文件名匹配中，已通过${searchDiagnostics(search)}生成 ${proposal.collections.length} 个虚拟素材集合：${collections}。不会移动、重命名或改写源文件，批准后只记录 ShadowStudio 内的虚拟整理结果。`;
}

function searchDiagnostics(search: AssetSearchView) {
  const mode =
    search.mode === 'FTS5'
      ? 'FTS5 与子串补充检索'
      : search.mode === 'LIKE_FALLBACK'
        ? '文件名子串降级检索'
        : 'Projection 扫描';
  const degradation =
    search.degradation === 'FTS5_UNAVAILABLE'
      ? '（本机 FTS5 不可用）'
      : search.degradation === 'QUERY_NOT_TOKENIZABLE'
        ? '（查询不含可分词字符）'
        : '';
  return `${mode}${degradation}`;
}

export default function AgentPanel({
  execMode,
  onExecModeChange,
  onToast,
  settingsRequest,
  taskTabRequest,
  onTaskSummaryChange,
}: AgentPanelProps) {
  const { chatHistory, reloadFromHost } = useAssetProjection();
  const [tab, setTab] = useState<AgentTab>('chat');
  const [motion, setMotion] = useState<'stable' | 'leaving' | 'entering'>('stable');
  const [messages, setMessages] = useState(INITIAL_MESSAGES);
  const [input, setInput] = useState('');
  const [agentRequestPending, setAgentRequestPending] = useState(false);
  const [model, setModel] = useState('studio');
  const [thinking, setThinking] = useState('standard');
  const [providerStatus, setProviderStatus] = useState<ProviderStatusView | null>(
    null,
  );
  const [providerApiKey, setProviderApiKey] = useState('');
  const [providerPending, setProviderPending] = useState(false);
  const [selectedTaskId, setSelectedTaskId] = useState<string>(
    CLIENT_TASKS[0]?.scenarioId ?? '',
  );
  const [replayCursor, setReplayCursor] = useState(
    Math.max(0, (CLIENT_TASKS[0]?.eventSequence.length ?? 1) - 1),
  );
  const [replayPlaying, setReplayPlaying] = useState(false);
  const [settingsAnchor, setSettingsAnchor] = useState<HTMLElement | null>(null);
  const [historyMenu, setHistoryMenu] = useState<HistoryMenuState | null>(null);
  const pendingReplyTimersRef = useRef(new Set<number>());
  const transitionTimersRef = useRef(new Set<number>());
  const replayTimerRef = useRef<number | null>(null);
  const replayGenerationRef = useRef(0);
  const replayCursorRef = useRef(replayCursor);
  const conversationVersionRef = useRef(0);
  const settingsButtonRef = useRef<HTMLButtonElement | null>(null);
  const tabButtonRefs = useRef<Record<AgentTab, HTMLButtonElement | null>>({
    chat: null,
    tasks: null,
    history: null,
  });
  const lastSettingsRequestRef = useRef(settingsRequest);
  const lastTaskTabRequestRef = useRef(taskTabRequest);
  const pendingTaskTabRequestRef = useRef(false);
  const providerRequestGenerationRef = useRef(0);
  const providerPendingCountRef = useRef(0);
  const providerMountedRef = useRef(true);
  const providerBridge = window.shadowStudio?.provider;
  const providerCredentialEnabled =
    Boolean(providerBridge) &&
    providerStatus?.mode === 'openai_compatible' &&
    (providerStatus.state === 'READY' ||
      providerStatus.state === 'UNCONFIGURED') &&
    providerStatus.safeErrorCode !== 'PROVIDER_CREDENTIAL_TARGET_MISSING';

  const selectedTask = useMemo(
    () =>
      CLIENT_TASKS.find((task) => task.scenarioId === selectedTaskId) ??
      CLIENT_TASKS[0],
    [selectedTaskId],
  );
  const selectedTaskPresentation = useMemo(
    () => (selectedTask ? replayPresentation(selectedTask, replayCursor) : null),
    [replayCursor, selectedTask],
  );
  const selectedAuditEntries = useMemo(
    () =>
      selectedTask?.auditEntries.map((entry) => {
        const eventIndex = (
          selectedTask.eventSequence as readonly string[]
        ).indexOf(entry);
        const state =
          eventIndex < 0
            ? 'independent'
            : eventIndex === replayCursor
              ? 'current'
              : eventIndex < replayCursor
                ? 'recorded'
                : 'pending';
        return { entry, eventIndex, state };
      }) ?? [],
    [replayCursor, selectedTask],
  );
  const recordedAuditCount = selectedAuditEntries.filter(
    ({ state }) => state === 'recorded' || state === 'current',
  ).length;
  const selectedTaskLabel = selectedTask
    ? taskLabels[selectedTask.scenarioId] ?? selectedTask.description
    : '';
  const replayAnnouncement =
    selectedTask && selectedTaskPresentation
      ? `${selectedTaskLabel}，${selectedTaskPresentation.label}，${
          replayPlaying ? '正在播放回放' : '回放已暂停'
        }，当前步骤 ${formatEvent(
          selectedTask.eventSequence[replayCursor] ?? 'NOT_STARTED',
        )}，第 ${replayCursor + 1} / ${selectedTask.eventSequence.length} 个事件`
      : '';

  const scheduleTransition = (callback: () => void, delay: number) => {
    const timer = window.setTimeout(() => {
      transitionTimersRef.current.delete(timer);
      callback();
    }, delay);
    transitionTimersRef.current.add(timer);
  };

  const clearTransitionTimers = () => {
    for (const timer of transitionTimersRef.current) {
      window.clearTimeout(timer);
    }
    transitionTimersRef.current.clear();
  };

  const clearReplayTimer = () => {
    if (replayTimerRef.current !== null) {
      window.clearInterval(replayTimerRef.current);
      replayTimerRef.current = null;
    }
  };

  const stopReplay = () => {
    replayGenerationRef.current += 1;
    clearReplayTimer();
    setReplayPlaying(false);
  };

  const beginProviderRequest = () => {
    const requestId = ++providerRequestGenerationRef.current;
    providerPendingCountRef.current += 1;
    if (providerMountedRef.current) setProviderPending(true);
    return requestId;
  };

  const finishProviderRequest = () => {
    providerPendingCountRef.current = Math.max(
      0,
      providerPendingCountRef.current - 1,
    );
    if (providerMountedRef.current) {
      setProviderPending(providerPendingCountRef.current > 0);
    }
  };

  const commitProviderStatus = (
    requestId: number,
    status: ProviderStatusView,
  ) => {
    if (
      providerMountedRef.current &&
      requestId === providerRequestGenerationRef.current
    ) {
      setProviderStatus(status);
    }
  };

  const refreshProviderStatus = async () => {
    if (!providerBridge) {
      providerRequestGenerationRef.current += 1;
      setProviderStatus(HOST_UNAVAILABLE_PROVIDER_STATUS);
      return;
    }
    const requestId = beginProviderRequest();
    try {
      commitProviderStatus(requestId, await providerBridge.status());
    } catch {
      commitProviderStatus(requestId, {
        ...HOST_UNAVAILABLE_PROVIDER_STATUS,
        safeErrorCode: 'PROVIDER_STATUS_UNAVAILABLE',
      });
    } finally {
      finishProviderRequest();
    }
  };

  const storeProviderCredential = async () => {
    const apiKey = providerApiKey.trim();
    if (!providerBridge || !apiKey || !providerCredentialEnabled) return;
    setProviderApiKey('');
    const requestId = beginProviderRequest();
    try {
      const status = await providerBridge.storeCredential(apiKey);
      commitProviderStatus(requestId, status);
      if (providerMountedRef.current) {
        onToast(
          status.state === 'READY'
            ? 'Provider 凭据已保存到 Windows Credential Manager'
            : '凭据已保存，Provider 仍需检查其它配置',
        );
      }
    } catch {
      if (providerMountedRef.current) {
        onToast('Provider 凭据保存失败，未暴露底层诊断');
      }
      try {
        commitProviderStatus(requestId, await providerBridge.status());
      } catch {
        commitProviderStatus(requestId, {
          ...HOST_UNAVAILABLE_PROVIDER_STATUS,
          safeErrorCode: 'PROVIDER_STATUS_UNAVAILABLE',
        });
      }
    } finally {
      finishProviderRequest();
    }
  };

  const deleteProviderCredential = async () => {
    if (!providerBridge || !providerCredentialEnabled) return;
    setProviderApiKey('');
    const requestId = beginProviderRequest();
    try {
      commitProviderStatus(
        requestId,
        await providerBridge.deleteCredential(),
      );
      if (providerMountedRef.current) {
        onToast('Provider 凭据已从 Windows Credential Manager 删除');
      }
    } catch {
      if (providerMountedRef.current) {
        onToast('Provider 凭据删除失败，未暴露底层诊断');
      }
      try {
        commitProviderStatus(requestId, await providerBridge.status());
      } catch {
        commitProviderStatus(requestId, {
          ...HOST_UNAVAILABLE_PROVIDER_STATUS,
          safeErrorCode: 'PROVIDER_STATUS_UNAVAILABLE',
        });
      }
    } finally {
      finishProviderRequest();
    }
  };

  const switchTab = (next: AgentTab) => {
    if (next === tab || motion !== 'stable') return;
    setHistoryMenu(null);
    setMotion('leaving');
    scheduleTransition(() => {
      setTab(next);
      setMotion('entering');
      scheduleTransition(() => setMotion('stable'), 20);
    }, 170);
  };

  const handleTabKeyDown = (
    event: React.KeyboardEvent<HTMLButtonElement>,
    current: AgentTab,
  ) => {
    if (motion !== 'stable') return;
    const currentIndex = AGENT_TAB_ORDER.indexOf(current);
    let nextIndex: number | null = null;
    if (event.key === 'ArrowRight') {
      nextIndex = (currentIndex + 1) % AGENT_TAB_ORDER.length;
    } else if (event.key === 'ArrowLeft') {
      nextIndex =
        (currentIndex - 1 + AGENT_TAB_ORDER.length) % AGENT_TAB_ORDER.length;
    } else if (event.key === 'Home') {
      nextIndex = 0;
    } else if (event.key === 'End') {
      nextIndex = AGENT_TAB_ORDER.length - 1;
    }
    if (nextIndex === null) return;
    event.preventDefault();
    const next = AGENT_TAB_ORDER[nextIndex];
    tabButtonRefs.current[next]?.focus();
    switchTab(next);
  };

  useEffect(() => {
    if (settingsRequest === lastSettingsRequestRef.current) return;
    lastSettingsRequestRef.current = settingsRequest;
    if (settingsButtonRef.current) setSettingsAnchor(settingsButtonRef.current);
  }, [settingsRequest]);

  useEffect(() => {
    if (!settingsAnchor) {
      providerRequestGenerationRef.current += 1;
      setProviderApiKey('');
      return;
    }
    void refreshProviderStatus();
  }, [settingsAnchor]);

  useEffect(() => {
    providerMountedRef.current = true;
    return () => {
      providerMountedRef.current = false;
      providerRequestGenerationRef.current += 1;
    };
  }, []);

  useEffect(() => {
    if (taskTabRequest === lastTaskTabRequestRef.current) return;
    lastTaskTabRequestRef.current = taskTabRequest;
    if (motion !== 'stable') {
      pendingTaskTabRequestRef.current = true;
      return;
    }
    if (tab !== 'tasks') switchTab('tasks');
  }, [taskTabRequest]);

  useEffect(() => {
    if (motion !== 'stable' || !pendingTaskTabRequestRef.current) return;
    pendingTaskTabRequestRef.current = false;
    if (tab !== 'tasks') switchTab('tasks');
  }, [motion, tab]);

  useEffect(() => {
    if (!selectedTask || !selectedTaskPresentation) return;
    onTaskSummaryChange({
      count: CLIENT_TASKS.length,
      label: taskLabels[selectedTask.scenarioId] ?? selectedTask.description,
      status: selectedTaskPresentation.label,
      tone: summaryTone(selectedTaskPresentation.tone),
    });
  }, [onTaskSummaryChange, selectedTask, selectedTaskPresentation]);

  useEffect(() => {
    replayCursorRef.current = replayCursor;
  }, [replayCursor]);

  useEffect(() => {
    if (!replayPlaying || !selectedTask) return;
    clearReplayTimer();
    const generation = replayGenerationRef.current;
    const lastIndex = Math.max(0, selectedTask.eventSequence.length - 1);
    const timer = window.setInterval(() => {
      if (generation !== replayGenerationRef.current) {
        window.clearInterval(timer);
        return;
      }
      const nextCursor = Math.min(replayCursorRef.current + 1, lastIndex);
      replayCursorRef.current = nextCursor;
      setReplayCursor(nextCursor);
      if (nextCursor >= lastIndex) {
        window.clearInterval(timer);
        if (replayTimerRef.current === timer) replayTimerRef.current = null;
        setReplayPlaying(false);
      }
    }, 650);
    replayTimerRef.current = timer;
    return () => {
      window.clearInterval(timer);
      if (replayTimerRef.current === timer) replayTimerRef.current = null;
    };
  }, [replayPlaying, selectedTask]);

  useEffect(
    () => () => {
      clearTransitionTimers();
      replayGenerationRef.current += 1;
      clearReplayTimer();
      for (const timer of pendingReplyTimersRef.current) {
        window.clearTimeout(timer);
      }
      pendingReplyTimersRef.current.clear();
    },
    [],
  );

  const cancelPendingReplies = () => {
    conversationVersionRef.current += 1;
    for (const timer of pendingReplyTimersRef.current) {
      window.clearTimeout(timer);
    }
    pendingReplyTimersRef.current.clear();
  };

  const selectTask = (task: ClientFixtureTaskProjection) => {
    stopReplay();
    const lastIndex = Math.max(0, task.eventSequence.length - 1);
    replayCursorRef.current = lastIndex;
    setReplayCursor(lastIndex);
    setSelectedTaskId(task.scenarioId);
  };

  const resetReplay = () => {
    stopReplay();
    replayCursorRef.current = 0;
    setReplayCursor(0);
  };

  const stepReplay = (offset: number) => {
    if (!selectedTask) return;
    stopReplay();
    const nextCursor = Math.min(
      Math.max(replayCursorRef.current + offset, 0),
      Math.max(0, selectedTask.eventSequence.length - 1),
    );
    replayCursorRef.current = nextCursor;
    setReplayCursor(nextCursor);
  };

  const toggleReplay = () => {
    if (!selectedTask || selectedTask.eventSequence.length <= 1) return;
    if (replayPlaying) {
      stopReplay();
      return;
    }
    clearReplayTimer();
    replayGenerationRef.current += 1;
    const lastIndex = selectedTask.eventSequence.length - 1;
    if (replayCursorRef.current >= lastIndex) {
      replayCursorRef.current = 0;
      setReplayCursor(0);
    }
    setReplayPlaying(true);
  };

  const send = async () => {
    const body = input.trim();
    if (!body || agentRequestPending) return;
    const stamp = Date.now();
    setMessages((current) => [
      ...current,
      { id: `u-${stamp}`, author: 'user', body },
    ]);
    setInput('');
    const actionId = inferCandidateAction(body);
    const decision = decideClientPolicy({
      actionId,
      executionMode: executionModes[execMode],
      cloudDataLevel: 'DISABLED',
    }).decision;
    const actionLabel = actionLabels.get(actionId) ?? actionId;
    const assetBridge = window.shadowStudio?.assets;
    const searchAssets = assetBridge?.search;
    const proposeOrganization = assetBridge?.propose;
    const canUseOrganizationHost =
      typeof searchAssets === 'function' &&
      typeof proposeOrganization === 'function' &&
      (actionId === 'asset.read_analyze' ||
        actionId === 'domain.confirm_local_metadata') &&
      decision !== 'DENY';

    if (canUseOrganizationHost) {
      setAgentRequestPending(true);
      try {
        const search = await searchAssets({ query: body });
        if (search.status === 'EMPTY') {
          setMessages((current) => [
            ...current,
            {
              id: `a-${stamp}`,
              author: 'agent',
              body: `当前${searchDiagnostics(search)}未找到与「${search.query}」匹配的文件名。请尝试更短或不同的文件名关键词，或调整素材类型、在线状态与分析状态过滤；这次没有启动 Agent，也没有生成整理提案。`,
            },
          ]);
          return;
        }
        const proposal = await proposeOrganization({
          query: search.query,
          assetKinds: search.appliedFilters?.assetKinds ?? [],
          availabilities: search.appliedFilters?.availabilities ?? [],
          mediaStatuses: search.appliedFilters?.mediaStatuses ?? [],
          sort: search.sort ?? 'RELEVANCE',
          expectedRevision: search.revision,
          contextDigest: search.contextDigest,
        });
        if (
          proposal.physicalFileChanges !== false ||
          proposal.requiresApproval !== true
        ) {
          throw new Error('Host returned an unsafe organization proposal.');
        }
        setMessages((current) => [
          ...current,
          {
            id: `a-${stamp}`,
            author: 'agent',
            body: proposalReply(proposal, search),
            policy: { actionLabel, decision: 'ASK' },
            proposal: { view: proposal, status: 'pending' },
          },
        ]);
      } catch (reason: unknown) {
        setMessages((current) => [
          ...current,
          {
            id: `a-${stamp}`,
            author: 'agent',
            body: `素材整理提案生成失败：${
              reason instanceof Error ? reason.message : String(reason)
            }`,
          },
        ]);
      } finally {
        setAgentRequestPending(false);
      }
      return;
    }

    const conversationVersion = conversationVersionRef.current;
    const replyTimer = window.setTimeout(() => {
      pendingReplyTimersRef.current.delete(replyTimer);
      if (conversationVersion !== conversationVersionRef.current) return;
      setMessages((current) => [
        ...current,
        {
          id: `a-${stamp}`,
          author: 'agent',
          body: policyReply(actionLabel, decision),
          policy: { actionLabel, decision },
        },
      ]);
    }, 420);
    pendingReplyTimersRef.current.add(replyTimer);
  };

  const syncConfirmedProposal = async (
    messageId: string,
    confirmation: OrganizationConfirmationView,
  ) => {
    setMessages((current) =>
      current.map((message) =>
        message.id === messageId && message.proposal
          ? {
              ...message,
              proposal: {
                ...message.proposal,
                status: 'confirming',
                confirmation,
                error: undefined,
              },
            }
          : message,
      ),
    );
    try {
      const projection = await reloadFromHost();
      if (!projection) {
        throw new Error('桌面宿主没有提供 Projection 读取接口');
      }
      if (projection.revision < confirmation.revision) {
        throw new Error(
          `Projection 修订 ${projection.revision} 落后于确认修订 ${confirmation.revision}`,
        );
      }
      setMessages((current) =>
        current.map((message) =>
          message.id === messageId && message.proposal
            ? {
                ...message,
                body: `${message.body} 已完成显式批准，审计修订 ${confirmation.revision}。`,
                proposal: {
                  ...message.proposal,
                  status: 'confirmed',
                  confirmation,
                  error: undefined,
                },
              }
            : message,
        ),
      );
      onToast('虚拟素材整理已批准并回显到素材箱');
    } catch (reason: unknown) {
      const error = reason instanceof Error ? reason.message : String(reason);
      setMessages((current) =>
        current.map((message) =>
          message.id === messageId && message.proposal
            ? {
                ...message,
                proposal: {
                  ...message.proposal,
                  status: 'projection-failed',
                  confirmation,
                  error,
                },
              }
            : message,
        ),
      );
      onToast(
        `虚拟素材整理已批准，但投影刷新失败：${error}`,
      );
    }
  };

  const confirmProposal = async (messageId: string, proposalId: string) => {
    const assetBridge = window.shadowStudio?.assets;
    if (!assetBridge) {
      onToast('当前没有可用的桌面宿主');
      return;
    }
    setMessages((current) =>
      current.map((message) =>
        message.id === messageId && message.proposal
          ? {
              ...message,
              proposal: {
                ...message.proposal,
                status: 'confirming',
                error: undefined,
              },
            }
          : message,
      ),
    );
    try {
      const confirmation = await assetBridge.confirm({
        proposalId,
        approvalId: `approval-${Date.now()}`,
        approverId: 'shadowstudio-operator',
      });
      if (confirmation.status !== 'CONFIRMED') {
        throw new Error('Host did not confirm the proposal.');
      }
      await syncConfirmedProposal(messageId, confirmation);
    } catch (reason: unknown) {
      setMessages((current) =>
        current.map((message) =>
          message.id === messageId && message.proposal
            ? {
                ...message,
                proposal: {
                  ...message.proposal,
                  status: 'pending',
                  error: undefined,
                },
              }
            : message,
        ),
      );
      onToast(
        `批准失败：${reason instanceof Error ? reason.message : String(reason)}`,
      );
    }
  };

  const startNewConversation = () => {
    if (motion !== 'stable') return;
    cancelPendingReplies();
    clearTransitionTimers();
    setMotion('leaving');
    scheduleTransition(() => {
      setTab('chat');
      setMessages([]);
      setInput('');
      setMotion('entering');
      scheduleTransition(() => setMotion('stable'), 20);
      onToast('已新建对话');
    }, 170);
  };

  const restoreHistory = (title: string) => {
    cancelPendingReplies();
    setHistoryMenu(null);
    setMessages(INITIAL_MESSAGES);
    switchTab('chat');
    window.requestAnimationFrame(() => tabButtonRefs.current.chat?.focus());
    onToast(`已恢复「${title}」`);
  };

  const openHistoryMenu = (
    title: string,
    anchor: HTMLButtonElement,
    mouseX: number,
    mouseY: number,
  ) => {
    setHistoryMenu({ title, anchor, mouseX, mouseY });
  };

  const closeHistoryMenu = () => {
    const anchor = historyMenu?.anchor;
    setHistoryMenu(null);
    window.requestAnimationFrame(() => anchor?.focus());
  };

  const copyHistoryTitle = async () => {
    if (!historyMenu) return;
    const { title } = historyMenu;
    closeHistoryMenu();
    try {
      await navigator.clipboard.writeText(title);
      onToast('已复制对话标题');
    } catch {
      onToast('无法复制对话标题');
    }
  };

  const execLabels: Record<ExecMode, string> = {
    plan: '只读计划',
    ask: '执行前询问',
    full: '完全访问',
  };

  const tabLabel = {
    chat: '会话',
    tasks: '任务',
    history: '对话历史',
  } satisfies Record<AgentTab, string>;
  return (
    <section className="panel agent-panel" aria-label="Agent 对话">
      <PanelHeader
        title={
          <span className="panel-title">
            <Bot size={15} />
            Agent
          </span>
        }
        actions={
          <ToolButton
            label="新建对话"
            icon={SquarePen}
            compact
            onClick={startNewConversation}
          />
        }
      />

      <div className="agent-tabs" role="tablist" aria-label="Agent 视图">
        {AGENT_TAB_ORDER.map((item) => (
          <button
            key={item}
            ref={(element) => {
              tabButtonRefs.current[item] = element;
            }}
            id={`agent-tab-${item}`}
            type="button"
            role="tab"
            aria-selected={tab === item}
            aria-controls="agent-panel-active"
            tabIndex={tab === item ? 0 : -1}
            className={tab === item ? 'active' : ''}
            onClick={() => switchTab(item)}
            onKeyDown={(event) => handleTabKeyDown(event, item)}
          >
            {tabLabel[item]}
          </button>
        ))}
      </div>

      <div
        className="agent-stage"
        data-motion={motion}
        id="agent-panel-active"
        role="tabpanel"
        aria-labelledby={`agent-tab-${tab}`}
        aria-busy={motion !== 'stable'}
      >
        {tab === 'chat' ? (
          <div className="chat-messages">
            {messages.length ? (
              messages.map((message) => (
                <article
                  className={`chat-message ${message.author}`}
                  key={message.id}
                >
                  <div className="message-meta">
                    <span>{message.author === 'agent' ? 'Studio Agent' : '你'}</span>
                    {message.policy ? (
                      <span
                        className={`policy-decision policy-${message.policy.decision.toLowerCase()}`}
                        title={`候选动作：${message.policy.actionLabel}`}
                      >
                        {decisionLabels[message.policy.decision]}
                      </span>
                    ) : null}
                  </div>
                  <div className="message-body">{message.body}</div>
                  {message.proposal ? (
                    <div
                      className="message-body"
                      data-proposal-status={message.proposal.status}
                    >
                      {message.proposal.view.collections.map((collection) => (
                        <div key={collection.id}>
                          {collection.label} · {collection.assetIds.length} 项
                        </div>
                      ))}
                      {message.proposal.error ? (
                        <div>{`Projection 回显失败：${message.proposal.error}`}</div>
                      ) : null}
                      <button
                        className="dialog-button primary"
                        type="button"
                        disabled={
                          message.proposal.status === 'confirming' ||
                          message.proposal.status === 'confirmed'
                        }
                        onClick={() => {
                          if (
                            message.proposal!.status === 'projection-failed' &&
                            message.proposal!.confirmation
                          ) {
                            void syncConfirmedProposal(
                              message.id,
                              message.proposal!.confirmation,
                            );
                            return;
                          }
                          void confirmProposal(
                            message.id,
                            message.proposal!.view.proposalId,
                          );
                        }}
                      >
                        {message.proposal.status === 'confirmed'
                          ? '已批准'
                          : message.proposal.status === 'confirming'
                            ? '处理中…'
                            : message.proposal.status === 'projection-failed'
                              ? '重试回显'
                              : '批准虚拟整理'}
                      </button>
                    </div>
                  ) : null}
                </article>
              ))
            ) : (
              <div className="agent-empty">
                <Bot size={24} strokeWidth={1.3} />
                <span>开始一个新的素材整理对话</span>
              </div>
            )}
          </div>
        ) : null}

        {tab === 'tasks' ? (
          <div className="agent-tasks">
            <div className="agent-list task-list" aria-label="任务列表">
              {CLIENT_TASKS.map((task) => {
                const presentation = taskPresentation(task);
                const selected = task.scenarioId === selectedTask?.scenarioId;
                return (
                  <button
                    className="task-row"
                    data-tone={presentation.tone}
                    type="button"
                    key={task.scenarioId}
                    aria-current={selected ? 'true' : undefined}
                    aria-pressed={selected}
                    onClick={() => selectTask(task)}
                  >
                    <TaskStateIcon tone={presentation.tone} />
                    <span>{taskLabels[task.scenarioId] ?? task.description}</span>
                    <small>{presentation.label}</small>
                  </button>
                );
              })}
            </div>
            {selectedTask && selectedTaskPresentation ? (
              <section className="task-detail" aria-label="任务详情">
                <div className="task-detail-heading">
                  <div>
                    <small>当前任务</small>
                    <strong>
                      {taskLabels[selectedTask.scenarioId] ??
                        selectedTask.description}
                    </strong>
                  </div>
                  <span data-tone={selectedTaskPresentation.tone}>
                    {selectedTaskPresentation.label}
                  </span>
                </div>
                <div
                  className="task-progress"
                  role="progressbar"
                  aria-label="任务进度"
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={selectedTaskPresentation.progress}
                >
                  <span
                    style={{ width: `${selectedTaskPresentation.progress}%` }}
                  />
                </div>
                <div className="task-replay">
                  <div className="task-replay-status">
                    <span>只读回放</span>
                    <strong>
                      {replayCursor + 1} / {selectedTask.eventSequence.length}
                    </strong>
                  </div>
                  <div className="task-replay-controls">
                    <ToolButton
                      label="回到起点"
                      icon={RotateCcw}
                      compact
                      disabled={replayCursor === 0 && !replayPlaying}
                      onClick={resetReplay}
                    />
                    <ToolButton
                      label="上一步"
                      icon={ChevronLeft}
                      compact
                      disabled={replayCursor === 0}
                      onClick={() => stepReplay(-1)}
                    />
                    <ToolButton
                      label={replayPlaying ? '暂停回放' : '播放回放'}
                      icon={replayPlaying ? Pause : Play}
                      active={replayPlaying}
                      compact
                      disabled={selectedTask.eventSequence.length <= 1}
                      onClick={toggleReplay}
                    />
                    <ToolButton
                      label="下一步"
                      icon={ChevronRight}
                      compact
                      disabled={
                        replayCursor >= selectedTask.eventSequence.length - 1
                      }
                      onClick={() => stepReplay(1)}
                    />
                  </div>
                </div>
                <p>
                  {taskSummaries[selectedTask.scenarioId] ??
                    selectedTask.description}
                </p>
                <section className="task-audit" aria-label="审计轨迹">
                  <div className="task-audit-heading">
                    <strong>审计轨迹</strong>
                    <span>
                      {recordedAuditCount} / {selectedAuditEntries.length} 已记录
                    </span>
                  </div>
                  {selectedAuditEntries.length ? (
                    <ol className="task-audit-list">
                      {selectedAuditEntries.map(({ entry, eventIndex, state }) => (
                        <li
                          key={entry}
                          data-state={state}
                          aria-current={state === 'current' ? 'step' : undefined}
                        >
                          {state === 'recorded' || state === 'current' ? (
                            <CheckCircle2 size={13} />
                          ) : (
                            <CircleDashed size={13} />
                          )}
                          <span>{formatEvent(entry)}</span>
                          <small>
                            {state === 'current'
                              ? '当前记录'
                              : state === 'recorded'
                                ? '已记录'
                                : state === 'independent'
                                  ? '独立记录'
                                  : `等待第 ${eventIndex + 1} 步`}
                          </small>
                        </li>
                      ))}
                    </ol>
                  ) : (
                    <p className="task-audit-empty">此任务没有审计记录</p>
                  )}
                </section>
                <dl className="task-facts">
                  <div>
                    <dt>当前步骤</dt>
                    <dd>
                      {formatEvent(
                        selectedTask.eventSequence[replayCursor] ?? 'NOT_STARTED',
                      )}
                    </dd>
                  </div>
                  <div>
                    <dt>步骤</dt>
                    <dd>
                      第 {replayCursor + 1} / {selectedTask.eventSequence.length} 个事件 ·{' '}
                      {selectedTask.auditEntries.length} 条审计
                    </dd>
                  </div>
                  <div>
                    <dt>权限</dt>
                    <dd className="task-fact-sequence">
                      {selectedTask.permissionDecisions.length
                        ? selectedTask.permissionDecisions.map((decision, index) => (
                            <span key={decision} data-decision={decision}>
                              {index > 0 ? <i>→</i> : null}
                              {decisionLabels[decision]}
                            </span>
                          ))
                        : '无需权限决策'}
                    </dd>
                  </div>
                  <div>
                    <dt>错误</dt>
                    <dd>
                      {selectedTask.errors.length
                        ? selectedTask.errors.map(formatError).join('；')
                        : '无'}
                    </dd>
                  </div>
                  <div>
                    <dt>撤销 / 恢复</dt>
                    <dd>
                      {formatUndoStatus(selectedTask.undoOutcome.status)}
                      {selectedTask.undoOutcome.reasonCode
                        ? ` · ${formatUndoReason(selectedTask.undoOutcome.reasonCode)}`
                        : ''}
                    </dd>
                  </div>
                </dl>
              </section>
            ) : null}
          </div>
        ) : null}

        {tab === 'history' ? (
            <div className="agent-list history-list" aria-label="对话历史">
              {chatHistory.map((title) => (
                <button
                  className="history-row"
                  type="button"
                  key={title}
                  onClick={() => restoreHistory(title)}
                  onContextMenu={(event) => {
                    event.preventDefault();
                    openHistoryMenu(
                      title,
                      event.currentTarget,
                      event.clientX,
                      event.clientY,
                    );
                  }}
                  onKeyDown={(event) => {
                    if (
                      event.key !== 'ContextMenu' &&
                      !(event.shiftKey && event.key === 'F10')
                    ) {
                      return;
                    }
                    event.preventDefault();
                    const rect = event.currentTarget.getBoundingClientRect();
                    openHistoryMenu(
                      title,
                      event.currentTarget,
                      rect.left + 12,
                      rect.top + rect.height / 2,
                    );
                  }}
                >
                  {title}
              </button>
            ))}
          </div>
        ) : null}
      </div>
      <p className="visually-hidden" aria-live="polite" aria-atomic="true">
        {tab === 'tasks' ? replayAnnouncement : `${tabLabel[tab]}视图`}
      </p>

      <div className="chat-composer">
        <textarea
          value={input}
          rows={3}
          placeholder="向 Agent 描述素材整理、分析或执行需求…"
          aria-label="对话输入"
          onChange={(event) => setInput(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter' && !event.shiftKey) {
              event.preventDefault();
              void send();
            }
          }}
        />
        <div className="composer-controls">
          <button
            ref={settingsButtonRef}
            className="composer-config"
            type="button"
            aria-label="模型、思维强度与执行权限"
            onClick={(event) => setSettingsAnchor(event.currentTarget)}
          >
            <Settings2 size={14} />
            <span>
              {model === 'studio' ? 'Studio Agent' : '本地模型'}
            </span>
          </button>
          <ToolButton
            label="发送"
            icon={Send}
            active={Boolean(input.trim())}
            compact
            disabled={agentRequestPending}
            onClick={() => void send()}
          />
        </div>
      </div>

      <Menu
        open={Boolean(historyMenu)}
        onClose={closeHistoryMenu}
        anchorReference="anchorPosition"
        anchorPosition={
          historyMenu
            ? { top: historyMenu.mouseY, left: historyMenu.mouseX }
            : undefined
        }
        slotProps={{
          list: {
            'aria-label': historyMenu
              ? `对话历史操作：${historyMenu.title}`
              : '对话历史操作',
          },
        }}
      >
        <MenuItem
          id="context-restore-history"
          autoFocus
          onClick={() => {
            if (historyMenu) restoreHistory(historyMenu.title);
          }}
        >
          <RotateCcw size={14} />
          恢复对话
        </MenuItem>
        <MenuItem id="context-copy-history-title" onClick={copyHistoryTitle}>
          <Copy size={14} />
          复制标题
        </MenuItem>
      </Menu>

      <Menu
        anchorEl={settingsAnchor}
        open={Boolean(settingsAnchor)}
        onClose={() => setSettingsAnchor(null)}
        anchorOrigin={{ vertical: 'top', horizontal: 'left' }}
        transformOrigin={{ vertical: 'bottom', horizontal: 'left' }}
        slotProps={{ paper: { className: 'composer-settings-paper' } }}
      >
        <Box className="composer-settings">
          <label>
            <span>模型</span>
            <FormControl size="small" fullWidth>
              <Select
                value={model}
                onChange={(event: SelectChangeEvent) => setModel(event.target.value)}
              >
                <MenuItem value="studio">Studio Agent</MenuItem>
                <MenuItem value="local">本地模型</MenuItem>
              </Select>
            </FormControl>
          </label>
          <label>
            <span>思维强度</span>
            <FormControl size="small" fullWidth>
              <Select
                value={thinking}
                onChange={(event: SelectChangeEvent) => setThinking(event.target.value)}
              >
                <MenuItem value="quick">快速</MenuItem>
                <MenuItem value="standard">标准思考</MenuItem>
                <MenuItem value="deep">深入思考</MenuItem>
              </Select>
            </FormControl>
          </label>
          <label>
            <span>执行权限</span>
            <FormControl size="small" fullWidth>
              <Select
                value={execMode}
                onChange={(event: SelectChangeEvent) =>
                  onExecModeChange(event.target.value as ExecMode)
                }
              >
                <MenuItem value="plan">只读计划</MenuItem>
                <MenuItem value="ask">执行前询问</MenuItem>
                <MenuItem value="full">完全访问</MenuItem>
              </Select>
            </FormControl>
          </label>
          <div className="composer-setting-summary">
            当前权限：{execLabels[execMode]}
          </div>
          <section
            className="provider-settings"
            aria-label="Provider 安全状态"
            data-provider-state={providerStatus?.state ?? 'LOADING'}
          >
            <div className="provider-settings-heading">
              <KeyRound size={14} />
              <strong>Provider</strong>
              <span>
                {providerPending && !providerStatus
                  ? '正在读取'
                  : providerStateLabels[
                      providerStatus?.state ?? 'UNAVAILABLE'
                    ]}
              </span>
            </div>
            <dl className="provider-settings-facts">
              <div>
                <dt>模式</dt>
                <dd>
                  {providerStatus?.mode === 'openai_compatible'
                    ? 'OpenAI-compatible'
                    : providerStatus?.state === 'UNAVAILABLE'
                      ? '宿主未连接'
                      : 'Deterministic'}
                </dd>
              </div>
              <div>
                <dt>模型</dt>
                <dd>{providerStatus?.modelId ?? '未配置'}</dd>
              </div>
              <div>
                <dt>端点</dt>
                <dd>{providerStatus?.endpointHost ?? '无外部网络'}</dd>
              </div>
              <div>
                <dt>数据</dt>
                <dd>{providerStatus?.dataLevel ?? 'DISABLED'}</dd>
              </div>
            </dl>
            {providerStatus?.mode === 'openai_compatible' ? (
              <div className="provider-credential-controls">
                <label>
                  <span>API Key</span>
                  <input
                    type="password"
                    value={providerApiKey}
                    autoComplete="new-password"
                    placeholder={
                      providerCredentialEnabled
                        ? '保存到 Windows Credential Manager'
                        : '需要先配置 Credential target'
                    }
                    disabled={!providerCredentialEnabled || providerPending}
                    onChange={(event) => setProviderApiKey(event.target.value)}
                  />
                </label>
                <div className="provider-credential-actions">
                  <button
                    type="button"
                    disabled={
                      !providerCredentialEnabled ||
                      !providerApiKey.trim() ||
                      providerPending
                    }
                    onClick={() => void storeProviderCredential()}
                  >
                    <Save size={13} />
                    保存
                  </button>
                  <button
                    type="button"
                    disabled={
                      !providerCredentialEnabled ||
                      !providerStatus.configured ||
                      providerPending
                    }
                    onClick={() => void deleteProviderCredential()}
                  >
                    <Trash2 size={13} />
                    删除
                  </button>
                </div>
              </div>
            ) : null}
            {providerStatus?.safeErrorCode ? (
              <code className="provider-safe-code">
                {providerStatus.safeErrorCode}
              </code>
            ) : null}
          </section>
        </Box>
      </Menu>
    </section>
  );
}
