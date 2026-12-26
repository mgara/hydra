import type { Alert } from '@/lib/api';
import { formatDateTime } from '@/lib/locale';
import { Icon } from './Icon';
import type { IconName } from '@/lib/icons';

interface AlertBannerProps {
  alert: Alert;
  onDismiss: (id: number) => void;
  dismissing?: boolean;
}

const severityConfig: Record<Alert['severity'], { bg: string; border: string; icon: IconName; iconColor: string }> = {
  critical: {
    bg: 'bg-surface-critical',
    border: 'power-bar-critical',
    icon: 'error',
    iconColor: 'text-critical',
  },
  warning: {
    bg: 'bg-surface-warning',
    border: 'power-bar-amber',
    icon: 'warning',
    iconColor: 'text-secondary',
  },
  info: {
    bg: 'bg-surface-container-high',
    border: 'power-bar-cyan',
    icon: 'info',
    iconColor: 'text-primary',
  },
};

export function AlertBanner({ alert, onDismiss, dismissing }: AlertBannerProps) {
  const config = severityConfig[alert.severity] ?? severityConfig.info;

  return (
    <div className={`rounded-xl ${config.bg} ${config.border} p-4 animate-fade-in`}>
      <div className="flex items-start gap-3">
        <Icon name={config.icon} className={config.iconColor} size={20} />
        <div className="flex-1 min-w-0">
          <h2 className="break-words font-headline text-headline-sm text-on-surface">{alert.title}</h2>
          <p className="mt-0.5 break-words text-sm text-on-surface-variant">{alert.message}</p>
          <p className="mt-1 text-xs tabular-nums text-on-surface-variant">
            {formatDateTime(alert.created_at)}{alert.dismissed ? ' · Dismissed' : ''}
          </p>
        </div>
        {!alert.dismissed && <button
          type="button"
          onClick={() => onDismiss(alert.id)}
          disabled={dismissing}
          aria-label={`Dismiss alert: ${alert.title}`}
          className="-m-1.5 flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-on-surface-variant hover:bg-surface-container-high transition-colors disabled:opacity-40"
        >
          <Icon name="close" size={18} />
        </button>}
      </div>
    </div>
  );
}
