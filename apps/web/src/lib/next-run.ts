import type { Schedule } from './api';
import { formatTime, formatWeekday } from './locale';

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

/** One planned start of a schedule on a particular day. */
export interface PlannedRun {
  schedule: Schedule;
  /** Days from today: 0 is today */
  dayIndex: number;
  start: Date;
}

export function dayFromToday(offset: number): Date {
  const now = new Date();
  return new Date(now.getFullYear(), now.getMonth(), now.getDate() + offset);
}

/** Every planned run from today on, soonest first. Includes today's earlier runs. */
export function getRuns(schedules: Schedule[], days: number, sunrise?: string | null, sunset?: string | null): PlannedRun[] {
  const runs: PlannedRun[] = [];
  for (const schedule of schedules) {
    if (!schedule.enabled) continue;
    const weekdays = schedule.days.split(',').map(d => DAY_MAP[d.trim().toLowerCase()]);
    const [h = 0, m = 0] = resolveScheduleTime(schedule, sunrise, sunset).split(':').map(Number);

    for (let dayIndex = 0; dayIndex < days; dayIndex++) {
      const start = dayFromToday(dayIndex);
      if (!weekdays.includes(start.getDay())) continue;
      start.setHours(h, m);
      // The expiry date is the last day it runs.
      if (schedule.expiresAt && start > new Date(`${schedule.expiresAt}T23:59:59`)) continue;
      runs.push({ schedule, dayIndex, start });
    }
  }
  return runs.sort((a, b) => a.start.getTime() - b.start.getTime());
}

export function formatDay(dayIndex: number): string {
  return dayIndex === 0 ? 'Today' : dayIndex === 1 ? 'Tomorrow' : formatWeekday(dayFromToday(dayIndex));
}

/** The soonest upcoming run among these schedules, or null when none will run. */
export function getNextRun(schedules: Schedule[], sunrise?: string | null, sunset?: string | null): NextRun | null {
  const now = new Date();
  // Eight days, so a weekly run that already happened today finds its next date.
  const next = getRuns(schedules, 8, sunrise, sunset).find(r => r.start > now);
  return next ? { zone: next.schedule.zone, day: formatDay(next.dayIndex), time: formatTime(next.start) } : null;
}
