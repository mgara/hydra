import type { FastifyInstance } from 'fastify';
import { getDb } from '../../db/index.js';

const startedAt = Date.now();

export async function registerStatusRoutes(app: FastifyInstance): Promise<void> {
  app.get('/api/status', async (_req, reply) => {
    let dbOk = false;
    try {
      await getDb()`SELECT 1`;
      dbOk = true;
    } catch (err) {
      app.log.error({ err }, 'status: db check failed');
    }

    const body = {
      status: dbOk ? 'ok' : 'degraded',
      db: dbOk ? 'up' : 'down',
      uptimeSeconds: Math.floor((Date.now() - startedAt) / 1000),
      version: process.env.npm_package_version ?? '3.0.0',
      timestamp: new Date().toISOString(),
    };

    return reply.status(dbOk ? 200 : 503).send(body);
  });
}
