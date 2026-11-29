import React from 'react';
import {
  X,
  Heart,
  Bookmark,
  Star,
  Share2,
  GitBranch,
  Sparkles,
  Check,
  Clock,
  Play,
  ExternalLink,
} from 'lucide-react';
import { MediaItem, MediaType, ItemStatus, UserEdge, RecommendationCard } from '../core/schema';
import { PlotlineGraph } from '../core/graph';
import { getSimilarItems, isMovie } from '../core/recommender';
import { MediaPoster } from './MediaPoster';
import { FormatLabel, getPlatformBadgeStyle } from './FormatMeta';
import { useEscapeKey } from '../hooks/useEscapeKey';
import { useBodyScrollLock } from '../hooks/useBodyScrollLock';

interface ItemDetailModalProps {
  item: MediaItem;
  graph: PlotlineGraph;
  userId: string;
  onClose: () => void;
  onToggleLike: (itemId: string) => void;
  onUpdateStatus: (itemId: string, status: ItemStatus) => void;
  onRate: (itemId: string, rating: number) => void;
  onExploreFeature: (featureKey: string) => void;
  onFindSimilar: (itemId: string) => void;
  onInspectInGraph: (itemId: string) => void;
  onSelectItem: (item: MediaItem) => void;
  onWatchItem?: (item: MediaItem) => void;
  onRecordWatchLinkClick?: (itemId: string) => void;
}

const STATUS_OPTIONS: ItemStatus[] = [
  ItemStatus.WANT_TO_CONSUME,
  ItemStatus.IN_PROGRESS,
  ItemStatus.COMPLETED,
];

export const ItemDetailModal: React.FC<ItemDetailModalProps> = ({
  item,
  graph,
  userId,
  onClose,
  onToggleLike,
  onUpdateStatus,
  onRate,
  onExploreFeature,
  onFindSimilar,
  onInspectInGraph,
  onSelectItem,
  onWatchItem,
  onRecordWatchLinkClick,
}) => {
  useEscapeKey(onClose);
  useBodyScrollLock();
  const edge: UserEdge | undefined = graph.getUserEdge(userId, item.itemId);
  // "Because you watched": walk this title's SIMILAR_TO edges; fall back to
  // shared-trait matches for titles with few strong neighbours.
  const movie = isMovie(item);
  const similarItems: RecommendationCard[] = (() => {
    const edges = graph.getSimilarTo(item.itemId).slice(0, 6);
    const base = item.cast ?? [];
    const fromEdges: RecommendationCard[] = edges
      .map((e) => {
        const other = graph.itemNodes.get(e.itemId);
        if (!other) return null;
        const sharedActors = (other.cast ?? []).filter((a) => base.includes(a));
        const why =
          other.creator === item.creator
            ? `Same director: ${item.creator}`
            : sharedActors.length > 0
              ? `Also stars ${sharedActors.slice(0, 2).join(' & ')}`
              : `Both ${other.genres.filter((g) => item.genres.includes(g)).slice(0, 2).join(', ') || 'similar in mood'}`;
        return {
          item: other,
          matchScore: Math.round(e.weight * 100),
          reasonText: why,
          sharedTags: [why],
          seedSources: [item.title],
        } as RecommendationCard;
      })
      .filter((c): c is RecommendationCard => c !== null);
    return fromEdges.length >= 2 ? fromEdges : getSimilarItems(graph, item.itemId, 'All', 0.05, 4);
  })();

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/50 backdrop-blur-xs p-0 sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-label={item.title}
      onClick={onClose}
    >
      <div
        className="w-full max-w-3xl max-h-[92vh] overflow-y-auto bg-white rounded-t-3xl sm:rounded-3xl shadow-2xl border border-slate-200"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Mobile drag handle */}
        <div className="sm:hidden w-10 h-1.5 bg-slate-300 rounded-full mx-auto mt-3" />

        {/* Top header */}
        <div className="sticky top-0 z-20 flex items-center justify-between px-5 sm:px-7 py-4 bg-white/95 backdrop-blur-md border-b border-slate-100">
          <FormatLabel mediaType={item.mediaType} />
          <button
            type="button"
            onClick={onClose}
            aria-label="Close title details"
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-full hover:bg-slate-100 text-slate-600 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 sm:p-7 space-y-6">
          {/* Hero layout */}
          <div className="flex flex-col sm:flex-row gap-6">
            <div className="mx-auto sm:mx-0 w-44 sm:w-48 shrink-0">
              <MediaPoster item={item} size="lg" />
            </div>

            <div className="flex-1 min-w-0 space-y-4">
              <div>
                <h2 className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight">
                  {item.title}
                </h2>
                <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-slate-500">
                  <button
                    type="button"
                    onClick={() => {
                      onExploreFeature(`creator:${item.creator}`);
                      onClose();
                    }}
                    className="font-semibold text-slate-800 hover:text-[#FF5A5F] underline decoration-slate-300 underline-offset-4 transition-colors"
                  >
                    {item.creator}
                  </button>
                  <span aria-hidden="true">·</span>
                  <span className="tabular-nums">{item.year}</span>
                  <span aria-hidden="true">·</span>
                  <span>{item.ageOrLength}</span>
                  <span aria-hidden="true">·</span>
                  <span className="font-semibold text-slate-800 tabular-nums">
                    ★ {item.rating.toFixed(1)}
                  </span>
                </div>
              </div>

              <p className="text-sm sm:text-[15px] leading-relaxed text-slate-600">
                {item.description}
              </p>

              {/* Platforms */}
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-medium text-slate-500">Available on:</span>
                {item.platforms.map((platform) => (
                  <span
                    key={platform}
                    className={`px-2.5 py-1 rounded-md text-[11px] font-bold tracking-wide ${getPlatformBadgeStyle(
                      platform
                    )}`}
                  >
                    {platform}
                  </span>
                ))}
              </div>

              {/* Real Watch Links */}
              {item.watchLinks && item.watchLinks.length > 0 && (
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  {item.watchLinks.map((link) => (
                    <a
                      key={link.url + link.label}
                      href={link.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={() => onRecordWatchLinkClick?.(item.itemId)}
                      className="min-h-[36px] px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-900 text-slate-800 hover:text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      <span>{link.label}</span>
                    </a>
                  ))}
                </div>
              )}

              {/* Action Controls: Watch Now, Like, Status, Rating */}
              <div className="pt-2 flex flex-wrap items-center gap-2.5">
                {onWatchItem && item.mediaType === MediaType.MOVIE && (
                  <button
                    type="button"
                    onClick={() => {
                      onWatchItem(item);
                      onClose();
                    }}
                    className="min-h-[44px] inline-flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-bold bg-[#FF5A5F] hover:bg-[#FF5A5F]/90 text-white shadow-sm transition-all active:scale-[0.98] whitespace-nowrap"
                  >
                    <Play className="w-4 h-4 fill-current" />
                    <span>Watch Now</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => onToggleLike(item.itemId)}
                  className={`min-h-[44px] inline-flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold border transition-all active:scale-[0.98] whitespace-nowrap ${
                    edge?.isLiked
                      ? 'bg-[#FF5A5F] text-white border-[#FF5A5F] shadow-sm'
                      : 'bg-white text-slate-700 border-slate-200 hover:border-[#FF5A5F] hover:text-[#FF5A5F]'
                  }`}
                >
                  <Heart className={`w-4 h-4 ${edge?.isLiked ? 'fill-current' : ''}`} />
                  <span>{edge?.isLiked ? 'Liked Seed' : 'Like Title'}</span>
                </button>

                <div className="inline-flex items-center rounded-xl border border-slate-200 bg-slate-50 p-1">
                  {STATUS_OPTIONS.map((st) => {
                    const active = edge?.status === st;
                    const shortLabel =
                      st === ItemStatus.WANT_TO_CONSUME
                        ? 'Want'
                        : st === ItemStatus.IN_PROGRESS
                        ? 'In Progress'
                        : 'Completed';
                    return (
                      <button
                        key={st}
                        type="button"
                        onClick={() =>
                          onUpdateStatus(item.itemId, active ? ItemStatus.NONE : st)
                        }
                        className={`min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap flex items-center gap-1 ${
                          active
                            ? 'bg-slate-900 text-white shadow-xs'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        {st === ItemStatus.COMPLETED && active && <Check className="w-3 h-3" />}
                        {st === ItemStatus.IN_PROGRESS && active && <Clock className="w-3 h-3" />}
                        {st === ItemStatus.WANT_TO_CONSUME && active && (
                          <Bookmark className="w-3 h-3 fill-current" />
                        )}
                        <span>{shortLabel}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* 5-star interactive rating */}
              <div className="flex items-center gap-3 pt-1">
                <span className="text-xs font-medium text-slate-500">Your rating:</span>
                <div className="flex items-center gap-1">
                  {[1, 2, 3, 4, 5].map((star) => {
                    const filled = (edge?.rating ?? 0) >= star;
                    return (
                      <button
                        key={star}
                        type="button"
                        onClick={() => onRate(item.itemId, star)}
                        aria-label={`Rate ${star} stars`}
                        className="p-1.5 rounded-lg hover:bg-amber-50 transition-colors"
                      >
                        <Star
                          className={`w-5 h-5 ${
                            filled
                              ? 'fill-[#F59E0B] text-[#F59E0B]'
                              : 'text-slate-300 hover:text-[#F59E0B]'
                          }`}
                        />
                      </button>
                    );
                  })}
                </div>
                {edge?.rating && (
                  <span className="text-xs font-semibold text-slate-700 tabular-nums">
                    {edge.rating}.0 / 5
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* Clickable Graph Feature Nodes (Zero Dead Ends) */}
          <div className="pt-4 border-t border-slate-100 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">
                {movie ? 'Cast, director & genres' : 'Tags'}
              </h3>
              <span className="text-xs text-slate-400">Tap one to see more</span>
            </div>
            {movie && (item.cast?.length ?? 0) > 0 && (
              <div className="flex flex-wrap gap-2">
                {item.cast!.map((actor) => (
                  <button
                    key={actor}
                    type="button"
                    onClick={() => {
                      onExploreFeature(`actor:${actor}`);
                      onClose();
                    }}
                    className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-indigo-50 text-indigo-700 hover:bg-indigo-100 transition-colors"
                  >
                    Actor: {actor}
                  </button>
                ))}
              </div>
            )}
            <div className="flex flex-wrap gap-2">
              {item.moods.map((mood) => (
                <button
                  key={mood}
                  type="button"
                  onClick={() => {
                    onExploreFeature(`mood:${mood}`);
                    onClose();
                  }}
                  className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-[#F59E0B]/10 text-[#B45309] hover:bg-[#F59E0B]/20 transition-colors"
                >
                  Mood: {mood}
                </button>
              ))}
              {item.genres.map((genre) => (
                <button
                  key={genre}
                  type="button"
                  onClick={() => {
                    onExploreFeature(`genre:${genre}`);
                    onClose();
                  }}
                  className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-slate-100 text-slate-700 hover:bg-slate-200 transition-colors"
                >
                  Genre: {genre}
                </button>
              ))}
              <button
                type="button"
                onClick={() => {
                  onExploreFeature(`creator:${item.creator}`);
                  onClose();
                }}
                className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-[#FF5A5F]/10 text-[#FF5A5F] hover:bg-[#FF5A5F]/20 transition-colors"
              >
                {movie ? 'Director' : 'Creator'}: {item.creator}
              </button>
            </div>
          </div>

          {/* Graph Actions Row */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
            <button
              type="button"
              onClick={() => {
                onFindSimilar(item.itemId);
                onClose();
              }}
              className="min-h-[44px] flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-slate-900 text-white text-sm font-semibold hover:bg-slate-800 transition-colors"
            >
              <Sparkles className="w-4 h-4 text-[#FF5A5F]" />
              <span>More like this</span>
            </button>
            <button
              type="button"
              onClick={() => {
                onInspectInGraph(item.itemId);
                onClose();
              }}
              className="min-h-[44px] flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl border border-slate-200 bg-white text-slate-800 text-sm font-semibold hover:bg-slate-50 transition-colors"
            >
              <GitBranch className="w-4 h-4 text-[#FF5A5F]" />
              <span>Why would I like this?</span>
            </button>
          </div>

          {/* 2-Hop Jaccard Neighbors Preview */}
          {similarItems.length > 0 && (
            <div className="pt-4 border-t border-slate-100 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-slate-900">
                  Because you watched {item.title}
                </h3>
                <button
                  type="button"
                  onClick={() => {
                    onFindSimilar(item.itemId);
                    onClose();
                  }}
                  className="text-xs font-semibold text-[#FF5A5F] hover:underline flex items-center gap-1"
                >
                  <Share2 className="w-3.5 h-3.5" />
                  <span>See all matches</span>
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {similarItems.map((rec) => (
                  <button
                    key={rec.item.itemId}
                    type="button"
                    onClick={() => onSelectItem(rec.item)}
                    className="flex items-center gap-3 p-2.5 rounded-xl border border-slate-200 hover:border-[#FF5A5F]/50 bg-slate-50/50 hover:bg-white text-left transition-all"
                  >
                    <MediaPoster item={rec.item} size="xs" />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-sm font-bold text-slate-900 truncate">
                          {rec.item.title}
                        </p>
                        <span className="text-xs font-bold text-[#FF5A5F] tabular-nums shrink-0">
                          {rec.matchScore}%
                        </span>
                      </div>
                      <p className="text-xs text-slate-500 truncate">{rec.reasonText}</p>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
