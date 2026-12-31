// The player's delivered units are tagged *inside* actual warehouse stock,
// not a second inventory. Tags are conservatively removed by noncredited
// withdrawals. Only marginal units consumed by an actual crisis earn credit.
import { dailyDemand } from './markets.ts';
import type { CivicAid, CivicKind, FactionId, GoodId, Inventory, World } from './types.ts';

const militaryGoods = ['ammo','fuel'] as const;
const useful = ['medicine','scrap','food','water'] as const;
const crisis = (world:World,cityId:string,good:GoodId) => world.events?.find(e=>
  'cityId' in e && e.cityId===cityId && e.startsAt<=world.tick && e.endsAt===null &&
  (good==='medicine'&&e.kind==='epidemic'||good==='scrap'&&e.kind==='breakdown'&&e.remainingParts>0||good==='water'&&e.kind==='fire'&&e.remainingWater>0));
function aidKind(event:ReturnType<typeof crisis>):CivicKind {
  return event?.kind==='epidemic'?'clinic':event?.kind==='breakdown'?'workshop':event?.kind==='fire'?'fire':'relief';
}
const initialAid = (world:World,cityId:string,good:GoodId):CivicAid|undefined => {
  const event=crisis(world,cityId,good);
  if(event)return {id:event.id,cityId,good,kind:aidKind(event),eventId:event.id,startedAt:world.tick,tagged:0,used:0,status:'pending'};
  if((good==='water'||(!world.war?.influence&&good==='food'))&&world.cityStates[cityId].stock[good]<=dailyDemand(cityId,good)){
    return {id:`relief:${world.tick}:${cityId}:${good}`,cityId,good,kind:'relief',startedAt:world.tick,tagged:0,used:0,status:'pending'};
  }
};
const spentTagged=(tagged:number,stock:number,spent:number)=>Math.min(tagged,Math.max(0,spent-Math.max(0,stock-tagged)));

// All player barter and completed contracts pass through this function once.
// Buying goods back erases tagged units before any new credit can be claimed.
export function recordPlayerSupply(before:World,after:World,cityId:string,give:Inventory,take:Inventory):World {
  if(!before.war)return after;
  const cases=(before.civicAid??[]).map(a=>({...a}));
  for(const good of useful){
    const existing=cases.find(a=>a.cityId===cityId&&a.good===good&&a.status==='pending');
    if(existing)existing.tagged=Math.max(0,existing.tagged-(take[good]??0));
    const supplied=give[good]??0;if(!supplied)continue;
    const proposal=initialAid(before,cityId,good);
    if(!proposal&&!existing)continue;
    if(existing&&proposal?.eventId&&proposal.eventId!==existing.eventId){existing.status='expired';existing.tagged=0;}
    const active=cases.find(a=>a.cityId===cityId&&a.good===good&&a.status==='pending');
    if(!active&&(!proposal||cases.some(a=>a.id===proposal.id)))continue;
    const item=active??proposal!;
    item.tagged=Math.min(after.cityStates[cityId].stock[good],item.tagged+supplied);
    if(!active)cases.push(item);
  }
  const tags={...before.warSupplyTags};
  const local={...tags[cityId]};
  for(const good of militaryGoods){
    const n=Math.min(after.cityStates[cityId].stock[good],Math.max(0,(local[good]??0)-(take[good]??0))+(give[good]??0));
    if(n)local[good]=n;else delete local[good];
  }
  if(Object.keys(local).length)tags[cityId]=local;else delete tags[cityId];
  return {...after,civicAid:cases,warSupplyTags:tags};
}

function actualCrisisUse(before:World,after:World,aid:CivicAid,stage:CivicKind) {
  if(aid.kind!==stage||!aid.eventId)return 0;
  const old=before.events?.find(e=>e.id===aid.eventId);
  const next=after.events?.find(e=>e.id===aid.eventId);
  if(!old||!next||old.endsAt!==null)return 0;
  if(old.kind==='epidemic'&&next.kind==='epidemic')return next.treatedToday;
  if(old.kind==='breakdown'&&next.kind==='breakdown')return old.remainingParts-next.remainingParts;
  if(old.kind==='fire'&&next.kind==='fire')return old.remainingWater-next.remainingWater;
  return 0;
}
// Apply after each stock-changing stage. Non-credited losses may consume
// tagged goods (conservative, not a counterfactual world simulator).
export function accountCivicStock(before:World,after:World,stage?:CivicKind|'battle'):World {
  if(!before.civicAid?.some(a=>a.status==='pending')&&!Object.keys(before.warSupplyTags??{}).length)return after;
  const civicAid=(before.civicAid??[]).map(a=>{
    if(a.status!=='pending')return a;
    const old=before.cityStates[a.cityId].stock[a.good], stock=after.cityStates[a.cityId].stock[a.good];
    const consumed=stage&&stage!=='battle'?actualCrisisUse(before,after,a,stage):0;
    // Workshop parts are drawn only from stock above the protected reserve.
    const usable=a.kind==='workshop'&&stage==='workshop'?Math.max(0,old-2*dailyDemand(a.cityId,a.good)):old;
    const credited=spentTagged(Math.min(a.tagged,usable),usable,consumed);
    let tagged=Math.min(stock,Math.max(0,a.tagged-credited-Math.max(0,old-stock-consumed)));
    let used=a.used+credited;
    let status:CivicAid['status']='pending';
    if(a.kind==='relief'&&stage==='relief'&&after.tick>a.startedAt){
      const target=2*dailyDemand(a.cityId,a.good);
      // Verified replenishment from near-empty reserves, sustained through
      // one actual production/consumption step. Undoing the sale cannot win.
      if(stock>=target&&stock-tagged<target&&tagged>=2){
        used=tagged;status='earned';tagged=0;
      }else if(after.tick-a.startedAt>=3||!tagged)status='expired';
    }
    if(a.eventId){
      const event=after.events?.find(e=>e.id===a.eventId);
      // Public gratitude is justified by an actual effective treatment
      // day, even if more patients still need care. Workshop and fire
      // recognition require their operation to be completed.
      const oldEvent=before.events?.find(e=>e.id===a.eventId);
      if(stage==='clinic'&&event?.kind==='epidemic'&&oldEvent?.kind==='epidemic'&&event.severity<oldEvent.severity&&used>=2)status='earned';
      else if(event&&event.endsAt!==null&&event.endsAt<=after.tick)status=used>=2?'earned':'expired';
      else if(!event)status='expired';
    }
    return {...a,tagged:status==='pending'?tagged:0,used,status,...(status!=='pending'?{resolvedAt:after.tick,issuer:after.war?.owners[a.cityId]}:{})};
  });
  const warSupplyTags:Record<string,Inventory>={};
  const warSupport:Record<FactionId,{units:number;battles:number}>={north:{...before.warSupport?.north??{units:0,battles:0}},south:{...before.warSupport?.south??{units:0,battles:0}}};
  const participants=new Set<FactionId>();
  for(const [cityId,inventory] of Object.entries(before.warSupplyTags??{})){
    const local:Inventory={};
    for(const good of militaryGoods){
      const tagged=inventory[good]??0;if(!tagged)continue;
      const old=before.cityStates[cityId].stock[good],stock=after.cityStates[cityId].stock[good];
      const actual=stage==='battle'&&after.war?.lastBattle?.day===after.tick?
        after.war.lastBattle.spent.filter(s=>s.cityId===cityId).reduce((n,s)=>n+(s.goods[good]??0),0):0;
      const credited=spentTagged(tagged,old,actual),faction=before.war?.owners[cityId];
      if(credited&&faction){warSupport[faction].units+=credited;participants.add(faction);}
      const remaining=Math.min(stock,Math.max(0,tagged-credited-Math.max(0,old-stock-actual)));
      if(remaining)local[good]=remaining;
    }
    if(Object.keys(local).length)warSupplyTags[cityId]=local;
  }
  for(const faction of participants)warSupport[faction].battles++;
  return {...after,civicAid,warSupplyTags,warSupport};
}
