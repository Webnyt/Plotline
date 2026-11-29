import React, { useState, useMemo, useCallback } from 'react';
import {
  Search,
  Play,
  Heart,
  Bell,
  BellRing,
  Flame,
  ChevronRight,
  ChevronLeft,
  Info,
  Sparkles,
} from 'lucide-react';
import { MediaItem, MediaType, ItemStatus, VideoBoxCategory } from '../core/schema';
import { PlotlineGraph } from '../core/graph';
import { MediaPoster } from './MediaPoster';
import { ForYouView } from './ForYouView';
import { isMovie } from '../core/recommender';

interface VideoBoxHomeViewProps {
  graph: PlotlineGraph;
  userId: string;
  userName: string;
  onWatchItem: (item: MediaItem) => void;
  onSelectItem: (item: MediaItem) => void;
  onToggleLike: (itemId: string) => void;
  onUpdateStatus: (itemId: string, status: ItemStatus) => void;
  onCycleStatus: (itemId: string) => void;
  onExploreFeature: (featureKey: string) => void;
  onFindSimilar: (itemId: string) => void;
  onInspectInGraph: (itemId: string) => void;
  onOpenSearch: (query: string) => void;
  onOpenLibraryCategory: (category: VideoBoxCategory | 'ALL') => void;
  /** Rendered under the banner; gets the active category so it can filter. */
  afterHero?: (ctx: { channel: string; filter: (item: MediaItem) => boolean }) => React.ReactNode;
}

type TopChannel = 'Home' | 'African' | 'Shorts' | 'Western TV' | 'Anime' | 'Movie';
type QuickStrip = 'ALL' | 'Shorts' | 'Upcoming' | 'Updating';
type RankTab = 'Global' | 'Western' | 'Movie' | 'K-Drama';

const TOP_CHANNELS: TopChannel[] = ['Home', 'African', 'Shorts', 'Western TV', 'Anime', 'Movie'];
const QUICK_STRIPS: QuickStrip[] = ['ALL', 'Shorts', 'Upcoming', 'Updating'];
const RANK_TABS: RankTab[] = ['Global', 'Western', 'Movie', 'K-Drama'];

export const VideoBoxHomeView: React.FC<VideoBoxHomeViewProps> = ({
  graph,
  userId,
  userName,
  onWatchItem,
  onSelectItem,
  onToggleLike,
  onUpdateStatus,
  onCycleStatus,
  onExploreFeature,
  onFindSimilar,
  onInspectInGraph,
  onOpenSearch,
  onOpenLibraryCategory,
  afterHero,
}) => {
  const [homeMode, setHomeMode] = useState<'watch-box' | 'for-you'>('watch-box');
  const [channel, setChannel] = useState<TopChannel>('Home');
  const [quickStrip, setQuickStrip] = useState<QuickStrip>('ALL');
  const [rankTab, setRankTab] = useState<RankTab>('Global');
  const [heroIdx, setHeroIdx] = useState(0);
  const [searchInput, setSearchInput] = useState('');

  const allVideos = useMemo(
    () =>
      Array.from(graph.itemNodes.values()).filter(
        (item) => item.mediaType === MediaType.MOVIE
      ),
    [graph]
  );

  // Which titles belong to the active category (used by every row below).
  const channelFilter = useCallback(
    (i: MediaItem): boolean => {
      if (i.mediaType !== MediaType.MOVIE) return false;
      switch (channel) {
        case 'Home':
          return true;
        case 'African':
          return i.region === 'Africa' || Boolean(i.releaseSections?.includes('African'));
        case 'Shorts':
          return i.videoBoxCategory === 'Shorts' || Boolean(i.releaseSections?.includes('Shorts'));
        case 'Western TV':
          return (
            (i.videoBoxCategory === 'TV Series' || i.videoBoxCategory === 'Documentary') &&
            (i.region === 'America' || i.region === 'U.K')
          );
        case 'Anime':
          return i.videoBoxCategory === 'Anime';
        default:
          return isMovie(i);
      }
    },
    [channel]
  );

  const channelItems = useMemo(() => allVideos.filter(channelFilter), [allVideos, channelFilter]);

  // Slide in from the right when moving to a tab on the right, and vice versa.
  const [slideDir, setSlideDir] = useState<'right' | 'left'>('right');
  const switchChannel = (ch: TopChannel) => {
    if (ch === channel) return;
    setSlideDir(TOP_CHANNELS.indexOf(ch) > TOP_CHANNELS.indexOf(channel) ? 'right' : 'left');
    setChannel(ch);
    setHeroIdx(0);
    setQuickStrip('ALL');
    setRankTab('Global');
  };

  // Hero slides
  const heroItems = useMemo(() => {
    const heroes = channelItems.filter((i) => i.releaseSections?.includes('Hero'));
    return heroes.length > 0 ? heroes : channelItems.slice(0, 4);
  }, [channelItems]);

  const activeHero = heroItems[heroIdx % Math.max(1, heroItems.length)] ?? heroItems[0];

  // Ranked row items
  const rankedItems = useMemo(() => {
    let pool = channelItems;
    if (quickStrip === 'Shorts') {
      pool = pool.filter((i) => i.videoBoxCategory === 'Shorts');
    } else if (quickStrip === 'Upcoming') {
      pool = pool.filter((i) => i.releaseSections?.includes('Coming Soon'));
    } else if (quickStrip === 'Updating') {
      pool = pool.filter(
        (i) => i.releaseSections?.includes('Updating') || Boolean(i.episodeBadge)
      );
    }

    if (rankTab === 'Western') {
      pool = pool.filter((i) => i.region === 'America' || i.region === 'U.K');
    } else if (rankTab === 'Movie') {
      pool = pool.filter((i) => i.videoBoxCategory === 'Movie');
    } else if (rankTab === 'K-Drama') {
      pool = pool.filter((i) => i.region === 'Korea');
    }

    return [...pool]
      .sort((a, b) => (b.popularityScore ?? b.rating * 8000) - (a.popularityScore ?? a.rating * 8000))
      .slice(0, 6);
  }, [channelItems, quickStrip, rankTab]);

  const weeklyTop = useMemo(() => {
    const tagged = channelItems.filter((i) => i.releaseSections?.includes('Weekly TOP'));
    const pool = tagged.length >= 3 ? tagged : [...channelItems].sort((a, b) => b.rating - a.rating);
    return pool.slice(0, 6);
  }, [channelItems]);

  const comingSoon = useMemo(
    () => channelItems.filter((i) => i.releaseSections?.includes('Coming Soon')).slice(0, 6),
    [channelItems]
  );

  const hollywoodMovies = useMemo(
    () =>
      channel === 'Home' || channel === 'Movie'
        ? channelItems.filter((i) => i.releaseSections?.includes('Hollywood Movies')).slice(0, 6)
        : [],
    [channelItems, channel]
  );

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    if (searchInput.trim()) {
      onOpenSearch(searchInput.trim());
    }
  };

  if (homeMode === 'for-you') {
    return (
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3 bg-white rounded-2xl border border-slate-200 px-4 py-3">
          <div>
            <p className="text-sm font-bold text-slate-900">
              Plotline Graph Feed for {userName}
            </p>
            <p className="text-xs text-slate-500">
              Cross-media recommendations powered by your Watch Box plays, likes, and ratings
            </p>
          </div>
          <div className="inline-flex items-center p-1 rounded-xl bg-slate-100">
            <button
              type="button"
              onClick={() => setHomeMode('watch-box')}
              className="min-h-[36px] px-3.5 rounded-lg text-xs font-semibold text-slate-600 hover:text-slate-900 transition-colors"
            >
              Video Box
            </button>
            <button
              type="button"
              onClick={() => setHomeMode('for-you')}
              className="min-h-[36px] px-3.5 rounded-lg text-xs font-semibold bg-white text-slate-900 shadow-xs"
            >
              For You Graph
            </button>
          </div>
        </div>

        <ForYouView
          graph={graph}
          userId={userId}
          userName={userName}
          onSelectItem={onSelectItem}
          onWatchItem={onWatchItem}
          onToggleLike={onToggleLike}
          onCycleStatus={onCycleStatus}
          onExploreFeature={onExploreFeature}
          onFindSimilar={onFindSimilar}
          onInspectInGraph={onInspectInGraph}
          onOpenSearch={onOpenSearch}
        />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Category bar: sits above the banner and switches everything below it */}
      <div className="sticky top-12 md:top-16 z-20 -mx-4 sm:-mx-6 px-4 sm:px-6 py-2.5 bg-[#F8FAFC]/90 backdrop-blur-md">
        <div className="flex items-center gap-3">
          <nav
            aria-label="Categories"
            className="flex-1 flex items-center gap-2 overflow-x-auto no-scrollbar"
          >
            {TOP_CHANNELS.map((ch) => {
              const active = channel === ch;
              return (
                <button
                  key={ch}
                  type="button"
                  aria-pressed={active}
                  onClick={() => switchChannel(ch)}
                  className={`min-h-[38px] px-4 rounded-full text-sm font-bold whitespace-nowrap shrink-0 transition-all duration-200 ${
                    active
                      ? 'bg-slate-900 text-white shadow-sm scale-[1.02]'
                      : 'bg-white text-slate-600 border border-slate-200 hover:text-slate-900 hover:border-slate-300'
                  }`}
                >
                  {ch}
                </button>
              );
            })}
          </nav>
          <form onSubmit={handleSearch} className="relative hidden lg:block w-64 shrink-0">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Search movies, actors…"
              aria-label="Search"
              className="w-full h-10 pl-9 pr-3 rounded-full bg-white border border-slate-200 text-sm text-slate-900 placeholder:text-slate-500 focus:outline-none focus:border-[#FF5A5F]"
            />
          </form>
          <button
            type="button"
            onClick={() => onOpenSearch('')}
            aria-label="Search"
            className="lg:hidden min-h-[38px] min-w-[38px] rounded-full bg-white border border-slate-200 text-slate-600 flex items-center justify-center shrink-0"
          >
            <Search className="w-4 h-4" />
          </button>
        </div>
      </div>

      <div className="overflow-x-clip">
      <div
        key={channel}
        className={`space-y-6 ${slideDir === 'right' ? 'plotline-slide-from-right' : 'plotline-slide-from-left'}`}
      >
      {/* Featured Hero Cinema Carousel (Screenshot 1 Hero) */}
      {channelItems.length === 0 && (
        <div className="rounded-3xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
          Nothing in {channel} yet. Check back soon.
        </div>
      )}

      {activeHero && (
        <section
          className="relative overflow-hidden rounded-3xl bg-slate-950 border border-slate-200 shadow-sm text-white min-h-[310px] sm:min-h-[360px] flex flex-col justify-end"
          style={{
            background: activeHero.posterTheme.via
              ? `linear-gradient(135deg, ${activeHero.posterTheme.from} 0%, ${activeHero.posterTheme.via} 55%, ${activeHero.posterTheme.to} 100%)`
              : `linear-gradient(135deg, ${activeHero.posterTheme.from} 0%, ${activeHero.posterTheme.to} 100%)`,
          }}
        >
          {(activeHero.backdropUrl || activeHero.posterUrl) && (
            <img
              key={activeHero.itemId}
              src={activeHero.backdropUrl || activeHero.posterUrl}
              alt={activeHero.title}
              referrerPolicy="no-referrer"
              className="absolute inset-0 w-full h-full object-cover opacity-55"
              onError={(e) => {
                e.currentTarget.style.display = 'none';
              }}
            />
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/45 to-black/20 pointer-events-none" />

          {/* Carousel Controls Top Right */}
          {heroItems.length > 1 && (
            <div className="absolute top-4 right-4 z-20 flex items-center gap-1.5">
              <button
                type="button"
                aria-label="Previous spotlight"
                onClick={() =>
                  setHeroIdx((prev) => (prev === 0 ? heroItems.length - 1 : prev - 1))
                }
                className="w-9 h-9 rounded-full bg-black/45 hover:bg-black/70 backdrop-blur-sm flex items-center justify-center text-white"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                aria-label="Next spotlight"
                onClick={() => setHeroIdx((prev) => (prev + 1) % heroItems.length)}
                className="w-9 h-9 rounded-full bg-black/45 hover:bg-black/70 backdrop-blur-sm flex items-center justify-center text-white"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          )}

          <div className="relative z-10 p-5 sm:p-8 flex flex-col md:flex-row md:items-end justify-between gap-5">
            <div className="space-y-2 max-w-2xl">
              <div className="flex flex-wrap items-center gap-2 text-xs text-white/80">
                <span>{activeHero.videoBoxCategory ?? 'Featured'}</span>
                {activeHero.region && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>{activeHero.region}</span>
                  </>
                )}
                <span aria-hidden="true">·</span>
                <span className="tabular-nums">{activeHero.year}</span>
                <span aria-hidden="true">·</span>
                <span className="font-semibold text-amber-300 tabular-nums">
                  ★ {activeHero.rating.toFixed(1)}
                </span>
              </div>

              <h1 className="text-2xl sm:text-4xl font-extrabold tracking-tight text-white">
                {activeHero.title}
              </h1>

              <p className="text-xs sm:text-sm text-white/85 line-clamp-2">
                {activeHero.description}
              </p>

              <div className="flex flex-wrap items-center gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => onWatchItem(activeHero)}
                  className="min-h-[44px] px-5 py-2.5 rounded-xl bg-[#FF5A5F] hover:bg-[#FF5A5F]/90 text-white text-sm font-bold inline-flex items-center gap-2 shadow-md transition-colors"
                >
                  <Play className="w-4 h-4 fill-current" />
                  <span>Watch Now</span>
                </button>

                <button
                  type="button"
                  onClick={() => onToggleLike(activeHero.itemId)}
                  className={`min-h-[44px] px-4 py-2.5 rounded-xl text-sm font-semibold inline-flex items-center gap-2 backdrop-blur-sm transition-colors ${
                    graph.getUserEdge(userId, activeHero.itemId)?.isLiked
                      ? 'bg-white text-[#FF5A5F]'
                      : 'bg-white/15 hover:bg-white/25 text-white'
                  }`}
                >
                  <Heart
                    className={`w-4 h-4 ${
                      graph.getUserEdge(userId, activeHero.itemId)?.isLiked ? 'fill-current' : ''
                    }`}
                  />
                  <span>
                    {graph.getUserEdge(userId, activeHero.itemId)?.isLiked ? 'Liked' : 'Like'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => onSelectItem(activeHero)}
                  className="min-h-[44px] px-4 py-2.5 rounded-xl bg-white/15 hover:bg-white/25 backdrop-blur-sm text-white text-sm font-semibold inline-flex items-center gap-2 transition-colors"
                >
                  <Info className="w-4 h-4" />
                  <span>Details & Links</span>
                </button>
              </div>
            </div>

            {/* Pagination Dots */}
            {heroItems.length > 1 && (
              <div className="flex items-center gap-1.5 self-start md:self-end">
                {heroItems.map((h, i) => (
                  <button
                    key={h.itemId}
                    type="button"
                    aria-label={`Spotlight ${i + 1}`}
                    onClick={() => setHeroIdx(i)}
                    className={`h-2 rounded-full transition-all ${
                      i === heroIdx % heroItems.length
                        ? 'w-6 bg-[#FF5A5F]'
                        : 'w-2 bg-white/40 hover:bg-white/70'
                    }`}
                  />
                ))}
              </div>
            )}
          </div>
        </section>
      )}

      {afterHero?.({ channel, filter: channelFilter })}


      {/* Quick Category Strip: ALL, Shorts, Upcoming, Updating (Screenshot 1 Middle Strip) */}
      <section className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {QUICK_STRIPS.map((strip) => {
          const active = quickStrip === strip;
          return (
            <button
              key={strip}
              type="button"
              onClick={() => setQuickStrip(strip)}
              className={`min-h-[44px] px-4 py-2.5 rounded-2xl border text-sm font-bold flex items-center justify-between transition-all ${
                active
                  ? 'bg-slate-900 border-slate-900 text-white shadow-xs'
                  : 'bg-white border-slate-200 text-slate-700 hover:border-[#FF5A5F]'
              }`}
            >
              <span>{strip}</span>
              <span
                className={`text-xs font-semibold tabular-nums ${
                  active ? 'text-[#FF5A5F]' : 'text-slate-400'
                }`}
              >
                {strip === 'ALL'
                  ? 'Browse'
                  : strip === 'Shorts'
                  ? 'HD'
                  : strip === 'Upcoming'
                  ? 'Soon'
                  : 'Live'}
              </span>
            </button>
          );
        })}
      </section>


      {rankedItems.length > 0 && (
        <>
      {/* Ranked Trending Section: Global, Western, Movie, K-Drama (Screenshot 1) */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          {channel !== 'Home' ? (
            <h2 className="text-lg font-extrabold text-slate-900">Top in {channel}</h2>
          ) : (
          <div className="flex items-center gap-4 overflow-x-auto no-scrollbar">
            {RANK_TABS.map((tab) => {
              const active = rankTab === tab;
              return (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setRankTab(tab)}
                  className={`py-1 text-base font-bold border-b-2 transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? 'border-[#FF5A5F] text-slate-900'
                      : 'border-transparent text-slate-400 hover:text-slate-800'
                  }`}
                >
                  {tab}
                </button>
              );
            })}
          </div>
          )}

          <button
            type="button"
            onClick={() => onOpenLibraryCategory('ALL')}
            className="text-xs font-semibold text-slate-600 hover:text-[#FF5A5F] inline-flex items-center gap-1"
          >
            <span>Open Full Library</span>
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3.5">
          {rankedItems.map((item, idx) => {
            const edge = graph.getUserEdge(userId, item.itemId);
            const heat = item.popularityScore ?? Math.round(item.rating * 9200);
            return (
              <article key={item.itemId} className="group flex flex-col gap-2">
                <button
                  type="button"
                  onClick={() => onWatchItem(item)}
                  className="text-left focus-visible:outline-2 focus-visible:outline-[#FF5A5F] rounded-2xl"
                >
                  <MediaPoster
                    item={item}
                    size="lg"
                    rankBadge={idx + 1}
                    showEpisodeBadge
                    showPlayAffordance
                  />
                </button>
                <div className="px-0.5 space-y-0.5">
                  <button
                    type="button"
                    onClick={() => onSelectItem(item)}
                    className="text-left block w-full"
                  >
                    <h3 className="text-sm font-bold text-slate-900 group-hover:text-[#FF5A5F] truncate transition-colors">
                      {item.title}
                    </h3>
                  </button>
                  <div className="flex items-center justify-between text-xs text-slate-500 tabular-nums">
                    <span className="inline-flex items-center gap-1 font-semibold text-[#FF5A5F]">
                      <Flame className="w-3.5 h-3.5 fill-current" />
                      <span>{heat.toLocaleString()}</span>
                    </span>
                    {edge?.watchProgress ? (
                      <span className="text-[11px] font-semibold text-emerald-600">
                        {edge.watchProgress}%
                      </span>
                    ) : (
                      <span>{item.region ?? item.year}</span>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      </section>
        </>
      )}

      {weeklyTop.length > 0 && (
        <>
      {/* Weekly TOP Section (Screenshot 2) */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-lg sm:text-xl font-bold text-slate-900 tracking-tight">
            Weekly TOP
          </h2>
          <button
            type="button"
            onClick={() => onOpenLibraryCategory('TV Series')}
            className="text-xs font-semibold text-slate-500 hover:text-[#FF5A5F] inline-flex items-center gap-1"
          >
            <span>See more</span>
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3.5">
          {weeklyTop.map((item) => (
            <article key={item.itemId} className="group flex flex-col gap-2">
              <button
                type="button"
                onClick={() => onWatchItem(item)}
                className="text-left rounded-2xl focus-visible:outline-2 focus-visible:outline-[#FF5A5F]"
              >
                <MediaPoster item={item} size="lg" showEpisodeBadge showPlayAffordance />
              </button>
              <button
                type="button"
                onClick={() => onSelectItem(item)}
                className="text-left px-0.5"
              >
                <h3 className="text-sm font-bold text-slate-900 group-hover:text-[#FF5A5F] line-clamp-2 leading-snug transition-colors">
                  {item.title}
                </h3>
              </button>
            </article>
          ))}
        </div>
      </section>
        </>
      )}

      {comingSoon.length > 0 && (
        <>
      {/* Coming Soon with "Remind me" (Screenshot 2) */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-lg sm:text-xl font-bold text-slate-900 tracking-tight">
            Coming Soon
          </h2>
          <span className="text-xs text-slate-500">
            Tap Remind me to add directly to My Stuff & Watchlist
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          {comingSoon.map((item) => {
            const status = graph.getUserEdge(userId, item.itemId)?.status ?? ItemStatus.NONE;
            const reminded = status !== ItemStatus.NONE;

            return (
              <article
                key={item.itemId}
                className="bg-white rounded-2xl border border-slate-200 p-3.5 flex items-center gap-4 hover:border-slate-300 transition-colors"
              >
                <button
                  type="button"
                  onClick={() => onWatchItem(item)}
                  className="shrink-0 group relative rounded-xl overflow-hidden"
                >
                  <MediaPoster item={item} size="md" showPlayAffordance />
                  {item.episodeBadge && (
                    <span className="absolute top-2 left-2 z-20 px-1.5 py-0.5 rounded bg-slate-950/85 text-white text-[10px] font-bold">
                      {item.episodeBadge}
                    </span>
                  )}
                </button>

                <div className="min-w-0 flex-1 space-y-2">
                  <button
                    type="button"
                    onClick={() => onSelectItem(item)}
                    className="text-left block w-full"
                  >
                    <h3 className="text-base font-bold text-slate-900 hover:text-[#FF5A5F] truncate transition-colors">
                      {item.title}
                    </h3>
                  </button>
                  <p className="text-xs text-slate-500 tabular-nums">
                    {item.subscriberCount ??
                      `${Math.round((item.curatorCount ?? 120) * 1.4)}K subscribers`}
                  </p>
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateStatus(
                        item.itemId,
                        reminded ? ItemStatus.NONE : ItemStatus.WANT_TO_CONSUME
                      )
                    }
                    className={`w-full min-h-[40px] px-3 rounded-xl text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors ${
                      reminded
                        ? 'bg-slate-900 text-white'
                        : 'bg-[#2563EB] hover:bg-[#1D4ED8] text-white'
                    }`}
                  >
                    {reminded ? (
                      <>
                        <BellRing className="w-3.5 h-3.5" />
                        <span>Reminded</span>
                      </>
                    ) : (
                      <>
                        <Bell className="w-3.5 h-3.5" />
                        <span>Remind me</span>
                      </>
                    )}
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      </section>
        </>
      )}

      {hollywoodMovies.length > 0 && (
        <>
      {/* Hollywood Movies Row (Screenshot 2) */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-lg sm:text-xl font-bold text-slate-900 tracking-tight">
            Hollywood Movies
          </h2>
          <button
            type="button"
            onClick={() => onOpenLibraryCategory('Movie')}
            className="text-xs font-semibold text-slate-500 hover:text-[#FF5A5F] inline-flex items-center gap-1"
          >
            <span>Browse all movies</span>
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3.5">
          {hollywoodMovies.map((item) => (
            <article key={item.itemId} className="group flex flex-col gap-2">
              <button
                type="button"
                onClick={() => onWatchItem(item)}
                className="text-left rounded-2xl focus-visible:outline-2 focus-visible:outline-[#FF5A5F]"
              >
                <MediaPoster item={item} size="lg" showPlayAffordance />
              </button>
              <button
                type="button"
                onClick={() => onSelectItem(item)}
                className="text-left px-0.5 space-y-0.5"
              >
                <h3 className="text-sm font-bold text-slate-900 group-hover:text-[#FF5A5F] truncate transition-colors">
                  {item.title}
                </h3>
                <p className="text-xs text-slate-500 truncate">
                  {item.genres[0]} · {item.year}
                </p>
              </button>
            </article>
          ))}
        </div>
      </section>
        </>
      )}


      </div>
      </div>
    </div>
  );
};
