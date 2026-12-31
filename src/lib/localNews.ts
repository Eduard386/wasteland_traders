import { CLINIC_DEMAND } from './markets.ts';
import { GOODS, type HarvestConstraint, type RadioReport, type World, type WorldEvent } from './types.ts';

export type CityCrisis = Extract<WorldEvent, { cityId: string }>;
export type CityCrisisReport = Extract<RadioReport, { change: 'started' | 'ended'; cityId: string }>;

export function isCityCrisisReport(report: RadioReport): report is CityCrisisReport {
  return 'cityId' in report && 'change' in report;
}

export function cityCrisisReport(event: CityCrisis, change: 'started' | 'ended'): CityCrisisReport {
  const day = change === 'started' ? event.startsAt : event.endsAt!;
  const timing = { id: `${event.id}:${change}`, day, availableAt: day, cityId: event.cityId, change };
  switch (event.kind) {
    case 'breakdown': return { ...timing, kind: event.kind, good: event.good, partsRequired: event.partsRequired };
    case 'epidemic': return { ...timing, kind: event.kind, ...(event.sourceCityId ? { sourceCityId: event.sourceCityId } : {}) };
    case 'fire': return { ...timing, kind: event.kind, goods: [...event.goods] };
    default: return { ...timing, kind: event.kind };
  }
}

const harvestConstraints: Record<HarvestConstraint, string> = {
  drought: 'Drought prevents the extra harvest.',
  fire: 'The burning food warehouse cannot safely accept extra crops.',
  labour: 'Not enough healthy workers for the full harvest.',
  water: 'Water reserves are too low; more Supplies are needed.',
  storage: 'Warehouse space limits the extra harvest.',
};

// Only first-hand observations use live event details. Copy the resulting
// text into the day's journal, rather than rendering today's data on old pages.
export function localCityNews(world: World, cityId: string): { report: CityCrisisReport; detail: string }[] {
  const city = world.cities.find(c => c.id === cityId)?.name ?? cityId;
  return (world.events ?? []).flatMap(event => {
    if (!('cityId' in event) || event.cityId !== cityId || event.startsAt > world.tick ||
        (event.endsAt !== null && event.endsAt < world.tick)) return [];
    const ended = event.endsAt === world.tick;
    const report = cityCrisisReport(event, ended ? 'ended' : 'started');
    let detail: string;
    switch (event.kind) {
      case 'drought':
        detail = ended ? 'Rain has returned. Production is recovering, but depleted stocks need time to rebuild.'
          : `The wells are running dry in ${city}. Harvests have failed.`;
        break;
      case 'breakdown':
        detail = ended ? `The machinery is working again; ${GOODS[event.good]} production is resuming.`
          : `${GOODS[event.good]} production has stopped. ${event.remainingParts > 0
            ? `Mechanics still need ${GOODS.scrap} ×${event.remainingParts} for repairs.`
            : 'Replacement parts are installed. Mechanics are rebuilding the machinery.'}`;
        break;
      case 'epidemic':
        detail = ended ? 'The outbreak has subsided. Workers are returning, and production is recovering.'
          : `The clinic is overwhelmed${event.severity >= 4 ? ' by a severe outbreak' : ''}. Workers are absent; local production is reduced. The clinic needs Medpacks ×${CLINIC_DEMAND} each day.${event.startsAt === world.tick
            ? ' New cases reported.' : ` Last treatment: ${event.treatedToday}/${CLINIC_DEMAND} supplied.`}`;
        break;
      case 'fire': {
        const destroyed = event.goods.map(g => `${GOODS[g]} ×${event.destroyed[g] ?? 0}`).join(', ');
        detail = ended ? `The warehouse fire is out. Supplies lost: ${destroyed}. Stocks need to be rebuilt.`
          : `A warehouse is burning. Supplies lost so far: ${destroyed}. Fire crews still need Supplies ×${event.remainingWater}; exports of affected goods have stopped.`;
        break;
      }
      case 'harvest': {
        const yieldToday = event.lastYield?.day === world.tick ? event.lastYield : undefined;
        detail = ended ? 'The extra growing season has ended. Ordinary production resumes.'
          : yieldToday ? `Extra Rations stored today: ${yieldToday.food}. Water used: ${yieldToday.water}.${yieldToday.constraint ? ` ${harvestConstraints[yieldToday.constraint]}` : ''}`
            : 'Farmers expect a good harvest if water, labour and storage hold out.';
        break;
      }
    }
    return [{ report, detail }];
  });
}
