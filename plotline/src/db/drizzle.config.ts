import { defineConfig } from 'drizzle-kit';
import * as dotenv from 'dotenv';
import { migrationDatabaseUrl, parseDatabaseUrl } from './connection.ts';

dotenv.config();

// Schema changes need a user that owns the tables.
// Hosted (Supabase / Neon via Vercel): POSTGRES_URL_NON_POOLING / DATABASE_URL etc.
// Local / Cloud SQL: set SQL_HOST, SQL_DB_NAME, SQL_ADMIN_USER, SQL_ADMIN_PASSWORD.
const url = migrationDatabaseUrl();

function hostCredentials() {
  const host = process.env.SQL_HOST;
  const database = process.env.SQL_DB_NAME;
  const user = process.env.SQL_ADMIN_USER;
  const password = process.env.SQL_ADMIN_PASSWORD;
  if (!host || !database || !user || !password) {
    throw new Error(
      'Set DATABASE_URL, or SQL_HOST, SQL_DB_NAME, SQL_ADMIN_USER and SQL_ADMIN_PASSWORD.'
    );
  }
  return { host, database, user, password, ssl: false as const };
}

export default defineConfig({
  schema: './src/db/schema.ts',
  out: './drizzle',
  dialect: 'postgresql',
  schemaFilter: ['public'],
  dbCredentials: url ? parseDatabaseUrl(url) : hostCredentials(),
  verbose: true,
});
