// World-side publication. Never exposes live warehouse/cargo state.
import type { RadioReport, World } from './types.ts';
import { createRNG } from './random.ts';
import { cityCrisisReport } from './localNews.ts';
const RETENTION_DAYS = 14;
// Reports are emitted by the real simulation and available on the observation
// day. An ending is only reported after it has happened. Active event starts
// stay available even during a long-running crisis.
export function publishRadio(world: World): World {
  const circuit = !!world.war?.influence;
  const active = new Set((world.events ?? []).filter(e => e.startsAt <= world.tick && (e.endsAt === null || e.endsAt >= world.tick)).map(e => `${e.id}:started`));
  const reports = new Map((world.radioReports ?? []).filter(r => circuit ? (r.day === world.tick || (r.kind==='freight_loss'&&r.day>=world.tick-RETENTION_DAYS)) : r.day >= world.tick - RETENTION_DAYS || active.has(r.id)).map(r => [r.id, r]));
  for (const event of world.events ?? []) {
    for (const change of ['started', 'ended'] as const) {
      if (circuit && change === 'started' && !(event.startsAt <= world.tick && (event.endsAt === null || world.tick < event.endsAt))) continue;
      if (circuit && change === 'ended' && event.endsAt !== world.tick) continue;
      const day = circuit ? world.tick : change === 'started' ? event.startsAt : event.endsAt;
      if (day === null || day > world.tick || (day < world.tick - RETENTION_DAYS && !active.has(`${event.id}:${change}`))) continue;
      const id = circuit ? `${event.id}:${change}:${world.tick}` : `${event.id}:${change}`;
      if (reports.has(id)) continue;
      const timing = { id, day, availableAt: day };
      const report: RadioReport = 'cityId' in event
        ? {...cityCrisisReport(event, change), ...timing}
        : event.kind==='region' ? {...timing,kind:'region',change,region:event.region,effect:event.effect}
        : { ...timing, kind: event.kind, change, from: event.from, to: event.to, ...(event.kind==='bandits'?{gangId:event.gangId}:{}), ...(event.kind === 'patrol' && event.routine ? { routine: true as const } : {}), ...(event.kind==='washout'&&event.blockade?{blockade:true as const}:{}) };
      reports.set(id, report);
    }
  }
  for (const capture of world.war?.captures ?? []) {
    if (capture.day > world.tick || capture.day < world.tick-RETENTION_DAYS) continue;
    const id=`capture:${capture.day}:${capture.cityId}`;
    reports.set(id,{id,day:capture.day,availableAt:capture.day,kind:'capture',cityId:capture.cityId,faction:capture.to});
  }
  // Departure observations are deliberately incomplete. On one fixed roll per
  // final leg, a local watcher announces the delivery direction and type, never the quantity.
  // Transit legs would suggest a supply increase in the wrong market.
  // Same-day reception keeps even one-day roads useful; no live tracking.
  for (const caravan of world.caravans ?? []) {
    const leg = caravan.leg;
    if (!leg || leg.to !== caravan.destination || leg.departedAt === undefined || (!circuit && leg.departedAt !== world.tick)) continue;
    const id = `sighting:${caravan.id}:${leg.departedAt}:${caravan.cityId}:${leg.to}`;
    if ((!circuit && reports.has(id)) || !createRNG(world.seed, leg.departedAt, `radio:${id}`).bool(.85)) continue;
    reports.set(id, { id, day: world.tick, availableAt: world.tick, kind: 'caravan',
      from: caravan.cityId, to: leg.to, good: caravan.good, expectedArrival: world.tick + leg.remaining });
  }
  for (const loss of world.freightLosses ?? []) {
    const id = `loss:${loss.caravanId}:${loss.tick}:${loss.from}:${loss.to}`;
    if (reports.has(id)) continue;
    reports.set(id, { id, day: loss.tick, availableAt: loss.tick, kind: 'freight_loss',
      from: loss.from, to: loss.to, good: loss.good, gangId:loss.gangId });
  }
  return { ...world, radioReports: [...reports.values()].sort((a,b) => a.day - b.day || a.id.localeCompare(b.id)) };
}

