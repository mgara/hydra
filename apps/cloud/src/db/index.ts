import postgres, { type Sql } from 'postgres';
import { initSchema } from './schema.js';

let db: Sql;

export async function initDb(): Promise<void> {
  const url = process.env.DB_URL;
  if (!url) throw new Error('DB_URL env var is required (postgres connection string)');
  // DB_SSL overrides the NODE_ENV default so a non-SSL Postgres (e.g. a local
  // docker-compose container) can be used in production mode.
  const sslEnv = process.env.DB_SSL;
  const ssl = sslEnv !== undefined
    ? (sslEnv === 'require' ? 'require' : sslEnv === 'true')
    : process.env.NODE_ENV === 'production' ? 'require' : false;
  // Set DB_PREPARE=false when connecting through a transaction-mode pooler
  // (e.g. Supabase pgbouncer on port 6543), which doesn't support prepared statements.
  const prepare = process.env.DB_PREPARE !== 'false';
  db = postgres(url, { ssl, prepare });
  await initSchema(db);
}

export function getDb(): Sql {
  if (!db) throw new Error('DB not initialised — call initDb() first');
  return db;
}

/**
 * Periodically run a trivial query so a free-tier database (e.g. Supabase)
 * doesn't get paused for inactivity. Interval is DB_KEEPALIVE_MINUTES (default
 * 30); set to 0 to disable. Returns a stop function.
 */
export function startKeepAlive(): () => void {
  const minutes = Number(process.env.DB_KEEPALIVE_MINUTES ?? 30);
  if (!minutes || minutes <= 0) return () => {};

  const timer = setInterval(async () => {
    try {
      await getDb()`SELECT 1`;
    } catch (err) {
      console.error('[db] keepalive ping failed:', err);
    }
  }, minutes * 60_000);
  timer.unref(); // don't keep the process alive just for this
  console.log(`[db] keepalive enabled — pinging every ${minutes}m`);
  return () => clearInterval(timer);
}
