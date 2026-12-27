import { useEffect, useRef } from 'react';
import { getAssetPath } from '../utils/assets';

// A continuous, quiet graphite recording, paused (not restarted) at each
// punctuation break. The notebook's presentation clock controls the sound.
export function useWritingSound(writing: boolean) {
  const ref = useRef<HTMLAudioElement>(null);
  const desired = useRef(false);
  useEffect(() => {
    const audio = ref.current;
    if (!audio) return;
    desired.current = writing;
    audio.volume = .65;
    const sync = () => {
      if (!writing || document.hidden) { audio.pause(); return; }
      if (audio.paused) void audio.play().then(() => {
        if (!desired.current || document.hidden) audio.pause();
      }).catch(() => { /* A normal user gesture can unlock browser audio. */ });
    };
    sync();
    document.addEventListener('click', sync, true);
    document.addEventListener('keydown', sync, true);
    document.addEventListener('visibilitychange', sync);
    return () => {
      desired.current = false;
      audio.pause();
      document.removeEventListener('click', sync, true);
      document.removeEventListener('keydown', sync, true);
      document.removeEventListener('visibilitychange', sync);
    };
  }, [writing]);
  return <audio ref={ref} src={getAssetPath('notebook/pencil-writing.mp3')} preload="auto" loop />;
}
