import test from 'node:test';
import assert from 'node:assert/strict';
import { journeyPosition, deskView } from '../src/lib/tripPresentation.ts';
import { notebookPages } from '../src/lib/notebook.ts';

test('dot follows the actual road vertices forward and backward',()=>{
  const points=[{x:0,y:0},{x:0,y:1},{x:1,y:1}],trip={departedAt:3,duration:2};
  assert.deepEqual(journeyPosition(points,false,0,trip),points[0]);
  assert.deepEqual(journeyPosition(points,false,.5,trip),points[1]);
  assert.deepEqual(journeyPosition(points,false,1,trip),points[2]);
  assert.deepEqual(journeyPosition(points,true,0,trip),points[2]);
  assert.deepEqual(journeyPosition(points,true,.25,trip),{x:.5,y:1});
  assert.deepEqual(journeyPosition(points,true,1,trip),points[0]);
});
test('blocked trip turns before the destination and returns to the departure city',()=>{
  const points=[{x:0,y:0},{x:0,y:1},{x:1,y:1}],trip={departedAt:3,duration:2,blockedOn:3};
  assert.deepEqual(journeyPosition(points,false,.5,trip),{x:0,y:.5});
  assert.deepEqual(journeyPosition(points,false,1,trip),points[0]);
  assert.deepEqual(journeyPosition(points,true,1,trip),points[2]);
});
test('ambush stops at the real route midpoint and either continues or retraces the first half',()=>{
  const points=[{x:0,y:0},{x:0,y:1},{x:1,y:1}];
  for (const returned of [false,true]) {
    const trip={departedAt:3,duration:2,encounter:{guarded:false,returned,stolenItems:{ammo:2},phase:'paused'}};
    assert.deepEqual(journeyPosition(points,false,.5,trip),points[1]);
    assert.deepEqual(journeyPosition(points,false,.75,trip),returned ? {x:0,y:.5} : {x:.5,y:1});
    assert.deepEqual(journeyPosition(points,false,1,trip),returned ? points[0] : points[2]);
    assert.deepEqual(journeyPosition(points,true,1,trip),returned ? points[2] : points[0]);
  }
});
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
