/**
 * Plotline Graph Engine
 * Implements bipartite adjacency indexes (Item <-> Feature) and directed user interaction edges.
 */

import {
  MediaItem,
  MediaType,
  UserEdge,
  ItemStatus,
  getAllFeatures,
  cleanFeatureLabel,
  FINISHED_PCT,
  WATCHED_MOST_PCT,
  TasteSignal,
} from './schema';

/** Movie -SIMILAR_TO-> Movie with a 0..1 weight. */
export interface SimilarEdge {
  itemId: string;
  weight: number;
}

// How much each kind of shared node counts toward similarity.
const FEATURE_WEIGHT: Record<string, number> = { actor: 1.5, creator: 1.5, genre: 1, mood: 0.7 };
const featureWeight = (f: string) => FEATURE_WEIGHT[f.slice(0, f.indexOf(':'))] ?? 1;

export class PlotlineGraph {
  // Primary node registry: itemId -> MediaItem
  public itemNodes: Map<string, MediaItem> = new Map();

  // Bipartite Adjacency Index: itemId -> Set<featureKey>
  public itemToFeatures: Map<string, Set<string>> = new Map();

  // Inverted Index: featureKey -> Set<itemId> (O(1) bipartite traversal)
  public featureToItems: Map<string, Set<string>> = new Map();

  // User Interaction Directed Edges: userId -> Map<itemId, UserEdge>
  public userEdges: Map<string, Map<string, UserEdge>> = new Map();

  // Movie -SIMILAR_TO-> Movie edges (weight 0..1), built lazily per item.
  private similarCache: Map<string, SimilarEdge[]> = new Map();

  constructor(items?: MediaItem[], edges?: UserEdge[]) {
    if (items) {
      for (const item of items) {
        this.addItem(item);
      }
    }
    if (edges) {
      for (const edge of edges) {
        this.setUserEdge(edge.userId, edge.itemId, {
          status: edge.status,
          isLiked: edge.isLiked,
          rating: edge.rating,
          customLists: edge.customLists,
          review: edge.review,
          updatedAt: edge.updatedAt,
          watchProgress: edge.watchProgress,
          watchSeconds: edge.watchSeconds,
          lastWatchedAt: edge.lastWatchedAt,
          skipped: edge.skipped,
        });
      }
    }
  }

  /** Registers a MediaItem node and updates inverted bipartite feature indexes in O(d) time. */
  public addItem(item: MediaItem): void {
    this.itemNodes.set(item.itemId, item);
    const features = new Set(getAllFeatures(item));
    this.itemToFeatures.set(item.itemId, features);

    for (const feat of features) {
      if (!this.featureToItems.has(feat)) {
        this.featureToItems.set(feat, new Set());
      }
      this.featureToItems.get(feat)!.add(item.itemId);
    }
  }

  /** Creates or mutates a directed user interaction edge in O(1) time. */
  public setUserEdge(
    userId: string,
    itemId: string,
    updates: Partial<Omit<UserEdge, 'userId' | 'itemId'>>
  ): UserEdge {
    if (!this.userEdges.has(userId)) {
      this.userEdges.set(userId, new Map());
    }
    const userMap = this.userEdges.get(userId)!;
    if (!userMap.has(itemId)) {
      userMap.set(itemId, {
        userId,
        itemId,
        status: ItemStatus.NONE,
        isLiked: false,
        rating: null,
        customLists: [],
      });
    }
    const edge = userMap.get(itemId)!;
    if (updates.status !== undefined) edge.status = updates.status;
    if (updates.isLiked !== undefined) edge.isLiked = updates.isLiked;
    if (updates.rating !== undefined) edge.rating = updates.rating;
    if (updates.customLists !== undefined) edge.customLists = [...updates.customLists];
    if (updates.review !== undefined) edge.review = updates.review;
    if (updates.watchProgress !== undefined) edge.watchProgress = updates.watchProgress;
    if (updates.watchSeconds !== undefined) edge.watchSeconds = updates.watchSeconds;
    if (updates.lastWatchedAt !== undefined) edge.lastWatchedAt = updates.lastWatchedAt;
    if (updates.skipped !== undefined) edge.skipped = updates.skipped;
    edge.updatedAt = updates.updatedAt ?? new Date().toISOString();
    return edge;
  }

  public updateUserStatus(userId: string, itemId: string, status: ItemStatus): UserEdge {
    return this.setUserEdge(userId, itemId, { status });
  }

  public toggleLike(userId: string, itemId: string): UserEdge {
    const current = this.getUserEdge(userId, itemId);
    return this.setUserEdge(userId, itemId, { isLiked: !(current?.isLiked ?? false) });
  }

  public setRating(userId: string, itemId: string, rating: number | null, review?: string): UserEdge {
    return this.setUserEdge(userId, itemId, {
      rating,
      ...(review !== undefined ? { review } : {}),
    });
  }

  /** Records real watch playback / watch-link usage and advances user consumption state. */
  public recordWatchUsage(
    userId: string,
    itemId: string,
    progressPct?: number,
    deltaSeconds = 0,
    markCompleted = false
  ): UserEdge {
    const current = this.getUserEdge(userId, itemId);
    const now = new Date().toISOString();
    const prevProgress = current?.watchProgress ?? 0;
    const nextProgress = Math.max(
      prevProgress,
      Math.min(100, Math.round(progressPct ?? (markCompleted ? 100 : Math.max(prevProgress, 10))))
    );
    const nextSeconds = (current?.watchSeconds ?? 0) + Math.max(0, Math.round(deltaSeconds));

    let nextStatus = current?.status ?? ItemStatus.NONE;
    if (markCompleted || nextProgress >= 85) {
      nextStatus = ItemStatus.COMPLETED;
    } else if (nextStatus === ItemStatus.NONE || nextStatus === ItemStatus.WANT_TO_CONSUME) {
      nextStatus = ItemStatus.IN_PROGRESS;
    }

    return this.setUserEdge(userId, itemId, {
      status: nextStatus,
      watchProgress: nextProgress,
      watchSeconds: nextSeconds,
      lastWatchedAt: now,
      updatedAt: now,
      skipped: false,
    });
  }

  /** Marks a title as "not for me" (or undoes it). */
  public setSkipped(userId: string, itemId: string, skipped: boolean): UserEdge {
    return this.setUserEdge(userId, itemId, { skipped });
  }

  /**
   * What the user has shown they enjoy, strongest first:
   * finished (>= 85% or marked watched), watched most of it (>= 50%), or liked / rated 4+.
   * Titles rated 1-2 stars are never used, even if finished.
   */
  public getTasteSignals(userId: string): TasteSignal[] {
    const userMap = this.userEdges.get(userId);
    if (!userMap) return [];
    const out: TasteSignal[] = [];
    for (const [itemId, edge] of userMap.entries()) {
      const item = this.itemNodes.get(itemId);
      if (!item) continue;
      const disliked = edge.rating !== null && edge.rating <= 2 && !edge.isLiked;
      if (disliked || edge.skipped) continue;
      const progress = edge.watchProgress ?? 0;
      const liked = edge.isLiked || (edge.rating !== null && edge.rating >= 4);
      const at = edge.lastWatchedAt ?? edge.updatedAt ?? '';
      if (edge.status === ItemStatus.COMPLETED || progress >= FINISHED_PCT) {
        out.push({ item, kind: 'finished', weight: 1, at });
      } else if (progress >= WATCHED_MOST_PCT) {
        out.push({ item, kind: 'watched-most', weight: liked ? 1 : 0.7, at });
      } else if (liked) {
        out.push({ item, kind: 'liked', weight: edge.rating === 5 ? 1 : 0.85, at });
      }
    }
    const rank = { finished: 0, 'watched-most': 1, liked: 2 } as const;
    out.sort((a, b) => b.weight - a.weight || rank[a.kind] - rank[b.kind] || b.at.localeCompare(a.at));
    return out;
  }

  /** Titles the user said "not for me" to. */
  public getUserSkippedItemIds(userId: string): Set<string> {
    const userMap = this.userEdges.get(userId);
    const ids = new Set<string>();
    if (!userMap) return ids;
    for (const [itemId, edge] of userMap.entries()) if (edge.skipped) ids.add(itemId);
    return ids;
  }

  /** True once the user has watched, liked, rated, saved or skipped anything. */
  public hasAnyActivity(userId: string): boolean {
    const userMap = this.userEdges.get(userId);
    if (!userMap) return false;
    for (const edge of userMap.values()) {
      if (
        edge.skipped ||
        edge.isLiked ||
        edge.rating !== null ||
        edge.status !== ItemStatus.NONE ||
        (edge.watchProgress ?? 0) > 0
      )
        return true;
    }
    return false;
  }

  /**
   * SIMILAR_TO edges out of an item: weighted overlap of shared actors,
   * director, genres and moods (actors/director count most). Same media type
   * only, weight >= 0.2, strongest 8.
   */
  public getSimilarTo(itemId: string): SimilarEdge[] {
    const cached = this.similarCache.get(itemId);
    if (cached) return cached;
    const item = this.itemNodes.get(itemId);
    const feats = this.itemToFeatures.get(itemId);
    if (!item || !feats) return [];
    const candidates = new Set<string>();
    for (const f of feats) for (const id of this.featureToItems.get(f) ?? []) candidates.add(id);
    candidates.delete(itemId);
    const out: SimilarEdge[] = [];
    for (const id of candidates) {
      const other = this.itemNodes.get(id);
      const of = this.itemToFeatures.get(id);
      if (!other || !of || other.mediaType !== item.mediaType) continue;
      let shared = 0;
      let union = 0;
      for (const f of feats) {
        union += featureWeight(f);
        if (of.has(f)) shared += featureWeight(f);
      }
      for (const f of of) if (!feats.has(f)) union += featureWeight(f);
      const weight = union > 0 ? shared / union : 0;
      if (weight >= 0.2) out.push({ itemId: id, weight: Math.round(weight * 100) / 100 });
    }
    out.sort((a, b) => b.weight - a.weight);
    const top = out.slice(0, 8);
    this.similarCache.set(itemId, top);
    return top;
  }

  /** Items connected to a node such as "actor:Keanu Reeves" or "genre:Action". */
  public getNodeItems(featureKey: string): MediaItem[] {
    return this.getItemsByFeature(featureKey);
  }

  /**
   * Trending: number of distinct users with a WATCHED edge in the last `days`.
   */
  public getWatchCountsSince(days = 7, now = Date.now()): Map<string, number> {
    const since = now - days * 86400000;
    const counts = new Map<string, number>();
    for (const map of this.userEdges.values()) {
      for (const [itemId, edge] of map.entries()) {
        const t = edge.lastWatchedAt ? Date.parse(edge.lastWatchedAt) : NaN;
        if ((edge.watchProgress ?? 0) > 0 && t >= since) {
          counts.set(itemId, (counts.get(itemId) ?? 0) + 1);
        }
      }
    }
    return counts;
  }

  public getUserEdge(userId: string, itemId: string): UserEdge | undefined {
    return this.userEdges.get(userId)?.get(itemId);
  }

  /** O(1) inverted feature index lookup returning connected MediaItem nodes. */
  public getItemsByFeature(featureString: string): MediaItem[] {
    const itemIds = this.featureToItems.get(featureString);
    if (!itemIds) return [];
    const results: MediaItem[] = [];
    for (const id of itemIds) {
      const node = this.itemNodes.get(id);
      if (node) results.push(node);
    }
    return results;
  }

  /** Returns all MediaItems explicitly liked or rated >= 4.0 by the user. */
  public getUserLikedItems(userId: string): MediaItem[] {
    const userMap = this.userEdges.get(userId);
    if (!userMap) return [];
    const liked: MediaItem[] = [];
    for (const [itemId, edge] of userMap.entries()) {
      if (edge.isLiked || (edge.rating !== null && edge.rating >= 4.0)) {
        const item = this.itemNodes.get(itemId);
        if (item) liked.push(item);
      }
    }
    return liked;
  }

  /** O(1) exclusion set of COMPLETED item IDs for the given user. */
  public getUserCompletedItemIds(userId: string): Set<string> {
    const userMap = this.userEdges.get(userId);
    if (!userMap) return new Set();
    const completed = new Set<string>();
    for (const [itemId, edge] of userMap.entries()) {
      if (edge.status === ItemStatus.COMPLETED) {
        completed.add(itemId);
      }
    }
    return completed;
  }

  public getUserItemsByStatus(
    userId: string,
    status: ItemStatus,
    mediaFilter?: MediaType | 'All'
  ): { item: MediaItem; edge: UserEdge }[] {
    const userMap = this.userEdges.get(userId);
    if (!userMap) return [];
    const out: { item: MediaItem; edge: UserEdge }[] = [];
    for (const [itemId, edge] of userMap.entries()) {
      if (edge.status === status) {
        const item = this.itemNodes.get(itemId);
        if (item && (!mediaFilter || mediaFilter === 'All' || item.mediaType === mediaFilter)) {
          out.push({ item, edge });
        }
      }
    }
    return out;
  }

  public getUserInteractionsList(userId: string): { item: MediaItem; edge: UserEdge }[] {
    const userMap = this.userEdges.get(userId);
    if (!userMap) return [];
    const out: { item: MediaItem; edge: UserEdge }[] = [];
    for (const [itemId, edge] of userMap.entries()) {
      if (edge.isLiked || edge.status !== ItemStatus.NONE || (edge.rating !== null && edge.rating > 0)) {
        const item = this.itemNodes.get(itemId);
        if (item) out.push({ item, edge });
      }
    }
    return out;
  }

  /**
   * Returns chronologically ordered Watch History (most recent first) derived from user graph edges
   * with normalized progress percentages and watch timestamps, optionally filtered by MediaType.
   */
  public getWatchHistory(
    userId: string,
    mediaFilter: MediaType | 'All' = 'All'
  ): {
    item: MediaItem;
    edge: UserEdge;
    progressPct: number;
    watchSeconds: number;
    watchedAt: string;
  }[] {
    const userMap = this.userEdges.get(userId);
    if (!userMap) return [];

    const history: {
      item: MediaItem;
      edge: UserEdge;
      progressPct: number;
      watchSeconds: number;
      watchedAt: string;
      sortTime: number;
    }[] = [];

    for (const [itemId, edge] of userMap.entries()) {
      const item = this.itemNodes.get(itemId);
      if (!item) continue;
      if (mediaFilter !== 'All' && item.mediaType !== mediaFilter) continue;

      const hasExplicitWatchUsage =
        Boolean(edge.lastWatchedAt) ||
        (edge.watchProgress ?? 0) > 0 ||
        (edge.watchSeconds ?? 0) > 0;
      const isConsumptionStatus =
        edge.status === ItemStatus.IN_PROGRESS || edge.status === ItemStatus.COMPLETED;

      if (!hasExplicitWatchUsage && !isConsumptionStatus) {
        continue;
      }

      const progressPct =
        edge.status === ItemStatus.COMPLETED
          ? 100
          : typeof edge.watchProgress === 'number' && edge.watchProgress > 0
          ? Math.min(100, Math.round(edge.watchProgress))
          : edge.status === ItemStatus.IN_PROGRESS
          ? 45
          : 0;

      const watchedAt = edge.lastWatchedAt ?? edge.updatedAt ?? new Date(0).toISOString();
      const parsedTime = new Date(watchedAt).getTime();
      const sortTime = Number.isNaN(parsedTime) ? 0 : parsedTime;

      history.push({
        item,
        edge,
        progressPct,
        watchSeconds: edge.watchSeconds ?? 0,
        watchedAt,
        sortTime,
      });
    }

    return history
      .sort((a, b) => b.sortTime - a.sortTime)
      .map(({ item, edge, progressPct, watchSeconds, watchedAt }) => ({
        item,
        edge,
        progressPct,
        watchSeconds,
        watchedAt,
      }));
  }

  /** Returns all feature nodes of a given prefix sorted by degree centrality. */
  public getFeatureHubs(prefix: 'mood' | 'genre' | 'creator'): {
    featureKey: string;
    label: string;
    degree: number;
  }[] {
    const hubs: { featureKey: string; label: string; degree: number }[] = [];
    for (const [featKey, itemIds] of this.featureToItems.entries()) {
      if (featKey.startsWith(`${prefix}:`)) {
        hubs.push({
          featureKey: featKey,
          label: cleanFeatureLabel(featKey),
          degree: itemIds.size,
        });
      }
    }
    return hubs.sort((a, b) => b.degree - a.degree);
  }

  public getTotalNodes(): {
    titleNodes: number;
    featureNodes: number;
    totalNodes: number;
  } {
    const titleNodes = this.itemNodes.size;
    const featureNodes = this.featureToItems.size;
    return {
      titleNodes,
      featureNodes,
      totalNodes: titleNodes + featureNodes,
    };
  }

  public getTotalEdges(userId?: string): {
    bipartiteEdges: number;
    userEdges: number;
    totalEdges: number;
  } {
    let bipartiteEdges = 0;
    for (const feats of this.itemToFeatures.values()) {
      bipartiteEdges += feats.size;
    }
    let userEdgeCount = 0;
    if (userId) {
      userEdgeCount = this.getUserInteractionsList(userId).length;
    } else {
      for (const userMap of this.userEdges.values()) {
        userEdgeCount += userMap.size;
      }
    }
    return {
      bipartiteEdges,
      userEdges: userEdgeCount,
      totalEdges: bipartiteEdges + userEdgeCount,
    };
  }

  /** Bipartite graph density = |E| / (|V_title| * |V_feature|) */
  public getGraphDensity(): number {
    const t = this.itemNodes.size;
    const f = this.featureToItems.size;
    if (t === 0 || f === 0) return 0;
    let bipartiteEdges = 0;
    for (const feats of this.itemToFeatures.values()) {
      bipartiteEdges += feats.size;
    }
    return bipartiteEdges / (t * f);
  }

  /** Creates a shallow structural clone for immutable React state updates. */
  public clone(): PlotlineGraph {
    const next = new PlotlineGraph();
    next.itemNodes = new Map(this.itemNodes);
    next.itemToFeatures = new Map(this.itemToFeatures);
    next.featureToItems = new Map(this.featureToItems);
    next.similarCache = this.similarCache; // catalog is static, safe to share
    const clonedUsers = new Map<string, Map<string, UserEdge>>();
    for (const [uid, map] of this.userEdges.entries()) {
      const clonedEdges = new Map<string, UserEdge>();
      for (const [iid, edge] of map.entries()) {
        clonedEdges.set(iid, { ...edge, customLists: [...edge.customLists] });
      }
      clonedUsers.set(uid, clonedEdges);
    }
    next.userEdges = clonedUsers;
    return next;
  }
}
