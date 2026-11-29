import React, { useMemo } from 'react';
import { MediaItem, RecommendationCard } from '../core/schema';
import { PlotlineGraph } from '../core/graph';
import { getGraphRecommendations, isMovie } from '../core/recommender';
import { UpNextRow } from './UpNextRow';
import { BigRecommendationRow } from './BigRecommendationRow';

interface HomeDiscoveryProps {
  graph: PlotlineGraph;
  userId: string;
  /** itemId -> distinct viewers this week from the server (all users). */
  serverTrending: Map<string, number>;
  onWatch: (item: MediaItem) => void;
  onSkip: (itemId: string) => void;
  onSelect: (item: MediaItem) => void;
  onExploreFeature: (featureKey: string) => void;
  onOpenStarterPicks: () => void;
  /** Active Home category ("Home", "African", ...) and its filter. */
  channel?: string;
  channelFilter?: (item: MediaItem) => boolean;
}

/**
 * Top of Home: "Recommended For You" (graph traversal, top 10),
 * "Trending this week" (most WATCHED edges in 7 days) and genre nodes to browse.
 */
export const HomeDiscovery: React.FC<HomeDiscoveryProps> = ({
  graph,
  userId,
  serverTrending,
  onWatch,
  onSkip,
  onSelect,
  onExploreFeature,
  onOpenStarterPicks,
  channel = 'Home',
  channelFilter,
}) => {
  const isHome = channel === 'Home';
  // On Home we show movies; in a category we show that category's titles.
  const inScope = useMemo(
    () => (item: MediaItem) => (isHome || !channelFilter ? isMovie(item) : channelFilter(item)),
    [isHome, channelFilter]
  );
  const hasTaste = useMemo(() => graph.getTasteSignals(userId).length > 0, [graph, userId]);

  const recommended = useMemo(
    () =>
      isHome
        ? getGraphRecommendations(graph, userId, { topK: 10, moviesOnly: true })
        : getGraphRecommendations(graph, userId, { topK: 200 }).filter((c) => inScope(c.item)).slice(0, 10),
    [graph, userId, isHome, inScope]
  );

  // Trending = server counts (everyone) + local demo activity, most watched first.
  const trending = useMemo(() => {
    const counts = new Map(serverTrending);
    for (const [id, n] of graph.getWatchCountsSince(7)) {
      if (!serverTrending.has(id)) counts.set(id, n);
    }
    const watched: RecommendationCard[] = Array.from(counts.entries())
      .map(([id, n]) => ({ item: graph.itemNodes.get(id), n }))
      .filter((x): x is { item: MediaItem; n: number } => Boolean(x.item) && inScope(x.item!))
      .sort((a, b) => b.n - a.n || (b.item.popularityScore ?? 0) - (a.item.popularityScore ?? 0))
      .map(({ item, n }) => ({
        item,
        matchScore: 0,
        reasonText: `${n} watch${n === 1 ? '' : 'es'} this week`,
        sharedTags: [],
        seedSources: [],
      }));
    if (watched.length >= 6) return { cards: watched.slice(0, 10), live: true };
    // Not enough activity yet: top up with the most popular movies.
    const seen = new Set(watched.map((c) => c.item.itemId));
    const popular = Array.from(graph.itemNodes.values())
      .filter((i) => inScope(i) && !seen.has(i.itemId))
      .sort((a, b) => (b.popularityScore ?? 0) - (a.popularityScore ?? 0))
      .slice(0, 10 - watched.length)
      .map((item) => ({ item, matchScore: 0, reasonText: 'Popular right now', sharedTags: [], seedSources: [] }));
    return { cards: [...watched, ...popular], live: watched.length > 0 };
  }, [graph, serverTrending, inScope]);

  // Genre nodes with how many movies hang off each one.
  const genres = useMemo(() => {
    const counts = new Map<string, number>();
    for (const item of graph.itemNodes.values()) {
      if (!inScope(item)) continue;
      for (const g of item.genres) counts.set(g, (counts.get(g) ?? 0) + 1);
    }
    return Array.from(counts.entries())
      .filter(([, n]) => n >= (isHome ? 2 : 1))
      .sort((a, b) => b[1] - a[1]);
  }, [graph, inScope, isHome]);

  return (
    <div className="space-y-5 mb-6">
      {hasTaste && recommended.length === 0 ? null : hasTaste ? (
        <BigRecommendationRow
          title={isHome ? 'Recommended For You' : `Recommended For You in ${channel}`}
          subtitle="Picked from the actors, directors and kinds of movies you watch and like"
          cards={recommended}
          onWatch={onWatch}
          onSkip={onSkip}
          onSelect={onSelect}
        />
      ) : (
        <div className="rounded-2xl border border-slate-200 bg-white px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <p className="text-sm font-bold text-slate-900">New here? Answer 3 quick questions</p>
            <p className="text-xs text-slate-500">
              Tell us what you like and we'll pick your first movies.
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenStarterPicks}
            className="min-h-[40px] px-4 rounded-xl bg-[#FF5A5F] text-white text-xs font-bold self-start sm:self-auto"
          >
            Get my picks
          </button>
        </div>
      )}

      <UpNextRow
        title={isHome ? 'Trending this week' : `Trending in ${channel}`}
        subtitle={trending.live ? 'The movies people watched most in the last 7 days' : 'Popular right now'}
        cards={trending.cards}
        onWatch={onWatch}
        onSelect={onSelect}
        badge={(c, i) => `#${i + 1} · ${c.reasonText}`}
      />

      {genres.length > 0 && (
      <section className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5" aria-label="Browse by genre">
        <h2 className="text-base sm:text-lg font-extrabold text-slate-900 mb-3">Browse by genre</h2>
        <div className="flex flex-wrap gap-2">
          {genres.map(([genre, n]) => (
            <button
              key={genre}
              type="button"
              onClick={() => onExploreFeature(`genre:${genre}`)}
              className="min-h-[36px] px-3.5 rounded-full bg-slate-100 hover:bg-[#FF5A5F] hover:text-white text-sm font-semibold text-slate-700 transition-colors"
            >
              {genre} <span className="opacity-60 tabular-nums">{n}</span>
            </button>
          ))}
        </div>
      </section>
      )}
    </div>
  );
};
