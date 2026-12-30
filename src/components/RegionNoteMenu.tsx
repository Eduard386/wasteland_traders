import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { regionMenuPosition } from '../lib/regionMenu';
import { REGIONS, REGION_EFFECT_IDS, REGION_EFFECT_LABELS, type RegionEffect, type RegionId } from '../lib/regions';

export default function RegionNoteMenu({ region, anchor, marked, disabled, onToggle, onClose }: {
  region: RegionId; anchor: HTMLButtonElement; marked: RegionEffect[]; disabled: boolean;
  onToggle: (effect: RegionEffect) => void; onClose: () => void;
}) {
  const panel = useRef<HTMLDivElement>(null);
  const [position, setPosition] = useState<{ left: number; top: number } | null>(null);
  useEffect(() => {
    const place = () => {
      const rect = anchor.getBoundingClientRect(), box = panel.current?.getBoundingClientRect();
      if (!box) return;
      setPosition(regionMenuPosition(rect,box,{width:window.innerWidth,height:window.innerHeight}));
    };
    const outside = (event: PointerEvent) => {
      if (event.target instanceof Node && !panel.current?.contains(event.target) && !anchor.contains(event.target)) onClose();
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') { event.preventDefault(); onClose(); anchor.focus({preventScroll:true}); }
    };
    place();
    panel.current?.querySelector('button')?.focus({preventScroll:true});
    window.addEventListener('pointerdown', outside);
    window.addEventListener('keydown', escape);
    window.addEventListener('resize', place);
    window.addEventListener('scroll', place, true);
    return () => {
      window.removeEventListener('pointerdown', outside);
      window.removeEventListener('keydown', escape);
      window.removeEventListener('resize', place);
      window.removeEventListener('scroll', place, true);
    };
  }, [anchor, onClose]);
  return createPortal(
    <div ref={panel} className="region-note-menu" role="dialog" aria-label={`Mark ${REGIONS[region].name}`}
      style={position ?? {left:8, top:8, visibility:'hidden'}}>
      <p>{REGIONS[region].name}</p>
      {REGION_EFFECT_IDS.map(effect => <button key={effect} type="button" aria-pressed={marked.includes(effect)} disabled={disabled} onClick={() => onToggle(effect)}>
        <span>{REGION_EFFECT_LABELS[effect]}</span><span aria-hidden="true">{marked.includes(effect) ? '✓' : ''}</span>
      </button>)}
    </div>, document.body);
}
