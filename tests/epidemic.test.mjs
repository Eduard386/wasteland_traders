import assert from 'node:assert/strict';
import test from 'node:test';
import { activeEpidemic, advanceEpidemics, transmitAtArrival } from '../src/lib/epidemic.ts';
import { advanceFreight } from '../src/lib/freight.ts';
import { initialCityState, ensureEconomy, withStock, dailyStockUpdate, quoteItem, exchangeStock } from '../src/lib/markets.ts';
import { createWorldGraph } from '../src/lib/graph.ts';
import { advanceWorld, initializeEvents } from '../src/lib/worldEvents.ts';
import { publishRadio } from '../src/lib/broadcasts.ts';
import { unreadReports, receiveReports, lastEpidemicReport } from '../src/lib/intelligence.ts';
import { reportDescription } from '../src/lib/newsText.ts';
const source = 'bottle_cap_canyon', target = 'ash_depot';
const outbreak = { id:'outbreak', kind:'epidemic', cityId:target, startsAt:0, endsAt:null, severity:3, treatedToday:0 };
const road = { from:source, to:target, length:2, risk:0 };
const clear = () => false;
function fixture(medicine=0, seed=1) {
  const cities = [source,target].map(id => ({ id,name:id,neighbors:[], x:0,y:0 }));
  const a=initialCityState(source,seed,0), b=initialCityState(target,seed,0);
  return ensureEconomy({ seed,tick:1,cities,roads:[road],events:[{...outbreak}],caravans:[],
    cityStates:{ [source]:withStock(a,{...a.stock,medicine:24}),
      [target]:withStock(b,{...b.stock,medicine,fuel:15,water:6,food:6}) } });
}

test('medicine consumption is physical; destruction outruns recovery and production falls', () => {
  const dry = fixture(0);
  const worse = advanceEpidemics(dry);
  assert.equal(activeEpidemic(worse,target).severity,5);
  assert.equal(worse.cityStates[target].stock.medicine,0);
  assert.equal(activeEpidemic(dry,target).severity,3);
  const partial = advanceEpidemics(fixture(1));
  assert.equal(activeEpidemic(partial,target).severity,3);
  assert.equal(partial.cityStates[target].stock.medicine,0);
  const scarce = fixture(1);
  scarce.cityStates[target] = withStock(scarce.cityStates[target],{...scarce.cityStates[target].stock,water:2});
  assert.equal(activeEpidemic(advanceEpidemics(scarce),target).severity,4);
  const supplied=fixture(6);
  const treated=advanceEpidemics(supplied);
  assert.equal(activeEpidemic(treated,target).severity,2);
  assert.equal(treated.cityStates[target].stock.medicine,4);
  const healthy=dailyStockUpdate(supplied.cityStates[target],1,false);
  const sick=dailyStockUpdate(worse.cityStates[target],1,false,undefined,5);
  assert.equal(healthy.stock.fuel,19);
  assert.equal(sick.stock.fuel,17);
  // Industry and drought still combine with illness; no positive override.
  assert.equal(dailyStockUpdate(worse.cityStates[target],1,true,'fuel',5).stock.fuel,14);
});

test('player-supplied medicine and recovery restore output but not inventory', () => {
  let w=fixture();
  w={...w,cityStates:{...w.cityStates,[target]:exchangeStock(w.cityStates[target],{medicine:6},{})}};
  assert.equal(activeEpidemic(w,target).severity,3);
  for(let i=0;i<3;i++) {
    w=advanceEpidemics({...w,tick:i+1});
    assert.equal(w.cityStates[target].stock.medicine,4-2*i);
  }
  assert.equal(activeEpidemic(w,target),undefined);
  assert.equal(w.events[0].endsAt,3);
  assert.equal(w.cityStates[target].clinicDemand,undefined);
  assert.equal(w.cityStates[target].stock.fuel,15);
});

test('clinic demand attracts more real shipments and uses symmetric marginal barter quotes', () => {
  const w=fixture(12);
  const healthy=ensureEconomy({...w,events:[]});
  assert.equal(quoteItem(w.cityStates[target],'medicine',1,'buy'),4);
  assert.equal(quoteItem(healthy.cityStates[target],'medicine',1,'buy'),2);
  const prior=w.cityStates[target];
  for(let count=1;count<=12;count++){
    const after=exchangeStock(prior,{}, {medicine:count});
    assert.equal(quoteItem(prior,'medicine',count,'buy'),quoteItem(after,'medicine',count,'sell'));
  }
  const normal=advanceFreight(healthy,clear);
  const emergency=advanceFreight(w,clear);
  assert.ok(emergency.caravans.some(c=>c.good==='medicine' && c.destination===target));
  assert.ok(!normal.caravans.some(c=>c.good==='medicine' && c.destination===target));
});

test('only a real exposed arrival can spread; blocked leg cannot and reload is reproducible', () => {
  let successes=0, failures=0;
  for(let seed=0;seed<100;seed++){
    // Deliberately use a known exposed convoy travelling from source to the
    // previously healthy target; it need not be carrying medicine.
    let w=fixture(12,seed);
    w=ensureEconomy({...w,events:[{...outbreak,cityId:source}],caravans:[
      {id:'exposed',origin:source,destination:target,good:'food',quantity:2,cityId:source,leg:{to:target,length:2,remaining:2,exposure:3}}]});
    const blocked=advanceFreight({...w,tick:2},()=>true);
    assert.equal(activeEpidemic(blocked,target),undefined);
    assert.equal(blocked.caravans[0].leg.remaining,2);
    const moving=advanceFreight({...blocked,tick:3},clear);
    assert.equal(activeEpidemic(moving,target),undefined);
    const arriving={...moving,tick:4};
    const result=advanceFreight(arriving,clear);
    assert.deepEqual(result,advanceFreight(JSON.parse(JSON.stringify(arriving)),clear));
    const spread=activeEpidemic(result,target);
    if(spread){
      successes++;
      assert.equal(spread.sourceCityId,source);
      assert.equal(spread.startsAt,4);
      assert.equal(result.cityStates[target].clinicDemand,2);
      const announced=publishRadio(result);
      const player={cityId:source,inv:{},reports:[]};
      assert.equal(lastEpidemicReport(player,target),undefined);
      assert.ok(unreadReports(announced,player).some(r=>r.kind==='epidemic' && r.cityId===target));
      assert.ok(!unreadReports({...announced,tick:3},player).some(r=>r.kind==='epidemic' && r.cityId===target));
      const heard=receiveReports(announced,player);
      const report=lastEpidemicReport(heard,target);
      assert.equal(report.sourceCityId,source);
      assert.match(reportDescription(announced,report).detail,/arrival of a convoy/);
    } else failures++;
    assert.equal(activeEpidemic(transmitAtArrival(w,'clean',source,target),target),undefined);
  }
  assert.ok(successes>0 && failures>0);
});

test('long seeded worlds preserve distinct outbreaks, clinic consumption and physical exposure', () => {
  const {cities,roads}=createWorldGraph();
  let starts=0,spread=0,ends=0;
  for(let seed=0;seed<40;seed++){
    let w=initializeEvents({seed,tick:0,cities,roads,cityStates:{}},cities[0].id);
    for(let day=1;day<=60;day++){
      const next=advanceWorld(w);
      assert.deepEqual(next,advanceWorld(JSON.parse(JSON.stringify(w))));
      const active=next.events.filter(e=>e.kind==='epidemic' && e.endsAt===null);
      assert.equal(new Set(active.map(e=>e.cityId)).size,active.length);
      for(const e of active){
        assert.ok(e.severity>=1 && e.severity<=6);
        assert.ok(e.treatedToday>=0 && e.treatedToday<=2);
        if(e.startsAt===day){starts++; if(e.sourceCityId) spread++;}
      }
      for(const city of cities) assert.equal(next.cityStates[city.id].clinicDemand ?? 0,active.some(e=>e.cityId===city.id)?2:0);
      ends+=next.events.filter(e=>e.kind==='epidemic' && e.endsAt===day).length;
      w=next;
    }
  }
  assert.ok(starts>0 && spread>0 && ends>0);
});

test('closing the medicine route delays treatment; reopening allows recovery inputs, not a magical cure', () => {
  let open=fixture(), blocked=open;
  for(let tick=1;tick<=4;tick++){
    open=advanceFreight(advanceEpidemics({...open,tick}),clear);
    blocked=advanceFreight(advanceEpidemics({...blocked,tick}),()=>true);
  }
  assert.equal(activeEpidemic(open,target).treatedToday,2);
  assert.equal(activeEpidemic(blocked,target).treatedToday,0);
  assert.ok(activeEpidemic(open,target).severity < activeEpidemic(blocked,target).severity);
  assert.equal(blocked.cityStates[target].stock.medicine,0);
  assert.equal(blocked.caravans.length,0);
  for(let tick=5;tick<=8;tick++) blocked=advanceFreight(advanceEpidemics({...blocked,tick}),clear);
  assert.equal(activeEpidemic(blocked,target).treatedToday,2);
  assert.ok(activeEpidemic(blocked,target).severity<6);
});

test('departing a sick city records exposure on the physical leg', () => {
  const w=fixture(0);
  const affected=ensureEconomy({...w,events:[{...outbreak,cityId:source}]});
  const next=advanceFreight(affected,clear);
  const departing=next.caravans.find(c=>c.origin===source);
  assert.ok(departing);
  assert.equal(departing.leg.exposure,3);
});
