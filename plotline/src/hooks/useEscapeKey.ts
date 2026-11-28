import { useEffect, useRef } from 'react';

// Stack of active Escape handlers so that only the top-most (most recently
// opened) dialog closes when several are mounted at once.
const handlerStack: Array<{ current: () => void }> = [];
let listenerAttached = false;

function onKeyDown(event: KeyboardEvent) {
  if (event.key !== 'Escape' || event.defaultPrevented) return;
  const top = handlerStack[handlerStack.length - 1];
  if (top) {
    event.preventDefault();
    top.current();
  }
}

/**
 * Calls `onEscape` when the Escape key is pressed while `active` is true.
 * Nested dialogs are handled: only the most recently activated one closes.
 */
export function useEscapeKey(onEscape: () => void, active = true) {
  const handlerRef = useRef(onEscape);
  handlerRef.current = onEscape;

  useEffect(() => {
    if (!active) return;
    const entry = { current: () => handlerRef.current() };
    handlerStack.push(entry);
    if (!listenerAttached) {
      window.addEventListener('keydown', onKeyDown);
      listenerAttached = true;
    }
    return () => {
      const idx = handlerStack.indexOf(entry);
      if (idx !== -1) handlerStack.splice(idx, 1);
      if (handlerStack.length === 0 && listenerAttached) {
        window.removeEventListener('keydown', onKeyDown);
        listenerAttached = false;
      }
    };
  }, [active]);
}
