import React, { useState, useMemo } from 'react';
import {
  Search,
  Play,
  Heart,
  Bookmark,
  Sparkles,
  GitBranch,
  X,
} from 'lucide-react';
import {
  MediaItem,
  MediaType,
  ItemStatus,
  VideoBoxCategory,
  VideoRegion,
  RecommendationCard,
  cleanFeatureLabel,
} from '../core/schema';
import { PlotlineGraph } from '../core/graph';
import { getSimilarItems, getItemsByTagHub } from '../core/recommender';
import { MediaPoster } from './MediaPoster';

export type LibraryCategoryTab =
  | 'ALL'
  | VideoBoxCategory
  | 'Books'
  | 'Podcasts';

type TimePeriodFilter =
  | 'All Time Periods'
  | '2026'
  | '2025'
  | '2024'
  | '2023'
  | '2021'
  | '2020'
  | '2019'
  | '2018'
  | 'Classic';

type SortFilter = 'Popularity' | 'Recent' | 'High Rating';

interface LibraryViewProps {
  graph: PlotlineGraph;
  userId: string;
  activeCategory: LibraryCategoryTab;
  pivotItemId: string | null;
  activeFeatureKey: string | null;
  initialQuery: string;
  onSetCategory: (cat: LibraryCategoryTab) => void;
  onSetPivotItem: (itemId: string | null) => void;
  onSetActiveFeature: (featureKey: string | null) => void;
  onSetQuery: (q: string) => void;
  onWatchItem: (item: MediaItem) => void;
  onSelectItem: (item: MediaItem) => void;
  onToggleLike: (itemId: string) => void;
  onCycleStatus: (itemId: string) => void;
  onInspectInGraph: (itemId: string) => void;
}

const CATEGORY_TABS: LibraryCategoryTab[] = [
  'ALL',
  'TV Series',
  'Shorts',
  'Movie',
  'Anime',
  'Variety Show',
  'Talk Show',
  'Documentary',
  'Books',
  'Podcasts',
];

const REGIONS: ('All regions' | VideoRegion)[] = [
  'All regions',
  'America',
  'Korea',
  'U.K',
  'Japan',
  'Africa',
  'Thailand',
  'Other',
];

const GENRE_FILTERS = [
  'All Categories',
  'Drama',
  'Action',
  'Romance',
  'Fantasy',
  'Suspense',
  'Sci-Fi',
  'Animation',
  'Crime',
  'Comedy',
  'Thriller',
];

const TIME_PERIODS: TimePeriodFilter[] = [
  'All Time Periods',
  '2026',
  '2025',
  '2024',
  '2023',
  '2021',
  '2020',
  '2019',
  '2018',
  'Classic',
];

const SORT_OPTIONS: SortFilter[] = ['Popularity', 'Recent', 'High Rating'];

export const LibraryView: React.FC<LibraryViewProps> = ({
  graph,
  userId,
  activeCategory,
  pivotItemId,
  activeFeatureKey,
  initialQuery,
  onSetCategory,
  onSetPivotItem,
  onSetActiveFeature,
  onSetQuery,
  onWatchItem,
  onSelectItem,
  onToggleLike,
  onCycleStatus,
  onInspectInGraph,
}) => {
  const [regionFilter, setRegionFilter] = useState<'All regions' | VideoRegion>('All regions');
  const [genreFilter, setGenreFilter] = useState<string>('All Categories');
  const [timeFilter, setTimeFilter] = useState<TimePeriodFilter>('All Time Periods');
  const [sortBy, setSortBy] = useState<SortFilter>('Popularity');

  const allItems = useMemo(() => Array.from(graph.itemNodes.values()), [graph]);
  const pivotItem = pivotItemId ? graph.itemNodes.get(pivotItemId) ?? null : null;

  const results: RecommendationCard[] = useMemo(() => {
    if (pivotItemId && pivotItem) {
      return getSimilarItems(graph, pivotItemId, 'All', 0.05, 60);
    }

    if (activeFeatureKey) {
      return getItemsByTagHub(graph, activeFeatureKey, 'All');
    }

    const q = initialQuery.trim().toLowerCase();

    const filtered = allItems.filter((item) => {
      // Category tab matching
      if (activeCategory === 'Books') {
        if (item.mediaType !== MediaType.BOOK) return false;
      } else if (activeCategory === 'Podcasts') {
        if (item.mediaType !== MediaType.PODCAST) return false;
      } else if (activeCategory !== 'ALL') {
        if (item.mediaType !== MediaType.MOVIE) return false;
        if (item.videoBoxCategory !== activeCategory) return false;
      }

      // Region filter
      if (regionFilter !== 'All regions') {
        if (item.region !== regionFilter) return false;
      }

      // Genre filter
      if (genreFilter !== 'All Categories') {
        const hasGenre =
          item.genres.some((g) => g.toLowerCase() === genreFilter.toLowerCase()) ||
          item.moods.some((m) => m.toLowerCase() === genreFilter.toLowerCase());
        if (!hasGenre) return false;
      }

      // Time Period filter
      if (timeFilter !== 'All Time Periods') {
        if (timeFilter === 'Classic') {
          if (item.year >= 2018) return false;
        } else if (String(item.year) !== timeFilter) {
          return false;
        }
      }

      // Search query
      if (q) {
        const hit =
          item.title.toLowerCase().includes(q) ||
          item.creator.toLowerCase().includes(q) ||
          (item.cast ?? []).some((a) => a.toLowerCase().includes(q)) ||
          item.genres.some((g) => g.toLowerCase().includes(q)) ||
          item.moods.some((m) => m.toLowerCase().includes(q)) ||
          (item.region && item.region.toLowerCase().includes(q)) ||
          (item.videoBoxCategory && item.videoBoxCategory.toLowerCase().includes(q));
        if (!hit) return false;
      }

      return true;
    });

    const sorted = [...filtered].sort((a, b) => {
      if (sortBy === 'Recent') {
        return b.year - a.year || (b.popularityScore ?? 0) - (a.popularityScore ?? 0);
      }
      if (sortBy === 'High Rating') {
        return b.rating - a.rating || (b.popularityScore ?? 0) - (a.popularityScore ?? 0);
      }
      return (
        (b.popularityScore ?? b.rating * 8000) - (a.popularityScore ?? a.rating * 8000)
      );
    });

    return sorted.map((item) => ({
      item,
      matchScore: Math.round(item.rating * 19.5),
      reasonText: `${item.videoBoxCategory ?? item.mediaType} · ${item.genres
        .slice(0, 2)
        .join(', ')}`,
      sharedTags: [...item.genres, ...item.moods],
      seedSources: [],
    }));
  }, [
    allItems,
    activeCategory,
    regionFilter,
    genreFilter,
    timeFilter,
    sortBy,
    initialQuery,
    pivotItemId,
    pivotItem,
    activeFeatureKey,
    graph,
  ]);

  // Search across Actor, Director and Genre nodes, not only titles.
  const nodeMatches = useMemo(() => {
    const q = initialQuery.trim().toLowerCase();
    if (q.length < 2) return [];
    const kinds: Record<string, string> = { actor: 'Actor', creator: 'Director', genre: 'Genre' };
    const out: { key: string; label: string; kind: string; count: number }[] = [];
    for (const [key, items] of graph.featureToItems.entries()) {
      const prefix = key.slice(0, key.indexOf(':'));
      const label = key.slice(key.indexOf(':') + 1);
      if (!kinds[prefix] || !label.toLowerCase().includes(q)) continue;
      out.push({ key, label, kind: kinds[prefix], count: items.size });
    }
    return out.sort((a, b) => b.count - a.count).slice(0, 8);
  }, [initialQuery, graph]);

  const clearAllFilters = () => {
    onSetCategory('ALL');
    setRegionFilter('All regions');
    setGenreFilter('All Categories');
    setTimeFilter('All Time Periods');
    setSortBy('Popularity');
    onSetPivotItem(null);
    onSetActiveFeature(null);
    onSetQuery('');
  };

  return (
    <div className="space-y-5">
      {/* Top Library Category Tabs + 4-Row Multi-Dimensional Filter Matrix (Screenshots 3-9) */}
      <section className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 space-y-4">
        {/* Search Row */}
        <div className="flex flex-col md:flex-row md:items-center gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={pivotItem ? `Similar to ${pivotItem.title}` : initialQuery}
              onChange={(e) => {
                if (pivotItem) onSetPivotItem(null);
                if (activeFeatureKey) onSetActiveFeature(null);
                onSetQuery(e.target.value);
              }}
              placeholder="Search movies, actors, directors or genres"
              className="w-full h-11 pl-10 pr-10 rounded-xl bg-slate-100/80 border border-slate-200 text-sm text-slate-900 placeholder:text-slate-500 focus:outline-none focus:bg-white focus:border-[#FF5A5F]"
            />
            {(pivotItem || activeFeatureKey || initialQuery) && (
              <button
                type="button"
                aria-label="Clear search and graph filters"
                onClick={() => {
                  onSetPivotItem(null);
                  onSetActiveFeature(null);
                  onSetQuery('');
                }}
                className="absolute right-2 top-1/2 -translate-y-1/2 w-8 h-8 rounded-lg flex items-center justify-center text-slate-400 hover:text-slate-800 hover:bg-slate-200/70"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={clearAllFilters}
            className="min-h-[40px] px-3.5 rounded-xl border border-slate-200 text-xs font-semibold text-slate-600 hover:text-[#FF5A5F] hover:border-[#FF5A5F] transition-colors shrink-0 self-start md:self-auto"
          >
            Reset Filters
          </button>
        </div>

        {/* Matching actor / director / genre nodes for the search text */}
        {nodeMatches.length > 0 && !activeFeatureKey && (
          <div className="flex flex-wrap items-center gap-2" aria-label="Matching people and genres">
            {nodeMatches.map(({ key, label, kind, count }) => (
              <button
                key={key}
                type="button"
                onClick={() => {
                  onSetQuery('');
                  onSetActiveFeature(key);
                }}
                className="min-h-[34px] px-3 rounded-full bg-indigo-50 hover:bg-indigo-100 text-indigo-700 text-xs font-semibold"
              >
                {kind}: {label} <span className="opacity-60 tabular-nums">· {count}</span>
              </button>
            ))}
          </div>
        )}

        {/* Row 0: Primary Category Tabs (ALL | TV Series | Shorts | Movie | Anime | Variety Show | Talk Show | Documentary) */}
        <div className="flex items-center gap-5 overflow-x-auto no-scrollbar border-b border-slate-200 pb-1">
          {CATEGORY_TABS.map((cat) => {
            const active = activeCategory === cat && !pivotItem && !activeFeatureKey;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => {
                  onSetPivotItem(null);
                  onSetActiveFeature(null);
                  onSetCategory(cat);
                }}
                className={`pb-2 text-sm font-bold border-b-2 transition-colors whitespace-nowrap shrink-0 ${
                  active
                    ? 'border-[#2563EB] text-[#2563EB]'
                    : 'border-transparent text-slate-500 hover:text-slate-900'
                }`}
              >
                {cat}
              </button>
            );
          })}
        </div>

        {/* 4-Row Multi-Filter Matrix */}
        {!pivotItem && !activeFeatureKey && (
          <div className="space-y-2.5 text-xs">
            {/* Row 1: Regions */}
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
              {REGIONS.map((reg) => {
                const active = regionFilter === reg;
                return (
                  <button
                    key={reg}
                    type="button"
                    onClick={() => setRegionFilter(reg)}
                    className={`min-h-[34px] px-3.5 py-1 rounded-full font-semibold transition-colors whitespace-nowrap shrink-0 ${
                      active
                        ? 'bg-slate-900 text-white'
                        : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                    }`}
                  >
                    {reg}
                  </button>
                );
              })}
            </div>

            {/* Row 2: Categories / Genres */}
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
              {GENRE_FILTERS.map((gen) => {
                const active = genreFilter === gen;
                return (
                  <button
                    key={gen}
                    type="button"
                    onClick={() => setGenreFilter(gen)}
                    className={`min-h-[34px] px-3.5 py-1 rounded-full font-semibold transition-colors whitespace-nowrap shrink-0 ${
                      active
                        ? 'bg-slate-900 text-white'
                        : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                    }`}
                  >
                    {gen}
                  </button>
                );
              })}
            </div>

            {/* Row 3: Time Periods */}
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
              {TIME_PERIODS.map((tp) => {
                const active = timeFilter === tp;
                return (
                  <button
                    key={tp}
                    type="button"
                    onClick={() => setTimeFilter(tp)}
                    className={`min-h-[34px] px-3.5 py-1 rounded-full font-semibold transition-colors whitespace-nowrap shrink-0 tabular-nums ${
                      active
                        ? 'bg-slate-900 text-white'
                        : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                    }`}
                  >
                    {tp}
                  </button>
                );
              })}
            </div>

            {/* Row 4: Sort Order */}
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
              {SORT_OPTIONS.map((srt) => {
                const active = sortBy === srt;
                return (
                  <button
                    key={srt}
                    type="button"
                    onClick={() => setSortBy(srt)}
                    className={`min-h-[34px] px-3.5 py-1 rounded-full font-semibold transition-colors whitespace-nowrap shrink-0 ${
                      active
                        ? 'bg-[#FF5A5F] text-white'
                        : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                    }`}
                  >
                    {srt}
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </section>

      {/* Active Context / Count Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-1">
        <div className="text-sm font-semibold text-slate-800">
          {pivotItem ? (
            <span className="inline-flex items-center gap-1.5">
              <Sparkles className="w-4 h-4 text-[#FF5A5F]" />
              <span>
                Similar to <strong className="text-[#FF5A5F]">{pivotItem.title}</strong> via
                Jaccard Graph Similarity
              </span>
            </span>
          ) : activeFeatureKey ? (
            <span>
              Graph Feature Hub:{' '}
              <strong className="text-[#FF5A5F]">{cleanFeatureLabel(activeFeatureKey)}</strong>
            </span>
          ) : (
            <span>
              {activeCategory} · {regionFilter} · {genreFilter} · {timeFilter}
            </span>
          )}
        </div>

        <span className="text-xs font-mono text-slate-500 tabular-nums">
          {results.length} title{results.length === 1 ? '' : 's'}
        </span>
      </div>

      {/* Responsive Poster Grid (3-Col on Mobile matching screenshots, 5-6 Col on Desktop) */}
      {results.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center space-y-3">
          <p className="text-base font-bold text-slate-900">
            No titles match this combination
          </p>
          <p className="text-sm text-slate-500">
            Try switching Region or Time Period back to All to inspect more titles.
          </p>
          <button
            type="button"
            onClick={clearAllFilters}
            className="min-h-[40px] px-4 py-2 rounded-xl bg-[#FF5A5F] text-white text-xs font-semibold hover:bg-[#FF5A5F]/90"
          >
            Show All Titles
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6 gap-3.5 sm:gap-4">
          {results.map((rec) => {
            const { item } = rec;
            const edge = graph.getUserEdge(userId, item.itemId);
            const isLiked = edge?.isLiked ?? false;
            const status = edge?.status ?? ItemStatus.NONE;
            const isPlayable = item.mediaType === MediaType.MOVIE;

            return (
              <article key={item.itemId} className="group flex flex-col gap-2">
                <div className="relative">
                  <button
                    type="button"
                    onClick={() => (isPlayable ? onWatchItem(item) : onSelectItem(item))}
                    className="w-full text-left rounded-2xl focus-visible:outline-2 focus-visible:outline-[#FF5A5F]"
                  >
                    <MediaPoster
                      item={item}
                      size="lg"
                      showEpisodeBadge
                      showPlayAffordance={isPlayable}
                      ratingBadge={pivotItem ? rec.matchScore : null}
                    />
                  </button>

                  {/* Quick Hover/Touch Controls */}
                  <div className="absolute top-2 right-2 z-20 flex items-center gap-1 opacity-95 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onToggleLike(item.itemId);
                      }}
                      aria-label={`Like ${item.title}`}
                      className={`w-8 h-8 rounded-full backdrop-blur-sm flex items-center justify-center transition-colors ${
                        isLiked
                          ? 'bg-[#FF5A5F] text-white'
                          : 'bg-black/55 text-white hover:bg-[#FF5A5F]'
                      }`}
                    >
                      <Heart className={`w-3.5 h-3.5 ${isLiked ? 'fill-current' : ''}`} />
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onCycleStatus(item.itemId);
                      }}
                      aria-label={`Save ${item.title}`}
                      className={`w-8 h-8 rounded-full backdrop-blur-sm flex items-center justify-center transition-colors ${
                        status !== ItemStatus.NONE
                          ? 'bg-slate-900 text-white'
                          : 'bg-black/55 text-white hover:bg-slate-900'
                      }`}
                    >
                      <Bookmark
                        className={`w-3.5 h-3.5 ${
                          status === ItemStatus.WANT_TO_CONSUME ? 'fill-current' : ''
                        }`}
                      />
                    </button>
                  </div>
                </div>

                <div className="px-0.5 space-y-0.5">
                  <button
                    type="button"
                    onClick={() => onSelectItem(item)}
                    className="text-left block w-full"
                  >
                    <h3 className="text-xs sm:text-sm font-bold text-slate-900 group-hover:text-[#FF5A5F] line-clamp-2 leading-snug transition-colors">
                      {item.title}
                    </h3>
                  </button>

                  <div className="flex items-center justify-between gap-1 text-[11px] text-slate-500 tabular-nums">
                    <span className="truncate">
                      {item.year} · ★ {item.rating.toFixed(1)}
                    </span>
                    <div className="flex items-center gap-1 shrink-0">
                      {isPlayable && (
                        <button
                          type="button"
                          onClick={() => onWatchItem(item)}
                          aria-label={`Watch ${item.title}`}
                          className="text-[#FF5A5F] hover:underline font-semibold inline-flex items-center gap-0.5"
                        >
                          <Play className="w-3 h-3 fill-current" />
                          <span className="hidden sm:inline">Watch</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => onInspectInGraph(item.itemId)}
                        aria-label={`Inspect ${item.title} in Graph Lab`}
                        className="text-slate-400 hover:text-slate-900"
                      >
                        <GitBranch className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
};
