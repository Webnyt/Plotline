/**
 * Plotline Graph Analytics Engine
 * Computes Taste DNA out-degree distributions, executes BFS cross-media pathfinding,
 * and builds local bipartite subgraphs for visualization.
 */

import {
  MediaType,
  ItemStatus,
  BridgePathResult,
  StepTrace,
  cleanFeatureLabel,
  getFeatureKind,
} from './schema';
import { PlotlineGraph } from './graph';

export interface TasteDNA {
  mediaPercentages: Record<MediaType, number>;
  mediaCounts: Record<MediaType, number>;
  topGenres: { name: string; count: number }[];
  topMoods: { name: string; count: number }[];
  totalInteractions: number;
  likedCount: number;
  completedCount: number;
  avgRating: number | null;
}

/**
 * Calculates live out-degree distribution across media categories and feature nodes.
 * Complexity: O(|E_user|)
 */
export function computeTasteDNA(graph: PlotlineGraph, userId: string): TasteDNA {
  const typeCounts: Record<MediaType, number> = {
    [MediaType.MOVIE]: 0,
    [MediaType.BOOK]: 0,
    [MediaType.PODCAST]: 0,
  };
  const genreCounts = new Map<string, number>();
  const moodCounts = new Map<string, number>();

  const interactions = graph.getUserInteractionsList(userId);
  let likedCount = 0;
  let completedCount = 0;
  let ratingSum = 0;
  let ratingCount = 0;

  for (const { item, edge } of interactions) {
    typeCounts[item.mediaType] += 1;
    if (edge.isLiked) likedCount += 1;
    if (edge.status === ItemStatus.COMPLETED) completedCount += 1;
    if (edge.rating !== null && edge.rating > 0) {
      ratingSum += edge.rating;
      ratingCount += 1;
    }
    for (const g of item.genres) {
      genreCounts.set(g, (genreCounts.get(g) ?? 0) + 1);
    }
    for (const m of item.moods) {
      moodCounts.set(m, (moodCounts.get(m) ?? 0) + 1);
    }
  }

  const total = interactions.length;
  const mediaPercentages: Record<MediaType, number> =
    total === 0
      ? {
          [MediaType.MOVIE]: 0,
          [MediaType.BOOK]: 0,
          [MediaType.PODCAST]: 0,
        }
      : {
          [MediaType.MOVIE]: Math.round((typeCounts[MediaType.MOVIE] / total) * 100),
          [MediaType.BOOK]: Math.round((typeCounts[MediaType.BOOK] / total) * 100),
          [MediaType.PODCAST]: Math.round((typeCounts[MediaType.PODCAST] / total) * 100),
        };

  // Ensure percentages sum cleanly to 100 when total > 0
  if (total > 0) {
    const sum =
      mediaPercentages[MediaType.MOVIE] +
      mediaPercentages[MediaType.BOOK] +
      mediaPercentages[MediaType.PODCAST];
    if (sum !== 100) {
      const largest = (Object.keys(typeCounts) as MediaType[]).sort(
        (a, b) => typeCounts[b] - typeCounts[a]
      )[0];
      mediaPercentages[largest] += 100 - sum;
    }
  }

  const topGenres = Array.from(genreCounts.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 6)
    .map(([name, count]) => ({ name, count }));

  const topMoods = Array.from(moodCounts.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 6)
    .map(([name, count]) => ({ name, count }));

  return {
    mediaPercentages,
    mediaCounts: typeCounts,
    topGenres,
    topMoods,
    totalInteractions: total,
    likedCount,
    completedCount,
    avgRating: ratingCount > 0 ? Math.round((ratingSum / ratingCount) * 10) / 10 : null,
  };
}

/**
 * Breadth-First Search over bipartite nodes (V_Title U V_Feature)
 * to find the shortest conceptual path between any two media items across formats.
 * Complexity: O(|V| + |E|)
 */
export function findMediaBridgeBFS(
  graph: PlotlineGraph,
  startItemId: string,
  targetItemId: string
): BridgePathResult {
  if (!graph.itemNodes.has(startItemId) || !graph.itemNodes.has(targetItemId)) {
    return {
      startItemId,
      targetItemId,
      pathFound: false,
      pathNodes: [],
      humanPath: [],
      stepTraces: [],
      hops: 0,
      visitedCount: 0,
    };
  }

  if (startItemId === targetItemId) {
    const item = graph.itemNodes.get(startItemId)!;
    return {
      startItemId,
      targetItemId,
      pathFound: true,
      pathNodes: [startItemId],
      humanPath: [`[${item.mediaType}] ${item.title}`],
      stepTraces: [
        {
          stepNumber: 1,
          currentNode: item.title,
          nodeId: startItemId,
          nodeType: 'ITEM',
          explanation: `Start and target are the same title: ${item.title}.`,
          queueSize: 0,
        },
      ],
      hops: 0,
      visitedCount: 1,
    };
  }

  const queue: string[][] = [[startItemId]];
  const visited = new Set<string>([startItemId]);
  const stepTraces: StepTrace[] = [];
  let stepCounter = 1;
  let foundPath: string[] = [];

  while (queue.length > 0) {
    const path = queue.shift()!;
    const currNode = path[path.length - 1];

    if (currNode === targetItemId) {
      const targetItem = graph.itemNodes.get(targetItemId)!;
      stepTraces.push({
        stepNumber: stepCounter++,
        currentNode: targetItem.title,
        nodeId: targetItemId,
        nodeType: 'ITEM',
        explanation: `Target reached! Shortest bipartite path found in ${path.length - 1} hops.`,
        queueSize: queue.length,
      });
      foundPath = path;
      break;
    }

    if (graph.itemNodes.has(currNode)) {
      const item = graph.itemNodes.get(currNode)!;
      const features = Array.from(graph.itemToFeatures.get(currNode) ?? []).sort();
      stepTraces.push({
        stepNumber: stepCounter++,
        currentNode: item.title,
        nodeId: currNode,
        nodeType: 'ITEM',
        explanation: `Inspecting ${features.length} feature edges from "${item.title}"`,
        queueSize: queue.length,
      });

      for (const feat of features) {
        if (!visited.has(feat)) {
          visited.add(feat);
          queue.push([...path, feat]);
        }
      }
    } else {
      const items = Array.from(graph.featureToItems.get(currNode) ?? []).sort();
      const featClean = cleanFeatureLabel(currNode);
      const featKind = getFeatureKind(currNode);
      stepTraces.push({
        stepNumber: stepCounter++,
        currentNode: featClean,
        nodeId: currNode,
        nodeType: 'FEATURE',
        explanation: `Traversing ${featKind} hub "${featClean}" -> ${items.length} connected titles`,
        queueSize: queue.length,
      });

      for (const nextItemId of items) {
        if (!visited.has(nextItemId)) {
          visited.add(nextItemId);
          queue.push([...path, nextItemId]);
        }
      }
    }
  }

  if (foundPath.length === 0) {
    return {
      startItemId,
      targetItemId,
      pathFound: false,
      pathNodes: [],
      humanPath: [],
      stepTraces: stepTraces.slice(0, 18),
      hops: 0,
      visitedCount: visited.size,
    };
  }

  const humanPath = foundPath.map((node) => {
    const item = graph.itemNodes.get(node);
    if (item) {
      const shortType =
        item.mediaType === MediaType.MOVIE
          ? 'TV/Film'
          : item.mediaType === MediaType.BOOK
          ? 'Book'
          : 'Podcast';
      return `[${shortType}] ${item.title}`;
    }
    return `(${cleanFeatureLabel(node)})`;
  });

  return {
    startItemId,
    targetItemId,
    pathFound: true,
    pathNodes: foundPath,
    humanPath,
    stepTraces: stepTraces.slice(0, 18),
    hops: foundPath.length - 1,
    visitedCount: visited.size,
  };
}

export interface SubgraphNode {
  id: string;
  label: string;
  kind: 'CENTER_ITEM' | 'NEIGHBOR_ITEM' | 'FEATURE';
  mediaType?: MediaType;
  featureKind?: 'genre' | 'mood' | 'creator' | 'actor';
  degree: number;
}

export interface SubgraphEdge {
  source: string;
  target: string;
}

/**
 * Extracts a clean 2-hop bipartite neighborhood around a focal MediaItem for SVG rendering.
 */
export function getLocalBipartiteSubgraph(
  graph: PlotlineGraph,
  centerItemId: string,
  maxFeatures = 6,
  maxNeighbors = 6
): { nodes: SubgraphNode[]; edges: SubgraphEdge[] } {
  const center = graph.itemNodes.get(centerItemId);
  if (!center) return { nodes: [], edges: [] };

  const nodes: SubgraphNode[] = [
    {
      id: center.itemId,
      label: center.title,
      kind: 'CENTER_ITEM',
      mediaType: center.mediaType,
      degree: graph.itemToFeatures.get(center.itemId)?.size ?? 0,
    },
  ];
  const edges: SubgraphEdge[] = [];

  const allFeats = Array.from(graph.itemToFeatures.get(centerItemId) ?? [])
    .sort((a, b) => {
      // Prioritize moods and genres with high cross-media connectivity
      const degA = graph.featureToItems.get(a)?.size ?? 0;
      const degB = graph.featureToItems.get(b)?.size ?? 0;
      return degB - degA;
    })
    .slice(0, maxFeatures);

  const neighborCounts = new Map<string, { count: number; viaFeatures: string[] }>();

  for (const feat of allFeats) {
    const connected = graph.featureToItems.get(feat) ?? new Set();
    nodes.push({
      id: feat,
      label: cleanFeatureLabel(feat),
      kind: 'FEATURE',
      featureKind: getFeatureKind(feat),
      degree: connected.size,
    });
    edges.push({ source: center.itemId, target: feat });

    for (const neighborId of connected) {
      if (neighborId === centerItemId) continue;
      if (!neighborCounts.has(neighborId)) {
        neighborCounts.set(neighborId, { count: 0, viaFeatures: [] });
      }
      const entry = neighborCounts.get(neighborId)!;
      entry.count += 1;
      entry.viaFeatures.push(feat);
    }
  }

  // Pick diverse cross-media neighbors with highest feature overlap
  const topNeighbors = Array.from(neighborCounts.entries())
    .sort((a, b) => {
      const itemA = graph.itemNodes.get(a[0]);
      const itemB = graph.itemNodes.get(b[0]);
      const crossA = itemA && itemA.mediaType !== center.mediaType ? 1 : 0;
      const crossB = itemB && itemB.mediaType !== center.mediaType ? 1 : 0;
      return b[1].count + crossB - (a[1].count + crossA);
    })
    .slice(0, maxNeighbors);

  for (const [neighborId, info] of topNeighbors) {
    const item = graph.itemNodes.get(neighborId);
    if (!item) continue;
    nodes.push({
      id: neighborId,
      label: item.title,
      kind: 'NEIGHBOR_ITEM',
      mediaType: item.mediaType,
      degree: graph.itemToFeatures.get(neighborId)?.size ?? 0,
    });
    for (const feat of info.viaFeatures) {
      edges.push({ source: feat, target: neighborId });
    }
  }

  return { nodes, edges };
}

export interface TasteVelocityPoint {
  date: Date;
  dateKey: string;
  dateLabel: string;
  dailyInteractions: number;
  cumulativeTotal: number;
  completedDaily: number;
}

export interface TasteVelocitySummary {
  points: TasteVelocityPoint[];
  totalEdges: number;
  recent7dGain: number;
  window30dGain: number;
  peakDaily: number;
}

function toLocalDayKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * Computes a 30-day Taste Velocity time-series from the user's directed graph interactions.
 * Complexity: O(|E_user| + D) where D = 30 days.
 */
export function computeTasteVelocity(
  graph: PlotlineGraph,
  userId: string,
  days = 30
): TasteVelocitySummary {
  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const windowStart = new Date(startOfToday);
  windowStart.setDate(windowStart.getDate() - (days - 1));

  const dailyCounts = new Map<string, number>();
  const completedDailyCounts = new Map<string, number>();
  let preWindowBaseline = 0;

  const interactions = graph.getUserInteractionsList(userId);
  for (const { edge } of interactions) {
    const rawDate = edge.updatedAt ? new Date(edge.updatedAt) : startOfToday;
    const validDate = Number.isNaN(rawDate.getTime()) ? startOfToday : rawDate;
    const normalized = new Date(
      validDate.getFullYear(),
      validDate.getMonth(),
      validDate.getDate()
    );

    if (normalized < windowStart) {
      preWindowBaseline += 1;
    } else if (normalized <= startOfToday) {
      const key = toLocalDayKey(normalized);
      dailyCounts.set(key, (dailyCounts.get(key) ?? 0) + 1);
      if (edge.status === ItemStatus.COMPLETED) {
        completedDailyCounts.set(key, (completedDailyCounts.get(key) ?? 0) + 1);
      }
    } else {
      // Clamp future clock skew into today
      const key = toLocalDayKey(startOfToday);
      dailyCounts.set(key, (dailyCounts.get(key) ?? 0) + 1);
    }
  }

  const points: TasteVelocityPoint[] = [];
  let runningTotal = preWindowBaseline;
  let recent7dGain = 0;
  let window30dGain = 0;
  let peakDaily = 0;

  for (let i = 0; i < days; i++) {
    const d = new Date(windowStart);
    d.setDate(windowStart.getDate() + i);
    const key = toLocalDayKey(d);
    const daily = dailyCounts.get(key) ?? 0;
    const completedDaily = completedDailyCounts.get(key) ?? 0;

    runningTotal += daily;
    window30dGain += daily;
    if (i >= days - 7) {
      recent7dGain += daily;
    }
    if (daily > peakDaily) {
      peakDaily = daily;
    }

    points.push({
      date: d,
      dateKey: key,
      dateLabel: d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
      dailyInteractions: daily,
      cumulativeTotal: runningTotal,
      completedDaily,
    });
  }

  return {
    points,
    totalEdges: runningTotal,
    recent7dGain,
    window30dGain,
    peakDaily,
  };
}
