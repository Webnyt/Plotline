import React, { useId } from 'react';

interface LogoMarkProps {
  size?: number;
  className?: string;
}

/** Plotline mark: a film frame with sprocket holes and a play button. */
export const LogoMark: React.FC<LogoMarkProps> = ({ size = 32, className = '' }) => {
  const id = useId().replace(/:/g, '');
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 48 48"
      className={className}
      role="img"
      aria-label="Plotline"
    >
      <defs>
        <linearGradient id={`pl-bg-${id}`} x1="0" y1="0" x2="48" y2="48" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#FF5A5F" />
          <stop offset="1" stopColor="#F97316" />
        </linearGradient>
        <linearGradient id={`pl-play-${id}`} x1="20" y1="17" x2="30" y2="31" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#FFB199" />
          <stop offset="1" stopColor="#FF5A5F" />
        </linearGradient>
      </defs>
      <rect width="48" height="48" rx="12" fill={`url(#pl-bg-${id})`} />
      <rect x="9" y="9" width="30" height="30" rx="5" fill="#fff" />
      {[13, 21.5, 30].map((y) => (
        <React.Fragment key={y}>
          <rect x="11" y={y} width="3" height="4.5" rx="1" fill={`url(#pl-bg-${id})`} />
          <rect x="34" y={y} width="3" height="4.5" rx="1" fill={`url(#pl-bg-${id})`} />
        </React.Fragment>
      ))}
      <rect x="16.5" y="12" width="15" height="24" rx="2.5" fill="#1E1033" />
      <path d="M21 18.2 L29 24 L21 29.8 Z" fill={`url(#pl-play-${id})`} strokeLinejoin="round" />
    </svg>
  );
};

/** Mark + wordmark. */
export const Logo: React.FC<{ size?: number; textClassName?: string }> = ({
  size = 32,
  textClassName = 'text-xl',
}) => (
  <span className="inline-flex items-center gap-2.5">
    <LogoMark size={size} />
    <span className={`font-extrabold tracking-tight text-slate-900 ${textClassName}`}>
      Plot<span className="text-[#FF5A5F]">line</span>
    </span>
  </span>
);
