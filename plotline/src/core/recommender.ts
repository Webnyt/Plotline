/**
 * Plotline Recommendation Algorithms
 * Implements Jaccard bipartite similarity, multi-seed personalized graph walks,
 * tag hub centrality traversal, and Muse Ask neighbor completion.
 */

import {
  MediaItem,
  MediaType,
  ItemStatus,
  RecommendationCard,
  CommunityAsk,
  cleanFeatureLabel,
  TasteSignal,
  TasteSignalKind,
  GraphPath,
  FINISHED_PCT,
  WATCHED_MOST_PCT,
} from './schema';
import { PlotlineGraph } from './graph';

export interface JaccardDetail {
  score: number;
  intersectionCount: number;
  unionCount: number;
  sharedFeatures: string[];
}

/**
 * Computes Jaccard Similarity Coefficient: J(A, B) = |A ∩ B| / |A ∪ B|.
 * Complexity: O(|A| + |B|)
 */
export function computeJaccardSimilarity(
  setA: Set<string>,
  setB: Set<string>
): JaccardDetail {
  if (setA.size === 0 || setB.size === 0) {
    return { score: 0, intersectionCount: 0, unionCount: 0, sharedFeatures: [] };
  }
  const shared: string[] = [];
  for (const feat of setA) {
    if (setB.has(feat)) shared.push(feat);
  }
  const unionCount = setA.size + setB.size - shared.length;
  return {
    score: unionCount > 0 ? shared.length / unionCount : 0,
    intersectionCount: shared.length,
    unionCount,
    sharedFeatures: shared,
  };
}

/**
 * Computes 2-hop bipartite title similarity via feature node projections.
 * Complexity: O(d(A) * d_avg) via inverted feature index lookup.
 */
export function getSimilarItems(
  graph: PlotlineGraph,
  itemId: string,
  mediaFilter: MediaType | 'All' = 'All',
  minScore = 0.05,
  topK = 24
): RecommendationCard[] {
  const targetItem = graph.itemNodes.get(itemId);
  const targetFeatures = graph.itemToFeatures.get(itemId);
  if (!targetItem || !targetFeatures) return [];

  // 1-Hop Traversal: Gather candidate items connected to target's features
  const candidateShared = new Map<string, Set<string>>();

  for (const feat of targetFeatures) {
    const connectedItems = graph.featureToItems.get(feat);
    if (!connectedItems) continue;
    for (const candId of connectedItems) {
      if (candId === itemId) continue;
      const candItem = graph.itemNodes.get(candId);
      if (!candItem) continue;
      if (mediaFilter !== 'All' && candItem.mediaType !== mediaFilter) continue;

      if (!candidateShared.has(candId)) {
        candidateShared.set(candId, new Set());
      }
      candidateShared.get(candId)!.add(feat);
    }
  }

  // 2-Hop Scoring: Compute exact Jaccard similarity across candidate pool
  const results: RecommendationCard[] = [];
  for (const [candId] of candidateShared.entries()) {
    const candFeatures = graph.itemToFeatures.get(candId);
    const candItem = graph.itemNodes.get(candId);
    if (!candFeatures || !candItem) continue;

    const jaccard = computeJaccardSimilarity(targetFeatures, candFeatures);
    if (jaccard.score >= minScore) {
      const cleanTags = jaccard.sharedFeatures.map(cleanFeatureLabel);
      const reasonText = `Like ${targetItem.title}: ${cleanTags.slice(0, 3).join(', ')}`;

      results.push({
        item: candItem,
        matchScore: Math.round(jaccard.score * 1000) / 10,
        reasonText,
        sharedTags: cleanTags,
        seedSources: [targetItem.title],
        jaccardBreakdown: {
          intersectionCount: jaccard.intersectionCount,
          unionCount: jaccard.unionCount,
          bestSeedTitle: targetItem.title,
        },
      });
    }
  }

  results.sort((a, b) => b.matchScore - a.matchScore || b.item.rating - a.item.rating);
  return results.slice(0, topK);
}

export type FeedTab = 'For You' | 'New This Week' | 'Trending' | 'Treasures';

/**
 * Multi-Source Personalized Recommendation Feed.
 * Complexity: O(S * d_max + C log K) where S = seed count, d_max = max degree, C = candidate count.
 */
export function getForYouFeed(
  graph: PlotlineGraph,
  userId: string,
  mediaFilter: MediaType | 'All' = 'All',
  feedTab: FeedTab = 'For You',
  topK = 24
): RecommendationCard[] {
  const signals = graph.getTasteSignals(userId);
  const seedItems = signals.map((sig) => sig.item);
  const signalByTitle = new Map(signals.map((sig) => [sig.item.title, sig]));
  const completedIds = graph.getUserCompletedItemIds(userId);
  const skippedIds = graph.getUserSkippedItemIds(userId);
  for (const id of skippedIds) completedIds.add(id); // never re-suggest "not for me"

  // Cold start fallback when user has 0 liked/high-rated edges
  if (seedItems.length === 0) {
    let allItems = Array.from(graph.itemNodes.values()).filter(
      (item) => !completedIds.has(item.itemId)
    );
    if (mediaFilter !== 'All') {
      allItems = allItems.filter((item) => item.mediaType === mediaFilter);
    }

    if (feedTab === 'New This Week') {
      allItems.sort((a, b) => b.year - a.year || b.rating - a.rating);
    } else if (feedTab === 'Treasures') {
      allItems.sort(
        (a, b) => (a.curatorCount ?? 100) - (b.curatorCount ?? 100) || b.rating - a.rating
      );
    } else {
      allItems.sort((a, b) => b.rating - a.rating);
    }

    return allItems.slice(0, topK).map((item, idx) => ({
      item,
      matchScore: Math.max(76, Math.round((item.rating / 5) * 94 - idx * 0.4)),
      reasonText:
        feedTab === 'New This Week'
          ? `Fresh release (${item.year}) · Like or rate titles to personalize your graph`
          : 'Top rated · Watch or like a few titles and this list becomes yours',
      sharedTags: [...item.genres.slice(0, 2), ...item.moods.slice(0, 2)],
      seedSources: [],
    }));
  }

  // The main "For You" feed uses the graph traversal engine.
  if (feedTab === 'For You') {
    const recs = getGraphRecommendations(graph, userId, { topK, mediaFilter });
    if (recs.length > 0) return recs;
  }

  const seedIds = new Set(seedItems.map((s) => s.itemId));
  const candidateMap = new Map<
    string,
    {
      seedAttributions: Map<string, string[]>;
      allSharedTags: Set<string>;
    }
  >();

  for (const seed of seedItems) {
    const seedFeatures = graph.itemToFeatures.get(seed.itemId);
    if (!seedFeatures) continue;

    for (const feat of seedFeatures) {
      const connected = graph.featureToItems.get(feat);
      if (!connected) continue;

      for (const candId of connected) {
        if (seedIds.has(candId) || completedIds.has(candId)) continue;
        const candItem = graph.itemNodes.get(candId);
        if (!candItem) continue;
        if (mediaFilter !== 'All' && candItem.mediaType !== mediaFilter) continue;

        if (!candidateMap.has(candId)) {
          candidateMap.set(candId, {
            seedAttributions: new Map(),
            allSharedTags: new Set(),
          });
        }
        const data = candidateMap.get(candId)!;
        const cleanTag = cleanFeatureLabel(feat);
        data.allSharedTags.add(cleanTag);

        if (!data.seedAttributions.has(seed.title)) {
          data.seedAttributions.set(seed.title, []);
        }
        data.seedAttributions.get(seed.title)!.push(cleanTag);
      }
    }
  }

  const results: RecommendationCard[] = [];

  for (const [candId, data] of candidateMap.entries()) {
    const candItem = graph.itemNodes.get(candId);
    const candFeatures = graph.itemToFeatures.get(candId);
    if (!candItem || !candFeatures) continue;

    let bestJaccard: JaccardDetail = {
      score: 0,
      intersectionCount: 0,
      unionCount: 0,
      sharedFeatures: [],
    };
    let bestSeedTitle = '';

    let bestWeighted = 0;
    for (const sig of signals) {
      const seedFeatures = graph.itemToFeatures.get(sig.item.itemId);
      if (!seedFeatures) continue;
      const j = computeJaccardSimilarity(seedFeatures, candFeatures);
      if (j.score * sig.weight > bestWeighted) {
        bestWeighted = j.score * sig.weight;
        bestJaccard = j;
        bestSeedTitle = sig.item.title;
      }
    }

    // Bonus for matching several titles the user enjoyed; small penalty for
    // looking like titles they skipped.
    const seedCountBonus = 1.0 + 0.16 * (data.seedAttributions.size - 1);
    const skipPenalty = skippedLookalikePenalty(graph, candFeatures, skippedIds);
    let finalScore = Math.max(
      5,
      Math.min(99.0, bestWeighted * 100 * seedCountBonus + 18 - skipPenalty)
    );

    if (feedTab === 'New This Week' && candItem.year >= 2022) {
      finalScore = Math.min(99.0, finalScore + 8);
    } else if (feedTab === 'Treasures' && (candItem.curatorCount ?? 999) < 180) {
      finalScore = Math.min(99.0, finalScore + 9);
    } else if (feedTab === 'Trending' && candItem.rating >= 4.6) {
      finalScore = Math.min(99.0, finalScore + 6);
    }

    // Best-matching seed first, then the rest by how much they share
    const seedsOrdered = Array.from(data.seedAttributions.entries())
      .sort(
        (a, b) =>
          Number(b[0] === bestSeedTitle) - Number(a[0] === bestSeedTitle) ||
          b[1].length - a[1].length
      )
      .map((entry) => entry[0]);

    const lead = signalByTitle.get(seedsOrdered[0]);
    let reasonText = 'Picked for your taste';
    if (lead) {
      reasonText = `Because you ${signalVerb(lead.kind)} ${lead.item.title}`;
      if (seedsOrdered.length >= 2) reasonText += ` and ${seedsOrdered[1]}`;
    }

    results.push({
      item: candItem,
      matchScore: Math.round(finalScore * 10) / 10,
      reasonText,
      sharedTags: Array.from(data.allSharedTags).slice(0, 4),
      seedSources: seedsOrdered,
      jaccardBreakdown: {
        intersectionCount: bestJaccard.intersectionCount,
        unionCount: bestJaccard.unionCount,
        bestSeedTitle,
      },
    });
  }

  if (feedTab === 'New This Week') {
    results.sort((a, b) => b.item.year - a.item.year || b.matchScore - a.matchScore);
  } else if (feedTab === 'Treasures') {
    results.sort(
      (a, b) =>
        (a.item.curatorCount ?? 200) - (b.item.curatorCount ?? 200) ||
        b.matchScore - a.matchScore
    );
  } else {
    results.sort((a, b) => b.matchScore - a.matchScore || b.item.rating - a.item.rating);
  }

  return results.slice(0, topK);
}

/** Plain-language verb for why a title counts toward your taste. */
export function signalVerb(kind: TasteSignalKind): string {
  if (kind === 'finished') return 'finished';
  if (kind === 'watched-most') return 'watched most of';
  return 'liked';
}

function skippedLookalikePenalty(
  graph: PlotlineGraph,
  candFeatures: Set<string>,
  skippedIds: Set<string>
): number {
  let penalty = 0;
  for (const id of skippedIds) {
    const f = graph.itemToFeatures.get(id);
    if (f) penalty += computeJaccardSimilarity(f, candFeatures).score * 12;
  }
  return Math.min(penalty, 20);
}

/** A full-length movie (not a series, show or short). */
export function isMovie(item: MediaItem): boolean {
  return (
    item.mediaType === MediaType.MOVIE &&
    (item.videoBoxCategory === undefined || item.videoBoxCategory === 'Movie')
  );
}

export interface StarterPreferences {
  genres?: string[];
  moods?: string[];
}

/**
 * Starter picks for a new user. Without answers: well-loved movies across
 * different genres. With quiz answers: movies matching the chosen genres and
 * moods, plus graph picks from any movies they said they loved.
 */
export function getStarterPicks(
  graph: PlotlineGraph,
  userId: string,
  count = 8,
  prefs: StarterPreferences = {}
): RecommendationCard[] {
  const touched = graph.userEdges.get(userId) ?? new Map();
  const wantGenres = new Set(prefs.genres ?? []);
  const wantMoods = new Set(prefs.moods ?? []);
  const hasPrefs = wantGenres.size > 0 || wantMoods.size > 0;

  // Graph picks from movies they loved in the quiz (liked edges).
  const fromLoved = getGraphRecommendations(graph, userId, { topK: count, moviesOnly: true }).filter(
    (c) => !touched.has(c.item.itemId) || !touched.get(c.item.itemId)?.skipped
  );

  const scored = Array.from(graph.itemNodes.values())
    .filter((item) => isMovie(item) && !touched.has(item.itemId))
    .map((item) => {
      const g = item.genres.filter((x) => wantGenres.has(x));
      const m = item.moods.filter((x) => wantMoods.has(x));
      return { item, g, m, score: item.rating + 1.2 * g.length + 0.6 * m.length };
    })
    .filter((x) => !hasPrefs || x.g.length > 0 || x.m.length > 0)
    .sort(
      (a, b) =>
        b.score - a.score || (b.item.curatorCount ?? 0) - (a.item.curatorCount ?? 0)
    );

  const picks: RecommendationCard[] = [];
  const used = new Set<string>();
  const push = (card: RecommendationCard) => {
    if (picks.length >= count || used.has(card.item.itemId)) return;
    used.add(card.item.itemId);
    picks.push(card);
  };

  // Up to half from loved movies (they're the strongest signal).
  for (const c of fromLoved.slice(0, Math.ceil(count / 2))) push(c);

  // Then preference matches, keeping genres varied.
  const genreUse = new Map<string, number>();
  for (const limit of [1, 2, Infinity]) {
    for (const { item, g, m } of scored) {
      const main = g[0] ?? item.genres[0] ?? 'Other';
      if ((genreUse.get(main) ?? 0) >= limit || used.has(item.itemId)) continue;
      genreUse.set(main, (genreUse.get(main) ?? 0) + 1);
      push({
        item,
        matchScore: Math.round((item.rating / 5) * 100),
        reasonText: g.length
          ? `Because you like ${g.slice(0, 2).join(' & ')}`
          : m.length
            ? `For a ${m[0].toLowerCase()} mood`
            : `Popular ${item.genres[0] ?? 'pick'}`,
        sharedTags: [...g, ...m].slice(0, 3),
        seedSources: [],
      });
    }
  }
  // Not enough matches: fill with top-rated movies.
  if (picks.length < count) {
    for (const item of Array.from(graph.itemNodes.values())
      .filter((i) => isMovie(i) && !touched.has(i.itemId))
      .sort((a, b) => b.rating - a.rating)) {
      push({
        item,
        matchScore: Math.round((item.rating / 5) * 100),
        reasonText: `Popular ${item.genres[0] ?? 'pick'}`,
        sharedTags: item.genres.slice(0, 2),
        seedSources: [],
      });
    }
  }
  return picks;
}

// ---------------------------------------------------------------------------
// Graph traversal recommendation engine
//
// From every movie the user WATCHED (finished / most of it) or LIKED, walk:
//   Movie -SIMILAR_TO(w)-> Movie
//   Movie <-ACTED_IN- Actor -ACTED_IN-> Movie
//   Movie <-DIRECTED- Director -DIRECTED-> Movie
//   Movie -HAS_GENRE-> Genre <-HAS_GENRE- Movie
// Each path adds (seed weight x edge weight). Candidates reached through more
// distinct connections get a bonus. Highest total wins.
// ---------------------------------------------------------------------------

const HOP_WEIGHT = { similar: 1.0, actor: 0.6, director: 0.5, genre: 0.3 } as const;
const CONNECTION_BONUS = 0.15;

export interface GraphRecOptions {
  topK?: number;
  mediaFilter?: MediaType | 'All';
  moviesOnly?: boolean;
  /** Boost one seed (e.g. the movie just finished) so it leads the results. */
  anchorItemId?: string;
}

/** Seed weight = how strongly the WATCHED/LIKED edge says "more like this". */
function seedWeight(graph: PlotlineGraph, userId: string, sig: TasteSignal): number {
  const edge = graph.getUserEdge(userId, sig.item.itemId);
  const ratingFactor = edge?.rating ? 0.6 + 0.1 * edge.rating : 1; // 1 star 0.7 .. 5 stars 1.1
  const minutes = (edge?.watchSeconds ?? 0) / 60;
  const timeFactor = 1 + Math.min(0.15, minutes / 400); // long watches count a bit more
  return sig.weight * ratingFactor * timeFactor;
}

/** Very short label for the connection, shown under the reason. */
export function shortPathLabel(path: GraphPath): string {
  switch (path.kind) {
    case 'actor':
      return `${path.via} is in both`;
    case 'director':
      return `Same director: ${path.via}`;
    case 'similar':
      return 'Very similar movie';
    default:
      return `Also ${path.via}`;
  }
}

export function describePath(path: GraphPath, target: string): string {
  switch (path.kind) {
    case 'actor':
      return `${path.via} is in ${path.from} and ${target}`;
    case 'director':
      return `Same director as ${path.from} (${path.via})`;
    case 'similar':
      return `Similar to ${path.from} (${Math.round(path.weight * 100)}% match)`;
    default:
      return `You like ${path.via} movies like ${path.from}`;
  }
}

export function getGraphRecommendations(
  graph: PlotlineGraph,
  userId: string,
  options: GraphRecOptions = {}
): RecommendationCard[] {
  const { topK = 10, mediaFilter = 'All', moviesOnly = false, anchorItemId } = options;
  const signals = graph.getTasteSignals(userId);
  if (signals.length === 0) return [];

  const userMap = graph.userEdges.get(userId) ?? new Map();
  const seedIds = new Set(signals.map((s) => s.item.itemId));
  const skippedIds = graph.getUserSkippedItemIds(userId);

  const isExcluded = (id: string) => {
    if (seedIds.has(id)) return true;
    const e = userMap.get(id);
    return Boolean(
      e &&
        (e.skipped ||
          e.status === ItemStatus.COMPLETED ||
          (e.watchProgress ?? 0) >= WATCHED_MOST_PCT)
    );
  };
  const allowed = (item: MediaItem | undefined): item is MediaItem =>
    Boolean(item) &&
    (!moviesOnly || isMovie(item!)) &&
    (mediaFilter === 'All' || item!.mediaType === mediaFilter);

  const acc = new Map<string, { score: number; paths: GraphPath[]; connections: Set<string> }>();
  const add = (candId: string, path: GraphPath, connectionKey: string) => {
    if (isExcluded(candId) || !allowed(graph.itemNodes.get(candId))) return;
    let a = acc.get(candId);
    if (!a) acc.set(candId, (a = { score: 0, paths: [], connections: new Set() }));
    a.score += path.weight;
    a.paths.push(path);
    a.connections.add(connectionKey);
  };

  for (const sig of signals) {
    const seed = sig.item;
    let sw = seedWeight(graph, userId, sig);
    if (anchorItemId && seed.itemId === anchorItemId) sw *= 2.5;

    // Movie -SIMILAR_TO-> Movie
    for (const edge of graph.getSimilarTo(seed.itemId)) {
      add(
        edge.itemId,
        { from: seed.title, kind: 'similar', weight: sw * HOP_WEIGHT.similar * edge.weight },
        `similar:${seed.itemId}`
      );
    }
    // Movie <-ACTED_IN- Actor -ACTED_IN-> Movie
    for (const actor of seed.cast ?? []) {
      for (const cand of graph.getNodeItems(`actor:${actor}`)) {
        if (cand.itemId === seed.itemId) continue;
        add(cand.itemId, { from: seed.title, kind: 'actor', via: actor, weight: sw * HOP_WEIGHT.actor }, `actor:${actor}`);
      }
    }
    // Movie <-DIRECTED- Director -DIRECTED-> Movie
    for (const cand of graph.getNodeItems(`creator:${seed.creator}`)) {
      if (cand.itemId === seed.itemId) continue;
      add(
        cand.itemId,
        { from: seed.title, kind: 'director', via: seed.creator, weight: sw * HOP_WEIGHT.director },
        `director:${seed.creator}`
      );
    }
    // Movie -HAS_GENRE-> Genre <-HAS_GENRE- Movie (big genres count less)
    for (const genre of seed.genres) {
      const items = graph.getNodeItems(`genre:${genre}`);
      const hubDamping = 1 / Math.log2(2 + items.length / 4);
      for (const cand of items) {
        if (cand.itemId === seed.itemId) continue;
        add(
          cand.itemId,
          { from: seed.title, kind: 'genre', via: genre, weight: sw * HOP_WEIGHT.genre * hubDamping },
          `genre:${genre}`
        );
      }
    }
  }

  const ranked = Array.from(acc.entries()).map(([id, a]) => {
    const item = graph.itemNodes.get(id)!;
    let penalty = 0;
    const feats = graph.itemToFeatures.get(id);
    if (feats) penalty = skippedLookalikePenalty(graph, feats, skippedIds) / 40;
    const total = a.score + CONNECTION_BONUS * a.connections.size - penalty;
    return { item, total, a };
  });
  ranked.sort((x, y) => y.total - x.total || y.item.rating - x.item.rating);
  const best = ranked[0]?.total ?? 1;

  return ranked.slice(0, topK).map(({ item, total, a }) => {
    // Strongest path first; at most one path per kind+via for display.
    const seen = new Set<string>();
    const paths = [...a.paths]
      .sort((p, q) => q.weight - p.weight)
      .filter((p) => {
        const k = `${p.kind}:${p.via ?? p.from}`;
        if (seen.has(k)) return false;
        seen.add(k);
        return true;
      })
      .slice(0, 3);
    const lead = paths[0];
    const leadSignal = signals.find((s) => s.item.title === lead.from);
    const verb = leadSignal ? signalVerb(leadSignal.kind) : 'watched';
    return {
      item,
      paths,
      matchScore: Math.max(55, Math.min(99, Math.round(55 + 44 * (total / best)))),
      reasonText: `Because you ${verb} ${lead.from}`,
      sharedTags: paths.map((p) => p.via ?? 'Similar').slice(0, 3),
      seedSources: Array.from(new Set(a.paths.map((p) => p.from))),
    };
  });
}

/**
 * "Up next": the next movie to watch, led by the one you most recently
 * finished or watched most of (FINISHED_PCT / WATCHED_MOST_PCT).
 * Empty until the user has watched at least half of something.
 */
export function getWatchNext(
  graph: PlotlineGraph,
  userId: string,
  count = 4
): RecommendationCard[] {
  const anchor = graph
    .getTasteSignals(userId)
    .filter((s) => s.kind !== 'liked')
    .sort((a, b) => b.at.localeCompare(a.at))[0];
  if (!anchor) return [];
  return getGraphRecommendations(graph, userId, {
    topK: count,
    moviesOnly: true,
    anchorItemId: anchor.item.itemId,
  });
}

/** Re-exported so UI code can label progress consistently. */
export { FINISHED_PCT, WATCHED_MOST_PCT };

/**
 * Tag Hub Traversal & Degree Centrality Ranking.
 * Direct O(k) lookup on feature node adjacency list (V_Feature -> V_Title), ranked by degree + rating.
 */
export function getItemsByTagHub(
  graph: PlotlineGraph,
  featureKey: string,
  mediaFilter: MediaType | 'All' = 'All'
): RecommendationCard[] {
  const items = graph.getItemsByFeature(featureKey);
  const filtered =
    mediaFilter === 'All'
      ? items
      : items.filter((item) => item.mediaType === mediaFilter);

  const label = cleanFeatureLabel(featureKey);

  return filtered
    .map((item) => {
      const degree = graph.itemToFeatures.get(item.itemId)?.size ?? 1;
      const centralityScore = Math.min(99, Math.round(item.rating * 15 + degree * 2.2));
      return {
        item,
        matchScore: centralityScore,
        reasonText: `Connected to feature hub "${label}" (${degree} graph edges)`,
        sharedTags: [label, ...item.moods.filter((m) => m !== label).slice(0, 2)],
        seedSources: [label],
      };
    })
    .sort((a, b) => b.matchScore - a.matchScore || b.item.rating - a.item.rating);
}

/**
 * Muse Graph Neighbor Completion for Community Asks.
 * Extracts mood/genre feature nodes from the Ask and ranks unmentioned items via multi-feature overlap.
 */
export function getMuseSuggestionForAsk(
  graph: PlotlineGraph,
  ask: CommunityAsk
): { item: MediaItem; reason: string; matchCount: number } | null {
  const existingIds = new Set(ask.suggestions.map((s) => s.itemId));
  const queryFeatures = [
    ...ask.genreTags.map((g) => `genre:${g}`),
    ...ask.moodTags.map((m) => `mood:${m}`),
  ];

  // Fallback keyword matching from question text if tags are sparse
  const qLower = ask.question.toLowerCase();
  for (const featKey of graph.featureToItems.keys()) {
    const label = cleanFeatureLabel(featKey).toLowerCase();
    if (qLower.includes(label) && !queryFeatures.includes(featKey)) {
      queryFeatures.push(featKey);
    }
  }

  const candidateHits = new Map<string, string[]>();

  for (const feat of queryFeatures) {
    const items = graph.featureToItems.get(feat);
    if (!items) continue;
    for (const itemId of items) {
      if (existingIds.has(itemId)) continue;
      const item = graph.itemNodes.get(itemId);
      if (!item) continue;
      if (ask.mediaFocus !== 'All' && item.mediaType !== ask.mediaFocus) continue;

      if (!candidateHits.has(itemId)) candidateHits.set(itemId, []);
      candidateHits.get(itemId)!.push(cleanFeatureLabel(feat));
    }
  }

  // If mediaFocus filtered everything out, allow cross-media bridge suggestions!
  if (candidateHits.size === 0) {
    for (const feat of queryFeatures) {
      const items = graph.featureToItems.get(feat);
      if (!items) continue;
      for (const itemId of items) {
        if (existingIds.has(itemId)) continue;
        if (!candidateHits.has(itemId)) candidateHits.set(itemId, []);
        candidateHits.get(itemId)!.push(cleanFeatureLabel(feat));
      }
    }
  }

  let bestItem: MediaItem | null = null;
  let bestMatchedTags: string[] = [];
  let bestScore = -1;

  for (const [itemId, tags] of candidateHits.entries()) {
    const item = graph.itemNodes.get(itemId);
    if (!item) continue;
    const score = tags.length * 10 + item.rating;
    if (score > bestScore) {
      bestScore = score;
      bestItem = item;
      bestMatchedTags = tags;
    }
  }

  // Final fallback: highest rated unmentioned item
  if (!bestItem) {
    const fallback = Array.from(graph.itemNodes.values())
      .filter((i) => !existingIds.has(i.itemId))
      .sort((a, b) => b.rating - a.rating)[0];
    if (!fallback) return null;
    return {
      item: fallback,
      reason: `Muse selected ${fallback.title} via highest graph centrality & ${fallback.rating.toFixed(1)}★ rating.`,
      matchCount: 1,
    };
  }

  return {
    item: bestItem,
    reason: `Muse traversed ${bestMatchedTags.length} shared graph node${
      bestMatchedTags.length === 1 ? '' : 's'
    } (${bestMatchedTags.slice(0, 3).join(', ')}) to bridge this request.`,
    matchCount: bestMatchedTags.length,
  };
}

export interface SpotlightRecommendation {
  item: MediaItem;
  relevanceScore: number;
  graphHopsToUser: number | null;
  graphHopsToPopular: number;
  anchorTitle: string;
  popularAnchorTitle: string;
  bridgeTraits: string[];
  explanation: string;
}

function getLocalDateKey(date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function deterministicHash01(seedStr: string): number {
  let h = 2166136261;
  for (let i = 0; i < seedStr.length; i++) {
    h ^= seedStr.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return ((h >>> 0) % 10000) / 10000;
}

/**
 * Multi-source Bipartite BFS returning shortest hop distance from a set of source title IDs
 * to every reachable title node, along with the originating anchor and first shared feature node.
 */
function computeMultiSourceBipartiteDistance(
  graph: PlotlineGraph,
  sourceItemIds: string[]
): Map<string, { hops: number; sourceId: string; firstFeature: string | null }> {
  const result = new Map<string, { hops: number; sourceId: string; firstFeature: string | null }>();
  if (sourceItemIds.length === 0) return result;

  const queue: { nodeId: string; hops: number; sourceId: string; firstFeature: string | null }[] = [];
  const visited = new Set<string>();

  for (const sid of sourceItemIds) {
    if (!graph.itemNodes.has(sid)) continue;
    visited.add(sid);
    result.set(sid, { hops: 0, sourceId: sid, firstFeature: null });
    queue.push({ nodeId: sid, hops: 0, sourceId: sid, firstFeature: null });
  }

  let head = 0;
  while (head < queue.length) {
    const curr = queue[head++];
    if (curr.hops >= 6) continue;

    if (graph.itemNodes.has(curr.nodeId)) {
      const features = graph.itemToFeatures.get(curr.nodeId);
      if (!features) continue;
      for (const feat of features) {
        if (!visited.has(feat)) {
          visited.add(feat);
          queue.push({
            nodeId: feat,
            hops: curr.hops + 1,
            sourceId: curr.sourceId,
            firstFeature: curr.firstFeature ?? feat,
          });
        }
      }
    } else {
      const items = graph.featureToItems.get(curr.nodeId);
      if (!items) continue;
      for (const nextItemId of items) {
        if (!visited.has(nextItemId)) {
          visited.add(nextItemId);
          const nextHops = curr.hops + 1;
          result.set(nextItemId, {
            hops: nextHops,
            sourceId: curr.sourceId,
            firstFeature: curr.firstFeature ?? curr.nodeId,
          });
          queue.push({
            nodeId: nextItemId,
            hops: nextHops,
            sourceId: curr.sourceId,
            firstFeature: curr.firstFeature ?? curr.nodeId,
          });
        }
      }
    }
  }

  return result;
}

/**
 * AI-Driven Spotlight Engine:
 * Analyzes each un-watched item's bipartite graph distance to both popular hub titles
 * and the user's personal taste anchors, rotating deterministically each day to surface 3 picks.
 */
export function getDailyAiSpotlight(
  graph: PlotlineGraph,
  userId: string,
  count = 3,
  dateKey = getLocalDateKey()
): SpotlightRecommendation[] {
  const allItems = Array.from(graph.itemNodes.values());
  if (allItems.length === 0) return [];

  // 1. Exclude watched, in-progress, and completed titles
  const excludedIds = new Set<string>();
  const userAnchorIds: string[] = [];
  const interactions = graph.getUserInteractionsList(userId);

  for (const { item, edge } of interactions) {
    const isWatched =
      edge.status === ItemStatus.COMPLETED ||
      edge.status === ItemStatus.IN_PROGRESS ||
      (edge.watchProgress ?? 0) > 0 ||
      Boolean(edge.lastWatchedAt);

    if (isWatched) {
      excludedIds.add(item.itemId);
    }
    if (edge.isLiked || (edge.rating !== null && edge.rating >= 4) || isWatched) {
      userAnchorIds.push(item.itemId);
    }
  }

  // 2. Identify top popular titles in the bipartite graph
  const popularityRanked = [...allItems].sort(
    (a, b) =>
      (b.popularityScore ?? b.rating * (b.curatorCount ?? 100) * 18) -
      (a.popularityScore ?? a.rating * (a.curatorCount ?? 100) * 18)
  );
  const topPopular = popularityRanked.slice(0, 12);
  const topPopularIds = new Set(topPopular.map((p) => p.itemId));

  // 3. Multi-source bipartite distances from the user's taste graph
  const userDistMap = computeMultiSourceBipartiteDistance(graph, userAnchorIds);

  // 4. Filter un-watched candidates (prefer watchable Video Box titles first)
  let candidates = allItems.filter(
    (item) => item.mediaType === MediaType.MOVIE && !excludedIds.has(item.itemId)
  );
  if (candidates.length < count) {
    candidates = allItems.filter((item) => !excludedIds.has(item.itemId));
  }

  const scored: (SpotlightRecommendation & { _sortScore: number })[] = [];

  for (const cand of candidates) {
    const candFeatures = graph.itemToFeatures.get(cand.itemId) ?? new Set<string>();

    // Distance to closest user taste anchor
    const userDist = userDistMap.get(cand.itemId);
    let bestUserJaccard: JaccardDetail = {
      score: 0,
      intersectionCount: 0,
      unionCount: 0,
      sharedFeatures: [],
    };
    let bestUserAnchorItem = userDist?.sourceId
      ? graph.itemNodes.get(userDist.sourceId) ?? null
      : null;

    for (const anchorId of userAnchorIds) {
      const anchorFeatures = graph.itemToFeatures.get(anchorId);
      if (!anchorFeatures) continue;
      const j = computeJaccardSimilarity(anchorFeatures, candFeatures);
      if (j.score > bestUserJaccard.score) {
        bestUserJaccard = j;
        bestUserAnchorItem = graph.itemNodes.get(anchorId) ?? bestUserAnchorItem;
      }
    }

    // Distance & overlap to closest *other* popular title in the graph
    let bestPopScore = -1;
    let bestPopAnchor: MediaItem = topPopular[0];
    let bestPopHops = 4;
    let bestPopShared: string[] = [];

    for (const pop of topPopular) {
      if (pop.itemId === cand.itemId) continue;
      const popFeatures = graph.itemToFeatures.get(pop.itemId);
      if (!popFeatures) continue;
      const j = computeJaccardSimilarity(popFeatures, candFeatures);
      const popHops = j.intersectionCount > 0 ? 2 : 4;
      const popMetric = (j.intersectionCount > 0 ? 20 : 0) + j.score * 50 + pop.rating;
      if (popMetric > bestPopScore) {
        bestPopScore = popMetric;
        bestPopAnchor = pop;
        bestPopHops = popHops;
        bestPopShared = j.sharedFeatures;
      }
    }

    const userHops = userDist ? Math.max(2, userDist.hops) : null;
    const userHopBonus =
      userHops === null
        ? 18
        : userHops <= 2
        ? 42
        : userHops <= 4
        ? 28
        : 14;

    const jaccardScore = bestUserJaccard.score * 46;
    const popularDistanceBonus = bestPopHops <= 2 ? 22 : 11;
    const popularityHubBonus = topPopularIds.has(cand.itemId)
      ? 10
      : Math.min(8, (cand.rating / 5) * 6 + ((cand.curatorCount ?? 120) / 450) * 2);

    const dailyJitter = deterministicHash01(`${dateKey}:${userId}:${cand.itemId}`) * 7.5;

    const rawRelevance = Math.min(
      98.8,
      Math.max(71.4, userHopBonus + jaccardScore + popularDistanceBonus + popularityHubBonus + 12)
    );
    const sortScore = rawRelevance + dailyJitter;

    const combinedTraits = Array.from(
      new Set([
        ...bestUserJaccard.sharedFeatures.map(cleanFeatureLabel),
        ...bestPopShared.map(cleanFeatureLabel),
        ...cand.genres,
        ...cand.moods,
      ])
    ).slice(0, 3);

    const anchorTitle = bestUserAnchorItem?.title ?? bestPopAnchor.title;
    const bridgeDesc =
      bestUserAnchorItem && userHops !== null
        ? `${userHops} graph hops from ${bestUserAnchorItem.title} & ${bestPopHops} hops from ${bestPopAnchor.title}`
        : `${bestPopHops} graph hops from popular hub ${bestPopAnchor.title}`;

    scored.push({
      item: cand,
      relevanceScore: Math.round(rawRelevance * 10) / 10,
      graphHopsToUser: userHops,
      graphHopsToPopular: bestPopHops,
      anchorTitle,
      popularAnchorTitle: bestPopAnchor.title,
      bridgeTraits: combinedTraits,
      explanation: `${bridgeDesc} via ${combinedTraits.slice(0, 2).join(' · ')}.`,
      _sortScore: sortScore,
    });
  }

  scored.sort((a, b) => b._sortScore - a._sortScore || b.item.rating - a.item.rating);

  // Pick top `count` while encouraging distinct genres/categories when available
  const picked: SpotlightRecommendation[] = [];
  const usedCategories = new Set<string>();

  for (const entry of scored) {
    if (picked.length >= count) break;
    const catKey = entry.item.videoBoxCategory ?? entry.item.genres[0] ?? entry.item.mediaType;
    if (!usedCategories.has(catKey) || scored.length - picked.length <= count) {
      usedCategories.add(catKey);
      const { _sortScore: _unused, ...clean } = entry;
      picked.push(clean);
    }
  }

  if (picked.length < count) {
    const pickedIds = new Set(picked.map((p) => p.item.itemId));
    for (const entry of scored) {
      if (picked.length >= count) break;
      if (!pickedIds.has(entry.item.itemId)) {
        const { _sortScore: _unused, ...clean } = entry;
        picked.push(clean);
      }
    }
  }

  return picked;
}

