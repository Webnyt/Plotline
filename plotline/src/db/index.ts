import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool, type PoolConfig } from 'pg';
import * as schema from './schema.ts';
import { parseDatabaseUrl, runtimeDatabaseUrl } from './connection.ts';

declare global {
  var _postgresPool: Pool | undefined;
}

/**
 * Connection settings, in order of preference:
 * 1. DATABASE_URL (or POSTGRES_URL), as set by Vercel's Supabase / Neon integrations.
 *    See connection.ts for how SSL is chosen.
 * 2. SQL_HOST / SQL_DB_NAME / SQL_USER / SQL_PASSWORD (local or Cloud SQL).
 */
function poolConfig(): PoolConfig {
  const isServerless = Boolean(process.env.VERCEL);
  const common: PoolConfig = {
    // Serverless functions each hold their own pool, so keep it small there.
    max: isServerless ? 3 : 10,
    idleTimeoutMillis: isServerless ? 10_000 : 30_000,
    connectionTimeoutMillis: 15_000,
  };

  const url = runtimeDatabaseUrl();
  if (url) {
    return { ...common, ...parseDatabaseUrl(url) };
  }

  return {
    ...common,
    host: process.env.SQL_HOST,
    user: process.env.SQL_USER,
    password: process.env.SQL_PASSWORD,
    database: process.env.SQL_DB_NAME,
  };
}

export const createPool = () => {
  if (!global._postgresPool) {
    global._postgresPool = new Pool(poolConfig());
    global._postgresPool.on('error', (err) => {
      console.error('Unexpected error on idle SQL pool client:', err);
    });
  }
  return global._postgresPool;
};

const pool = createPool();
export const db = drizzle(pool, { schema });
