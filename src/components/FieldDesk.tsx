import { useContext, useEffect, useRef, useState } from 'react';
import { useGameStore } from '../state/store';
import { unreadReports } from '../lib/radio';
import TravelNotebook from './TravelNotebook';
import { AmbienceContext } from '../context/ambience';
import './FieldDesk.css';

export default function FieldDesk({ inCity }: { inCity: boolean }) {
  const { world, player, interceptRadio } = useGameStore();
  const [open, setOpen] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const entries = useRef<HTMLElement>(null);
  const pending = unreadReports(world, player).length;
  const sound = useContext(AmbienceContext);

  useEffect(() => {
    const el = dialog.current;
    if (open && el && !el.open) el.showModal();
    if (!open && el?.open) el.close();
  }, [open]);

  useEffect(() => {
    if (open) entries.current?.scrollTo({ top: 0 });
  }, [open]);

  const openRadio = () => {
    if (inCity) interceptRadio();
    setOpen(true);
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
      <button type="button" className="field-btn journal-btn" aria-haspopup="dialog" onClick={() => setOpen(true)}>Journal</button>
    </div>
    <dialog ref={dialog} className="field-dialog journal-dialog" aria-label="Travel log"
      onClose={() => setOpen(false)} onCancel={() => setOpen(false)}
      onClick={e => { if (e.target === e.currentTarget) setOpen(false); }}>
      <div className="field-dialog-body">
        <header className="field-dialog-header">
          <h2>Travel log</h2>
          <button type="button" className="field-close" autoFocus onClick={() => setOpen(false)} aria-label="Close journal">×</button>
        </header>
        <section ref={entries} className="field-entries" tabIndex={0} aria-label="Journey entries">
          <TravelNotebook world={world} player={player}/>
        </section>
      </div>
    </dialog>
  </>;
}
