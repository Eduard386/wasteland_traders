import { GOODS, type Player, type RadioReport, type Road, type World } from './types.ts';
import { raisedRaidRisk } from './roadThreat.ts';

const RETENTION_DAYS = 14;
const MAX_RECEIVED = 200;

// Reports are emitted by the real simulation. The first broadcasts are
// available on Day 0; subsequent observations take one day to reach towns.
// An ending is only reported after it has happened.
export function publishRadio(world: World): World {
  const reports = new Map((world.radioReports ?? []).filter(r => r.day >= world.tick - RETENTION_DAYS).map(r => [r.id, r]));
  for (const event of world.events ?? []) {
    for (const change of ['started', 'ended'] as const) {
      const day = change === 'started' ? event.startsAt : event.endsAt;
      if (day === null || day > world.tick || day < world.tick - RETENTION_DAYS) continue;
      const id = `${event.id}:${change}`;
      if (reports.has(id)) continue;
      const timing = { id, day, availableAt: day === 0 ? 0 : day + 1 };
      const report: RadioReport = event.kind === 'drought'
        ? { ...timing, kind: event.kind, change, cityId: event.cityId }
        : event.kind === 'breakdown'
          ? { ...timing, kind: event.kind, change, cityId: event.cityId, good: event.good, partsRequired: event.partsRequired }
          : event.kind === 'epidemic'
            ? { ...timing, kind: event.kind, change, cityId: event.cityId, ...(event.sourceCityId ? { sourceCityId: event.sourceCityId } : {}) }
            : { ...timing, kind: event.kind, change, from: event.from, to: event.to };
      reports.set(id, report);
    }
  }
  for (const loss of world.freightLosses ?? []) {
    const id = `loss:${loss.caravanId}:${loss.tick}:${loss.from}:${loss.to}`;
    if (reports.has(id)) continue;
    reports.set(id, { id, day: loss.tick, availableAt: loss.tick + 1, kind: 'freight_loss',
      from: loss.from, to: loss.to, destination: loss.destination, good: loss.good, quantity: loss.quantity });
  }
  return { ...world, radioReports: [...reports.values()].sort((a,b) => a.day - b.day || a.id.localeCompare(b.id)) };
}

export function unreadReports(world: World, player: Player): RadioReport[] {
  const heard = new Set((player.reports ?? []).map(r => r.id));
  return (world.radioReports ?? []).filter(r => r.availableAt <= world.tick && !heard.has(r.id));
}

export function receiveReports(world: World, player: Player): Player {
  const unread = unreadReports(world, player);
  if (!unread.length) return player;
  return { ...player, reports: [...(player.reports ?? []), ...unread].slice(-MAX_RECEIVED) };
}

const sameRoad = (a: Pick<Road,'from'|'to'>, b: Pick<Road,'from'|'to'>) =>
  a.from === b.from && a.to === b.to || a.from === b.to && a.to === b.from;

// Deliberately depends on intercepted reports, never world.events.
export function lastRaidReport(player: Player, road: Pick<Road,'from'|'to'>) {
  return (player.reports ?? []).filter(r => r.kind === 'raiders' && sameRoad(r,road))
    .sort((a,b) => b.day - a.day)[0];
}

export function lastDroughtReport(player: Player, cityId: string) {
  return (player.reports ?? []).filter(r => r.kind === 'drought' && r.cityId === cityId)
    .sort((a,b) => b.day - a.day)[0];
}

export function lastBreakdownReport(player: Player, cityId: string) {
  return (player.reports ?? []).filter(r => r.kind === 'breakdown' && r.cityId === cityId)
    .sort((a,b) => b.day - a.day)[0];
}

export function lastEpidemicReport(player: Player, cityId: string) {
  return (player.reports ?? []).filter(r => r.kind === 'epidemic' && r.cityId === cityId)
    .sort((a,b) => b.day - a.day)[0];
}

export function estimatedRoadRisk(player: Player, road: Road): number {
  const report = lastRaidReport(player, road);
  return report?.kind === 'raiders' && report.change === 'started' ? raisedRaidRisk(road.risk) : road.risk;
}

export function reportDescription(world: World, r: RadioReport): { title: string; detail: string } {
  const name = (id: string) => world.cities.find(c => c.id === id)?.name ?? id;
  if (r.kind === 'drought') return r.change === 'started'
    ? { title: `Drought · ${name(r.cityId)}`, detail: 'The wells are running dry. Harvests have failed. Food and water stocks are falling.' }
    : { title: `Rain returns · ${name(r.cityId)}`, detail: 'Production can recover, but empty warehouses will take time to refill.' };
  if (r.kind === 'breakdown') return r.change === 'started'
    ? { title: `Workshop failure · ${name(r.cityId)}`, detail: `${GOODS[r.good]} production has stopped. The mechanics need Scrap ×${r.partsRequired} for replacement parts and time to rebuild. Existing stocks are all that remain.` }
    : { title: `Workshop running again · ${name(r.cityId)}`, detail: `Mechanics have repaired the machinery. ${GOODS[r.good]} production is resuming; inventories still need to rebuild.` };
  if (r.kind === 'epidemic') return r.change === 'started'
    ? { title: `Sickness · ${name(r.cityId)}`, detail: `The clinic is overflowing. Medicine is urgently needed; workshops are short of hands.${r.sourceCityId ? ` Cases appeared after a convoy arrived from ${name(r.sourceCityId)}.` : ''}` }
    : { title: `Clinic quiet again · ${name(r.cityId)}`, detail: 'The outbreak has subsided. Workers are returning; depleted warehouses still need to recover.' };
  const road = `${name(r.from)} — ${name(r.to)}`;
  if (r.kind === 'washout') return r.change === 'started'
    ? { title: `Road washed out · ${road}`, detail: 'Flood damage has blocked the road. Caravans are stranded; use another route.' }
    : { title: `Road reopened · ${road}`, detail: 'Passage has been restored. Delayed shipments can continue.' };
  if (r.kind === 'raiders') return r.change === 'started'
    ? { title: `Raiders sighted · ${road}`, detail: 'Travellers report an armed gang on this road. Lone traders and convoys face higher risk. The map estimate has been updated.' }
    : { title: `Raiders moved on · ${road}`, detail: 'Road watch reports the gang has dispersed. The usual road danger remains, and lost cargo is not recovered.' };
  if (r.kind === 'freight_loss') return { title: `Caravan hit · ${road}`, detail: `${GOODS[r.good]} ×${r.quantity} lost. ${name(r.destination)} will receive less of this shipment.` };
  throw new Error('Unknown radio report');
}
