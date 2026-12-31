import {useEffect,useRef,useState} from 'react';
import {createPortal} from 'react-dom';
import {GOODS} from '../lib/types';

export default function RouteAnnotationMenu({anchor,notes,onToggle,onClose}:{anchor:DOMRect;notes:readonly string[];onToggle:(note:string)=>void;onClose:()=>void}){
  const [category,setCategory]=useState('');
  const ref=useRef<HTMLDivElement>(null);
  useEffect(()=>{
    const outside=(e:PointerEvent)=>{if(e.target instanceof Node&&!ref.current?.contains(e.target))onClose();};
    const escape=(e:KeyboardEvent)=>{if(e.key==='Escape')onClose();};
    window.addEventListener('pointerdown',outside);window.addEventListener('keydown',escape);window.addEventListener('resize',onClose);
    return ()=>{window.removeEventListener('pointerdown',outside);window.removeEventListener('keydown',escape);window.removeEventListener('resize',onClose);};
  },[onClose]);
  const option=(note:string)=><button key={note} type="button" aria-pressed={notes.includes(note)} onClick={()=>onToggle(note)}><span>{category?note.slice(category.length+2):note}</span><span aria-hidden="true">{notes.includes(note)?'✓':''}</span></button>;
  return createPortal(<div ref={ref} className="road-note-menu route-annotation-menu" role="dialog" aria-label="Add route note" style={{left:Math.max(8,Math.min(anchor.left,window.innerWidth-222)),top:Math.max(8,Math.min(anchor.bottom+5,window.innerHeight-310))}}>
    {category?<><button type="button" onClick={()=>setCategory('')}>← {category}</button>{Object.values(GOODS).map(g=>option(`${category}: ${g}`))}</>:<>
      {option('Patrol')}{option('Bandits')}
      {['Caravan','Shortage','Surplus'].map(c=><button type="button" key={c} onClick={()=>setCategory(c)}><span>{c}</span><span aria-hidden="true">›</span></button>)}
      {option('Dust storm')}
    </>}
  </div>,document.body);
}
