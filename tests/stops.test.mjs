import test from 'node:test';
import assert from 'node:assert/strict';
import {newGame,rest} from '../src/lib/playerRules.ts';
import {acceptContract,availableContracts,settleContracts} from '../src/lib/contracts.ts';
import {airwaves} from '../src/lib/airwaves.ts';
import {deliveryText} from '../src/lib/notebook.ts';

test('contracts last through waits and forced returns, fine applies only upon revisiting the client',()=>{
 const {world,player}=newGame(7);
 const a=player.cityId;
 const [b,c]=world.roads.filter(r=>r.from===a).map(r=>r.to);
 for(const city of [a,b]){
   const offer=availableContracts(world,player).find(o=>o.cityId===city);
   assert.ok(offer);
   assert.doesNotMatch(deliveryText(world,offer),/days to deliver/);
   let run=acceptContract(world,{...player,inv:{water:30}},offer.id);
   for(let i=0;i<8;i++)run=rest(run.world,run.player);
   assert.equal(run.player.contracts.length,1);
   assert.equal(settleContracts(run.world,run.player,a).player.contracts.length,1);
   if(city===b)assert.equal(settleContracts(run.world,{...run.player,cityId:b},a).player.contracts.length,1);
   const skipped=settleContracts(run.world,{...run.player,cityId:c},a);
   assert.equal(skipped.player.contracts.length,0);
   assert.equal(skipped.player.fines[city][offer.good],1);
   const unpaid=settleContracts(skipped.world,{...skipped.player,cityId:city,inv:{}},c);
   assert.equal(unpaid.player.fines[city][offer.good],1);
   const paid=settleContracts(unpaid.world,{...unpaid.player,inv:{[offer.good]:3}},c);
   assert.equal(paid.player.inv[offer.good],2);
   assert.equal(paid.player.fines[city],undefined);
 }
});
test('Dusk silences convoy sightings and the reopening forecast precedes 17',()=>{
 const {world,player}=newGame(1);
 const convoy={kind:'text',key:'convoy',text:'test',speech:{parts:['destination-metal_hill','cargo-water']}};
 const messages=airwaves({...world,tick:21},{...player,signalDay:21},[convoy],0);
 assert.deepEqual(messages.map(x=>x.key),['pad/12','flight17']);
 assert.ok(messages[0].startsAt<messages[1].startsAt);
});
