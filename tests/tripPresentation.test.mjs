import test from 'node:test';
import assert from 'node:assert/strict';
import { deskView } from '../src/lib/tripPresentation.ts';
import { notebookPages } from '../src/lib/notebook.ts';

test('departure notebook and inventory remain visible until committed arrival is revealed',()=>{
  const origin={tick:5}, arrival={tick:7};
  const player={cityId:'metal_hill',inv:{medicine:3},reports:[],journal:[
    {day:5,cityId:'rust_town',kind:'start'}, {day:7,cityId:'metal_hill',kind:'travel'}
  ]};
  const trip={from:'rust_town',to:'metal_hill',duration:2,departedAt:5,departureWorld:origin,departureInventory:{food:2,medicine:3},departureReports:[]};
  const frozen=deskView(arrival,player,trip);
  assert.equal(frozen.world,origin);
  assert.equal(frozen.player.cityId,'rust_town');
  assert.deepEqual(frozen.player.inv,{food:2,medicine:3});
  assert.equal(notebookPages(frozen.world,frozen.player)[0].day,5);
  assert.equal(notebookPages(arrival,player)[0].day,7);
  assert.deepEqual(deskView(arrival,player,null),{world:arrival,player});
});

test('travel presentation is gently slower without changing world days',async()=>{
  const {journeyAnimationDuration}=await import('../src/lib/tripPresentation.ts');
  assert.deepEqual([1,2,3].map(journeyAnimationDuration),[2400,3500,4600]);
});
