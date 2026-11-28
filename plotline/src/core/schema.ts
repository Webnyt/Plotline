/**
 * Plotline Schema Layer
 * Strongly-typed domain models for the bipartite cross-media graph.
 */

export enum MediaType {
  MOVIE = 'TV & Movies',
  BOOK = 'Books',
  PODCAST = 'Podcasts',
}

export enum ItemStatus {
  WANT_TO_CONSUME = 'Want to Watch/Read',
  IN_PROGRESS = 'In Progress',
  COMPLETED = 'Completed',
  NONE = 'None',
}

export interface PosterTheme {
  from: string;
  via?: string;
  to: string;
  accent: string;
  motif: 'orbit' | 'grid' | 'waves' | 'prism' | 'horizon' | 'monolith' | 'editorial';
}

export type VideoBoxCategory =
  | 'TV Series'
  | 'Shorts'
  | 'Movie'
  | 'Anime'
  | 'Variety Show'
  | 'Talk Show'
  | 'Documentary';

export type VideoRegion =
  | 'America'
  | 'Korea'
  | 'U.K'
  | 'Japan'
  | 'Africa'
  | 'Thailand'
  | 'Other';

export type VideoHomeSection =
  | 'Hero'
  | 'Trending'
  | 'Weekly TOP'
  | 'Coming Soon'
  | 'Hollywood Movies'
  | 'Shorts'
  | 'Updating'
  | 'African';

export interface WatchProviderLink {
  label: string;
  url: string;
  kind: 'stream' | 'trailer' | 'archive';
}

export interface EpisodeItem {
  number: number;
  title: string;
  duration: string;
  youtubeId?: string;
  mp4Url?: string;
}

export interface MediaItem {
  itemId: string;
  title: string;
  mediaType: MediaType;
  year: number;
  creator: string; // Director, Author, or Host
  genres: string[];
  moods: string[];
  platforms: string[];
  rating: number; // Community rating (0 - 5 scale)
  ageOrLength: string; // e.g., "PG-13 · 2h 49m", "400 pages", "45 min episodes"
  description: string;
  posterTheme: PosterTheme;
  curatorCount?: number;
  videoBoxCategory?: VideoBoxCategory;
  region?: VideoRegion;
  episodeBadge?: string;
  popularityScore?: number;
  releaseSections?: VideoHomeSection[];
  subscriberCount?: string;
  posterUrl?: string;
  backdropUrl?: string;
  youtubeId?: string;
  mp4Url?: string;
  watchLinks?: WatchProviderLink[];
  episodes?: EpisodeItem[];
}

export interface UserEdge {
  userId: string;
  itemId: string;
  status: ItemStatus;
  isLiked: boolean;
  rating: number | null; // 1 to 5 stars
  customLists: string[];
  review?: string;
  updatedAt?: string;
  watchProgress?: number; // 0 to 100
  watchSeconds?: number;
  lastWatchedAt?: string;
}

export interface UserProfile {
  userId: string;
  name: string;
  handle: string;
  bio: string;
  personaLabel: string;
  personaTagline: string;
  avatarInitials: string;
  avatarGradient: string;
  followers: string;
  following: string;
}

export interface RecommendationCard {
  item: MediaItem;
  matchScore: number; // 0 to 100
  reasonText: string;
  sharedTags: string[];
  seedSources: string[];
  jaccardBreakdown?: {
    intersectionCount: number;
    unionCount: number;
    bestSeedTitle?: string;
  };
}

export interface StepTrace {
  stepNumber: number;
  currentNode: string;
  nodeId: string;
  nodeType: 'ITEM' | 'FEATURE';
  explanation: string;
  queueSize: number;
}

export interface BridgePathResult {
  startItemId: string;
  targetItemId: string;
  pathFound: boolean;
  pathNodes: string[];
  humanPath: string[];
  stepTraces: StepTrace[];
  hops: number;
  visitedCount: number;
}

export interface AskComment {
  id: string;
  authorName: string;
  authorInitials: string;
  text: string;
  timestamp: string;
}

export interface AskSuggestion {
  id: string;
  itemId: string;
  suggestedBy: string;
  isMuse: boolean;
  museReason?: string;
  upvotes: number;
  upvotedByMe?: boolean;
  commentText: string;
}

export interface CommunityAsk {
  id: string;
  authorName: string;
  authorHandle: string;
  authorInitials: string;
  question: string;
  mediaFocus: MediaType | 'All';
  genreTags: string[];
  moodTags: string[];
  votes: number;
  views: number;
  cardGradient: string;
  suggestions: AskSuggestion[];
  comments: AskComment[];
}

export interface CustomList {
  id: string;
  name: string;
  ownerName: string;
  description: string;
  itemIds: string[];
}

export function getAllFeatures(item: MediaItem): string[] {
  const genresPrefixed = item.genres.map((g) => `genre:${g}`);
  const moodsPrefixed = item.moods.map((m) => `mood:${m}`);
  const creatorPrefixed = [`creator:${item.creator}`];
  return Array.from(new Set([...genresPrefixed, ...moodsPrefixed, ...creatorPrefixed]));
}

export function cleanFeatureLabel(featureKey: string): string {
  const idx = featureKey.indexOf(':');
  return idx >= 0 ? featureKey.slice(idx + 1) : featureKey;
}

export function getFeatureKind(featureKey: string): 'genre' | 'mood' | 'creator' {
  if (featureKey.startsWith('mood:')) return 'mood';
  if (featureKey.startsWith('creator:')) return 'creator';
  return 'genre';
}
