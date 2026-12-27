import { GOODS, type CaravanSighting, type GoodId, type MarketRumor, type Player, type RadioReport, type Road, type World } from './types.ts';
import { createRNG } from './random.ts';
import { getRoad } from './graph.ts';
import { latestMarketRumors, freshMarketRumor, marketRumorLabel } from './marketRumors.ts';
import { patrolledRisk, raisedRaidRisk } from './roadThreat.ts';

const RETENTION_DAYS = 14;
const MAX_RECEIVED = 200;

// Reports are emitted by the real simulation and available on the observation
// day. An ending is only reported after it has happened. Active event starts
// stay available even during a long-running crisis.
export function publishRadio(world: World): World {
  const active = new Set((world.events ?? []).filter(e => e.startsAt <= world.tick && (e.endsAt === null || e.endsAt >= world.tick)).map(e => `${e.id}:started`));
  const reports = new Map((world.radioReports ?? []).filter(r => r.day >= world.tick - RETENTION_DAYS || active.has(r.id)).map(r => [r.id, r]));
  for (const event of world.events ?? []) {
    for (const change of ['started', 'ended'] as const) {
      const day = change === 'started' ? event.startsAt : event.endsAt;
      if (day === null || day > world.tick || (day < world.tick - RETENTION_DAYS && !active.has(`${event.id}:${change}`))) continue;
      const id = `${event.id}:${change}`;
      if (reports.has(id)) continue;
      const timing = { id, day, availableAt: day };
      const report: RadioReport = event.kind === 'drought' || event.kind === 'harvest'
        ? { ...timing, kind: event.kind, change, cityId: event.cityId }
        : event.kind === 'breakdown'
          ? { ...timing, kind: event.kind, change, cityId: event.cityId, good: event.good, partsRequired: event.partsRequired }
          : event.kind === 'epidemic'
            ? { ...timing, kind: event.kind, change, cityId: event.cityId, ...(event.sourceCityId ? { sourceCityId: event.sourceCityId } : {}) }
            : event.kind === 'fire'
              ? { ...timing, kind: event.kind, change, cityId: event.cityId, goods: [...event.goods] }
              : { ...timing, kind: event.kind, change, from: event.from, to: event.to, ...(event.kind === 'patrol' && event.routine ? { routine: true as const } : {}) };
      reports.set(id, report);
    }
  }
  // Departure observations are deliberately incomplete. On one fixed roll per
  // leg, a local watcher announces the direction and type, never the quantity.
  // Same-day reception keeps even one-day roads useful; no live tracking.
  for (const caravan of world.caravans ?? []) {
    const leg = caravan.leg;
    if (!leg || leg.departedAt !== world.tick) continue;
    const id = `sighting:${caravan.id}:${world.tick}:${caravan.cityId}:${leg.to}`;
    if (reports.has(id) || !createRNG(world.seed, world.tick, `radio:${id}`).bool(.55)) continue;
    reports.set(id, { id, day: world.tick, availableAt: world.tick, kind: 'caravan',
      from: caravan.cityId, to: leg.to, good: caravan.good });
  }
  for (const loss of world.freightLosses ?? []) {
    const id = `loss:${loss.caravanId}:${loss.tick}:${loss.from}:${loss.to}`;
    if (reports.has(id)) continue;
    reports.set(id, { id, day: loss.tick, availableAt: loss.tick, kind: 'freight_loss',
      from: loss.from, to: loss.to, good: loss.good });
  }
  return { ...world, radioReports: [...reports.values()].sort((a,b) => a.day - b.day || a.id.localeCompare(b.id)) };
}

export function touchesCity(road: Pick<Road, 'from' | 'to'>, cityId: string): boolean {
  return road.from === cityId || road.to === cityId;
}

export function inRadioRange(world: World, cityId: string, report: RadioReport): boolean {
  if ('from' in report) return touchesCity(report, cityId) && !!getRoad(report.from, report.to, world.roads);
  return report.cityId === cityId || !!getRoad(cityId, report.cityId, world.roads);
}

function freshSighting(world: Pick<World, 'tick' | 'roads'>, report: CaravanSighting): boolean {
  const road = getRoad(report.from, report.to, world.roads);
  return !!road && report.day <= world.tick && world.tick < report.day + road.length;
}

// Only player-held observations and public topology/time: never actual cargo,
// current position, cargo counts, losses or delays.
export function knownCaravans(world: Pick<World, 'tick' | 'roads'>, player: Player): CaravanSighting[] {
  return (player.reports ?? []).filter((r): r is CaravanSighting =>
    r.kind === 'caravan' && touchesCity(r, player.cityId) && freshSighting(world, r));
}

// Eligible broadcasts are independent of what the player has heard before.
export function localReports(world: World, cityId: string): RadioReport[] {
  const broadcasts = (world.radioReports ?? []).filter(r => r.day <= world.tick && r.availableAt <= world.tick);
  const latestMarket = new Set(latestMarketRumors(broadcasts).filter(r => freshMarketRumor(world.tick, r)).map(r => r.id));
  return broadcasts.filter(r => inRadioRange(world, cityId, r) &&
    (r.kind !== 'caravan' || freshSighting(world, r)) && (r.kind !== 'market' || latestMarket.has(r.id)));
}

export function unreadReports(world: World, player: Player): RadioReport[] {
  const heard = new Set((player.reports ?? []).map(r => r.id));
  return localReports(world, player.cityId).filter(r => !heard.has(r.id));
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

export function lastHarvestReport(player: Player, cityId: string) {
  return (player.reports ?? []).filter(r => r.kind === 'harvest' && r.cityId === cityId)
    .sort((a,b) => b.day - a.day)[0];
}

export function lastFireReport(player: Player, cityId: string) {
  return (player.reports ?? []).filter(r => r.kind === 'fire' && r.cityId === cityId)
    .sort((a,b) => b.day - a.day)[0];
}

export function lastWashoutReport(player: Player, road: Pick<Road, 'from' | 'to'>) {
  return (player.reports ?? []).filter(r => r.kind === 'washout' && sameRoad(r,road))
    .sort((a,b) => b.day - a.day || Number(b.source === 'inspection') - Number(a.source === 'inspection'))[0];
}

// Inspection of an adjacent road at the gate records a fresh observation.
// It never creates a remote broadcast or changes world simulation.
export function rememberPassage(player: Player, road: Road, day: number, closed: boolean): Player {
  const change = closed ? 'started' : 'ended';
  const last = lastWashoutReport(player, road);
  if (!closed && !last) return player;
  if (last?.kind === 'washout' && last.change === change && last.day === day && last.source === 'inspection') return player;
  const id = `inspection:${day}:${[road.from, road.to].sort().join(':')}:${change}`;
  return { ...player, reports: [...(player.reports ?? []).filter(r => r.id !== id),
    { id, day, availableAt: day, source: 'inspection', kind: 'washout', change, from: road.from, to: road.to }].slice(-MAX_RECEIVED) as RadioReport[] };
}

export function latestThreatReport(player: Player, road: Pick<Road, 'from' | 'to'>) {
  return (player.reports ?? []).filter(r => (r.kind === 'raiders' || r.kind === 'patrol') && sameRoad(r,road))
    .sort((a,b) => b.day - a.day || Number('change' in b && b.change === 'started') - Number('change' in a && a.change === 'started'))[0];
}

export function estimatedRoadRisk(player: Player, road: Road): number {
  const report = latestThreatReport(player, road);
  if (report?.kind === 'patrol' && report.change === 'started') return patrolledRisk(road.risk);
  return report?.kind === 'raiders' && report.change === 'started' ? raisedRaidRisk(road.risk) : road.risk;
}

// Render the observation, not the live warehouse state. Rotate phrases by
// the report's day, so historical pages stay stable and no RNG is consumed.
export function marketReportDetail(world: World, report: MarketRumor, goods: readonly GoodId[] = [report.good]): string {
  const city = world.cities.find(c => c.id === report.cityId)?.name ?? report.cityId;
  const names = [...new Set(goods)].map(good => GOODS[good]);
  const list = new Intl.ListFormat('en', { style: 'long', type: 'conjunction' }).format(names);
  const plural = names.length > 1;
  const verb = plural ? 'are' : 'is';
  const variant = report.day % 3;
  if (report.condition === 'scarce') return [
    `${list} ${verb} scarce in ${city}.`,
    `${city} is short of ${list}.`,
    `Supplies of ${list} are limited in ${city}.`,
  ][variant];
  if (report.condition === 'abundant') return [
    `${list} ${verb} plentiful in ${city}.`,
    `${city} has ample ${list}.`,
    `Supplies of ${list} are abundant in ${city}.`,
  ][variant];
  if (report.previous === 'scarce') return [
    `The ${list} shortage${plural ? 's have' : ' has'} eased in ${city}.`,
    `${city} is no longer short of ${list}.`,
    `Supplies of ${list} have recovered in ${city}.`,
  ][variant];
  return [
    `The ${list} surplus${plural ? 'es have' : ' has'} diminished in ${city}.`,
    `${city} no longer has a surplus of ${list}.`,
    `${list} supplies are back to normal in ${city}.`,
  ][variant];
}

export function reportDescription(world: World, r: RadioReport): { title: string; detail: string } {
  const name = (id: string) => world.cities.find(c => c.id === id)?.name ?? id;
  if (r.kind === 'drought') return r.change === 'started'
    ? { title: `Drought · ${name(r.cityId)}`, detail: `The wells are running dry in ${name(r.cityId)}. Harvests have failed.` }
    : { title: `Rain returns · ${name(r.cityId)}`, detail: `Rain has returned to ${name(r.cityId)}. Production can recover, but the warehouses will take time to refill.` };
  if (r.kind === 'breakdown') return r.change === 'started'
    ? { title: `Workshop failure · ${name(r.cityId)}`, detail: `${GOODS[r.good]} production has stopped in ${name(r.cityId)}. Mechanics need Scrap ×${r.partsRequired} for replacement parts.` }
    : { title: `Workshop running again · ${name(r.cityId)}`, detail: `Mechanics in ${name(r.cityId)} have repaired the machinery. ${GOODS[r.good]} production is resuming.` };
  if (r.kind === 'epidemic') return r.change === 'started'
    ? { title: `Sickness · ${name(r.cityId)}`, detail: `The clinic in ${name(r.cityId)} is overflowing. Medicine is urgently needed; workshops are short of hands.${r.sourceCityId ? ' Cases followed the arrival of a convoy.' : ''}` }
    : { title: `Clinic quiet again · ${name(r.cityId)}`, detail: `The outbreak in ${name(r.cityId)} has subsided. Workers are returning.` };
  if (r.kind === 'harvest') return r.change === 'started'
    ? { title: `Good growing conditions · ${name(r.cityId)}`, detail: `Farmers in ${name(r.cityId)} expect a good harvest if water, labour and storage hold out.` }
    : { title: `Harvest season ends · ${name(r.cityId)}`, detail: `The extra growing season in ${name(r.cityId)} has ended.` };
  if (r.kind === 'market') return {
    title: `${marketRumorLabel(r)} · ${GOODS[r.good]} · ${name(r.cityId)}`,
    detail: marketReportDetail(world, r),
  };
  if (r.kind === 'fire') return r.change === 'started'
    ? { title: `Warehouse fire · ${name(r.cityId)}`, detail: `A warehouse fire in ${name(r.cityId)} is destroying ${r.goods.map(g => GOODS[g]).join(' and ')}. Water is urgently needed; exports of affected goods have stopped.` }
    : { title: `Fire extinguished · ${name(r.cityId)}`, detail: `The warehouse fire in ${name(r.cityId)} is out. Lost supplies still need to be replaced.` };
  const road = `${name(r.from)} — ${name(r.to)}`;
  const between = `between ${name(r.from)} and ${name(r.to)}`;
  if (r.kind === 'caravan') return { title: `Caravan sighted · ${name(r.from)} → ${name(r.to)}`,
    detail: `A caravan carrying ${GOODS[r.good]} was spotted travelling from ${name(r.from)} to ${name(r.to)}.` };
  if (r.kind === 'patrol') return r.change === 'started'
    ? { title: `Rangers secured the road · ${road}`, detail: `${r.routine ? 'Rangers are patrolling' : 'Rangers defeated the raider gang and are patrolling'} the road ${between}.` }
    : { title: `Ranger patrol has withdrawn · ${road}`, detail: `Rangers have stopped patrolling the road ${between}. Their protection is no longer available.` };
  if (r.kind === 'washout' && r.source === 'inspection') return r.change === 'started'
    ? { title: `Road checked · ${road}`, detail: `Found flood damage blocking the road ${between}.` }
    : { title: `Road checked · ${road}`, detail: `Found the road ${between} open again.` };
  if (r.kind === 'washout') return r.change === 'started'
    ? { title: `Road washed out · ${road}`, detail: `Flood damage has blocked the road ${between}.` }
    : { title: `Road reopened · ${road}`, detail: `The road ${between} has reopened.` };
  if (r.kind === 'raiders') return r.change === 'started'
    ? { title: `Raiders sighted · ${road}`, detail: `Travellers spotted an armed gang on the road ${between}.` }
    : { title: `Raiders moved on · ${road}`, detail: `Road watch reports that the raider gang on the road ${between} has dispersed.` };
  if (r.kind === 'freight_loss') return { title: `Caravan hit · ${road}`, detail: `A convoy carrying ${GOODS[r.good]} was attacked on the road ${between}.` };
  throw new Error('Unknown radio report');
}
