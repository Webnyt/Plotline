// Shared Postgres connection settings for the app (src/db/index.ts) and
// drizzle-kit (src/db/drizzle.config.ts).

export interface PgConnection {
  host: string;
  port: number;
  user: string;
  password: string;
  database: string;
  ssl: false | { rejectUnauthorized: boolean };
}

/** Runtime URL: pooled connection, set by Vercel's Supabase / Neon integrations. */
export function runtimeDatabaseUrl(): string | undefined {
  return process.env.DATABASE_URL || process.env.POSTGRES_URL || undefined;
}

/** Migration URL: direct (non-pooled) connection, needed for schema changes. */
export function migrationDatabaseUrl(): string | undefined {
  return (
    process.env.DATABASE_URL_UNPOOLED ||
    process.env.POSTGRES_URL_NON_POOLING ||
    process.env.DATABASE_URL ||
    process.env.POSTGRES_URL ||
    undefined
  );
}

/**
 * Parses a postgres:// URL into explicit settings.
 *
 * SSL: `sslmode=disable` (or none on localhost) turns SSL off. Otherwise SSL is on,
 * and the certificate is verified unless `sslmode=no-verify` is given or the host is
 * Supabase, whose poolers use Supabase's own certificate authority that recent `pg`
 * versions reject by default. Set PG_SSL_REJECT_UNAUTHORIZED=true to force verification.
 */
export function parseDatabaseUrl(url: string): PgConnection {
  const u = new URL(url);
  const sslmode = u.searchParams.get('sslmode');
  const isLocal = ['localhost', '127.0.0.1', '::1'].includes(u.hostname);
  const isSupabase = /\.supabase\.(co|com)$/.test(u.hostname);

  let ssl: PgConnection['ssl'];
  if (sslmode === 'disable' || (isLocal && !sslmode)) {
    ssl = false;
  } else {
    const forceVerify = process.env.PG_SSL_REJECT_UNAUTHORIZED === 'true';
    const verify = forceVerify || !(sslmode === 'no-verify' || isSupabase);
    ssl = { rejectUnauthorized: verify };
  }

  return {
    host: u.hostname,
    port: u.port ? Number(u.port) : 5432,
    user: decodeURIComponent(u.username),
    password: decodeURIComponent(u.password),
    database: decodeURIComponent(u.pathname.replace(/^\//, '')) || 'postgres',
    ssl,
  };
}
