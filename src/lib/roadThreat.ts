import type { RaidEvent, Road, World } from './types.ts';

export function activeRaid(world: World, road?: Pick<Road, 'from' | 'to'>): RaidEvent | undefined {
  return world.events?.find((event): event is RaidEvent =>
    event.kind === 'raiders' && event.startsAt <= world.tick && world.tick < event.endsAt &&
    (!road || (road.from === event.from && road.to === event.to) ||
      (road.from === event.to && road.to === event.from)));
}

export function endedRaid(world: World): RaidEvent | undefined {
  return world.events?.find((event): event is RaidEvent => event.kind === 'raiders' && event.endsAt === world.tick);
}

// One common cause changes the hazard for everyone using this road.
export function roadRisk(world: World, road: Road): number {
  const base = Math.max(0, Math.min(1, road.risk));
  return activeRaid(world, road) ? base + .35 * (1 - base) : base;
}

export const guardedRisk = (risk: number) => risk * .4;
// NPC convoys have basic escorts; they are less exposed than lone traders.
export const freightRisk = (risk: number) => risk * .55;
