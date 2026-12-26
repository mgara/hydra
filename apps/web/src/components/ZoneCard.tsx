import { useState, useRef, useEffect } from 'react';
import type { ZoneState, Schedule, ZoneProfile, SoilReading, HeatWaveStatus } from '@/lib/api';
import { Card } from './Card';
import { Icon } from './Icon';
import { formatClock, formatWeekday } from '@/lib/locale';

interface ZoneCardProps {
  zone: ZoneState;
  schedules?: Schedule[];
  profile?: ZoneProfile | null;
  soilMoisture?: SoilReading | null;
  heatWave?: HeatWaveStatus | null;
  sunrise?: string | null;  // HH:MM
  sunset?: string | null;   // HH:MM
  pending?: boolean;
  onStart: (zone: number) => void;
  onStop: (zone: number) => void;
  onRename: (zone: number, name: string) => void;
}

function formatRemaining(seconds: number | null): string {
  if (!seconds) return '--:--';
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

const DAY_MAP: Record<string, number> = { sun: 0, mon: 1, tue: 2, wed: 3, thu: 4, fri: 5, sat: 6 };

/** Compute effective HH:MM for a schedule, resolving sunrise/sunset offsets */
function resolveScheduleTime(s: Schedule, sunrise?: string | null, sunset?: string | null): string {
  if (s.startMode === 'fixed') return s.startTime;

  const baseTime = s.startMode === 'sunrise' ? sunrise : sunset;
  if (!baseTime) return s.startTime; // fallback to static time

  const [h, m] = baseTime.split(':').map(Number);
  let totalMinutes = (h ?? 0) * 60 + (m ?? 0) + s.startOffset;
  totalMinutes = Math.max(0, Math.min(23 * 60 + 59, totalMinutes));

  const newH = Math.floor(totalMinutes / 60);
  const newM = totalMinutes % 60;
  return `${String(newH).padStart(2, '0')}:${String(newM).padStart(2, '0')}`;
}

function getNextRun(schedules: Schedule[], sunrise?: string | null, sunset?: string | null): string | null {
  const now = new Date();
  const today = now.getDay();
  const nowMinutes = now.getHours() * 60 + now.getMinutes();
  let best: { daysAway: number; minutes: number; time: string } | null = null;

  for (const s of schedules) {
    if (!s.enabled) continue;
    const effectiveTime = resolveScheduleTime(s, sunrise, sunset);
    const parts = effectiveTime.split(':').map(Number);
    const h = parts[0] ?? 0;
    const m = parts[1] ?? 0;
    const schedMinutes = h * 60 + m;
    const scheduleDays = s.days.split(',').map(d => DAY_MAP[d.trim().toLowerCase()]).filter(d => d !== undefined);

    for (const dayNum of scheduleDays) {
      let daysAway = (dayNum - today + 7) % 7;
      if (daysAway === 0 && schedMinutes <= nowMinutes) daysAway = 7;
      if (!best || daysAway < best.daysAway || (daysAway === best.daysAway && schedMinutes < best.minutes)) {
        best = { daysAway, minutes: schedMinutes, time: effectiveTime };
      }
    }
  }

  if (!best) return null;
  if (best.daysAway === 0) return `Today ${formatClock(best.time)}`;
  if (best.daysAway === 1) return `Tomorrow ${formatClock(best.time)}`;
  const nextDate = new Date(now);
  nextDate.setDate(nextDate.getDate() + best.daysAway);
  const dayName = formatWeekday(nextDate);
  return `${dayName} ${formatClock(best.time)}`;
}

export function ZoneCard({ zone, schedules, profile, soilMoisture, heatWave, sunrise, sunset, pending, onStart, onStop, onRename }: ZoneCardProps) {
  const isRunning = zone.status === 'running';
  const isIdle = zone.status === 'idle';
  const accent = isRunning ? 'cyan' : 'none';
  const hasSmart = profile?.smartEnabled && !!profile.soilType && !!profile.plantType;

  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(zone.name);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (editing) {
      inputRef.current?.focus();
      inputRef.current?.select();
    }
  }, [editing]);

  const commitRename = () => {
    const trimmed = draft.trim();
    if (trimmed && trimmed !== zone.name) {
      onRename(zone.zone, trimmed);
    } else {
      setDraft(zone.name);
    }
    setEditing(false);
  };

  const nextRun = isIdle && schedules ? getNextRun(schedules, sunrise, sunset) : null;

  return (
    <Card
      accent={accent}
      className={`flex flex-col p-5 transition-[border-color,box-shadow,background-color] duration-300 relative overflow-hidden ${
        isRunning ? 'bg-surface-container shadow-glow' : 'bg-surface-container-low hover:bg-surface-container'
      }`}
    >
      {/* Big watermark zone number */}
      <div aria-hidden="true" className="absolute top-0 right-0 p-2 opacity-[0.04] pointer-events-none select-none">
        <span className="text-6xl font-headline font-bold">{String(zone.zone).padStart(2, '0')}</span>
      </div>

      {/* Header: name + status icon */}
      <div className="flex justify-between items-start mb-5 relative z-10">
        <div className="min-w-0 flex-1">
          {editing ? (
            <input
              ref={inputRef}
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onBlur={commitRename}
              onKeyDown={(e) => {
                if (e.key === 'Enter') commitRename();
                if (e.key === 'Escape') { setDraft(zone.name); setEditing(false); }
              }}
              className="w-full bg-surface-container-high border border-outline-variant/30 rounded-lg px-2 py-1 font-headline text-base font-bold text-on-surface outline-none focus:border-primary transition-colors"
              maxLength={32}
              aria-label={`Name for zone ${zone.zone}`}
            />
          ) : (
            <button
              onClick={() => { setDraft(zone.name); setEditing(true); }}
              className="tap-area group flex max-w-full items-center gap-1.5 min-w-0"
              title={`${zone.name} (click to rename)`}
            >
              <h3 className="font-headline font-bold text-base leading-snug text-on-surface truncate uppercase">{zone.name}<span className="sr-only"> (rename)</span></h3>
              <Icon
                name="edit"
                size={12}
                className="text-on-surface-variant opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100 coarse:opacity-100 transition-opacity shrink-0"
              />
            </button>
          )}
          <span className={`text-label-sm uppercase ${isRunning ? 'text-tertiary' : 'text-on-surface-muted'}`}>
            Zone {String(zone.zone).padStart(2, '0')} - {isRunning ? 'RUNNING' : 'IDLE'}
          </span>
        </div>
        {isRunning ? (
          <Icon name="water_drop" className="text-tertiary animate-pulse" size={22} filled />
        ) : (
          // Amber marks scheduled zones, per the HYDRA-7Z brief.
          <Icon
            name={nextRun ? 'schedule' : 'mode_standby'}
            className={nextRun ? 'text-secondary' : 'text-on-surface-muted'}
            size={22}
          />
        )}
      </div>

      {/* Status pills */}
      {(hasSmart || soilMoisture || (heatWave?.active && hasSmart)) && (
        <div className="flex flex-wrap gap-1.5 mb-4 relative z-10">
          {hasSmart && (
            <span className="inline-flex items-center gap-1 rounded-full bg-primary/10 px-2 py-0.5">
              <Icon name="auto_awesome" size={12} className="text-primary" />
              <span className="text-label-sm font-medium text-primary uppercase">Smart</span>
            </span>
          )}
          {heatWave?.active && hasSmart && (
            <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 ${
              heatWave.severity === 'extreme' ? 'bg-critical/10 text-critical' : 'bg-secondary/10 text-secondary'
            }`}>
              <Icon name="local_fire_department" size={12} />
              <span className="text-label-sm font-medium uppercase">
                +{Math.round((heatWave.boostMultiplier - 1) * 100)}%
              </span>
            </span>
          )}
          {soilMoisture && (
            <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 ${moisturePillStyle(soilMoisture.moisture)}`}>
              <Icon name="grass" size={12} />
              <span className="text-label-sm font-medium uppercase">{soilMoisture.moisture.toFixed(0)}%</span>
            </span>
          )}
        </div>
      )}

      {/* Info row */}
      <div className="mt-auto space-y-4 relative z-10">
        {isRunning ? (
          <div className="flex justify-between text-xs text-on-surface-variant">
            <span>Remaining Time</span>
            <span className="text-on-surface tabular-nums">{formatRemaining(zone.remainingSeconds)}</span>
          </div>
        ) : (
          <div className="flex justify-between text-xs text-on-surface-variant">
            <span>Next Run</span>
            <span className={nextRun ? 'text-secondary' : 'text-on-surface-muted'}>{nextRun ?? 'No schedule'}</span>
          </div>
        )}

        {/* Action button */}
        {isRunning ? (
          <button
            type="button"
            onClick={() => onStop(zone.zone)}
            disabled={pending}
            aria-label={`Stop flow: ${zone.name}, zone ${zone.zone}`}
            className="w-full min-h-11 rounded-lg disabled:opacity-50 bg-tertiary/10 text-tertiary text-label-sm font-bold uppercase border border-tertiary/20 hover:bg-tertiary hover:text-black transition-colors"
          >
            {pending ? 'Stopping…' : 'Stop Flow'}
          </button>
        ) : (
          <button
            type="button"
            onClick={() => onStart(zone.zone)}
            disabled={pending}
            aria-label={`Quick start: ${zone.name}, zone ${zone.zone}`}
            className="w-full min-h-11 rounded-lg disabled:opacity-50 text-label-sm font-bold uppercase text-on-surface-variant bg-surface-container-high border border-outline-variant/30 hover:bg-primary hover:text-on-primary hover:border-primary transition-colors"
          >
            {pending ? 'Starting…' : 'Quick Start'}
          </button>
        )}
      </div>
    </Card>
  );
}

function moisturePillStyle(moisture: number): string {
  if (moisture >= 70) return 'bg-primary/10 text-primary-light';
  if (moisture >= 40) return 'bg-success/10 text-success';
  if (moisture >= 20) return 'bg-secondary/10 text-secondary';
  return 'bg-critical/10 text-critical';
}
