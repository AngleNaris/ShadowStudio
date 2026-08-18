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
  CheckCircle2,
  CircleDashed,
  Send,
  Settings2,
  SquarePen,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { CHAT_HISTORY } from '../data';
import { PanelHeader, ToolButton } from './Controls';

type AgentTab = 'chat' | 'tasks' | 'history';
type ExecMode = 'plan' | 'ask' | 'full';

interface Message {
  id: string;
  author: 'agent' | 'user';
  body: string;
}

interface AgentPanelProps {
  execMode: ExecMode;
  onExecModeChange: (mode: ExecMode) => void;
  onToast: (message: string) => void;
  settingsRequest: number;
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

const TASKS = [
  { id: 't1', label: '识别采访口播停顿', status: '完成' },
  { id: 't2', label: '整理人物与拍摄段落', status: '等待审核' },
  { id: 't3', label: '检查离线素材', status: '已暂停' },
];

export default function AgentPanel({
  execMode,
  onExecModeChange,
  onToast,
  settingsRequest,
}: AgentPanelProps) {
  const [tab, setTab] = useState<AgentTab>('chat');
  const [motion, setMotion] = useState<'stable' | 'leaving' | 'entering'>('stable');
  const [messages, setMessages] = useState(INITIAL_MESSAGES);
  const [input, setInput] = useState('');
  const [model, setModel] = useState('studio');
  const [thinking, setThinking] = useState('standard');
  const [settingsAnchor, setSettingsAnchor] = useState<HTMLElement | null>(null);
  const timerRef = useRef<number | null>(null);
  const settingsButtonRef = useRef<HTMLButtonElement | null>(null);
  const lastSettingsRequestRef = useRef(settingsRequest);

  useEffect(() => {
    if (settingsRequest === lastSettingsRequestRef.current) return;
    lastSettingsRequestRef.current = settingsRequest;
    if (settingsButtonRef.current) setSettingsAnchor(settingsButtonRef.current);
  }, [settingsRequest]);

  const switchTab = (next: AgentTab) => {
    if (next === tab || motion !== 'stable') return;
    setMotion('leaving');
    window.setTimeout(() => {
      setTab(next);
      setMotion('entering');
      window.setTimeout(() => setMotion('stable'), 20);
    }, 170);
  };

  const send = () => {
    const body = input.trim();
    if (!body) return;
    const stamp = Date.now();
    setMessages((current) => [
      ...current,
      { id: `u-${stamp}`, author: 'user', body },
    ]);
    setInput('');
    window.setTimeout(() => {
      setMessages((current) => [
        ...current,
        {
          id: `a-${stamp}`,
          author: 'agent',
          body: `已收到。当前执行权限为「${execLabels[execMode]}」。`,
        },
      ]);
    }, 420);
  };

  const startNewConversation = () => {
    if (motion !== 'stable') return;
    if (timerRef.current) window.clearTimeout(timerRef.current);
    setMotion('leaving');
    timerRef.current = window.setTimeout(() => {
      setTab('chat');
      setMessages([]);
      setInput('');
      setMotion('entering');
      timerRef.current = window.setTimeout(() => setMotion('stable'), 20);
      onToast('已新建对话');
    }, 170);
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
        {(Object.keys(tabLabel) as AgentTab[]).map((item) => (
          <button
            key={item}
            type="button"
            role="tab"
            aria-selected={tab === item}
            className={tab === item ? 'active' : ''}
            onClick={() => switchTab(item)}
          >
            {tabLabel[item]}
          </button>
        ))}
      </div>

      <div className="agent-stage" data-motion={motion}>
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
                  </div>
                  <div className="message-body">{message.body}</div>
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
          <div className="agent-list">
            {TASKS.map((task) => (
              <div
                className="task-row"
                key={task.id}
              >
                {task.status === '完成' ? (
                  <CheckCircle2 size={15} className="task-done" />
                ) : (
                  <CircleDashed size={15} className="task-pending" />
                )}
                <span>{task.label}</span>
                <small>{task.status}</small>
              </div>
            ))}
          </div>
        ) : null}

        {tab === 'history' ? (
          <div className="agent-list history-list">
            {CHAT_HISTORY.map((title) => (
              <button
                className="history-row"
                type="button"
                key={title}
                onClick={() => {
                  setMessages(INITIAL_MESSAGES);
                  switchTab('chat');
                  onToast(`已恢复「${title}」`);
                }}
              >
                {title}
              </button>
            ))}
          </div>
        ) : null}
      </div>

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
              send();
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
            onClick={send}
          />
        </div>
      </div>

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
        </Box>
      </Menu>
    </section>
  );
}
