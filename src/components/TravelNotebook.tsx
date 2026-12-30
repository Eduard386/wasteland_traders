import DeliveryNote from './DeliveryNote';
import { useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { Player, World } from '../lib/types';
import { cityName } from '../lib/newsText';
import { notebookItems, notebookPages, type NotebookItem } from '../lib/notebook';
import { isNotebookWriting, notebookTimeline, revealedNotes, scheduleNotebookNote, PAYMENT_RECEIVED } from '../lib/notebookTimeline';
import { dayLabel } from '../lib/reportDates';
import { SETTLEMENTS } from '../lib/ambience';
import { AmbienceContext } from '../context/ambience';
import { useWritingSound } from '../hooks/useWritingSound';
import { useIncomingAudio } from '../hooks/useIncomingAudio';
import { useRadioPlayback, type RadioPlayback } from '../hooks/useRadioPlayback';

interface NotebookProps {
  world: World;
  hidden?: boolean;
  pausedAt?: number | null;
  player: Player;
  arrivals?: Record<number, number>;
  receptionPaused?: boolean;
  radioBlocked?: boolean;
  contractsLocked?: boolean;
  acceptanceLocked?: boolean;
  pageIndex?: number;
  onBack?: () => void;
  onNext?: () => void;
  footerControl?: ReactNode;
}

const BARS = [3, 9, 6, 17, 11, 23, 8, 14, 21, 7, 19, 12, 24, 8, 16, 5, 11, 3];

function RadioNote({ item, radio }: { item: NotebookItem; radio: RadioPlayback }) {
  const playing = radio.active === item.key;
  const failed = radio.failed === item.key;
  const label = !radio.available ? 'Radio recording unavailable' : playing ? 'Stop radio recording' : failed ? 'Retry radio recording' : 'Play radio recording';
  return (
    <li className="journal-note journal-radio">
      <div className="radio-track">
        <button className={`radio-play${failed ? ' radio-failed' : ''}`} type="button" disabled={!radio.canPlay}
          aria-label={label} title={label} onClick={() => radio.toggle(item.key, item.text)}>
          {failed ? <span className="radio-retry-symbol" aria-hidden="true">↻</span>
            : <span aria-hidden="true" className={playing ? 'radio-stop-symbol' : 'radio-play-symbol'} />}
          <span className={`radio-wave${playing ? ' is-playing' : ''}`} aria-hidden="true">
            {BARS.map((height, i) => <i key={i} style={{ height, animationDelay: `${i * -73}ms` }} />)}
          </span>
        </button>
      </div>
    </li>
  );
}

export default function TravelNotebook({ hidden=false, pausedAt=null, world, player, arrivals, receptionPaused = false, radioBlocked = false, contractsLocked = false, acceptanceLocked = contractsLocked, pageIndex = 0, onBack, onNext, footerControl }: NotebookProps) {
  const pages = useMemo(() => notebookPages(world, player), [world, player]);
  const index = Math.max(0, Math.min(pageIndex, pages.length - 1));
  const page = pages[index];
  const landmark = page.cityId ? SETTLEMENTS[page.cityId]?.landmark : undefined;
  const entries = useRef<HTMLElement>(null);
  const followLatest = useRef(true);
  const items = useMemo(() => notebookItems(world, page.entries, page.cityId), [world, page]);
  // Historical pages are available in full, even if the player left before
  // the last note finished writing. Only today has a live reception clock.
  const timeline = useMemo(() => receptionPaused ? [] : notebookTimeline(items, index === 0 ? (arrivals?.[page.day] ?? -Infinity) + (page.day===0&&items.some(item=>item.kind==='delivery'&&item.prewritten&&item.delivery.offer.id===world.opening?.offerId)?4000:0) : -Infinity), [items, arrivals, page.day, index, receptionPaused, world.opening]);
  const [clock, setNow] = useState(Date.now);
  const now = pausedAt ?? clock;
  // A successful delivery is an immediate annotation, not an incoming news
  // item. Only the page on which the player checked Deliver animates it.
  const [payment, setPayment] = useState<{ key: string; day: number; startsAt: number } | null>(null);
  const paymentTimeline = useMemo(() => payment?.day === page.day
    ? [scheduleNotebookNote({ key: payment.key, kind: 'text', text: PAYMENT_RECEIVED }, payment.startsAt)]
    : [], [payment, page.day]);
  const lastEnd = Math.max(timeline.at(-1)?.endsAt ?? -Infinity, paymentTimeline[0]?.endsAt ?? -Infinity);
  const revealed = revealedNotes(timeline, now);
  const radio = useRadioPlayback(page.day, radioBlocked);
  const sound = useContext(AmbienceContext);
  const receiving = !hidden && index===0 && !radioBlocked && !receptionPaused;
  useIncomingAudio(timeline, now, sound.enabled, receiving, receiving,
    () => sound.playEffect('radio-arrival'));
  const foreground = !!radio.active || (receiving && timeline.some(note =>
    note.speechAt!==undefined && now>=note.speechAt && now<(note.speechEndsAt??note.startsAt-2000)));
  const setForegroundVoice=sound.setForegroundVoice;
  useEffect(()=>{
    if(hidden)return;
    setForegroundVoice(sound.enabled && foreground);
    return ()=>setForegroundVoice(false);
  },[sound.enabled,foreground,setForegroundVoice,hidden]);
  const paymentText = revealedNotes(paymentTimeline, now)[0]?.text ?? '';
  const paymentVisible = payment?.day === page.day && revealed.some(item => item.key === payment.key && item.kind === 'delivery' && item.delivery.resolution?.kind === 'delivered');
  // One pencil recording serves both channels, so a receipt and incoming
  // news never play two copies of the same sound. The recipient voice has
  // its own effect channel and can play simultaneously.
  const paymentWriting = paymentVisible && isNotebookWriting(paymentTimeline, now);
  const writingActive = sound.enabled && !radioBlocked &&
    (paymentWriting || (!radio.active && index === 0 && isNotebookWriting(timeline, now)));
  const writingAudio = useWritingSound(writingActive);
  const setNotebookWriting = sound.setNotebookWriting;
  useEffect(()=>{
    if(hidden)return;
    setNotebookWriting(writingActive);
    return ()=>setNotebookWriting(false);
  },[writingActive,setNotebookWriting,hidden]);
  const onDelivered = (key: string) => {
    const startsAt = Date.now();
    setPayment({ key, day: page.day, startsAt });
    setNow(startsAt);
    sound.playEffect(key===`delivery:${world.opening?.offerId}`?'home-relief-delivered':'contract-delivered');
  };

  useEffect(() => {
    if(pausedAt!==null)return;
    const update = () => setNow(Date.now());
    update();
    if (lastEnd <= Date.now()) return;
    const timer = window.setInterval(() => {
      update();
      if (Date.now() >= lastEnd) window.clearInterval(timer);
    }, 36);
    return () => window.clearInterval(timer);
  }, [lastEnd, page.day, pausedAt]);

  useEffect(() => {
    const sheet = entries.current;
    if (!sheet) return;
    sheet.scrollTo({ top: 0 });
    followLatest.current = sheet.scrollHeight - sheet.clientHeight <= 12;
  }, [index, page.day]);

  const latest = revealed.at(-1);
  useEffect(() => {
    const sheet = entries.current;
    if (index === 0 && followLatest.current && sheet) sheet.scrollTop = sheet.scrollHeight;
  }, [index, latest?.key, latest?.text, paymentText]);

  return (
    <div className="journal-layout" hidden={hidden} id="notes-sheet" role="tabpanel" aria-labelledby="notes-tab">
      {writingAudio}
      <section ref={entries} className="field-entries" tabIndex={0} aria-label="Journey entries"
        onScroll={event => {
          const sheet = event.currentTarget;
          followLatest.current = sheet.scrollHeight - sheet.clientHeight - sheet.scrollTop <= 12;
        }}>
        <div className="journal-sheet">
          <article key={page.day} className="journal-day" aria-label={`${dayLabel(page.day)}${page.cityId ? `. ${cityName(world, page.cityId)}` : ''}`}>
            <h3 className="journal-day-heading">{dayLabel(page.day)}.{page.cityId && <> <strong>{cityName(world, page.cityId)}</strong>.</>}</h3>
            {landmark && <p className="journal-landmark">{landmark}</p>}
            <ul className="journal-notes" key={page.day}>
              {revealed.map(item => item.kind === 'radio'
                ? <RadioNote key={item.key} item={item} radio={radio} />
                : item.kind === 'delivery'
                  ? <DeliveryNote key={item.key} item={item} world={world} player={player} locked={contractsLocked} acceptanceLocked={acceptanceLocked} onDelivered={onDelivered}
                    paymentText={paymentVisible && payment?.key === item.key ? paymentText : PAYMENT_RECEIVED} />
                  : <li className={`journal-note${item.regional?' regional-alert':''}`} key={item.key}>{item.text}
                    {item.regional?.recording&&item.text===item.regional.fullText&&<button type="button" className="regional-replay" disabled={!radio.canPlay}
                      aria-label={radio.active===item.key?'Stop regional report':'Replay regional report'}
                      onClick={()=>radio.toggle(item.key,item.regional!.fullText)}>{radio.active===item.key?'■':'▶'}</button>}
                  </li>)}
            </ul>
          </article>
        </div>
      </section>
      <nav className="journal-navigation" aria-label="Journal pages">
        {index < pages.length - 1 && <button type="button" className="journal-back" aria-label="Back" onClick={onBack}><span aria-hidden="true">↑</span></button>}
        {footerControl}
        {index > 0 && <button type="button" className="journal-next" aria-label="Next" onClick={onNext}><span aria-hidden="true">↓</span></button>}
      </nav>
    </div>
  );
}
