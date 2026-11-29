import React, { useState, useMemo } from 'react';
import {
  ArrowUp,
  MessageSquare,
  Sparkles,
  Plus,
  Star,
  Check,
  Send,
  X,
} from 'lucide-react';
import {
  CommunityAsk,
  MediaItem,
  MediaType,
  ItemStatus,
} from '../core/schema';
import { PlotlineGraph } from '../core/graph';
import { getMuseSuggestionForAsk } from '../core/recommender';
import { MediaPoster } from './MediaPoster';
import { FormatLabel } from './FormatMeta';
import { useEscapeKey } from '../hooks/useEscapeKey';
import { useBodyScrollLock } from '../hooks/useBodyScrollLock';

interface AsksViewProps {
  graph: PlotlineGraph;
  userId: string;
  userName: string;
  userInitials: string;
  asks: CommunityAsk[];
  onUpvoteSuggestion: (askId: string, suggestionId: string) => void;
  onAskMuse: (askId: string) => void;
  onAddSuggestion: (askId: string, itemId: string, note: string) => void;
  onAddComment: (askId: string, text: string) => void;
  onCreateAsk: (question: string, mediaFocus: MediaType | 'All', moodTags: string[]) => void;
  onSelectItem: (item: MediaItem) => void;
  onUpdateStatus: (itemId: string, status: ItemStatus) => void;
  onRate: (itemId: string, rating: number) => void;
}

const MEDIA_TABS: (MediaType | 'All')[] = [
  'All',
  MediaType.MOVIE,
  MediaType.BOOK,
  MediaType.PODCAST,
];

const GENRE_FILTERS = ['All', 'Sci-Fi', 'Mystery', 'Fantasy', 'Crime', 'Drama', 'Craft'];

export const AsksView: React.FC<AsksViewProps> = ({
  graph,
  userId,
  userName,
  userInitials,
  asks,
  onUpvoteSuggestion,
  onAskMuse,
  onAddSuggestion,
  onAddComment,
  onCreateAsk,
  onSelectItem,
  onUpdateStatus,
  onRate,
}) => {
  const [mediaFilter, setMediaFilter] = useState<MediaType | 'All'>('All');
  const [genreFilter, setGenreFilter] = useState<string>('All');
  const [selectedAskId, setSelectedAskId] = useState<string>(asks[0]?.id ?? '');
  const [detailTab, setDetailTab] = useState<'suggestions' | 'comments'>('suggestions');
  const [commentText, setCommentText] = useState('');
  const [suggestItemId, setSuggestItemId] = useState('mov_interstellar');
  const [suggestNote, setSuggestNote] = useState('');
  const [showSuggestForm, setShowSuggestForm] = useState(false);

  // Create Ask modal state
  const [showCreateModal, setShowCreateModal] = useState(false);
  useEscapeKey(() => setShowCreateModal(false), showCreateModal);
  useBodyScrollLock(showCreateModal);
  const [newQuestion, setNewQuestion] = useState('');
  const [newFocus, setNewFocus] = useState<MediaType | 'All'>('All');
  const [newMoods, setNewMoods] = useState<string[]>(['Mind-Bending']);

  const filteredAsks = useMemo(() => {
    return asks.filter((ask) => {
      if (mediaFilter !== 'All' && ask.mediaFocus !== 'All' && ask.mediaFocus !== mediaFilter) {
        return false;
      }
      if (genreFilter !== 'All' && !ask.genreTags.includes(genreFilter)) {
        return false;
      }
      return true;
    });
  }, [asks, mediaFilter, genreFilter]);

  const activeAsk =
    filteredAsks.find((a) => a.id === selectedAskId) ?? filteredAsks[0] ?? asks[0];

  const allCatalog = useMemo(() => Array.from(graph.itemNodes.values()), [graph]);
  const musePreview = activeAsk ? getMuseSuggestionForAsk(graph, activeAsk) : null;

  const handleSubmitComment = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeAsk || !commentText.trim()) return;
    onAddComment(activeAsk.id, commentText.trim());
    setCommentText('');
  };

  const handleSubmitSuggestion = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeAsk || !suggestItemId) return;
    onAddSuggestion(
      activeAsk.id,
      suggestItemId,
      suggestNote.trim() || `Recommended by ${userName}`
    );
    setSuggestNote('');
    setShowSuggestForm(false);
  };

  const handleSubmitCreateAsk = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newQuestion.trim()) return;
    onCreateAsk(newQuestion.trim(), newFocus, newMoods);
    setNewQuestion('');
    setShowCreateModal(false);
  };

  return (
    <div className="space-y-6">
      {/* Top Community Header + Media & Genre Filters (Screenshot 2 Style) */}
      <section className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h1 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">
              Community & Asks
            </h1>
            <p className="text-xs sm:text-sm text-slate-500">
              Crowd-sourced recommendation threads weighted by upvotes and Muse graph neighbor completion.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowCreateModal(true)}
            className="min-h-[44px] px-4 py-2 rounded-xl bg-[#FF5A5F] text-white text-sm font-semibold hover:bg-[#FF5A5F]/90 transition-colors inline-flex items-center justify-center gap-2 shrink-0"
          >
            <Plus className="w-4 h-4" />
            <span>New Ask</span>
          </button>
        </div>

        {/* Media Tabs */}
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

        {/* Genre Filter Pills */}
        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar">
          {GENRE_FILTERS.map((g) => {
            const active = genreFilter === g;
            return (
              <button
                key={g}
                type="button"
                onClick={() => setGenreFilter(g)}
                className={`px-3.5 py-1.5 rounded-full text-xs font-semibold border transition-colors whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-[#FF5A5F] text-white border-[#FF5A5F]'
                    : 'bg-white text-slate-700 border-[#FF5A5F]/30 hover:border-[#FF5A5F]'
                }`}
              >
                {g}
              </button>
            );
          })}
        </div>
      </section>

      {/* Horizontal Community Prompt Cards Carousel (Screenshot 2) */}
      <section className="flex gap-4 overflow-x-auto no-scrollbar pb-1">
        {filteredAsks.map((ask) => {
          const isSelected = activeAsk?.id === ask.id;
          const previewItems = ask.suggestions
            .slice(0, 3)
            .map((s) => graph.itemNodes.get(s.itemId))
            .filter((i): i is MediaItem => Boolean(i));

          return (
            <button
              key={ask.id}
              type="button"
              onClick={() => {
                setSelectedAskId(ask.id);
                setDetailTab('suggestions');
              }}
              className={`w-[290px] sm:w-[320px] shrink-0 rounded-2xl overflow-hidden border text-left transition-all flex flex-col justify-between bg-white ${
                isSelected
                  ? 'border-[#FF5A5F] ring-2 ring-[#FF5A5F]/20 shadow-md'
                  : 'border-slate-200 hover:border-slate-300'
              }`}
            >
              <div
                className={`p-4 text-white bg-gradient-to-br ${ask.cardGradient} space-y-3 flex-1 flex flex-col justify-between`}
              >
                <div className="flex items-center gap-2.5">
                  <span className="w-7 h-7 rounded-full bg-white/20 backdrop-blur-xs flex items-center justify-center text-xs font-bold">
                    {ask.authorInitials}
                  </span>
                  <span className="text-xs font-semibold text-white/95 truncate">
                    {ask.authorName}
                  </span>
                </div>

                <p className="font-editorial text-base leading-snug line-clamp-3">
                  {ask.question}
                </p>

                <div className="grid grid-cols-3 gap-2 pt-1">
                  {previewItems.map((item) => (
                    <MediaPoster key={item.itemId} item={item} size="xs" className="w-full h-20" />
                  ))}
                </div>
              </div>

              <div className="px-4 py-2.5 bg-white flex items-center justify-between text-xs font-semibold text-slate-600">
                <span className="tabular-nums">
                  {ask.genreTags.slice(0, 2).join(' · ')}
                </span>
                <span className="text-[#FF5A5F] tabular-nums">
                  See {ask.suggestions.length} suggestions
                </span>
              </div>
            </button>
          );
        })}
      </section>

      {/* Active Ask Detail Panel (Screenshot 3 Layout) */}
      {activeAsk && (
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left: Gradient Editorial Quote Card */}
          <div
            className={`lg:col-span-5 rounded-3xl p-6 sm:p-8 text-white bg-gradient-to-br ${activeAsk.cardGradient} shadow-sm space-y-6`}
          >
            <div className="flex items-center justify-between text-xs text-white/80">
              <span>{activeAsk.mediaFocus === 'All' ? 'Cross-Media Ask' : activeAsk.mediaFocus}</span>
              <span className="font-mono tabular-nums">
                {activeAsk.votes} votes · {activeAsk.views} views
              </span>
            </div>

            <blockquote className="font-editorial text-2xl sm:text-[26px] leading-snug text-white">
              {activeAsk.question}
            </blockquote>

            <div className="w-12 h-px bg-white/30" />

            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-full bg-white/20 flex items-center justify-center text-sm font-bold">
                {activeAsk.authorInitials}
              </div>
              <div>
                <p className="text-sm font-bold">{activeAsk.authorName}</p>
                <p className="text-xs text-white/75">{activeAsk.authorHandle}</p>
              </div>
            </div>

            <div className="flex flex-wrap gap-1.5 pt-1">
              {activeAsk.moodTags.map((m) => (
                <span
                  key={m}
                  className="px-2.5 py-1 rounded-lg bg-white/15 text-xs font-semibold"
                >
                  {m}
                </span>
              ))}
              {activeAsk.genreTags.map((g) => (
                <span
                  key={g}
                  className="px-2.5 py-1 rounded-lg bg-black/20 text-xs font-medium"
                >
                  {g}
                </span>
              ))}
            </div>

            {/* Muse Graph Neighbor Completion Action */}
            <div className="pt-2">
              <button
                type="button"
                onClick={() => onAskMuse(activeAsk.id)}
                disabled={!musePreview}
                className="w-full min-h-[46px] px-4 py-2.5 rounded-2xl bg-white text-slate-900 font-bold text-sm hover:bg-slate-100 transition-colors flex items-center justify-center gap-2 shadow-sm disabled:opacity-50"
              >
                <Sparkles className="w-4 h-4 text-[#FF5A5F]" />
                <span>
                  {musePreview
                    ? `Ask Muse: Suggest "${musePreview.item.title}"`
                    : 'All Matching Graph Titles Suggested'}
                </span>
              </button>
              {musePreview && (
                <p className="text-[11px] text-white/80 mt-2 leading-relaxed">
                  {musePreview.reason}
                </p>
              )}
            </div>
          </div>

          {/* Right: Suggestions & Comments Panel (Screenshot 3 White Card) */}
          <div className="lg:col-span-7 bg-white rounded-3xl border border-slate-200 overflow-hidden">
            {/* Tabs + Add Suggestion trigger */}
            <div className="flex items-center justify-between px-5 sm:px-6 border-b border-slate-200">
              <div className="flex items-center gap-6">
                <button
                  type="button"
                  onClick={() => setDetailTab('suggestions')}
                  className={`py-4 text-sm font-bold border-b-2 transition-colors tabular-nums ${
                    detailTab === 'suggestions'
                      ? 'border-slate-900 text-slate-900'
                      : 'border-transparent text-slate-400 hover:text-slate-700'
                  }`}
                >
                  {activeAsk.suggestions.length} Suggestions
                </button>
                <button
                  type="button"
                  onClick={() => setDetailTab('comments')}
                  className={`py-4 text-sm font-bold border-b-2 transition-colors tabular-nums ${
                    detailTab === 'comments'
                      ? 'border-slate-900 text-slate-900'
                      : 'border-transparent text-slate-400 hover:text-slate-700'
                  }`}
                >
                  {activeAsk.comments.length} Comments
                </button>
              </div>

              <button
                type="button"
                onClick={() => setShowSuggestForm((prev) => !prev)}
                className="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-xs font-semibold text-slate-800 transition-colors inline-flex items-center gap-1"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Suggest Title</span>
              </button>
            </div>

            {showSuggestForm && (
              <form
                onSubmit={handleSubmitSuggestion}
                className="p-4 sm:p-5 bg-slate-50 border-b border-slate-200 space-y-3"
              >
                <div className="flex flex-col sm:flex-row gap-3">
                  <select
                    value={suggestItemId}
                    onChange={(e) => setSuggestItemId(e.target.value)}
                    className="flex-1 h-10 px-3 rounded-xl bg-white border border-slate-200 text-sm text-slate-900"
                  >
                    {allCatalog.map((item) => (
                      <option key={item.itemId} value={item.itemId}>
                        {item.title} ({item.mediaType})
                      </option>
                    ))}
                  </select>
                  <button
                    type="submit"
                    className="h-10 px-4 rounded-xl bg-[#FF5A5F] text-white text-xs font-bold hover:bg-[#FF5A5F]/90 shrink-0"
                  >
                    Add to Thread
                  </button>
                </div>
                <input
                  type="text"
                  value={suggestNote}
                  onChange={(e) => setSuggestNote(e.target.value)}
                  placeholder="Why does this fit the request?"
                  className="w-full h-10 px-3 rounded-xl bg-white border border-slate-200 text-sm"
                />
              </form>
            )}

            {detailTab === 'suggestions' ? (
              <div className="divide-y divide-slate-100">
                {[...activeAsk.suggestions]
                  .sort((a, b) => b.upvotes - a.upvotes)
                  .map((sug) => {
                    const item = graph.itemNodes.get(sug.itemId);
                    if (!item) return null;
                    const edge = graph.getUserEdge(userId, item.itemId);
                    const status = edge?.status ?? ItemStatus.NONE;
                    const userRating = edge?.rating ?? 0;

                    return (
                      <div key={sug.id} className="p-5 sm:p-6 space-y-3">
                        <div className="flex items-start justify-between gap-4">
                          <div className="flex items-start gap-4 min-w-0">
                            <button
                              type="button"
                              onClick={() => onSelectItem(item)}
                              className="shrink-0"
                            >
                              <MediaPoster item={item} size="sm" />
                            </button>

                            <div className="min-w-0 space-y-2">
                              <div>
                                <button
                                  type="button"
                                  onClick={() => onSelectItem(item)}
                                  className="text-left"
                                >
                                  <h3 className="text-base sm:text-lg font-bold text-slate-900 hover:text-[#FF5A5F] transition-colors">
                                    {item.title}
                                  </h3>
                                </button>
                                <div className="flex flex-wrap items-center gap-1.5 text-xs text-slate-500 mt-0.5">
                                  <FormatLabel mediaType={item.mediaType} compact />
                                  <span aria-hidden="true">·</span>
                                  <span>{item.genres.slice(0, 2).join(' ')}</span>
                                </div>
                              </div>

                              {/* Status Selector Pill (Screenshot 3 "✓ Want to Watch v") */}
                              <div className="flex flex-wrap items-center gap-2">
                                <select
                                  value={status}
                                  onChange={(e) =>
                                    onUpdateStatus(item.itemId, e.target.value as ItemStatus)
                                  }
                                  aria-label={`Status for ${item.title}`}
                                  className="h-9 px-3 rounded-full border border-[#FF5A5F]/40 bg-white text-xs font-semibold text-slate-800 focus:outline-none focus:border-[#FF5A5F]"
                                >
                                  <option value={ItemStatus.NONE}>+ Add to My Stuff</option>
                                  <option value={ItemStatus.WANT_TO_CONSUME}>
                                    Want to Watch/Read
                                  </option>
                                  <option value={ItemStatus.IN_PROGRESS}>In Progress</option>
                                  <option value={ItemStatus.COMPLETED}>Completed</option>
                                </select>

                                {status !== ItemStatus.NONE && (
                                  <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-600">
                                    <Check className="w-3.5 h-3.5" />
                                    <span>Saved</span>
                                  </span>
                                )}
                              </div>

                              {/* Interactive 5-Star Rating */}
                              <div className="flex items-center gap-1">
                                {[1, 2, 3, 4, 5].map((star) => (
                                  <button
                                    key={star}
                                    type="button"
                                    onClick={() => onRate(item.itemId, star)}
                                    aria-label={`Rate ${item.title} ${star} stars`}
                                    className="p-0.5"
                                  >
                                    <Star
                                      className={`w-4 h-4 ${
                                        userRating >= star
                                          ? 'fill-[#F59E0B] text-[#F59E0B]'
                                          : 'text-slate-200 hover:text-[#F59E0B]'
                                      }`}
                                    />
                                  </button>
                                ))}
                              </div>
                            </div>
                          </div>

                          {/* Circular Coral Upvote Button (Screenshot 3 "↑ 88") */}
                          <button
                            type="button"
                            onClick={() => onUpvoteSuggestion(activeAsk.id, sug.id)}
                            aria-label={`Upvote ${item.title}`}
                            className={`w-14 h-14 rounded-full flex flex-col items-center justify-center shrink-0 transition-transform active:scale-95 shadow-sm tabular-nums ${
                              sug.upvotedByMe
                                ? 'bg-slate-900 text-white'
                                : 'bg-[#FF5A5F] text-white hover:bg-[#F97316]'
                            }`}
                          >
                            <ArrowUp className="w-4 h-4" />
                            <span className="text-xs font-bold leading-none mt-0.5">
                              {sug.upvotes}
                            </span>
                          </button>
                        </div>

                        {/* Attribution / Muse explanation */}
                        <div className="flex items-center gap-2 text-xs text-slate-600 bg-slate-50 rounded-xl px-3 py-2">
                          {sug.isMuse && (
                            <span className="px-1.5 py-0.5 rounded bg-cyan-100 text-cyan-900 font-bold text-[10px] uppercase">
                              Muse
                            </span>
                          )}
                          <span className="italic">
                            {sug.museReason || sug.commentText}
                          </span>
                        </div>
                      </div>
                    );
                  })}
              </div>
            ) : (
              <div className="p-5 sm:p-6 space-y-4">
                {activeAsk.comments.length === 0 ? (
                  <p className="text-sm text-slate-500 text-center py-4">
                    No comments yet—start the conversation below.
                  </p>
                ) : (
                  <div className="space-y-3">
                    {activeAsk.comments.map((c) => (
                      <div key={c.id} className="flex items-start gap-3">
                        <span className="w-8 h-8 rounded-full bg-slate-200 text-slate-700 text-xs font-bold flex items-center justify-center shrink-0">
                          {c.authorInitials}
                        </span>
                        <div className="bg-slate-50 rounded-2xl px-4 py-2.5 flex-1">
                          <div className="flex items-center justify-between">
                            <span className="text-xs font-bold text-slate-900">
                              {c.authorName}
                            </span>
                            <span className="text-[11px] text-slate-400">{c.timestamp}</span>
                          </div>
                          <p className="text-sm text-slate-700 mt-1">{c.text}</p>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Add a Comment Input Footer (Screenshot 3) */}
            <form
              onSubmit={handleSubmitComment}
              className="p-4 sm:p-5 bg-slate-50 border-t border-slate-100 flex items-center gap-2"
            >
              <MessageSquare className="w-4 h-4 text-slate-400 shrink-0" />
              <input
                type="text"
                value={commentText}
                onChange={(e) => setCommentText(e.target.value)}
                onFocus={() => setDetailTab('comments')}
                placeholder="Add a comment to this Ask..."
                className="flex-1 h-10 px-3.5 rounded-full bg-white border border-slate-200 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[#FF5A5F]"
              />
              <button
                type="submit"
                aria-label="Post comment"
                className="min-h-[40px] min-w-[40px] rounded-full bg-slate-900 text-white flex items-center justify-center hover:bg-slate-800 transition-colors"
              >
                <Send className="w-4 h-4" />
              </button>
            </form>
          </div>
        </section>
      )}

      {/* Create New Ask Modal */}
      {showCreateModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 backdrop-blur-xs p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-lg bg-white rounded-3xl border border-slate-200 p-6 space-y-4 shadow-xl">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-slate-900">Ask the Plotline Community</h2>
              <button
                type="button"
                onClick={() => setShowCreateModal(false)}
                className="w-9 h-9 rounded-full hover:bg-slate-100 flex items-center justify-center text-slate-500"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSubmitCreateAsk} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1.5">
                  Your Question
                </label>
                <textarea
                  rows={3}
                  value={newQuestion}
                  onChange={(e) => setNewQuestion(e.target.value)}
                  placeholder="e.g., Looking for a mind-bending sci-fi mystery podcast similar to Severance..."
                  className="w-full p-3 rounded-xl border border-slate-200 text-sm focus:outline-none focus:border-[#FF5A5F]"
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1.5">
                  Media Focus
                </label>
                <div className="flex flex-wrap gap-2">
                  {MEDIA_TABS.map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setNewFocus(m)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold border ${
                        newFocus === m
                          ? 'bg-slate-900 text-white border-slate-900'
                          : 'bg-white text-slate-700 border-slate-200'
                      }`}
                    >
                      {m === 'All' ? 'Cross-Media (All)' : m}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1.5">
                  Mood Nodes (used by Muse graph traversal)
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {[
                    'Mind-Bending',
                    'Cozy',
                    'Fast-Paced',
                    'Cyberpunk',
                    'Investigative',
                    'Heartwarming',
                    'Philosophical',
                  ].map((m) => {
                    const active = newMoods.includes(m);
                    return (
                      <button
                        key={m}
                        type="button"
                        onClick={() =>
                          setNewMoods((prev) =>
                            active ? prev.filter((x) => x !== m) : [...prev, m]
                          )
                        }
                        className={`px-2.5 py-1 rounded-lg text-xs font-semibold ${
                          active
                            ? 'bg-[#F59E0B] text-white'
                            : 'bg-amber-50 text-amber-800 hover:bg-amber-100'
                        }`}
                      >
                        {m}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowCreateModal(false)}
                  className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-100"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-[#FF5A5F] text-white text-xs font-bold hover:bg-[#FF5A5F]/90"
                >
                  Post Ask
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
