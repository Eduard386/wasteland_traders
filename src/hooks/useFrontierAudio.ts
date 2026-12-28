import { useEffect } from 'react';
import { frontierDelay, frontierEffect, type FrontierEffect } from '../lib/frontierAudio';

// Use the same gesture-unlocked, predecoded effects channel as other game
// sounds. A timer never constructs an unprimed media element on its own.
export function useFrontierAudio(active: boolean, cityId: string,
  play: (effect: FrontierEffect) => void, stop: () => void) {
  useEffect(() => {
    if (!active) return;
    let timer: ReturnType<typeof setTimeout>;
    let first = true;
    const schedule = () => {
      timer = setTimeout(() => {
        if (document.hidden) return;
        play(frontierEffect(first,Math.random()));
        first = false;
        schedule();
      }, frontierDelay(first,Math.random()));
    };
    const visibility = () => {
      clearTimeout(timer);
      stop();
      if (!document.hidden) schedule();
    };
    if (!document.hidden) schedule();
    document.addEventListener('visibilitychange',visibility);
    return () => { clearTimeout(timer); stop(); document.removeEventListener('visibilitychange',visibility); };
  }, [active,cityId,play,stop]);
}
