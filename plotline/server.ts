// Local server: `npm run dev` (Vite dev middleware) or `npm start` (serves dist/).
// On Vercel this file is not used; the API runs from api/index.ts instead.
import 'dotenv/config';
import express from 'express';
import path from 'path';
import { createApp } from './src/server/app.ts';
import { DEV_AUTH_ENABLED } from './src/middleware/auth.ts';

async function startServer() {
  const app = createApp();
  const PORT = Number(process.env.PORT) || 3000;

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(import.meta.dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Plotline server listening on http://0.0.0.0:${PORT}`);
    if (DEV_AUTH_ENABLED) {
      console.warn('DEV_AUTH_BYPASS is on: "Bearer dev:<uid>" tokens are accepted (dev only).');
    }
  });
}

startServer();
