import { useEffect } from 'react';

// Shared across all open pop-ups so nested ones don't unlock too early.
let lockCount = 0;
let savedScrollY = 0;
let savedStyle = '';

/**
 * Stops the page behind a pop-up from scrolling while `active` is true.
 * Uses position:fixed on <body> (works on iOS Safari too) and restores the
 * exact scroll position when the last pop-up closes.
 */
export function useBodyScrollLock(active = true) {
  useEffect(() => {
    if (!active) return;
    const body = document.body;
    if (lockCount === 0) {
      savedScrollY = window.scrollY;
      savedStyle = body.getAttribute('style') ?? '';
      const scrollbar = window.innerWidth - document.documentElement.clientWidth;
      body.style.position = 'fixed';
      body.style.top = `-${savedScrollY}px`;
      body.style.left = '0';
      body.style.right = '0';
      body.style.width = '100%';
      body.style.overflow = 'hidden';
      if (scrollbar > 0) body.style.paddingRight = `${scrollbar}px`;
    }
    lockCount += 1;
    return () => {
      lockCount -= 1;
      if (lockCount === 0) {
        body.setAttribute('style', savedStyle);
        if (!savedStyle) body.removeAttribute('style');
        window.scrollTo(0, savedScrollY);
      }
    };
  }, [active]);
}
