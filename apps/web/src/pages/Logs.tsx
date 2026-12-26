import { useState, useMemo, useId, type PointerEvent } from 'react';
import * as api from '@/lib/api';
import { useApi, usePolling } from '@/hooks/useApi';
import { Card } from '@/components/Card';
import { Icon } from '@/components/Icon';
import { Notice } from '@/components/Notice';
import { formatDateTime } from '@/lib/locale';

const DEFAULT_STYLE = { bg: 'bg-tertiary/10 border-tertiary/20', text: 'text-tertiary', dot: 'bg-tertiary' };
const STATUS_STYLES: Record<string, { bg: string; text: string; dot: string }> = {
  completed:   { bg: 'bg-tertiary/10 border-tertiary/20', text: 'text-tertiary', dot: 'bg-tertiary shadow-[0_0_8px_rgba(75,241,255,0.6)]' },
  running:     { bg: 'bg-primary/10 border-primary/30', text: 'text-primary', dot: 'bg-primary' },
  unfinished:  { bg: 'bg-secondary/10 border-secondary/20', text: 'text-secondary', dot: 'bg-secondary' },
  rain_skip:   { bg: 'bg-secondary/10 border-secondary/20', text: 'text-secondary', dot: 'bg-secondary shadow-[0_0_8px_rgba(255,184,0,0.6)]' },
  manual_stop: { bg: 'bg-on-surface-variant/10 border-outline-variant/20', text: 'text-on-surface-variant', dot: 'bg-on-surface-variant' },
  leak_alarm:  { bg: 'bg-critical/10 border-critical/20', text: 'text-critical', dot: 'bg-critical shadow-[0_0_8px_rgba(255,92,92,0.6)]' },
  error:       { bg: 'bg-critical/10 border-critical/20', text: 'text-critical', dot: 'bg-critical shadow-[0_0_8px_rgba(255,92,92,0.6)]' },
};

function fmtDuration(seconds: number | null): string {
  if (seconds == null) return '--:--';
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')} min`;
}

function fmtVolume(gal: number | null): string {
  if (gal == null) return '--';
  const liters = gal * 3.785;
  if (liters >= 1000) return `${(liters / 1000).toFixed(1)} kL`;
  return `${Math.round(liters)} L`;
}

/**
 * The server writes 'completed' when a run starts and corrects it when the run ends,
 * so a row without an end time is either running now or was cut off (power loss, restart).
 */
function runStatus(log: api.ExecutionLog, zones: api.ZoneState[] | null): string {
  if (log.ended_at) return log.status;
  const startedAt = zones?.find(z => z.zone === log.zone)?.startedAt;
  const isLive = !!startedAt && Math.abs(new Date(startedAt).getTime() - new Date(log.started_at).getTime()) < 10_000;
  return isLive ? 'running' : 'unfinished';
}

function triggerLabel(log: api.ExecutionLog): string {
  if (log.trigger_type === 'scheduled') return 'Scheduled Cycle';
  return 'Manual Override';
}

export function Logs() {
  const zoneFilterId = useId();
  const [page, setPage] = useState(1);
  const [zoneFilter, setZoneFilter] = useState<number | undefined>(undefined);
  const limit = 10;
  const offset = (page - 1) * limit;

  const { data, error, refetch } = useApi(
    () => api.getLogs({ limit, offset, zone: zoneFilter }),
    [page, zoneFilter],
  );
  const { data: zones } = useApi(() => api.getZones());
  const { data: status } = usePolling(() => api.getSystemStatus(), 5000);

  // Aggregate stats from all logs (fetch a larger set for stats)
  const { data: allLogs } = useApi(() => api.getLogs({ limit: 500 }));

  const stats = useMemo(() => {
    if (!allLogs?.logs) return { weeklyVolume: null, efficiency: null };
    const weekAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
    const weekLogs = allLogs.logs.filter(l => new Date(l.started_at) >= weekAgo);
    const weeklyVolume = weekLogs.reduce((sum, l) => sum + (l.volume_gallons ?? 0), 0) * 3.785 / 1000; // kL
    const finished = weekLogs.filter(l => l.ended_at);
    const completed = finished.filter(l => l.status === 'completed').length;
    const efficiency = finished.length > 0 ? (completed / finished.length) * 100 : null;
    return { weeklyVolume, efficiency };
  }, [allLogs]);

  // 30-day chart buckets
  const chartBuckets = useMemo(() => {
    const buckets = new Array(30).fill(0);
    if (!allLogs?.logs) return buckets;
    const now = new Date();
    for (const log of allLogs.logs) {
      const d = new Date(log.started_at);
      const daysAgo = Math.floor((now.getTime() - d.getTime()) / (24 * 60 * 60 * 1000));
      if (daysAgo >= 0 && daysAgo < 30) {
        buckets[29 - daysAgo] += (log.volume_gallons ?? 0) * 3.785 / 1000;
      }
    }
    return buckets;
  }, [allLogs]);

  // Hover on desktop, tap or slide on touch: both pick the bar under the pointer.
  const [activeBar, setActiveBar] = useState<number | null>(null);
  const inspectBar = (e: PointerEvent<HTMLDivElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    const index = Math.floor(((e.clientX - box.left) / box.width) * chartBuckets.length);
    setActiveBar(Math.min(chartBuckets.length - 1, Math.max(0, index)));
  };

  const chartMax = Math.max(...chartBuckets, 0.1);
  const totalPages = data ? Math.ceil(data.total / limit) : 1;
  const activeZones = zones?.filter(z => z.status === 'running').length ?? 0;
  const totalZones = zones?.length ?? 0;
  const emptyMessage = data ? 'No execution logs found' : error ? 'Logs unavailable' : 'Loading logs…';

  return (
    <div className="space-y-8 animate-fade-in">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <h1 className="font-headline text-display-sm text-on-surface">Execution Logs</h1>
        </div>
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => exportCsv(data?.logs ?? [], zones)}
            disabled={!data?.logs.length}
            className="min-h-11 disabled:opacity-40 flex items-center gap-2 px-4 py-2 bg-primary text-on-primary hover:shadow-glow transition-all text-sm font-medium rounded-xl"
          >
            <Icon name="download" size={16} />
            Export CSV
          </button>
        </div>
      </div>

      {error && (
        <Notice onRetry={() => { void refetch(); }}>
          Couldn’t load the logs{data ? ', so these may be out of date' : ''}. {error}
        </Notice>
      )}

      {/* Aggregate Metrics */}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 md:gap-6">
        <Card className="p-4 md:p-6 relative overflow-hidden group">
          <p className="uppercase text-label-sm text-on-surface-variant">Total Weekly Volume</p>
          <div className="flex items-baseline gap-2 mt-2">
            <span className="font-headline text-headline-lg md:text-display-sm tabular-nums text-primary-light">{stats.weeklyVolume?.toFixed(1) ?? '--'}</span>
            <span className="font-headline text-headline-sm text-on-surface-variant">kL</span>
          </div>
          <div className="absolute bottom-0 right-0 origin-bottom-right max-md:scale-[0.6] opacity-[0.06] group-hover:opacity-[0.12] transition-opacity pointer-events-none">
            <Icon name="water_drop" size={80} />
          </div>
        </Card>

        <Card accent={stats.efficiency != null && stats.efficiency < 90 ? 'amber' : 'none'} className="p-4 md:p-6 relative overflow-hidden group">
          <p className="uppercase text-label-sm text-on-surface-variant">System Efficiency</p>
          <div className="flex items-baseline gap-2 mt-2">
            <span className="font-headline text-headline-lg md:text-display-sm tabular-nums text-primary-light">{stats.efficiency?.toFixed(1) ?? '--'}</span>
            <span className="font-headline text-headline-sm text-on-surface-variant">%</span>
          </div>
          <div className={`flex items-center gap-2 mt-4 text-xs ${stats.efficiency != null && stats.efficiency < 90 ? 'text-secondary' : 'text-on-surface-variant'}`}>
            <Icon name={stats.efficiency == null ? 'info' : stats.efficiency >= 90 ? 'check_circle' : 'warning'} size={14} />
            <span>{stats.efficiency == null ? (allLogs ? 'No runs in the last 7 days' : 'Not loaded yet') : stats.efficiency >= 90 ? 'Optimal performance' : 'Below optimal'}</span>
          </div>
          <div className="absolute bottom-0 right-0 origin-bottom-right max-md:scale-[0.6] opacity-[0.06] group-hover:opacity-[0.12] transition-opacity pointer-events-none">
            <Icon name="bolt" size={80} />
          </div>
        </Card>

        <Card accent={activeZones > 0 ? 'cyan' : 'none'} className="col-span-2 p-4 md:col-span-1 md:p-6 relative overflow-hidden group">
          <p className="uppercase text-label-sm text-on-surface-variant">Active Zone Status</p>
          <div className="flex items-baseline gap-2 mt-2">
            <span className="font-headline text-headline-lg md:text-display-sm tabular-nums text-primary-light">{zones ? String(activeZones).padStart(2, '0') : '--'}</span>
            <span className="font-headline text-headline-sm text-on-surface-variant">/ {zones ? totalZones : '--'}</span>
          </div>
          <div className="flex items-center gap-2 mt-4 text-xs text-on-surface-variant">
            <Icon name="schedule" size={14} />
            <span>{!zones ? 'Not loaded yet' : status?.rainDelayActive ? 'Rain delay active' : `${activeZones} zone${activeZones !== 1 ? 's' : ''} running`}</span>
          </div>
          <div className="absolute bottom-0 right-0 origin-bottom-right max-md:scale-[0.6] opacity-[0.06] group-hover:opacity-[0.12] transition-opacity pointer-events-none">
            <Icon name="grid_view" size={80} />
          </div>
        </Card>
      </div>

      {/* 30-Day Water Consumption Chart */}
      <Card className="p-4 sm:p-8">
        <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2 mb-8">
          <div>
            <h2 className="font-headline text-headline-sm text-on-surface">30-Day Water Consumption</h2>
            <p className="text-sm text-on-surface-variant">Daily distribution of volumetric output</p>
          </div>
          <span className="flex items-center gap-2 text-xs font-medium text-on-surface-variant">
            <span className="w-3 h-3 bg-primary rounded-sm" /> Volume (kL)
          </span>
        </div>
        <div
          role="img"
          aria-label={`Daily water volume for the last 30 days, ${chartBuckets.reduce((a, b) => a + b, 0).toFixed(1)} kL in total`}
          className="h-36 sm:h-48 flex items-end justify-between gap-0.5 sm:gap-[3px] px-1 touch-pan-y"
          onPointerDown={inspectBar}
          onPointerMove={inspectBar}
          onPointerLeave={(e) => { if (e.pointerType === 'mouse') setActiveBar(null); }}
        >
          {chartBuckets.map((val, i) => (
            <div
              key={i}
              className={`flex-1 transition-colors rounded-t-sm relative ${val === 0 ? 'bg-surface-container-highest' : activeBar === i ? 'bg-primary' : 'bg-primary/60'}`}
              style={{ height: `${Math.max((val / chartMax) * 100, 2)}%` }}
            >
              {val > 0 && (
                <div className={`absolute -top-7 left-1/2 -translate-x-1/2 bg-surface-bright text-xs px-1.5 py-0.5 rounded transition-opacity whitespace-nowrap pointer-events-none ${activeBar === i ? 'opacity-100' : 'opacity-0'}`}>
                  {val.toFixed(1)}
                </div>
              )}
            </div>
          ))}
        </div>
        <div className="mt-4 pt-4 border-t border-outline-variant/10 flex justify-between text-label-sm font-medium text-on-surface-muted">
          <span>30 DAYS AGO</span>
          <span>15 DAYS AGO</span>
          <span>CURRENT CYCLE</span>
        </div>
      </Card>

      {/* Execution Logs Table */}
      <Card className="overflow-hidden">
        {/* Filters */}
        <div className="px-4 sm:px-6 py-4 border-b border-outline-variant/10 flex flex-wrap gap-x-4 gap-y-2 items-center justify-between bg-surface-container">
          <div className="flex w-full items-center gap-6 sm:w-auto">
            <div className="flex w-full items-center gap-2">
              <label htmlFor={zoneFilterId} className="uppercase text-label-sm text-on-surface-variant">Zone</label>
              <select
                id={zoneFilterId}
                value={zoneFilter ?? ''}
                onChange={(e) => { setZoneFilter(e.target.value ? Number(e.target.value) : undefined); setPage(1); }}
                className="min-w-0 flex-1 bg-surface-container-lowest text-xs font-medium px-3 py-1.5 rounded-lg border focus:ring-1 focus:ring-primary text-on-surface"
              >
                <option value="">All Zones</option>
                {zones?.map(z => (
                  <option key={z.zone} value={z.zone}>Zone {String(z.zone).padStart(2, '0')} - {z.name}</option>
                ))}
              </select>
            </div>
          </div>
          <span className="text-xs text-on-surface-variant">{data ? `${data.total.toLocaleString()} total events` : ''}</span>
        </div>

        {/* Phones: one stacked entry per run, nothing off-screen */}
        <ul className="divide-y divide-outline-variant/10 text-sm md:hidden">
          {data?.logs.map((log) => {
            const status = runStatus(log, zones);
            const style = STATUS_STYLES[status] ?? DEFAULT_STYLE;
            return (
              <li key={log.id} className="space-y-1 px-4 py-3">
                <div className="flex items-center justify-between gap-3">
                  <span className="flex items-center gap-2 font-medium text-on-surface">
                    <span className={`w-1.5 h-1.5 rounded-full ${style.dot}`} />
                    ZONE {String(log.zone).padStart(2, '0')}
                  </span>
                  <StatusBadge status={status} />
                </div>
                <div className="flex flex-wrap items-baseline justify-between gap-x-3 pl-3.5">
                  <span className="text-on-surface-variant">{formatDateTime(log.started_at)}</span>
                  <span className="tabular-nums">
                    <span className="sr-only">Duration </span>{fmtDuration(log.duration_seconds)}
                    <span aria-hidden="true" className="text-on-surface-variant"> · </span>
                    <span className="sr-only">, volume </span>{fmtVolume(log.volume_gallons)}
                  </span>
                </div>
                <div className="pl-3.5 text-xs text-on-surface-variant">{triggerLabel(log)}</div>
              </li>
            );
          })}
          {!data?.logs.length && (
            <li className="px-4 py-12 text-center text-on-surface-variant">{emptyMessage}</li>
          )}
        </ul>

        {/* Tablet and desktop */}
        <div className="hidden overflow-x-auto md:block" tabIndex={0} role="region" aria-label="Execution logs table">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-surface-container-high/50">
                <th scope="col" className="px-6 py-4 uppercase text-label-sm text-on-surface-variant">Timestamp</th>
                <th scope="col" className="px-6 py-4 uppercase text-label-sm text-on-surface-variant">Zone</th>
                <th scope="col" className="px-6 py-4 uppercase text-label-sm text-on-surface-variant">Duration</th>
                <th scope="col" className="px-6 py-4 uppercase text-label-sm text-on-surface-variant text-right">Volume</th>
                <th scope="col" className="px-6 py-4 uppercase text-label-sm text-on-surface-variant text-center">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-outline-variant/10 text-sm">
              {data?.logs.map((log) => {
                const status = runStatus(log, zones);
            const style = STATUS_STYLES[status] ?? DEFAULT_STYLE;
                return (
                  <tr key={log.id} className="hover:bg-primary/5 transition-colors">
                    <td className="px-6 py-4">
                      <div className="font-medium text-on-surface">{formatDateTime(log.started_at)}</div>
                      <div className="text-label-sm text-on-surface-variant uppercase">{triggerLabel(log)}</div>
                    </td>
                    <td className="px-6 py-4">
                      <span className="flex items-center gap-2">
                        <span className={`w-1.5 h-1.5 rounded-full ${style.dot}`} />
                        ZONE {String(log.zone).padStart(2, '0')}
                      </span>
                    </td>
                    <td className="px-6 py-4 tabular-nums">{fmtDuration(log.duration_seconds)}</td>
                    <td className="px-6 py-4 text-right tabular-nums font-headline font-medium">{fmtVolume(log.volume_gallons)}</td>
                    <td className="px-6 py-4 text-center">
                      <StatusBadge status={status} />
                    </td>
                  </tr>
                );
              })}
              {(!data?.logs || data.logs.length === 0) && (
                <tr>
                  <td colSpan={5} className="px-6 py-12 text-center text-on-surface-variant">{emptyMessage}</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        {data && data.total > limit && (
          <div className="px-4 sm:px-6 py-3 sm:py-4 border-t border-outline-variant/10 flex flex-wrap items-center justify-between gap-x-4 gap-y-1 bg-surface-container/30">
            <p className="text-xs text-on-surface-variant">
              Showing {offset + 1}-{Math.min(offset + limit, data.total)} of {data.total.toLocaleString()} events
            </p>
            <div className="flex w-full items-center justify-between gap-1 sm:w-auto">
              <button
                disabled={page <= 1}
                onClick={() => setPage(page - 1)}
                aria-label="Previous page"
                className="flex h-11 w-11 items-center justify-center text-on-surface-variant hover:text-on-surface transition-colors disabled:opacity-20"
              >
                <Icon name="chevron_left" size={20} />
              </button>
              <span className="px-1 text-xs text-on-surface-variant sm:hidden">Page {page} of {totalPages}</span>
              <div className="hidden items-center gap-1 sm:flex">
                <PageButtons current={page} total={totalPages} onPage={setPage} />
              </div>
              <button
                disabled={page >= totalPages}
                onClick={() => setPage(page + 1)}
                aria-label="Next page"
                className="flex h-11 w-11 items-center justify-center text-on-surface-variant hover:text-on-surface transition-colors disabled:opacity-20"
              >
                <Icon name="chevron_right" size={20} />
              </button>
            </div>
          </div>
        )}
      </Card>
    </div>
  );
}

function StatusBadge({ status }: { status: string }) {
  const style = STATUS_STYLES[status] ?? DEFAULT_STYLE;
  return (
    <span className={`inline-flex shrink-0 items-center px-2 py-0.5 rounded-full ${style.bg} ${style.text} text-label-sm font-bold uppercase border`}>
      {status.replace('_', ' ')}
    </span>
  );
}

function PageButtons({ current, total, onPage }: { current: number; total: number; onPage: (p: number) => void }) {
  const pages: (number | '...')[] = [];

  if (total <= 5) {
    for (let i = 1; i <= total; i++) pages.push(i);
  } else {
    pages.push(1);
    if (current > 3) pages.push('...');
    for (let i = Math.max(2, current - 1); i <= Math.min(total - 1, current + 1); i++) pages.push(i);
    if (current < total - 2) pages.push('...');
    pages.push(total);
  }

  return (
    <>
      {pages.map((p, i) =>
        p === '...' ? (
          <span key={`dot-${i}`} className="px-1 text-on-surface-variant text-xs">...</span>
        ) : (
          <button
            key={p}
            onClick={() => onPage(p)}
            aria-label={`Page ${p}`}
            aria-current={p === current ? 'page' : undefined}
            className={`tap w-8 h-8 flex items-center justify-center rounded-lg text-xs font-bold transition-colors ${
              p === current
                ? 'bg-primary text-on-primary'
                : 'hover:bg-surface-container-highest text-on-surface-variant'
            }`}
          >
            {p}
          </button>
        ),
      )}
    </>
  );
}

function exportCsv(logs: api.ExecutionLog[], zones: api.ZoneState[] | null) {
  const header = 'Timestamp,Zone,Duration (s),Volume (gal),Status,Trigger\n';
  const rows = logs.map(l =>
    `"${l.started_at}",${l.zone},${l.duration_seconds ?? ''},${l.volume_gallons ?? ''},${runStatus(l, zones)},${l.trigger_type}`,
  ).join('\n');
  const blob = new Blob([header + rows], { type: 'text/csv' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `hydra-logs-${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}
