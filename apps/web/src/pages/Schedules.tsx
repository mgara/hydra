import { useState, useCallback, useRef, useEffect, useId } from 'react';
import * as api from '@/lib/api';
import { useApi } from '@/hooks/useApi';
import { Card } from '@/components/Card';
import { Icon } from '@/components/Icon';
import { ActionNotice, Notice } from '@/components/Notice';
import { Switch } from '@/components/Switch';
import { useAction } from '@/hooks/useAction';
import { formatCalendarDate, formatClock, todayIso } from '@/lib/locale';
import { StatusChip } from '@/components/StatusChip';
import { WeekSchedule } from '@/components/WeekSchedule';

const DAYS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];
const DAY_LABELS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];
const DAY_NAMES = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

export function Schedules() {
  const { data: schedules, error, refetch } = useApi(() => api.getSchedules());
  const { data: zones } = useApi(() => api.getZones());
  const { data: profiles } = useApi(() => api.getZoneProfiles());
  const { data: weather } = useApi(() => api.getWeather());
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<api.Schedule | null>(null);
  const formRef = useRef<HTMLDivElement>(null);

  // Keyboard users land back on the button that opened the form.
  const openerRef = useRef<HTMLElement | null>(null);
  const closeForm = () => {
    setShowForm(false);
    setEditing(null);
    openerRef.current?.focus();
  };

  const startEditing = (schedule: api.Schedule, opener: HTMLElement) => {
    openerRef.current = opener;
    setShowForm(false);
    setEditing(schedule);
  };

  // Bring the form into view and start in its first field
  useEffect(() => {
    if ((showForm || editing) && formRef.current) {
      const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      formRef.current.querySelector('select')?.focus({ preventScroll: true });
      formRef.current.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'start' });
    }
  }, [showForm, editing]);

  return (
    <div className="space-y-6 animate-fade-in">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-headline text-display-sm text-on-surface">Schedules</h1>
          <p className="mt-1 text-sm text-on-surface">
            {schedules
              ? `${schedules.length} schedule${schedules.length !== 1 ? 's' : ''} configured`
              : error ? 'Schedules unknown' : 'Loading schedules…'}
          </p>
        </div>
        <button
          aria-expanded={showForm}
          onClick={(e) => { openerRef.current = e.currentTarget; setEditing(null); setShowForm(!showForm); }}
          className="tap flex shrink-0 items-center gap-2 rounded-xl bg-surface-info px-4 py-2.5 text-sm text-primary hover:bg-surface-container-highest transition-colors"
        >
          <Icon name="add" size={18} />
          New Schedule
        </button>
      </div>

      {(showForm || editing) && (
        <div ref={formRef} className="scroll-mt-[calc(3.5rem+var(--safe-top))] lg:scroll-mt-4" key={editing?.id ?? 'new'}>
        <ScheduleForm
          zones={zones ?? []}
          initial={editing}
          onSave={async (input) => {
            if (editing) {
              await api.updateSchedule(editing.id, input);
            } else {
              await api.createSchedule(input);
            }
            closeForm();
            refetch();
          }}
          onCancel={closeForm}
        />
        </div>
      )}

      {error && (
        <Notice onRetry={() => { void refetch(); }}>
          Couldn’t load your schedules{schedules ? ', so these may be out of date' : ''}. {error}
        </Notice>
      )}

      {schedules && schedules.length > 0 && zones && (
        <WeekSchedule schedules={schedules} zones={zones} profiles={profiles} weather={weather} onEdit={startEditing} />
      )}

      {/* Schedule list */}
      <div className="space-y-3">
        {schedules && schedules.length > 0 && (
          <h2 className="font-headline text-headline-md text-on-surface">All Schedules</h2>
        )}
        {schedules?.map((s) => (
          <ScheduleRow
            key={s.id}
            schedule={s}
            profile={profiles?.find(p => p.zone === s.zone)}
            refetch={refetch}
            onEdit={(opener) => startEditing(s, opener)}
            sunrise={weather?.sunrise}
            sunset={weather?.sunset}
          />
        ))}
        {schedules?.length === 0 && (
          <Card className="p-8 text-center">
            <Icon name="calendar_month" className="text-on-surface-variant mx-auto mb-2" size={32} />
            <p className="text-on-surface-variant">No schedules configured</p>
          </Card>
        )}
      </div>
    </div>
  );
}

function ScheduleRow({ schedule, profile, refetch, onEdit, sunrise, sunset }: { schedule: api.Schedule; profile?: api.ZoneProfile | null; refetch: () => void; onEdit: (opener: HTMLElement) => void; sunrise?: string | null; sunset?: string | null }) {
  const hasSmart = profile?.smartEnabled && !!profile.soilType && !!profile.plantType;
  const { data: smartData } = useApi(() => hasSmart ? api.getSmartDuration(schedule.zone) : Promise.resolve(null), [hasSmart, schedule.zone]);
  const activeDays = schedule.days.split(',');

  const action = useAction(refetch);
  const { run } = action;

  const handleToggle = useCallback(async () => {
    await run('toggle', `Couldn’t turn “${schedule.name}” ${schedule.enabled ? 'off' : 'on'}.`, () =>
      api.updateSchedule(schedule.id, { enabled: !schedule.enabled }));
  }, [run, schedule]);

  const [confirmDelete, setConfirmDelete] = useState(false);

  const handleDelete = useCallback(async () => {
    if (!confirmDelete) {
      setConfirmDelete(true);
      return;
    }
    setConfirmDelete(false);
    await run('delete', `Couldn’t delete “${schedule.name}”.`, () => api.deleteSchedule(schedule.id));
  }, [run, schedule.id, schedule.name, confirmDelete]);

  // Auto-dismiss the delete confirmation
  useEffect(() => {
    if (!confirmDelete) return;
    const id = setTimeout(() => setConfirmDelete(false), 5000);
    return () => clearTimeout(id);
  }, [confirmDelete]);

  return (
    <Card accent={!schedule.enabled ? 'none' : schedule.expiresAt ? 'amber' : 'cyan'} className="p-4">
      <div className="flex items-start justify-between gap-4">
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 mb-1 flex-wrap">
            <span className="text-label-sm uppercase text-on-surface-variant">Zone {schedule.zone}</span>
            {hasSmart && (
              <span className="inline-flex items-center gap-1 rounded-full bg-primary/10 px-2.5 py-0.5">
                <Icon name="auto_awesome" size={12} className="text-primary" />
                <span className="text-label-sm uppercase text-primary font-medium">Smart</span>
              </span>
            )}
            {schedule.rainSkip && (
              <span className="inline-flex items-center gap-1 rounded-full bg-primary/10 px-2.5 py-0.5">
                <Icon name="cloud" size={12} className="text-primary" />
                <span className="text-label-sm uppercase text-primary font-medium">Rain Skip</span>
              </span>
            )}
            {schedule.priority && (
              <span className="inline-flex items-center gap-1 rounded-full bg-secondary/10 px-2.5 py-0.5">
                <Icon name="priority_high" size={12} className="text-secondary" />
                <span className="text-label-sm uppercase text-secondary font-medium">Priority</span>
              </span>
            )}
          </div>
          <h3 className={`break-words font-headline text-headline-sm ${schedule.enabled ? 'text-on-surface' : 'text-on-surface-muted'}`}>{schedule.name}</h3>
          <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1">
            <div className="flex items-center gap-1.5">
              <Icon name={schedule.startMode === 'fixed' ? 'schedule' : schedule.startMode === 'sunrise' ? 'wb_twilight' : 'nights_stay'} className="text-on-surface-variant" size={16} />
              <span className="text-sm text-primary-light">
                {schedule.startMode === 'fixed'
                  ? formatClock(schedule.startTime)
                  : (() => {
                      const base = schedule.startMode === 'sunrise' ? sunrise : sunset;
                      const offsetLabel = `${Math.abs(schedule.startOffset)} min ${schedule.startOffset <= 0 ? 'before' : 'after'} ${schedule.startMode}`;
                      if (base) {
                        const [h, m] = base.split(':').map(Number);
                        let total = (h ?? 0) * 60 + (m ?? 0) + schedule.startOffset;
                        total = Math.max(0, Math.min(23 * 60 + 59, total));
                        const computed = `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
                        return <>{offsetLabel} <span className="text-on-surface-variant text-xs">({formatClock(computed)})</span></>;
                      }
                      return offsetLabel;
                    })()}
              </span>
            </div>
            <div className="flex shrink-0 items-center whitespace-nowrap gap-1.5">
              <Icon name="timer" className="text-on-surface-variant" size={16} />
              {hasSmart && smartData ? (
                <span className="text-sm text-primary">{smartData.minutes} min <span className="text-xs text-on-surface-variant">(smart)</span></span>
              ) : (
                <span className="text-sm text-on-surface-variant">{schedule.durationMinutes} min</span>
              )}
            </div>
          </div>

          {schedule.expiresAt && (
            <div className="mt-2 flex items-center gap-1.5">
              <Icon name="event" className="text-secondary" size={14} />
              <span className="text-xs text-secondary font-medium">
                Expires {formatCalendarDate(schedule.expiresAt)}
              </span>
            </div>
          )}

          {/* Day pills */}
          <div className="mt-3 flex gap-1" role="img" aria-label={`Runs on ${DAY_NAMES.filter((_, i) => activeDays.includes(DAYS[i]!)).join(', ')}`}>
            {DAYS.map((day, i) => (
              <span
                key={day}
                className={`flex h-7 w-7 items-center justify-center rounded-full text-xs ${
                  activeDays.includes(day)
                    ? 'bg-primary/20 text-primary'
                    : 'bg-surface-container-high text-on-surface-muted'
                }`}
              >
                {DAY_LABELS[i]}
              </span>
            ))}
          </div>
        </div>

        <div className="flex shrink-0 flex-col items-center gap-1 sm:flex-row sm:gap-2">
          <span className="flex h-11 w-11 items-center justify-center">
            <Switch
              label={`${schedule.name} enabled`}
              checked={schedule.enabled}
              disabled={action.isPending('toggle')}
              onChange={() => { void handleToggle(); }}
            />
          </span>
          <button
            type="button"
            aria-label={`Edit ${schedule.name}`}
            onClick={(e) => onEdit(e.currentTarget)}
            className="flex h-11 w-11 items-center justify-center rounded-lg text-on-surface-variant hover:bg-primary/10 hover:text-primary transition-colors"
          >
            <Icon name="edit" size={18} />
          </button>
          <button
            type="button"
            aria-label={confirmDelete ? `Confirm: delete ${schedule.name}` : `Delete ${schedule.name}`}
            disabled={action.isPending('delete')}
            onClick={handleDelete}
            className={`flex disabled:opacity-50 items-center justify-center rounded-lg transition-colors ${
              confirmDelete
                ? 'h-11 px-2 bg-critical/15 text-critical gap-1'
                : 'h-11 w-11 text-on-surface-variant hover:bg-critical/10 hover:text-critical'
            }`}
          >
            <Icon name="delete" size={18} />
            {confirmDelete && <span className="text-xs font-medium">Sure?</span>}
          </button>
        </div>
      </div>
      <ActionNotice action={action} className="mt-3" />
    </Card>
  );
}

function FieldError({ id, message }: { id: string; message?: string }) {
  return message ? <p id={id} role="alert" className="mt-1.5 text-sm text-critical">{message}</p> : null;
}

function ScheduleForm({
  zones,
  initial,
  onSave,
  onCancel,
}: {
  zones: api.ZoneState[];
  initial: api.Schedule | null;
  onSave: (input: api.ScheduleInput) => Promise<void>;
  onCancel: () => void;
}) {
  const isEdit = !!initial;
  const id = useId();
  const action = useAction();
  const saving = action.isPending('save');
  const [errors, setErrors] = useState<{ duration?: string; days?: string; expiry?: string }>({});
  const [zone, setZone] = useState(initial?.zone ?? zones[0]?.zone ?? 1);
  const { data: profiles } = useApi(() => api.getZoneProfiles());
  const [name, setName] = useState(initial?.name ?? '');
  const [startMode, setStartMode] = useState<api.StartMode>(initial?.startMode ?? 'fixed');
  const [startTime, setStartTime] = useState(initial?.startTime ?? '06:00');
  // Kept apart from the minutes: an offset of 0 has no sign to remember the choice.
  const [offsetMinutes, setOffsetMinutes] = useState(Math.abs(initial?.startOffset ?? 0));
  const [offsetAfter, setOffsetAfter] = useState((initial?.startOffset ?? 0) > 0);
  const [duration, setDuration] = useState(initial?.durationMinutes ?? 15);
  const [selectedDays, setSelectedDays] = useState<string[]>(
    initial?.days.split(',') ?? ['mon', 'wed', 'fri']
  );
  const [rainSkip, setRainSkip] = useState(initial?.rainSkip ?? true);
  const [priority, setPriority] = useState(initial?.priority ?? false);
  const [expiryMode, setExpiryMode] = useState<'never' | 'weeks' | 'date'>(
    initial?.expiresAt ? 'date' : 'never'
  );
  const [expiryWeeks, setExpiryWeeks] = useState(4);
  const [expiryDate, setExpiryDate] = useState(
    initial?.expiresAt ?? ''
  );

  // For smart schedules, fetch the real-time calculated duration
  const profile = profiles?.find(pr => pr.zone === zone);
  const isSmart = !!(profile?.smartEnabled && profile.soilType && profile.plantType);
  const { data: smartData } = useApi(
    () => isSmart ? api.getSmartDuration(zone) : Promise.resolve(null),
    [zone, isSmart],
  );

  const toggleDay = (day: string) => {
    setSelectedDays((prev) =>
      prev.includes(day) ? prev.filter((d) => d !== day) : [...prev, day]
    );
  };

  const handleSubmit = () => {
    const found: typeof errors = {};
    if (!isSmart && !(Number.isInteger(duration) && duration >= 1 && duration <= 120)) {
      found.duration = 'Enter a whole number of minutes from 1 to 120.';
    }
    if (selectedDays.length === 0) found.days = 'Choose at least one day.';
    if (expiryMode === 'date' && !expiryDate) found.expiry = 'Choose the date this schedule should end.';
    if (expiryMode === 'weeks' && !(Number.isInteger(expiryWeeks) && expiryWeeks >= 1 && expiryWeeks <= 52)) {
      found.expiry = 'Enter a whole number of weeks from 1 to 52.';
    }
    setErrors(found);
    const firstInvalid = found.duration ? 'duration' : found.days ? 'days' : found.expiry ? 'expiry' : null;
    if (firstInvalid) {
      document.getElementById(`${id}-${firstInvalid}`)?.focus();
      return;
    }

    void action.run('save', `Couldn’t save this schedule. Your changes are still here.`, () => onSave({
      zone,
      name: name.trim() || `Zone ${zone} Schedule`,
      startTime: startMode === 'fixed' ? startTime : '00:00',
      startMode,
      startOffset: startMode === 'fixed' || offsetMinutes === 0 ? 0 : offsetAfter ? offsetMinutes : -offsetMinutes,
      durationMinutes: duration,
      days: selectedDays.join(','),
      enabled: initial?.enabled ?? true,
      rainSkip,
      priority,
      ...(expiryMode === 'weeks' ? { expiresInWeeks: expiryWeeks } : {}),
      ...(expiryMode === 'date' ? { expiresAt: expiryDate } : {}),
      ...(expiryMode === 'never' ? { expiresAt: null } : {}),
    }));
  };

  return (
    <Card className="p-4 sm:p-6">
      <form noValidate className="space-y-4" onSubmit={(e) => { e.preventDefault(); if (!saving) handleSubmit(); }}>
      <h2 className="font-headline text-headline-md text-on-surface">
        {isEdit ? 'Edit Schedule' : 'New Schedule'}
      </h2>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div>
          <label className="text-label-sm uppercase text-on-surface-variant block mb-1.5" htmlFor={`${id}-zone`}>Zone</label>
          <select
            id={`${id}-zone`}
            value={zone}
            onChange={(e) => setZone(Number(e.target.value))}
            className="w-full rounded-lg bg-surface-container-lowest px-3 py-2.5 text-sm text-on-surface border-etched focus:outline-none focus:ring-1 focus:ring-primary"
          >
            {zones.map((z) => (
              <option key={z.zone} value={z.zone}>{z.name}</option>
            ))}
          </select>
        </div>
        <div>
          <label className="text-label-sm uppercase text-on-surface-variant block mb-1.5" htmlFor={`${id}-name`}>Name</label>
          <input
            id={`${id}-name`}
            maxLength={60}
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Morning cycle"
            className="w-full rounded-lg bg-surface-container-lowest px-3 py-2.5 text-sm text-on-surface placeholder:text-on-surface-muted border-etched focus:outline-none focus:ring-1 focus:ring-primary"
          />
        </div>
      </div>

      {/* Start time mode selector */}
      <div>
        <p id={`${id}-start`} className="text-label-sm uppercase text-on-surface-variant block mb-2">Start Time</p>
        <div className="mb-3 grid grid-cols-3 gap-2 sm:flex" role="group" aria-labelledby={`${id}-start`}>
          {([['fixed', 'schedule', 'Fixed Time'], ['sunrise', 'wb_twilight', 'Sunrise'], ['sunset', 'nights_stay', 'Sunset']] as const).map(([mode, icon, label]) => (
            <button
              key={mode}
              type="button"
              aria-pressed={startMode === mode}
              onClick={() => setStartMode(mode)}
              className={`tap flex flex-col items-center justify-center gap-1 rounded-lg px-2 py-2 text-sm transition-colors sm:flex-row sm:gap-1.5 sm:px-3 ${
                startMode === mode
                  ? 'bg-primary/20 text-primary font-medium'
                  : 'bg-surface-container-high text-on-surface-variant hover:bg-surface-bright'
              }`}
            >
              <Icon name={icon} size={16} />
              {label}
            </button>
          ))}
        </div>

        {startMode === 'fixed' ? (
          <input
            type="time"
            aria-labelledby={`${id}-start`}
            value={startTime}
            onChange={(e) => setStartTime(e.target.value)}
            className="w-full rounded-lg bg-surface-container-lowest px-3 py-2.5 text-sm text-on-surface border-etched focus:outline-none focus:ring-1 focus:ring-primary"
          />
        ) : (
          <div className="flex items-center gap-3">
            <input
              type="number"
              min={0}
              max={120}
              value={offsetMinutes}
              aria-label={`Minutes from ${startMode}`}
              onChange={(e) => setOffsetMinutes(Math.min(120, Math.max(0, Number(e.target.value))))}
              className="w-20 rounded-lg bg-surface-container-lowest px-3 py-2.5 text-sm text-on-surface border-etched focus:outline-none focus:ring-1 focus:ring-primary"
            />
            <span className="text-sm text-on-surface-variant">minutes</span>
            <select
              value={offsetAfter ? 'after' : 'before'}
              aria-label={`Before or after ${startMode}`}
              onChange={(e) => setOffsetAfter(e.target.value === 'after')}
              className="rounded-lg bg-surface-container-lowest px-3 py-2.5 text-sm text-on-surface border-etched focus:outline-none focus:ring-1 focus:ring-primary"
            >
              <option value="before">before</option>
              <option value="after">after</option>
            </select>
            <span className="text-sm text-on-surface-variant">{startMode}</span>
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div>
          <label className="text-label-sm uppercase text-on-surface-variant block mb-1.5" htmlFor={`${id}-duration`}>
            Duration (min)
            {isSmart && smartData && (
              <span className="normal-case tracking-normal ml-1 text-primary font-normal">— smart: {smartData.minutes} min</span>
            )}
          </label>
          {isSmart ? (
            <div className="w-full rounded-lg bg-surface-container-lowest px-3 py-2.5 text-sm border-etched flex items-center gap-2">
              <Icon name="auto_awesome" size={16} className="text-primary" />
              <span className="text-primary font-medium">{smartData?.minutes ?? '…'} min</span>
              <span className="text-xs text-on-surface-variant">(auto-calculated daily from ET<sub>0</sub>)</span>
            </div>
          ) : (
            <input
              type="number"
              min={1}
              max={120}
              id={`${id}-duration`}
              value={duration || ''}
              onChange={(e) => setDuration(Number(e.target.value))}
              aria-invalid={!!errors.duration}
              aria-describedby={errors.duration ? `${id}-duration-error` : undefined}
              className="w-full rounded-lg bg-surface-container-lowest px-3 py-2.5 text-sm text-on-surface border-etched focus:outline-none focus:ring-1 focus:ring-primary"
            />
          )}
          <FieldError id={`${id}-duration-error`} message={errors.duration} />
        </div>
      </div>

      <div>
        <p id={`${id}-days-label`} className="text-label-sm uppercase text-on-surface-variant block mb-2">Days</p>
        <div
          id={`${id}-days`}
          tabIndex={-1}
          role="group"
          aria-labelledby={`${id}-days-label`}
          aria-describedby={errors.days ? `${id}-days-error` : undefined}
          className="grid max-w-[22rem] grid-cols-7 rounded-lg sm:-ml-1.5"
        >
          {DAYS.map((day, i) => (
            <button
              key={day}
              type="button"
              aria-pressed={selectedDays.includes(day)}
              aria-label={DAY_NAMES[i]}
              onClick={() => toggleDay(day)}
              className="group flex min-h-11 items-center justify-center rounded-full"
            >
              {/* The button fills its cell so neighbouring days have no dead gaps. */}
              <span className={`flex aspect-square w-[calc(100%-4px)] max-w-10 items-center justify-center rounded-full text-sm transition-colors ${
                selectedDays.includes(day)
                  ? 'bg-primary text-on-primary font-medium'
                  : 'bg-surface-container-high text-on-surface-variant group-hover:bg-surface-bright'
              }`}>
                {DAY_LABELS[i]}
              </span>
            </button>
          ))}
        </div>
        <FieldError id={`${id}-days-error`} message={errors.days} />
      </div>

      <div className="space-y-3">
        <div className="flex items-center justify-between gap-4">
          <div>
            <p className="text-sm font-medium text-on-surface">Skip when rain is forecasted</p>
            <p className="text-xs text-on-surface-variant">Automatically skip this schedule if rain is expected</p>
          </div>
          <Switch label="Skip when rain is forecasted" checked={rainSkip} onChange={setRainSkip} />
        </div>
        <div className="flex items-center justify-between gap-4">
          <div>
            <p className="text-sm font-medium text-on-surface">Priority</p>
            <p className="text-xs text-on-surface-variant">Run even when rain skip or moisture delay is active</p>
          </div>
          <Switch label="Priority" checked={priority} onChange={setPriority} />
        </div>
        {/* Expiry */}
        <div>
          <p id={`${id}-expires`} className="text-sm font-medium text-on-surface mb-2">Schedule expires</p>
          <div role="group" aria-labelledby={`${id}-expires`} className="flex items-center gap-2 flex-wrap">
            {(['never', 'weeks', 'date'] as const).map((mode) => (
              <button
                key={mode}
                type="button"
                aria-pressed={expiryMode === mode}
                onClick={() => setExpiryMode(mode)}
                className={`tap rounded-lg px-3 py-2 text-sm transition-colors ${
                  expiryMode === mode
                    ? 'bg-primary/20 text-primary'
                    : 'bg-surface-container-high text-on-surface-variant hover:bg-surface-bright'
                }`}
              >
                {mode === 'never' ? 'Never' : mode === 'weeks' ? 'After X weeks' : 'On date'}
              </button>
            ))}
          </div>
          {expiryMode === 'weeks' && (
            <div className="mt-2 flex items-center gap-2">
              <input
                type="number"
                min={1}
                max={52}
                id={`${id}-expiry`}
                aria-label="Weeks until this schedule expires"
                aria-invalid={!!errors.expiry}
                aria-describedby={errors.expiry ? `${id}-expiry-error` : undefined}
                value={expiryWeeks || ''}
                onChange={(e) => setExpiryWeeks(Number(e.target.value))}
                className="w-20 rounded-lg bg-surface-container-lowest px-3 py-2 text-sm text-on-surface border-etched focus:outline-none focus:ring-1 focus:ring-primary"
              />
              <span className="text-sm text-on-surface-variant">weeks from now</span>
            </div>
          )}
          {expiryMode === 'date' && (
            <div className="mt-2">
              <input
                type="date"
                id={`${id}-expiry`}
                aria-label="Expiry date"
                aria-invalid={!!errors.expiry}
                aria-describedby={`${id}-expiry-hint${errors.expiry ? ` ${id}-expiry-error` : ''}`}
                value={expiryDate}
                onChange={(e) => setExpiryDate(e.target.value)}
                min={todayIso()}
                className="rounded-lg bg-surface-container-lowest px-3 py-2 text-sm text-on-surface border-etched focus:outline-none focus:ring-1 focus:ring-primary"
              />
              <p id={`${id}-expiry-hint`} className="mt-2 text-xs text-on-surface-variant">The schedule still runs on this day.</p>
            </div>
          )}
          <FieldError id={`${id}-expiry-error`} message={errors.expiry} />
        </div>

        {(() => {
          const p = profiles?.find(pr => pr.zone === zone);
          const hasSmart = p?.smartEnabled && p.soilType && p.plantType;
          return (
            <div className="flex items-center justify-between gap-3 rounded-lg bg-surface-container-low border border-outline-variant/10 px-3 py-2.5">
              <div className="flex items-center gap-2">
                <Icon name="auto_awesome" size={16} className={hasSmart ? 'text-primary' : 'text-on-surface-muted'} />
                <div>
                  <p className="text-sm font-medium text-on-surface">Smart Duration</p>
                  <p className="text-xs text-on-surface-variant">
                    {hasSmart
                      ? 'Runtime auto-calculated from soil + plant profile'
                      : 'Configure soil & plant type in Settings → Zone Profiles to enable'}
                  </p>
                </div>
              </div>
              {hasSmart ? (
                <StatusChip label="Active" color="cyan" />
              ) : (
                <StatusChip label="Off" color="neutral" />
              )}
            </div>
          );
        })()}
      </div>

      <ActionNotice action={action} />

      <div className="flex justify-end gap-3 pt-2">
        <button
          type="button"
          onClick={onCancel}
          disabled={saving}
          className="min-h-11 disabled:opacity-50 rounded-xl px-4 py-2.5 text-sm text-on-surface-variant hover:bg-surface-container-high transition-colors"
        >
          Cancel
        </button>
        <button
          type="submit"
          disabled={saving}
          className="btn-primary min-h-11 px-4 py-2.5"
        >
          {saving ? 'Saving…' : isEdit ? 'Save Changes' : 'Create Schedule'}
        </button>
      </div>
      </form>
    </Card>
  );
}
