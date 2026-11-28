import React, { useMemo } from 'react';
import {
  Sparkles,
  Play,
  Heart,
  Bookmark,
  GitBranch,
  ArrowRight,
  Compass,
} from 'lucide-react';
import { MediaItem, ItemStatus } from '../core/schema';
import { PlotlineGraph } from '../core/graph';
import { getDailyAiSpotlight } from '../core/recommender';
import { MediaPoster } from './MediaPoster';

interface AiSpotlightSectionProps {
  graph: PlotlineGraph;
  userId: string;
  userName: string;
  onWatchItem: (item: MediaItem) => void;
  onSelectItem: (item: MediaItem) => void;
  onToggleLike: (itemId: string) => void;
  onCycleStatus: (itemId: string) => void;
  onInspectInGraph: (itemId: string) => void;
  onOpenForYou: () => void;
}

export const AiSpotlightSection: React.FC<AiSpotlightSectionProps> = ({
  graph,
  userId,
  userName,
  onWatchItem,
  onSelectItem,
  onToggleLike,
  onCycleStatus,
  onInspectInGraph,
  onOpenForYou,
}) => {
  const todayLabel = useMemo(
    () =>
      new Date().toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
      }),
    []
  );

  const spotlightItems = useMemo(
    () => getDailyAiSpotlight(graph, userId, 3),
    [graph, userId]
  );

  if (spotlightItems.length === 0) return null;

  return (
    <section
      aria-label="AI-Driven Spotlight"
      className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 space-y-4"
    >
      {/* Header Row */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
        <div className="flex items-start gap-3">
          <div className="w-9 h-9 rounded-xl bg-slate-900 text-white flex items-center justify-center shrink-0 mt-0.5">
            <Sparkles className="w-4 h-4 text-[#FF5A5F]" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-lg sm:text-xl font-bold text-slate-900 tracking-tight">
                AI-Driven Spotlight
              </h2>
              <span className="text-xs font-medium text-slate-500 tabular-nums">
                Daily Picks · {todayLabel}
              </span>
            </div>
            <p className="text-xs text-slate-500">
              Three un-watched picks for {userName}, ranked by shortest bipartite graph distance to popular hubs
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onOpenForYou}
          className="text-xs font-semibold text-slate-600 hover:text-[#FF5A5F] inline-flex items-center gap-1 self-start sm:self-center whitespace-nowrap shrink-0 transition-colors"
        >
          <span>Full For You Graph</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* 3 Daily Un-watched Recommendation Cards */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {spotlightItems.map((rec, index) => {
          const edge = graph.getUserEdge(userId, rec.item.itemId);
          const isLiked = edge?.isLiked ?? false;
          const isSaved = (edge?.status ?? ItemStatus.NONE) !== ItemStatus.NONE;

          return (
            <article
              key={rec.item.itemId}
              className="rounded-2xl border border-slate-200 bg-slate-50/50 p-3.5 flex gap-3.5 hover:border-slate-300 transition-colors"
            >
              <button
                type="button"
                onClick={() => onWatchItem(rec.item)}
                aria-label={`Watch ${rec.item.title}`}
                className="shrink-0 rounded-xl focus-visible:outline-2 focus-visible:outline-[#FF5A5F]"
              >
                <MediaPoster
                  item={rec.item}
                  size="md"
                  rankBadge={index + 1}
                  showPlayAffordance
                />
              </button>

              <div className="min-w-0 flex-1 flex flex-col justify-between gap-2.5">
                <div className="space-y-1.5">
                  {/* Unboxed Graph Distance & Match Readout */}
                  <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11px] font-semibold text-[#FF5A5F] tabular-nums">
                    <Compass className="w-3 h-3 shrink-0" />
                    <span>{rec.relevanceScore.toFixed(0)}% match</span>
                    <span className="text-slate-300" aria-hidden="true">·</span>
                    <span className="text-slate-600">
                      {rec.graphHopsToUser !== null
                        ? `${rec.graphHopsToUser} hops from ${rec.anchorTitle}`
                        : `${rec.graphHopsToPopular} hops from ${rec.popularAnchorTitle}`}
                    </span>
                  </div>

                  <button
                    type="button"
                    onClick={() => onSelectItem(rec.item)}
                    className="text-left block w-full"
                  >
                    <h3 className="text-sm sm:text-base font-bold text-slate-900 hover:text-[#FF5A5F] truncate transition-colors">
                      {rec.item.title}
                    </h3>
                  </button>

                  <p className="text-xs text-slate-500 truncate tabular-nums">
                    {rec.item.videoBoxCategory ?? rec.item.mediaType} · {rec.item.year} · ★{' '}
                    {rec.item.rating.toFixed(1)}
                  </p>

                  <p className="text-xs text-slate-600 line-clamp-2 leading-relaxed">
                    {rec.explanation}
                  </p>
                </div>

                {/* Action Strip */}
                <div className="flex items-center gap-1.5 pt-1">
                  <button
                    type="button"
                    onClick={() => onWatchItem(rec.item)}
                    className="min-h-[36px] px-3 rounded-lg bg-[#FF5A5F] hover:bg-[#FF5A5F]/90 text-white text-xs font-bold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
                  >
                    <Play className="w-3 h-3 fill-current" />
                    <span>Watch</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => onToggleLike(rec.item.itemId)}
                    aria-label={isLiked ? `Unlike ${rec.item.title}` : `Like ${rec.item.title}`}
                    className={`w-9 h-9 rounded-lg flex items-center justify-center transition-colors ${
                      isLiked
                        ? 'bg-[#FF5A5F]/12 text-[#FF5A5F]'
                        : 'bg-white border border-slate-200 text-slate-500 hover:text-[#FF5A5F]'
                    }`}
                  >
                    <Heart className={`w-3.5 h-3.5 ${isLiked ? 'fill-current' : ''}`} />
                  </button>

                  <button
                    type="button"
                    onClick={() => onCycleStatus(rec.item.itemId)}
                    aria-label={`Save ${rec.item.title} to watchlist`}
                    className={`w-9 h-9 rounded-lg flex items-center justify-center transition-colors ${
                      isSaved
                        ? 'bg-slate-900 text-white'
                        : 'bg-white border border-slate-200 text-slate-500 hover:text-slate-900'
                    }`}
                  >
                    <Bookmark className={`w-3.5 h-3.5 ${isSaved ? 'fill-current' : ''}`} />
                  </button>

                  <button
                    type="button"
                    onClick={() => onInspectInGraph(rec.item.itemId)}
                    aria-label={`Inspect ${rec.item.title} graph path`}
                    className="w-9 h-9 rounded-lg bg-white border border-slate-200 flex items-center justify-center text-slate-500 hover:text-slate-900 transition-colors"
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
  );
};
