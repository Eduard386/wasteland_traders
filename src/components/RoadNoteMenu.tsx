import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { MAP_NOTE_KINDS, type MapNoteKind } from '../lib/mapNotes';
import { NOTE_LABELS } from '../lib/pencilMapNotes';

interface Props {
  label: string;
  x: number;
  y: number;
  kinds: readonly MapNoteKind[];
  erasingKinds: readonly MapNoteKind[];
  writingKinds: readonly MapNoteKind[];
  onToggle: (kind: MapNoteKind) => void;
  onClose: () => void;
}
export default function RoadNoteMenu({ label, x, y, kinds, erasingKinds, writingKinds, onToggle, onClose }: Props) {
  const ref=useRef<HTMLDivElement>(null);
  useEffect(() => {
    ref.current?.querySelector('button')?.focus({preventScroll:true});
    const outside=(event:PointerEvent)=>{
      if(event.target instanceof Node && !ref.current?.contains(event.target))onClose();
    };
    const escape=(event:KeyboardEvent)=>{
      if(event.key==='Escape'){event.preventDefault();onClose();}
    };
    window.addEventListener('pointerdown',outside);
    window.addEventListener('keydown',escape);
    window.addEventListener('resize',onClose);
    return ()=>{
      window.removeEventListener('pointerdown',outside);
      window.removeEventListener('keydown',escape);
      window.removeEventListener('resize',onClose);
    };
  },[onClose]);
  const left=Math.max(8,Math.min(x+8,window.innerWidth-205));
  const top=Math.max(8,Math.min(y+8,window.innerHeight-195));
  return createPortal(
    <div ref={ref} className="road-note-menu" role="dialog" aria-label={`Notes for ${label}`} style={{left,top}}>
      <p>{label}</p>
      {MAP_NOTE_KINDS.map(kind=><button key={kind} type="button" aria-pressed={kinds.includes(kind)} disabled={erasingKinds.includes(kind) || writingKinds.includes(kind)} onClick={()=>onToggle(kind)}>
        <span>{NOTE_LABELS[kind]}</span><span aria-hidden="true">{kinds.includes(kind)?'✓':''}</span>
      </button>)}
    </div>,document.body);
}
