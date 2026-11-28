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
      const reasonText = `Shares ${cleanTags.length} graph trait${
        cleanTags.length === 1 ? '' : 's'
      } with ${targetItem.title}: ${cleanTags.slice(0, 3).join(', ')}`;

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
  const seedItems = graph.getUserLikedItems(userId);
  const completedIds = graph.getUserCompletedItemIds(userId);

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
          : 'Cold-start top pick · Like any title to unlock multi-seed graph paths',
      sharedTags: [...item.genres.slice(0, 2), ...item.moods.slice(0, 2)],
      seedSources: [],
    }));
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

    for (const seed of seedItems) {
      const seedFeatures = graph.itemToFeatures.get(seed.itemId);
      if (!seedFeatures) continue;
      const j = computeJaccardSimilarity(seedFeatures, candFeatures);
      if (j.score > bestJaccard.score) {
        bestJaccard = j;
        bestSeedTitle = seed.title;
      }
    }

    // Bonus multiplier for matching multiple liked seed items
    const seedCountBonus = 1.0 + 0.16 * (data.seedAttributions.size - 1);
    let finalScore = Math.min(99.0, bestJaccard.score * 100 * seedCountBonus + 18);

    if (feedTab === 'New This Week' && candItem.year >= 2022) {
      finalScore = Math.min(99.0, finalScore + 8);
    } else if (feedTab === 'Treasures' && (candItem.curatorCount ?? 999) < 180) {
      finalScore = Math.min(99.0, finalScore + 9);
    } else if (feedTab === 'Trending' && candItem.rating >= 4.6) {
      finalScore = Math.min(99.0, finalScore + 6);
    }

    // Order seed sources by most shared traits
    const seedsOrdered = Array.from(data.seedAttributions.entries())
      .sort((a, b) => b[1].length - a[1].length)
      .map((entry) => entry[0]);

    let reasonText = 'Based on your Taste DNA graph';
    if (seedsOrdered.length >= 2) {
      reasonText = `Because you liked ${seedsOrdered[0]} and ${seedsOrdered[1]}`;
    } else if (seedsOrdered.length === 1) {
      reasonText = `Because you liked ${seedsOrdered[0]}`;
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

