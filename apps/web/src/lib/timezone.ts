/** The time zone this browser is set to, e.g. "America/Toronto". */
export const DEVICE_TIMEZONE = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';

/** Every zone the browser knows, always including the ones passed in. */
export function listTimezones(...include: (string | undefined)[]): string[] {
  const known = typeof Intl.supportedValuesOf === 'function' ? Intl.supportedValuesOf('timeZone') : [];
  const extra = include.filter((zone): zone is string => !!zone);
  return [...new Set([...known, 'UTC', DEVICE_TIMEZONE, ...extra])].sort();
}

export const timezoneLabel = (zone: string) => zone.replace(/_/g, ' ');

function wallClock(zone: string, date: Date): string {
  return new Intl.DateTimeFormat('en-US', { timeZone: zone, dateStyle: 'short', timeStyle: 'short' }).format(date);
}

/** Compares clocks now and in six months, so aliases match and daylight-saving differences don't. */
export function sameClock(a: string, b: string): boolean {
  const now = new Date();
  const later = new Date(now.getTime() + 182 * 24 * 60 * 60 * 1000);
  return [now, later].every(date => wallClock(a, date) === wallClock(b, date));
}
