import test from 'node:test';
import assert from 'node:assert/strict';
import { newGame, rest, barter, isBankrupt, journey, settleFirmBarter } from '../src/lib/playerRules.ts';
import { advanceNeeds, survivalOf, satisfyNeeds, survivalFailure } from '../src/lib/survival.ts';
import { acceptContract, deliverContract } from '../src/lib/contracts.ts';
import { factionOf } from '../src/lib/war.ts';
import { getRoad } from '../src/lib/graph.ts';
import { statSync } from 'node:fs';

test('waiting advances needs, consumes no fuel, and does not kill a trader at the first warning',()=>{
  let {world,player}=newGame(123);
  player={...player,inv:{fuel:5,food:2}};
  for(let i=1;i<=4;i++) {
    ({world,player}=rest(world,player));
    assert.equal(player.inv.fuel,5);
    assert.equal(isBankrupt(world,player),false);
    if(i===3)assert.equal(player.survival.notices.at(-1).kind,'missing');
    if(i===4)assert.equal(player.inv.food,1);
  }
  ({world,player}=rest(world,player));
  assert.equal(survivalFailure(player),'thirst');
  assert.equal(isBankrupt(world,player),true);
  assert.equal(rest(world,player),null);
});

test('hunger independently becomes fatal despite plentiful water',()=>{
  let p={cityId:'rust_town',inv:{water:5}};
  for(let day=1;day<=6;day++){
    p=advanceNeeds(p,day);
    assert.equal(survivalFailure(p),undefined);
  }
  p=advanceNeeds(p,7);
  assert.equal(survivalFailure(p),'hunger');
  assert.equal(p.inv.water,3);
  assert.equal(satisfyNeeds({...p,inv:{food:1}},7).survival.cause,'hunger');
});

test('a barter acquisition immediately fulfills both overdue needs, once, without advancing time',()=>{
  const {world,player}=newGame(123);
  const city=world.cityStates[player.cityId];
  city.stock={water:10,food:10,fuel:10,ammo:10,scrap:10,medicine:3};
  const thirsty={...player,inv:{medicine:10},survival:{days:{water:4,food:5},notices:[]}};
  const result=barter(world,thirsty,{medicine:5},{water:2,food:2});
  assert.ok(result);
  assert.equal(result.world.tick,world.tick);
  assert.deepEqual(result.player.inv,{medicine:5,water:1,food:1});
  assert.deepEqual(survivalOf(result.player).days,{water:0,food:0});
  assert.deepEqual(result.player.survival.notices.map(e=>[e.good,e.kind]),[['water','consumed'],['food','consumed']]);
  assert.equal(result.world.cityStates[player.cityId].stock.water,8);
  assert.equal(result.world.cityStates[player.cityId].stock.food,8);
  assert.equal(satisfyNeeds(result.player,world.tick),result.player);
  const ordinary=settleFirmBarter(world,player,{medicine:1},{water:1});
  assert.equal(ordinary.player.inv.water,player.inv.water+1);
  assert.equal(ordinary.player.survival.notices.length,0);
});

test('a delivery reward feeds a hungry trader immediately from escrow without duplicate stock',()=>{
  const {world,player}=newGame(123);
  const city=player.cityId,market=world.cityStates[city];
  market.stock.food=10;market.stock.ammo=2;
  const offer={id:'food-payment',cityId:city,faction:factionOf(world,city),good:'ammo',quantity:2,rewardGood:'food',rewardQuantity:2,offeredAt:world.tick,expiresAt:world.tick+3,strategic:false};
  const w={...world,war:{...world.war,offers:[offer]}};
  const other=w.cities.find(c=>c.id!==city&&factionOf(w,c.id)===offer.faction&&getRoad(c.id,city,w.roads)).id;
  const p={...player,cityId:other,inv:{ammo:3,water:2},survival:{days:{water:0,food:5},notices:[]}};
  const accepted=acceptContract(w,p,offer.id);
  assert.ok(accepted);
  const result=deliverContract(accepted.world,{...accepted.player,cityId:city},offer.id);
  assert.ok(result);
  assert.equal(result.player.inv.food,1);
  assert.equal(result.player.survival.days.food,0);
  assert.equal(result.player.survival.notices.at(-1).kind,'consumed');
  assert.equal(result.world.tick,w.tick);
  assert.equal(deliverContract(result.world,result.player,offer.id),null);
});

test('fatal journey stops at the actual day of death and does not arrive or consume extra days',()=>{
  const {world,player}=newGame(123);
  const safe={...world,events:[],roads:world.roads.map(r=>({...r,risk:0}))};
  const road=safe.roads.find(r=>r.from===player.cityId&&r.length>=2);
  assert.equal(getRoad(road.from,road.to,safe.roads),road);
  const p={...player,inv:{fuel:road.length,food:5},survival:{days:{water:4,food:0},notices:[]}};
  const result=journey(safe,p,road.to);
  assert.equal(result.duration,1);
  assert.equal(result.world.tick,1);
  assert.equal(result.player.cityId,p.cityId);
  assert.equal(survivalFailure(result.player),'thirst');
  assert.equal(result.player.inv.fuel,undefined);
  assert.equal(result.ambushed,false);
  assert.ok(result.fatalProgress<1);
});

test('both independent generated consumption effects ship as playable audio files',()=>{
  for(const file of ['drink-water','eat-ration']) assert.ok(statSync(new URL(`../public/assets/survival/${file}.mp3`,import.meta.url)).size>10000);
});
