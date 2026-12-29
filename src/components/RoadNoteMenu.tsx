import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { MAP_NOTE_KINDS, type MapNoteKind } from '../lib/mapNotes';
import { GOODS, type GoodId, type RoadServiceKind, type Inventory } from '../lib/types';
import { ROAD_SERVICES, ROAD_SERVICE_KINDS, roadServicePayment } from '../lib/roadServices';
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
  serviceQuotes: Record<RoadServiceKind,{cost:Inventory;reason?:string}>;
  serviceStatus?: string;
  onFund: (kind: RoadServiceKind) => boolean;
}
export default function RoadNoteMenu({ label, x, y, kinds, caravanCargo, erasingKinds, writingKinds, onToggle, onClose, serviceQuotes, serviceStatus, onFund }: Props) {
  const [chooseCargo,setChooseCargo]=useState(false);
  const [servicesOpen,setServicesOpen]=useState(false);
  const [selectedService,setSelectedService]=useState<RoadServiceKind|null>(null);
  const [paid,setPaid]=useState(false);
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
  useEffect(()=>{ref.current?.querySelector('button')?.focus({preventScroll:true});},[chooseCargo,servicesOpen,selectedService,paid]);
  const left=Math.max(8,Math.min(x+8,window.innerWidth-(servicesOpen?285:205)));
  const top=Math.max(8,Math.min(y+8,window.innerHeight-(servicesOpen?450:chooseCargo?310:235)));
  return createPortal(
    <div ref={ref} className={`road-note-menu${servicesOpen?' service-menu':''}`} role="dialog" aria-label={`Notes for ${label}`} style={{left,top}}>
      <p>{label}</p>
      {servicesOpen ? paid ? <>
        <p role="status">Paid. Work starts tomorrow.</p>
        <button type="button" onClick={onClose}>Close</button>
      </> : selectedService ? <>
        <button type="button" onClick={()=>setSelectedService(null)}>← Road services</button>
        <strong className="road-service-title">{ROAD_SERVICES[selectedService].label}</strong>
        <p>{ROAD_SERVICES[selectedService].description}</p>
        <p>Payment: {roadServicePayment(serviceQuotes[selectedService].cost)}. Non-refundable.</p>
        {serviceQuotes[selectedService].reason&&<p role="status">{serviceQuotes[selectedService].reason}</p>}
        <button type="button" className="road-service-confirm" disabled={!!serviceQuotes[selectedService].reason} onClick={()=>{if(onFund(selectedService))setPaid(true);}}>Confirm payment</button>
      </> : <>
        <button type="button" onClick={()=>setServicesOpen(false)}>← Pencil notes</button>
        {serviceStatus&&<p role="status">{serviceStatus}</p>}
        {ROAD_SERVICE_KINDS.map(kind=><button type="button" className="road-service-item" key={kind} disabled={!!serviceQuotes[kind].reason} onClick={()=>setSelectedService(kind)}>
          <span>{ROAD_SERVICES[kind].label}<small>{roadServicePayment(serviceQuotes[kind].cost)}</small>{serviceQuotes[kind].reason&&<small>{serviceQuotes[kind].reason}</small>}</span>
        </button>)}
      </> : chooseCargo?<><button type="button" onClick={()=>setChooseCargo(false)}>← Caravan</button>
        {Object.entries(GOODS).map(([good,name])=><button key={good} type="button" onClick={()=>onToggle('caravan',good as GoodId)}>{name}</button>)}
        <button type="button" onClick={()=>onToggle('caravan')}>Unknown cargo</button></>:<>{MAP_NOTE_KINDS.map(kind=><button key={kind} type="button" aria-pressed={kinds.includes(kind)} disabled={erasingKinds.includes(kind) || writingKinds.includes(kind)} onClick={()=>kind==='caravan'&&!kinds.includes(kind)?setChooseCargo(true):onToggle(kind)}>
        <span>{kind==='caravan'&&caravanCargo?`Caravan · ${GOODS[caravanCargo]}`:NOTE_LABELS[kind]}</span><span aria-hidden="true">{kinds.includes(kind)?'✓':''}</span>
      </button>)}<button className="road-service-entry" type="button" onClick={()=>setServicesOpen(true)}>Road services <span aria-hidden="true">›</span></button></>}
    </div>,document.body);
}
