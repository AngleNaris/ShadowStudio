import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { Tooltip } from '@mui/material';
import type { LucideIcon } from 'lucide-react';

interface ToolButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  label: string;
  icon: LucideIcon;
  active?: boolean;
  compact?: boolean;
}

export function ToolButton({
  label,
  icon: Icon,
  active = false,
  compact = false,
  className = '',
  ...props
}: ToolButtonProps) {
  return (
    <Tooltip title={label} enterDelay={450}>
      <span className="tool-button-wrap">
        <button
          type="button"
          className={`tool-button ${active ? 'active' : ''} ${compact ? 'compact' : ''} ${className}`}
          aria-label={label}
          {...props}
        >
          <Icon size={compact ? 14 : 15} strokeWidth={1.7} />
        </button>
      </span>
    </Tooltip>
  );
}

interface PanelHeaderProps {
  title?: ReactNode;
  children?: ReactNode;
  actions?: ReactNode;
  className?: string;
}

export function PanelHeader({
  title,
  children,
  actions,
  className = '',
}: PanelHeaderProps) {
  return (
    <header className={`panel-header ${className}`}>
      <div className="panel-header-main">{children ?? title}</div>
      {actions ? <div className="panel-header-actions">{actions}</div> : null}
    </header>
  );
}

export function SourceBadge({
  source,
  tone,
}: {
  source: string;
  tone: 'ai' | 'human' | 'system' | 'adobe';
}) {
  return <span className={`source-badge ${tone}`}>{source}</span>;
}
