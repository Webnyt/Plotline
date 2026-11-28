import { and, desc, eq, gt, gte, sql } from 'drizzle-orm';
import { db } from './index.ts';
import {
  users,
  userEdges,
  customLists,
  communityAsks,
  askSuggestions,
  askComments,
  suggestionVotes,
} from './schema.ts';
import { INITIAL_ASKS } from '../data/asks.ts';

export async function getOrCreateUser(uid: string, email: string, displayName: string) {
  try {
    const result = await db
      .insert(users)
      .values({
        uid,
        email,
        displayName: displayName || 'Plotline Explorer',
      })
      .onConflictDoUpdate({
        target: users.uid,
        set: {
          email,
          displayName: displayName || 'Plotline Explorer',
        },
      })
      .returning();

    return result[0];
  } catch (error) {
    console.error('Database query failed in getOrCreateUser:', error);
    throw new Error('Failed to sync user profile.', { cause: error });
  }
}

export async function getUserGraphData(dbUserId: number) {
  try {
    const [edges, lists] = await Promise.all([
      db.select().from(userEdges).where(eq(userEdges.userId, dbUserId)),
      db
        .select()
        .from(customLists)
        .where(eq(customLists.userId, dbUserId))
        .orderBy(desc(customLists.createdAt)),
    ]);

    return { edges, lists };
  } catch (error) {
    console.error('Database query failed in getUserGraphData:', error);
    throw new Error('Failed to load user graph state.', { cause: error });
  }
}

export async function upsertUserEdge(
  dbUserId: number,
  itemId: string,
  updates: {
    status?: string;
    isLiked?: boolean;
    rating?: number | null;
    review?: string | null;
    watchProgress?: number;
    watchSecondsDelta?: number;
    skipped?: boolean;
  }
) {
  try {
    const existingRows = await db
      .select()
      .from(userEdges)
      .where(and(eq(userEdges.userId, dbUserId), eq(userEdges.itemId, itemId)))
      .limit(1);

    const existing = existingRows[0];
    const nextStatus = updates.status ?? existing?.status ?? 'None';
    const nextLiked = updates.isLiked ?? existing?.isLiked ?? false;
    const nextRating =
      updates.rating !== undefined ? updates.rating : (existing?.rating ?? null);
    const nextReview =
      updates.review !== undefined ? updates.review : (existing?.review ?? null);
    // Progress only ever goes up; seconds accumulate.
    const nextProgress = Math.max(existing?.watchProgress ?? 0, updates.watchProgress ?? 0);
    const nextSeconds = (existing?.watchSeconds ?? 0) + Math.max(0, updates.watchSecondsDelta ?? 0);
    const watched = updates.watchProgress !== undefined || (updates.watchSecondsDelta ?? 0) > 0;
    const nextLastWatched = watched ? new Date() : (existing?.lastWatchedAt ?? null);
    // Watching or liking something un-skips it.
    const nextSkipped =
      updates.skipped !== undefined
        ? updates.skipped
        : watched || updates.isLiked
          ? false
          : (existing?.skipped ?? false);

    const values = {
      status: nextStatus,
      isLiked: nextLiked,
      rating: nextRating,
      review: nextReview,
      watchProgress: nextProgress,
      watchSeconds: nextSeconds,
      lastWatchedAt: nextLastWatched,
      skipped: nextSkipped,
      updatedAt: new Date(),
    };

    const result = await db
      .insert(userEdges)
      .values({ userId: dbUserId, itemId, ...values })
      .onConflictDoUpdate({
        target: [userEdges.userId, userEdges.itemId],
        set: values,
      })
      .returning();

    return result[0];
  } catch (error) {
    console.error('Database query failed in upsertUserEdge:', error);
    throw new Error('Failed to save item interaction.', { cause: error });
  }
}

/** Trending: distinct users who watched each title in the last `days` days. */
export async function getTrendingWatchCounts(days = 7, limit = 20) {
  try {
    const since = new Date(Date.now() - days * 86400000);
    const rows = await db
      .select({
        itemId: userEdges.itemId,
        watchers: sql<number>`count(distinct ${userEdges.userId})::int`,
      })
      .from(userEdges)
      .where(and(gt(userEdges.watchProgress, 0), gte(userEdges.lastWatchedAt, since)))
      .groupBy(userEdges.itemId)
      .orderBy(desc(sql`count(distinct ${userEdges.userId})`))
      .limit(limit);
    return rows;
  } catch (error) {
    console.error('Database query failed in getTrendingWatchCounts:', error);
    throw new Error('Failed to load trending titles.', { cause: error });
  }
}

export async function markUserOnboarded(dbUserId: number) {
  try {
    const result = await db
      .update(users)
      .set({ onboardedAt: new Date() })
      .where(eq(users.id, dbUserId))
      .returning();
    return result[0];
  } catch (error) {
    console.error('Database query failed in markUserOnboarded:', error);
    throw new Error('Failed to save onboarding state.', { cause: error });
  }
}

export async function createUserCustomList(
  dbUserId: number,
  name: string,
  description: string
) {
  try {
    const result = await db
      .insert(customLists)
      .values({
        userId: dbUserId,
        name,
        description,
        itemIds: [],
      })
      .returning();

    return result[0];
  } catch (error) {
    console.error('Database query failed in createUserCustomList:', error);
    throw new Error('Failed to create custom list.', { cause: error });
  }
}

export async function toggleItemInUserCustomList(
  dbUserId: number,
  listId: number,
  itemId: string
) {
  try {
    const rows = await db
      .select()
      .from(customLists)
      .where(and(eq(customLists.id, listId), eq(customLists.userId, dbUserId)))
      .limit(1);

    const list = rows[0];
    if (!list) return null;

    const currentIds = Array.isArray(list.itemIds) ? list.itemIds : [];
    const exists = currentIds.includes(itemId);
    const nextIds = exists
      ? currentIds.filter((id) => id !== itemId)
      : [...currentIds, itemId].slice(0, 50);

    const updated = await db
      .update(customLists)
      .set({ itemIds: nextIds })
      .where(and(eq(customLists.id, listId), eq(customLists.userId, dbUserId)))
      .returning();

    return updated[0];
  } catch (error) {
    console.error('Database query failed in toggleItemInUserCustomList:', error);
    throw new Error('Failed to update custom list.', { cause: error });
  }
}

export async function ensureSeededCommunityAsks() {
  try {
    const existing = await db.select().from(communityAsks).limit(1);
    if (existing.length > 0) return;

    for (const ask of INITIAL_ASKS) {
      const inserted = await db
        .insert(communityAsks)
        .values({
          clientAskId: ask.id,
          authorUid: 'seed_community',
          authorName: ask.authorName,
          authorHandle: ask.authorHandle,
          authorInitials: ask.authorInitials,
          question: ask.question,
          mediaFocus: ask.mediaFocus,
          genreTags: ask.genreTags,
          moodTags: ask.moodTags,
          votes: ask.votes,
          views: ask.views,
          cardGradient: ask.cardGradient,
        })
        .onConflictDoNothing()
        .returning();

      const askRow = inserted[0];
      if (!askRow) continue;

      for (const sug of ask.suggestions) {
        await db.insert(askSuggestions).values({
          askId: askRow.id,
          itemId: sug.itemId,
          suggestedBy: sug.suggestedBy,
          suggestedByUid: 'seed_community',
          isMuse: sug.isMuse,
          museReason: sug.museReason ?? null,
          upvotes: sug.upvotes,
          commentText: sug.commentText,
        });
      }

      for (const com of ask.comments) {
        await db.insert(askComments).values({
          askId: askRow.id,
          authorUid: 'seed_community',
          authorName: com.authorName,
          authorInitials: com.authorInitials,
          text: com.text,
        });
      }
    }
  } catch (error) {
    console.error('Database query failed in ensureSeededCommunityAsks:', error);
    throw new Error('Failed to initialize community asks.', { cause: error });
  }
}

export async function getCommunityAsksWithDetails(viewerUserId?: number) {
  try {
    await ensureSeededCommunityAsks();

    const [asksRows, sugRows, comRows, myVotes] = await Promise.all([
      db.select().from(communityAsks).orderBy(desc(communityAsks.createdAt)),
      db.select().from(askSuggestions).orderBy(desc(askSuggestions.upvotes)),
      db.select().from(askComments).orderBy(askComments.createdAt),
      viewerUserId
        ? db
            .select({ suggestionId: suggestionVotes.suggestionId })
            .from(suggestionVotes)
            .where(eq(suggestionVotes.userId, viewerUserId))
        : Promise.resolve([] as { suggestionId: number }[]),
    ]);
    const votedIds = new Set(myVotes.map((v) => v.suggestionId));

    return asksRows.map((ask) => ({
      id: ask.clientAskId,
      dbId: ask.id,
      authorName: ask.authorName,
      authorHandle: ask.authorHandle,
      authorInitials: ask.authorInitials,
      question: ask.question,
      mediaFocus: ask.mediaFocus,
      genreTags: ask.genreTags,
      moodTags: ask.moodTags,
      votes: ask.votes,
      views: ask.views,
      cardGradient: ask.cardGradient,
      suggestions: sugRows
        .filter((s) => s.askId === ask.id)
        .map((s) => ({
          id: String(s.id),
          itemId: s.itemId,
          suggestedBy: s.suggestedBy,
          isMuse: s.isMuse,
          museReason: s.museReason ?? undefined,
          upvotes: s.upvotes,
          upvotedByMe: votedIds.has(s.id),
          commentText: s.commentText,
        })),
      comments: comRows
        .filter((c) => c.askId === ask.id)
        .map((c) => ({
          id: String(c.id),
          authorName: c.authorName,
          authorInitials: c.authorInitials,
          text: c.text,
          timestamp: c.createdAt.toLocaleDateString('en-US', {
            month: 'short',
            day: 'numeric',
          }),
        })),
    }));
  } catch (error) {
    console.error('Database query failed in getCommunityAsksWithDetails:', error);
    throw new Error('Failed to load community asks.', { cause: error });
  }
}

export async function createCommunityAskRecord(params: {
  clientAskId: string;
  authorUid: string;
  authorName: string;
  authorHandle: string;
  authorInitials: string;
  question: string;
  mediaFocus: string;
  moodTags: string[];
}) {
  try {
    const inserted = await db
      .insert(communityAsks)
      .values({
        clientAskId: params.clientAskId,
        authorUid: params.authorUid,
        authorName: params.authorName,
        authorHandle: params.authorHandle,
        authorInitials: params.authorInitials,
        question: params.question,
        mediaFocus: params.mediaFocus,
        genreTags: [],
        moodTags: params.moodTags,
        votes: 1,
        views: 1,
        cardGradient: 'from-[#FF5A5F] via-[#F97316] to-[#B45309]',
      })
      .returning();

    return inserted[0];
  } catch (error) {
    const code = (error as { cause?: { code?: string }; code?: string })?.cause?.code ??
      (error as { code?: string })?.code;
    if (code === '23505') {
      return null; // duplicate clientAskId
    }
    console.error('Database query failed in createCommunityAskRecord:', error);
    throw new Error('Failed to create community ask.', { cause: error });
  }
}

export async function addSuggestionToAskRecord(
  clientAskId: string,
  params: {
    itemId: string;
    suggestedBy: string;
    suggestedByUid: string;
    isMuse: boolean;
    museReason?: string;
    commentText: string;
  }
) {
  try {
    const askRows = await db
      .select()
      .from(communityAsks)
      .where(eq(communityAsks.clientAskId, clientAskId))
      .limit(1);

    const ask = askRows[0];
    if (!ask) return null;

    const inserted = await db
      .insert(askSuggestions)
      .values({
        askId: ask.id,
        itemId: params.itemId,
        suggestedBy: params.suggestedBy,
        suggestedByUid: params.suggestedByUid,
        isMuse: params.isMuse,
        museReason: params.museReason ?? null,
        upvotes: 1,
        commentText: params.commentText,
      })
      .returning();

    return inserted[0];
  } catch (error) {
    console.error('Database query failed in addSuggestionToAskRecord:', error);
    throw new Error('Failed to add suggestion.', { cause: error });
  }
}

/**
 * Records (upvote=true) or removes (upvote=false) one user's vote on a
 * suggestion. Each user can hold at most one vote per suggestion, so repeated
 * calls are idempotent. Returns null if the suggestion does not belong to the
 * given ask.
 */
export async function setSuggestionVote(
  dbUserId: number,
  clientAskId: string,
  suggestionId: number,
  upvote: boolean
) {
  try {
    return await db.transaction(async (tx) => {
      const rows = await tx
        .select({ id: askSuggestions.id })
        .from(askSuggestions)
        .innerJoin(communityAsks, eq(askSuggestions.askId, communityAsks.id))
        .where(
          and(eq(askSuggestions.id, suggestionId), eq(communityAsks.clientAskId, clientAskId))
        )
        .limit(1);
      if (!rows[0]) return null;

      let changed = false;
      if (upvote) {
        const inserted = await tx
          .insert(suggestionVotes)
          .values({ suggestionId, userId: dbUserId })
          .onConflictDoNothing()
          .returning({ id: suggestionVotes.id });
        changed = inserted.length > 0;
      } else {
        const deleted = await tx
          .delete(suggestionVotes)
          .where(
            and(
              eq(suggestionVotes.suggestionId, suggestionId),
              eq(suggestionVotes.userId, dbUserId)
            )
          )
          .returning({ id: suggestionVotes.id });
        changed = deleted.length > 0;
      }

      const delta = changed ? (upvote ? 1 : -1) : 0;
      const updated = await tx
        .update(askSuggestions)
        .set({ upvotes: sql`GREATEST(0, ${askSuggestions.upvotes} + ${delta})` })
        .where(eq(askSuggestions.id, suggestionId))
        .returning();

      return { ...updated[0], upvotedByMe: upvote };
    });
  } catch (error) {
    console.error('Database query failed in setSuggestionVote:', error);
    throw new Error('Failed to update suggestion upvote.', { cause: error });
  }
}

export async function addCommentToAskRecord(
  clientAskId: string,
  params: {
    authorUid: string;
    authorName: string;
    authorInitials: string;
    text: string;
  }
) {
  try {
    const askRows = await db
      .select()
      .from(communityAsks)
      .where(eq(communityAsks.clientAskId, clientAskId))
      .limit(1);

    const ask = askRows[0];
    if (!ask) return null;

    const inserted = await db
      .insert(askComments)
      .values({
        askId: ask.id,
        authorUid: params.authorUid,
        authorName: params.authorName,
        authorInitials: params.authorInitials,
        text: params.text,
      })
      .returning();

    return inserted[0];
  } catch (error) {
    console.error('Database query failed in addCommentToAskRecord:', error);
    throw new Error('Failed to post comment.', { cause: error });
  }
}
