import React from 'react';
import { Play, ThumbsDown, Link2 } from 'lucide-react';
import { MediaItem, RecommendationCard } from '../core/schema';
import { shortPathLabel } from '../core/recommender';
import { MediaPoster } from './MediaPoster';

interface BigRecommendationRowProps {
  title: string;
  subtitle?: string;
  cards: RecommendationCard[];
  onWatch: (item: MediaItem) => void;
  onSkip: (itemId: string) => void;
  onSelect: (item: MediaItem) => void;
}

/** Large poster cards for the main "Recommended For You" row on Home. */
export const BigRecommendationRow: React.FC<BigRecommendationRowProps> = ({
  title,
  subtitle,
  cards,
  onWatch,
  onSkip,
  onSelect,
}) => {
  if (cards.length === 0) return null;
  return (
    <section aria-label={title} className="space-y-3">
      <div className="px-1">
        <h2 className="text-xl sm:text-2xl font-extrabold text-slate-900">{title}</h2>
        {subtitle && <p className="text-sm text-slate-500">{subtitle}</p>}
      </div>
      <ul
        key={cards.map((c) => c.item.itemId).join('|')}
        className="flex gap-4 overflow-x-auto pb-2 snap-x [overflow-anchor:none]"
      >
        {cards.map((rec, idx) => {
          const { item, reasonText, matchScore } = rec;
          const path = rec.paths?.[0];
          return (
            <li
              key={item.itemId}
              className="snap-start shrink-0 w-[230px] sm:w-[260px] flex flex-col rounded-2xl bg-white border border-slate-200 overflow-hidden shadow-xs hover:shadow-md transition-shadow"
            >
              <button
                type="button"
                onClick={() => onSelect(item)}
                className="relative block text-left"
                aria-label={`Details for ${item.title}`}
              >
                <MediaPoster item={item} size="lg" className="!rounded-none" />
                <span className="absolute top-3 right-3 px-2.5 py-1 rounded-full bg-[#FF5A5F] text-white text-xs font-extrabold tabular-nums">
                  {matchScore}% match
                </span>
              </button>
              <div className="p-3.5 flex flex-col gap-2 flex-1">
                <div>
                  <p className="text-base font-extrabold text-slate-900 leading-tight line-clamp-1">
                    <span className="text-[#FF5A5F] tabular-nums">#{idx + 1}</span> {item.title}
                  </p>
                  <p className="text-xs text-slate-500 tabular-nums">
                    {item.year} · {item.genres.slice(0, 2).join(', ')} · ★ {item.rating.toFixed(1)}
                  </p>
                </div>
                <p className="text-sm text-slate-700 leading-snug line-clamp-2">{reasonText}</p>
                {path && (
                  <p className="inline-flex max-w-full items-center gap-1.5 self-start rounded-lg bg-[#FF5A5F]/10 px-2 py-1 text-xs font-semibold text-[#D9363C]">
                    <Link2 className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate">{shortPathLabel(path)}</span>
                  </p>
                )}
                <div className="mt-auto grid grid-cols-2 gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => onWatch(item)}
                    className="min-h-[42px] rounded-xl bg-[#FF5A5F] hover:bg-[#e94a4f] text-white text-sm font-bold inline-flex items-center justify-center gap-1.5"
                  >
                    <Play className="w-4 h-4 fill-current" /> Watch
                  </button>
                  <button
                    type="button"
                    onClick={() => onSkip(item.itemId)}
                    className="min-h-[42px] rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-sm font-bold inline-flex items-center justify-center gap-1.5"
                  >
                    <ThumbsDown className="w-4 h-4" /> Not for me
                  </button>
                </div>
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
};
