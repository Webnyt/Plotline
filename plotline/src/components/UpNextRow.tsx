import React from 'react';
import { Play, ThumbsDown, Link2 } from 'lucide-react';
import { shortPathLabel } from '../core/recommender';
import { MediaItem, RecommendationCard } from '../core/schema';
import { MediaPoster } from './MediaPoster';

interface UpNextRowProps {
  title: string;
  subtitle?: string;
  cards: RecommendationCard[];
  onWatch: (item: MediaItem) => void;
  onSkip?: (itemId: string) => void;
  onSelect?: (item: MediaItem) => void;
  dark?: boolean;
  /** Small label shown on each card instead of the reason, e.g. "12 watches this week". */
  badge?: (card: RecommendationCard, index: number) => string | null;
}

/**
 * A scrollable row of movies. When a card came from the graph engine it shows
 * the path that led to it: John Wick → Keanu Reeves → The Matrix.
 */
export const UpNextRow: React.FC<UpNextRowProps> = ({
  title,
  subtitle,
  cards,
  onWatch,
  onSkip,
  onSelect,
  dark = false,
  badge,
}) => {
  if (cards.length === 0) return null;

  const box = dark ? 'bg-slate-900/80 border-slate-800' : 'bg-white border-slate-200';
  const heading = dark ? 'text-white' : 'text-slate-900';
  const muted = dark ? 'text-slate-400' : 'text-slate-500';
  const card = dark ? 'bg-slate-950/60 border-slate-800' : 'bg-slate-50 border-slate-200';
  const chip = dark ? 'bg-slate-800 text-slate-200' : 'bg-white text-slate-700 border border-slate-200';
  const skipBtn = dark
    ? 'bg-slate-800 hover:bg-slate-700 text-slate-200'
    : 'bg-white hover:bg-slate-100 text-slate-700 border border-slate-200';

  return (
    <section className={`rounded-2xl border p-4 sm:p-5 ${box}`} aria-label={title}>
      <div className="mb-3">
        <h2 className={`text-base sm:text-lg font-extrabold ${heading}`}>{title}</h2>
        {subtitle && <p className={`text-xs ${muted}`}>{subtitle}</p>}
      </div>
      <ul
        key={cards.map((c) => c.item.itemId).join('|')}
        className="flex gap-3 overflow-x-auto pb-1 snap-x [overflow-anchor:none]"
      >
        {cards.map((rec, idx) => {
          const { item, reasonText } = rec;
          const path = rec.paths?.[0];
          const label = badge?.(rec, idx);
          return (
            <li
              key={item.itemId}
              className={`snap-start shrink-0 w-[270px] flex gap-3 rounded-xl border p-2.5 ${card}`}
            >
              <button
                type="button"
                onClick={() => (onSelect ? onSelect(item) : onWatch(item))}
                className="shrink-0"
                aria-label={`Details for ${item.title}`}
              >
                <MediaPoster item={item} size="sm" />
              </button>
              <div className="min-w-0 flex flex-col gap-1.5 flex-1">
                <div className="min-w-0">
                  <p className={`text-sm font-bold leading-tight line-clamp-1 ${heading}`}>{item.title}</p>
                  {label ? (
                    <p className="text-[11px] font-semibold text-[#FF5A5F]">{label}</p>
                  ) : (
                    <p className={`text-[11px] leading-snug line-clamp-1 ${muted}`}>{reasonText}</p>
                  )}
                  {path && !label && (
                    <p
                      className={`mt-1 inline-flex max-w-full items-center gap-1 rounded-md px-1.5 py-0.5 text-[10px] font-semibold ${chip}`}
                      title={path.via ? `${path.from} → ${path.via} → ${item.title}` : `${path.from} → ${item.title}`}
                    >
                      <Link2 className="w-2.5 h-2.5 shrink-0 text-[#FF5A5F]" />
                      <span className="truncate">{shortPathLabel(path)}</span>
                    </p>
                  )}
                </div>
                <div className="mt-auto flex gap-1.5">
                  <button
                    type="button"
                    onClick={() => onWatch(item)}
                    className="min-h-[32px] px-2.5 rounded-lg bg-[#FF5A5F] hover:bg-[#e94a4f] text-white text-[11px] font-bold inline-flex items-center gap-1"
                  >
                    <Play className="w-3 h-3 fill-current" /> Watch
                  </button>
                  {onSkip && (
                    <button
                      type="button"
                      onClick={() => onSkip(item.itemId)}
                      className={`min-h-[32px] px-2.5 rounded-lg text-[11px] font-bold inline-flex items-center gap-1 ${skipBtn}`}
                    >
                      <ThumbsDown className="w-3 h-3" /> Not for me
                    </button>
                  )}
                </div>
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
};
