import { useMemo } from 'react';
import { listTimezones, timezoneLabel } from '@/lib/timezone';

interface TimezoneSelectProps {
  id: string;
  value: string;
  onChange: (timezone: string) => void;
  disabled?: boolean;
  describedBy?: string;
}

export function TimezoneSelect({ id, value, onChange, disabled, describedBy }: TimezoneSelectProps) {
  const zones = useMemo(() => listTimezones(value), [value]);
  return (
    <select
      id={id}
      value={value}
      onChange={e => onChange(e.target.value)}
      disabled={disabled}
      aria-describedby={describedBy}
      className="min-h-11 w-full rounded-xl border bg-surface-container-lowest px-3 py-2.5 text-sm text-on-surface disabled:opacity-60"
    >
      {zones.map(zone => <option key={zone} value={zone}>{timezoneLabel(zone)}</option>)}
    </select>
  );
}
