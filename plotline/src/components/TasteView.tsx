import React, { useMemo } from 'react';
import { Sparkles, Undo2, Play, X } from 'lucide-react';
import {
  MediaItem,
  TasteSignal,
  cleanFeatureLabel,
} from '../core/schema';
import { PlotlineGraph } from '../core/graph';
import {
  computeJaccardSimilarity,
  getForYouFeed,
  getWatchNext,
  signalVerb,
} from '../core/recommender';
import { UpNextRow } from './UpNextRow';

interface TasteViewProps {
  graph: PlotlineGraph;
  userId: string;
  userName: string;
  focusItemId: string | null;
  onClearFocus: () => void;
  onWatch: (item: MediaItem) => void;
  onSkip: (itemId: string) => void;
  onUnskip: (itemId: string) => void;
  onSelect: (item: MediaItem) => void;
  onOpenStarterPicks: () => void;
  onExploreFeature: (featureKey: string) => void;
}

const KIND_LABEL: Record<TasteSignal['kind'], { text: string; cls: string }> = {
  finished: { text: 'Finished', cls: 'bg-emerald-50 text-emerald-700' },
  'watched-most': { text: 'Watched most', cls: 'bg-blue-50 text-blue-700' },
  liked: { text: 'Liked', cls: 'bg-rose-50 text-rose-700' },
};

/** Plain-language view of what Plotline has learned about the user's taste. */
export const TasteView: React.FC<TasteViewProps> = ({
  graph,
  userId,
  userName,
  focusItemId,
  onClearFocus,
  onWatch,
  onSkip,
  onUnskip,
  onSelect,
  onOpenStarterPicks,
  onExploreFeature,
}) => {
  const signals = useMemo(() => graph.getTasteSignals(userId), [graph, userId]);
  const skipped = useMemo(
    () =>
      Array.from(graph.getUserSkippedItemIds(userId))
        .map((id) => graph.itemNodes.get(id))
        .filter((x): x is MediaItem => Boolean(x)),
    [graph, userId]
  );

  // Top genres & moods weighted by how strongly each title counts.
  const { genres, moods } = useMemo(() => {
    const g = new Map<string, number>();
    const m = new Map<string, number>();
    for (const s of signals) {
      for (const x of s.item.genres) g.set(x, (g.get(x) ?? 0) + s.weight);
      for (const x of s.item.moods) m.set(x, (m.get(x) ?? 0) + s.weight);
    }
    const top = (map: Map<string, number>) =>
      Array.from(map.entries())
        .sort((a, b) => b[1] - a[1])
        .slice(0, 5);
    return { genres: top(g), moods: top(m) };
  }, [signals]);

  const upNext = useMemo(() => {
    const next = getWatchNext(graph, userId, 4);
    return next.length > 0 ? next : getForYouFeed(graph, userId, 'All', 'For You', 4);
  }, [graph, userId]);

  // "Why this?" — which titles you enjoyed share what with the focused title.
  const focus = focusItemId ? graph.itemNodes.get(focusItemId) : undefined;
  const why = useMemo(() => {
    if (!focus) return [];
    const ff = graph.itemToFeatures.get(focus.itemId);
    if (!ff) return [];
    return signals
      .filter((s) => s.item.itemId !== focus.itemId)
      .map((s) => {
        const j = computeJaccardSimilarity(graph.itemToFeatures.get(s.item.itemId) ?? new Set(), ff);
        return { signal: s, shared: j.sharedFeatures.map(cleanFeatureLabel), score: j.score };
      })
      .filter((x) => x.shared.length > 0)
      .sort((a, b) => b.score - a.score)
      .slice(0, 3);
  }, [focus, graph, signals]);

  const firstName = userName.split(/\s+/)[0] || 'You';
  const maxGenre = genres[0]?.[1] ?? 1;

  return (
    <div className="space-y-5 max-w-5xl mx-auto">
      <header className="bg-white rounded-2xl border border-slate-200 px-5 py-4">
        <h1 className="text-xl font-extrabold text-slate-900 flex items-center gap-2">
          <Sparkles className="w-5 h-5 text-[#FF5A5F]" /> {firstName}'s taste
        </h1>
        <p className="text-sm text-slate-500">
          We learn from the movies you finish, watch most of, like, or skip. Here's what we've picked up.
        </p>
        {signals.length > 0 && (
          <button
            type="button"
            onClick={onOpenStarterPicks}
            className="mt-2 text-xs font-bold text-[#FF5A5F] hover:underline"
          >
            Show me more movies to try
          </button>
        )}
      </header>

      {focus && (
        <section className="bg-white rounded-2xl border border-[#FF5A5F]/40 p-5 space-y-3">
          <div className="flex items-start justify-between gap-3">
            <h2 className="text-base font-extrabold text-slate-900">Why {focus.title}?</h2>
            <button
              type="button"
              onClick={onClearFocus}
              aria-label="Close"
              className="min-h-[32px] min-w-[32px] rounded-full hover:bg-slate-100 text-slate-500 flex items-center justify-center"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          {why.length === 0 ? (
            <p className="text-sm text-slate-600">
              It's popular and highly rated ({focus.rating.toFixed(1)}★). Watch or like a few titles and we'll be able
              to tell you exactly how it fits your taste.
            </p>
          ) : (
            <ul className="space-y-2">
              {why.map(({ signal, shared }) => (
                <li key={signal.item.itemId} className="text-sm text-slate-700">
                  You {signalVerb(signal.kind)} <strong>{signal.item.title}</strong>. Both are{' '}
                  <span className="font-semibold text-[#FF5A5F]">{shared.slice(0, 3).join(', ')}</span>.
                </li>
              ))}
            </ul>
          )}
          <button
            type="button"
            onClick={() => onWatch(focus)}
            className="min-h-[38px] px-4 rounded-xl bg-[#FF5A5F] text-white text-xs font-bold inline-flex items-center gap-1.5"
          >
            <Play className="w-3.5 h-3.5 fill-current" /> Watch {focus.title}
          </button>
        </section>
      )}

      {signals.length === 0 ? (
        <section className="bg-white rounded-2xl border border-slate-200 p-8 text-center space-y-3">
          <p className="font-bold text-slate-900">Nothing here yet</p>
          <p className="text-sm text-slate-500 max-w-md mx-auto">
            Watch most of a movie, finish one, or tap the heart on anything you like. This page fills in as you go.
          </p>
          <button
            type="button"
            onClick={onOpenStarterPicks}
            className="min-h-[44px] px-5 rounded-xl bg-slate-900 text-white text-sm font-bold"
          >
            Show me some movies to start with
          </button>
        </section>
      ) : (
        <section className="grid grid-cols-1 md:grid-cols-2 gap-5">
          <div className="bg-white rounded-2xl border border-slate-200 p-5">
            <h2 className="text-base font-extrabold text-slate-900">What you're into</h2>
            <p className="text-xs text-slate-500 mb-4">Based on {signals.length} title{signals.length === 1 ? '' : 's'}</p>
            <ul className="space-y-2.5">
              {genres.map(([name, value]) => (
                <li key={name}>
                  <button
                    type="button"
                    onClick={() => onExploreFeature(`genre:${name}`)}
                    className="w-full text-left group"
                  >
                    <div className="flex justify-between text-xs font-semibold text-slate-700 mb-1">
                      <span className="group-hover:text-[#FF5A5F]">{name}</span>
                    </div>
                    <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-[#FF5A5F]"
                        style={{ width: `${Math.max(8, (value / maxGenre) * 100)}%` }}
                      />
                    </div>
                  </button>
                </li>
              ))}
            </ul>
            {moods.length > 0 && (
              <div className="mt-4">
                <p className="text-xs font-semibold text-slate-500 mb-2">Usual mood</p>
                <div className="flex flex-wrap gap-1.5">
                  {moods.map(([name]) => (
                    <button
                      key={name}
                      type="button"
                      onClick={() => onExploreFeature(`mood:${name}`)}
                      className="px-2.5 py-1 rounded-full bg-slate-100 hover:bg-[#FF5A5F]/10 text-xs font-semibold text-slate-700"
                    >
                      {name}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 p-5">
            <h2 className="text-base font-extrabold text-slate-900">What we learned from</h2>
            <p className="text-xs text-slate-500 mb-3">Titles that shape your recommendations</p>
            <ul className="divide-y divide-slate-100">
              {signals.slice(0, 8).map((s) => (
                <li key={s.item.itemId} className="py-2 flex items-center justify-between gap-3">
                  <button
                    type="button"
                    onClick={() => onSelect(s.item)}
                    className="text-sm font-semibold text-slate-800 hover:text-[#FF5A5F] text-left truncate"
                  >
                    {s.item.title}
                  </button>
                  <span className={`shrink-0 px-2 py-0.5 rounded-full text-[11px] font-bold ${KIND_LABEL[s.kind].cls}`}>
                    {KIND_LABEL[s.kind].text}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        </section>
      )}

      <UpNextRow
        title="Watch next"
        subtitle={
          signals.some((s) => s.kind !== 'liked')
            ? 'Matched to what you finished or watched most of'
            : 'Popular picks while we get to know you'
        }
        cards={upNext}
        onWatch={onWatch}
        onSkip={onSkip}
        onSelect={onSelect}
      />

      {skipped.length > 0 && (
        <section className="bg-white rounded-2xl border border-slate-200 p-5">
          <h2 className="text-base font-extrabold text-slate-900">Not for you</h2>
          <p className="text-xs text-slate-500 mb-3">We won't suggest these, and show fewer like them.</p>
          <div className="flex flex-wrap gap-2">
            {skipped.map((item) => (
              <button
                key={item.itemId}
                type="button"
                onClick={() => onUnskip(item.itemId)}
                className="px-3 py-1.5 rounded-full bg-slate-100 hover:bg-slate-200 text-xs font-semibold text-slate-700 inline-flex items-center gap-1.5"
                title="Undo"
              >
                {item.title} <Undo2 className="w-3 h-3" />
              </button>
            ))}
          </div>
        </section>
      )}
    </div>
  );
};
