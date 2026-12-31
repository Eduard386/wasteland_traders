// Reproducible no-player economy smoke simulation. Compare physical
// freight with disconnected warehouses under the same seeded droughts.
import { createWorldGraph } from '../src/lib/graph.ts';
import { advanceWorld, initializeEvents, isRoadClosed } from '../src/lib/worldEvents.ts';
import { caravanDelayed } from '../src/lib/freight.ts';
import { GOOD_IDS, stockPrice } from '../src/lib/markets.ts';

const seeds = Number(process.argv[2] ?? 50);
const days = Number(process.argv[3] ?? 60);
if (![seeds, days].every(n => Number.isSafeInteger(n) && n > 0)) {
  throw new Error('Usage: node scripts/simulate-economy.mjs [seed count] [days per seed]');
}
const { cities, roads } = createWorldGraph();
const counts = {
  freight: { empty: 0, dear: 0, cheap: 0, slots: 0, deliveredUnits: 0, lostUnits: 0, delayedCaravanDays: 0, breakdowns: 0, repaired: 0, outageDays: 0, waitingForPartsDays: 0, installedParts: 0, unrepairedAtEnd: 0, outbreaks: 0, transmitted: 0, recovered: 0, outbreakDays: 0, severeDays: 0, untreatedDays: 0, medicineUsed: 0, affectedAtEnd: 0, fires: 0, extinguished: 0, burningDays: 0, burnedUnits: 0, fireWaterUsed: 0, burningAtEnd: 0 },
  isolated: { empty: 0, dear: 0, cheap: 0, slots: 0, deliveredUnits: 0, lostUnits: 0, delayedCaravanDays: 0, breakdowns: 0, repaired: 0, outageDays: 0, waitingForPartsDays: 0, installedParts: 0, unrepairedAtEnd: 0, outbreaks: 0, transmitted: 0, recovered: 0, outbreakDays: 0, severeDays: 0, untreatedDays: 0, medicineUsed: 0, affectedAtEnd: 0, fires: 0, extinguished: 0, burningDays: 0, burnedUnits: 0, fireWaterUsed: 0, burningAtEnd: 0 },
};
for(const metrics of Object.values(counts))Object.assign(metrics,{
  byGood:Object.fromEntries(GOOD_IDS.map(g=>[g,{empty:0,stock:0,slots:0}])),fuelSpent:0,waterSpent:0,foodSpent:0,
  raidStarts:0,washoutStarts:0,droughtStarts:0,harvestStarts:0,convoyDays:0,operatingGoods:0,replacementScrap:0,
  outfitsDisabledDays:0,launches:0,failedContracts:0,cartReplacements:0,remainingDisabledOutfits:0,
});
for (let seed = 0; seed < seeds; seed++) {
  for (const mode of ['freight', 'isolated']) {
    const metrics = counts[mode];
    let world = initializeEvents({ seed, tick: 0, cities, roads: mode === 'freight' ? roads : [], cityStates: {} }, cities[0].id);
    for (let day = 0; day < days; day++) {
      const previous = world.events?.find(e => e.kind === 'breakdown');
      const previousFire = world.events?.find(e => e.kind === 'fire');
      world = advanceWorld(world);
      for(const e of world.events??[])if(e.startsAt===world.tick){
        if(e.kind==='bandits')metrics.raidStarts++;
        if(e.kind==='washout')metrics.washoutStarts++;
        if(e.kind==='drought')metrics.droughtStarts++;
        if(e.kind==='harvest')metrics.harvestStarts++;
      }
      metrics.convoyDays+=world.caravans?.length??0;
      for (const e of world.freightExpenses??[]) { if(e.reason==='fuel')metrics.fuelSpent+=e.quantity; if(e.reason==='provisions'&&e.good==='water')metrics.waterSpent+=e.quantity; if(e.reason==='provisions'&&e.good==='food')metrics.foodSpent+=e.quantity; }
      metrics.operatingGoods+=(world.freightExpenses??[]).filter(e=>e.reason!=='replacement').reduce((n,e)=>n+e.quantity,0);
      metrics.replacementScrap+=(world.freightExpenses??[]).filter(e=>e.reason==='replacement').reduce((n,e)=>n+e.quantity,0);
      metrics.outfitsDisabledDays+=Object.values(world.freightOutfits??{}).filter(o=>o.replacementNeeded).length;
      const failure = world.events?.find(e => e.kind === 'breakdown');
      if (failure) {
        if (failure.startsAt === world.tick) metrics.breakdowns++;
        if (failure.endsAt === world.tick) metrics.repaired++;
        if (failure.endsAt === null) {
          metrics.outageDays++;
          if (failure.remainingParts > 0) metrics.waitingForPartsDays++;
        }
        metrics.installedParts += (previous?.id === failure.id ? previous.remainingParts : failure.partsRequired) - failure.remainingParts;
      }
      for (const event of world.events.filter(e => e.kind === 'epidemic')) {
        if (event.startsAt === world.tick) { metrics.outbreaks++; if (event.sourceCityId) metrics.transmitted++; }
        else metrics.medicineUsed += event.treatedToday;
        if (event.endsAt === world.tick) metrics.recovered++;
        else {
          metrics.outbreakDays++;
          if (event.severity >= 4) metrics.severeDays++;
          if (event.startsAt < world.tick && event.treatedToday < 2) metrics.untreatedDays++;
        }
      }
      const fire = world.events.find(e => e.kind === 'fire');
      if (fire) {
        const prior = previousFire?.id === fire.id ? previousFire : undefined;
        if (fire.startsAt === world.tick) metrics.fires++;
        if (fire.endsAt === world.tick) metrics.extinguished++;
        else metrics.burningDays++;
        for (const good of fire.goods) metrics.burnedUnits += (fire.destroyed[good] ?? 0) - (prior?.destroyed[good] ?? 0);
        metrics.fireWaterUsed += (prior?.remainingWater ?? fire.waterRequired) - fire.remainingWater;
      }
      for (const state of Object.values(world.cityStates)) for (const good of GOOD_IDS) {
        const quantity = state.stock[good];
        metrics.slots++;
        if (quantity === 0) metrics.empty++;
        const goodStats=metrics.byGood[good];goodStats.slots++;goodStats.stock+=quantity;if(quantity===0)goodStats.empty++;
        const price = stockPrice(state.cityId, good, quantity, state.repairParts ?? 0, state.clinicDemand ?? 0, state.fireWater ?? 0);
        if (price === 4) metrics.dear++;
        if (price === 1) metrics.cheap++;
      }
      metrics.deliveredUnits += world.deliveries.reduce((sum, d) => sum + d.quantity, 0);
      metrics.lostUnits += world.freightLosses.filter(l => l.tick === world.tick).reduce((sum,l) => sum + l.quantity, 0);
      metrics.delayedCaravanDays += world.caravans.filter(c => caravanDelayed(world, c, r => isRoadClosed(world, r))).length;
    }
    for(const outfit of Object.values(world.freightOutfits??{})){
      metrics.launches+=outfit.launches;metrics.failedContracts+=outfit.failedContracts;
      metrics.cartReplacements+=outfit.generation-1;
      if(outfit.replacementNeeded)metrics.remainingDisabledOutfits++;
    }
    if (world.events?.some(e => e.kind === 'fire' && e.endsAt === null)) metrics.burningAtEnd++;
    metrics.affectedAtEnd += world.events?.filter(e => e.kind === 'epidemic' && e.endsAt === null).length ?? 0;
    if (world.events?.some(e => e.kind === 'breakdown' && e.endsAt === null)) metrics.unrepairedAtEnd++;
  }
}
console.log(JSON.stringify({ seeds, days, ...counts }, null, 2));
