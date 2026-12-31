import { createRNG } from './random.ts';
import { GOOD_IDS, dailyDemand, withStock } from './markets.ts';
import type { FactionId, Inventory, Player, Road, World, WarState } from './types.ts';

export const FACTIONS: readonly FactionId[] = ['north', 'south'];
export const FACTION_NAMES: Record<FactionId, string> = { north: 'House Vareth', south: 'The Union' };
export const captureSentence = (faction: FactionId, city: string) => `${FACTION_NAMES[faction]} has taken ${city}.`;
export const rival = (faction: FactionId): FactionId => faction === 'north' ? 'south' : 'north';
// Six settlements already under House Vareth administration when the campaign begins.
const NORTH = new Set(['rust_town','metal_hill','dusty_oasis','bottle_cap_canyon','dunham','marlow']);
export const initialWar = (world: Pick<World,'cities'|'seed'>): WarState => ({
  owners: Object.fromEntries(world.cities.map(c => [c.id, NORTH.has(c.id) ? 'north' : 'south'])),
  nextAttack: 'north', nextBattleAt: 4, captures: [], offers: [],
});
export const isCircuit = (world: Pick<World,'war'>) => !!world.war?.influence;
export function initialInfluence(world:Pick<World,'cities'|'seed'>):WarState {
  const influence=Object.fromEntries(world.cities.map(c=>[c.id,createRNG(world.seed,0,`influence:${c.id}`).int(40,61)]));
  return {...initialWar(world),influence,owners:Object.fromEntries(world.cities.map(c=>[c.id,influence[c.id]>=50?'north':'south']))};
}
export const influenceOf=(world:Pick<World,'war'>,city:string)=>{
  const north=world.war?.influence?.[city]??50;
  return {north,south:100-north};
};
export function shiftInfluence(world:World,city:string,faction:FactionId,amount:number):World {
  if(!world.war?.influence)return world;
  const north=Math.max(0,Math.min(100,influenceOf(world,city).north+(faction==='north'?amount:-amount)));
  return {...world,war:{...world.war,influence:{...world.war.influence,[city]:north},owners:{...world.war.owners,[city]:north>=50?'north':'south'}}};
}
export const factionOf = (world: Pick<World,'war'>, cityId: string): FactionId | undefined => world.war?.owners[cityId];
export const relation = (player: Player, faction: FactionId): 'trusted'|'neutral'|'hostile' => {
  const value = player.reputation?.[faction] ?? 0;
  return value >= 30 ? 'trusted' : value <= -30 ? 'hostile' : 'neutral';
};
export const canEnter = (world: Pick<World,'war'>, player: Player, cityId: string) => {
  if(isCircuit(world))return true;
  const faction = factionOf(world, cityId);
  return !faction || relation(player,faction) !== 'hostile';
};
// Road annotations and paid jobs require contacts on both accessible ends.
export const canUseRoad = (world: Pick<World,'war'>, player: Player, road: Pick<Road,'from'|'to'>) =>
  canEnter(world,player,road.from) && canEnter(world,player,road.to);
export const sameFaction = (world: Pick<World,'war'>, a: string, b: string) => isCircuit(world) || !world.war || factionOf(world,a) === factionOf(world,b);
export const ownsCount = (world: Pick<World,'war'>, faction: FactionId) => Object.values(world.war?.owners ?? {}).filter(f => f === faction).length;
export const isExiled = (world: World, player: Player) => !!world.war &&
  !canEnter(world,player,player.cityId) && !world.cities.find(c=>c.id===player.cityId)?.neighbors.some(id=>canEnter(world,player,id));
export const isFront = (world: World, cityId: string) => !isCircuit(world) && !!world.war &&
  !!world.cities.find(c=>c.id===cityId)?.neighbors.some(other=>!sameFaction(world,cityId,other));

// Readiness is physical, bounded by stocks above subsistence (not abstract levels).
// All six goods matter. An unsupplied settlement cannot initiate a battle.
const ATTACK: Inventory = {water:2,food:2,fuel:2,ammo:3,scrap:1,medicine:1};
const DEFEND: Inventory = {water:1,food:1,fuel:1,ammo:2,scrap:1,medicine:1};
function available(world: World, id: string, good: typeof GOOD_IDS[number]) {
  return Math.max(0,(world.cityStates[id]?.stock[good]??0)-(
    good==='water'||good==='food' ? dailyDemand(id,good) : 0));
}
export function readiness(world: World, id: string): number {
  return GOOD_IDS.reduce((sum,g)=>sum + Math.min(2,available(world,id,g)/(ATTACK[g]! * 3)),0);
}
function supportRing(world:World,cityId:string,closed:(road:World['roads'][number])=>boolean){
  return [cityId,...world.roads.flatMap(r=>{
    const other=r.from===cityId?r.to:r.to===cityId?r.from:undefined;
    return other&&r.length<=2&&!closed(r)&&sameFaction(world,cityId,other)?[other]:[];
  }).sort()];
}
function supportAvailable(world:World,ring:string[],good:typeof GOOD_IDS[number]){
  return ring.reduce((sum,id,index)=>sum+(index===0?available(world,id,good):Math.max(0,world.cityStates[id].stock[good]-3*dailyDemand(id,good))),0);
}
function ringStrength(world:World,ring:string[]){
  // Local preparedness still matters; nearby allied reserves give limited
  // support without allowing the entire faction to fight from one stockpile.
  return readiness(world,ring[0])+.35*(ring.length>1?ring.slice(1).reduce((sum,id)=>sum+readiness(world,id),0)/(ring.length-1):0);
}
function spend(world: World, ring: string[], budget: Inventory) {
  const cityStates={...world.cityStates},spent:{cityId:string;goods:Inventory}[]=[];
  const remaining={...budget};
  for(const [index,id] of ring.entries()){
    const state=cityStates[id], stock={...state.stock},goods:Inventory={};
    for(const g of GOOD_IDS){
      const availableStock=index===0?available(world,id,g):Math.max(0,stock[g]-3*dailyDemand(id,g));
      const n=Math.min(availableStock,remaining[g]??0);
      if(n){stock[g]-=n;goods[g]=n;remaining[g]=(remaining[g]??0)-n;}
    }
    if(Object.keys(goods).length){cityStates[id]=withStock(state,stock);spent.push({cityId:id,goods});}
  }
  return {cityStates,spent};
}

// One faction gets the initiative on alternating attempts, not alternating
// victories. At most one adjacent settlement changes hands on a battle day.
export function advanceWar(world: World, closed: (road: World['roads'][number])=>boolean): World {
  const war=world.war;
  if(!war||war.influence||war.winner||world.tick<war.nextBattleAt)return world;
  const attacker=war.nextAttack;
  const rng=createRNG(world.seed,world.tick,'war:battle');
  const next: WarState={...war,nextAttack:rival(attacker),nextBattleAt:world.tick+2};
  const candidates=world.roads.flatMap(road=>{
    if(closed(road)||sameFaction(world,road.from,road.to))return [];
    const source=factionOf(world,road.from)===attacker?road.from:road.to;
    const target=source===road.from?road.to:road.from;
    if(war.captures.some(c=>c.cityId===target&&world.tick-c.day<4))return [];
    const supply=supportRing(world,source,closed),defence=supportRing(world,target,closed);
    if(!GOOD_IDS.every(g=>supportAvailable(world,supply,g)>=(ATTACK[g]??0)))return [];
    const advantage=ringStrength(world,supply)-ringStrength(world,defence);
    return [{source,target,supply,defence,advantage,score:advantage-.25*road.length+rng.next()*1.2}];
  }).sort((a,b)=>b.score-a.score);
  const battle=candidates[0];
  if(!battle)return {...world,war:next};
  const {source,target,supply,defence,advantage}=battle;
  const territory=ownsCount(world,attacker)-ownsCount(world,rival(attacker));
  // Small territory advantage is capped; a supplied smaller side can counterattack.
  const chance=Math.max(.13,Math.min(.91,.48+advantage*.09+Math.max(-.14,Math.min(.14,territory*.023))));
  const captured=rng.bool(chance);
  const a=spend(world,supply,ATTACK), d=spend({...world,cityStates:a.cityStates},defence,DEFEND);
  const cityStates=d.cityStates;
  next.lastBattle={day:world.tick,attacker,source,target,captured,spent:[...a.spent,...d.spent]};
  if(captured){
    next.owners={...war.owners,[target]:attacker};
    next.captures=[...war.captures,{day:world.tick,cityId:target,from:rival(attacker),to:attacker}];
    next.offers=war.offers.filter(o=>o.cityId!==target);
    if(Object.values(next.owners).every(f=>f===attacker))next.winner=attacker;
  }
  return {...world,cityStates,war:next};
}
