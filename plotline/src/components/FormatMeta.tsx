import React from 'react';
import { Film, BookOpen, Headphones } from 'lucide-react';
import { MediaType } from '../core/schema';

export function getFormatColor(mediaType: MediaType): {
  text: string;
  bg: string;
  border: string;
  hex: string;
} {
  switch (mediaType) {
    case MediaType.MOVIE:
      return {
        text: 'text-[#2563EB]',
        bg: 'bg-[#3B82F6]/10',
        border: 'border-[#3B82F6]/25',
        hex: '#3B82F6',
      };
    case MediaType.BOOK:
      return {
        text: 'text-[#059669]',
        bg: 'bg-[#10B981]/10',
        border: 'border-[#10B981]/25',
        hex: '#10B981',
      };
    case MediaType.PODCAST:
      return {
        text: 'text-[#7C3AED]',
        bg: 'bg-[#8B5CF6]/10',
        border: 'border-[#8B5CF6]/25',
        hex: '#8B5CF6',
      };
  }
}

export const FormatLabel: React.FC<{ mediaType: MediaType; compact?: boolean }> = ({
  mediaType,
  compact = false,
}) => {
  const colors = getFormatColor(mediaType);
  const Icon =
    mediaType === MediaType.MOVIE
      ? Film
      : mediaType === MediaType.BOOK
      ? BookOpen
      : Headphones;

  return (
    <span className={`inline-flex items-center gap-1.5 text-xs font-semibold ${colors.text}`}>
      <Icon className="w-3.5 h-3.5 shrink-0" />
      <span>{compact ? (mediaType === MediaType.MOVIE ? 'TV/Film' : mediaType) : mediaType}</span>
    </span>
  );
};

export function getPlatformBadgeStyle(platform: string): string {
  const p = platform.toLowerCase();
  if (p.includes('netflix')) return 'bg-[#E50914] text-white';
  if (p.includes('max')) return 'bg-[#002BE7] text-white';
  if (p.includes('hulu')) return 'bg-[#1CE783] text-slate-950';
  if (p.includes('apple tv')) return 'bg-slate-900 text-white';
  if (p.includes('spotify')) return 'bg-[#1DB954] text-slate-950';
  if (p.includes('kindle')) return 'bg-[#0EA5E9] text-white';
  if (p.includes('audible')) return 'bg-[#F97316] text-white';
  if (p.includes('paramount')) return 'bg-[#0064FF] text-white';
  return 'bg-slate-800 text-white';
}
