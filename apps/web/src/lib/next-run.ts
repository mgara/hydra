import type { Schedule } from './api';
import { formatClock, formatWeekday } from './locale';

export interface NextRun {
  zone: number;
  /** "Today", "Tomorrow" or a short weekday */
  day: string;
  time: string;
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

/** The soonest upcoming run among these schedules, or null when none will run. */
export function getNextRun(schedules: Schedule[], sunrise?: string | null, sunset?: string | null): NextRun | null {
  const now = new Date();
  const nowMinutes = now.getHours() * 60 + now.getMinutes();
  let best: { zone: number; daysAway: number; minutes: number; time: string; date: Date } | null = null;

  for (const s of schedules) {
    if (!s.enabled) continue;
    const time = resolveScheduleTime(s, sunrise, sunset);
    const [h = 0, m = 0] = time.split(':').map(Number);
    const minutes = h * 60 + m;

    for (const name of s.days.split(',')) {
      const day = DAY_MAP[name.trim().toLowerCase()];
      if (day === undefined) continue;
      let daysAway: number = (day - now.getDay() + 7) % 7;
      if (daysAway === 0 && minutes <= nowMinutes) daysAway = 7;
      if (best && (daysAway > best.daysAway || (daysAway === best.daysAway && minutes >= best.minutes))) continue;
      const date: Date = new Date(now.getFullYear(), now.getMonth(), now.getDate() + daysAway, h, m);
      // The expiry date is the last day it runs.
      if (s.expiresAt && date > new Date(`${s.expiresAt}T23:59:59`)) continue;
      best = { zone: s.zone, daysAway, minutes, time, date };
    }
  }

  if (!best) return null;
  return {
    zone: best.zone,
    day: best.daysAway === 0 ? 'Today' : best.daysAway === 1 ? 'Tomorrow' : formatWeekday(best.date),
    time: formatClock(best.time),
  };
}
