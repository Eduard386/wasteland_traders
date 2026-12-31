import { travelDays } from './regions.ts';
// Received observations only. No live distant world events are queried.
import type { CaravanSighting, Player, RadioReport, Road, World } from './types.ts';
import { sameFaction } from './war.ts';
import { getRoad } from './graph.ts';
import { latestMarketRumors, freshMarketRumor } from './marketRumors.ts';
import { patrolledRisk, raisedRaidRisk } from './roadThreat.ts';
const MAX_RECEIVED = 200;
export function touchesCity(road: Pick<Road, 'from' | 'to'>, cityId: string): boolean {
  return road.from === cityId || road.to === cityId;
}

export function inRadioRange(world: World, cityId: string, report: RadioReport): boolean {
  if (world.war?.influence) {
    const outgoing = world.roads.filter(r=>r.from===cityId);
    const next = (id:string)=>outgoing.some(r=>r.to===id);
    if(report.kind==='capture'||report.kind==='washout')return false;
    if(report.kind==='region')return report.effect==='dust-storm'&&!!report.route&&outgoing.some(r=>r.from===report.route?.from&&r.to===report.route.to);
    if(report.kind==='caravan'){
      const road=outgoing.find(r=>r.to===report.to);
      return !!road&&sightingArrival(world,report)<=world.tick+travelDays(world,road);
    }
    if(report.kind==='freight_loss')return report.to===cityId||next(report.to);
    if('from' in report)return outgoing.some(r=>sameRoad(r,report));
    if(report.kind==='market')return next(report.cityId);
    return report.cityId===cityId||next(report.cityId);
  }
  if (report.kind === 'capture') return true;
  // Regional broadcasts cover the basin; route and market intelligence stays local.
  if (report.kind==='region')return true;
  if (report.kind === 'market' && !sameFaction(world,cityId,report.cityId)) return false;
  if ('from' in report) return touchesCity(report, cityId) && !!getRoad(report.from, report.to, world.roads);
  return report.cityId === cityId || !!getRoad(cityId, report.cityId, world.roads);
}

export function sightingArrival(world: Pick<World,'roads'>, report:CaravanSighting):number {
  const road=getRoad(report.from,report.to,world.roads);
  return report.expectedArrival??(report.day+(road?.length??Infinity));
}
function freshSighting(world: Pick<World, 'tick' | 'roads'>, report: CaravanSighting): boolean {
  const road = getRoad(report.from, report.to, world.roads);
  return !!road && report.day <= world.tick && world.tick < sightingArrival(world,report);
}

// Only player-held observations and public topology/time: never actual cargo,
// current position, cargo counts, losses or delays.
export function knownCaravans(world: World, player: Player): CaravanSighting[] {
  return (player.reports ?? []).filter((r): r is CaravanSighting =>
    r.kind === 'caravan' && inRadioRange(world,player.cityId,r) && freshSighting(world, r));
}

// Eligible broadcasts are independent of what the player has heard before.
export function localReports(world: World, cityId: string): RadioReport[] {
  const broadcasts = (world.radioReports ?? []).filter(r => r.day <= world.tick && r.availableAt <= world.tick);
  if (world.war?.influence) {
    return broadcasts.filter(r=>r.day===world.tick && inRadioRange(world,cityId,r) &&
      (r.kind!=='caravan'||(freshSighting(world,r)&&!broadcasts.some(loss=>loss.kind==='freight_loss'&&loss.id.startsWith(`loss:${r.id.match(/^sighting:(.*):\d+:[^:]+:[^:]+$/)?.[1]}:`)))));
  }
  const latestMarket = new Set(latestMarketRumors(broadcasts).filter(r => freshMarketRumor(world.tick, r)).map(r => r.id));
  return broadcasts.filter(r => inRadioRange(world, cityId, r) &&
    (r.kind !== 'caravan' || (freshSighting(world, r) && !broadcasts.some(loss=>loss.kind==='freight_loss' && loss.id.startsWith(`loss:${r.id.match(/^sighting:(.*):\d+:[^:]+:[^:]+$/)?.[1]}:`)))) && (r.kind !== 'market' || latestMarket.has(r.id)));
}

export function unreadReports(world: World, player: Player): RadioReport[] {
  const heard = new Set((player.reports ?? []).map(r => r.id));
  return localReports(world, player.cityId).filter(r => !heard.has(r.id));
}

export function receiveReports(world: World, player: Player): Player {
  if (world.war?.influence) {
    // Keep only today's reports, plus unresolved freight sightings needed to
    // inform the trader of a real loss during a multi-day journey.
    const retained=(player.reports??[]).filter(r=>r.day===world.tick&&(r.kind!=='region'||r.route?.from===player.cityId) ||
      r.kind==='caravan'&&world.tick-r.day<=14 &&
      !(player.reports??[]).some(loss=>loss.kind==='freight_loss'&&loss.id.startsWith(`loss:${r.id.match(/^sighting:(.*):\d+:[^:]+:[^:]+$/)?.[1]}:`)));
    return {...player,reports:[...new Map([...retained,...localReports(world,player.cityId)].map(r=>[r.id,r])).values()].slice(-MAX_RECEIVED)};
  }
  const unread = unreadReports(world, player);
  if (!unread.length) return player;
  return { ...player, reports: [...(player.reports ?? []), ...unread].slice(-MAX_RECEIVED) };
}

const sameRoad = (a: Pick<Road,'from'|'to'>, b: Pick<Road,'from'|'to'>) =>
  a.from === b.from && a.to === b.to || a.from === b.to && a.to === b.from;

// Deliberately depends on intercepted reports, never world.events.
export function lastRaidReport(player: Player, road: Pick<Road,'from'|'to'>) {
  return (player.reports ?? []).filter(r => r.kind === 'bandits' && sameRoad(r,road))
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
export function rememberPassage(player: Player, road: Road, day: number, closed: boolean, blockade = false): Player {
  const change = closed ? 'started' : 'ended';
  const last = lastWashoutReport(player, road);
  if (!closed && !last) return player;
  if (last?.kind === 'washout' && last.change === change && last.day === day && last.source === 'inspection') return player;
  const id = `inspection:${day}:${[road.from, road.to].sort().join(':')}:${change}`;
  return { ...player, reports: [...(player.reports ?? []).filter(r => r.id !== id),
    { id, day, availableAt: day, source: 'inspection', kind: 'washout', change, from: road.from, to: road.to, ...(blockade ? { blockade: true as const } : {}) }].slice(-MAX_RECEIVED) as RadioReport[] };
}

export function latestThreatReport(player: Player, road: Pick<Road, 'from' | 'to'>) {
  return (player.reports ?? []).filter(r => (r.kind === 'bandits' || r.kind === 'patrol') && sameRoad(r,road))
    .sort((a,b) => b.day - a.day || Number('change' in b && b.change === 'started') - Number('change' in a && a.change === 'started'))[0];
}

export function estimatedRoadRisk(player: Player, road: Road): number {
  const report = latestThreatReport(player, road);
  // A disputed road report is not reliable evidence for a discounted risk.
  // The simulation still resolves against the single true road state.
  if(report&&'change' in report&&(player.reports??[]).some(r=>
    (r.kind==='patrol'||r.kind==='bandits')&&r.kind===report.kind&&sameRoad(r,road)&&r.day===report.day&&r.change!==report.change))return road.risk;
  if (report?.kind === 'patrol' && report.change === 'started') return patrolledRisk(road.risk);
  return report?.kind === 'bandits' && report.change === 'started' ? raisedRaidRisk(road.risk) : road.risk;
}


// The headless trader may only use notes that a human could have read.
export function notebookKnowledge(player: Player): Player {
  const reports = [...new Map((player.journal ?? []).flatMap(note => note.report ? [[note.report.id, note.report] as const] : [])).values()];
  return { ...player, reports };
}
