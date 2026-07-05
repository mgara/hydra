import postgres from 'postgres';
import { initSchema } from './schema.js';
let db;
export async function initDb() {
    const url = process.env.DB_URL;
    if (!url)
        throw new Error('DB_URL env var is required (postgres connection string)');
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
export function getDb() {
    if (!db)
        throw new Error('DB not initialised — call initDb() first');
    return db;
}
//# sourceMappingURL=index.js.map