import { getSetting } from '../db/queries.js';
/** What the operating system was set to when we started; used until a zone is chosen. */
const SYSTEM_TIMEZONE = Intl.DateTimeFormat().resolvedOptions().timeZone;
/** Accepts IANA names ("America/Toronto"). Bare offsets are refused: they ignore daylight saving. */
export function isValidTimezone(value) {
    if (typeof value !== 'string' || !/^[A-Za-z]/.test(value))
        return false;
    try {
        new Intl.DateTimeFormat('en-US', { timeZone: value });
        return true;
    }
    catch {
        return false;
    }
}
export function getTimezone() {
    return Intl.DateTimeFormat().resolvedOptions().timeZone;
}
/**
 * Point this process's local clock at the given zone. Node re-reads TZ on assignment,
 * so cron schedules, the display and "today" totals all follow without a restart.
 */
export function applyTimezone(timezone) {
    const next = isValidTimezone(timezone) ? timezone : SYSTEM_TIMEZONE;
    if (process.env.TZ === next)
        return;
    process.env.TZ = next;
    console.log(`[TIME] Time zone: ${next}${next === timezone ? '' : ' (system default)'}`);
}
export async function loadTimezone() {
    applyTimezone(await getSetting('timezone'));
}
//# sourceMappingURL=timezone.js.map