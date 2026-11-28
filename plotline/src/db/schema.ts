import { relations } from 'drizzle-orm';
import {
  boolean,
  integer,
  jsonb,
  pgTable,
  serial,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core';

export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(),
  email: text('email').notNull(),
  displayName: text('display_name').notNull().default('Plotline Explorer'),
  onboardedAt: timestamp('onboarded_at'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const userEdges = pgTable(
  'user_edges',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    itemId: text('item_id').notNull(),
    status: text('status').notNull().default('None'),
    isLiked: boolean('is_liked').notNull().default(false),
    rating: integer('rating'),
    review: text('review'),
    watchProgress: integer('watch_progress').notNull().default(0),
    watchSeconds: integer('watch_seconds').notNull().default(0),
    lastWatchedAt: timestamp('last_watched_at'),
    skipped: boolean('skipped').notNull().default(false),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [uniqueIndex('user_edges_user_item_idx').on(table.userId, table.itemId)]
);

export const customLists = pgTable('custom_lists', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  name: text('name').notNull(),
  description: text('description').notNull().default(''),
  itemIds: jsonb('item_ids').$type<string[]>().notNull().default([]),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const communityAsks = pgTable('community_asks', {
  id: serial('id').primaryKey(),
  clientAskId: text('client_ask_id').notNull().unique(),
  authorUid: text('author_uid').notNull(),
  authorName: text('author_name').notNull(),
  authorHandle: text('author_handle').notNull(),
  authorInitials: text('author_initials').notNull(),
  question: text('question').notNull(),
  mediaFocus: text('media_focus').notNull().default('All'),
  genreTags: jsonb('genre_tags').$type<string[]>().notNull().default([]),
  moodTags: jsonb('mood_tags').$type<string[]>().notNull().default([]),
  votes: integer('votes').notNull().default(1),
  views: integer('views').notNull().default(1),
  cardGradient: text('card_gradient')
    .notNull()
    .default('from-[#FF5A5F] via-[#F97316] to-[#B45309]'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const askSuggestions = pgTable('ask_suggestions', {
  id: serial('id').primaryKey(),
  askId: integer('ask_id')
    .references(() => communityAsks.id, { onDelete: 'cascade' })
    .notNull(),
  itemId: text('item_id').notNull(),
  suggestedBy: text('suggested_by').notNull(),
  suggestedByUid: text('suggested_by_uid'),
  isMuse: boolean('is_muse').notNull().default(false),
  museReason: text('muse_reason'),
  upvotes: integer('upvotes').notNull().default(1),
  commentText: text('comment_text').notNull().default(''),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const suggestionVotes = pgTable(
  'suggestion_votes',
  {
    id: serial('id').primaryKey(),
    suggestionId: integer('suggestion_id')
      .references(() => askSuggestions.id, { onDelete: 'cascade' })
      .notNull(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('suggestion_votes_suggestion_user_idx').on(table.suggestionId, table.userId),
  ]
);

export const askComments = pgTable('ask_comments', {
  id: serial('id').primaryKey(),
  askId: integer('ask_id')
    .references(() => communityAsks.id, { onDelete: 'cascade' })
    .notNull(),
  authorUid: text('author_uid').notNull(),
  authorName: text('author_name').notNull(),
  authorInitials: text('author_initials').notNull(),
  text: text('text').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const usersRelations = relations(users, ({ many }) => ({
  edges: many(userEdges),
  lists: many(customLists),
}));

export const userEdgesRelations = relations(userEdges, ({ one }) => ({
  user: one(users, {
    fields: [userEdges.userId],
    references: [users.id],
  }),
}));

export const customListsRelations = relations(customLists, ({ one }) => ({
  user: one(users, {
    fields: [customLists.userId],
    references: [users.id],
  }),
}));

export const communityAsksRelations = relations(communityAsks, ({ many }) => ({
  suggestions: many(askSuggestions),
  comments: many(askComments),
}));

export const askSuggestionsRelations = relations(askSuggestions, ({ one }) => ({
  ask: one(communityAsks, {
    fields: [askSuggestions.askId],
    references: [communityAsks.id],
  }),
}));

export const askCommentsRelations = relations(askComments, ({ one }) => ({
  ask: one(communityAsks, {
    fields: [askComments.askId],
    references: [communityAsks.id],
  }),
}));
