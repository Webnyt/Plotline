import React, { useState } from 'react';
import { Play, X, Sparkles, Check } from 'lucide-react';
import { MediaItem, RecommendationCard } from '../core/schema';
import { useEscapeKey } from '../hooks/useEscapeKey';
import { useBodyScrollLock } from '../hooks/useBodyScrollLock';
import { MediaPoster } from './MediaPoster';

interface StarterPicksModalProps {
  userName: string;
  picks: RecommendationCard[];
  onWatch: (item: MediaItem) => void;
  onSkip: (itemId: string) => void;
  onDone: () => void;
  /** True when the list was built from the user's quiz answers. */
  fromAnswers?: boolean;
}

/**
 * Shown once to new users: a short list of movies to start watching or skip.
 * Whatever they pick (or skip) is the first thing the recommender learns from.
 */
export const StarterPicksModal: React.FC<StarterPicksModalProps> = ({
  userName,
  picks,
  onWatch,
  onSkip,
  onDone,
  fromAnswers = false,
}) => {
  const [skipped, setSkipped] = useState<Set<string>>(new Set());
  useEscapeKey(onDone);
  useBodyScrollLock();

  const remaining = picks.filter((p) => !skipped.has(p.item.itemId));
  const firstName = userName.split(/\s+/)[0] || 'there';

  const handleSkip = (itemId: string) => {
    onSkip(itemId);
    const next = new Set(skipped);
    next.add(itemId);
    setSkipped(next);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/70 backdrop-blur-sm p-0 sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-labelledby="starter-picks-title"
    >
      <div className="w-full max-w-4xl max-h-[94dvh] overflow-y-auto overscroll-contain bg-white sm:rounded-3xl rounded-t-3xl shadow-2xl">
        <div className="sticky top-0 z-10 bg-white/95 backdrop-blur border-b border-slate-100 px-5 sm:px-7 py-4 flex items-start justify-between gap-4">
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-[#FF5A5F] flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5" /> Welcome, {firstName}
            </p>
            <h2 id="starter-picks-title" className="text-xl sm:text-2xl font-extrabold text-slate-900">
              {fromAnswers ? 'Your first movies, picked from your answers' : 'Pick a movie to start with'}
            </h2>
            <p className="text-sm text-slate-500 mt-0.5">
              Start watching one, or skip the ones that aren't for you. We learn from both.
            </p>
          </div>
          <button
            type="button"
            onClick={onDone}
            aria-label="Close starter picks"
            className="min-h-[40px] min-w-[40px] rounded-full bg-slate-100 hover:bg-slate-200 text-slate-600 flex items-center justify-center shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {remaining.length === 0 ? (
          <div className="px-6 py-14 text-center space-y-3">
            <div className="mx-auto w-12 h-12 rounded-full bg-emerald-50 text-emerald-600 flex items-center justify-center">
              <Check className="w-6 h-6" />
            </div>
            <p className="font-bold text-slate-900">Got it. None of these are for you.</p>
            <p className="text-sm text-slate-500">
              We'll steer away from them. Browse Home and watch anything to get better picks.
            </p>
            <button
              type="button"
              onClick={onDone}
              className="mt-2 min-h-[44px] px-5 rounded-xl bg-slate-900 text-white text-sm font-bold"
            >
              Go to Home
            </button>
          </div>
        ) : (
          <ul className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-4 p-4 sm:p-6">
            {remaining.map(({ item, reasonText }) => (
              <li
                key={item.itemId}
                className="flex flex-col rounded-2xl border border-slate-200 overflow-hidden bg-white"
              >
                <div className="relative">
                  <MediaPoster item={item} size="lg" className="!rounded-none" />
                </div>
                <div className="p-3 flex flex-col gap-2 flex-1">
                  <div className="min-h-[2.5rem]">
                    <p className="text-sm font-bold text-slate-900 leading-tight line-clamp-2">
                      {item.title}
                    </p>
                    <p className="text-[11px] text-slate-500 tabular-nums">
                      {item.year} · ★ {item.rating.toFixed(1)} · {reasonText}
                    </p>
                  </div>
                  <div className="mt-auto grid grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      onClick={() => onWatch(item)}
                      className="min-h-[38px] rounded-lg bg-[#FF5A5F] hover:bg-[#e94a4f] text-white text-xs font-bold inline-flex items-center justify-center gap-1"
                    >
                      <Play className="w-3.5 h-3.5 fill-current" /> Watch
                    </button>
                    <button
                      type="button"
                      onClick={() => handleSkip(item.itemId)}
                      className="min-h-[38px] rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold"
                    >
                      Skip
                    </button>
                  </div>
                </div>
              </li>
            ))}
          </ul>
        )}

        {remaining.length > 0 && (
          <div className="sticky bottom-0 bg-white/95 backdrop-blur border-t border-slate-100 px-5 sm:px-7 py-3 flex items-center justify-between gap-3">
            <span className="text-xs text-slate-500">
              {skipped.size > 0 ? `${skipped.size} skipped` : 'Not sure yet? You can always come back from My Taste.'}
            </span>
            <button
              type="button"
              onClick={onDone}
              className="min-h-[40px] px-4 rounded-xl text-sm font-bold text-slate-700 hover:bg-slate-100"
            >
              I'll browse myself
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
