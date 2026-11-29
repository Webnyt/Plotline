import React, { useState, useMemo } from 'react';
import {
  Bookmark,
  Clock,
  Check,
  Plus,
  Heart,
  Trash2,
  GitBranch,
  X,
  Play,
  History,
} from 'lucide-react';
import { MediaItem, MediaType, ItemStatus, CustomList } from '../core/schema';
import { PlotlineGraph } from '../core/graph';
import { MediaPoster } from './MediaPoster';
import { FormatLabel } from './FormatMeta';
import { TasteDnaRadarCard } from './TasteDnaRadarCard';
import { useEscapeKey } from '../hooks/useEscapeKey';
import { useBodyScrollLock } from '../hooks/useBodyScrollLock';

interface MyStuffViewProps {
  graph: PlotlineGraph;
  userId: string;
  userName: string;
  customLists: CustomList[];
  onSelectItem: (item: MediaItem) => void;
  onUpdateStatus: (itemId: string, status: ItemStatus) => void;
  onToggleLike: (itemId: string) => void;
  onInspectInGraph: (itemId: string) => void;
  onCreateList: (name: string, description: string) => void;
  onToggleItemInCustomList: (listId: string, itemId: string) => void;
  onWatchItem?: (item: MediaItem) => void;
}

const MEDIA_TABS: (MediaType | 'All')[] = [
  'All',
  MediaType.MOVIE,
  MediaType.BOOK,
  MediaType.PODCAST,
];

const SHELVES: { status: ItemStatus; title: string; subtitle: string }[] = [
  {
    status: ItemStatus.WANT_TO_CONSUME,
    title: 'Want to Watch / Read',
    subtitle: 'Queued in your graph edge register',
  },
  {
    status: ItemStatus.IN_PROGRESS,
    title: 'Now Watching / Reading',
    subtitle: 'Currently active across formats',
  },
  {
    status: ItemStatus.COMPLETED,
    title: 'Completed',
    subtitle: 'Excluded from For You recs in O(1)',
  },
];

export const MyStuffView: React.FC<MyStuffViewProps> = ({
  graph,
  userId,
  userName,
  customLists,
  onSelectItem,
  onUpdateStatus,
  onToggleLike,
  onInspectInGraph,
  onCreateList,
  onToggleItemInCustomList,
  onWatchItem,
}) => {
  const [mediaFilter, setMediaFilter] = useState<MediaType | 'All'>('All');
  const [activeShelf, setActiveShelf] = useState<ItemStatus>(ItemStatus.WANT_TO_CONSUME);
  const [selectedListId, setSelectedListId] = useState<string | null>(
    customLists[0]?.id ?? null
  );
  const [showNewListModal, setShowNewListModal] = useState(false);
  useEscapeKey(() => setShowNewListModal(false), showNewListModal);
  useBodyScrollLock(showNewListModal);
  const [newListName, setNewListName] = useState('');
  const [newListDesc, setNewListDesc] = useState('');
  const [addToListItemId, setAddToListItemId] = useState('mov_severance');

  const shelfData = useMemo(() => {
    return SHELVES.map((s) => ({
      ...s,
      entries: graph.getUserItemsByStatus(userId, s.status, mediaFilter),
    }));
  }, [graph, userId, mediaFilter]);

  const activeShelfEntries =
    shelfData.find((s) => s.status === activeShelf)?.entries ?? [];

  const allCatalog = useMemo(() => Array.from(graph.itemNodes.values()), [graph]);
  const selectedList =
    customLists.find((l) => l.id === selectedListId) ?? customLists[0] ?? null;

  const [showAllHistory, setShowAllHistory] = useState(false);
  const [historyMediaFilter, setHistoryMediaFilter] = useState<MediaType | 'All'>('All');

  const allWatchHistory = useMemo(
    () => graph.getWatchHistory(userId),
    [graph, userId]
  );

  const watchHistory = useMemo(
    () => graph.getWatchHistory(userId, historyMediaFilter),
    [graph, userId, historyMediaFilter]
  );

  const visibleHistory = showAllHistory ? watchHistory : watchHistory.slice(0, 6);

  const watchStats = useMemo(() => {
    const interactions = graph.getUserInteractionsList(userId);
    let totalSeconds = 0;
    for (const entry of allWatchHistory) {
      totalSeconds += entry.watchSeconds;
    }
    let filteredSeconds = 0;
    for (const entry of watchHistory) {
      filteredSeconds += entry.watchSeconds;
    }
    return {
      totalEdges: interactions.length,
      trackedVideos: allWatchHistory.length,
      totalMinutes: totalSeconds > 0 ? Math.max(1, Math.round(totalSeconds / 60)) : 0,
      filteredMinutes: filteredSeconds > 0 ? Math.max(1, Math.round(filteredSeconds / 60)) : 0,
    };
  }, [graph, userId, allWatchHistory, watchHistory]);

  const formatWatchedDate = (iso: string) => {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime()) || d.getTime() === 0) return 'Recently';
    const now = new Date();
    const startToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    const startItem = new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
    const diffDays = Math.round((startToday - startItem) / (1000 * 60 * 60 * 24));
    if (diffDays <= 0) return 'Today';
    if (diffDays === 1) return 'Yesterday';
    if (diffDays < 30) return `${diffDays}d ago`;
    return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  };

  const formatWatchDuration = (seconds: number) => {
    if (!seconds || seconds <= 0) return '';
    if (seconds < 60) return `${seconds}s watched`;
    const mins = Math.round(seconds / 60);
    if (mins < 60) return `${mins}m watched`;
    const hrs = Math.floor(mins / 60);
    const rem = mins % 60;
    return rem > 0 ? `${hrs}h ${rem}m watched` : `${hrs}h watched`;
  };

  const handleCreateListSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newListName.trim()) return;
    onCreateList(newListName.trim(), newListDesc.trim());
    setNewListName('');
    setNewListDesc('');
    setShowNewListModal(false);
  };

  return (
    <div className="space-y-6">
      {/* Header & Media Type Tabs (Screenshot 1 Style) */}
      <section className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h1 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">
              My Stuff
            </h1>
            <p className="text-xs sm:text-sm text-slate-500">
              Stateful directed edge register for {userName} · Updating to Completed automatically filters recommendations in O(1).
            </p>
          </div>
          <div className="text-left sm:text-right">
            <span className="text-xs font-mono text-slate-400 tabular-nums block">
              {watchStats.totalEdges} active user edges
            </span>
            {watchStats.trackedVideos > 0 && (
              <span className="text-[11px] font-semibold text-slate-600 tabular-nums">
                Watch usage: {watchStats.trackedVideos} {watchStats.trackedVideos === 1 ? 'title' : 'titles'} · {watchStats.totalMinutes} min tracked
              </span>
            )}
          </div>
        </div>

        <div className="flex items-center gap-6 border-b border-slate-100 overflow-x-auto no-scrollbar">
          {MEDIA_TABS.map((tab) => {
            const active = mediaFilter === tab;
            return (
              <button
                key={tab}
                type="button"
                onClick={() => setMediaFilter(tab)}
                className={`pb-2.5 text-sm font-semibold border-b-2 transition-colors whitespace-nowrap shrink-0 ${
                  active
                    ? 'border-[#FF5A5F] text-slate-900'
                    : 'border-transparent text-slate-500 hover:text-slate-900'
                }`}
              >
                {tab === 'All' ? 'All Media' : tab}
              </button>
            );
          })}
        </div>

        {/* 3 Shelf Summary Cards (Screenshot 1: Want to Read, Now Reading, Read) */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5 pt-1">
          {shelfData.map((shelf) => {
            const isSelected = activeShelf === shelf.status;
            const previewItem = shelf.entries[0]?.item;
            const Icon =
              shelf.status === ItemStatus.WANT_TO_CONSUME
                ? Bookmark
                : shelf.status === ItemStatus.IN_PROGRESS
                ? Clock
                : Check;

            return (
              <button
                key={shelf.status}
                type="button"
                onClick={() => setActiveShelf(shelf.status)}
                className={`p-3.5 rounded-2xl border text-left flex items-center gap-4 transition-all ${
                  isSelected
                    ? 'border-[#FF5A5F] bg-[#FF5A5F]/5 shadow-xs'
                    : 'border-slate-200 bg-white hover:border-slate-300'
                }`}
              >
                {previewItem ? (
                  <MediaPoster item={previewItem} size="sm" />
                ) : (
                  <div className="w-16 h-24 rounded-lg bg-slate-100 border border-slate-200 flex items-center justify-center text-slate-400 shrink-0">
                    <Icon className="w-6 h-6" />
                  </div>
                )}

                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex items-center gap-1.5">
                    <Icon
                      className={`w-4 h-4 shrink-0 ${
                        isSelected ? 'text-[#FF5A5F]' : 'text-slate-500'
                      }`}
                    />
                    <h2 className="text-sm font-bold text-slate-900 truncate">
                      {shelf.title}
                    </h2>
                  </div>
                  <p className="text-xs font-semibold text-slate-700 tabular-nums">
                    {shelf.entries.length} {shelf.entries.length === 1 ? 'Item' : 'Items'}
                  </p>
                  <p className="text-[11px] text-slate-500 line-clamp-1">
                    {shelf.subtitle}
                  </p>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Taste DNA Radar Chart (Movies vs Books vs Podcasts Balance) */}
      <TasteDnaRadarCard
        graph={graph}
        userId={userId}
        userName={userName}
        activeMediaFilter={mediaFilter}
        onSelectMediaFilter={setMediaFilter}
      />

      {/* Active Shelf Items Grid */}
      <section className="space-y-3">
        <div className="flex items-center justify-between px-1">
          <h2 className="text-base sm:text-lg font-bold text-slate-900">
            {SHELVES.find((s) => s.status === activeShelf)?.title}
          </h2>
          <span className="text-xs text-slate-500 tabular-nums">
            {activeShelfEntries.length} saved
          </span>
        </div>

        {activeShelfEntries.length === 0 ? (
          <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center space-y-2">
            <p className="text-sm font-bold text-slate-800">
              No items in this shelf yet
            </p>
            <p className="text-xs text-slate-500">
              Bookmark any Movie, Book, or Podcast from For You or Explore to track it here.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
            {activeShelfEntries.map(({ item, edge }) => (
              <div
                key={item.itemId}
                className="bg-white rounded-2xl border border-slate-200 p-3.5 flex gap-3.5 items-start"
              >
                <button
                  type="button"
                  onClick={() => onSelectItem(item)}
                  className="shrink-0"
                >
                  <MediaPoster item={item} size="sm" ratingBadge={edge.rating} />
                </button>

                <div className="min-w-0 flex-1 space-y-2">
                  <div>
                    <FormatLabel mediaType={item.mediaType} compact />
                    <button
                      type="button"
                      onClick={() => onSelectItem(item)}
                      className="text-left block w-full mt-0.5"
                    >
                      <h3 className="text-sm font-bold text-slate-900 hover:text-[#FF5A5F] truncate">
                        {item.title}
                      </h3>
                    </button>
                    <p className="text-xs text-slate-500 truncate">
                      {item.creator} · {item.year}
                    </p>
                  </div>

                  {typeof edge.watchProgress === 'number' && edge.watchProgress > 0 && (
                    <div className="space-y-1">
                      <div className="flex items-center justify-between text-[11px] text-slate-500 tabular-nums">
                        <span>{edge.watchProgress}% watched</span>
                        {typeof edge.watchSeconds === 'number' && edge.watchSeconds > 0 && (
                          <span>{Math.max(1, Math.round(edge.watchSeconds / 60))}m</span>
                        )}
                      </div>
                      <div className="h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
                        <div
                          className="h-full rounded-full bg-[#FF5A5F]"
                          style={{ width: `${Math.min(100, edge.watchProgress)}%` }}
                        />
                      </div>
                    </div>
                  )}

                  <div className="flex items-center gap-1.5">
                    {item.mediaType === MediaType.MOVIE && onWatchItem && (
                      <button
                        type="button"
                        onClick={() => onWatchItem(item)}
                        aria-label={`Watch ${item.title}`}
                        className="h-8 px-2.5 rounded-lg bg-[#FF5A5F] hover:bg-[#FF5A5F]/90 text-white text-[11px] font-bold inline-flex items-center gap-1 shrink-0 whitespace-nowrap"
                      >
                        <Play className="w-3 h-3 fill-current" />
                        <span>Watch</span>
                      </button>
                    )}

                    <select
                      value={edge.status}
                      onChange={(e) =>
                        onUpdateStatus(item.itemId, e.target.value as ItemStatus)
                      }
                      aria-label={`Change status for ${item.title}`}
                      className="h-8 px-2 rounded-lg bg-slate-50 border border-slate-200 text-[11px] font-semibold text-slate-800 flex-1 min-w-0"
                    >
                      <option value={ItemStatus.WANT_TO_CONSUME}>Want</option>
                      <option value={ItemStatus.IN_PROGRESS}>In Progress</option>
                      <option value={ItemStatus.COMPLETED}>Completed</option>
                      <option value={ItemStatus.NONE}>Remove</option>
                    </select>

                    <button
                      type="button"
                      onClick={() => onToggleLike(item.itemId)}
                      aria-label={`Toggle like for ${item.title}`}
                      className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                        edge.isLiked
                          ? 'bg-[#FF5A5F]/10 text-[#FF5A5F]'
                          : 'text-slate-400 hover:bg-slate-100'
                      }`}
                    >
                      <Heart className={`w-3.5 h-3.5 ${edge.isLiked ? 'fill-current' : ''}`} />
                    </button>

                    <button
                      type="button"
                      onClick={() => onInspectInGraph(item.itemId)}
                      aria-label={`Inspect ${item.title} in Graph`}
                      className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-400 hover:text-slate-900 hover:bg-slate-100 shrink-0"
                    >
                      <GitBranch className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Dedicated Watch History Section (Chronological Graph Usage Feed) */}
      <section
        aria-label="Watch History"
        className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 space-y-4"
      >
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="w-9 h-9 rounded-xl bg-[#FF5A5F]/10 text-[#FF5A5F] flex items-center justify-center shrink-0 mt-0.5">
              <History className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-slate-900 tracking-tight">
                Watch History
              </h2>
              <p className="text-xs text-slate-500">
                Chronological list of recently consumed titles pulled from your graph interactions
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3 self-start md:self-center">
            <label htmlFor="watch-history-media-filter" className="sr-only">
              Filter watch history by media type
            </label>
            <select
              id="watch-history-media-filter"
              aria-label="Filter watch history by media format"
              value={historyMediaFilter}
              onChange={(e) => {
                setHistoryMediaFilter(e.target.value as MediaType | 'All');
                setShowAllHistory(false);
              }}
              className="min-h-[36px] px-3 rounded-xl bg-slate-50 border border-slate-200 text-xs font-semibold text-slate-800 hover:border-slate-300 focus:outline-none focus:border-[#FF5A5F] transition-colors"
            >
              <option value="All">All Media</option>
              <option value={MediaType.MOVIE}>Movies</option>
              <option value={MediaType.BOOK}>Books</option>
              <option value={MediaType.PODCAST}>Podcasts</option>
            </select>

            <span className="text-xs font-semibold text-slate-600 tabular-nums whitespace-nowrap">
              {watchHistory.length} {watchHistory.length === 1 ? 'title' : 'titles'}
              {watchStats.filteredMinutes > 0 ? ` · ${watchStats.filteredMinutes} min` : ''}
            </span>

            {watchHistory.length > 6 && (
              <button
                type="button"
                onClick={() => setShowAllHistory((prev) => !prev)}
                className="text-xs font-semibold text-[#FF5A5F] hover:underline whitespace-nowrap"
              >
                {showAllHistory ? 'Show recent 6' : `View all (${watchHistory.length})`}
              </button>
            )}
          </div>
        </div>

        {watchHistory.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/70 p-6 text-center space-y-2">
            <p className="text-sm font-bold text-slate-800">
              {historyMediaFilter === 'All'
                ? 'No watch history recorded yet'
                : `No ${
                    historyMediaFilter === MediaType.MOVIE
                      ? 'Movies'
                      : historyMediaFilter
                  } in history yet`}
            </p>
            <p className="text-xs text-slate-500 max-w-md mx-auto">
              {historyMediaFilter === 'All'
                ? 'Open any movie, series, book, or podcast to track your chronological timeline and completion progress here.'
                : 'Mark titles as In Progress or Completed from Home or Explore to see them listed chronologically here.'}
            </p>
            {historyMediaFilter !== 'All' && (
              <button
                type="button"
                onClick={() => setHistoryMediaFilter('All')}
                className="mt-1 min-h-[36px] px-3.5 rounded-xl bg-white border border-slate-200 text-xs font-semibold text-slate-700 hover:text-[#FF5A5F] hover:border-[#FF5A5F] transition-colors"
              >
                Show all media
              </button>
            )}
          </div>
        ) : (
          <ol className="divide-y divide-slate-100">
            {visibleHistory.map(({ item, edge, progressPct, watchSeconds, watchedAt }) => {
              const isDone = progressPct >= 100 || edge.status === ItemStatus.COMPLETED;
              const durationText = formatWatchDuration(watchSeconds);

              return (
                <li
                  key={item.itemId}
                  className="py-3 first:pt-1 last:pb-1 flex flex-col sm:flex-row sm:items-center gap-3.5"
                >
                  <div className="flex items-center gap-3.5 min-w-0 flex-1">
                    <button
                      type="button"
                      onClick={() =>
                        item.mediaType === MediaType.MOVIE && onWatchItem
                          ? onWatchItem(item)
                          : onSelectItem(item)
                      }
                      aria-label={`Open ${item.title}`}
                      className="shrink-0 rounded-lg focus-visible:outline-2 focus-visible:outline-[#FF5A5F]"
                    >
                      <MediaPoster item={item} size="xs" />
                    </button>

                    <div className="min-w-0 flex-1 space-y-1.5">
                      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-0.5">
                        <button
                          type="button"
                          onClick={() => onSelectItem(item)}
                          className="text-left min-w-0"
                        >
                          <h3 className="text-sm font-bold text-slate-900 hover:text-[#FF5A5F] truncate transition-colors">
                            {item.title}
                          </h3>
                        </button>
                        <div className="flex items-center gap-2 text-[11px] text-slate-500 tabular-nums shrink-0">
                          <span>{formatWatchedDate(watchedAt)}</span>
                          <span aria-hidden="true">·</span>
                          <span
                            className={`font-semibold ${
                              isDone ? 'text-emerald-600' : 'text-[#FF5A5F]'
                            }`}
                          >
                            {isDone ? 'Completed' : 'In Progress'}
                          </span>
                        </div>
                      </div>

                      <p className="text-xs text-slate-500 truncate">
                        {item.videoBoxCategory ?? item.mediaType} · {item.creator} · {item.year}
                        {durationText ? ` · ${durationText}` : ''}
                      </p>

                      {/* Progress Indicator */}
                      <div className="flex items-center gap-3">
                        <div
                          role="progressbar"
                          aria-label={`${item.title} watch progress`}
                          aria-valuenow={progressPct}
                          aria-valuemin={0}
                          aria-valuemax={100}
                          className="flex-1 h-2 rounded-full bg-slate-100 overflow-hidden"
                        >
                          <div
                            className={`h-full rounded-full transition-all ${
                              isDone ? 'bg-emerald-500' : 'bg-[#FF5A5F]'
                            }`}
                            style={{ width: `${Math.min(100, Math.max(4, progressPct))}%` }}
                          />
                        </div>
                        <span className="text-xs font-bold text-slate-700 tabular-nums w-10 text-right shrink-0">
                          {progressPct}%
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 pl-15 sm:pl-0 shrink-0">
                    {item.mediaType === MediaType.MOVIE && onWatchItem && (
                      <button
                        type="button"
                        onClick={() => onWatchItem(item)}
                        className="min-h-[36px] px-3 rounded-lg bg-slate-900 hover:bg-[#FF5A5F] text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
                      >
                        <Play className="w-3 h-3 fill-current" />
                        <span>{isDone ? 'Rewatch' : 'Resume'}</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => onToggleLike(item.itemId)}
                      aria-label={`Toggle like for ${item.title}`}
                      className={`w-9 h-9 rounded-lg flex items-center justify-center transition-colors ${
                        edge.isLiked
                          ? 'bg-[#FF5A5F]/10 text-[#FF5A5F]'
                          : 'text-slate-400 hover:bg-slate-100'
                      }`}
                    >
                      <Heart className={`w-3.5 h-3.5 ${edge.isLiked ? 'fill-current' : ''}`} />
                    </button>

                    <button
                      type="button"
                      onClick={() => onInspectInGraph(item.itemId)}
                      aria-label={`Inspect ${item.title} in Graph`}
                      className="w-9 h-9 rounded-lg flex items-center justify-center text-slate-400 hover:text-slate-900 hover:bg-slate-100 transition-colors"
                    >
                      <GitBranch className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </li>
              );
            })}
          </ol>
        )}
      </section>

      {/* Lists Section (Screenshot 1 Bottom "Lists +") */}
      <section className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-lg font-bold text-slate-900">Lists</h2>
            <p className="text-xs text-slate-500">
              Curated cross-media collections (IN_LIST_EDGE registers)
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowNewListModal(true)}
            aria-label="Create new list"
            className="min-h-[40px] px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
          >
            <Plus className="w-4 h-4" />
            <span>New List</span>
          </button>
        </div>

        {customLists.length === 0 ? (
          <p className="text-sm text-slate-500 py-4 text-center">
            No custom lists yet for {userName}. Tap “New List” to curate your own cross-media playlist.
          </p>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
            <div className="lg:col-span-5 space-y-2.5">
              {customLists.map((list) => {
                const firstItem = list.itemIds[0]
                  ? graph.itemNodes.get(list.itemIds[0])
                  : undefined;
                const active = selectedList?.id === list.id;

                return (
                  <button
                    key={list.id}
                    type="button"
                    onClick={() => setSelectedListId(list.id)}
                    className={`w-full p-3 rounded-xl border text-left flex items-center gap-3.5 transition-all ${
                      active
                        ? 'border-[#FF5A5F] bg-[#FF5A5F]/5'
                        : 'border-slate-200 hover:border-slate-300'
                    }`}
                  >
                    {firstItem ? (
                      <MediaPoster item={firstItem} size="xs" />
                    ) : (
                      <div className="w-12 h-16 rounded-md bg-slate-100 border border-slate-200 flex items-center justify-center text-slate-400 shrink-0">
                        <Bookmark className="w-4 h-4" />
                      </div>
                    )}
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-bold text-slate-900 truncate">
                        {list.name}
                      </p>
                      <p className="text-xs text-slate-500">by {list.ownerName}</p>
                      <p className="text-xs font-semibold text-slate-700 mt-0.5 tabular-nums">
                        {list.itemIds.length} Items
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>

            {selectedList && (
              <div className="lg:col-span-7 rounded-2xl border border-slate-200 bg-slate-50/70 p-4 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <h3 className="text-base font-bold text-slate-900">
                      {selectedList.name}
                    </h3>
                    {selectedList.description && (
                      <p className="text-xs text-slate-500">{selectedList.description}</p>
                    )}
                  </div>
                </div>

                {/* Add item to list */}
                <div className="flex gap-2">
                  <select
                    value={addToListItemId}
                    onChange={(e) => setAddToListItemId(e.target.value)}
                    className="flex-1 h-9 px-3 rounded-xl bg-white border border-slate-200 text-xs font-medium text-slate-900"
                  >
                    {allCatalog.map((item) => (
                      <option key={item.itemId} value={item.itemId}>
                        {item.title} ({item.mediaType})
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={() => onToggleItemInCustomList(selectedList.id, addToListItemId)}
                    className="h-9 px-3 rounded-xl bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 shrink-0"
                  >
                    {selectedList.itemIds.includes(addToListItemId) ? 'Remove' : 'Add'}
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {selectedList.itemIds.map((iid) => {
                    const item = graph.itemNodes.get(iid);
                    if (!item) return null;
                    return (
                      <div
                        key={iid}
                        className="bg-white rounded-xl border border-slate-200 p-2.5 flex items-center gap-3"
                      >
                        <button
                          type="button"
                          onClick={() => onSelectItem(item)}
                          className="shrink-0"
                        >
                          <MediaPoster item={item} size="xs" />
                        </button>
                        <div className="min-w-0 flex-1">
                          <button
                            type="button"
                            onClick={() => onSelectItem(item)}
                            className="text-left block w-full"
                          >
                            <p className="text-xs font-bold text-slate-900 truncate hover:text-[#FF5A5F]">
                              {item.title}
                            </p>
                          </button>
                          <p className="text-[11px] text-slate-500 truncate">
                            {item.mediaType}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => onToggleItemInCustomList(selectedList.id, iid)}
                          aria-label={`Remove ${item.title} from ${selectedList.name}`}
                          className="p-1.5 text-slate-400 hover:text-rose-600 rounded-lg"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        )}
      </section>

      {/* New List Modal */}
      {showNewListModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 backdrop-blur-xs p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md bg-white rounded-3xl border border-slate-200 p-6 space-y-4 shadow-xl">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-slate-900">Create Custom List</h2>
              <button
                type="button"
                onClick={() => setShowNewListModal(false)}
                className="w-9 h-9 rounded-full hover:bg-slate-100 flex items-center justify-center text-slate-500"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreateListSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  List Name
                </label>
                <input
                  type="text"
                  value={newListName}
                  onChange={(e) => setNewListName(e.target.value)}
                  placeholder="e.g., Weekend Sci-Fi Marathon"
                  className="w-full h-10 px-3 rounded-xl border border-slate-200 text-sm focus:outline-none focus:border-[#FF5A5F]"
                  required
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Description
                </label>
                <input
                  type="text"
                  value={newListDesc}
                  onChange={(e) => setNewListDesc(e.target.value)}
                  placeholder="What connects the titles in this list?"
                  className="w-full h-10 px-3 rounded-xl border border-slate-200 text-sm focus:outline-none focus:border-[#FF5A5F]"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowNewListModal(false)}
                  className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-100"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-[#FF5A5F] text-white text-xs font-bold hover:bg-[#FF5A5F]/90"
                >
                  Create List
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
