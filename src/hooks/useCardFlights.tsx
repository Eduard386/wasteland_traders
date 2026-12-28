import { useLayoutEffect, useRef, useState, type MouseEvent } from 'react';
import { createPortal } from 'react-dom';
import type { GoodId } from '../lib/types';
import { getGoodCard } from '../utils/assets';

type Pile = 'market' | 'inventory' | 'take' | 'give';
type Flight = { id: number; good: GoodId; to: Pile; x: number; y: number; width: number; height: number; angle: number };

// Draft updates are synchronous; arrivals are only a visual ledger. Each
// movement owns its animation, so repeated clicks never restart an earlier one.
export function useCardFlights() {
  const [flights, setFlights] = useState<Flight[]>([]);
  const sequence = useRef(0);
  const active = useRef(new Map<number, Animation>());
  const scope = useRef<HTMLDivElement>(null);
  const move = (event: MouseEvent<HTMLButtonElement>, good: GoodId, to: Pile, action: () => void) => {
    const source = event.currentTarget.querySelector('.good-card-face');
    if (source && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      const face = source as HTMLElement;
      const box = face.getBoundingClientRect();
      const width = face.offsetWidth, height = face.offsetHeight;
      const angle = parseFloat(getComputedStyle(face).getPropertyValue('--card-angle')) || 0;
      // The bounding rectangle includes the rotation. Preserve the original
      // card dimensions and center instead of stretching the flying image.
      setFlights(previous => [...previous, {id: ++sequence.current, good, to,
        x: box.left + (box.width-width)/2, y: box.top + (box.height-height)/2, width, height, angle}]);
    }
    action();
  };
  const pending = (pile: Pile, good: GoodId) => flights.filter(f => f.to === pile && f.good === good).length;
  const cancel = () => {
    for(const animation of active.current.values()) animation.cancel();
    active.current.clear();
    setFlights([]);
  };
  useLayoutEffect(() => {
    for (const flight of flights) {
      if (active.current.has(flight.id)) continue;
      const image = document.getElementById(`flying-card-${flight.id}`);
      const target = scope.current?.querySelector(`[data-card-pile="${flight.to}"][data-good="${flight.good}"] .good-card-face`);
      const fallback = scope.current?.querySelector(`[data-pile-zone="${flight.to}"]`);
      const box = (target ?? fallback)?.getBoundingClientRect();
      if (!image || !box) continue;
      const x = box.left + (box.width-flight.width)/2 - flight.x;
      const y = box.top + (box.height-flight.height)/2 - flight.y;
      const targetAngle = target ? parseFloat(getComputedStyle(target).getPropertyValue('--card-angle')) || 0 : flight.angle;
      const midAngle = (flight.angle + targetAngle)/2 + (flight.id%7-3)*1.4;
      const animation = image.animate([
        {transform:`translate(0,0) rotate(${flight.angle}deg)`, filter:'drop-shadow(1px 2px 1px #21190f88)'},
        {transform:`translate(${x*.52}px,${y*.52}px) rotate(${midAngle}deg)`, filter:'drop-shadow(4px 6px 4px #21190f82)', offset:.54},
        {transform:`translate(${x}px,${y}px) rotate(${targetAngle}deg)`, filter:'drop-shadow(1px 2px 1px #21190f88)'},
      ], {duration:420, easing:'cubic-bezier(.25,.7,.35,1)', fill:'forwards'});
      active.current.set(flight.id, animation);
      animation.onfinish = () => {
        active.current.delete(flight.id);
        setFlights(previous=>previous.filter(f=>f.id!==flight.id));
      };
    }
  }, [flights]);
  useLayoutEffect(() => {
    const animations = active.current;
    return () => { for (const animation of animations.values()) animation.cancel(); animations.clear(); };
  }, []);
  const overlay = flights.length > 0 && typeof document !== 'undefined' ? createPortal(
    <div aria-hidden="true" className="card-flights">
      {flights.map(f => <img key={f.id} id={`flying-card-${f.id}`} alt="" draggable={false}
        src={getGoodCard(f.good)} style={{left:f.x,top:f.y,width:f.width,height:f.height}} />)}
    </div>, document.querySelector('.game-desk') ?? document.body) : null;
  return { scope, pending, move, cancel, overlay };
}
