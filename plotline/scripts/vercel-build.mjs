// Vercel build: apply database migrations (if a database is configured), then build the frontend.
import { execSync } from 'node:child_process';

const run = (cmd) => execSync(cmd, { stdio: 'inherit' });

const hasDb =
  process.env.DATABASE_URL_UNPOOLED ||
  process.env.POSTGRES_URL_NON_POOLING ||
  process.env.DATABASE_URL ||
  process.env.POSTGRES_URL;

if (hasDb) {
  console.log('Applying database migrations...');
  run('npx drizzle-kit migrate --config src/db/drizzle.config.ts');
} else {
  console.warn(
    'WARNING: No DATABASE_URL set. Skipping migrations; the API will fail until a database is connected.'
  );
}

run('npx vite build');
