import React, { useState, useEffect } from 'react';
import { Film, BookOpen, Headphones, Play } from 'lucide-react';
import { MediaItem, MediaType } from '../core/schema';

interface MediaPosterProps {
  item: MediaItem;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'hero';
  className?: string;
  showPlatformPill?: boolean;
  ratingBadge?: number | null;
  rankBadge?: number | null;
  showEpisodeBadge?: boolean;
  showPlayAffordance?: boolean;
}

export const MediaPoster: React.FC<MediaPosterProps> = ({
  item,
  size = 'md',
  className = '',
  showPlatformPill = false,
  ratingBadge = null,
  rankBadge = null,
  showEpisodeBadge = false,
  showPlayAffordance = false,
}) => {
  const { posterTheme, mediaType, title, creator, year, platforms, posterUrl, episodeBadge } =
    item;
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [posterUrl]);

  const aspectClass =
    size === 'hero'
      ? 'w-full h-full min-h-[320px] rounded-2xl'
      : size === 'lg'
      ? 'w-full aspect-[3/4] rounded-2xl'
      : size === 'md'
      ? 'w-28 h-40 sm:w-32 sm:h-44 rounded-xl shrink-0'
      : size === 'sm'
      ? 'w-16 h-24 rounded-lg shrink-0'
      : 'w-12 h-16 rounded-md shrink-0';

  const titleSizeClass =
    size === 'hero'
      ? 'text-2xl sm:text-3xl leading-tight'
      : size === 'lg'
      ? 'text-base leading-snug'
      : size === 'md'
      ? 'text-sm leading-tight'
      : 'text-[10px] leading-tight';

  const FormatIcon =
    mediaType === MediaType.MOVIE
      ? Film
      : mediaType === MediaType.BOOK
      ? BookOpen
      : Headphones;

  const isBook = mediaType === MediaType.BOOK;
  const isPodcast = mediaType === MediaType.PODCAST;
  const hasRealImage = Boolean(posterUrl && !imgFailed);

  const rankBg =
    rankBadge === 1
      ? 'bg-amber-400 text-slate-950'
      : rankBadge === 2
      ? 'bg-slate-200 text-slate-900'
      : rankBadge === 3
      ? 'bg-orange-300 text-slate-950'
      : 'bg-slate-800/90 text-white';

  return (
    <div
      className={`relative overflow-hidden select-none shadow-sm ${aspectClass} ${className}`}
      style={{
        background: posterTheme.via
          ? `linear-gradient(155deg, ${posterTheme.from} 0%, ${posterTheme.via} 55%, ${posterTheme.to} 100%)`
          : `linear-gradient(155deg, ${posterTheme.from} 0%, ${posterTheme.to} 100%)`,
      }}
    >
      {/* Bespoke geometric SVG artwork motif (always mounted as resilient fallback) */}
      <svg
        className="absolute inset-0 w-full h-full opacity-30 pointer-events-none"
        viewBox="0 0 200 260"
        preserveAspectRatio="xMidYMid slice"
        aria-hidden="true"
      >
        {posterTheme.motif === 'orbit' && (
          <g fill="none" stroke={posterTheme.accent} strokeWidth="1.4">
            <circle cx="115" cy="95" r="78" strokeOpacity="0.65" />
            <circle cx="115" cy="95" r="50" strokeDasharray="4 4" />
            <ellipse cx="115" cy="95" rx="95" ry="28" transform="rotate(-22 115 95)" />
            <circle cx="162" cy="70" r="6" fill={posterTheme.accent} />
          </g>
        )}
        {posterTheme.motif === 'grid' && (
          <g fill="none" stroke={posterTheme.accent} strokeWidth="1">
            {[40, 80, 120, 160].map((x) => (
              <line key={x} x1={x} y1="0" x2={x} y2="260" strokeOpacity="0.35" />
            ))}
            {[50, 100, 150, 200].map((y) => (
              <line key={y} x1="0" y1={y} x2="200" y2={y} strokeOpacity="0.35" />
            ))}
            <rect x="40" y="50" width="80" height="100" fill={posterTheme.accent} fillOpacity="0.14" />
          </g>
        )}
        {posterTheme.motif === 'waves' && (
          <g fill="none" stroke={posterTheme.accent} strokeWidth="1.8">
            <path d="M-10 110 Q 50 60, 110 110 T 220 110" />
            <path d="M-10 135 Q 50 85, 110 135 T 220 135" strokeOpacity="0.7" />
            <path d="M-10 160 Q 50 110, 110 160 T 220 160" strokeOpacity="0.45" />
          </g>
        )}
        {posterTheme.motif === 'prism' && (
          <g fill="none" stroke={posterTheme.accent} strokeWidth="1.5">
            <polygon points="100,30 175,165 25,165" fill={posterTheme.accent} fillOpacity="0.1" />
            <polygon points="100,58 150,150 50,150" />
            <line x1="100" y1="30" x2="100" y2="210" strokeOpacity="0.5" />
          </g>
        )}
        {posterTheme.motif === 'horizon' && (
          <g>
            <circle cx="100" cy="110" r="46" fill={posterTheme.accent} fillOpacity="0.28" />
            <line x1="0" y1="138" x2="200" y2="138" stroke={posterTheme.accent} strokeWidth="1.5" />
            <line x1="0" y1="152" x2="200" y2="152" stroke={posterTheme.accent} strokeOpacity="0.5" />
          </g>
        )}
        {posterTheme.motif === 'monolith' && (
          <g>
            <rect
              x="64"
              y="34"
              width="72"
              height="145"
              fill={posterTheme.accent}
              fillOpacity="0.18"
              stroke={posterTheme.accent}
              strokeWidth="1.2"
            />
            <line x1="100" y1="0" x2="100" y2="260" stroke={posterTheme.accent} strokeOpacity="0.3" />
          </g>
        )}
        {posterTheme.motif === 'editorial' && (
          <g fill="none" stroke={posterTheme.accent} strokeWidth="1.2">
            <rect x="18" y="18" width="164" height="224" strokeOpacity="0.5" />
            <rect x="26" y="26" width="148" height="208" strokeOpacity="0.25" />
          </g>
        )}
      </svg>

      {/* Real Movie / Series Artwork when available */}
      {hasRealImage && (
        <img
          src={posterUrl}
          alt={`${title} artwork`}
          loading="lazy"
          referrerPolicy="no-referrer"
          onError={() => setImgFailed(true)}
          className="absolute inset-0 w-full h-full object-cover"
        />
      )}

      {/* Book spine crease effect */}
      {isBook && (
        <div
          className="absolute inset-y-0 left-0 w-2 bg-gradient-to-r from-black/35 via-white/15 to-transparent pointer-events-none"
          aria-hidden="true"
        />
      )}

      {/* Contrast scrim for legible typography over real photography & SVG art */}
      <div
        className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/25 to-black/15 pointer-events-none"
        aria-hidden="true"
      />

      {/* Top row: Rank badge OR format icon + rating */}
      {size !== 'xs' && (
        <div className="relative z-10 flex items-center justify-between p-2">
          {rankBadge !== null ? (
            <span
              className={`inline-flex items-center justify-center w-6 h-6 rounded-md text-xs font-extrabold tabular-nums shadow-xs ${rankBg}`}
            >
              {rankBadge}
            </span>
          ) : (
            <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-black/45 backdrop-blur-sm text-white/90">
              <FormatIcon className="w-3.5 h-3.5" />
            </span>
          )}

          {isPodcast && size !== 'sm' && (
            <span className="text-[10px] font-medium tracking-wide text-white/90 bg-black/45 backdrop-blur-sm px-1.5 py-0.5 rounded">
              Audio
            </span>
          )}

          {ratingBadge !== null && (
            <span className="text-[11px] font-semibold text-white bg-black/60 backdrop-blur-sm px-1.5 py-0.5 rounded tabular-nums">
              ★ {ratingBadge}
            </span>
          )}
        </div>
      )}

      {/* Optional center play affordance on hover/playable cards */}
      {showPlayAffordance && size !== 'xs' && (
        <div className="absolute inset-0 z-10 flex items-center justify-center pointer-events-none">
          <span className="w-10 h-10 rounded-full bg-black/55 backdrop-blur-sm border border-white/30 text-white flex items-center justify-center shadow-md group-hover:scale-110 group-hover:bg-[#FF5A5F] transition-all">
            <Play className="w-4 h-4 fill-current ml-0.5" />
          </span>
        </div>
      )}

      {/* Bottom lockup: Episode badge (Screenshot style) + Title */}
      <div className="absolute inset-x-0 bottom-0 z-10 p-2.5 flex flex-col justify-end">
        {showEpisodeBadge && episodeBadge ? (
          <div className="flex items-center gap-1.5 mb-1">
            <span className="w-1 h-3 rounded-full bg-[#FF5A5F] shrink-0" aria-hidden="true" />
            <span className="text-[11px] font-semibold text-white truncate drop-shadow">
              {episodeBadge}
            </span>
          </div>
        ) : (
          <>
            {size !== 'xs' && size !== 'sm' && (
              <p className="text-[10px] font-medium text-white/80 truncate mb-0.5">
                {creator} · {year}
              </p>
            )}
            <p
              className={`font-bold text-white tracking-tight line-clamp-2 ${
                isBook ? 'font-editorial' : ''
              } ${titleSizeClass}`}
            >
              {title}
            </p>
          </>
        )}

        {showPlatformPill && platforms[0] && (
          <div className="mt-2 flex items-center gap-1.5">
            <span className="inline-flex items-center px-2 py-0.5 rounded text-[10px] font-bold tracking-wide uppercase bg-white text-slate-900 shadow-xs">
              {platforms[0]}
            </span>
            {platforms.length > 1 && (
              <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-semibold bg-black/60 text-white tabular-nums">
                +{platforms.length - 1}
              </span>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
