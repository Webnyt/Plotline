# Plotline

Cross-media discovery app (TV, movies, books, podcasts) built with React, Vite, Express, PostgreSQL (Drizzle ORM) and Google sign-in via Firebase Auth. Hosted on Vercel.

View in AI Studio: https://ai.studio/apps/0fae7a5d-2fba-487c-8037-63e6a4236b0e

## What you need

- Node.js 22.18 or newer (the server runs TypeScript directly)
- PostgreSQL 14 or newer
- The Firebase project in `firebase-applet-config.json`, for Google sign-in

No Gemini API key is needed: the recommendation features run locally in `src/core/`.

## Run locally

### 1. Install dependencies

```bash
npm install      # or: bun install
```

### 2. Create the database

Connect as a Postgres superuser (e.g. `sudo -u postgres psql`) and run:

```sql
CREATE ROLE plotline_admin LOGIN PASSWORD 'plotline_admin_dev';
CREATE ROLE plotline_app   LOGIN PASSWORD 'plotline_app_dev';
CREATE DATABASE plotline OWNER plotline_admin;
\c plotline
GRANT CONNECT ON DATABASE plotline TO plotline_app;
GRANT USAGE ON SCHEMA public TO plotline_app;
ALTER DEFAULT PRIVILEGES FOR ROLE plotline_admin IN SCHEMA public
  GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO plotline_app;
ALTER DEFAULT PRIVILEGES FOR ROLE plotline_admin IN SCHEMA public
  GRANT USAGE, SELECT ON SEQUENCES TO plotline_app;
```

### 3. Configure

```bash
cp .env.example .env
```

The defaults match step 2. To test signed-in features without Firebase, set `DEV_AUTH_BYPASS=true` (see below).

### 4. Create the tables

```bash
npm run db:push
```

Run this again whenever `src/db/schema.ts` changes. The community Asks are seeded automatically on first load.

### 5. Start

```bash
npm run dev
```

Open http://localhost:3000.

## Deploy to Vercel (with Supabase Postgres)

How it runs on Vercel: the React app is served as static files, and every `/api/*` request goes to one serverless function (`api/index.ts`) that runs the same Express routes as the local server. Each build applies any new database migrations from `drizzle/` before building the frontend (`scripts/vercel-build.mjs`).

1. **Get the code into the Vercel project `plotline`.** Either:
   - **GitHub (recommended, auto-deploys on every push):** create a new GitHub repo, upload this folder's contents, then in Vercel open *plotline → Settings → Git → Connect Git Repository* and pick the repo.
   - **Vercel CLI, from this folder on your computer:** `npx vercel link` (choose the existing `plotline` project), then `npx vercel --prod`.
2. **Connect the database.** In Vercel, open *plotline → Storage → Connect Database → Supabase* and create a new database (or connect an existing one). This adds `POSTGRES_URL` and `POSTGRES_URL_NON_POOLING` to the project automatically.
3. **Redeploy** (*Deployments → ⋯ → Redeploy*). The build log should show `migrations applied successfully!`.
4. **Allow Google sign-in on your Vercel domain.** In the [Firebase console](https://console.firebase.google.com/) for project `plotline-8b161`: *Authentication → Settings → Authorized domains → Add domain* → `plotline-six-delta.vercel.app` (and any custom domain). Without this, "Sign in with Google" fails with `auth/unauthorized-domain`.

No other environment variables are needed: the server only needs the Firebase project ID (from `firebase-applet-config.json`) to verify Google sign-in tokens. Never set `DEV_AUTH_BYPASS` on Vercel (it is ignored there anyway).

## Scripts

| Script | What it does |
| --- | --- |
| `npm run dev` | Dev server with Vite hot reload |
| `npm run build` | Production build into `dist/` |
| `npm start` | Production server (serves `dist/`, sets `NODE_ENV=production`) |
| `npm run lint` | Type check |
| `npm run db:push` | Sync the database tables to `src/db/schema.ts` |
| `npm run db:generate` | Generate a new SQL migration in `drizzle/` after changing the schema (commit it; Vercel applies it on the next deploy) |
| `npm run db:migrate` | Apply migrations in `drizzle/` to the configured database |

## Testing the API without Firebase

With `DEV_AUTH_BYPASS=true` in `.env` and the dev server running, any request can sign in as a test user:

```bash
curl -H "Authorization: Bearer dev:alice:Alice Moyo" http://localhost:3000/api/me
```

This is ignored when `NODE_ENV=production`, so it can't be used against a deployed server.

## API

All `/api/me` routes and every write need `Authorization: Bearer <Firebase ID token>`.

| Method | Path | Notes |
| --- | --- | --- |
| GET | `/api/me` | Your profile, item interactions and lists |
| PUT | `/api/me/edges/:itemId` | Save status / like / rating (1–5) / review |
| POST | `/api/me/lists` | Create a custom list |
| POST | `/api/me/lists/:listId/toggle` | Add or remove an item from your list |
| GET | `/api/asks` | Community Asks (sign-in optional; adds `upvotedByMe`) |
| POST | `/api/asks` | Create an Ask (409 if the id already exists) |
| POST | `/api/asks/:askId/suggestions` | Suggest a title |
| POST | `/api/asks/:askId/suggestions/:id/upvote` | `{ "delta": 1 }` to vote, `-1` to remove; one vote per user |
| POST | `/api/asks/:askId/comments` | Comment on an Ask |
