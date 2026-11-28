import React, { useState, useMemo } from 'react';
import {
  Search,
  Bookmark,
  Heart,
  Sparkles,
  GitBranch,
  X,
  SlidersHorizontal,
} from 'lucide-react';
import {
  MediaItem,
  MediaType,
  ItemStatus,
  RecommendationCard,
  cleanFeatureLabel,
} from '../core/schema';
import { PlotlineGraph } from '../core/graph';
import { getSimilarItems, getItemsByTagHub } from '../core/recommender';
import { MediaPoster } from './MediaPoster';
import { FormatLabel, getPlatformBadgeStyle } from './FormatMeta';

interface ExploreViewProps {
  graph: PlotlineGraph;
  userId: string;
  pivotItemId: string | null;
  activeFeatureKey: string | null;
  initialQuery: string;
  onSetPivotItem: (itemId: string | null) => void;
  onSetActiveFeature: (featureKey: string | null) => void;
  onSetQuery: (q: string) => void;
  onSelectItem: (item: MediaItem) => void;
  onToggleLike: (itemId: string) => void;
  onCycleStatus: (itemId: string) => void;
  onInspectInGraph: (itemId: string) => void;
}

const MEDIA_PILLS: (MediaType | 'All')[] = [
  'All',
  MediaType.MOVIE,
  MediaType.BOOK,
  MediaType.PODCAST,
];

export const ExploreView: React.FC<ExploreViewProps> = ({
  graph,
  userId,
  pivotItemId,
  activeFeatureKey,
  initialQuery,
  onSetPivotItem,
  onSetActiveFeature,
  onSetQuery,
  onSelectItem,
  onToggleLike,
  onCycleStatus,
  onInspectInGraph,
}) => {
  const [mediaFilter, setMediaFilter] = useState<MediaType | 'All'>('All');

  const moodHubs = useMemo(() => graph.getFeatureHubs('mood'), [graph]);
  const genreHubs = useMemo(() => graph.getFeatureHubs('genre').slice(0, 10), [graph]);
  const allItems = useMemo(() => Array.from(graph.itemNodes.values()), [graph]);

  const pivotItem = pivotItemId ? graph.itemNodes.get(pivotItemId) ?? null : null;

  // Compute active result list via Bipartite Graph Projection, Tag Hub Traversal, or Search
  const results: RecommendationCard[] = useMemo(() => {
    if (pivotItemId && pivotItem) {
      return getSimilarItems(graph, pivotItemId, mediaFilter, 0.05, 36);
    }

    if (activeFeatureKey) {
      return getItemsByTagHub(graph, activeFeatureKey, mediaFilter);
    }

    const q = initialQuery.trim().toLowerCase();
    const filtered = allItems.filter((item) => {
      if (mediaFilter !== 'All' && item.mediaType !== mediaFilter) return false;
      if (!q) return true;
      return (
        item.title.toLowerCase().includes(q) ||
        item.creator.toLowerCase().includes(q) ||
        item.genres.some((g) => g.toLowerCase().includes(q)) ||
        item.moods.some((m) => m.toLowerCase().includes(q)) ||
        item.platforms.some((p) => p.toLowerCase().includes(q))
      );
    });

    return filtered
      .sort((a, b) => b.rating - a.rating)
      .map((item) => ({
        item,
        matchScore: Math.round(item.rating * 19.5),
        reasonText: `${item.genres.slice(0, 2).join(' · ')} · ${item.moods
          .slice(0, 2)
          .join(', ')}`,
        sharedTags: [...item.genres, ...item.moods],
        seedSources: [],
      }));
  }, [graph, pivotItemId, pivotItem, activeFeatureKey, initialQuery, mediaFilter, allItems]);

  const pivotSuggestions = useMemo(
    () => [
      'mov_interstellar',
      'book_threebody',
      'pod_radiolab',
      'mov_severance',
      'book_piranesi',
      'mov_kubo',
    ],
    []
  );

  return (
    <div className="space-y-5">
      {/* Likewise "Similar to [Title]" Search Header */}
      <section className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 space-y-4">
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
              placeholder="Search titles, creators, genres, or pick a 'Similar to' anchor below..."
              className="w-full h-11 pl-10 pr-10 rounded-xl bg-slate-100/80 border border-slate-200 text-sm font-medium text-slate-900 placeholder:text-slate-500 focus:outline-none focus:bg-white focus:border-[#FF5A5F] transition-colors"
            />
            {(pivotItem || activeFeatureKey || initialQuery) && (
              <button
                type="button"
                onClick={() => {
                  onSetPivotItem(null);
                  onSetActiveFeature(null);
                  onSetQuery('');
                }}
                aria-label="Clear search and graph filters"
                className="absolute right-2 top-1/2 -translate-y-1/2 w-8 h-8 rounded-lg flex items-center justify-center text-slate-400 hover:text-slate-800 hover:bg-slate-200/70"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          {/* Media Type Filter Pills (Top, TV & Movies, Books, Podcasts) */}
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
            {MEDIA_PILLS.map((pill) => {
              const active = mediaFilter === pill;
              return (
                <button
                  key={pill}
                  type="button"
                  onClick={() => setMediaFilter(pill)}
                  className={`min-h-[40px] px-4 py-1.5 rounded-full text-xs font-semibold border transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? 'bg-[#FF5A5F] text-white border-[#FF5A5F] shadow-xs'
                      : 'bg-white text-slate-700 border-slate-200 hover:border-slate-300'
                  }`}
                >
                  {pill === 'All' ? 'Top' : pill}
                </button>
              );
            })}
          </div>
        </div>

        {/* Pivot Anchor Quick Row ("Similar to ...") */}
        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pt-1">
          <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#FF5A5F] whitespace-nowrap shrink-0">
            <Sparkles className="w-3.5 h-3.5" />
            <span>Similar to:</span>
          </span>
          {pivotSuggestions.map((id) => {
            const item = graph.itemNodes.get(id);
            if (!item) return null;
            const active = pivotItemId === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => {
                  onSetActiveFeature(null);
                  onSetQuery('');
                  onSetPivotItem(active ? null : id);
                }}
                className={`px-3 py-1 rounded-lg text-xs font-semibold border transition-colors whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-[#FF5A5F]/10 border-[#FF5A5F] text-[#FF5A5F]'
                    : 'bg-white border-[#FF5A5F]/30 text-slate-700 hover:border-[#FF5A5F] hover:text-[#FF5A5F]'
                }`}
              >
                {item.title}
              </button>
            );
          })}
        </div>

        {/* Mood & Genre Hub Chips */}
        <div className="pt-3 border-t border-slate-100 space-y-2">
          <div className="flex items-center gap-2 overflow-x-auto no-scrollbar">
            <span className="text-xs font-semibold text-slate-500 whitespace-nowrap shrink-0 flex items-center gap-1">
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span>Moods:</span>
            </span>
            {moodHubs.map((hub) => {
              const active = activeFeatureKey === hub.featureKey;
              return (
                <button
                  key={hub.featureKey}
                  type="button"
                  onClick={() => {
                    onSetPivotItem(null);
                    onSetActiveFeature(active ? null : hub.featureKey);
                  }}
                  className={`px-3 py-1 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 tabular-nums ${
                    active
                      ? 'bg-[#F59E0B] text-white'
                      : 'bg-[#F59E0B]/10 text-[#B45309] hover:bg-[#F59E0B]/20'
                  }`}
                >
                  {hub.label} ({hub.degree})
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
            <span className="text-xs font-semibold text-slate-500 whitespace-nowrap shrink-0 mr-1">
              Genres:
            </span>
            {genreHubs.map((hub) => {
              const active = activeFeatureKey === hub.featureKey;
              return (
                <button
                  key={hub.featureKey}
                  type="button"
                  onClick={() => {
                    onSetPivotItem(null);
                    onSetActiveFeature(active ? null : hub.featureKey);
                  }}
                  className={`px-2.5 py-1 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 tabular-nums ${
                    active
                      ? 'bg-slate-900 text-white'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200 hover:text-slate-900'
                  }`}
                >
                  {hub.label} ({hub.degree})
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* Active Graph Context Banner */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 px-1">
        <div>
          {pivotItem ? (
            <p className="text-sm font-semibold text-slate-800">
              Results for{' '}
              <span className="text-[#FF5A5F]">Similar to {pivotItem.title}</span>{' '}
              <span className="text-xs font-mono text-slate-500 ml-1">
                · Bipartite Jaccard Projection O(d(A) · d_avg)
              </span>
            </p>
          ) : activeFeatureKey ? (
            <p className="text-sm font-semibold text-slate-800">
              Feature Hub:{' '}
              <span className="text-[#B45309]">{cleanFeatureLabel(activeFeatureKey)}</span>{' '}
              <span className="text-xs font-mono text-slate-500 ml-1">
                · O(1) Inverted Index Lookup ({activeFeatureKey})
              </span>
            </p>
          ) : (
            <p className="text-sm font-semibold text-slate-700">
              Exploring full cross-media catalog
            </p>
          )}
        </div>

        <span className="text-xs font-mono text-slate-500 tabular-nums">
          {results.length} title{results.length === 1 ? '' : 's'}
        </span>
      </div>

      {/* Results List (Likewise Screenshot 4 Row Style on Mobile, Clean 2-Col Grid on Desktop) */}
      {results.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center space-y-3">
          <p className="text-base font-bold text-slate-900">
            No matching titles in this filter
          </p>
          <p className="text-sm text-slate-500">
            Try switching to the “Top” tab to include cross-media Movies, Books, and Podcasts.
          </p>
          <button
            type="button"
            onClick={() => setMediaFilter('All')}
            className="px-4 py-2 rounded-xl bg-[#FF5A5F] text-white text-xs font-semibold hover:bg-[#FF5A5F]/90"
          >
            Show All Media Formats
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
          {results.map((rec) => {
            const { item } = rec;
            const edge = graph.getUserEdge(userId, item.itemId);
            const isLiked = edge?.isLiked ?? false;
            const status = edge?.status ?? ItemStatus.NONE;

            return (
              <div
                key={item.itemId}
                className="bg-white rounded-2xl border border-slate-200 p-3.5 sm:p-4 flex items-center gap-4 hover:border-slate-300 transition-all"
              >
                <button
                  type="button"
                  onClick={() => onSelectItem(item)}
                  className="shrink-0 rounded-lg focus-visible:outline-2 focus-visible:outline-[#FF5A5F]"
                >
                  <MediaPoster item={item} size="sm" />
                </button>

                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => onSelectItem(item)}
                      className="text-left min-w-0"
                    >
                      <h3 className="text-base font-bold text-slate-900 hover:text-[#FF5A5F] truncate transition-colors">
                        {item.title}
                      </h3>
                    </button>
                    {pivotItem && (
                      <span className="text-xs font-bold text-[#FF5A5F] tabular-nums shrink-0">
                        {rec.matchScore}% match
                      </span>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-x-1.5 text-xs text-slate-500">
                    <FormatLabel mediaType={item.mediaType} compact />
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums">{item.year}</span>
                    <span aria-hidden="true">·</span>
                    <button
                      type="button"
                      onClick={() => {
                        onSetPivotItem(null);
                        onSetActiveFeature(`creator:${item.creator}`);
                      }}
                      className="hover:text-slate-900 hover:underline truncate max-w-[130px]"
                    >
                      {item.creator}
                    </button>
                  </div>

                  {/* Platform badges + Jaccard shared traits */}
                  <div className="flex flex-wrap items-center gap-1.5 pt-1">
                    {item.platforms[0] && (
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${getPlatformBadgeStyle(
                          item.platforms[0]
                        )}`}
                      >
                        {item.platforms[0]}
                      </span>
                    )}
                    {item.platforms.length > 1 && (
                      <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-slate-200 text-slate-700 tabular-nums">
                        +{item.platforms.length - 1}
                      </span>
                    )}
                    {rec.jaccardBreakdown && (
                      <span className="text-[11px] font-mono text-slate-500 tabular-nums ml-1">
                        J={rec.jaccardBreakdown.intersectionCount}/
                        {rec.jaccardBreakdown.unionCount}
                      </span>
                    )}
                  </div>

                  {pivotItem && (
                    <p className="text-xs text-slate-500 truncate pt-0.5">
                      {rec.reasonText}
                    </p>
                  )}
                </div>

                {/* Right-side Bookmark, Like & Pivot controls */}
                <div className="flex flex-col sm:flex-row items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => onToggleLike(item.itemId)}
                    aria-label={`Like ${item.title}`}
                    className={`min-h-[40px] min-w-[40px] rounded-xl flex items-center justify-center transition-colors ${
                      isLiked
                        ? 'bg-[#FF5A5F]/10 text-[#FF5A5F]'
                        : 'text-slate-400 hover:text-[#FF5A5F] hover:bg-slate-100'
                    }`}
                  >
                    <Heart className={`w-4 h-4 ${isLiked ? 'fill-current' : ''}`} />
                  </button>

                  <button
                    type="button"
                    onClick={() => onCycleStatus(item.itemId)}
                    aria-label={`Bookmark ${item.title}`}
                    className={`min-h-[40px] min-w-[40px] rounded-xl flex items-center justify-center transition-colors ${
                      status !== ItemStatus.NONE
                        ? 'bg-slate-900 text-white'
                        : 'text-slate-400 hover:text-slate-900 hover:bg-slate-100'
                    }`}
                  >
                    <Bookmark
                      className={`w-4 h-4 ${
                        status === ItemStatus.WANT_TO_CONSUME ? 'fill-current' : ''
                      }`}
                    />
                  </button>

                  <button
                    type="button"
                    onClick={() => onInspectInGraph(item.itemId)}
                    aria-label={`Inspect ${item.title} in Graph Lab`}
                    className="min-h-[40px] min-w-[40px] rounded-xl flex items-center justify-center text-slate-400 hover:text-slate-900 hover:bg-slate-100 transition-colors"
                  >
                    <GitBranch className="w-4 h-4" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
