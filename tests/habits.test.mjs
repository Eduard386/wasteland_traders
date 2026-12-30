import assert from 'node:assert/strict';
import test from 'node:test';
import { FULL_POLICY, cargoConcentration, plan, simulatePlayer, simulateStationary } from '../scripts/player-strategies.mjs';
import { ARMS, policyFor, pairedDifference } from '../scripts/simulate-habits.mjs';
import { newGame } from '../src/lib/playerRules.ts';

test('ablation arms use identical trader policy except the declared intervention', ()=>{
  assert.deepEqual(policyFor('full'),FULL_POLICY);
  for(const [arm,changes] of Object.entries(ARMS)){
    const changed=Object.keys(FULL_POLICY).filter(k=>policyFor(arm)[k]!==FULL_POLICY[k]);
    assert.deepEqual(changed.sort(),Object.keys(changes).sort());
  }
  assert.equal(policyFor('no-notebook').guards,true);
  assert.equal(policyFor('no-notebook').detours,true);
  assert.equal(policyFor('no-detours').roadNews,true);
  assert.equal(policyFor('no-detours').guards,true);
});

test('cargo concentration measures only commercial goods, not survival provisions', ()=>{
  assert.equal(cargoConcentration({ammo:8,water:99}),1);
  assert.equal(cargoConcentration({ammo:8,scrap:8,water:99}),.5);
  assert.equal(cargoConcentration({ammo:8,scrap:8,fuel:8,medicine:8}),.25);
  assert.equal(cargoConcentration({water:5}),0);
});

test('a disabled notebook cannot change a decision even through guard estimates', ()=>{
  const {world,player}=newGame(2000);
  const road=world.roads.find(r=>r.from===player.cityId||r.to===player.cityId);
  const target=road.from===player.cityId?road.to:road.from;
  const report={id:'synthetic',kind:'bandits',from:road.from,to:road.to,day:world.tick,availableAt:world.tick,change:'started'};
  const market={id:'market-test',kind:'market',cityId:target,good:'ammo',day:world.tick,availableAt:world.tick,condition:'scarce'};
  const notes=[report,market].map(r=>({day:world.tick,cityId:player.cityId,kind:'radio',title:'',detail:'test',report:r}));
  const without={world,player:{...player,journal:[],reports:[]}};
  const withNotes={world,player:{...player,journal:notes,reports:[report,market]}};
  const p=policyFor('no-notebook');
  const outcome=s=>{
    const q=plan(s,road,'cautious',{},p);
    return q&&[q.to,q.guarded,q.score,q.trades,q.state.player.inv];
  };
  assert.ok(outcome(without));
  assert.deepEqual(outcome(without),outcome(withNotes));
});

test('no-guard intervention removes escorts, and the historical cautious policy is unchanged', ()=>{
  const a=simulatePlayer(2001,'cautious',12);
  const b=simulatePlayer(2001,'cautious',12,policyFor('no-diversity'));
  assert.deepEqual(a,b);
  const c=simulatePlayer(2001,'cautious',12,policyFor('no-guards'));
  assert.equal(c.guards,0);
  assert.equal(c.guardGoods,0);
});

test('paired effect counts discordant outcomes rather than treating cohorts as independent', ()=>{
  const rows=x=>x.map((alive,seed)=>({seed,alive}));
  const r=pairedDifference(rows([true,true,false,false]),rows([true,false,true,false]));
  assert.equal(r.onlyWith,1);assert.equal(r.onlyWithout,1);
  assert.equal(r.both,1);assert.equal(r.neither,1);assert.equal(r.deltaPP,0);
  assert.throws(()=>pairedDifference(rows([true]),[{seed:9,alive:true}]),/Unpaired seeds/);
});

test('stationary control never needs travel to reach its recorded checkpoints', ()=>{
  const a=simulateStationary(2000,10,[5,10]);
  assert.deepEqual(a,simulateStationary(2000,10,[5,10]));
  assert.ok(a.days<=10);
  assert.ok(a.snapshots[5]?.alive);
});
