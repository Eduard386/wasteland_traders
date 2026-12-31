import type { Inventory, Player, World } from './types.ts';

export interface RoadEncounter {
  guarded: boolean;
  gangId?: import("./gangs.ts").GangId;
  returned: boolean;
  stolenItems: Inventory;
  phase: 'approaching' | 'paused' | 'resolved';
}

// The outcome is already committed. Only presentation data may be replayed.
// Retain the departure market/events and the player's knowledge, not a second
// copy of the growing journal.
export interface TripPresentation {
  from: string;
  to: string;
  duration: number;
  departedAt: number;
  blockedOn?: number;
  denied?: boolean;
  fatalProgress?: number;
  encounter?: RoadEncounter;
  departureWorld: World;
  departureInventory: Inventory;
  departureNoticeId?: number;
  departureReports: Player['reports'];
  departureReputation?: Player['reputation'];
  departureContracts?: Player['contracts'];
  departureLegacy?: Player['legacy'];
}

export function deskView(world: World, player: Player, trip?: TripPresentation | null) {
  if (!trip) return { world, player };
  return {
    world: trip.departureWorld,
    player: { ...player, cityId: trip.from, inv: trip.departureInventory, reports: trip.departureReports, reputation: trip.departureReputation, contracts: trip.departureContracts, legacy:trip.departureLegacy },
  };
}

// Real seconds only: the world still advances by the route's game days.
export const journeyAnimationDuration = (days: number) => 1300 + 1100 * days;

export type MapPoint = { x: number; y: number };

// Follow the original road's vertices (in either direction), including a
// round trip to a washout instead of falsely showing arrival at the target.
export function journeyPosition(points: MapPoint[], reversed: boolean, progress: number, trip: Pick<TripPresentation,'departedAt'|'duration'|'blockedOn'|'encounter'|'denied'|'fatalProgress'>): MapPoint {
  const path = reversed ? [...points].reverse() : points;
  const p = Math.max(0, Math.min(1, progress));
  const fraction = trip.fatalProgress!==undefined ? p*trip.fatalProgress : trip.encounter ? (trip.encounter.returned ? Math.min(p, 1-p) : p) : trip.denied ? (p<.5?p*2:(1-p)*2)*.96 : trip.blockedOn === undefined ? p :
    Math.min(.88, Math.max(.23, (trip.blockedOn - trip.departedAt + .5) / trip.duration)) * (p < .5 ? p * 2 : (1-p)*2);
  const lengths = path.slice(1).map((point,i)=>Math.hypot(point.x-path[i].x, point.y-path[i].y));
  let remaining = lengths.reduce((sum,length)=>sum+length,0) * fraction;
  for(let i=0;i<lengths.length;i++) {
    if (remaining <= lengths[i]) {
      const t = lengths[i] ? remaining/lengths[i] : 0;
      return {x: path[i].x+(path[i+1].x-path[i].x)*t,y: path[i].y+(path[i+1].y-path[i].y)*t};
    }
    remaining-=lengths[i];
  }
  return path[path.length-1] ?? {x:0,y:0};
}
