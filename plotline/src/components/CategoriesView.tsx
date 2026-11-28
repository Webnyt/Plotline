import React, { useState, useMemo } from 'react';
import {
  Film,
  BookOpen,
  Headphones,
  Tv,
  Clapperboard,
  Sparkles,
  Play,
  Heart,
  Bookmark,
  ChevronRight,
  Layers,
  Smile,
  MonitorPlay,
  ArrowLeft,
} from 'lucide-react';
import {
  MediaItem,
  MediaType,
  ItemStatus,
  VideoBoxCategory,
} from '../core/schema';
import { PlotlineGraph } from '../core/graph';
import { MediaPoster } from './MediaPoster';
import { getPlatformBadgeStyle } from './FormatMeta';

interface CategoriesViewProps {
  graph: PlotlineGraph;
  userId: string;
  onWatchItem: (item: MediaItem) => void;
  onSelectItem: (item: MediaItem) => void;
  onToggleLike: (itemId: string) => void;
  onCycleStatus: (itemId: string) => void;
  onExploreFeature: (featureKey: string) => void;
  onOpenLibraryCategory: (cat: VideoBoxCategory | 'ALL' | 'Books' | 'Podcasts') => void;
}

type GroupDimension = 'all' | 'genre' | 'mood' | 'platform';

interface MediaCategoryCardDef {
  id: string;
  title: string;
  subtitle: string;
  libraryTarget: VideoBoxCategory | 'ALL' | 'Books' | 'Podcasts';
  matchFn: (item: MediaItem) => boolean;
  accentClass: string;
  Icon: React.FC<{ className?: string }>;
}

const MEDIA_CATEGORY_CARDS: MediaCategoryCardDef[] = [
  {
    id: 'cat_movies',
    title: 'Hollywood & Feature Films',
    subtitle: 'Cinema & classics',
    libraryTarget: 'Movie',
    matchFn: (i) => i.mediaType === MediaType.MOVIE && i.videoBoxCategory === 'Movie',
    accentClass: 'from-rose-600 to-orange-500',
    Icon: Film,
  },
  {
    id: 'cat_tv',
    title: 'TV Series & K-Dramas',
    subtitle: 'Ongoing & bingeable seasons',
    libraryTarget: 'TV Series',
    matchFn: (i) => i.mediaType === MediaType.MOVIE && i.videoBoxCategory === 'TV Series',
    accentClass: 'from-blue-600 to-indigo-600',
    Icon: Tv,
  },
  {
    id: 'cat_anime',
    title: 'Anime',
    subtitle: 'Series & shōnen epics',
    libraryTarget: 'Anime',
    matchFn: (i) => i.mediaType === MediaType.MOVIE && i.videoBoxCategory === 'Anime',
    accentClass: 'from-violet-600 to-fuchsia-600',
    Icon: Sparkles,
  },
  {
    id: 'cat_shorts',
    title: 'Shorts & Mini-Features',
    subtitle: 'Open cinema & quick watches',
    libraryTarget: 'Shorts',
    matchFn: (i) => i.mediaType === MediaType.MOVIE && i.videoBoxCategory === 'Shorts',
    accentClass: 'from-amber-500 to-rose-500',
    Icon: Clapperboard,
  },
  {
    id: 'cat_docs_shows',
    title: 'Docs, Variety & Talk',
    subtitle: 'Unscripted & docuseries',
    libraryTarget: 'Documentary',
    matchFn: (i) =>
      i.mediaType === MediaType.MOVIE &&
      (i.videoBoxCategory === 'Documentary' ||
        i.videoBoxCategory === 'Variety Show' ||
        i.videoBoxCategory === 'Talk Show'),
    accentClass: 'from-emerald-600 to-teal-600',
    Icon: MonitorPlay,
  },
  {
    id: 'cat_books',
    title: 'Books',
    subtitle: 'Novels, sci-fi & craft',
    libraryTarget: 'Books',
    matchFn: (i) => i.mediaType === MediaType.BOOK,
    accentClass: 'from-amber-700 to-orange-700',
    Icon: BookOpen,
  },
  {
    id: 'cat_podcasts',
    title: 'Podcasts',
    subtitle: 'Narrative & investigative audio',
    libraryTarget: 'Podcasts',
    matchFn: (i) => i.mediaType === MediaType.PODCAST,
    accentClass: 'from-teal-700 to-cyan-600',
    Icon: Headphones,
  },
];

interface GroupBucket {
  key: string;
  label: string;
  kind: 'genre' | 'mood' | 'platform';
  items: MediaItem[];
  featureKey?: string;
}

export const CategoriesView: React.FC<CategoriesViewProps> = ({
  graph,
  userId,
  onWatchItem,
  onSelectItem,
  onToggleLike,
  onCycleStatus,
  onExploreFeature,
  onOpenLibraryCategory,
}) => {
  const [selectedMediaCardId, setSelectedMediaCardId] = useState<string | null>(null);
  const [dimension, setDimension] = useState<GroupDimension>('all');
  const [selectedBucket, setSelectedBucket] = useState<{
    kind: 'genre' | 'mood' | 'platform';
    label: string;
  } | null>(null);

  const allItems = useMemo(() => Array.from(graph.itemNodes.values()), [graph]);

  // Filter items if a top visual Media Category thumbnail card is selected
  const activeMediaCard =
    MEDIA_CATEGORY_CARDS.find((c) => c.id === selectedMediaCardId) ?? null;

  const scopedItems = useMemo(() => {
    if (!activeMediaCard) return allItems;
    return allItems.filter(activeMediaCard.matchFn);
  }, [allItems, activeMediaCard]);

  // Build visual Media Category thumbnail cards with real poster previews
  const mediaCardsWithPreviews = useMemo(() => {
    return MEDIA_CATEGORY_CARDS.map((card) => {
      const items = allItems
        .filter(card.matchFn)
        .sort((a, b) => (b.popularityScore ?? b.rating * 9000) - (a.popularityScore ?? a.rating * 9000));
      return {
        ...card,
        items,
        thumbs: items.slice(0, 3),
      };
    }).filter((c) => c.items.length > 0);
  }, [allItems]);

  // Build Genre, Mood, and Platform groupings dynamically from scoped graph items
  const genreBuckets: GroupBucket[] = useMemo(() => {
    const map = new Map<string, MediaItem[]>();
    for (const item of scopedItems) {
      for (const g of item.genres) {
        if (!map.has(g)) map.set(g, []);
        map.get(g)!.push(item);
      }
    }
    return Array.from(map.entries())
      .map(([label, items]) => ({
        key: `genre:${label}`,
        label,
        kind: 'genre' as const,
        featureKey: `genre:${label}`,
        items: [...items].sort(
          (a, b) => (b.popularityScore ?? b.rating * 9000) - (a.popularityScore ?? a.rating * 9000)
        ),
      }))
      .sort((a, b) => b.items.length - a.items.length);
  }, [scopedItems]);

  const moodBuckets: GroupBucket[] = useMemo(() => {
    const map = new Map<string, MediaItem[]>();
    for (const item of scopedItems) {
      for (const m of item.moods) {
        if (!map.has(m)) map.set(m, []);
        map.get(m)!.push(item);
      }
    }
    return Array.from(map.entries())
      .map(([label, items]) => ({
        key: `mood:${label}`,
        label,
        kind: 'mood' as const,
        featureKey: `mood:${label}`,
        items: [...items].sort(
          (a, b) => (b.popularityScore ?? b.rating * 9000) - (a.popularityScore ?? a.rating * 9000)
        ),
      }))
      .sort((a, b) => b.items.length - a.items.length);
  }, [scopedItems]);

  const platformBuckets: GroupBucket[] = useMemo(() => {
    const map = new Map<string, MediaItem[]>();
    for (const item of scopedItems) {
      for (const p of item.platforms) {
        if (!map.has(p)) map.set(p, []);
        map.get(p)!.push(item);
      }
    }
    return Array.from(map.entries())
      .map(([label, items]) => ({
        key: `platform:${label}`,
        label,
        kind: 'platform' as const,
        items: [...items].sort(
          (a, b) => (b.popularityScore ?? b.rating * 9000) - (a.popularityScore ?? a.rating * 9000)
        ),
      }))
      .sort((a, b) => b.items.length - a.items.length);
  }, [scopedItems]);

  const activeDrilldownBucket = useMemo(() => {
    if (!selectedBucket) return null;
    const pool =
      selectedBucket.kind === 'genre'
        ? genreBuckets
        : selectedBucket.kind === 'mood'
        ? moodBuckets
        : platformBuckets;
    return pool.find((b) => b.label === selectedBucket.label) ?? null;
  }, [selectedBucket, genreBuckets, moodBuckets, platformBuckets]);

  const renderBucketSection = (
    title: string,
    subtitle: string,
    Icon: React.FC<{ className?: string }>,
    buckets: GroupBucket[],
    badgeTone: string
  ) => {
    if (buckets.length === 0) return null;

    return (
      <section className="space-y-3.5">
        <div className="flex items-center justify-between gap-2 px-0.5">
          <div className="flex items-center gap-2.5">
            <span className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${badgeTone}`}>
              <Icon className="w-4 h-4" />
            </span>
            <div>
              <h2 className="text-base sm:text-lg font-bold text-slate-900 tracking-tight">
                {title}
              </h2>
              <p className="text-xs text-slate-500">{subtitle}</p>
            </div>
          </div>
          <span className="text-xs font-mono text-slate-400 tabular-nums shrink-0">
            {buckets.length} groups
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3.5">
          {buckets.map((bucket) => {
            const previews = bucket.items.slice(0, 3);
            const isSelected =
              selectedBucket?.kind === bucket.kind &&
              selectedBucket?.label === bucket.label;

            return (
              <div
                key={bucket.key}
                className={`rounded-2xl border bg-white p-3.5 flex flex-col justify-between gap-3 transition-all ${
                  isSelected
                    ? 'border-[#FF5A5F] ring-2 ring-[#FF5A5F]/15 shadow-sm'
                    : 'border-slate-200 hover:border-slate-300 hover:shadow-xs'
                }`}
              >
                {/* Header + Count */}
                <button
                  type="button"
                  onClick={() =>
                    setSelectedBucket(
                      isSelected
                        ? null
                        : { kind: bucket.kind, label: bucket.label }
                    )
                  }
                  className="flex items-start justify-between gap-2 text-left group"
                >
                  <div className="min-w-0">
                    {bucket.kind === 'platform' ? (
                      <span
                        className={`inline-flex items-center px-2.5 py-0.5 rounded-md text-xs font-bold tracking-wide ${getPlatformBadgeStyle(
                          bucket.label
                        )}`}
                      >
                        {bucket.label}
                      </span>
                    ) : (
                      <h3 className="text-sm font-bold text-slate-900 group-hover:text-[#FF5A5F] truncate transition-colors">
                        {bucket.label}
                      </h3>
                    )}
                    <p className="text-[11px] text-slate-500 mt-1 tabular-nums">
                      {bucket.items.length} {bucket.items.length === 1 ? 'title' : 'titles'}
                    </p>
                  </div>
                  <ChevronRight className="w-4 h-4 text-slate-400 group-hover:text-[#FF5A5F] shrink-0 mt-0.5 transition-colors" />
                </button>

                {/* 3-Thumbnail Collage Row (Screenshot-inspired poster strip) */}
                <div className="grid grid-cols-3 gap-2">
                  {previews.map((item) => {
                    const isPlayable = item.mediaType === MediaType.MOVIE;
                    return (
                      <button
                        key={item.itemId}
                        type="button"
                        onClick={() =>
                          isPlayable ? onWatchItem(item) : onSelectItem(item)
                        }
                        title={item.title}
                        className="group/thumb text-left rounded-xl overflow-hidden focus-visible:outline-2 focus-visible:outline-[#FF5A5F]"
                      >
                        <MediaPoster
                          item={item}
                          size="lg"
                          showPlayAffordance={isPlayable}
                        />
                      </button>
                    );
                  })}
                </div>

                {/* Footer Actions */}
                <div className="flex items-center justify-between gap-2 pt-1 border-t border-slate-100 text-[11px]">
                  <button
                    type="button"
                    onClick={() =>
                      setSelectedBucket(
                        isSelected
                          ? null
                          : { kind: bucket.kind, label: bucket.label }
                      )
                    }
                    className="font-semibold text-slate-700 hover:text-[#FF5A5F] transition-colors"
                  >
                    {isSelected ? 'Hide items' : `Browse all ${bucket.items.length}`}
                  </button>
                  {bucket.featureKey && (
                    <button
                      type="button"
                      onClick={() => onExploreFeature(bucket.featureKey!)}
                      className="font-semibold text-[#FF5A5F] hover:underline whitespace-nowrap"
                    >
                      Graph hub →
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </section>
    );
  };

  return (
    <div className="space-y-6">
      {/* Visual Thumbnail Cards for Each Media Category */}
      <section className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h2 className="text-lg sm:text-xl font-bold text-slate-900 tracking-tight">
              Media Categories
            </h2>
            <p className="text-xs sm:text-sm text-slate-500">
              Select a media category thumbnail card to scope genres, moods, and platforms—or jump straight into its Library shelf.
            </p>
          </div>
          {activeMediaCard && (
            <button
              type="button"
              onClick={() => {
                setSelectedMediaCardId(null);
                setSelectedBucket(null);
              }}
              className="min-h-[36px] px-3 rounded-xl bg-slate-100 hover:bg-slate-200 text-xs font-semibold text-slate-700 self-start sm:self-center whitespace-nowrap"
            >
              Show All Media ({allItems.length})
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
          {mediaCardsWithPreviews.map((card) => {
            const Icon = card.Icon;
            const active = selectedMediaCardId === card.id;
            return (
              <div
                key={card.id}
                className={`rounded-2xl border overflow-hidden transition-all flex flex-col ${
                  active
                    ? 'border-[#FF5A5F] ring-2 ring-[#FF5A5F]/20 shadow-sm bg-[#FF5A5F]/5'
                    : 'border-slate-200 bg-slate-50/70 hover:border-slate-300'
                }`}
              >
                {/* Visual Artwork Strip Header */}
                <button
                  type="button"
                  onClick={() => {
                    setSelectedMediaCardId(active ? null : card.id);
                    setSelectedBucket(null);
                  }}
                  className="text-left p-3.5 space-y-3 flex-1"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span
                        className={`w-9 h-9 rounded-xl bg-gradient-to-br ${card.accentClass} text-white flex items-center justify-center shrink-0 shadow-xs`}
                      >
                        <Icon className="w-4 h-4" />
                      </span>
                      <div className="min-w-0">
                        <h3 className="text-sm font-bold text-slate-900 truncate">
                          {card.title}
                        </h3>
                        <p className="text-[11px] text-slate-500 truncate">
                          {card.subtitle}
                        </p>
                      </div>
                    </div>
                    <span className="text-xs font-bold text-slate-700 bg-white border border-slate-200 px-2 py-0.5 rounded-full tabular-nums shrink-0">
                      {card.items.length}
                    </span>
                  </div>

                  {/* Thumbnail Montage */}
                  <div className="grid grid-cols-3 gap-2">
                    {card.thumbs.map((thumb) => (
                      <div key={thumb.itemId} className="rounded-xl overflow-hidden">
                        <MediaPoster item={thumb} size="lg" />
                      </div>
                    ))}
                  </div>
                </button>

                <div className="px-3.5 py-2 bg-white border-t border-slate-100 flex items-center justify-between text-[11px]">
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedMediaCardId(active ? null : card.id);
                      setSelectedBucket(null);
                    }}
                    className={`font-semibold ${
                      active ? 'text-[#FF5A5F]' : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {active ? 'Scoped ✓' : 'Filter groups'}
                  </button>
                  <button
                    type="button"
                    onClick={() => onOpenLibraryCategory(card.libraryTarget)}
                    className="font-semibold text-[#2563EB] hover:underline inline-flex items-center gap-0.5 whitespace-nowrap"
                  >
                    <span>Open shelf</span>
                    <ChevronRight className="w-3 h-3" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>

        {/* Dimension Switcher: All | Genre | Mood | Platform */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100">
          <div className="flex items-center gap-2 overflow-x-auto no-scrollbar">
            {(
              [
                { id: 'all', label: 'All Groupings' },
                { id: 'genre', label: `Genres (${genreBuckets.length})` },
                { id: 'mood', label: `Moods (${moodBuckets.length})` },
                { id: 'platform', label: `Platforms (${platformBuckets.length})` },
              ] as { id: GroupDimension; label: string }[]
            ).map((tab) => {
              const active = dimension === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setDimension(tab.id)}
                  className={`min-h-[36px] px-3.5 py-1.5 rounded-full text-xs font-semibold transition-colors whitespace-nowrap shrink-0 tabular-nums ${
                    active
                      ? 'bg-slate-900 text-white'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200 hover:text-slate-900'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          {activeMediaCard && (
            <span className="text-xs font-semibold text-[#FF5A5F]">
              Scoped to: {activeMediaCard.title}
            </span>
          )}
        </div>
      </section>

      {/* Active Category Drilldown Grid when a Genre, Mood, or Platform card is selected */}
      {activeDrilldownBucket && (
        <section className="bg-white rounded-2xl border border-[#FF5A5F]/40 p-4 sm:p-5 space-y-4 shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => setSelectedBucket(null)}
                className="min-h-[36px] px-3 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold inline-flex items-center gap-1.5"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>All Categories</span>
              </button>
              <div>
                <h2 className="text-base sm:text-lg font-bold text-slate-900">
                  {activeDrilldownBucket.kind === 'genre'
                    ? 'Genre'
                    : activeDrilldownBucket.kind === 'mood'
                    ? 'Mood'
                    : 'Platform'}
                  : {activeDrilldownBucket.label}
                </h2>
                <p className="text-xs text-slate-500 tabular-nums">
                  {activeDrilldownBucket.items.length} matching titles
                </p>
              </div>
            </div>

            {activeDrilldownBucket.featureKey && (
              <button
                type="button"
                onClick={() => onExploreFeature(activeDrilldownBucket.featureKey!)}
                className="min-h-[36px] px-3.5 rounded-xl bg-[#FF5A5F] hover:bg-[#FF5A5F]/90 text-white text-xs font-semibold whitespace-nowrap"
              >
                Open in Library Hub
              </button>
            )}
          </div>

          <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6 gap-3.5 sm:gap-4">
            {activeDrilldownBucket.items.map((item) => {
              const edge = graph.getUserEdge(userId, item.itemId);
              const isLiked = edge?.isLiked ?? false;
              const status = edge?.status ?? ItemStatus.NONE;
              const isPlayable = item.mediaType === MediaType.MOVIE;

              return (
                <article key={item.itemId} className="group flex flex-col gap-2">
                  <div className="relative">
                    <button
                      type="button"
                      onClick={() =>
                        isPlayable ? onWatchItem(item) : onSelectItem(item)
                      }
                      className="w-full text-left rounded-2xl focus-visible:outline-2 focus-visible:outline-[#FF5A5F]"
                    >
                      <MediaPoster
                        item={item}
                        size="lg"
                        showEpisodeBadge
                        showPlayAffordance={isPlayable}
                      />
                    </button>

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

                  <button
                    type="button"
                    onClick={() => onSelectItem(item)}
                    className="text-left px-0.5 space-y-0.5"
                  >
                    <h3 className="text-xs sm:text-sm font-bold text-slate-900 group-hover:text-[#FF5A5F] line-clamp-2 leading-snug">
                      {item.title}
                    </h3>
                    <p className="text-[11px] text-slate-500 truncate tabular-nums">
                      {item.year} · ★ {item.rating.toFixed(1)}
                    </p>
                  </button>
                </article>
              );
            })}
          </div>
        </section>
      )}

      {/* Group by Genre */}
      {(dimension === 'all' || dimension === 'genre') &&
        renderBucketSection(
          'By Genre',
          'Bipartite genre hubs with visual poster thumbnails across movies, series, books, and podcasts',
          Layers,
          genreBuckets,
          'bg-[#FF5A5F]/10 text-[#FF5A5F]'
        )}

      {/* Group by Mood */}
      {(dimension === 'all' || dimension === 'mood') &&
        renderBucketSection(
          'By Mood',
          'Cross-media tone and pacing clusters connected by shared mood nodes',
          Smile,
          moodBuckets,
          'bg-amber-500/15 text-amber-700'
        )}

      {/* Group by Platform */}
      {(dimension === 'all' || dimension === 'platform') &&
        renderBucketSection(
          'By Platform',
          'Streaming services, publishers, and audio networks with clickable watch & detail previews',
          MonitorPlay,
          platformBuckets,
          'bg-blue-500/10 text-blue-600'
        )}
    </div>
  );
};
