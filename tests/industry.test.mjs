import assert from 'node:assert/strict';
import test from 'node:test';
import { advanceIndustry, activeBreakdown } from '../src/lib/industry.ts';
import { advanceFreight } from '../src/lib/freight.ts';
import { dailyStockUpdate, initialCityState, stockOf, stockPrice, withStock, quoteItem, exchangeStock, ensureEconomy } from '../src/lib/markets.ts';
import { publishRadio } from '../src/lib/broadcasts.ts';
import { unreadReports } from '../src/lib/intelligence.ts';
import { reportDescription } from '../src/lib/newsText.ts';
import { createWorldGraph } from '../src/lib/graph.ts';
import { initializeEvents, advanceWorld } from '../src/lib/worldEvents.ts';

const source = 'rust_town', target = 'ash_depot';
const event = { kind: 'breakdown', id: 'failure', cityId: target, good: 'fuel', startsAt: 0,
  endsAt: null, partsRequired: 6, remainingParts: 6, workDaysRemaining: 2 };
const noClosure = () => false;

function fixture(length = 2, scrap = 2) {
  const cities = [source, target].map(id => ({ id, name: id, neighbors: [], x: 0, y: 0 }));
  const roads = [{ from: source, to: target, length, risk: 0 }];
  const a = initialCityState(source, 3, 0), b = initialCityState(target, 3, 0);
  return ensureEconomy({ seed: 3, tick: 0, cities, roads, events: [{ ...event }], caravans: [],
    cityStates: { [source]: withStock(a, { ...a.stock, scrap: 22, fuel: 7 }),
      [target]: withStock(b, { ...b.stock, scrap, fuel: 16 }) } });
}

const sumScrap = w => Object.values(w.cityStates).reduce((sum,c) => sum + c.stock.scrap, 0) +
  (w.caravans ?? []).filter(c => c.good === 'scrap').reduce((sum,c) => sum+c.quantity, 0);

test('a breakdown removes output, consumes only actual available scrap and does not impose a price overlay', () => {
  const before = fixture(2, 5);
  const next = advanceIndustry(before);
  assert.equal(before.cityStates[target].stock.scrap, 5);
  assert.equal(activeBreakdown(next).remainingParts, 3);
  assert.equal(next.cityStates[target].stock.scrap, 2);
  assert.equal(next.cityStates[target].repairParts, 3);
  assert.equal(activeBreakdown(next).workDaysRemaining, 2);
  const failed = dailyStockUpdate(next.cityStates[target], 1, false, 'fuel');
  const healthy = dailyStockUpdate(next.cityStates[target], 1, false);
  assert.equal(failed.stock.fuel, 15);
  assert.equal(healthy.stock.fuel, 18);
  assert.equal(quoteItem(next.cityStates[target], 'scrap', 1, 'buy'), stockPrice(target, 'scrap', 2, 3));
  assert.equal(sumScrap(before) - sumScrap(next), 3);
});

test('deficit-derived freight carries real repair parts; closure stalls repair and no stock is created', () => {
  const start = fixture();
  let w = advanceFreight(advanceIndustry(start), noClosure);
  assert.equal(activeBreakdown(w).remainingParts, 6);
  assert.ok(w.caravans.some(c => c.good === 'scrap' && c.origin === source && c.destination === target));
  // The repair cannot progress while the convoy is stuck.
  for (let i = 0; i < 3; i++) {
    w = advanceFreight(advanceIndustry({ ...w, tick: w.tick + 1 }), () => true);
    assert.equal(activeBreakdown(w).remainingParts, 6);
    assert.equal(activeBreakdown(w).workDaysRemaining, 2);
    assert.equal(sumScrap(w), sumScrap(start));
  }
  let completed;
  for (let i = 0; i < 12 && !completed; i++) {
    const prior = activeBreakdown(w);
    w = advanceFreight(advanceIndustry({ ...w, tick: w.tick + 1 }), noClosure);
    const current = w.events.find(e => e.id === event.id);
    assert.equal(sumScrap(w) + (current.partsRequired - current.remainingParts), sumScrap(start));
    if (prior.remainingParts > 0) assert.equal(current.workDaysRemaining, prior.workDaysRemaining);
    else assert.equal(current.workDaysRemaining, prior.workDaysRemaining - 1);
    if (current.endsAt !== null) completed = current;
  }
  assert.ok(completed);
  assert.equal(completed.remainingParts, 0);
  assert.equal(completed.workDaysRemaining, 0);
  assert.equal(w.cityStates[target].repairParts, undefined);
  assert.equal(activeBreakdown(w), undefined);
});

test('outage interrupts downstream deliveries even when the producer still has reserves', () => {
  const affected = fixture(1);
  const healthy = ensureEconomy({ ...affected, events: [] });
  const normalFreight = advanceFreight(healthy, noClosure);
  const failedFreight = advanceFreight(affected, noClosure);
  assert.ok(normalFreight.caravans.some(c => c.origin === target && c.destination === source && c.good === 'fuel'));
  assert.equal(failedFreight.caravans.some(c => c.origin === target && c.good === 'fuel'), false);
  assert.equal(failedFreight.cityStates[target].stock.fuel, 16);
  const nextDay = w => {
    const next = { ...w, tick: 1, cityStates: Object.fromEntries(Object.entries(w.cityStates).map(([id,state]) =>
      [id, dailyStockUpdate(state, 1, false, activeBreakdown(w,id)?.good)])) };
    return advanceFreight(next, noClosure);
  };
  const good = nextDay(normalFreight), bad = nextDay(failedFreight);
  assert.ok(good.cityStates[source].stock.fuel > bad.cityStates[source].stock.fuel);
  assert.equal(stockPrice(source, 'fuel', good.cityStates[source].stock.fuel), 2);
  assert.equal(stockPrice(source, 'fuel', bad.cityStates[source].stock.fuel), 4);
});

test('repair-specific demand orders additional scrap and still prevents barter round-trip profit', () => {
  const w = fixture();
  // Four units already in transit cover the normal market deficit. Repair
  // demand still requires more, but the owner must wait for delivery.
  const convoy = { id:'inbound', origin:source, destination:target, good:'scrap', quantity:4,
    cityId:source, leg:{ to:target, length:2, remaining:2 } };
  const healthy = ensureEconomy({ ...w, events: [], caravans:[convoy] });
  const affected = { ...w, caravans:[convoy] };
  const healthyMoving=advanceFreight(healthy, noClosure);
  const affectedMoving=advanceFreight(affected, noClosure);
  assert.deepEqual(healthyMoving.caravans.filter(c => c.good === 'scrap').map(c=>c.id),['inbound']);
  assert.deepEqual(affectedMoving.caravans.filter(c => c.good === 'scrap').map(c=>c.id),['inbound']);
  const healthyArrived=advanceFreight({...healthyMoving,tick:1},noClosure);
  const affectedArrived=advanceFreight({...affectedMoving,tick:1},noClosure);
  assert.ok(healthyArrived.deliveries.some(d=>d.caravanId==='inbound'));
  assert.ok(affectedArrived.deliveries.some(d=>d.caravanId==='inbound'));
  assert.equal(healthyArrived.caravans.filter(c=>c.good==='scrap').length,0);
  const nextShipment=affectedArrived.caravans.filter(c=>c.good==='scrap');
  assert.equal(nextShipment.length,1);
  assert.equal(nextShipment[0].origin,source);
  assert.notEqual(nextShipment[0].id,'inbound');
  const state = withStock(affected.cityStates[target], { ...affected.cityStates[target].stock, scrap: 8 });
  assert.equal(quoteItem(state,'scrap',1,'buy'),4);
  assert.equal(stockPrice(target,'scrap',8),2);
  for (let amount=1; amount<=8; amount++) {
    const paid = quoteItem(state,'scrap',amount,'buy');
    const traded = exchangeStock(state,{}, { scrap:amount });
    assert.equal(quoteItem(traded,'scrap',amount,'sell'), paid);
    assert.deepEqual(exchangeStock(traded,{ scrap:amount },{}), state);
  }
});

test('reports announce the failure but never a fabricated completion date', () => {
  let w = publishRadio(fixture());
  const player = { reports: [], cityId: source, inv: {} };
  const started = unreadReports(w,player).find(r => r.kind === 'breakdown');
  assert.equal(started.change,'started');
  assert.equal(started.partsRequired,6);
  assert.match(reportDescription(w, started).detail, /Fuel Cells production has stopped/);
  assert.equal(w.radioReports.some(r => r.kind==='breakdown' && r.change==='ended'), false);
  w = publishRadio({ ...w, tick: 10, events: [{ ...event, endsAt: 10, remainingParts:0, workDaysRemaining:0 }] });
  assert.equal(unreadReports(w,player).some(r => r.kind==='breakdown' && r.change==='ended'), true);
  assert.equal(unreadReports({...w,tick:9},player).some(r => r.kind==='breakdown' && r.change==='ended'), false);
  w = publishRadio({ ...w, tick: 11, events: [] });
  assert.ok(unreadReports(w,player).some(r => r.kind==='breakdown' && r.change==='ended'));
});

test('seeded daily engine produces repeatable failures and repairs with coherent stock and radio history', () => {
  const { cities,roads } = createWorldGraph();
  let starts=0, finishes=0;
  for (let seed=0;seed<30;seed++) {
    let w=initializeEvents({ seed,tick:0,cities,roads,cityStates:{} },cities[0].id);
    for (let day=1;day<=50;day++) {
      const next=advanceWorld(w);
      assert.deepEqual(next, advanceWorld(JSON.parse(JSON.stringify(w))));
      const failure=activeBreakdown(next);
      if (failure) {
        assert.equal(next.cityStates[failure.cityId].repairParts ?? 0,failure.remainingParts);
        assert.ok(failure.remainingParts >= 0 && failure.remainingParts <= failure.partsRequired);
        assert.ok(failure.workDaysRemaining > 0);
        assert.equal(next.caravans.some(c => c.id === `freight:${next.tick}:${failure.cityId}` && c.good === failure.good),false);
        if (failure.startsAt === next.tick) starts++;
      }
      if (next.events.some(e => e.kind==='breakdown' && e.endsAt===next.tick)) finishes++;
      w=next;
    }
  }
  assert.ok(starts>0 && finishes>0);
});

test('player barter deliveries become actual repair inputs, not an instant scripted reward', () => {
  const before = advanceIndustry(fixture());
  const supplied = { ...before, tick: 1, cityStates: { ...before.cityStates,
    [target]: exchangeStock(before.cityStates[target], { scrap: 6 }, {}) } };
  assert.equal(activeBreakdown(supplied).remainingParts, 6);
  const installed = advanceIndustry(supplied);
  assert.equal(installed.cityStates[target].stock.scrap, 2);
  assert.equal(activeBreakdown(installed).remainingParts, 0);
  assert.equal(activeBreakdown(installed).workDaysRemaining, 2);
  assert.equal(activeBreakdown(installed).endsAt, null);
});
