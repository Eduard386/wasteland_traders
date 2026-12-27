import { useRef, useState, type RefObject, type PointerEvent as ReactPointerEvent, type MouseEvent } from 'react';
import { segmentDistance, type Point, type RoadDrawing } from '../lib/mapGeometry';
import type { MapNoteKind } from '../lib/mapNotes';

type PickedNote = { kind: MapNoteKind; roadId?: string };
type DragState = { note: PickedNote; x: number; y: number; moved: boolean; pointerId: number };
export const NOTE_LABELS: Record<MapNoteKind, string> = {
  raiders: 'Raiders', rangers: 'Rangers', washout: 'Washout', caravan: 'Caravan',
};
interface Props {
  drawings: RoadDrawing[];
  canvasRef: RefObject<HTMLDivElement | null>;
  scrollRef: RefObject<HTMLDivElement | null>;
  roadsRef: RefObject<SVGSVGElement | null>;
  trayRef: RefObject<HTMLDivElement | null>;
  placeNote: (kind: MapNoteKind, id: string, source?: string) => void;
  removeNote: (kind: MapNoteKind, id: string) => void;
}
export function useMapFigures({ drawings, canvasRef, scrollRef, roadsRef, trayRef, placeNote, removeNote }: Props) {
  const dragRef = useRef<DragState | null>(null);
  const [picked, setPicked] = useState<PickedNote | null>(null);
  const [ghost, setGhost] = useState<(PickedNote & {x: number; y: number}) | null>(null);
  const [dropRoad, setDropRoad] = useState<string | null>(null);
  const nearRoad = (x: number, y: number): string | null => {
    const rect = canvasRef.current?.getBoundingClientRect(), pane = scrollRef.current?.getBoundingClientRect();
    const matrix = roadsRef.current?.getScreenCTM();
    if (!rect || !pane || !matrix || x < Math.max(rect.left, pane.left) || x > Math.min(rect.right, pane.right) ||
      y < Math.max(rect.top, pane.top) || y > Math.min(rect.bottom, pane.bottom)) return null;
    // The atlas is tilted. Project the actual printed road coordinates into
    // viewport pixels, rather than stretching them over an axis-aligned box.
    const screenPoint = (p: Point): Point => ({
      x: 1000*(p.x*matrix.a+p.y*matrix.c)+matrix.e,
      y: 1000*(p.x*matrix.b+p.y*matrix.d)+matrix.f,
    });
    let nearest: string | null = null, best = 30;
    for (const drawing of drawings) {
      const points = drawing.points.map(screenPoint);
      const distance = Math.min(...points.slice(1).map((p, i) =>
        segmentDistance(x, y, points[i], p)));
      if (distance < best) { nearest = drawing.id; best = distance; }
    }
    return nearest;
  };
  const pick = (note: PickedNote) => setPicked(prev =>
    prev?.kind === note.kind && prev.roadId === note.roadId ? null : note);
  const put = (note: PickedNote, id: string) => {
    placeNote(note.kind, id, note.roadId);
    setPicked(null);
  };
  const clearDrag = () => { dragRef.current = null; setGhost(null); setDropRoad(null); };
  const tokenEvents = (note: PickedNote) => ({
    onPointerDown: (e: ReactPointerEvent<HTMLButtonElement>) => {
      if (e.button !== 0 || !e.isPrimary || dragRef.current) return;
      e.currentTarget.setPointerCapture(e.pointerId);
      dragRef.current = { note, x: e.clientX, y: e.clientY, moved: false, pointerId: e.pointerId };
    },
    onPointerMove: (e: ReactPointerEvent<HTMLButtonElement>) => {
      const drag = dragRef.current;
      if (!drag || drag.pointerId !== e.pointerId) return;
      if (!drag.moved && Math.hypot(e.clientX-drag.x, e.clientY-drag.y) < 6) return;
      if (!drag.moved) setPicked(null);
      drag.moved = true;
      setGhost({ ...drag.note, x: e.clientX, y: e.clientY });
      setDropRoad(nearRoad(e.clientX, e.clientY));
    },
    onPointerUp: (e: ReactPointerEvent<HTMLButtonElement>) => {
      const drag = dragRef.current;
      if (!drag || drag.pointerId !== e.pointerId) return;
      if (!drag.moved) pick(drag.note);
      else {
        const id = nearRoad(e.clientX, e.clientY);
        const tray = trayRef.current?.getBoundingClientRect();
        if (id) put(drag.note, id);
        else if (drag.note.roadId && tray && e.clientX >= tray.left && e.clientX <= tray.right &&
          e.clientY >= tray.top && e.clientY <= tray.bottom) {
          removeNote(drag.note.kind, drag.note.roadId);
          setPicked(null);
        }
      }
      clearDrag();
    },
    onPointerCancel: (e: ReactPointerEvent<HTMLButtonElement>) => { if (dragRef.current?.pointerId === e.pointerId) clearDrag(); },
    onLostPointerCapture: (e: ReactPointerEvent<HTMLButtonElement>) => { if (dragRef.current?.pointerId === e.pointerId) clearDrag(); },
    // Pointer clicks are handled on pointer-up; keyboard and assistive
    // technology clicks have no pointer sequence.
    onClick: (e: MouseEvent<HTMLButtonElement>) => { if (e.detail === 0) pick(note); },
  });
  return { picked, setPicked, ghost, dropRoad, clearDrag, put, tokenEvents };
}
