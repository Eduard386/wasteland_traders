import assert from 'node:assert/strict';
import test from 'node:test';
import { activeFire, advanceFires, endedFire } from '../src/lib/fire.ts';
import { advanceFreight } from '../src/lib/freight.ts';
import { advanceEpidemics } from '../src/lib/epidemic.ts';
import { ensureEconomy, initialCityState, withStock, stockPrice, quoteItem, exchangeStock, GOOD_IDS } from '../src/lib/markets.ts';
import { publishRadio } from '../src/lib/broadcasts.ts';
import { unreadReports, receiveReports, lastFireReport } from '../src/lib/intelligence.ts';
import { reportDescription } from '../src/lib/newsText.ts';

const source = 'iron_wells', target = 'ash_depot', distant = 'rust_town';
const fire = { kind: 'fire', id: 'burning', cityId: target, startsAt: 0, endsAt: null,
  goods: ['fuel','ammo'], waterRequired: 6, remainingWater: 6, destroyed: {} };
const open = () => false;
function fixture(water = 0) {
  const cities = [source,target,distant].map(id => ({id,name:id,neighbors:[],x:0,y:0}));
  const roads = [{from:source,to:target,length:2,risk:0},{from:source,to:distant,length:2,risk:0}];
  const cityStates = Object.fromEntries(cities.map(({id}) => {
    const state = initialCityState(id, 3, 0);
    const stock = Object.fromEntries(GOOD_IDS.map(g => [g,12]));
    return [id,withStock(state,{...stock, water: id === source ? 24 : id === target ? water : 12,
      ...(id === target ? {fuel:16,ammo:8} : {})})];
  }));
  return ensureEconomy({seed:3,tick:0,cities,roads,cityStates,events:[fire],caravans:[]});
}
const sumWater = w => Object.values(w.cityStates).reduce((n,c) => n+c.stock.water,0)
  + w.caravans.filter(c => c.good === 'water').reduce((n,c) => n+c.quantity,0);

test('one seeded ignition destroys 50–75% (rounded up) of the same warehouse goods in one city', () => {
  let ignitions = 0;
  for (let seed=0;seed<250;seed++) {
    const before = ensureEconomy({...fixture(8),seed,tick:1,events:[]});
    const saved = JSON.stringify(before);
    const after = advanceFires(before);
    assert.deepEqual(after,advanceFires(JSON.parse(saved)));
    assert.equal(JSON.stringify(before),saved);
    const event = activeFire(after);
    if (!event) continue;
    ignitions++;
    assert.deepEqual(advanceFires(after),after);
    assert.equal(event.goods.length,2);
    assert.ok(event.waterRequired >= 4 && event.waterRequired <= 6);
    for (const state of Object.values(before.cityStates)) for (const good of GOOD_IDS) {
      const difference = state.stock[good]-after.cityStates[state.cityId].stock[good];
      if (state.cityId === event.cityId && event.goods.includes(good)) {
        assert.equal(difference,event.destroyed[good]);
        assert.ok(difference >= Math.ceil(state.stock[good]*.50));
        assert.ok(difference <= Math.ceil(state.stock[good]*.75));
      } else assert.equal(difference,0);
    }
  }
  assert.ok(ignitions > 0);
});

test('a fire consumes actual water and continues destroying stock until contained; no refund', () => {
  const before = fixture(2);
  const after = advanceFires({...before,tick:1});
  const event = activeFire(after);
  assert.equal(event.remainingWater,4);
  assert.equal(after.cityStates[target].stock.water,0);
  assert.equal(after.cityStates[target].stock.fuel,12);
  assert.equal(after.cityStates[target].stock.ammo,6);
  assert.deepEqual(event.destroyed,{fuel:4,ammo:2});
  const supplied = {...after,tick:2,cityStates:{...after.cityStates,
    [target]:exchangeStock(after.cityStates[target],{water:4},{})}};
  const recovered = advanceFires(supplied);
  assert.equal(activeFire(recovered),undefined);
  assert.equal(endedFire(recovered,target).remainingWater,0);
  assert.equal(recovered.cityStates[target].fireWater,undefined);
  assert.equal(recovered.cityStates[target].stock.water,0);
  assert.deepEqual(endedFire(recovered,target).destroyed,event.destroyed);
  assert.equal(recovered.cityStates[target].stock.fuel,12);
});

test('closed roads impede water deliveries; opening lets actual shipments extinguish the fire', () => {
  const start = fixture();
  let w = advanceFreight(start,open);
  const waterSpent = x => (x.freightExpenses??[]).filter(e=>e.good==='water').reduce((n,e)=>n+e.quantity,0);
  let provisions = waterSpent(w);
  assert.ok(w.caravans.some(c => c.good==='water' && c.destination===target));
  for (let i=0;i<3;i++) {
    w = advanceFreight(advanceFires({...w,tick:w.tick+1}),()=>true);
    assert.equal(activeFire(w).remainingWater,6);
    provisions += waterSpent(w);
    assert.equal(sumWater(w)+provisions,sumWater(start));
  }
  assert.ok(w.cityStates[target].stock.fuel < start.cityStates[target].stock.fuel);
  for (let i=0;i<12 && activeFire(w);i++) {
    w = advanceFreight(advanceFires({...w,tick:w.tick+1}),open);
    const event = w.events.find(e=>e.kind==='fire');
    provisions += waterSpent(w);
    assert.equal(sumWater(w)+event.waterRequired-event.remainingWater+provisions,sumWater(start));
  }
  assert.ok(endedFire(w,target));
});

test('fire demand affects water price and shipments but never creates risk-free barter profit', () => {
  const affected = fixture(6);
  const healthy = ensureEconomy({...affected,events:[]});
  assert.equal(advanceFreight(healthy,open).caravans.some(c=>c.good==='water' && c.destination===target),false);
  assert.ok(advanceFreight(affected,open).caravans.some(c=>c.good==='water' && c.destination===target));
  const state = affected.cityStates[target];
  assert.equal(stockPrice(target,'water',6),2);
  assert.equal(quoteItem(state,'water',1,'buy'),4);
  for (let n=1;n<=6;n++) {
    const traded=exchangeStock(state,{}, {water:n});
    assert.equal(quoteItem(traded,'water',n,'sell'),quoteItem(state,'water',n,'buy'));
    assert.deepEqual(exchangeStock(traded,{water:n},{}),state);
  }
});

test('affected goods are held locally even with exportable stocks', () => {
  const affected = fixture(8);
  const cityStates = {...affected.cityStates,[distant]:withStock(affected.cityStates[distant],{...affected.cityStates[distant].stock,fuel:0})};
  const w = {...affected,cityStates};
  const healthy = ensureEconomy({...w,events:[]});
  assert.ok(advanceFreight(healthy,open).caravans.some(c=>c.origin===target && c.good==='fuel'));
  assert.equal(advanceFreight(w,open).caravans.some(c=>c.origin===target && c.good==='fuel'),false);
});

test('fire damage can worsen the clinic shortage instead of independently rolling severity', () => {
  const base = fixture(0);
  const epidemic = {kind:'epidemic',id:'sickness',cityId:target,startsAt:0,endsAt:null,severity:3,treatedToday:0};
  const w = ensureEconomy({...base,tick:1, events:[{...fire,goods:['food','medicine']},epidemic],
    cityStates:{...base.cityStates,[target]:withStock(base.cityStates[target],{...base.cityStates[target].stock,medicine:2})}});
  const intact=advanceEpidemics(w);
  const burned=advanceEpidemics(advanceFires(w));
  assert.equal(intact.events.find(e=>e.kind==='epidemic').severity,2);
  assert.equal(burned.events.find(e=>e.kind==='epidemic').severity,4);
});

test('start and containment are dated local observations, without exact remote losses or deadlines', () => {
  const w = publishRadio({...fixture(6),tick:1,events:[{...fire,startsAt:1}]});
  const player = {cityId:source,inv:{},reports:[]};
  assert.equal(unreadReports(w,player).length,1);
  assert.equal(unreadReports({...w,tick:0},player).length,0);
  const ended = publishRadio(advanceFires({...w,tick:2}));
  const heard = receiveReports(w,player);
  const observation = lastFireReport(heard,target);
  assert.equal(observation.change,'started');
  assert.equal(observation.destroyed,undefined);
  assert.equal(observation.endsAt,undefined);
  assert.match(reportDescription(ended,observation).title,/Warehouse fire/);
  assert.equal(unreadReports(ended,{...player,cityId:distant}).length,0);
  const received = receiveReports(ended,heard);
  assert.equal(lastFireReport(received,target).change,'ended');
});
