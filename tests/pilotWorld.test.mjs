import {test} from 'node:test';
import assert from 'node:assert/strict';
import {statSync} from 'node:fs';
import {newGame} from '../src/lib/playerRules.ts';
import {pilotCityIds,pilotNote,tideState,tideProductionLoss,TIDE_PERIOD} from '../src/lib/pilotWorld.ts';
import {dailyStockUpdate,initialCityState,withStock,GOOD_IDS} from '../src/lib/markets.ts';
import {receiveNotebook} from '../src/lib/notebookReception.ts';
import {PILOT_DIALOGUE_BANK} from '../src/lib/pilotDialogueBank.ts';

test('pilot starts only in the two towns without changing the full graph',()=>{
  const starts=new Set();
  for(let seed=0;seed<80;seed++){
    const {world,player}=newGame(seed,true,true);
    starts.add(player.cityId);
    assert.ok(pilotCityIds.includes(player.cityId));
    assert.equal(world.cities.length,12);
    assert.ok(world.roads.some(r=>pilotCityIds.includes(r.from)&&pilotCityIds.includes(r.to)));
    assert.equal(world.roads.length,newGame(seed).world.roads.length);
  }
  assert.equal(starts.size,2);
});

test('the Hollow Tide is deterministic, forecastable and changes physical output only in affected towns',()=>{
  for(let seed=0;seed<16;seed++){
    const phases=Array.from({length:TIDE_PERIOD},(_,tick)=>tideState({seed,tick}).phase);
    assert.equal(phases.filter(p=>p==='active').length,2);
    const warning=phases.indexOf('warning');
    assert.deepEqual([1,2,3].map(i=>phases[(warning+i)%TIDE_PERIOD]),['active','active','recovery']);
    for(const [id,good] of [['rust_town','scrap'],['iron_wells','water']]){
      const tick=phases.indexOf('active'),world={seed,tick};
      const state=withStock(initialCityState(id,seed,0),Object.fromEntries(GOOD_IDS.map(g=>[g,10])));
      const normal=dailyStockUpdate(state,tick,false);
      const affected=dailyStockUpdate(state,tick,false,undefined,0,tideProductionLoss(world,id));
      assert.equal(affected.stock[good],normal.stock[good]-2);
      for(const g of GOOD_IDS.filter(g=>g!==good))assert.equal(affected.stock[g],normal.stock[g]);
      assert.equal(tideProductionLoss({seed,tick:warning},id),undefined);
      assert.equal(tideProductionLoss(world,'metal_hill'),undefined);
    }
  }
});

test('pilot notes exist locally once per phase and the full spoken lines are packaged',()=>{
  const {world,player}=newGame(12,true,true);
  const tick=Array.from({length:10},(_,i)=>i).find(tick=>tideState({...world,tick}).phase==='warning');
  const current={...world,tick},local=pilotNote(current,player.cityId);
  const once=receiveNotebook(current,player),twice=receiveNotebook(current,once);
  assert.equal(twice.journal.filter(e=>e.detail===local.detail).length,1);
  assert.equal(pilotNote(current,'metal_hill'),undefined);
  for(const city of ['port','well'])for(const phase of ['intro','warning','active','recovery']){
    const clip=Object.entries(PILOT_DIALOGUE_BANK).find(([key])=>key.startsWith('pilot-'+city+'-')&&key.endsWith('-'+phase))?.[1];
    assert.ok(clip);assert.ok(clip[1]>=0&&clip[2]>1);
    assert.ok(statSync(new URL('../public/assets/ambience/'+clip[0]+'.mp3',import.meta.url)).size>10000);
  }
});

test('Hollow Tide stalls new bulk loading without deleting stock or stopping loaded convoys',async()=>{
  const {advanceFreight}=await import('../src/lib/freight.ts');
  const {tideLoadingSuspended}=await import('../src/lib/pilotWorld.ts');
  for(const [source,good,target] of [['rust_town','scrap','dusty_oasis'],['iron_wells','water','salt_flats']]){
    const seed=12,warning=Array.from({length:10},(_,tick)=>tick).find(tick=>tideState({seed,tick}).phase==='warning');
    const make=tick=>({
      seed,tick,cities:[source,target].map(id=>({id,name:id,neighbors:[],x:0,y:0})),
      roads:[{from:source,to:target,length:2,risk:0}],
      cityStates:Object.fromEntries([source,target].map(id=>[id,withStock(initialCityState(id,seed,0),
        Object.fromEntries(GOOD_IDS.map(g=>[g,g===good?(id===source?20:0):12])))])),
      caravans:[],events:[],
    });
    const active=make(warning+1);
    assert.equal(tideLoadingSuspended(active,source,good),true);
    assert.equal(tideLoadingSuspended(active,target,good),false);
    const off=advanceFreight(active,()=>false,{hollowTideLoading:false});
    const normal=off.caravans.find(c=>c.origin===source&&c.good===good);
    assert.ok(normal);
    const on=advanceFreight(active,()=>false);
    assert.ok(!on.caravans.some(c=>c.origin===source&&c.good===good));
    assert.equal(on.cityStates[source].stock[good],20);
    const recovery=advanceFreight({...on,tick:warning+3},()=>false);
    assert.ok(recovery.caravans.some(c=>c.origin===source&&c.good===good));
    const preloaded=advanceFreight(make(warning),()=>false);
    const shipment=preloaded.caravans.find(c=>c.origin===source&&c.good===good);
    assert.ok(shipment);
    const underway=advanceFreight({...preloaded,tick:warning+1},()=>false);
    assert.equal(underway.caravans.find(c=>c.id===shipment.id).leg.remaining,1);
    const arrived=advanceFreight({...underway,tick:warning+2},()=>false);
    assert.equal(arrived.deliveries.find(d=>d.caravanId===shipment.id).quantity,shipment.quantity);
  }
});
