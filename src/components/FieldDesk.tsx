import { useContext, useEffect, useRef, useState } from 'react';
import { useGameStore } from '../state/store';
import { notebookPages } from '../lib/journal';
import TravelNotebook from './TravelNotebook';
import { AmbienceContext } from '../context/ambience';
import './FieldDesk.css';

export default function FieldDesk() {
  const { world, player } = useGameStore();
  const [open, setOpen] = useState(false);
  const [pageIndex, setPageIndex] = useState(0);
  const dialog = useRef<HTMLDialogElement>(null);
  const sound = useContext(AmbienceContext);

  useEffect(() => {
    const el = dialog.current;
    if (open && el && !el.open) el.showModal();
    if (!open && el?.open) el.close();
  }, [open]);

  const closeJournal = () => {
    if (!open) return;
    sound.playEffect('book-close');
    setOpen(false);
  };
  const turnPage = (delta: number) => {
    const next = pageIndex + delta;
    if (next < 0 || next >= notebookPages(world, player).length) return;
    sound.playEffect('page-turn');
    setPageIndex(next);
  };

  return <>
    <div className="field-controls">
      <button type="button" className="field-btn sound-btn" aria-pressed={sound.enabled}
        aria-label="Game sound" onClick={sound.toggle} title={sound.error ? "Playback unavailable. Try again." : "Toggle environmental and interaction sounds — no music"}>
        {sound.error ? "Sound unavailable" : sound.enabled ? "Sound on" : "Sound off"}
      </button>
      <button type="button" className="field-btn journal-btn" aria-haspopup="dialog" onClick={() => { sound.playEffect("book-open"); setPageIndex(0); setOpen(true); }}>Journal</button>
    </div>
    <dialog ref={dialog} className="field-dialog journal-dialog" aria-label="Travel journal"
      onClose={() => setOpen(false)} onCancel={e => { e.preventDefault(); closeJournal(); }}
      onClick={e => { if (e.target === e.currentTarget) closeJournal(); }}>
      {open && <TravelNotebook world={world} player={player} pageIndex={pageIndex}
        onBack={() => turnPage(1)} onNext={() => turnPage(-1)} onClose={closeJournal}/>}
    </dialog>
  </>;
}
