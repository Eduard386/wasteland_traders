import { GOODS, type Road, type GoodId } from './types.ts';

export const MAP_NOTE_KINDS = ['raiders', 'rangers', 'washout', 'caravan'] as const;
export type MapNoteKind = typeof MAP_NOTE_KINDS[number];
export interface MapNote { roadId: string; kind: MapNoteKind; markedAt: number; cargo?: GoodId }

const validCargo = (kind: MapNoteKind, cargo: unknown): cargo is GoodId =>
  kind === 'caravan' && typeof cargo === 'string' && Object.hasOwn(GOODS, cargo);

export const roadKey = (road: Pick<Road, 'from' | 'to'>) => [road.from, road.to].sort().join(':');
export const isMapNoteKind = (kind: unknown): kind is MapNoteKind =>
  MAP_NOTE_KINDS.some(option => option === kind);

// Notes are player-authored planning aids, never observations or world events.
export function normalizeMapNotes(value: unknown, roads: Road[], tick: number): MapNote[] {
  if (!Array.isArray(value)) return [];
  const valid = new Set(roads.map(roadKey));
  const notes = new Map<string, MapNote>();
  for (const item of value) {
    if (!item || !isMapNoteKind(item.kind) || !valid.has(item.roadId) ||
        !Number.isSafeInteger(item.markedAt) || item.markedAt < 0 || item.markedAt > tick) continue;
    notes.set(`${item.roadId}:${item.kind}`, { roadId: item.roadId, kind: item.kind, markedAt: item.markedAt, ...(validCargo(item.kind,item.cargo)?{cargo:item.cargo}:{}) });
  }
  return [...notes.values()];
}

export function placeMapNote(notes: MapNote[], roads: Road[], tick: number,
  kind: MapNoteKind, target: string, cargo?: GoodId): MapNote[] {
  if (!isMapNoteKind(kind) || !roads.some(road => roadKey(road) === target)) return notes;
  return [...notes.filter(note => note.kind !== kind || note.roadId !== target),
    { roadId: target, kind, markedAt: tick, ...(validCargo(kind,cargo)?{cargo}:{}) }];
}

export function removeMapNote(notes: MapNote[], kind: MapNoteKind, roadId: string): MapNote[] {
  return notes.some(note => note.kind === kind && note.roadId === roadId)
    ? notes.filter(note => note.kind !== kind || note.roadId !== roadId) : notes;
}
