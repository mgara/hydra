import * as api from '@/lib/api';
import { useApi } from '@/hooks/useApi';
import { useStatus } from '@/hooks/useStatus';
import { dayFromToday, formatDay, getRuns, type PlannedRun } from '@/lib/next-run';
import { formatShortDate, formatTime, formatWeekday, toIsoDay } from '@/lib/locale';
import { Card } from './Card';
import { Icon } from './Icon';

const DAYS_SHOWN = 7;

type RunState = 'planned' | 'overlap' | 'skip' | 'past';

interface WeekRun extends PlannedRun {
  minutes: number;
  /** Smart zones are recalculated each day, so later days are an estimate. */
  estimated: boolean;
  state: RunState;
}

const RUN_STYLES: Record<RunState, { block: string; detail: string }> = {
  planned: { block: 'bg-primary-light/10 border-primary-light/25 text-on-surface hover:bg-primary-light/20', detail: 'text-on-surface-variant' },
  overlap: { block: 'bg-tertiary/10 border-tertiary/60 text-tertiary hover:bg-tertiary/20', detail: 'text-on-surface-variant' },
  skip:    { block: 'bg-surface-warning border-dashed border-secondary/50 text-secondary hover:border-secondary', detail: 'text-secondary' },
  past:    { block: 'border-transparent text-on-surface-muted hover:bg-surface-container-high', detail: 'text-on-surface-muted' },
};

const STATE_NOTE: Record<RunState, string> = {
  planned: 'Planned',
  overlap: 'Same time as another zone',
  skip: 'Likely skipped for rain',
  past: 'Earlier today',
};

const minutesLabel = (run: WeekRun) => `${run.estimated ? '≈ ' : ''}${run.minutes} min`;

function detail(run: WeekRun): string {
  return run.state === 'skip' ? 'Rain skip' : minutesLabel(run);
}

interface WeekScheduleProps {
  schedules: api.Schedule[];
  zones: api.ZoneState[];
  profiles: api.ZoneProfile[] | null;
  weather: api.WeatherData | null;
  onEdit: (schedule: api.Schedule, opener: HTMLElement) => void;
}

export function WeekSchedule({ schedules, zones, profiles, weather, onEdit }: WeekScheduleProps) {
  const { status } = useStatus();
  const smartZones = (profiles ?? [])
    .filter(p => p.smartEnabled && p.soilType && p.plantType && schedules.some(s => s.enabled && s.zone === p.zone))
    .map(p => p.zone);
  const { data: smart } = useApi(
    async () => new Map(await Promise.all(smartZones.map(async z => [z, (await api.getSmartDuration(z)).minutes] as const))),
    [smartZones.join()],
  );

  const now = new Date();
  const delayedUntil = status?.rainDelayActive && status.rainDelayUntil ? new Date(status.rainDelayUntil) : null;
  const wetDays = new Set(weather?.forecastDays.filter(d => d.shouldSkip).map(d => d.date));

  const runs: WeekRun[] = getRuns(schedules, DAYS_SHOWN, weather?.sunrise, weather?.sunset).map(run => {
    const { schedule: s, start } = run;
    const canSkip = s.rainSkip && !s.priority;
    const skip = canSkip && (wetDays.has(toIsoDay(start)) || (delayedUntil !== null && start < delayedUntil));
    const smartMinutes = smart?.get(s.zone);
    return {
      ...run,
      minutes: smartMinutes ?? s.durationMinutes,
      estimated: smartMinutes !== undefined,
      state: start < now ? 'past' : skip ? 'skip' : 'planned',
    };
  });
  // Zones share one supply, so two open valves mean less pressure for both.
  const planned = runs.filter(r => r.state === 'planned');
  const endOf = (r: WeekRun) => r.start.getTime() + r.minutes * 60_000;
  const overlapping = planned.filter(a => planned.some(b =>
    a.schedule.zone !== b.schedule.zone && a.start.getTime() < endOf(b) && b.start.getTime() < endOf(a)));
  overlapping.forEach(r => { r.state = 'overlap'; });

  const totalMinutes = planned.reduce((sum, r) => sum + r.minutes, 0);
  const skipped = runs.filter(r => r.state === 'skip').length;
  const days = Array.from({ length: DAYS_SHOWN }, (_, i) => {
    const date = dayFromToday(i);
    return { index: i, date, wet: wetDays.has(toIsoDay(date)) };
  });
  const legend = (['planned', 'overlap', 'skip'] as const).filter(state => runs.some(r => r.state === state));
  const zoneName = (zone: number) => zones.find(z => z.zone === zone)?.name ?? `Zone ${zone}`;
  const runLabel = (r: WeekRun) =>
    `Edit ${r.schedule.name}: ${zoneName(r.schedule.zone)}, ${formatDay(r.dayIndex)} ${formatTime(r.start)}, ${minutesLabel(r)}. ${STATE_NOTE[r.state]}`;

  return (
    <Card className="overflow-hidden">
      <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1 p-4 sm:px-6 sm:py-5">
        <h2 className="font-headline text-headline-md text-on-surface">Next 7 Days</h2>
        <p className="text-sm text-on-surface-variant">
          {planned.length > 0
            ? <><span className="font-medium text-primary-light">{planned.length} run{planned.length > 1 ? 's' : ''}</span>, {totalMinutes} min of watering</>
            : 'No watering planned'}
          {skipped > 0 && <>, <span className="font-medium text-secondary">{skipped} likely skipped for rain</span></>}
        </p>
      </div>

      {/* Tablet and desktop: zones down, days across */}
      <table className="hidden w-full table-fixed border-collapse md:table">
        <caption className="sr-only">Planned watering for each zone over the next 7 days</caption>
        <thead>
          <tr className="bg-surface-container-lowest">
            <th scope="col" className="w-32 px-4 py-3 text-left text-label-sm uppercase text-on-surface-variant xl:w-44 xl:px-6">Zone</th>
            {days.map(({ index, date, wet }) => (
              <th key={index} scope="col" className={`px-1 py-3 text-center ${index === 0 ? 'bg-primary/10' : ''}`}>
                <span className={`block text-label-sm uppercase ${index === 0 ? 'text-primary' : 'text-on-surface-variant'}`}>
                  {index === 0 ? 'Today' : formatWeekday(date)}
                </span>
                <span className={`flex items-center justify-center gap-1 font-headline text-headline-sm tabular-nums ${wet ? 'text-secondary' : 'text-on-surface'}`}>
                  {date.getDate()}
                  {wet && <><Icon name="rainy" size={16} /><span className="sr-only">, rain expected</span></>}
                </span>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {zones.map(({ zone, name }) => (
            <tr key={zone} className="border-t border-outline-variant">
              <th scope="row" className="px-4 py-2 text-left align-middle xl:px-6">
                <span className="block break-words font-headline text-sm font-bold uppercase text-on-surface">{name}</span>
                <span className="block text-label-sm uppercase text-on-surface-muted">Zone {String(zone).padStart(2, '0')}</span>
              </th>
              {days.map(({ index }) => (
                <td key={index} className={`h-16 px-1 py-1.5 align-middle ${index === 0 ? 'bg-primary/5' : ''}`}>
                  <div className="space-y-1">
                    {runs.filter(r => r.schedule.zone === zone && r.dayIndex === index).map(r => (
                      <button
                        key={r.schedule.id}
                        type="button"
                        onClick={(e) => onEdit(r.schedule, e.currentTarget)}
                        aria-label={runLabel(r)}
                        title={`${r.schedule.name} · ${STATE_NOTE[r.state]}`}
                        className={`block min-h-11 w-full rounded-lg border px-1 py-1 text-center text-xs transition-colors ${RUN_STYLES[r.state].block}`}
                      >
                        <span className="block whitespace-nowrap font-medium tabular-nums">{formatTime(r.start)}</span>
                        <span className={`block whitespace-nowrap ${RUN_STYLES[r.state].detail}`}>{detail(r)}</span>
                      </button>
                    ))}
                  </div>
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>

      {/* Phones: the same runs as a day-by-day list */}
      <ol className="md:hidden">
        {days.map(({ index, date, wet }) => {
          const dayRuns = runs.filter(r => r.dayIndex === index);
          return (
            <li key={index} className={`flex gap-3 border-t border-outline-variant px-4 py-3 ${index === 0 ? 'bg-primary/5' : ''}`}>
              <div className="w-12 shrink-0 pt-1">
                <span className={`block text-label-sm uppercase ${index === 0 ? 'text-primary' : 'text-on-surface-variant'}`}>
                  {index === 0 ? 'Today' : formatWeekday(date)}
                </span>
                <span className={`flex items-center gap-1 font-headline text-headline-sm tabular-nums ${wet ? 'text-secondary' : 'text-on-surface'}`}>
                  <span className="sr-only">{formatShortDate(date)}</span>
                  <span aria-hidden="true">{date.getDate()}</span>
                  {wet && <><Icon name="rainy" size={16} /><span className="sr-only">, rain expected</span></>}
                </span>
              </div>
              <div className="min-w-0 flex-1 space-y-1.5">
                {dayRuns.length === 0 && <p className="flex min-h-11 items-center text-sm text-on-surface-muted">No watering</p>}
                {dayRuns.map(r => (
                  <button
                    key={r.schedule.id}
                    type="button"
                    onClick={(e) => onEdit(r.schedule, e.currentTarget)}
                    aria-label={runLabel(r)}
                    className={`flex min-h-11 w-full items-center gap-3 rounded-lg border px-3 py-1.5 text-left text-sm transition-colors ${RUN_STYLES[r.state].block}`}
                  >
                    <span className="w-[4.5rem] shrink-0">
                      <span className="block whitespace-nowrap font-medium tabular-nums">{formatTime(r.start)}</span>
                      <span className={`block whitespace-nowrap text-xs ${RUN_STYLES[r.state].detail}`}>{detail(r)}</span>
                    </span>
                    <span className="min-w-0 flex-1 break-words">{zoneName(r.schedule.zone)}</span>
                  </button>
                ))}
              </div>
            </li>
          );
        })}
      </ol>

      {legend.length > 0 && (
        <ul className="flex flex-wrap gap-x-5 gap-y-1 border-t border-outline-variant px-4 py-3 text-xs text-on-surface-variant sm:px-6">
          {legend.map(state => (
            <li key={state} className="flex items-center gap-2">
              <span aria-hidden="true" className={`h-3 w-3 rounded-sm border ${RUN_STYLES[state].block}`} />
              {STATE_NOTE[state]}
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
