import { REGIONS, REGION_EFFECT_LABELS, regionalDispatch, dustRoadDispatch } from './regions.ts';
import { gangName } from './gangs.ts';
// Presentation is a pure function of historical observations and city names.
import { captureSentence } from './war.ts';
import { GOODS, type GoodId, type MarketRumor, type RadioReport, type World } from './types.ts';
import { marketRumorLabel } from './marketRumors.ts';
import { dayLabel } from './reportDates.ts';
export const cityName = (world: Pick<World,'cities'>, id: string) => world.cities.find(c => c.id === id)?.name ?? id;
export function journalReportText(world: World, report: RadioReport, receptionDay: number): string {
  const detail = reportDescription(world, report).detail;
  // A conquest is a dated fact, not a promise that the city still belongs
  // to the same side when the recording is replayed from an old page.
  return !world.war?.influence && (report.kind === 'capture' || report.day < receptionDay)
    ? `Report from ${dayLabel(report.day)}: ${detail}` : detail;
}
// Render the observation, not the live warehouse state. Rotate phrases by
// the report's day, so historical pages stay stable and no RNG is consumed.
export function marketReportDetail(world: World, report: MarketRumor, goods: readonly GoodId[] = [report.good]): string {
  const city = world.cities.find(c => c.id === report.cityId)?.name ?? report.cityId;
  const names = [...new Set(goods)].map(good => GOODS[good]);
  const list = new Intl.ListFormat('en', { style: 'long', type: 'conjunction' }).format(names);
  const plural = names.length > 1;
  const verb = 'are';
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
    ? { title: `Workshop failure · ${name(r.cityId)}`, detail: `${GOODS[r.good]} production has stopped in ${name(r.cityId)}. Mechanics need ${GOODS.scrap} ×${r.partsRequired} to repair the machinery.` }
    : { title: `Workshop running again · ${name(r.cityId)}`, detail: `Mechanics in ${name(r.cityId)} have repaired the machinery. ${GOODS[r.good]} production is resuming.` };
  if (r.kind === 'epidemic') return r.change === 'started'
    ? { title: `Sickness · ${name(r.cityId)}`, detail: `The clinic in ${name(r.cityId)} is overflowing. Medpacks are urgently needed; workshops are short of hands.${r.sourceCityId ? ' Cases followed the arrival of a convoy.' : ''}` }
    : { title: `Clinic quiet again · ${name(r.cityId)}`, detail: `The outbreak in ${name(r.cityId)} has subsided. Workers are returning.` };
  if (r.kind === 'harvest') return r.change === 'started'
    ? { title: `Good growing conditions · ${name(r.cityId)}`, detail: `Farmers in ${name(r.cityId)} expect a good harvest if water, labour and storage hold out.` }
    : { title: `Harvest season ends · ${name(r.cityId)}`, detail: `The extra growing season in ${name(r.cityId)} has ended.` };
  if (r.kind === 'market') return {
    title: `${marketRumorLabel(r)} · ${GOODS[r.good]} · ${name(r.cityId)}`,
    detail: marketReportDetail(world, r),
  };
  if (r.kind === 'fire') return r.change === 'started'
    ? { title: `Warehouse fire · ${name(r.cityId)}`, detail: `A warehouse fire in ${name(r.cityId)} is destroying ${r.goods.map(g => GOODS[g]).join(' and ')}. Supplies are urgently needed; exports of affected goods have stopped.` }
    : { title: `Fire extinguished · ${name(r.cityId)}`, detail: `The warehouse fire in ${name(r.cityId)} is out. Lost supplies still need to be replaced.` };
  if (r.kind==='region') {
    if(r.effect==='dust-storm'&&r.route){const destination=cityName(world,r.route.to);return {title:`Dust storm · Road to ${destination}`,detail:dustRoadDispatch(destination,r.change)};}
    const area=REGIONS[r.region].name;
    return {title:`${REGION_EFFECT_LABELS[r.effect]}${r.change==='ended'?' ended':''} · ${area}`,detail:regionalDispatch(r.region,r.effect,r.change)};
  }
  if (r.kind === 'capture') return { title: `Town captured · ${name(r.cityId)}`, detail: captureSentence(r.faction, name(r.cityId)) };
  const road = `${name(r.from)} — ${name(r.to)}`;
  const between = `between ${name(r.from)} and ${name(r.to)}`;
  if (r.kind === 'caravan') return { title: `Caravan bound for ${name(r.to)}`,
    detail: `A caravan carrying ${GOODS[r.good]} is bound for ${name(r.to)}.` };
  if (r.kind === 'patrol') return r.change === 'started'
    ? { title: `Patrol secured the road · ${road}`, detail: `${r.routine ? 'A patrol is securing' : 'A patrol drove off the gang and is securing'} the road ${between}.` }
    : { title: `Patrol has withdrawn · ${road}`, detail: `The patrol has withdrawn from the road ${between}. Their protection is no longer available.` };
  if (r.kind === 'washout' && r.blockade) return r.change === 'started'
    ? { title: `Road blocked · ${road}`, detail: `A roadblock has closed the road ${between}.` }
    : { title: `Road reopened · ${road}`, detail: `The road ${between} has reopened.` };
  if (r.kind === 'washout' && r.source === 'inspection') return r.change === 'started'
    ? { title: `Road checked · ${road}`, detail: `Found flood damage blocking the road ${between}.` }
    : { title: `Road checked · ${road}`, detail: `Found the road ${between} open again.` };
  if (r.kind === 'washout') return r.change === 'started'
    ? { title: `Road washed out · ${road}`, detail: `Flood damage has blocked the road ${between}.` }
    : { title: `Road reopened · ${road}`, detail: `The road ${between} has reopened.` };
  if (r.kind === 'bandits') return r.change === 'started'
    ? { title: `${gangName(r,r.gangId)} · ${road}`, detail: `${gangName(r,r.gangId)} are holding up caravans on the road ${between}. Keep clear.` }
    : { title: `${gangName(r,r.gangId)} moved on · ${road}`, detail: `${gangName(r,r.gangId)} have left the road ${between}.` };
  if (r.kind === 'freight_loss') return { title: `Caravan hit · ${road}`, detail: `${gangName(r,r.gangId)} robbed a convoy carrying ${GOODS[r.good]} on the road ${between}.` };
  throw new Error('Unknown radio report');
}
