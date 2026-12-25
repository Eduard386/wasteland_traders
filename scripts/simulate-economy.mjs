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
  freight: { empty: 0, dear: 0, cheap: 0, slots: 0, deliveredUnits: 0, lostUnits: 0, delayedCaravanDays: 0, breakdowns: 0, repaired: 0, outageDays: 0, waitingForPartsDays: 0, installedParts: 0, unrepairedAtEnd: 0, outbreaks: 0, transmitted: 0, recovered: 0, outbreakDays: 0, severeDays: 0, untreatedDays: 0, medicineUsed: 0, affectedAtEnd: 0 },
  isolated: { empty: 0, dear: 0, cheap: 0, slots: 0, deliveredUnits: 0, lostUnits: 0, delayedCaravanDays: 0, breakdowns: 0, repaired: 0, outageDays: 0, waitingForPartsDays: 0, installedParts: 0, unrepairedAtEnd: 0, outbreaks: 0, transmitted: 0, recovered: 0, outbreakDays: 0, severeDays: 0, untreatedDays: 0, medicineUsed: 0, affectedAtEnd: 0 },
};
for (let seed = 0; seed < seeds; seed++) {
  for (const mode of ['freight', 'isolated']) {
    const metrics = counts[mode];
    let world = initializeEvents({ seed, tick: 0, cities, roads: mode === 'freight' ? roads : [], cityStates: {} }, cities[0].id);
    for (let day = 0; day < days; day++) {
      const previous = world.events?.find(e => e.kind === 'breakdown');
      world = advanceWorld(world);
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
      for (const state of Object.values(world.cityStates)) for (const good of GOOD_IDS) {
        const quantity = state.stock[good];
        metrics.slots++;
        if (quantity === 0) metrics.empty++;
        const price = stockPrice(state.cityId, good, quantity, state.repairParts ?? 0, state.clinicDemand ?? 0);
        if (price === 4) metrics.dear++;
        if (price === 1) metrics.cheap++;
      }
      metrics.deliveredUnits += world.deliveries.reduce((sum, d) => sum + d.quantity, 0);
      metrics.lostUnits += world.freightLosses.filter(l => l.tick === world.tick).reduce((sum,l) => sum + l.quantity, 0);
      metrics.delayedCaravanDays += world.caravans.filter(c => caravanDelayed(world, c, r => isRoadClosed(world, r))).length;
    }
    metrics.affectedAtEnd += world.events?.filter(e => e.kind === 'epidemic' && e.endsAt === null).length ?? 0;
    if (world.events?.some(e => e.kind === 'breakdown' && e.endsAt === null)) metrics.unrepairedAtEnd++;
  }
}
console.log(JSON.stringify({ seeds, days, ...counts }, null, 2));
