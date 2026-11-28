// Vercel serverless entry point. vercel.json routes every /api/* request here.
import { createApp } from '../src/server/app.ts';

export default createApp();
