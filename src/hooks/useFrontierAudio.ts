import { useEffect } from 'react';
import { getAssetPath } from '../utils/assets';

// Background Foley is cosmetic, never a world event or an extra intelligence
// signal. Schedule independently of the simulation and stop when leaving town.
export function useFrontierAudio(active: boolean, cityId: string) {
  useEffect(() => {
    if (!active) return;
    let timer: number;
    let clip: HTMLAudioElement | undefined;
    const schedule = () => {
      timer = window.setTimeout(() => {
        if (!document.hidden) {
          const roll = Math.random();
          const type = roll < .68 ? 'gunfire' : roll < .94 ? 'bullet' : 'explosion';
          clip = new Audio(getAssetPath(`ambience/frontier-${type}.mp3`));
          clip.volume = type === 'bullet' ? .17 : .24;
          void clip.play().catch(() => {});
        }
        schedule();
      }, 14_000 + Math.random() * 34_000);
    };
    const hide = () => { if (document.hidden) clip?.pause(); };
    schedule();
    document.addEventListener('visibilitychange', hide);
    return () => { clearTimeout(timer); clip?.pause(); document.removeEventListener('visibilitychange', hide); };
  }, [active, cityId]);
}
