import { Link } from 'react-router-dom';
import type { ExecutionLog } from '@/lib/api';
import { Icon } from './Icon';
import { formatTime as formatLocaleTime } from '@/lib/locale';

interface RecentLogsProps {
  /** null while unknown (loading or unreachable) */
  logs: ExecutionLog[] | null;
}

function formatTime(dateStr: string): string {
  return formatLocaleTime(dateStr);
}

function statusLabel(log: ExecutionLog): { text: string; className: string } {
  switch (log.status) {
    case 'completed':
      return { text: `Zone ${log.zone} ${log.trigger_type === 'scheduled' ? 'scheduled cycle' : 'manual run'}`, className: 'text-on-surface' };
    case 'rain_skip':
      return { text: `Zone ${log.zone} rain skip`, className: 'text-secondary' };
    case 'leak_alarm':
      return { text: `Zone ${log.zone} leak alarm`, className: 'text-critical' };
    case 'manual_stop':
      return { text: `Zone ${log.zone} stopped`, className: 'text-on-surface-variant' };
    case 'error':
      return { text: `Zone ${log.zone} error`, className: 'text-critical' };
    default:
      return { text: `Zone ${log.zone} ${log.status}`, className: 'text-on-surface' };
  }
}

export function RecentLogs({ logs }: RecentLogsProps) {
  const recent = logs?.slice(0, 5) ?? [];

  return (
    <div className="space-y-4">
      <h2 className="font-headline text-headline-sm text-on-surface">
        Recent Log Entries
      </h2>
      <div className="bg-surface-container-lowest rounded-lg border border-outline-variant/10 divide-y divide-outline-variant/5">
        {recent.length === 0 && (
          <div className="p-4 text-center text-sm text-on-surface-variant">{logs ? 'No recent activity' : 'Activity not loaded yet'}</div>
        )}
        {recent.map((log) => {
          const { text, className } = statusLabel(log);
          return (
            <div key={log.id} className="p-3 flex items-start gap-3">
              <span className="text-xs tabular-nums text-on-surface-variant py-1 shrink-0">
                {formatTime(log.started_at)}
              </span>
              <div className="min-w-0">
                <p className={`text-xs font-medium truncate ${className}`}>{text}</p>
                <p className="text-label-sm text-on-surface-variant uppercase">{log.trigger_type}</p>
              </div>
            </div>
          );
        })}
      </div>
      <Link
        to="/logs"
        className="tap flex w-full items-center justify-center text-center text-label-sm font-bold text-primary uppercase py-2 hover:bg-primary/5 rounded transition-colors"
      >
        <Icon name="analytics" size={12} className="mr-1 align-middle" />
        View All Diagnostic Logs
      </Link>
    </div>
  );
}
