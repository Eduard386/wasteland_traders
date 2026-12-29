import { sameFaction } from './war.ts';
import type { PatrolEvent, RaidEvent, Road, World } from './types.ts';

export const MAX_PATROLS = 3;

export function activeRaid(world: World, road?: Pick<Road, 'from' | 'to'>): RaidEvent | undefined {
  return world.events?.find((event): event is RaidEvent =>
    event.kind === 'raiders' && event.startsAt <= world.tick && world.tick < event.endsAt &&
    (!road || (road.from === event.from && road.to === event.to) ||
      (road.from === event.to && road.to === event.from)));
}

export function endedRaid(world: World): RaidEvent | undefined {
  return world.events?.find((event): event is RaidEvent => event.kind === 'raiders' && event.endsAt === world.tick);
}

export function activePatrol(world: World, road: Pick<Road, 'from' | 'to'>): PatrolEvent | undefined {
  if (!sameFaction(world, road.from, road.to)) return undefined;
  return world.events?.find((event): event is PatrolEvent =>
    event.kind === 'patrol' && event.startsAt <= world.tick && world.tick < event.endsAt &&
    (road.from === event.from && road.to === event.to || road.from === event.to && road.to === event.from));
}

// One common cause changes the hazard for everyone using this road.
export function raisedRaidRisk(base: number): number {
  const risk = Math.max(0, Math.min(1, base));
  return risk + .5 * (1 - risk);
}
export const patrolledRisk = (base: number) => Math.max(0, Math.min(1, base)) * .15;
export function roadRisk(world: World, road: Road): number {
  const base = Math.max(0, Math.min(1, road.risk));
  return activeRaid(world, road) ? raisedRaidRisk(base) : activePatrol(world, road) ? patrolledRisk(base) : base;
}

export const guardedRisk = (risk: number) => risk * .4;
// NPC convoys have basic escorts; they are less exposed than lone traders.
export const freightRisk = (risk: number) => risk * .55;
