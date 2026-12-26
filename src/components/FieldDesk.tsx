import { useContext, useEffect, useRef, useState } from 'react';
import { useGameStore } from '../state/store';
import { reportDescription, unreadReports } from '../lib/radio';
import { freshMarketRumor } from '../lib/marketRumors';
import { journalDays } from '../lib/journal';
import { observationDate } from '../lib/reportDates';
import { AmbienceContext } from '../context/ambience';
import './FieldDesk.css';

type Tab = 'journal' | 'radio';

export default function FieldDesk({ inCity }: { inCity: boolean }) {
  const { world, player, interceptRadio } = useGameStore();
  const [tab, setTab] = useState<Tab>('journal');
  const [open, setOpen] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const entries = useRef<HTMLElement>(null);
  const days = journalDays(player.journal ?? []);
  const pending = unreadReports(world, player).length;
  const sound = useContext(AmbienceContext);

  useEffect(() => {
    const el = dialog.current;
    if (open && el && !el.open) el.showModal();
    if (!open && el?.open) el.close();
  }, [open]);

  useEffect(() => {
    if (open) entries.current?.scrollTo({ top: 0 });
  }, [open, tab]);

  const openJournal = () => { setTab('journal'); setOpen(true); };
  const openRadio = () => {
    if (inCity) interceptRadio();
    setTab('radio'); setOpen(true);
  };

  return <>
    <div className="field-controls">
      {inCity && <button type="button" className={`field-btn radio-btn ${pending ? 'radio-pending' : ''}`}
        aria-label={pending ? `Radio intercept: ${pending} new transmissions` : 'Radio intercept'}
        aria-haspopup="dialog" onClick={openRadio}>
        <span className="radio-light" aria-hidden="true"/> Radio intercept {pending > 0 && <span className="radio-count">{pending}</span>}
      </button>}
      <button type="button" className="field-btn sound-btn" aria-pressed={sound.enabled}
        aria-label="Environmental sound" onClick={sound.toggle} title={sound.error ? "Playback unavailable. Try again." : "Toggle environmental sounds — no music"}>
        {sound.error ? "Sound unavailable" : sound.enabled ? "Sound on" : "Sound off"}
      </button>
      <button type="button" className="field-btn journal-btn" aria-haspopup="dialog" onClick={openJournal}>Journal</button>
    </div>
    <dialog ref={dialog} className={`field-dialog ${tab === 'journal' ? 'journal-dialog' : ''}`} aria-label={tab === 'journal' ? 'Travel journal' : 'Radio intercepts'}
      onClose={() => setOpen(false)} onCancel={() => setOpen(false)}
      onClick={e => { if (e.target === e.currentTarget) setOpen(false); }}>
      <div className="field-dialog-body">
        <header className="field-dialog-header">
          <div>
            <div className="field-kicker">WASTELAND · DAY {world.tick}</div>
            <h2>{tab === 'journal' ? 'Travel journal' : 'Radio intercepts'}</h2>
          </div>
          <button type="button" className="field-close" autoFocus onClick={() => setOpen(false)} aria-label="Close journal or radio">×</button>
        </header>
        <nav className="field-tabs" aria-label="Journal views">
          <button type="button" aria-pressed={tab === 'journal'} onClick={() => setTab('journal')}>Travel log</button>
          <button type="button" aria-pressed={tab === 'radio'} onClick={() => setTab('radio')}>Radio archive</button>
        </nav>
        <section ref={entries} className="field-entries" tabIndex={0} aria-label={tab === 'journal' ? 'Journey entries' : 'Received transmissions'}>
          {tab === 'journal' ? (
            <div className="journal-sheet">
              {days.length ? days.map(({ day, entries }) => (
                <article key={day} className="journal-day" aria-label={`Day ${day}`}>
                  <h3 className="journal-day-heading">Day {day}</h3>
                  <ol className="journal-notes">
                    {entries.map((entry, index) => (
                      <li className="journal-note" key={index}>
                        <strong>{entry.title}.</strong> {entry.detail}
                      </li>
                    ))}
                  </ol>
                </article>
              )) : <p className="journal-empty">No recorded entries yet. Your next trade or journey will be written here.</p>}
            </div>) : <>
            <p className="radio-note">Only this settlement, neighboring settlements and directly connected roads are in radio range. Reports are dated observations, not live tracking. Market reports may be outdated; only recent intercepted trade signals appear on the map.</p>
            {inCity && pending > 0 && <button type="button" className="field-btn radio-pending" onClick={interceptRadio}>Receive {pending} new transmissions</button>}
            {!inCity && pending > 0 && <p className="radio-note">Return to a settlement to receive new transmissions.</p>}
            {(player.reports ?? []).length ? [...(player.reports ?? [])].reverse().map(r => {
              const { title, detail } = reportDescription(world, r);
              return <article key={r.id} className="field-entry radio-entry">
                <div className="entry-date">{r.source === 'inspection' ? 'Road check' : 'Observed'} · {observationDate(world.tick, r.day)}</div>
                <h3>{title}</h3><p>{detail}</p>{r.kind === 'market' && !freshMarketRumor(world.tick, r) && <span className="entry-date">OLD REPORT · CURRENT CONDITIONS UNKNOWN</span>}
              </article>;
            }) : <p className="field-empty">No intercepted reports. Listen for broadcasts in a settlement.</p>}
          </>}
        </section>
      </div>
    </dialog>
  </>;
}
