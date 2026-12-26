import { execSync } from 'node:child_process';
import os from 'node:os';
import type { FastifyInstance } from 'fastify';
import type { ZoneManager } from '../../zones/manager.js';
import type { GpioController } from '../../gpio/controller.js';
import { IS_PRODUCTION } from '../../config.js';
import { applyTimezone, getTimezone, isValidTimezone } from '../../lib/timezone.js';
import * as db from '../../db/queries.js';
import { getMatterStatus } from '../../matter/status.js';
import type { SystemStatus } from '../../types.js';

export function registerSystemRoutes(
  app: FastifyInstance,
  zoneManager: ZoneManager,
  gpio: GpioController,
): void {

  // GET /api/system/status — full system overview
  app.get('/api/system/status', async (): Promise<SystemStatus> => {
    const rainDelay = zoneManager.getRainDelayInfo();
    return {
      online: true,
      masterValve: zoneManager.isMasterValveOpen() ? 'open' : 'closed',
      pressurePsi: 42.8 + Math.random() * 20, // TODO: real pressure sensor
      flowGpm: gpio.getFlowGpm(),
      dailyTotalGallons: await db.getDailyVolume(),
      cpuTempC: getCpuTemp(),
      memoryUsagePercent: getMemoryUsage(),
      uptimeSeconds: Math.round(process.uptime()),
      rainDelayActive: rainDelay.active,
      rainDelayUntil: rainDelay.until,
      activeZones: zoneManager.getRunningZones().length,
      timezone: getTimezone(),
    };
  });

  // GET /api/system/settings — all settings
  app.get('/api/system/settings', async () => {
    return await db.getAllSettings();
  });

  // PUT /api/system/settings — update settings
  app.put<{ Body: Record<string, string> }>('/api/system/settings', async (req, reply) => {
    if (!req.body || typeof req.body !== 'object') {
      return reply.status(400).send({ error: 'Request body is required' });
    }
    const { timezone } = req.body;
    if (timezone !== undefined && !isValidTimezone(timezone)) {
      return reply.status(400).send({ error: 'timezone must be an IANA name such as "America/Toronto"' });
    }
    const updates: [string, string][] = Object.entries(req.body);
    const settings = await db.setSettingsAndReadAll(updates);
    if (timezone !== undefined) applyTimezone(timezone);
    return settings;
  });

  // GET /api/system/alerts — active alerts
  app.get<{ Querystring: { all?: string } }>('/api/system/alerts', async (req) => {
    return await db.getAlerts(req.query.all === 'true');
  });

  // POST /api/system/alerts/:id/dismiss — dismiss alert
  app.post<{ Params: { id: string } }>('/api/system/alerts/:id/dismiss', async (req) => {
    await db.dismissAlert(parseInt(req.params.id, 10));
    return { success: true };
  });

  // POST /api/system/alerts/clear — clear non-critical dismissed alerts
  app.post('/api/system/alerts/clear', async () => {
    await db.clearNonCriticalAlerts();
    return { success: true };
  });

  // POST /api/system/master-valve — toggle master valve
  app.post<{ Body: { state: 'open' | 'closed' } }>('/api/system/master-valve', async (req, reply) => {
    if (req.body.state === 'open') {
      zoneManager.openMasterValve();
      return { masterValve: 'open' };
    } else if (req.body.state === 'closed') {
      const stopping = zoneManager.stopAll(); // close all zones first
      zoneManager.closeMasterValve();
      await stopping;
      return { masterValve: 'closed' };
    }
    return reply.status(400).send({ error: 'state must be "open" or "closed"' });
  });

  // POST /api/system/rain-delay — set/clear rain delay
  app.post<{ Body: { hours?: number; clear?: boolean } }>('/api/system/rain-delay', async (req) => {
    if (req.body.clear) {
      zoneManager.clearRainDelay();
    } else {
      await zoneManager.setRainDelay(req.body.hours ?? 24);
    }
    return zoneManager.getRainDelayInfo();
  });

  // GET /api/system/config — system configuration
  app.get('/api/system/config', async () => {
    const config = await db.getSystemConfig();
    const assignments = await db.getGpioAssignments();
    return { config, assignments };
  });

  // GET /api/matter/status — Matter smart home integration status
  app.get('/api/matter/status', async () => {
    return getMatterStatus();
  });

  // POST /api/system/force-shutdown — emergency kill all
  app.post('/api/system/force-shutdown', async () => {
    const stopping = zoneManager.stopAll();
    zoneManager.closeMasterValve();
    await stopping;
    await db.createAlert('critical', 'Force Shutdown',
      'All zones stopped and master valve closed via force shutdown.');
    return { success: true, message: 'All zones stopped, master valve closed' };
  });
}

function getCpuTemp(): number | null {
  if (!IS_PRODUCTION) return 42 + Math.random() * 5; // mock
  try {
    const raw = execSync('cat /sys/class/thermal/thermal_zone0/temp', { encoding: 'utf8' });
    return Math.round(parseInt(raw, 10) / 100) / 10;
  } catch {
    return null;
  }
}

function getMemoryUsage(): number | null {
  try {
    const total = os.totalmem();
    const free = os.freemem();
    return Math.round(((total - free) / total) * 100);
  } catch {
    return null;
  }
}
