import { useContext, useEffect, useRef, useState } from 'react';
import { AmbienceContext } from '../context/ambience';
import { needsProvision, type SurvivalNotice } from '../lib/survival';
import type { Player } from '../lib/types';

export default function SurvivalNotices({player, traveling, departureNoticeId}: {player: Player; traveling: boolean; departureNoticeId?:number}) {
  const sound = useContext(AmbienceContext);
  const events = player.survival?.notices;
  // Loading a saved city must not replay its past meals. Travel outcomes
  // are committed early, but revealed with the inventory on arrival.
  const seen = useRef(traveling ? departureNoticeId??0 : events?.at(-1)?.id ?? 0);
  const [recent, setRecent] = useState<SurvivalNotice[]>([]);
  const clearTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => {
    if (traveling) return;
    if ((events?.at(-1)?.id ?? 0) < seen.current) seen.current=0;
    const fresh = (events ?? []).filter(event => event.id > seen.current);
    if (!fresh.length) return;
    seen.current = fresh.at(-1)!.id;
    const consumed = fresh.filter(event => event.kind === 'consumed');
    // Separate audio lanes keep both sounds and town ambience uninterrupted.
    if (consumed.some(event => event.good === 'water')) sound.playEffect('drink-water');
    if (consumed.some(event => event.good === 'food')) sound.playEffect('eat-ration');
    setRecent(consumed);
    clearTimeout(clearTimer.current);
    clearTimer.current = setTimeout(() => setRecent([]), 5400);
  }, [events, traveling, sound]);
  useEffect(() => () => clearTimeout(clearTimer.current), []);
  if (traveling) return null;
  const thirsty = needsProvision(player, 'water');
  const hungry = needsProvision(player, 'food');
  const drank = recent.filter(event => event.good === 'water').length;
  const ate = recent.filter(event => event.good === 'food').length;
  if (!drank && !ate && !thirsty && !hungry) return null;
  return <aside className="survival-notices" role="status" aria-live="polite">
    {!!drank && <div>Drank water{drank>1?` ×${drank}`:''}.</div>}
    {thirsty && <div className="survival-warning">Thirsty — no water left.</div>}
    {!!ate && <div>Ate a ration{ate>1?` ×${ate}`:''}.</div>}
    {hungry && <div className="survival-warning">Hungry — no rations left.</div>}
  </aside>;
}
