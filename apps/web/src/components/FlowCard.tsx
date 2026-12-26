import { usePolling } from '@/hooks/useApi';
import * as api from '@/lib/api';
import type { LiveEvent } from '@/lib/live';
import { Card } from './Card';
import { Icon } from './Icon';

function applyFlow(flow: api.FlowCurrent, { type, data }: LiveEvent): api.FlowCurrent | undefined {
  if (type === 'flow:reading') return { ...flow, gpm: (data as { gpm: number }).gpm };
  if (type === 'zone:update') {
    // Zones share one sensor, so any running zone carries the current flow.
    const running = (data as api.ZoneState[]).find(z => z.status === 'running');
    return running ? { ...flow, gpm: running.flowGpm } : flow;
  }
  return undefined;
}

interface FlowCardProps {
  /** null while unknown */
  flowGpm: number | null;
  dailyTotalGallons: number | null;
}

export function FlowCard({ flowGpm, dailyTotalGallons }: FlowCardProps) {
  const { data: readings } = usePolling(() => api.getFlowReadings({ limit: 30 }), 10000, { liveMs: 30_000, events: ['zone:start', 'zone:stop'] });
  const { data: flowCurrent } = usePolling(() => api.getFlowCurrent(), 3000, {
    liveMs: 30_000, events: ['flow:reading', 'zone:update', 'zone:start', 'zone:stop'], apply: applyFlow,
  });

  const currentGpm = flowCurrent?.gpm ?? flowGpm;
  const hasFlow = currentGpm != null && currentGpm > 0.05;
  const monitoringOn = flowCurrent?.monitoringEnabled ?? false;
  const safetyOn = flowCurrent?.safetyEnabled ?? false;

  return (
    <Card accent={hasFlow ? 'cyan' : 'none'} className="p-4">
      <div className="flex items-center justify-between mb-2">
        <div className="flex items-center gap-2">
          <Icon name="water" className="text-on-surface-variant" size={18} />
          <span className="text-label-sm uppercase text-on-surface-variant">
            Live Flow
          </span>
        </div>
        <div className="flex items-center gap-1.5">
          {monitoringOn && (
            <span
              className="flex"
              role="img"
              aria-label={safetyOn ? 'Flow safety active' : 'Flow safety disabled'}
              title={safetyOn ? 'Flow safety active' : 'Flow safety disabled'}
            >
              <Icon
                name={safetyOn ? 'check_circle' : 'warning'}
                size={16}
                className={safetyOn ? 'text-success' : 'text-secondary'}
              />
            </span>
          )}
        </div>
      </div>

      <div className="flex items-baseline gap-1">
        <span className={`font-headline text-display-sm ${currentGpm == null ? 'text-on-surface-muted' : 'text-primary-light'}`}>
          {currentGpm?.toFixed(1) ?? '--'}
        </span>
        <span className="text-label-md text-on-surface-variant">GPM</span>
      </div>

      <p className="mt-1 text-xs text-on-surface-muted">
        {dailyTotalGallons?.toFixed(1) ?? '--'} gal today
      </p>

      {/* Sparkline */}
      {readings && readings.length > 1 && (
        <div className="mt-3">
          <Sparkline data={readings.map(r => r.gpm).reverse()} />
        </div>
      )}
    </Card>
  );
}

function Sparkline({ data }: { data: number[] }) {
  const width = 120;
  const height = 32;
  const padding = 2;

  const max = Math.max(...data, 0.1);
  const step = (width - padding * 2) / Math.max(data.length - 1, 1);

  const points = data
    .map((v, i) => {
      const x = padding + i * step;
      const y = height - padding - ((v / max) * (height - padding * 2));
      return `${x},${y}`;
    })
    .join(' ');

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      className="w-full h-8"
      preserveAspectRatio="none"
      aria-hidden="true"
    >
      <polyline
        points={points}
        fill="none"
        stroke="#00D1FF"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
