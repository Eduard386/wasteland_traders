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
