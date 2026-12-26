// A schedule's expiry is a calendar day ("YYYY-MM-DD"), not an instant: it is the last
// day the schedule runs, judged on the controller's clock.

const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;
/** How the web app used to save a picked day, before expiry was stored as a plain date. */
const LEGACY_PICKED_DAY = /^(\d{4}-\d{2}-\d{2})T00:00:00(?:\.0+)?Z$/;

export function toLocalDate(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** Returns the calendar day for any accepted format, or null if it isn't a real date. */
export function normalizeExpiry(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const day = DATE_ONLY.test(value) ? value : LEGACY_PICKED_DAY.exec(value)?.[1];
  if (day) {
    const noon = new Date(`${day}T12:00:00`);
    return !Number.isNaN(noon.getTime()) && toLocalDate(noon) === day ? day : null;
  }
  const instant = new Date(value);
  return Number.isNaN(instant.getTime()) ? null : toLocalDate(instant);
}

export function isExpired(expiresAt: string | null): boolean {
  return expiresAt != null && toLocalDate(new Date()) > expiresAt;
}
