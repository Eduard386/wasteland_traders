import assert from 'node:assert/strict';
import test from 'node:test';
import { createWorldGraph } from '../src/lib/graph.ts';
import { ensureEconomy, withStock, GOOD_IDS, dailyDemand, quoteItem, exchangeStock } from '../src/lib/markets.ts';
import { marketCondition, publishMarketRumors, knownMarketRumors, freshMarketRumor, marketRumorLabel } from '../src/lib/marketRumors.ts';
import { publishRadio } from '../src/lib/broadcasts.ts';
import { unreadReports, receiveReports } from '../src/lib/intelligence.ts';
import { reportDescription } from '../src/lib/newsText.ts';
import { initializeEvents, advanceWorld } from '../src/lib/worldEvents.ts';

const source='rust_town', target='metal_hill';
function fixture(tick=1, seed=3) {
  const {cities,roads}=createWorldGraph();
  const world=ensureEconomy({seed,tick,cities,roads,cityStates:{},events:[],caravans:[],deliveries:[],freightLosses:[],radioReports:[]});
  world.cityStates=Object.fromEntries(Object.values(world.cityStates).map(state=>[
    state.cityId,withStock(state,Object.fromEntries(GOOD_IDS.map(g=>[g,6*dailyDemand(state.cityId,g)]))),
  ]));
  return world;
}
function stock(world,city,good,count) {
  const state=world.cityStates[city];
  return {...world,cityStates:{...world.cityStates,[city]:withStock(state,{...state.stock,[good]:count})}};
}
function firstObservation(world) {
  for(let seed=0;seed<100;seed++) {
    const w=publishMarketRumors({...world,seed});
    if(w.radioReports.some(r=>r.kind==='market')) return w;
  }
  throw new Error('No broadcast');
}
const listener={cityId:source,inv:{}};
const reportFor=(w,city,good)=>w.radioReports.filter(r=>r.kind==='market' && r.cityId===city && r.good===good).sort((a,b)=>b.day-a.day)[0];

test('merchant categories match red and green market prices exactly, including commitments',()=>{
  const base=fixture().cityStates[source];
  const state=n=>withStock(base,{...base.stock,water:n});
  for (const [n,condition] of [[0,'scarce'],[3,'scarce'],[4,'adequate'],[9,'adequate'],[10,'abundant'],[24,'abundant']]) {
    assert.equal(marketCondition(state(n),'water'),condition);
  }
  for(const city of Object.values(fixture().cityStates)) {
    for(const good of GOOD_IDS) for(let n=0;n<=24;n++) {
      for (const [repair,clinic,fire] of [[0,0,0],[5,2,5]]) {
        const st=withStock(city,{...city.stock,[good]:n},1,repair,clinic,fire);
        const price=quoteItem(st,good,1,'buy');
        assert.equal(marketCondition(st,good),price===1?'abundant':price===4?'scarce':'adequate');
      }
    }
  }
});

test('new shortage and surplus can share one seeded city broadcast; no normal price report',()=>{
  let seen=0,missed=0;
  for(let seed=0;seed<100;seed++){
    const base=stock(stock(stock(fixture(1,seed),target,'food',1),target,'ammo',24),target,'scrap',8);
    const before=JSON.stringify(base);
    const w=publishMarketRumors(base);
    const reports=w.radioReports.filter(r=>r.kind==='market');
    assert.ok(reports.length<=2);
    assert.deepEqual(w,publishMarketRumors(JSON.parse(before)));
    assert.deepEqual(publishMarketRumors(w),w);
    assert.equal(JSON.stringify(base),before);
    assert.deepEqual(w.cityStates,base.cityStates);
    if(!reports.length) { missed++; continue; }
    seen++;
    assert.deepEqual(reports.map(r=>[r.good,r.condition]).sort(),[['ammo','abundant'],['food','scarce']]);
    for(const r of reports) {
      assert.equal(r.condition,marketCondition(base.cityStates[r.cityId],r.good));
      assert.equal(r.availableAt,r.day);
      assert.deepEqual(Object.keys(r).sort(),['availableAt','cityId','condition','day','good','id','kind']);
    }
    assert.equal(publishMarketRumors({...w,tick:2}).radioReports.length,2);
  }
  assert.ok(seen>30 && missed>10);
});

test('routine reminders are limited to one good and normal stocks do not create reports',()=>{
  const base=fixture();
  assert.deepEqual(publishMarketRumors(base),base);
  let w=firstObservation(stock(stock(base,target,'food',1),target,'ammo',24));
  for(let day=2;day<18;day++) {
    const prev=w.radioReports.length;
    w=publishMarketRumors({...w,tick:day});
    assert.ok(w.radioReports.length-prev<=1);
  }
});

test('same-day market intelligence is geographically limited and changes only when intercepted',()=>{
  let w=firstObservation(stock(fixture(),target,'food',1));
  const remote=w.cities.find(c=>c.id!==target && !w.roads.some(r=>r.from===target && r.to===c.id || r.to===target && r.from===c.id));
  assert.ok(w.roads.some(r=>r.from===source && r.to===target || r.to===source && r.from===target));
  assert.equal(unreadReports(w,listener).length,1);
  assert.equal(unreadReports({...w,tick:0},listener).length,0);
  assert.deepEqual(knownMarketRumors(w,listener,target),[]);
  // Change the actual stock before the listener receives the news.
  w=stock({...w,tick:2},target,'food',24);
  assert.equal(unreadReports(w,{...listener,cityId:remote.id}).length,0);
  const informed=receiveReports(w,listener);
  const known=knownMarketRumors(w,informed,target);
  assert.equal(known.length,1);
  assert.equal(known[0].condition,'scarce');
  assert.equal(marketCondition(w.cityStates[target],'food'),'abundant');
  assert.equal(reportDescription(w,known[0]).detail,`${w.cities.find(c=>c.id===target).name} is short of Rations.`);
  assert.deepEqual(knownMarketRumors({tick:2},informed,target),known);
  assert.deepEqual(knownMarketRumors({tick:6},informed,target),[]);
  assert.ok(informed.reports.includes(known[0]));
});

test('shortages easing and surpluses diminishing replace older warnings, without live updates',()=>{
  for(const [initial,normal,prior,label] of [[1,12,'scarce','Shortage eased'],[24,12,'abundant','Surplus eased']]) {
    let w=firstObservation(stock(fixture(),target,'food',initial));
    const first=reportFor(w,target,'food');
    assert.equal(first.condition,prior);
    let informed=receiveReports({...w,tick:2},listener);
    w=stock({...w,tick:3},target,'food',normal);
    let recovery;
    for(let day=3;day<16;day++) {
      w=publishMarketRumors({...w,tick:day});
      recovery=reportFor(w,target,'food');
      if(recovery.condition==='adequate')break;
    }
    assert.equal(recovery.condition,'adequate');
    assert.equal(recovery.previous,prior);
    assert.equal(marketRumorLabel(recovery),label);
    assert.ok(unreadReports(w,informed).some(r=>r.id===recovery.id));
    assert.ok(!unreadReports({...w,tick:w.tick-1},informed).some(r=>r.id===recovery.id));
    informed=receiveReports({...w,tick:w.tick+1},informed);
    assert.equal(knownMarketRumors({...w,tick:w.tick+1},informed,target)[0].id,recovery.id);
    assert.equal(informed.reports.length,2);
    // A player hearing the station late receives only the latest available
    // observation rather than every already superseded headline.
    assert.deepEqual(unreadReports({...w,tick:w.tick+1},listener).map(r=>r.id),[recovery.id]);
  }
});

test('expired reports are unavailable for new reception; existing archive remains immutable',()=>{
  const w=firstObservation(stock(fixture(),target,'food',1));
  const r=reportFor(w,target,'food');
  const heard=receiveReports({...w,tick:2},listener);
  assert.equal(freshMarketRumor(5,r),true);
  assert.equal(freshMarketRumor(6,r),false);
  assert.equal(unreadReports({...w,tick:6},listener).length,0);
  assert.equal(knownMarketRumors({tick:6},heard,target).length,0);
  assert.equal(heard.reports[0].id,r.id);
});

test('reload, barter and radio publication of event news do not generate new merchant rumors',()=>{
  let w=firstObservation(stock(fixture(),target,'food',1));
  w={...w,tick:3};
  const traded=exchangeStock(w.cityStates[target],{food:8},{});
  const after={...w,cityStates:{...w.cityStates,[target]:traded}};
  assert.deepEqual(publishRadio(after).radioReports,w.radioReports);
  assert.deepEqual(receiveReports(after,listener).reports,unreadReports(after,listener));
});

test('daily engine samples after freight; report generation is deterministic and economically inert',()=>{
  const {cities,roads}=createWorldGraph();
  let starts=0;
  for(let seed=0;seed<10;seed++){
    let world=initializeEvents({seed,tick:0,cities,roads,cityStates:{}},source);
    for(let day=1;day<=40;day++){
      const next=advanceWorld(world);
      assert.deepEqual(next,advanceWorld(JSON.parse(JSON.stringify(world))));
      const withoutHistory=advanceWorld({...world,radioReports:[]});
      const {radioReports: ignored, ...physical}=next;
      const {radioReports: ignored2, ...physical2}=withoutHistory;
      assert.deepEqual(physical,physical2);
      for(const r of next.radioReports.filter(r=>r.kind==='market' && r.day===next.tick)){
        starts++;
        assert.equal(r.condition,marketCondition(next.cityStates[r.cityId],r.good));
      }
      world=next;
    }
  }
  assert.ok(starts>0);
});

test('market prose rotates by observation day, handles grouped goods and stays independent of live stock', async()=>{
  const { marketReportDetail } = await import('../src/lib/newsText.ts');
  const world=fixture();
  const initial={kind:'market',cityId:target,good:'fuel',id:'test',day:0,availableAt:0};
  const variants=[
    ['scarce',undefined,[
      'Fuel Cells are scarce in Drelan.',
      'Drelan is short of Fuel Cells.',
      'Supplies of Fuel Cells are limited in Drelan.',
    ]],
    ['abundant',undefined,[
      'Fuel Cells are plentiful in Drelan.',
      'Drelan has ample Fuel Cells.',
      'Supplies of Fuel Cells are abundant in Drelan.',
    ]],
    ['adequate','scarce',[
      'The Fuel Cells shortage has eased in Drelan.',
      'Drelan is no longer short of Fuel Cells.',
      'Supplies of Fuel Cells have recovered in Drelan.',
    ]],
    ['adequate','abundant',[
      'The Fuel Cells surplus has diminished in Drelan.',
      'Drelan no longer has a surplus of Fuel Cells.',
      'Fuel Cells supplies are back to normal in Drelan.',
    ]],
  ];
  for(const [condition,previous,phrases] of variants) {
    for(const [day,expected] of phrases.entries()){
      const report={...initial,day,condition,previous};
      assert.equal(reportDescription(world,report).detail,expected);
      assert.equal(reportDescription({...world,tick:99,cityStates:{}},report).detail,expected);
      assert.equal(reportDescription(world,{...report,day:day+3}).detail,expected);
    }
  }
  assert.equal(marketReportDetail(world,{...initial,good:'scrap',condition:'scarce'}),'Components are scarce in Drelan.');
  assert.equal(marketReportDetail(world,{...initial,good:'scrap',condition:'abundant'}),'Components are plentiful in Drelan.');
  assert.equal(marketReportDetail(world,{...initial,good:'scrap',condition:'adequate',previous:'scarce'}),'The Components shortage has eased in Drelan.');
  assert.equal(marketReportDetail(world,{...initial,condition:'scarce'},['water','food','water']),'Water and Rations are scarce in Drelan.');
  assert.equal(marketReportDetail(world,{...initial,condition:'adequate',previous:'scarce'},['water','food']),'The Water and Rations shortages have eased in Drelan.');
  assert.equal(marketReportDetail(world,{...initial,condition:'adequate',previous:'abundant'},['water','food']),'The Water and Rations surpluses have diminished in Drelan.');
});

test('merchants share market observations only within their current faction, even with a neutral player', async()=>{
  const {initialWar}=await import('../src/lib/war.ts');
  const {receiveJournalRadio}=await import('../src/lib/journal.ts');
  const world=fixture(1);
  const rival='iron_wells';
  const rumor=cityId=>({id:'market-'+cityId,kind:'market',cityId,good:'medicine',condition:'scarce',day:1,availableAt:1});
  const w={...world,war:initialWar(world),radioReports:[rumor(target),rumor(rival),
    {id:'danger',kind:'bandits',from:source,to:rival,change:'started',day:1,availableAt:1}]};
  const player={...listener,reputation:{north:0,south:0},journal:[]};
  const heard=receiveJournalRadio(w,player);
  assert.deepEqual(heard.reports.filter(r=>r.kind==='market').map(r=>r.cityId),[target]);
  assert.ok(heard.reports.some(r=>r.id==='danger'),'frontier road hazards remain legitimate radio intelligence');
  assert.ok(heard.journal.some(e=>e.report?.id==='market-'+target));
  assert.ok(!heard.journal.some(e=>e.report?.id==='market-'+rival));
  const occupied={...w,war:{...w.war,owners:{...w.war.owners,[rival]:'north'}}};
  assert.ok(unreadReports(occupied,heard).some(r=>r.id==='market-'+rival));
});
