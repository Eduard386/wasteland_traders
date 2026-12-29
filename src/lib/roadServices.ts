// Fictional paid road services. All effects use the shared road graph,
// freight and travel system; there is no directly selectable NPC cargo.
import { getRoad } from './graph.ts';
import { lastWashoutReport } from './intelligence.ts';
import { addJournal } from './journal.ts';
import { changeReputation } from './reputation.ts';
import { createRNG } from './random.ts';
import { activePatrol, activeRaid, MAX_PATROLS } from './roadThreat.ts';
import { canEnter, canUseRoad, factionOf, FACTION_NAMES, sameFaction } from './war.ts';
import { GOODS, type Inventory, type FactionId, type GoodId, type Player, type Road, type RoadServiceKind, type RoadServiceOrder, type World, type WorldEvent } from './types.ts';

export const ROAD_SERVICES: Readonly<Record<RoadServiceKind,{label:string;cost:Inventory;description:string}>> = {
  patrol:{label:'Fund ranger patrol',cost:{ammo:2,fuel:1},description:'A patrol may secure this road for four days from tomorrow. Rangers cannot patrol hostile borders.'},
  raid:{label:'Disrupt freight',cost:{ammo:2,food:1},description:'Pay a gang to disrupt this supply road for three days from tomorrow. They may fail, attack you too, or reveal your involvement.'},
  blockade:{label:'Block road',cost:{scrap:2,fuel:1},description:'Attempt a two-day closure from tomorrow. All travel and supply traffic may stop. If exposed, the local factions may turn against you.'},
  repair:{label:'Clear road',cost:{scrap:2,fuel:1},description:'Fund a crew to reopen a reported blocked road tomorrow. The payment is spent even if the road opens before work begins.'},
};
export const ROAD_SERVICE_KINDS=Object.keys(ROAD_SERVICES) as RoadServiceKind[];
const sameRoad=(a:Pick<Road,'from'|'to'>,b:Pick<Road,'from'|'to'>)=>a.from===b.from&&a.to===b.to||a.from===b.to&&a.to===b.from;
const touches=(road:Pick<Road,'from'|'to'>,city:string)=>road.from===city||road.to===city;
const hostileWork=(kind:RoadServiceKind)=>kind==='raid'||kind==='blockade';
const name=(world:World,id:string)=>world.cities.find(c=>c.id===id)?.name??id;
export const roadServiceLabel=(world:World,road:Pick<Road,'from'|'to'>)=>`${name(world,road.from)} — ${name(world,road.to)}`;
export const roadServicePayment=(cost:Inventory)=>Object.entries(cost).map(([g,n])=>`${GOODS[g as GoodId]} ×${n}`).join(', ');
const liveClosure=(world:World,road:Pick<Road,'from'|'to'>)=>(world.events??[]).find(e=>e.kind==='washout'&&sameRoad(e,road)&&e.startsAt<=world.tick&&world.tick<e.endsAt);
const liveOrder=(world:World,order:RoadServiceOrder)=>order.status==='pending'||order.status==='active'&&(order.endsAt??0)>world.tick&&(world.events??[]).some(e=>e.id===order.eventId&&(e.endsAt===null||e.endsAt>world.tick));
export const currentRoadOrder=(world:World)=>(world.roadOrders??[]).find(order=>order.status==='pending')??(world.roadOrders??[]).find(order=>liveOrder(world,order));
export function roadServiceQuote(world:World,player:Player,road:Pick<Road,'from'|'to'>,kind:RoadServiceKind):{cost:Inventory;reason?:string} {
  const service=ROAD_SERVICES[kind];
  const cost=service?.cost??{};
  const reject=(reason:string)=>({cost,reason});
  if(!service||world.war?.winner||!getRoad(road.from,road.to,world.roads)||!canEnter(world,player,player.cityId))return reject('Unavailable here.');
  if(!canUseRoad(world,player,road))return reject('Hostile territory.');
  const local=touches(road,player.cityId);
  const near=world.cities.find(c=>c.id===player.cityId)?.neighbors.some(id=>touches(road,id));
  if(!local&&!(hostileWork(kind)&&near))return reject('Too far from your contacts.');
  if((kind==='patrol'||kind==='raid')&&!sameFaction(world,road.from,road.to))return reject(kind==='patrol'?'Rangers do not patrol a hostile border.':'Faction freight does not cross this border.');
  const busy=currentRoadOrder(world);
  if(busy&&!(kind==='repair'&&busy.kind==='blockade'&&busy.status==='active'&&sameRoad(busy,road)))return reject('Another paid road job is still underway.');
  const reported=lastWashoutReport(player,road);
  if(kind==='repair'&&!(reported?.kind==='washout'&&reported.change==='started')&&!(busy?.kind==='blockade'&&busy.status==='active'&&sameRoad(busy,road)))return reject('No reported obstruction on this road.');
  if(Object.entries(cost).some(([good,n])=>(player.inv[good as GoodId]??0)<n))return reject('Not enough goods.');
  return {cost};
}

// No hidden hazard read in the quote. Actual conditions are checked only
// at the next daily step, so the menu cannot scout unseen roads for free.
export function commissionRoadService(world:World,player:Player,road:Pick<Road,'from'|'to'>,kind:RoadServiceKind):{world:World;player:Player}|null {
  const quote=roadServiceQuote(world,player,road,kind);
  if(quote.reason)return null;
  const inv={...player.inv};
  for(const [good,n] of Object.entries(quote.cost) as [GoodId,number][]){
    inv[good]=(inv[good]??0)-n;if(!inv[good])delete inv[good];
  }
  const order:RoadServiceOrder={id:`road-job:${world.tick}:${[road.from,road.to].sort().join(':')}:${kind}`,kind,from:road.from,to:road.to,origin:player.cityId,cost:{...quote.cost},status:'pending',commissionedAt:world.tick};
  return {world:{...world,roadOrders:[...(world.roadOrders??[]),order]},player:addJournal({...player,inv},{day:world.tick,kind:'memory',title:'',detail:`Paid ${roadServicePayment(order.cost)}. ${ROAD_SERVICES[kind].label}: ${roadServiceLabel(world,road)}. Work due tomorrow.`})};
}

// Tick before war and freight. A blockade is a real shared closure;
// a sponsored raid is a real shared hazard, never a guaranteed theft.
export function advanceRoadServices(world:World):World {
  if(!world.roadOrders?.length)return world;
  let events=[...(world.events??[])];
  const orders:RoadServiceOrder[]=[];
  const current=()=>({...world,events});
  for(const order of world.roadOrders){
    if(order.status==='active'){
      const event=events.find(e=>e.id===order.eventId);
      if(!event||event.endsAt!==null&&event.endsAt<=world.tick)orders.push({...order,status:'completed',endsAt:world.tick});
      else orders.push(order);
      continue;
    }
    if(order.status!=='pending'||order.commissionedAt>=world.tick){orders.push(order);continue;}
    const road=getRoad(order.from,order.to,world.roads);
    const rng=createRNG(world.seed,world.tick,order.id);
    const fail=()=>orders.push({...order,status:'failed',resolvedAt:world.tick});
    if(!road){fail();continue;}
    const closed=liveClosure(current(),road),patrol=activePatrol(current(),road),raid=activeRaid(current(),road);
    let event:WorldEvent|undefined;
    const end=(id:string)=>{events=events.map(e=>e.id===id?{...e,endsAt:world.tick}:e);};
    const timing={id:order.id,from:road.from,to:road.to,startsAt:world.tick};
    if(order.kind==='repair'){
      if(!closed){fail();continue;}
      end(closed.id);
      const repaired=orders.findIndex(o=>o.eventId===closed.id&&o.status==='active');
      if(repaired>=0)orders[repaired]={...orders[repaired],status:'completed',endsAt:world.tick};
      orders.push({...order,status:'completed',resolvedAt:world.tick,endsAt:world.tick});continue;
    }
    if(order.kind==='patrol'){
      const count=events.filter(e=>e.kind==='patrol'&&e.startsAt<=world.tick&&e.endsAt>world.tick).length;
      if(closed||patrol||!sameFaction(world,road.from,road.to)||count>=MAX_PATROLS||raid&&!rng.bool(.72)){fail();continue;}
      if(raid)end(raid.id);
      event={...timing,kind:'patrol',endsAt:world.tick+4,...(!raid?{routine:true as const}:{})};
    }else if(order.kind==='raid'){
      if(closed||patrol||raid||!sameFaction(world,road.from,road.to)||events.filter(e=>e.kind==='raiders'&&e.endsAt>world.tick).length>=2||!rng.bool(.75)){fail();continue;}
      event={...timing,kind:'raiders',endsAt:world.tick+3};
    }else{
      if(closed||patrol||!rng.bool(.8)){fail();continue;}
      event={...timing,kind:'washout',blockade:true,endsAt:world.tick+2};
    }
    events.push(event);
    // An independently seeded exposure is not a reward for helping the rival.
    const exposedTo=hostileWork(order.kind)&&rng.bool(.55)?[...new Set([factionOf(world,road.from),factionOf(world,road.to)].filter((f):f is FactionId=>!!f))]:[];
    orders.push({...order,status:'active',resolvedAt:world.tick,endsAt:event.endsAt!,eventId:event.id,exposedTo});
  }
  // Preserve active/pending and recent outcomes for settlement across travel.
  return {...world,events,roadOrders:orders.filter(o=>liveOrder(world,o)||o.commissionedAt>=world.tick-30)};
}

// Settle once on committed rest/arrival. Consequences affect entry permission
// before the traveler reaches a destination. Failure still consumes the fee.
export function settleRoadServices(world:World,player:Player):Player {
  const received=new Set(player.roadOrderReceipts??[]);
  let next=player;
  for(const order of world.roadOrders??[]){
    if(order.resolvedAt===undefined||received.has(order.id))continue;
    received.add(order.id);
    const road=roadServiceLabel(world,order);
    const detail=order.status==='failed'?`Road job failed on ${road}. Payment spent.`:
      order.kind==='repair'?`The crew reopened ${road}.`:order.kind==='patrol'?`Rangers took the paid patrol on ${road}.`:
      order.kind==='raid'?`The gang began operating on ${road}. No confirmed convoy loss.`:`The paid roadblock was set up on ${road}.`;
    next=addJournal(next,{day:world.tick,kind:'memory',title:'',detail});
    for(const faction of order.exposedTo??[]){
      next=addJournal(next,{day:world.tick,kind:'memory',title:'',detail:`${FACTION_NAMES[faction]} learned of my interference on ${road}. Relations worsened.`});
      next=changeReputation(world,next,faction,-14);
    }
  }
  return next===player?player:{...next,roadOrderReceipts:[...received].slice(-64)};
}
