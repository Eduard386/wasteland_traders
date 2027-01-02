import test from 'node:test';
import assert from 'node:assert/strict';
import {newGame,journey} from '../src/lib/playerRules.ts';
import {fieldNotes,markRoute} from '../src/lib/routeNotes.ts';
import {travelFuelCost} from '../src/lib/travel.ts';
import {postedContracts} from '../src/lib/contracts.ts';
import {localReports} from '../src/lib/intelligence.ts';
import {publishRadio} from '../src/lib/broadcasts.ts';

test('free flights keep the original campaign isolated and every city reachable',()=>{
  assert.equal(newGame(3).world.roads.length,20);
  const {world}=newGame(3,false,true);
  assert.equal(world.roads.length,90);
  const reached=new Set([world.cities[0].id]);
  for(const from of reached){
    const roads=world.roads.filter(r=>r.from===from);
    assert.equal(new Set(roads.map(r=>r.to)).size,9);
    for(const r of roads){
      assert.notEqual(r.to,from);
      assert.equal(world.roads.find(b=>b.to===from&&b.from===r.to).length,r.length);
      assert.ok(r.length>=1&&r.length<=5);
      if(r.length<=2)reached.add(r.to);
    }
  }
  assert.equal(reached.size,10);
});

test('notes follow the destination or the exact approach, persist and fade without deletion',()=>{
  const {world,player}=newGame(3,false,true);
  const [a,b]=world.roads.filter(r=>r.from===player.cityId);
  let p=player;
  for(const text of ['Patrol','Bandits','Dust storm','Caravan: Ammo','Shortage: Ammo','Surplus: Ammo','Surplus: Components'])
    p=markRoute(world,p,b.to,text);
  assert.equal(fieldNotes(p,b.to).length,6);
  const flight=journey({...world,events:[]},p,a.to);
  assert.equal(flight.player.cityId,a.to);
  const next=JSON.parse(JSON.stringify(flight.player));
  assert.deepEqual(fieldNotes(next,b.to).map(m=>m.text),['Caravan: Ammo','Shortage: Ammo','Surplus: Ammo']);
  assert.equal(fieldNotes(next,b.to)[1].fadeAt,4);
  assert.equal(fieldNotes(markRoute(flight.world,next,b.to,'Shortage: Ammo'),b.to).length,2);
});

test('reports cover a subset, patrols cover both directions, and commissions fit the tank',()=>{
  for(let seed=0;seed<10;seed++){
    const {world,player}=newGame(seed,false,true);
    const r=world.roads.find(r=>r.from===player.cityId);
    const w=publishRadio({...world,events:[{kind:'patrol',id:'reverse',routine:true,from:r.to,to:r.from,startsAt:0,endsAt:3}]});
    const local=localReports(w,r.from);
    assert.ok(local.some(m=>m.kind==='patrol'&&m.from===r.from&&m.to===r.to&&m.change==='started'));
    assert.ok(new Set(local.filter(m=>m.kind==='market').map(m=>m.cityId)).size<=5);
    const jobs=postedContracts(world,player);
    assert.ok(jobs.length<=3);
    for(const job of jobs)if(job.cityId!==player.cityId)
      assert.ok(travelFuelCost(world.roads.find(x=>x.from===player.cityId&&x.to===job.cityId),world,player)<=2);
  }
});
