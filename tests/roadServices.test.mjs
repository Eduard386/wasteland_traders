import assert from 'node:assert/strict';
import test from 'node:test';
import { newGame, rest, journey } from '../src/lib/playerRules.ts';
import { advanceRoadServices, commissionRoadService, currentRoadOrder, roadServiceQuote, settleRoadServices } from '../src/lib/roadServices.ts';
import { isRoadClosed } from '../src/lib/worldEvents.ts';
import { advanceFreight } from '../src/lib/freight.ts';
import { roadRisk } from '../src/lib/roadThreat.ts';
import { withStock, quoteItem } from '../src/lib/markets.ts';

const a='rust_town',b='metal_hill';
const fixture=(seed=1)=>{
  const {world,player}=newGame(seed,false);
  const road=world.roads.find(r=>r.from===a&&r.to===b);
  return {world:{...world,events:[],caravans:[],freightOrders:{day:0,orders:[]}},player:{...player,cityId:a,inv:{ammo:8,fuel:8,food:8,water:8,scrap:8,medicine:6}},road};
};
const advance=w=>advanceRoadServices({...w,tick:w.tick+1});
const freight=w=>advanceFreight(w,r=>isRoadClosed(w,r));
const convoy=(world,road)=>({...world,cityStates:{...world.cityStates,[b]:withStock(world.cityStates[b],{...world.cityStates[b].stock,medicine:0})},
  caravans:[{id:'medicine-test',origin:a,destination:b,cityId:a,good:'medicine',quantity:6,escorted:true,leg:{to:b,remaining:road.length,length:road.length,departedAt:0}}]});

test('road jobs charge actual goods only after confirmation and cannot be duplicated or resolve early',()=>{
  const {world,player,road}=fixture();
  const initial=structuredClone({world,player});
  const paid=commissionRoadService(world,player,road,'patrol');
  assert.ok(paid);
  assert.deepEqual({world,player},initial);
  assert.deepEqual(paid.player.inv,{...player.inv,ammo:6,fuel:7});
  assert.equal(paid.world.tick,world.tick);
  assert.equal(currentRoadOrder(paid.world).status,'pending');
  assert.deepEqual(advanceRoadServices(paid.world),paid.world);
  assert.equal(commissionRoadService(paid.world,paid.player,road,'raid'),null);
  const next=advance(paid.world);
  assert.equal(currentRoadOrder(next).status,'active');
  assert.equal(roadRisk(next,road),road.risk*.15);
  assert.equal(currentRoadOrder(advanceRoadServices({...next,tick:5})),undefined);
  const settled=settleRoadServices(next,paid.player);
  assert.equal(settled.roadOrderReceipts.length,1);
  assert.equal(settleRoadServices(next,settled),settled);
});

test('hidden patrol cannot be used as a free intelligence probe; invisible interference may fail',()=>{
  const {world,player,road}=fixture();
  const hidden={...world,events:[{...road,id:'hidden',kind:'patrol',startsAt:0,endsAt:4}]};
  assert.deepEqual(roadServiceQuote(world,player,road,'raid'),roadServiceQuote(hidden,player,road,'raid'));
  const paid=commissionRoadService(hidden,player,road,'raid');
  const next=advance(paid.world);
  assert.equal(next.roadOrders[0].status,'failed');
  assert.equal(paid.player.inv.ammo,6);
  assert.equal(paid.player.inv.food,7);
  assert.match(settleRoadServices(next,paid.player).journal.at(-1).detail,/failed.*Payment spent/);
});

test('road services respect faction borders, contact radius and available goods',()=>{
  const {world,player,road}=fixture();
  const border=world.roads.find(r=>r.from===a&&r.to==='iron_wells');
  assert.match(roadServiceQuote(world,player,border,'patrol').reason,/hostile border/);
  assert.match(roadServiceQuote(world,player,border,'raid').reason,/does not cross/);
  const remote=world.roads.find(r=>r.from==='iron_wells'&&r.to==='ash_depot');
  assert.equal(roadServiceQuote(world,player,remote,'raid').reason,undefined);
  assert.match(roadServiceQuote(world,player,remote,'patrol').reason,/Too far/);
  assert.match(roadServiceQuote(world,{...player,inv:{}},road,'raid').reason,/Not enough/);
  assert.match(roadServiceQuote(world,player,road,'repair').reason,/No reported/);
});

test('a real paid blockade holds a delivery, repair frees it, and repairing is immutable and once-only',()=>{
  let found;
  for(let seed=1;seed<100&&!found;seed++){
    const {world,player,road}=fixture(seed);
    const start=convoy(world,road);
    const paid=commissionRoadService(start,player,road,'blockade');
    const next=advance(paid.world);
    if(isRoadClosed(next,road))found={start,paid,next,road};
  }
  assert.ok(found);
  const {start,paid,next,road}=found;
  const control=freight({...start,tick:1});
  const held=freight(next);
  assert.equal(held.caravans.find(c=>c.id==='medicine-test').leg.remaining,road.length);
  assert.equal(held.cityStates[b].stock.medicine,0);
  assert.ok(control.cityStates[b].stock.medicine>0);
  assert.ok(quoteItem(held.cityStates[b],'medicine',1,'sell')>quoteItem(control.cityStates[b],'medicine',1,'sell'));
  const repaired=commissionRoadService(held,settleRoadServices(next,paid.player),road,'repair');
  assert.ok(repaired);
  assert.equal(currentRoadOrder(repaired.world).kind,'repair');
  assert.equal(commissionRoadService(repaired.world,repaired.player,road,'repair'),null);
  const snapshot=structuredClone(repaired.world);
  const opened=advance(repaired.world);
  assert.deepEqual(repaired.world,snapshot);
  assert.equal(isRoadClosed(opened,road),false);
  const arrival=freight(opened);
  assert.ok(arrival.cityStates[b].stock.medicine>0);
  assert.equal(arrival.deliveries.filter(d=>d.caravanId==='medicine-test').length,1);
});

test('matched actual freight outcomes show paid disruption increases loss, patrol reduces it',()=>{
  let baselineLoss=0,raidLoss=0,patrolLoss=0,raidSuccess=0,exposed=0;
  for(let seed=1;seed<=160;seed++){
    const {world,player,road}=fixture(seed);
    const start=convoy(world,road);
    const base=freight({...start,tick:1});
    const raid=commissionRoadService(start,player,road,'raid');
    const raidWorld=advance(raid.world);
    const patrol=commissionRoadService(start,player,road,'patrol');
    const patrolWorld=advance(patrol.world);
    const losses=w=>(w.freightLosses??[]).filter(l=>l.caravanId==='medicine-test').reduce((n,l)=>n+l.quantity,0);
    baselineLoss+=losses(base);
    raidLoss+=losses(freight(raidWorld));
    patrolLoss+=losses(freight(patrolWorld));
    raidSuccess+=Number(raidWorld.roadOrders[0].status==='active');
    const settled=settleRoadServices(raidWorld,raid.player);
    if(settled.reputation.north===-14)exposed++;
    assert.equal(settleRoadServices(raidWorld,settled),settled);
  }
  assert.ok(raidSuccess>90&&raidSuccess<145);
  assert.ok(exposed>40&&exposed<100);
  assert.ok(raidLoss>baselineLoss&&baselineLoss>patrolLoss);
  console.log({seeds:160,baselineLoss,raidLoss,patrolLoss,raidSuccess,exposed});
});

test('the real rest tick settles orders before freight; own closure also obstructs real travel',()=>{
  let found;
  for(let seed=1;seed<100&&!found;seed++){
    const {world,player,road}=fixture(seed);
    const paid=commissionRoadService(convoy(world,road),player,road,'blockade');
    const next=rest(paid.world,paid.player);
    if(isRoadClosed(next.world,road))found={next,road};
  }
  assert.ok(found);
  const {next,road}=found;
  assert.equal(next.player.roadOrderReceipts.length,1);
  assert.ok(next.world.caravans.some(c=>c.id==='medicine-test'));
  const trip=journey(next.world,next.player,b);
  assert.equal(trip.blockedBy,'blockade');
  assert.equal(trip.player.cityId,a);
  assert.match(trip.player.journal.at(-1).detail,/was blocked/);
});
