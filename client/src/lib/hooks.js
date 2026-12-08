import { useEffect, useState } from 'react';

/**
 * Milliseconds left until `expiresAt` (from the server), or null.
 * `clockOffsetMs` = serverTime - Date.now() when the attempt was loaded, so a
 * wrong clock on the student's device doesn't change the countdown.
 * The timer itself lives on the server; this only displays it.
 */
export function useCountdown(expiresAt, clockOffsetMs = 0) {
  const [, setTick] = useState(0);

  useEffect(() => {
    if (!expiresAt) return undefined;
    const id = setInterval(() => setTick((t) => t + 1), 250);
    return () => clearInterval(id);
  }, [expiresAt]);

  if (!expiresAt) return null;
  return Math.max(0, new Date(expiresAt).getTime() - (Date.now() + clockOffsetMs));
}

/** True when `active` has been true for more than `delay` ms (e.g. free server waking up). */
export function useSlowHint(active, delay = 3000) {
  const [slow, setSlow] = useState(false);

  useEffect(() => {
    if (!active) return undefined;
    const id = setTimeout(() => setSlow(true), delay);
    return () => {
      clearTimeout(id);
      setSlow(false);
    };
  }, [active, delay]);

  return slow;
}
