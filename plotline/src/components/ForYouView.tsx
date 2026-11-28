import React, { useState } from 'react';
import {
  Search,
  Heart,
  Bookmark,
  GitBranch,
  Sparkles,
  Check,
  Clock,
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  Play,
} from 'lucide-react';
import { MediaItem, MediaType, ItemStatus, RecommendationCard } from '../core/schema';
import { PlotlineGraph } from '../core/graph';
import { getForYouFeed, FeedTab } from '../core/recommender';
import { MediaPoster } from './MediaPoster';
import { FormatLabel, getPlatformBadgeStyle } from './FormatMeta';
import { TasteVelocitySparkline } from './TasteVelocitySparkline';

interface ForYouViewProps {
  graph: PlotlineGraph;
  userId: string;
  userName: string;
  onSelectItem: (item: MediaItem) => void;
  onWatchItem?: (item: MediaItem) => void;
  onToggleLike: (itemId: string) => void;
  onCycleStatus: (itemId: string) => void;
  onExploreFeature: (featureKey: string) => void;
  onFindSimilar: (itemId: string) => void;
  onInspectInGraph: (itemId: string) => void;
  onOpenSearch: (query: string) => void;
}

const FEED_TABS: FeedTab[] = ['For You', 'New This Week', 'Trending', 'Treasures'];
const MEDIA_FILTERS: (MediaType | 'All')[] = [
  'All',
  MediaType.MOVIE,
  MediaType.BOOK,
  MediaType.PODCAST,
];
const QUICK_MOODS = ['Mind-Bending', 'Cozy', 'Fast-Paced', 'Investigative', 'Cyberpunk'];

export const ForYouView: React.FC<ForYouViewProps> = ({
  graph,
  userId,
  userName,
  onSelectItem,
  onWatchItem,
  onToggleLike,
  onCycleStatus,
  onExploreFeature,
  onFindSimilar,
  onInspectInGraph,
  onOpenSearch,
}) => {
  const [feedTab, setFeedTab] = useState<FeedTab>('For You');
  const [mediaFilter, setMediaFilter] = useState<MediaType | 'All'>('All');
  const [searchInput, setSearchInput] = useState('');
  const [heroIndex, setHeroIndex] = useState(0);

  const recommendations: RecommendationCard[] = getForYouFeed(
    graph,
    userId,
    mediaFilter,
    feedTab,
    24
  );
  const seedCount = graph.getUserLikedItems(userId).length;
  const completedCount = graph.getUserCompletedItemIds(userId).size;

  const safeHeroIndex = recommendations.length > 0 ? heroIndex % recommendations.length : 0;
  const featured = recommendations[safeHeroIndex];
  const gridRecs = recommendations.filter((_, i) => i !== safeHeroIndex);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (searchInput.trim()) {
      onOpenSearch(searchInput.trim());
    }
  };

  return (
    <div className="space-y-6">
      {/* Top Mood Search & Quick Filter Bar (Likewise Home Top Section) */}
      <section className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center gap-3 justify-between">
          <form onSubmit={handleSearchSubmit} className="relative flex-1 max-w-xl">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="What’s your mood? Search titles, creators, or tags..."
              className="w-full h-11 pl-10 pr-24 rounded-xl bg-slate-100/80 border border-slate-200 text-sm text-slate-900 placeholder:text-slate-500 focus:outline-none focus:bg-white focus:border-[#FF5A5F] transition-colors"
            />
            <button
              type="submit"
              className="absolute right-1.5 top-1.5 h-8 px-3 rounded-lg bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 transition-colors"
            >
              Search
            </button>
          </form>

          {/* Feed Sub-tabs */}
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5 lg:pb-0">
            {FEED_TABS.map((tab) => {
              const active = feedTab === tab;
              return (
                <button
                  key={tab}
                  type="button"
                  onClick={() => {
                    setFeedTab(tab);
                    setHeroIndex(0);
                  }}
                  className={`min-h-[38px] px-3.5 py-1.5 rounded-full text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? 'bg-[#FF5A5F] text-white shadow-xs'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200 hover:text-slate-900'
                  }`}
                >
                  {tab}
                </button>
              );
            })}
          </div>
        </div>

        {/* Media Type Filter + Mood Hub Shortcuts */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2 border-t border-slate-100">
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
            <span className="text-xs font-medium text-slate-500 mr-1 whitespace-nowrap">
              Showing:
            </span>
            {MEDIA_FILTERS.map((mf) => {
              const active = mediaFilter === mf;
              return (
                <button
                  key={mf}
                  type="button"
                  onClick={() => {
                    setMediaFilter(mf);
                    setHeroIndex(0);
                  }}
                  className={`px-3 py-1 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? 'bg-slate-900 text-white'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                  }`}
                >
                  {mf === 'All' ? 'All Media' : mf}
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
            <span className="text-xs font-medium text-slate-500 mr-1 whitespace-nowrap">
              Mood hubs:
            </span>
            {QUICK_MOODS.map((mood) => (
              <button
                key={mood}
                type="button"
                onClick={() => onExploreFeature(`mood:${mood}`)}
                className="px-2.5 py-1 rounded-lg text-xs font-semibold bg-[#F59E0B]/10 text-[#B45309] hover:bg-[#F59E0B]/20 transition-colors whitespace-nowrap shrink-0"
              >
                {mood}
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* Cold-Start vs Personalized Graph Banner */}
      {seedCount === 0 ? (
        <div className="rounded-2xl bg-amber-50 border border-amber-200 px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <p className="text-sm font-bold text-amber-950">
              Cold-Start Graph State for {userName} (0 liked seeds)
            </p>
            <p className="text-xs text-amber-800">
              Tap the heart icon on any title below to create your first outgoing user edge and watch multi-seed graph walks activate immediately.
            </p>
          </div>
          <span className="text-xs font-mono font-semibold text-amber-900 tabular-nums shrink-0">
            S = 0 · Fallback Active
          </span>
        </div>
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-2 px-1 text-xs text-slate-500">
          <span>
            Personalized walk across{' '}
            <strong className="text-slate-800 tabular-nums">{seedCount}</strong> liked seed nodes
            {completedCount > 0 && (
              <>
                {' '}
                · <strong className="text-slate-800 tabular-nums">{completedCount}</strong>{' '}
                completed items excluded in O(1)
              </>
            )}
          </span>
          <span className="font-mono text-[11px] text-slate-400 tabular-nums">
            O(S · d_max + C log K)
          </span>
        </div>
      )}

      {/* 30-Day Taste Velocity D3 Sparkline */}
      <TasteVelocitySparkline graph={graph} userId={userId} />

      {/* Featured Hero Story Card (Likewise Screenshot 6 Aesthetic, Expanded for Desktop & Mobile) */}
      {featured && (
        <section
          className="relative overflow-hidden rounded-3xl border border-slate-200 shadow-sm text-white"
          style={{
            background: featured.item.posterTheme.via
              ? `linear-gradient(135deg, ${featured.item.posterTheme.from} 0%, ${featured.item.posterTheme.via} 55%, ${featured.item.posterTheme.to} 100%)`
              : `linear-gradient(135deg, ${featured.item.posterTheme.from} 0%, ${featured.item.posterTheme.to} 100%)`,
          }}
        >
          <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/45 to-black/20 pointer-events-none" />

          <div className="relative z-10 p-5 sm:p-8 flex flex-col justify-between gap-6 min-h-[340px]">
            {/* Top row: Match badge + Next/Prev hero deck controls */}
            <div className="flex items-center justify-between gap-4">
              <div className="flex items-center gap-2.5">
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#FF5A5F] text-white text-xs font-bold tabular-nums shadow-sm">
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>{featured.matchScore}% Graph Match</span>
                </span>
                <span className="text-xs font-medium text-white/80 hidden sm:inline">
                  {featured.item.mediaType}
                </span>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() =>
                    setHeroIndex((prev) =>
                      prev === 0 ? recommendations.length - 1 : prev - 1
                    )
                  }
                  aria-label="Previous featured pick"
                  className="w-9 h-9 rounded-full bg-white/15 hover:bg-white/25 backdrop-blur-sm flex items-center justify-center transition-colors"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <span className="text-xs font-mono text-white/75 px-1.5 tabular-nums">
                  {safeHeroIndex + 1}/{recommendations.length}
                </span>
                <button
                  type="button"
                  onClick={() =>
                    setHeroIndex((prev) => (prev + 1) % recommendations.length)
                  }
                  aria-label="Next featured pick"
                  className="w-9 h-9 rounded-full bg-white/15 hover:bg-white/25 backdrop-blur-sm flex items-center justify-center transition-colors"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Middle content: Poster + Details + Floating Vertical Action Rail */}
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-6">
              <div className="flex items-end gap-4 sm:gap-6 max-w-2xl">
                <button
                  type="button"
                  onClick={() => onSelectItem(featured.item)}
                  className="hidden sm:block shrink-0 hover:scale-[1.02] transition-transform focus-visible:outline-2 focus-visible:outline-white rounded-xl"
                >
                  <MediaPoster item={featured.item} size="md" showPlatformPill />
                </button>

                <div className="space-y-2.5 min-w-0">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-white/80">
                    <span>{featured.item.mediaType}</span>
                    <span aria-hidden="true">·</span>
                    <span>{featured.item.ageOrLength}</span>
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums">{featured.item.year}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-semibold text-amber-300 tabular-nums">
                      ★ {featured.item.rating.toFixed(1)}
                    </span>
                  </div>

                  <button
                    type="button"
                    onClick={() => onSelectItem(featured.item)}
                    className="text-left group"
                  >
                    <h1 className="text-2xl sm:text-4xl font-extrabold tracking-tight text-white group-hover:text-[#FF5A5F] transition-colors">
                      {featured.item.title}
                    </h1>
                  </button>

                  <p className="text-sm text-white/85 line-clamp-2 leading-relaxed">
                    {featured.item.description}
                  </p>

                  {/* Clickable Mood & Genre Graph Buttons */}
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    {featured.item.genres.slice(0, 2).map((genre) => (
                      <button
                        key={genre}
                        type="button"
                        onClick={() => onExploreFeature(`genre:${genre}`)}
                        className="px-2.5 py-1 rounded-lg border border-white/30 bg-white/10 hover:bg-white/20 text-xs font-semibold text-white transition-colors"
                      >
                        {genre}
                      </button>
                    ))}
                    {featured.item.moods.slice(0, 2).map((mood) => (
                      <button
                        key={mood}
                        type="button"
                        onClick={() => onExploreFeature(`mood:${mood}`)}
                        className="px-2.5 py-1 rounded-lg border border-amber-300/40 bg-amber-400/15 hover:bg-amber-400/25 text-xs font-semibold text-amber-100 transition-colors"
                      >
                        {mood}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Right action buttons (Watch, Like, Save/Status, Graph) */}
              <div className="flex md:flex-col items-center gap-2 shrink-0">
                {onWatchItem && featured.item.mediaType === MediaType.MOVIE && (
                  <button
                    type="button"
                    onClick={() => onWatchItem(featured.item)}
                    aria-label="Watch featured title"
                    className="min-h-[44px] min-w-[44px] px-3.5 py-2 rounded-xl bg-[#FF5A5F] hover:bg-[#FF5A5F]/90 text-white shadow-md flex items-center gap-2 text-xs font-bold transition-all"
                  >
                    <Play className="w-4 h-4 fill-current" />
                    <span className="md:hidden lg:inline">Watch</span>
                  </button>
                )}
                {(() => {
                  const edge = graph.getUserEdge(userId, featured.item.itemId);
                  const isLiked = edge?.isLiked ?? false;
                  const status = edge?.status ?? ItemStatus.NONE;
                  return (
                    <>
                      <button
                        type="button"
                        onClick={() => onToggleLike(featured.item.itemId)}
                        aria-label="Like featured title"
                        className={`min-h-[44px] min-w-[44px] px-3.5 py-2 rounded-xl flex items-center gap-2 text-xs font-semibold transition-all ${
                          isLiked
                            ? 'bg-[#FF5A5F] text-white shadow-md'
                            : 'bg-white/15 hover:bg-white/25 text-white backdrop-blur-sm'
                        }`}
                      >
                        <Heart className={`w-4 h-4 ${isLiked ? 'fill-current' : ''}`} />
                        <span className="md:hidden lg:inline">
                          {isLiked ? 'Liked' : 'Like'}
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() => onCycleStatus(featured.item.itemId)}
                        aria-label="Cycle shelf status"
                        className={`min-h-[44px] min-w-[44px] px-3.5 py-2 rounded-xl flex items-center gap-2 text-xs font-semibold transition-all ${
                          status !== ItemStatus.NONE
                            ? 'bg-white text-slate-900'
                            : 'bg-white/15 hover:bg-white/25 text-white backdrop-blur-sm'
                        }`}
                      >
                        {status === ItemStatus.COMPLETED ? (
                          <Check className="w-4 h-4 text-emerald-600" />
                        ) : status === ItemStatus.IN_PROGRESS ? (
                          <Clock className="w-4 h-4 text-amber-600" />
                        ) : (
                          <Bookmark
                            className={`w-4 h-4 ${
                              status === ItemStatus.WANT_TO_CONSUME
                                ? 'fill-[#FF5A5F] text-[#FF5A5F]'
                                : ''
                            }`}
                          />
                        )}
                        <span className="md:hidden lg:inline">
                          {status === ItemStatus.NONE ? 'Save' : status === ItemStatus.WANT_TO_CONSUME ? 'Want' : status}
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() => onInspectInGraph(featured.item.itemId)}
                        aria-label="Inspect in Graph Lab"
                        className="min-h-[44px] min-w-[44px] px-3.5 py-2 rounded-xl bg-white/15 hover:bg-white/25 text-white backdrop-blur-sm flex items-center gap-2 text-xs font-semibold transition-colors"
                      >
                        <GitBranch className="w-4 h-4" />
                        <span className="md:hidden lg:inline">Graph</span>
                      </button>
                    </>
                  );
                })()}
              </div>
            </div>

            {/* Signature Attribution Banner ("Because you liked X and Y") */}
            <div className="rounded-2xl bg-black/50 backdrop-blur-md border border-white/15 px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 text-sm font-medium text-white">
                <Sparkles className="w-4 h-4 text-[#FF5A5F] shrink-0" />
                <span>{featured.reasonText}</span>
              </div>
              {featured.jaccardBreakdown && (
                <button
                  type="button"
                  onClick={() => onFindSimilar(featured.item.itemId)}
                  className="text-xs font-mono text-white/80 hover:text-white flex items-center gap-1 tabular-nums shrink-0"
                >
                  <span>
                    Shared nodes: {featured.jaccardBreakdown.intersectionCount}/
                    {featured.jaccardBreakdown.unionCount}
                  </span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>
        </section>
      )}

      {/* Multi-Seed Recommendation Grid */}
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-lg sm:text-xl font-bold text-slate-900 tracking-tight">
            {feedTab} Cross-Media Picks
          </h2>
          <span className="text-xs font-medium text-slate-500 tabular-nums">
            {gridRecs.length} recommendations
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {gridRecs.map((rec) => {
            const { item } = rec;
            const edge = graph.getUserEdge(userId, item.itemId);
            const isLiked = edge?.isLiked ?? false;
            const status = edge?.status ?? ItemStatus.NONE;

            return (
              <article
                key={item.itemId}
                className="bg-white rounded-2xl border border-slate-200 p-4 flex flex-col justify-between gap-4 hover:border-slate-300 hover:shadow-sm transition-all"
              >
                <div className="flex gap-4">
                  <button
                    type="button"
                    onClick={() => onSelectItem(item)}
                    className="shrink-0 focus-visible:outline-2 focus-visible:outline-[#FF5A5F] rounded-xl"
                  >
                    <MediaPoster item={item} size="sm" />
                  </button>

                  <div className="min-w-0 flex-1 space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <FormatLabel mediaType={item.mediaType} compact />
                      <span className="text-xs font-bold text-[#FF5A5F] tabular-nums">
                        {rec.matchScore}% match
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={() => onSelectItem(item)}
                      className="text-left block w-full"
                    >
                      <h3 className="text-base font-bold text-slate-900 hover:text-[#FF5A5F] transition-colors truncate">
                        {item.title}
                      </h3>
                    </button>

                    <div className="flex flex-wrap items-center gap-x-1.5 text-xs text-slate-500">
                      <button
                        type="button"
                        onClick={() => onExploreFeature(`creator:${item.creator}`)}
                        className="hover:text-slate-900 hover:underline truncate max-w-[140px]"
                      >
                        {item.creator}
                      </button>
                      <span aria-hidden="true">·</span>
                      <span className="tabular-nums">{item.year}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-semibold text-slate-700 tabular-nums">
                        ★ {item.rating.toFixed(1)}
                      </span>
                    </div>

                    <div className="flex items-center gap-1.5 pt-0.5">
                      {item.platforms[0] && (
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${getPlatformBadgeStyle(
                            item.platforms[0]
                          )}`}
                        >
                          {item.platforms[0]}
                        </span>
                      )}
                      {item.moods.slice(0, 2).map((mood) => (
                        <button
                          key={mood}
                          type="button"
                          onClick={() => onExploreFeature(`mood:${mood}`)}
                          className="px-2 py-0.5 rounded-md text-[11px] font-semibold bg-[#F59E0B]/10 text-[#B45309] hover:bg-[#F59E0B]/20 transition-colors"
                        >
                          {mood}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Attribution String */}
                <div className="rounded-xl bg-slate-50 px-3 py-2 text-xs text-slate-700 flex items-center gap-2">
                  <Sparkles className="w-3.5 h-3.5 text-[#FF5A5F] shrink-0" />
                  <span className="line-clamp-1 font-medium">{rec.reasonText}</span>
                </div>

                {/* Card Footer Actions */}
                <div className="flex items-center justify-between pt-1 border-t border-slate-100">
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => onToggleLike(item.itemId)}
                      aria-label={`Like ${item.title}`}
                      className={`min-h-[38px] px-2.5 rounded-lg inline-flex items-center gap-1.5 text-xs font-semibold transition-colors ${
                        isLiked
                          ? 'bg-[#FF5A5F]/10 text-[#FF5A5F]'
                          : 'text-slate-600 hover:bg-slate-100'
                      }`}
                    >
                      <Heart className={`w-3.5 h-3.5 ${isLiked ? 'fill-current' : ''}`} />
                      <span>{isLiked ? 'Liked' : 'Like'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => onCycleStatus(item.itemId)}
                      className={`min-h-[38px] px-2.5 rounded-lg inline-flex items-center gap-1.5 text-xs font-semibold transition-colors ${
                        status !== ItemStatus.NONE
                          ? 'bg-slate-900 text-white'
                          : 'text-slate-600 hover:bg-slate-100'
                      }`}
                    >
                      <Bookmark
                        className={`w-3.5 h-3.5 ${
                          status === ItemStatus.WANT_TO_CONSUME ? 'fill-current' : ''
                        }`}
                      />
                      <span>
                        {status === ItemStatus.NONE
                          ? 'Save'
                          : status === ItemStatus.WANT_TO_CONSUME
                          ? 'Want'
                          : status}
                      </span>
                    </button>
                  </div>

                  <div className="flex items-center gap-1">
                    {onWatchItem && item.mediaType === MediaType.MOVIE && (
                      <button
                        type="button"
                        onClick={() => onWatchItem(item)}
                        className="min-h-[38px] px-2.5 rounded-lg text-xs font-semibold text-[#FF5A5F] hover:bg-[#FF5A5F]/10 inline-flex items-center gap-1 transition-colors"
                      >
                        <Play className="w-3 h-3 fill-current" />
                        <span>Watch</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => onFindSimilar(item.itemId)}
                      className="min-h-[38px] px-2.5 rounded-lg text-xs font-semibold text-slate-600 hover:text-[#FF5A5F] hover:bg-slate-100 transition-colors"
                    >
                      Similar
                    </button>
                    <button
                      type="button"
                      onClick={() => onInspectInGraph(item.itemId)}
                      aria-label={`Inspect ${item.title} in Graph Lab`}
                      className="min-h-[38px] px-2 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 transition-colors"
                    >
                      <GitBranch className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      </section>
    </div>
  );
};
