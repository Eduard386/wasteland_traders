import assert from 'node:assert/strict';
import test from 'node:test';
import { activeHarvest, advanceHarvest, endedHarvest } from '../src/lib/harvest.ts';
import { advanceFreight } from '../src/lib/freight.ts';
import { ensureEconomy, initialCityState, withStock, quoteItem, exchangeStock, GOOD_IDS } from '../src/lib/markets.ts';
import { publishRadio } from '../src/lib/broadcasts.ts';
import { receiveReports, unreadReports, lastHarvestReport } from '../src/lib/intelligence.ts';
import { reportDescription } from '../src/lib/newsText.ts';
import { initializeEvents, advanceWorld } from '../src/lib/worldEvents.ts';
import { createWorldGraph } from '../src/lib/graph.ts';

const source = 'dusty_oasis', target = 'metal_hill', distant = 'ash_depot';
const harvest = {kind:'harvest',id:'harvest:test',cityId:source,startsAt:1,endsAt:4};
function fixture(water=8,food=8,extraEvents=[]) {
  const cities = [source,target,distant].map(id => ({id,name:id,neighbors:[],x:0,y:0}));
  const roads = [{from:source,to:target,length:2,risk:0},{from:target,to:distant,length:2,risk:0}];
  const cityStates = Object.fromEntries(cities.map(({id}) => {
    const state = initialCityState(id,3,1);
    const stock=Object.fromEntries(GOOD_IDS.map(g=>[g,12]));
    return [id,withStock(state,{...stock,...(id===source ? {water,food} : id===target ? {food:0} : {})})];
  }));
  return ensureEconomy({seed:3,tick:1,cities,roads,cityStates,events:[harvest,...extraEvents],caravans:[]});
}
const last = w => activeHarvest(w).lastYield;
const open = ()=>false;
const totalFood = w=>Object.values(w.cityStates).reduce((n,s)=>n+s.stock.food,0)+w.caravans.filter(c=>c.good==='food').reduce((n,c)=>n+c.quantity,0);

test('weather window generates at most two extra units a day for a real water unit, not a price override',()=>{
  const before=fixture();
  const after=advanceHarvest(before);
  assert.equal(after.cityStates[source].stock.food,10);
  assert.equal(after.cityStates[source].stock.water,7);
  assert.deepEqual(last(after),{day:1,food:2,water:1});
  assert.equal(quoteItem(before.cityStates[source],'food',1,'buy'),2);
  assert.equal(quoteItem(after.cityStates[source],'food',1,'buy'),1);
  const state=after.cityStates[source], traded=exchangeStock(state,{}, {food:3});
  assert.equal(quoteItem(state,'food',3,'buy'),quoteItem(traded,'food',3,'sell'));
  assert.deepEqual(exchangeStock(traded,{food:3},{}),state);
  assert.equal(totalFood(after)-totalFood(before),2);
  assert.deepEqual(advanceHarvest(after),after);
  assert.equal(before.cityStates[source].stock.food,8);
  assert.deepEqual(after.cityStates[target],before.cityStates[target]);
});

test('water reserve and storage capacity prevent a gift or useless water consumption',()=>{
  for (const [water,food,expected,reason] of [[4,8,0,'water'],[8,24,0,'storage'],[8,23,1,'storage']]) {
    const w=advanceHarvest(fixture(water,food));
    assert.equal(last(w).food,expected);
    assert.equal(last(w).constraint,reason);
    assert.equal(w.cityStates[source].stock.water,water-(expected>0?1:0));
    assert.equal(w.cityStates[source].stock.food,food+expected);
  }
  const fire={kind:'fire',id:'fuel-fire',cityId:source,startsAt:0,endsAt:null,
    goods:['fuel','ammo'],waterRequired:6,remainingWater:6,destroyed:{}};
  const w=advanceHarvest(fixture(10,8,[fire]));
  assert.equal(last(w).constraint,'water');
  assert.equal(last(w).food,0);
  assert.equal(w.cityStates[source].stock.water,10);
});

test('drought, fire and labour loss can erase or shrink the favorable opportunity',()=>{
  const drought={kind:'drought',id:'dry',cityId:source,startsAt:1,endsAt:3};
  const fire={kind:'fire',id:'food-fire',cityId:source,startsAt:0,endsAt:null,
    goods:['food','medicine'],waterRequired:4,remainingWater:4,destroyed:{}};
  const sickness={kind:'epidemic',id:'sick',cityId:source,startsAt:0,endsAt:null,severity:4,treatedToday:0};
  for(const [event,reason,amount] of [[drought,'drought',0],[fire,'fire',0],[sickness,'labour',0],[{...sickness,severity:2},'labour',1]]) {
    const w=advanceHarvest(fixture(20,8,[event]));
    assert.equal(last(w).constraint,reason);
    assert.equal(last(w).food,amount);
    assert.equal(w.cityStates[source].stock.water,20-(amount>0?1:0));
  }
});

test('physical new food attracts NPC freight only when a usable road exists',()=>{
  const normal=fixture();
  assert.equal(advanceFreight(normal,open).caravans.some(c=>c.good==='food'),false);
  const abundant=advanceHarvest(normal);
  let w=advanceFreight(abundant,open);
  const shipment=w.caravans.find(c=>c.origin===source && c.good==='food');
  assert.ok(shipment);
  assert.equal(shipment.destination,target);
  assert.equal(shipment.quantity,2);
  const spentFood=w.freightExpenses.filter(e=>e.good==='food').reduce((n,e)=>n+e.quantity,0);
  assert.equal(totalFood(w)+spentFood,totalFood(abundant));
  assert.equal(advanceFreight(abundant,()=>true).caravans.length,0);
  w=advanceFreight({...w,tick:2},()=>true);
  assert.equal(w.cityStates[target].stock.food,0);
  assert.equal(w.caravans.find(c=>c.id===shipment.id).leg.remaining,2);
  w=advanceFreight({...w,tick:3},open);
  w=advanceFreight({...w,tick:4},open);
  assert.equal(w.cityStates[target].stock.food,2);
  assert.equal(totalFood(w)+spentFood+w.freightExpenses.filter(e=>e.good==='food').reduce((n,e)=>n+e.quantity,0),totalFood(abundant));
});

test('harvest closing preserves the actual surplus and does not disclose the future end',()=>{
  let w=publishRadio(advanceHarvest(fixture()));
  const player={cityId:target,inv:{},reports:[]};
  assert.equal(unreadReports(w,player).some(r=>r.kind==='harvest'),true);
  assert.equal(unreadReports({...w,tick:0},player).some(r=>r.kind==='harvest'),false);
  w=publishRadio({...w,tick:2});
  const heard=receiveReports(w,player);
  const report=lastHarvestReport(heard,source);
  assert.equal(report.change,'started');
  assert.equal(report.endsAt,undefined);
  assert.equal(report.lastYield,undefined);
  assert.equal(reportDescription(w,report).detail,
    `Farmers in ${source} expect a good harvest if water, labour and storage hold out.`);
  assert.equal(unreadReports(w,{...player,cityId:distant}).some(r=>r.kind==='harvest'),false);
  const ended=publishRadio(advanceHarvest({...w,tick:4}));
  assert.equal(activeHarvest(ended),undefined);
  assert.ok(endedHarvest(ended,source));
  assert.deepEqual(ended.cityStates,w.cityStates);
  assert.equal(unreadReports(ended,heard).some(r=>r.kind==='harvest' && r.change==='ended'),true);
  assert.equal(unreadReports({...ended,tick:3},heard).some(r=>r.kind==='harvest' && r.change==='ended'),false);
  assert.equal(lastHarvestReport(receiveReports(publishRadio({...ended,tick:5,events:[]}),heard),source).change,'ended');
});

test('seeded spawning only picks food-producing cities, never a city under drought',()=>{
  let starts=0;
  for(let seed=0;seed<250;seed++){
    const before=fixture();
    const w={...before,seed,events:[]};
    const after=advanceHarvest(w);
    assert.deepEqual(after,advanceHarvest(JSON.parse(JSON.stringify(w))));
    const event=activeHarvest(after);
    if(!event) continue;
    starts++;
    assert.equal(event.cityId,source);
    assert.ok(event.endsAt-w.tick>=3 && event.endsAt-w.tick<=5);
    const dry={...w,events:[{kind:'drought',id:'dry',cityId:source,startsAt:1,endsAt:3}]};
    assert.equal(activeHarvest(advanceHarvest(dry)),undefined);
  }
  assert.ok(starts>0);
});

test('daily engine continues seeded replay and can compare a no-harvest control',()=>{
  const {cities,roads}=createWorldGraph();
  let produced=0;
  for(let seed=0;seed<10;seed++) {
    let w=initializeEvents({seed,tick:0,cities,roads,cityStates:{}},cities[0].id);
    let control=w;
    for(let day=1;day<=45;day++) {
      const next=advanceWorld(w);
      assert.deepEqual(next,advanceWorld(JSON.parse(JSON.stringify(w))));
      control=advanceWorld(control,{harvest:false});
      assert.equal(control.events.some(e=>e.kind==='harvest'),false);
      const event=activeHarvest(next);
      if(event) {
        assert.equal(event.lastYield.day,next.tick);
        assert.ok(event.lastYield.food>=0 && event.lastYield.food<=2);
        produced+=event.lastYield.food;
      }
      w=next;
    }
  }
  assert.ok(produced>0);
});
