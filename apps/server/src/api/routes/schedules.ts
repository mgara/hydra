import type { FastifyInstance } from 'fastify';
import type { ScheduleInput } from '../../types.js';
import type { ZoneManager } from '../../zones/manager.js';
import { normalizeExpiry } from '../../lib/expiry.js';
import * as db from '../../db/queries.js';

const VALID_DAYS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];
const VALID_START_MODES = ['fixed', 'sunrise', 'sunset'];
const INVALID_EXPIRY = 'expiresAt must be a date in YYYY-MM-DD format';

const hasBadExpiry = (input: Partial<ScheduleInput>) =>
  input.expiresAt != null && normalizeExpiry(input.expiresAt) === null;

function validateSchedule(
  input: ScheduleInput | null | undefined,
  zoneManager: ZoneManager,
): { schedule: ScheduleInput } | { error: string } {
  if (!input || typeof input !== 'object') return { error: 'schedule is required' };
  const { zone, name, startTime, startMode, startOffset, durationMinutes, days } = input;

  if (!zone || !zoneManager.isValidZone(zone)) {
    return { error: `Invalid zone (1-${zoneManager.getZoneCount()})` };
  }
  const mode = startMode ?? 'fixed';
  if (!VALID_START_MODES.includes(mode)) {
    return { error: `startMode must be one of: ${VALID_START_MODES.join(', ')}` };
  }
  if (mode === 'fixed' && (!startTime || !/^\d{2}:\d{2}$/.test(startTime))) {
    return { error: 'startTime must be HH:MM format' };
  }
  if (startOffset !== undefined && (startOffset < -120 || startOffset > 120)) {
    return { error: 'startOffset must be between -120 and 120 minutes' };
  }
  if (!durationMinutes || durationMinutes < 1 || durationMinutes > 120) {
    return { error: 'durationMinutes must be 1-120' };
  }
  if (!days || typeof days !== 'string') {
    return { error: 'days is required (e.g., "mon,wed,fri")' };
  }
  const dayList = days.split(',').map(d => d.trim().toLowerCase());
  if (!dayList.every(d => VALID_DAYS.includes(d))) {
    return { error: `Invalid days. Use: ${VALID_DAYS.join(',')}` };
  }
  if (hasBadExpiry(input)) return { error: INVALID_EXPIRY };

  return {
    schedule: {
      ...input,
      name: name || `Schedule ${zone}`,
      startTime: startTime || '00:00',
      startMode: mode,
      startOffset: startOffset ?? 0,
      days: dayList.join(','),
    },
  };
}

export function registerScheduleRoutes(app: FastifyInstance, zoneManager: ZoneManager): void {

  // GET /api/schedules — list all schedules
  app.get<{ Querystring: { zone?: string } }>('/api/schedules', async (req) => {
    const zone = req.query.zone ? parseInt(req.query.zone, 10) : undefined;
    return await db.getSchedules(zone);
  });

  // GET /api/schedules/:id — single schedule
  app.get<{ Params: { id: string } }>('/api/schedules/:id', async (req, reply) => {
    const schedule = await db.getScheduleById(parseInt(req.params.id, 10));
    if (!schedule) return reply.status(404).send({ error: 'Schedule not found' });
    return schedule;
  });

  // POST /api/schedules — create new schedule
  app.post<{ Body: ScheduleInput }>('/api/schedules', async (req, reply) => {
    const result = validateSchedule(req.body, zoneManager);
    if ('error' in result) return reply.status(400).send({ error: result.error });

    const id = await db.createSchedule(result.schedule);
    return reply.status(201).send(await db.getScheduleById(id));
  });

  // PUT /api/schedules — replace every schedule (cloud restore).
  // All-or-nothing: nothing is deleted unless every incoming schedule is valid and saved.
  app.put<{ Body: { schedules: ScheduleInput[] } }>('/api/schedules', async (req, reply) => {
    const incoming = req.body?.schedules;
    if (!Array.isArray(incoming)) {
      return reply.status(400).send({ error: 'schedules must be an array' });
    }
    const valid: ScheduleInput[] = [];
    for (const [i, input] of incoming.entries()) {
      const result = validateSchedule(input, zoneManager);
      if ('error' in result) {
        return reply.status(400).send({ error: `Schedule ${i + 1}: ${result.error}` });
      }
      valid.push(result.schedule);
    }
    await db.replaceSchedules(valid);
    return await db.getSchedules();
  });

  // PUT /api/schedules/:id — update schedule
  app.put<{ Params: { id: string }; Body: Partial<ScheduleInput> }>(
    '/api/schedules/:id',
    async (req, reply) => {
      const id = parseInt(req.params.id, 10);
      const existing = await db.getScheduleById(id);
      if (!existing) return reply.status(404).send({ error: 'Schedule not found' });

      if (hasBadExpiry(req.body)) return reply.status(400).send({ error: INVALID_EXPIRY });

      if (req.body.days) {
        const dayList = req.body.days.split(',').map(d => d.trim().toLowerCase());
        if (!dayList.every(d => VALID_DAYS.includes(d))) {
          return reply.status(400).send({ error: `Invalid days. Use: ${VALID_DAYS.join(',')}` });
        }
        req.body.days = dayList.join(',');
      }

      await db.updateSchedule(id, req.body);
  
      return await db.getScheduleById(id);
    }
  );

  // DELETE /api/schedules/:id — delete schedule
  app.delete<{ Params: { id: string } }>('/api/schedules/:id', async (req, reply) => {
    const id = parseInt(req.params.id, 10);
    const existing = await db.getScheduleById(id);
    if (!existing) return reply.status(404).send({ error: 'Schedule not found' });

    await db.deleteSchedule(id);
    return { success: true };
  });
}
