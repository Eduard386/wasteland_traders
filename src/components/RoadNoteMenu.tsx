import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { MAP_NOTE_KINDS, type MapNoteKind } from '../lib/mapNotes';
import { GOODS, type GoodId } from '../lib/types';
import { NOTE_LABELS } from '../lib/pencilMapNotes';

interface Props {
  label: string;
  x: number;
  y: number;
  kinds: readonly MapNoteKind[];
  caravanCargo?: GoodId;
  erasingKinds: readonly MapNoteKind[];
  writingKinds: readonly MapNoteKind[];
  onToggle: (kind: MapNoteKind, cargo?: GoodId) => void;
  onClose: () => void;
}
export default function RoadNoteMenu({ label, x, y, kinds, caravanCargo, erasingKinds, writingKinds, onToggle, onClose }: Props) {
  const [chooseCargo,setChooseCargo]=useState(false);
  const ref=useRef<HTMLDivElement>(null);
  useEffect(() => {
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
  useEffect(()=>{ref.current?.querySelector('button')?.focus({preventScroll:true});},[chooseCargo]);
  const left=Math.max(8,Math.min(x+8,window.innerWidth-205));
  const top=Math.max(8,Math.min(y+8,window.innerHeight-(chooseCargo?310:195)));
  return createPortal(
    <div ref={ref} className="road-note-menu" role="dialog" aria-label={`Notes for ${label}`} style={{left,top}}>
      <p>{label}</p>
      {chooseCargo?<><button type="button" onClick={()=>setChooseCargo(false)}>← Caravan</button>
        {Object.entries(GOODS).map(([good,name])=><button key={good} type="button" onClick={()=>onToggle('caravan',good as GoodId)}>{name}</button>)}
        <button type="button" onClick={()=>onToggle('caravan')}>Unknown cargo</button></>:MAP_NOTE_KINDS.map(kind=><button key={kind} type="button" aria-pressed={kinds.includes(kind)} disabled={erasingKinds.includes(kind) || writingKinds.includes(kind)} onClick={()=>kind==='caravan'&&!kinds.includes(kind)?setChooseCargo(true):onToggle(kind)}>
        <span>{kind==='caravan'&&caravanCargo?`Caravan · ${GOODS[caravanCargo]}`:NOTE_LABELS[kind]}</span><span aria-hidden="true">{kinds.includes(kind)?'✓':''}</span>
      </button>)}
    </div>,document.body);
}
