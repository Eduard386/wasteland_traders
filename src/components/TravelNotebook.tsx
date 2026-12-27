import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { Player, World } from '../lib/types';
import { cityName } from '../lib/newsText';
import { notebookItems, notebookPages, type NotebookItem } from '../lib/notebook';
import { notebookTimeline, revealedNotes } from '../lib/notebookTimeline';
import { dayLabel } from '../lib/reportDates';
import { radioDateLabel } from '../lib/radioVoice';
import { SETTLEMENTS } from '../lib/ambience';
import { useRadioPlayback, type RadioPlayback } from '../hooks/useRadioPlayback';

interface NotebookProps {
  world: World;
  player: Player;
  arrivals?: Record<number, number>;
  radioEnabled?: boolean;
  radioBlocked?: boolean;
  pageIndex?: number;
  onBack?: () => void;
  onNext?: () => void;
  footerControl?: ReactNode;
}

const BARS = [3, 9, 6, 17, 11, 23, 8, 14, 21, 7, 19, 12, 24, 8, 16, 5, 11, 3];

function RadioNote({ item, radio }: { item: NotebookItem; radio: RadioPlayback }) {
  const [transcript, setTranscript] = useState(false);
  const playing = radio.active === item.key;
  const showText = !radio.available || radio.failed === item.key || transcript;
  return (
    <li className="journal-note journal-radio">
      <span aria-hidden="true">—</span>
      <div>
        {radioDateLabel(item.text) && <span className="radio-date">{radioDateLabel(item.text)}</span>}
        <div className="radio-track">
          <button className="radio-play" type="button" disabled={!radio.canPlay}
            aria-label={playing ? 'Stop radio recording' : 'Play radio recording'}
            onClick={() => radio.toggle(item.key, item.text)}>
            <span aria-hidden="true" className={playing ? 'radio-stop-symbol' : 'radio-play-symbol'} />
            <span className={`radio-wave${playing ? ' is-playing' : ''}`} aria-hidden="true">
              {BARS.map((height, i) => <i key={i} style={{ height, animationDelay: `${i * -73}ms` }} />)}
            </span>
          </button>
          {radio.available && radio.failed !== item.key && <button className="radio-transcript" type="button"
            aria-expanded={showText} onClick={() => setTranscript(value => !value)}>Text</button>}
        </div>
        {showText && <p className="radio-message">{item.text}</p>}
      </div>
    </li>
  );
}

export default function TravelNotebook({ world, player, arrivals, radioEnabled = false, radioBlocked = false, pageIndex = 0, onBack, onNext, footerControl }: NotebookProps) {
  const pages = useMemo(() => notebookPages(world, player), [world, player]);
  const index = Math.max(0, Math.min(pageIndex, pages.length - 1));
  const page = pages[index];
  const landmark = page.cityId ? SETTLEMENTS[page.cityId]?.landmark : undefined;
  const entries = useRef<HTMLElement>(null);
  const followLatest = useRef(true);
  const items = useMemo(() => notebookItems(world, page.entries, page.cityId), [world, page]);
  const timeline = useMemo(() => notebookTimeline(items, arrivals?.[page.day] ?? -Infinity), [items, arrivals, page.day]);
  const lastEnd = timeline.at(-1)?.endsAt ?? -Infinity;
  const [now, setNow] = useState(Date.now);
  const revealed = revealedNotes(timeline, now);
  const radio = useRadioPlayback(radioEnabled, page.day, radioBlocked);

  useEffect(() => {
    const update = () => setNow(Date.now());
    update();
    if (lastEnd <= Date.now()) return;
    const timer = window.setInterval(() => {
      update();
      if (Date.now() >= lastEnd) window.clearInterval(timer);
    }, 36);
    return () => window.clearInterval(timer);
  }, [lastEnd, page.day]);

  useEffect(() => {
    const sheet = entries.current;
    if (!sheet) return;
    sheet.scrollTo({ top: 0 });
    followLatest.current = sheet.scrollHeight - sheet.clientHeight <= 12;
  }, [index]);

  const latest = revealed.at(-1);
  useEffect(() => {
    const sheet = entries.current;
    if (index === 0 && followLatest.current && sheet) sheet.scrollTop = sheet.scrollHeight;
  }, [index, latest?.key, latest?.text]);

  return (
    <div className="journal-layout">
      <section ref={entries} className="field-entries" tabIndex={0} aria-label="Journey entries"
        onScroll={event => {
          const sheet = event.currentTarget;
          followLatest.current = sheet.scrollHeight - sheet.clientHeight - sheet.scrollTop <= 12;
        }}>
        <div className="journal-sheet">
          <article className="journal-day" aria-label={`${dayLabel(page.day)}${page.cityId ? `. ${cityName(world, page.cityId)}` : ''}`}>
            <h3 className="journal-day-heading">{dayLabel(page.day)}.{page.cityId && <> <strong>{cityName(world, page.cityId)}</strong>.</>}</h3>
            {landmark && <p className="journal-landmark">{landmark}</p>}
            <ul className="journal-notes" key={page.day}>
              {revealed.map(item => item.kind === 'radio'
                ? <RadioNote key={item.key} item={item} radio={radio} />
                : <li className="journal-note" key={item.key}><span aria-hidden="true">—</span><span>{item.text}</span></li>)}
            </ul>
          </article>
        </div>
      </section>
      <nav className="journal-navigation" aria-label="Journal pages">
        {index < pages.length - 1 && <button type="button" className="journal-back" aria-label="Back" onClick={onBack}><span aria-hidden="true">←</span></button>}
        {footerControl}
        {index > 0 && <button type="button" className="journal-next" aria-label="Next" onClick={onNext}><span aria-hidden="true">→</span></button>}
      </nav>
    </div>
  );
}
