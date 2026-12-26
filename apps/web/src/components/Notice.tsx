import type { ReactNode } from 'react';
import { Icon } from './Icon';
import type { IconName } from '@/lib/icons';

const tones = {
  critical: { box: 'bg-surface-critical border-critical/40', icon: 'error', color: 'text-critical' },
  warning: { box: 'bg-surface-warning border-secondary/40', icon: 'warning', color: 'text-secondary' },
  success: { box: 'bg-surface-info border-primary/30', icon: 'check_circle', color: 'text-primary' },
} satisfies Record<string, { box: string; icon: IconName; color: string }>;

interface NoticeProps {
  tone?: keyof typeof tones;
  children: ReactNode;
  onRetry?: () => void;
  onDismiss?: () => void;
  className?: string;
}

export function Notice({ tone = 'critical', children, onRetry, onDismiss, className = '' }: NoticeProps) {
  const t = tones[tone];
  return (
    <div
      role={tone === 'success' ? 'status' : 'alert'}
      className={`flex flex-wrap items-center gap-x-3 gap-y-2 rounded-xl border px-4 py-3 ${t.box} ${className}`}
    >
      <Icon name={t.icon} size={20} className={`${t.color} shrink-0`} />
      <div className="min-w-0 flex-1 basis-48 break-words text-sm text-on-surface">{children}</div>
      {(onRetry || onDismiss) && (
        <div className="ml-auto flex shrink-0 gap-1">
          {onRetry && (
            <button type="button" onClick={onRetry} className="min-h-11 rounded-lg px-3 text-sm font-medium text-on-surface hover:bg-on-surface/10 transition-colors">
              Try again
            </button>
          )}
          {onDismiss && (
            <button type="button" onClick={onDismiss} className="min-h-11 rounded-lg px-3 text-sm text-on-surface-variant hover:bg-on-surface/10 transition-colors">
              Dismiss
            </button>
          )}
        </div>
      )}
    </div>
  );
}

/** Failure notice for a useAction() instance; renders nothing when all is well. */
export function ActionNotice({ action, className, sticky }: {
  action: { failure: { message: string; retry: () => void } | null; clear: () => void };
  className?: string;
  /** Keep it in view on long pages, where the control may be far below the top. */
  sticky?: boolean;
}) {
  if (!action.failure) return null;
  const notice = (
    <Notice onRetry={action.failure.retry} onDismiss={action.clear} className={className}>
      {action.failure.message}
    </Notice>
  );
  return sticky
    ? <div className="sticky top-[calc(3rem+var(--safe-top))] z-30 rounded-xl bg-surface shadow-lg lg:top-4">{notice}</div>
    : notice;
}
