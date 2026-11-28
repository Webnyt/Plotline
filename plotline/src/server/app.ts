import express from 'express';
import {
  requireAuth,
  optionalAuth,
  type AuthRequest,
} from '../middleware/auth.ts';
import {
  getUserGraphData,
  upsertUserEdge,
  createUserCustomList,
  toggleItemInUserCustomList,
  getCommunityAsksWithDetails,
  createCommunityAskRecord,
  addSuggestionToAskRecord,
  setSuggestionVote,
  addCommentToAskRecord,
  markUserOnboarded,
  getTrendingWatchCounts,
} from '../db/queries.ts';

const VALID_ID_REGEX = /^[a-zA-Z0-9_-]{1,128}$/;
const VALID_STATUSES = new Set([
  'None',
  'Want to Watch/Read',
  'In Progress',
  'Completed',
]);

/** Builds the Express app with all /api routes (no static files, no listen). */
export function createApp() {
  const app = express();
  app.disable('x-powered-by');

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

      const { status, isLiked, rating, review, watchProgress, watchSecondsDelta, skipped } =
        req.body ?? {};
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

      if (
        watchProgress !== undefined &&
        (!Number.isInteger(watchProgress) || watchProgress < 0 || watchProgress > 100)
      ) {
        return res.status(400).json({ error: 'watchProgress must be an integer from 0 to 100' });
      }
      if (
        watchSecondsDelta !== undefined &&
        (!Number.isInteger(watchSecondsDelta) || watchSecondsDelta < 0 || watchSecondsDelta > 6 * 3600)
      ) {
        return res.status(400).json({ error: 'watchSecondsDelta must be 0 to 21600' });
      }
      if (skipped !== undefined && typeof skipped !== 'boolean') {
        return res.status(400).json({ error: 'Invalid skipped flag' });
      }

      const saved = await upsertUserEdge(req.dbUser!.id, itemId, {
        status,
        isLiked,
        rating,
        review,
        watchProgress,
        watchSecondsDelta,
        skipped,
      });
      res.json({ edge: saved });
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : 'Failed to save interaction';
      res.status(500).json({ error: msg });
    }
  });

  // Trending: most-watched titles across all users this week (public).
  app.get('/api/trending', async (_req, res) => {
    try {
      const trending = await getTrendingWatchCounts(7, 20);
      res.set('Cache-Control', 'public, max-age=60');
      res.json({ trending });
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : 'Failed to load trending';
      res.status(500).json({ error: msg });
    }
  });

  // New-user starter picks finished (watched some, skipped some, or dismissed).
  app.post('/api/me/onboarding', requireAuth, async (req: AuthRequest, res) => {
    try {
      const user = await markUserOnboarded(req.dbUser!.id);
      res.json({ user });
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : 'Failed to save onboarding';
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
  app.get('/api/asks', optionalAuth, async (req: AuthRequest, res) => {
    try {
      const asks = await getCommunityAsksWithDetails(req.dbUser?.id);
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
        typeof req.body?.mediaFocus === 'string' && req.body.mediaFocus.length <= 40
          ? req.body.mediaFocus
          : 'All';
      const moodTags = Array.isArray(req.body?.moodTags)
        ? req.body.moodTags
            .filter((m: unknown): m is string => typeof m === 'string' && m.length <= 40)
            .slice(0, 6)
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

      if (!created) {
        return res.status(409).json({ error: 'An ask with this id already exists' });
      }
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
        const clientAskId = String(req.params.clientAskId || '');
        const suggestionId = Number(req.params.suggestionId);
        const upvote = req.body?.delta !== -1;
        if (
          !VALID_ID_REGEX.test(clientAskId) ||
          !Number.isInteger(suggestionId) ||
          suggestionId <= 0
        ) {
          return res.status(400).json({ error: 'Invalid ask or suggestion identifier' });
        }

        const updated = await setSuggestionVote(
          req.dbUser!.id,
          clientAskId,
          suggestionId,
          upvote
        );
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

  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'Not found' });
  });

  return app;
}
