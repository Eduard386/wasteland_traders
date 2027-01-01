import Signal from './Signal';
import {airwaves} from '../lib/airwaves';
import DeliveryNote from './DeliveryNote';
import Influence from './FactionInfluence';
import { useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { Player, World } from '../lib/types';
import { cityName } from '../lib/newsText';
import { notebookItems, notebookPages, type NotebookItem } from '../lib/notebook';
import { isNotebookWriting, notebookTimeline, revealedNotes } from '../lib/notebookTimeline';
import { dayLabel } from '../lib/reportDates';
import { SETTLEMENTS } from '../lib/ambience';
import { AmbienceContext } from '../context/ambience';
import { useWritingSound } from '../hooks/useWritingSound';
import { useIncomingAudio } from '../hooks/useIncomingAudio';
import { useRadioPlayback, type RadioPlayback } from '../hooks/useRadioPlayback';

interface NotebookProps {
  world: World;
  journal?:boolean; hidden?: boolean;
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
  const label = !radio.available ? 'Radio recording unavailable' : playing ? 'Restart radio recording' : failed ? 'Retry radio recording' : 'Play radio recording';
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

export default function TravelNotebook({ journal=false, hidden=false, pausedAt=null, world, player, arrivals, receptionPaused = false, radioBlocked = false, contractsLocked = false, acceptanceLocked = contractsLocked, pageIndex = 0, onBack, onNext, footerControl }: NotebookProps) {
  const pages = useMemo(() => notebookPages(world, player), [world, player]);
  const index = Math.max(0, Math.min(pageIndex, pages.length - 1));
  const page = pages[index];
  const landmark = page.cityId ? SETTLEMENTS[page.cityId]?.landmark : undefined;
  const entries = useRef<HTMLElement>(null);
  const followLatest = useRef(true);
  const visit=player.visits?.[page.day];
  const timeline=useMemo(()=>{
    if(receptionPaused)return [];
    const items=notebookItems(world,page.entries,page.cityId);
    if(journal)return notebookTimeline(items.filter(i=>i.kind==='delivery'||i.kind==='text'&&!i.speech),-Infinity);

    const common:ReturnType<typeof notebookTimeline>=[];
    const broadcasts=!player.market&&index===0?airwaves(world,player,items,arrivals?.[page.day]??-Infinity):[];
    if(visit===undefined)return [...common,...broadcasts];
    const market=items.filter(i=>i.kind==='text'&&i.speech&&!i.speech.parts[0].startsWith('destination-'));
    if(player.flight?.day===page.day&&player.flight.receipt)
      common.push(...notebookTimeline([{key:'unloaded',kind:'text',text:player.flight.receipt}],-Infinity));
    const rumors=notebookTimeline(market,visit);
    if(index===0&&player.market)return [...common,...rumors];
    return [...common,...notebookTimeline(rumors.filter(n=>n.startsAt<=visit+(player.marketTime?.[page.day]??0)),-Infinity),...broadcasts];
  },[world,page,visit,journal,player,index,receptionPaused,arrivals]);
  const [clock, setNow] = useState(Date.now);
  const now = pausedAt ?? Math.max(clock, Date.now());
  const lastEnd = timeline.at(-1)?.endsAt ?? -Infinity;
  const revealed = revealedNotes(timeline, now);
  const sound = useContext(AmbienceContext);
  const radio = useRadioPlayback(page.day, radioBlocked || !!player.market || !sound.enabled);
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
  const writingActive = sound.enabled && !radioBlocked &&
    (!radio.active && index === 0 && isNotebookWriting(timeline, now));
  const writingAudio = useWritingSound(writingActive);
  const setNotebookWriting = sound.setNotebookWriting;
  useEffect(()=>{
    if(hidden)return;
    setNotebookWriting(writingActive);
    return ()=>setNotebookWriting(false);
  },[writingActive,setNotebookWriting,hidden]);
  const onDelivered = () => {
    sound.playEffect('map-pencil');
    sound.playEffect('contract-delivered');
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
    if (latest && timeline.some(n=>n.key===latest.key&&Number.isFinite(n.startsAt)&&now-n.startsAt<2000) && index === 0 && followLatest.current && sheet) sheet.scrollTop = sheet.scrollHeight;
  }, [index, latest, timeline,now]);

  return (
    <div className="journal-layout" hidden={hidden} id="notes-sheet" role="tabpanel" aria-labelledby={journal?"journal-tab":"notes-tab"}>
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
            {index===0&&page.cityId&&<Influence world={world} cityId={page.cityId}/>}

            {index===0&&journal&&player.signalDay!==undefined&&<Signal/>}
            <ul className="journal-notes" key={page.day}>
              {revealed.map(item => item.kind === 'radio'
                ? <RadioNote key={item.key} item={item} radio={radio} />
                : item.kind === 'delivery'
                  ? <DeliveryNote key={item.key} item={item} world={world} player={player} locked={contractsLocked} acceptanceLocked={acceptanceLocked} onDelivered={onDelivered} />
                  : <li className="journal-note" key={item.key}>{item.text}</li>)}
            </ul>
          </article>
        </div>
      </section>
      {(pages.length>1||footerControl)&&<nav className="journal-navigation" aria-label="Journal pages">
        {index < pages.length - 1 && <button type="button" className="journal-back" aria-label="Back" onClick={onBack}><span aria-hidden="true">↑</span></button>}
        {footerControl}
        {index > 0 && <button type="button" className="journal-next" aria-label="Next" onClick={onNext}><span aria-hidden="true">↓</span></button>}
      </nav>}
    </div>
  );
}
