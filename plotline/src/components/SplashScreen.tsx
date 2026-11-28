import React from 'react';
import { LogoMark } from './Logo';

/**
 * Full-screen splash shown while the app starts (and sign-in is checked).
 * Matches the static splash in index.html so there is no flash between them.
 */
export const SplashScreen: React.FC<{ leaving: boolean }> = ({ leaving }) => (
  <div
    className={`fixed inset-0 z-[100] flex flex-col items-center justify-center bg-[#140A24] transition-opacity duration-300 ${
      leaving ? 'opacity-0 pointer-events-none' : 'opacity-100'
    }`}
    role="status"
    aria-label="Loading Plotline"
  >
    <div className="plotline-splash-pop">
      <LogoMark size={88} />
    </div>
    <p className="mt-5 text-3xl font-extrabold tracking-tight text-white">
      Plot<span className="text-[#FF7A6B]">line</span>
    </p>
    <p className="mt-1 text-sm text-white/60">Movies picked for you</p>
    <div className="mt-8 h-1 w-40 overflow-hidden rounded-full bg-white/10">
      <div className="plotline-splash-bar h-full w-1/3 rounded-full bg-gradient-to-r from-[#FF5A5F] to-[#F97316]" />
    </div>
  </div>
);
