import { useEffect } from 'react';

// Keeps the screen from dimming and locking while `active`, so a clue giver stuck on a hard word
// doesn't have their phone lock (which pauses the turn). Phones drop the lock whenever the page is
// hidden, so it's asked for again when the page comes back, and on a tap if it was refused before
export function useWakeLock(active: boolean): void {
  useEffect(() => {
    if (!active || !('wakeLock' in navigator)) return;
    let lock: WakeLockSentinel | null = null;
    let stopped = false;

    const request = async () => {
      if (document.visibilityState !== 'visible' || (lock && !lock.released)) return;
      try {
        const next = await navigator.wakeLock.request('screen');
        if (stopped) {
          void next.release();
          return;
        }
        lock = next;
      } catch {
        // Refused (e.g. battery saver is on): the screen just locks as it normally would
      }
    };

    void request();
    document.addEventListener('visibilitychange', request);
    window.addEventListener('pointerdown', request);
    return () => {
      stopped = true;
      document.removeEventListener('visibilitychange', request);
      window.removeEventListener('pointerdown', request);
      void lock?.release();
    };
  }, [active]);
}
