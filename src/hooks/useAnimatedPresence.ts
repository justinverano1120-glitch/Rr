import { useEffect, useRef, useState } from 'react';

export type PresencePhase = 'closed' | 'open' | 'exiting';

/**
 * Keeps an overlay, modal, or drawer mounted long enough to play its reverse
 * slide-scale exit animation before unmounting, caching the last non-null value
 * so closing transitions never flash blank content.
 */
export function useAnimatedPresence<T>(
  value: T | null,
  exitMs = 190
): { rendered: T | null; phase: PresencePhase; isClosing: boolean } {
  const [rendered, setRendered] = useState<T | null>(value);
  const [phase, setPhase] = useState<PresencePhase>(value !== null ? 'open' : 'closed');
  const exitTimerRef = useRef<number | null>(null);

  useEffect(() => {
    if (exitTimerRef.current !== null) {
      window.clearTimeout(exitTimerRef.current);
      exitTimerRef.current = null;
    }

    if (value !== null) {
      setRendered(value);
      setPhase('open');
      return;
    }

    if (rendered !== null) {
      setPhase('exiting');
      exitTimerRef.current = window.setTimeout(() => {
        setRendered(null);
        setPhase('closed');
        exitTimerRef.current = null;
      }, exitMs);
    } else {
      setPhase('closed');
    }

    return () => {
      if (exitTimerRef.current !== null) {
        window.clearTimeout(exitTimerRef.current);
        exitTimerRef.current = null;
      }
    };
  }, [value, exitMs]);

  return { rendered, phase, isClosing: phase === 'exiting' };
}
