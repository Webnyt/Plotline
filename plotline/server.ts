import 'dotenv/config';
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { requireAuth, type AuthRequest } from './src/middleware/auth.ts';
import {
  getUserGraphData,
  upsertUserEdge,
  createUserCustomList,
  toggleItemInUserCustomList,
  getCommunityAsksWithDetails,
  createCommunityAskRecord,
  addSuggestionToAskRecord,
  incrementSuggestionUpvote,
  addCommentToAskRecord,
} from './src/db/queries.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const VALID_ID_REGEX = /^[a-zA-Z0-9_-]{1,128}$/;
const VALID_STATUSES = new Set([
  'None',
  'Want to Watch/Read',
  'In Progress',
  'Completed',
]);

async function startServer() {
  const app = express();
  const PORT = Number(process.env.PORT) || 3000;

  app.use(express.json({ limit: '64kb' }));

  // Authenticated user graph state (Cloud SQL PostgreSQL)
  app.get('/api/me', requireAuth, async (req: AuthRequest, res) => {
    try {
      const dbUser = req.dbUser!;
      const data = await getUserGraphData(dbUser.id);
      res.json({
        user: dbUser,
        edges: data.edges,
        customLists: data.lists,
      });
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : 'Failed to load profile';
      res.status(500).json({ error: msg });
    }
  });

  app.put('/api/me/edges/:itemId', requireAuth, async (req: AuthRequest, res) => {
    try {
      const itemId = String(req.params.itemId || '');
      if (!VALID_ID_REGEX.test(itemId)) {
        return res.status(400).json({ error: 'Invalid itemId' });
      }

      const { status, isLiked, rating, review } = req.body ?? {};
      if (status !== undefined && (typeof status !== 'string' || !VALID_STATUSES.has(status))) {
        return res.status(400).json({ error: 'Invalid item status' });
      }
      if (isLiked !== undefined && typeof isLiked !== 'boolean') {
        return res.status(400).json({ error: 'Invalid isLiked flag' });
      }
      if (
        rating !== undefined &&
        rating !== null &&
        (!Number.isInteger(rating) || rating < 1 || rating > 5)
      ) {
        return res.status(400).json({ error: 'Rating must be an integer between 1 and 5' });
      }
      if (review !== undefined && review !== null && (typeof review !== 'string' || review.length > 500)) {
        return res.status(400).json({ error: 'Review must be at most 500 characters' });
      }

      const saved = await upsertUserEdge(req.dbUser!.id, itemId, {
        status,
        isLiked,
        rating,
        review,
      });
      res.json({ edge: saved });
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : 'Failed to save interaction';
      res.status(500).json({ error: msg });
    }
  });

  app.post('/api/me/lists', requireAuth, async (req: AuthRequest, res) => {
    try {
      const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
      const description =
        typeof req.body?.description === 'string' ? req.body.description.trim() : '';

      if (!name || name.length > 80) {
        return res.status(400).json({ error: 'List name must be 1 to 80 characters' });
      }
      if (description.length > 240) {
        return res.status(400).json({ error: 'Description must be at most 240 characters' });
      }

      const created = await createUserCustomList(req.dbUser!.id, name, description);
      res.status(201).json({ list: created });
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : 'Failed to create list';
      res.status(500).json({ error: msg });
    }
  });

  app.post('/api/me/lists/:listId/toggle', requireAuth, async (req: AuthRequest, res) => {
    try {
      const listId = Number(req.params.listId);
      const itemId = typeof req.body?.itemId === 'string' ? req.body.itemId : '';
      if (!Number.isInteger(listId) || listId <= 0 || !VALID_ID_REGEX.test(itemId)) {
        return res.status(400).json({ error: 'Invalid listId or itemId' });
      }

      const updated = await toggleItemInUserCustomList(req.dbUser!.id, listId, itemId);
      if (!updated) {
        return res.status(404).json({ error: 'List not found' });
      }
      res.json({ list: updated });
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : 'Failed to update list';
      res.status(500).json({ error: msg });
    }
  });

  // Community Asks (Cloud SQL PostgreSQL)
  app.get('/api/asks', async (_req, res) => {
    try {
      const asks = await getCommunityAsksWithDetails();
      res.json({ asks });
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : 'Failed to load asks';
      res.status(500).json({ error: msg });
    }
  });

  app.post('/api/asks', requireAuth, async (req: AuthRequest, res) => {
    try {
      const question = typeof req.body?.question === 'string' ? req.body.question.trim() : '';
      const mediaFocus =
        typeof req.body?.mediaFocus === 'string' ? req.body.mediaFocus : 'All';
      const moodTags = Array.isArray(req.body?.moodTags)
        ? req.body.moodTags.filter((m: unknown): m is string => typeof m === 'string').slice(0, 6)
        : [];
      const clientAskId =
        typeof req.body?.clientAskId === 'string' && VALID_ID_REGEX.test(req.body.clientAskId)
          ? req.body.clientAskId
          : `ask_${Date.now()}`;

      if (!question || question.length > 400) {
        return res.status(400).json({ error: 'Question must be 1 to 400 characters' });
      }

      const name = req.dbUser!.displayName;
      const initials = name
        .split(/\s+/)
        .map((p) => p[0]?.toUpperCase() || '')
        .join('')
        .slice(0, 2) || 'PL';
      const handle = '@' + name.toLowerCase().replace(/[^a-z0-9]/g, '_').slice(0, 18);

      const created = await createCommunityAskRecord({
        clientAskId,
        authorUid: req.dbUser!.uid,
        authorName: name,
        authorHandle: handle,
        authorInitials: initials,
        question,
        mediaFocus,
        moodTags,
      });

      res.status(201).json({ ask: created });
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : 'Failed to create ask';
      res.status(500).json({ error: msg });
    }
  });

  app.post('/api/asks/:clientAskId/suggestions', requireAuth, async (req: AuthRequest, res) => {
    try {
      const clientAskId = String(req.params.clientAskId || '');
      const itemId = typeof req.body?.itemId === 'string' ? req.body.itemId : '';
      const isMuse = Boolean(req.body?.isMuse);
      const museReason =
        typeof req.body?.museReason === 'string' ? req.body.museReason.slice(0, 300) : undefined;
      const commentText =
        typeof req.body?.commentText === 'string' ? req.body.commentText.slice(0, 300) : '';

      if (!VALID_ID_REGEX.test(clientAskId) || !VALID_ID_REGEX.test(itemId)) {
        return res.status(400).json({ error: 'Invalid ask or item identifier' });
      }

      const created = await addSuggestionToAskRecord(clientAskId, {
        itemId,
        suggestedBy: isMuse ? 'Muse' : req.dbUser!.displayName,
        suggestedByUid: req.dbUser!.uid,
        isMuse,
        museReason,
        commentText,
      });

      if (!created) {
        return res.status(404).json({ error: 'Ask not found' });
      }

      res.status(201).json({ suggestion: created });
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : 'Failed to add suggestion';
      res.status(500).json({ error: msg });
    }
  });

  app.post(
    '/api/asks/:clientAskId/suggestions/:suggestionId/upvote',
    requireAuth,
    async (req: AuthRequest, res) => {
      try {
        const suggestionId = Number(req.params.suggestionId);
        const delta = req.body?.delta === -1 ? -1 : 1;
        if (!Number.isInteger(suggestionId) || suggestionId <= 0) {
          return res.status(400).json({ error: 'Invalid suggestionId' });
        }

        const updated = await incrementSuggestionUpvote(suggestionId, delta);
        if (!updated) {
          return res.status(404).json({ error: 'Suggestion not found' });
        }

        res.json({ suggestion: updated });
      } catch (error: unknown) {
        const msg = error instanceof Error ? error.message : 'Failed to update upvote';
        res.status(500).json({ error: msg });
      }
    }
  );

  app.post('/api/asks/:clientAskId/comments', requireAuth, async (req: AuthRequest, res) => {
    try {
      const clientAskId = String(req.params.clientAskId || '');
      const text = typeof req.body?.text === 'string' ? req.body.text.trim() : '';
      if (!VALID_ID_REGEX.test(clientAskId) || !text || text.length > 400) {
        return res.status(400).json({ error: 'Invalid comment payload' });
      }

      const name = req.dbUser!.displayName;
      const initials =
        name
          .split(/\s+/)
          .map((p) => p[0]?.toUpperCase() || '')
          .join('')
          .slice(0, 2) || 'PL';

      const created = await addCommentToAskRecord(clientAskId, {
        authorUid: req.dbUser!.uid,
        authorName: name,
        authorInitials: initials,
        text,
      });

      if (!created) {
        return res.status(404).json({ error: 'Ask not found' });
      }

      res.status(201).json({ comment: created });
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : 'Failed to post comment';
      res.status(500).json({ error: msg });
    }
  });

  // Vite dev middleware vs production static assets
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Plotline server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
