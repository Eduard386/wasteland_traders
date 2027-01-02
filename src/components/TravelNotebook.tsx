import Signal from './Signal';
import {useGameStore} from '../state/store';
import {feed,arrivalNotes,newestFirst} from '../lib/feed';
import DeliveryNote from './DeliveryNote';
import Influence from './FactionInfluence';
import { useContext, useEffect, useMemo, useRef, useState } from 'react';
import type { Player, World } from '../lib/types';
import { cityName } from '../lib/newsText';
import { notebookItems, notebookPages, type NotebookItem } from '../lib/notebook';
import { isNotebookWriting, revealedNotes } from '../lib/notebookTimeline';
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
          aria-label={label} title={label} onClick={() => {
            radio.toggle(item.key,item.text);
            if(item.text==='flight17')useGameStore.getState().investigate('listen');
          }}>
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

export default function TravelNotebook({ journal=false, hidden=false, pausedAt=null, world, player, arrivals, receptionPaused = false, radioBlocked = false, contractsLocked = false, acceptanceLocked = contractsLocked }: NotebookProps) {
  const pages = useMemo(() => notebookPages(world, player), [world, player]);
  const page=pages[0];
  const landmark = page.cityId ? SETTLEMENTS[page.cityId]?.landmark : undefined;
  const entries = useRef<HTMLElement>(null);

  const timeline=useMemo(()=>{
    if(receptionPaused||journal)return [];
    const items=notebookItems(world,page.entries,page.cityId);
    return feed(world,player,arrivals?.[page.day]??-Infinity,items);
  },[world,page,journal,player,receptionPaused,arrivals]);
  const [clock, setNow] = useState(Date.now);
  const now = pausedAt ?? Math.max(clock, Date.now());
  const lastEnd = Math.max(-Infinity,...timeline.map(n=>n.endsAt));
  const revealed = revealedNotes(timeline, now);
  const sound = useContext(AmbienceContext);
  const radio = useRadioPlayback(page.day, radioBlocked || !sound.enabled);
  const receiving = !hidden && !journal && !radioBlocked && !receptionPaused;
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
    (!radio.active && !journal && isNotebookWriting(timeline, now));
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

  useEffect(()=>{
    entries.current?.scrollTo({top:0});
  },[page.day]);

  const archive=player.history??[];
  const [limit,extend]=useState(12);
  const end=useRef<HTMLDivElement>(null);
  useEffect(()=>{
    const marker=end.current;
    if(!marker||limit>=archive.length||typeof IntersectionObserver==='undefined')return;
    const observer=new IntersectionObserver(([entry])=>{
      if(entry.isIntersecting)extend(n=>n+12);
    },{root:entries.current,rootMargin:'300px'});
    observer.observe(marker);
    return ()=>observer.disconnect();
  },[limit,archive.length,journal]);
  return (
    <div className="journal-layout" hidden={hidden} id="notes-sheet" role="tabpanel" aria-labelledby={journal?"journal-tab":"notes-tab"}>
      {writingAudio}
      <section ref={entries} className="field-entries" tabIndex={0} aria-label="Journey entries">
        <div className="journal-sheet">
          {journal?<>
            {player.signalDay!==undefined&&<Signal>
              <ul className="journal-notes">
                <RadioNote item={{kind:'radio',key:'flight17',text:'flight17'}} radio={radio} />
              </ul>
            </Signal>}
            <ul className="journal-notes">
              {player.journal?.filter(e=>e.day<=page.day&&(e.kind==='wait'||e.kind==='contract')).reverse().map((e,i)=>
                <li className="journal-note" key={i}><b>{dayLabel(e.day)} · {cityName(world,e.cityId??player.cityId)}</b><br/>{e.detail}</li>)}
            </ul>
          </>:<>
            <article key={page.day} className="journal-day">
              <h3 className="journal-day-heading">{dayLabel(page.day)}. <strong>{cityName(world,player.cityId)}</strong>.</h3>
              {landmark&&<p className="journal-landmark">{landmark}</p>}
              <Influence world={world} cityId={player.cityId}/>
              <ul className="journal-notes">
                {newestFirst([...arrivalNotes(world,player),...revealed]).map(item=>item.kind==='radio'
                  ? <RadioNote key={item.key} item={item} radio={radio} />
                  : item.kind==='delivery'
                    ? <DeliveryNote key={item.key} item={item} world={world} player={player} locked={contractsLocked} acceptanceLocked={acceptanceLocked} onDelivered={onDelivered} />
                    : <li className="journal-note" key={item.key}>{item.text}</li>)}
              </ul>
            </article>
            {archive.slice(0,limit).map(group=>group.day<page.day&&<article className="journal-day past-day" key={group.day}>
              <h3 className="journal-day-heading">{dayLabel(group.day)} · {cityName(world,group.cityId)}</h3>
              <ul className="journal-notes">{group.entries.map((entry,i)=>entry.kind==='radio'
                ? <RadioNote key={i} item={{key:`archive:${group.day}:${i}`,kind:'radio',text:entry.text}} radio={radio}/>
                : <li key={i} className="journal-note">{entry.status==='delivered'?<s>{entry.text}</s>:entry.text}
                  {entry.status&&<small> · {entry.status}</small>}</li>)}</ul>
            </article>)}
            <div ref={end}/>
          </>}
        </div>
      </section>
    </div>
  );
}
