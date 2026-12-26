import { useState, useRef, useEffect } from 'react';
import type { ZoneState, Schedule, ZoneProfile, SoilReading, HeatWaveStatus } from '@/lib/api';
import { Card } from './Card';
import { Icon } from './Icon';
import { getNextRun } from '@/lib/next-run';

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

/** Share of the run that is done, 0–1. The server sends the time left but not the total. */
function runProgress(zone: ZoneState): number | null {
  if (!zone.startedAt || !zone.remainingSeconds) return null;
  const elapsed = Math.max(0, (Date.now() - new Date(zone.startedAt).getTime()) / 1000);
  return elapsed / (elapsed + zone.remainingSeconds);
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

  const progress = isRunning ? runProgress(zone) : null;
  const nextRun = isIdle && schedules ? getNextRun(schedules, sunrise, sunset) : null;

  return (
    <Card
      accent={accent}
      className={`flex flex-col p-4 transition-shadow duration-300 sm:p-5 ${
        isRunning ? 'zone-running shadow-glow' : ''
      }`}
    >
      {/* Header: name + status icon */}
      <div className="flex justify-between items-start gap-2 mb-3">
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
        <div className="flex flex-wrap gap-1.5 mb-3">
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

      {isRunning ? (
        <div className="mt-auto">
          <p className="text-label-sm uppercase text-on-surface-variant">Remaining Time</p>
          <p className="font-headline text-display-sm tabular-nums text-on-surface">{formatRemaining(zone.remainingSeconds)}</p>
          {progress !== null && (
            <div aria-hidden="true" className="mt-2 h-1 overflow-hidden rounded-full bg-surface-bright">
              <div className="h-full origin-left bg-tertiary transition-transform duration-1000 ease-linear" style={{ transform: `scaleX(${progress})` }} />
            </div>
          )}
          <button
            type="button"
            onClick={() => onStop(zone.zone)}
            disabled={pending}
            aria-label={`Stop flow: ${zone.name}, zone ${zone.zone}`}
            className="mt-4 w-full min-h-11 rounded-lg disabled:opacity-50 bg-tertiary/10 text-tertiary text-label-sm font-bold uppercase border border-tertiary/20 hover:bg-tertiary hover:text-on-primary transition-colors"
          >
            {pending ? 'Stopping…' : 'Stop Flow'}
          </button>
        </div>
      ) : (
        <div className="mt-auto flex items-end justify-between gap-3">
          <div className="min-w-0">
            <p className="text-label-sm uppercase text-on-surface-variant">Next Run</p>
            <p className={`mt-0.5 text-sm font-medium tabular-nums ${nextRun ? 'text-secondary' : 'text-on-surface-muted'}`}>
              {nextRun ? `${nextRun.day} ${nextRun.time}` : 'No schedule'}
            </p>
          </div>
          <button
            type="button"
            onClick={() => onStart(zone.zone)}
            disabled={pending}
            aria-label={`Quick start: ${zone.name}, zone ${zone.zone}`}
            title="Quick start"
            className="flex h-11 shrink-0 items-center justify-center gap-1.5 rounded-lg bg-surface-container-highest px-3 text-label-sm font-bold uppercase text-primary-light transition-colors hover:bg-primary hover:text-on-primary disabled:opacity-50 lg:w-11 lg:px-0"
          >
            <Icon name={pending ? 'autorenew' : 'play_arrow'} size={22} filled />
            <span className="lg:hidden">{pending ? 'Starting…' : 'Quick Start'}</span>
          </button>
        </div>
      )}
    </Card>
  );
}

function moisturePillStyle(moisture: number): string {
  if (moisture >= 70) return 'bg-primary/10 text-primary-light';
  if (moisture >= 40) return 'bg-success/10 text-success';
  if (moisture >= 20) return 'bg-secondary/10 text-secondary';
  return 'bg-critical/10 text-critical';
}
