import React, { useState, useEffect, useRef } from 'react';
import {
  X,
  Play,
  ExternalLink,
  Heart,
  Check,
  Star,
  Sparkles,
  Tv,
  Film,
  Clock,
  Bookmark,
} from 'lucide-react';
import { MediaItem, ItemStatus } from '../core/schema';
import { PlotlineGraph } from '../core/graph';
import { useEscapeKey } from '../hooks/useEscapeKey';

interface WatchModalProps {
  item: MediaItem;
  graph: PlotlineGraph;
  userId: string;
  onClose: () => void;
  onRecordWatchProgress: (
    itemId: string,
    progressPct: number,
    deltaSeconds: number,
    markCompleted?: boolean
  ) => void;
  onToggleLike: (itemId: string) => void;
  onRate: (itemId: string, rating: number) => void;
  onUpdateStatus: (itemId: string, status: ItemStatus) => void;
  onFindSimilar: (itemId: string) => void;
}

type PlayerMode = 'youtube' | 'mp4';

export const WatchModal: React.FC<WatchModalProps> = ({
  item,
  graph,
  userId,
  onClose,
  onRecordWatchProgress,
  onToggleLike,
  onRate,
  onUpdateStatus,
  onFindSimilar,
}) => {
  const episodes = item.episodes ?? [];
  const [activeEpisodeIdx, setActiveEpisodeIdx] = useState(0);
  const safeEpisodeIdx = activeEpisodeIdx < episodes.length ? activeEpisodeIdx : 0;
  const currentEpisode = episodes[safeEpisodeIdx];

  const activeYoutubeId = currentEpisode?.youtubeId ?? item.youtubeId;
  const activeMp4Url = currentEpisode?.mp4Url ?? item.mp4Url;

  const [playerMode, setPlayerMode] = useState<PlayerMode>(() =>
    activeYoutubeId ? 'youtube' : 'mp4'
  );
  const [sessionSeconds, setSessionSeconds] = useState(0);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const lastSavedTickRef = useRef(0);

  const edge = graph.getUserEdge(userId, item.itemId);
  const isLiked = edge?.isLiked ?? false;
  const status = edge?.status ?? ItemStatus.NONE;
  const watchProgress = edge?.watchProgress ?? 0;

  const watchProgressRef = useRef(watchProgress);
  watchProgressRef.current = watchProgress;
  const onRecordWatchProgressRef = useRef(onRecordWatchProgress);
  onRecordWatchProgressRef.current = onRecordWatchProgress;

  useEscapeKey(onClose);

  // Record initial watch session when theater opens or item changes
  useEffect(() => {
    setSessionSeconds(0);
    lastSavedTickRef.current = 0;
    setActiveEpisodeIdx(0);
    setPlayerMode(item.youtubeId ? 'youtube' : 'mp4');
    onRecordWatchProgressRef.current(
      item.itemId,
      Math.max(watchProgressRef.current, 12),
      5,
      false
    );
  }, [item.itemId, item.youtubeId]);

  // Pure 1-second session clock (no parent setState inside updater)
  useEffect(() => {
    const interval = setInterval(() => {
      setSessionSeconds((s) => s + 1);
    }, 1000);
    return () => clearInterval(interval);
  }, [item.itemId]);

  // Persist watch progress every 15 seconds cleanly in an effect
  useEffect(() => {
    if (sessionSeconds > 0 && sessionSeconds - lastSavedTickRef.current >= 15) {
      lastSavedTickRef.current = sessionSeconds;
      const estimatedPct = Math.min(
        80,
        Math.max(watchProgressRef.current, 15 + Math.floor(sessionSeconds / 3))
      );
      onRecordWatchProgressRef.current(item.itemId, estimatedPct, 15, false);
    }
  }, [sessionSeconds, item.itemId]);

  const handleVideoTimeUpdate = () => {
    const el = videoRef.current;
    if (!el || !Number.isFinite(el.duration) || el.duration <= 0) return;
    const pct = Math.min(100, Math.round((el.currentTime / el.duration) * 100));
    if (pct >= watchProgress + 10 || pct >= 85) {
      onRecordWatchProgress(item.itemId, pct, 5, pct >= 85);
    }
  };

  const handleExternalLinkClick = () => {
    onRecordWatchProgress(item.itemId, Math.max(watchProgress, 25), 10, false);
  };

  const watchLinks = item.watchLinks ?? [];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/85 backdrop-blur-sm p-0 sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-label={`Watch ${item.title}`}
      onClick={onClose}
    >
      <div
        className="w-full max-w-5xl max-h-[96vh] overflow-y-auto bg-[#0B0F19] text-white sm:rounded-3xl border border-slate-800 shadow-2xl flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Theater Header */}
        <div className="flex items-center justify-between gap-4 px-5 py-3.5 border-b border-slate-800/80 bg-[#0F172A]/95 sticky top-0 z-20">
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-xs text-slate-400">
              <span>{item.videoBoxCategory ?? item.mediaType}</span>
              {item.region && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>{item.region}</span>
                </>
              )}
              <span aria-hidden="true">·</span>
              <span className="tabular-nums">{item.year}</span>
              {currentEpisode && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="text-[#FF5A5F] font-semibold">
                    Ep {currentEpisode.number}: {currentEpisode.title}
                  </span>
                </>
              )}
            </div>
            <h2 className="text-base sm:text-lg font-bold text-white truncate">
              {item.title}
            </h2>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {activeYoutubeId && activeMp4Url && (
              <div className="hidden sm:inline-flex items-center p-1 rounded-xl bg-slate-800/90">
                <button
                  type="button"
                  onClick={() => setPlayerMode('youtube')}
                  className={`px-3 py-1 rounded-lg text-xs font-semibold transition-colors ${
                    playerMode === 'youtube'
                      ? 'bg-[#FF5A5F] text-white'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  Official Trailer
                </button>
                <button
                  type="button"
                  onClick={() => setPlayerMode('mp4')}
                  className={`px-3 py-1 rounded-lg text-xs font-semibold transition-colors ${
                    playerMode === 'mp4'
                      ? 'bg-[#FF5A5F] text-white'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  Direct Stream
                </button>
              </div>
            )}

            <button
              type="button"
              onClick={onClose}
              aria-label="Close player"
              className="min-h-[44px] min-w-[44px] rounded-full bg-slate-800 hover:bg-slate-700 text-slate-200 flex items-center justify-center transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Video Viewport */}
        <div className="relative w-full aspect-video bg-black">
          {playerMode === 'youtube' && activeYoutubeId ? (
            <iframe
              key={`yt_${activeYoutubeId}`}
              src={`https://www.youtube-nocookie.com/embed/${activeYoutubeId}?autoplay=1&rel=0&modestbranding=1`}
              title={`${item.title} video player`}
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
              allowFullScreen
              className="w-full h-full border-0"
            />
          ) : activeMp4Url ? (
            <video
              key={`mp4_${activeMp4Url}`}
              ref={videoRef}
              src={activeMp4Url}
              poster={item.posterUrl}
              controls
              autoPlay
              playsInline
              onTimeUpdate={handleVideoTimeUpdate}
              onEnded={() => onRecordWatchProgress(item.itemId, 100, 10, true)}
              className="w-full h-full object-contain bg-black"
            />
          ) : (
            <div className="w-full h-full flex flex-col items-center justify-center p-6 text-center space-y-3">
              <Film className="w-10 h-10 text-[#FF5A5F]" />
              <p className="text-sm text-slate-300 max-w-md">
                Launch an official streaming watch link below to start watching and logging your activity.
              </p>
            </div>
          )}
        </div>

        {/* Mobile Stream Switcher */}
        {activeYoutubeId && activeMp4Url && (
          <div className="sm:hidden flex items-center justify-between px-4 py-2.5 bg-slate-900 border-b border-slate-800">
            <span className="text-xs text-slate-400">Video Source:</span>
            <div className="inline-flex items-center p-1 rounded-lg bg-slate-800">
              <button
                type="button"
                onClick={() => setPlayerMode('youtube')}
                className={`px-2.5 py-1 rounded text-xs font-semibold ${
                  playerMode === 'youtube' ? 'bg-[#FF5A5F] text-white' : 'text-slate-300'
                }`}
              >
                Trailer
              </button>
              <button
                type="button"
                onClick={() => setPlayerMode('mp4')}
                className={`px-2.5 py-1 rounded text-xs font-semibold ${
                  playerMode === 'mp4' ? 'bg-[#FF5A5F] text-white' : 'text-slate-300'
                }`}
              >
                Direct Stream
              </button>
            </div>
          </div>
        )}

        {/* Usage Progress & Interactive Graph Rating Strip */}
        <div className="p-5 space-y-5">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b border-slate-800">
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center gap-2 text-xs text-slate-300 tabular-nums">
                <Clock className="w-3.5 h-3.5 text-[#FF5A5F]" />
                <span>
                  Usage recorded: <strong className="text-white">{status}</strong>
                </span>
                <span aria-hidden="true">·</span>
                <span>Progress {watchProgress}%</span>
                <span aria-hidden="true">·</span>
                <span>Session {sessionSeconds}s</span>
              </div>
              <div className="w-full sm:w-80 h-1.5 rounded-full bg-slate-800 overflow-hidden">
                <div
                  className="h-full bg-[#FF5A5F] transition-all"
                  style={{ width: `${Math.max(8, watchProgress)}%` }}
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => onToggleLike(item.itemId)}
                className={`min-h-[40px] px-3.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 border transition-colors ${
                  isLiked
                    ? 'bg-[#FF5A5F] border-[#FF5A5F] text-white'
                    : 'bg-slate-900 border-slate-700 text-slate-200 hover:border-[#FF5A5F]'
                }`}
              >
                <Heart className={`w-3.5 h-3.5 ${isLiked ? 'fill-current' : ''}`} />
                <span>{isLiked ? 'Liked' : 'Like'}</span>
              </button>

              <button
                type="button"
                onClick={() => onRecordWatchProgress(item.itemId, 100, 15, true)}
                className={`min-h-[40px] px-3.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 border transition-colors ${
                  status === ItemStatus.COMPLETED
                    ? 'bg-emerald-600 border-emerald-500 text-white'
                    : 'bg-slate-900 border-slate-700 text-slate-200 hover:border-emerald-500'
                }`}
              >
                <Check className="w-3.5 h-3.5" />
                <span>{status === ItemStatus.COMPLETED ? 'Watched' : 'Mark Watched'}</span>
              </button>

              <button
                type="button"
                onClick={() =>
                  onUpdateStatus(
                    item.itemId,
                    status === ItemStatus.WANT_TO_CONSUME
                      ? ItemStatus.NONE
                      : ItemStatus.WANT_TO_CONSUME
                  )
                }
                className={`min-h-[40px] px-3.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 border transition-colors ${
                  status === ItemStatus.WANT_TO_CONSUME
                    ? 'bg-blue-600 border-blue-500 text-white'
                    : 'bg-slate-900 border-slate-700 text-slate-200 hover:border-blue-500'
                }`}
              >
                <Bookmark className="w-3.5 h-3.5" />
                <span>{status === ItemStatus.WANT_TO_CONSUME ? 'Saved' : 'Watchlist'}</span>
              </button>

              {/* 5-star quick rating */}
              <div className="flex items-center gap-0.5 px-2.5 py-1.5 rounded-xl bg-slate-900 border border-slate-800">
                {[1, 2, 3, 4, 5].map((star) => (
                  <button
                    key={star}
                    type="button"
                    onClick={() => onRate(item.itemId, star)}
                    aria-label={`Rate ${star} stars`}
                    className="p-1 rounded hover:bg-slate-800"
                  >
                    <Star
                      className={`w-4 h-4 ${
                        (edge?.rating ?? 0) >= star
                          ? 'fill-amber-400 text-amber-400'
                          : 'text-slate-600 hover:text-amber-400'
                      }`}
                    />
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Direct Watch Links (Real External Movie / Stream URLs) */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400">
                Watch Links & Official Streams
              </h3>
              <button
                type="button"
                onClick={() => {
                  onFindSimilar(item.itemId);
                  onClose();
                }}
                className="text-xs font-semibold text-[#FF5A5F] hover:underline inline-flex items-center gap-1"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>Find Similar in Graph</span>
              </button>
            </div>

            <div className="flex flex-wrap gap-2.5">
              {watchLinks.map((link) => (
                <a
                  key={link.url + link.label}
                  href={link.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={handleExternalLinkClick}
                  className="min-h-[40px] px-4 py-2 rounded-xl bg-slate-800/90 hover:bg-[#FF5A5F] border border-slate-700 hover:border-[#FF5A5F] text-xs font-semibold text-white inline-flex items-center gap-2 transition-colors"
                >
                  <Play className="w-3.5 h-3.5 fill-current" />
                  <span>{link.label}</span>
                  <ExternalLink className="w-3 h-3 opacity-75" />
                </a>
              ))}
              {activeMp4Url && (
                <button
                  type="button"
                  onClick={() => setPlayerMode('mp4')}
                  className="min-h-[40px] px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 text-xs font-semibold text-slate-200 inline-flex items-center gap-2 transition-colors"
                >
                  <Tv className="w-3.5 h-3.5 text-[#FF5A5F]" />
                  <span>Play Built-in HTML5 Stream</span>
                </button>
              )}
            </div>
          </div>

          {/* Episode List for TV Series / Anime / Variety / Documentary */}
          {episodes.length > 0 && (
            <div className="space-y-2.5 pt-2 border-t border-slate-800">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400">
                Episodes ({episodes.length})
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                {episodes.map((ep, idx) => {
                  const active = idx === activeEpisodeIdx;
                  return (
                    <button
                      key={ep.number}
                      type="button"
                      onClick={() => {
                        setActiveEpisodeIdx(idx);
                        if (ep.youtubeId) setPlayerMode('youtube');
                        else if (ep.mp4Url || item.mp4Url) setPlayerMode('mp4');
                        onRecordWatchProgress(
                          item.itemId,
                          Math.min(90, Math.max(watchProgress, (idx + 1) * 28)),
                          10,
                          false
                        );
                      }}
                      className={`p-3 rounded-xl border text-left transition-colors ${
                        active
                          ? 'bg-[#FF5A5F]/15 border-[#FF5A5F] text-white'
                          : 'bg-slate-900/90 border-slate-800 text-slate-300 hover:border-slate-700'
                      }`}
                    >
                      <div className="flex items-center justify-between text-xs font-bold mb-1">
                        <span>Episode {ep.number}</span>
                        <span className="text-slate-400 font-normal tabular-nums">
                          {ep.duration}
                        </span>
                      </div>
                      <p className="text-xs text-slate-300 line-clamp-1">{ep.title}</p>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Synopsis */}
          <p className="text-xs sm:text-sm text-slate-400 leading-relaxed pt-2 border-t border-slate-800">
            {item.description}
          </p>
        </div>
      </div>
    </div>
  );
};
