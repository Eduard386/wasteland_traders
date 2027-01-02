import { needsProvision } from './survival.ts';
import { GOOD_IDS, WAREHOUSE_CAPACITY, quoteBasket, quoteItem, stockOf } from './markets.ts';
import { canExchangeStock, canTrade } from './playerRules.ts';
import { createRNG } from './random.ts';
import { GOODS, type CityState, type GoodId, type Inventory, type Player, type World } from './types.ts';

export const MAX_LIVE_OFFERS = 5;
export const OFFER_INTERVAL_MS = 2400;
export const TRADE_CONFIRMATION_MS = 3400;
export type OfferStatus = 'announcing' | 'active' | 'declined' | 'dealt' | 'expired';
export interface BazaarOffer {
  id: string;
  cityId: string;
  day: number;
  give: Inventory;
  take: Inventory;
  speaker: number;
  status: OfferStatus;
  revealedAt?: number;
}

interface MerchantProfile {
  preferred: readonly GoodId[];
  limit: number;
  generosity: number;
  compound: number;
  bulk: number;
}
// These actor indices refer to the established six AI voices. Their
// commercial personality is independent from the availability of recordings.
export const MERCHANTS: readonly MerchantProfile[] = [
  {preferred:['fuel','scrap'],limit:4,generosity:.82,compound:.25,bulk:.42},
  {preferred:['water','food'],limit:6,generosity:.99,compound:.38,bulk:.17},
  {preferred:['food','ammo'],limit:5,generosity:.90,compound:.43,bulk:.70},
  {preferred:['medicine','scrap'],limit:5,generosity:.86,compound:.65,bulk:.40},
  {preferred:['ammo','fuel'],limit:4,generosity:.70,compound:.18,bulk:.65},
  {preferred:['medicine','water'],limit:6,generosity:.96,compound:.50,bulk:.25},
] as const;
export const liveOffer = (o: BazaarOffer) => o.status === 'active' || o.status === 'announcing';
export const offerBasket = (o: BazaarOffer): { give: Inventory; take: Inventory } => ({give:o.give,take:o.take});
const entries = (basket: Inventory) => GOOD_IDS.filter(g=>(basket[g]??0)>0).map(g=>[g,basket[g]!] as const);
const size = (basket: Inventory) => entries(basket).length;
const quantity = (basket:Inventory) => entries(basket).reduce((a,[,n])=>a+n,0);
const quantityDirection=(c:Pick<BazaarOffer,'give'|'take'>)=>Math.sign(quantity(c.take)-quantity(c.give));
const basketKey = (basket:Inventory) => entries(basket).map(([g,n])=>`${g}:${n}`).join('+');
export const offerKey = (o: Pick<BazaarOffer,'give'|'take'>) => {
  const a=basketKey(o.give),b=basketKey(o.take);
  return size(o.give)===1&&size(o.take)===1?`${a}:${b}`:`${a}>${b}`;
};
const list = (values:string[]) => values.length<=1?values.join(''):values.length===2?values.join(' and '):`${values.slice(0,-1).join(', ')}, and ${values.at(-1)}`;
const textBasket = (basket:Inventory) => list(entries(basket).map(([g,n])=>`x${n} ${GOODS[g]}`));
export const offerText = (o: BazaarOffer) => `Get ${textBasket(o.take)} for ${textBasket(o.give)}.`;
const firstNames=[['Hale','Caleb','Eli','Orson','Vern','Jonas','Bram','Wade','Levi','Gus','Silas','Roy'],['Nora','Mae','Ruth','June','Mara','Ivy','Tess','Clara','Ada','Rose','Eva','Mabel']];
export function merchantName(cityId:string,speaker:number):string {
  // Same face/name on return to the same settlement, including after capture.
  const names=firstNames[speaker%2];
  const base=createRNG(0,0,`merchant-names:${cityId}`).int(0,names.length);
  return names[(base+Math.floor(speaker/2)*4)%names.length];
}
function spokenGood(good: GoodId, count: number): string {
  const units: Record<GoodId, [string,string]> = {
    water: ['supply bundle','supply bundles'], food: ['textile roll','textile rolls'],
    fuel: ['fuel cell','fuel cells'], ammo: ['ammo pack','ammo packs'],
    medicine: ['medpack','medpacks'], scrap: ['component kit','component kits'],
  };
  return `${count} ${units[good][count === 1 ? 0 : 1]}`;
}
const spokenBasket = (basket:Inventory) => list(entries(basket).map(([g,n])=>spokenGood(g,n)));
// Full utterance, no separate recorded words or mismatched actor recordings.
export function offerSpeech(o: BazaarOffer): string {
  const give=spokenBasket(o.give),take=spokenBasket(o.take);
  return [
    `I've got ${take}. Give me ${give} and we have a deal.`,
    `Hey, friend! How about ${take} for ${give}?`,
    `I need ${give}. I can offer ${take} in return.`,
    `I'll trade you ${take} for ${give}. Make it quick.`,
    `Listen. ${take} for ${give}. That's my price.`,
    `Look, I can spare ${take} if you bring me ${give}.`,
  ][o.speaker%MERCHANTS.length];
}
export const offersRations=(o:BazaarOffer) => (o.take.water??0)+(o.take.food??0)>0;
export function offerAvailable(world: World, player: Player, offer: BazaarOffer): boolean {
  const {give,take}=offerBasket(offer);
  return offer.cityId===player.cityId && offer.day===world.tick && canExchangeStock(world,player,give,take);
}
export function refreshOffers(world: World, player: Player, offers: readonly BazaarOffer[]): BazaarOffer[] {
  return offers.map(o => liveOffer(o) && !offerAvailable(world,player,o)
    ? {...o,status:'expired',revealedAt:o.revealedAt??0} : o);
}
type Candidate={give:Inventory; take:Inventory; value:number; budget:number; key:string};
const paymentCap=(city:CityState,player:Player,good:GoodId)=>Math.min(player.inv[good]??0,WAREHOUSE_CAPACITY-city.stock[good]);

// Positive affordable target goods are deliberately independent of voice assets
// and merchant preferences. Enumerate all one-good payments, two-good payments,
// plus an all-goods fallback for tiny fragmented cargo. The latter makes every
// individually affordable stocked good reachable, not only ones with audio.
const candidateCache=new WeakMap<World,WeakMap<Player,Candidate[]>>();
export function bazaarCandidates(world:World,player:Player):Candidate[] {
  const existing=candidateCache.get(world)?.get(player);
  if(existing)return existing;
  const city=world.cityStates[player.cityId];
  if(!city)return [];
  const stock=stockOf(city);
  const caps=Object.fromEntries(GOOD_IDS.map(g=>[g,paymentCap(city,player,g)])) as Record<GoodId,number>;
  const pays:Inventory[]=[];
  for(const g of GOOD_IDS){
    for(let n=1;n<=caps[g];n++)pays.push({[g]:n});
  }
  for(let i=0;i<GOOD_IDS.length;i++)for(let j=i+1;j<GOOD_IDS.length;j++){
    const a=GOOD_IDS[i],b=GOOD_IDS[j];
    // Frequent small mixed payments; allow larger lots via the complete
    // single-good space and the coverage fallback below.
    for(let n=1;n<=Math.min(caps[a],6);n++)for(let m=1;m<=Math.min(caps[b],6);m++)pays.push({[a]:n,[b]:m});
  }
  const values=new Map<GoodId,number[]>();
  for(const g of GOOD_IDS)values.set(g,Array.from({length:stock[g]+1},(_,i)=>quoteItem(city,g,i,'buy')));
  const maxBuy=(g:GoodId,budget:number,max=stock[g])=>{
    const prices=values.get(g)!;
    let n=0;while(n<max&&prices[n+1]<=budget)n++;
    return n;
  };
  const result:Candidate[]=[];const seen=new Set<string>();
  const add=(give:Inventory,take:Inventory,budget:number)=>{
    const key=offerKey({give,take});
    if(seen.has(key)||!canTrade(world,player,give,take))return;
    seen.add(key);result.push({give,take,budget,value:quoteBasket(city,take,'buy'),key});
  };
  for(const give of pays){
    const budget=quoteBasket(city,give,'sell');
    if(!budget)continue;
    const targets=GOOD_IDS.filter(g=>!give[g]&&stock[g]>0);
    for(const g of targets){
      // Near-market or poorer firm proposals, and common small unit counts.
      const best=maxBuy(g,budget);
      if(!best)continue;
      const counts=new Set([best,maxBuy(g,Math.floor(budget*.85)),maxBuy(g,Math.floor(budget*.7)),Math.min(best,2),1]);
      if(best>=4)counts.add(4);
      for(const n of counts)if(n>0)add(give,{[g]:n},budget);
    }
    // Two different received goods. Limit one side to two possible quantities
    // to keep the candidate space bounded even with six full piles.
    if(size(give)===1&&quantity(give)<=8){
      for(let i=0;i<targets.length;i++)for(let j=i+1;j<targets.length;j++){
        const a=targets[i],b=targets[j];
        for(const n of [1,2]){
          if(stock[a]<n)continue;
          const remaining=budget-values.get(a)![n];
          const m=maxBuy(b,remaining);
          if(m>0){
            add(give,{[a]:n,[b]:m},budget);
            if(m>1)add(give,{[a]:n,[b]:Math.max(1,Math.floor(m*.7))},budget);
          }
        }
      }
    }
  }
  // Even if all the player's value is fragmented across several goods, a
  // stocked target with affordable marginal price must not be excluded.
  for(const target of GOOD_IDS){
    if(!stock[target]||result.some(c=>c.take[target]))continue;
    const give:Inventory={};let budget=0;
    const price=values.get(target)![1];
    for(const g of GOOD_IDS){
      if(g===target)continue;
      for(let n=1;n<=caps[g]&&budget<price;n++){
        budget+=quoteItem(city,g,n,'sell')-quoteItem(city,g,n-1,'sell');give[g]=n;
      }
      if(budget>=price)break;
    }
    if(budget>=price)add(give,{[target]:1},budget);
  }
  let byPlayer=candidateCache.get(world);
  if(!byPlayer){byPlayer=new WeakMap();candidateCache.set(world,byPlayer);}
  byPlayer.set(player,result);
  return result;
}

export function proposeBazaarOffer(world: World, player: Player, offers: readonly BazaarOffer[], sequence: number, requested:GoodId|null=null): BazaarOffer | null {
  if(offers.filter(liveOffer).length>=MAX_LIVE_OFFERS||offers.some(o=>o.status==='announcing'))return null;
  const used=new Set(offers.filter(liveOffer).concat(offers.filter(o=>o.status==='declined').slice(-15)).map(offerKey));
  let candidates=bazaarCandidates(world,player).filter(c=>!used.has(c.key));
  const f=player.flight;
  if(f?.day===world.tick&&!f.receipt&&!requested&&!offers.some(liveOffer)){
    const buyers=candidates.filter(c=>c.give[f.cargo]);if(buyers.length)candidates=buyers;
  }
  if(!candidates.length)return null;
  const rng=createRNG(world.seed,world.tick,`bazaar:${player.cityId}:${sequence}`);
  const targetGoods=GOOD_IDS.filter(g=>candidates.some(c=>c.take[g]));
  const covered=new Set(offers.flatMap(o=>entries(o.take).map(([g])=>g)));
  const uncovered=targetGoods.filter(g=>!covered.has(g));
  const rations=targetGoods.filter(g=>g==='water');
  const urgent=rations.filter(g=>(g==='water'||g==='food')&&needsProvision(player,g));
  // Make survival offers possible even if the player requested another good.
  const circuit=!!world.war?.influence;
  // Choose unit counts independently of any merchant premium.
  const draw=circuit?rng.next():0;
  const direction=draw<.53?1:draw<.80?0:-1;
  const matching=(goods:GoodId[])=>goods.filter(g=>candidates.some(c=>c.take[g]&&quantityDirection(c)===direction&&c.value/c.budget>=.85));
  const varied=circuit?matching(targetGoods):[];
  const uncoveredVaried=varied.filter(g=>uncovered.includes(g));
  const preferredTargets=uncoveredVaried.length?uncoveredVaried:varied.length?varied:uncovered.length?uncovered:targetGoods;
  const target=requested&&targetGoods.includes(requested)&&rng.bool(.72)?requested:
    urgent.length?rng.choice(urgent):
      rng.choice(preferredTargets);
  let targetPool=candidates.filter(c=>c.take[target]);
  if(circuit){
    const strongest=Math.max(...targetPool.map(c=>c.value/c.budget));
    // Retain expensive but necessary goods; avoid artificially poor bids
    // just to hit a unit-count target.
    const fair=targetPool.filter(c=>c.value/c.budget>=Math.min(.85,strongest));
    const varied=fair.filter(c=>quantityDirection(c)===direction);
    targetPool=varied.length?varied:fair;
  }
  // One opportunity per city/day. Declining indefinitely cannot farm premiums.
  const specialSlot=createRNG(world.seed,world.tick,`premium:${player.cityId}`).int(0,20);
  if(circuit&&sequence===specialSlot){
    const city=world.cityStates[player.cityId];
    const specials:Candidate[]=[];
    for(const c of candidates){
      if(!c.take[target]||quantity(c.take)>5)continue;
      const take={...c.take,[target]:c.take[target]+1};
      const value=quoteBasket(city,take,'buy');
      if(value*100<c.budget*108||value*100>c.budget*120)continue;
      const key=offerKey({give:c.give,take});
      if(!used.has(key)&&canExchangeStock(world,player,c.give,take))
        specials.push({...c,take,key,value});
    }
    if(specials.length)targetPool=specials;
  }
  const actors=MERCHANTS.map((m,i)=>({m,i,spent:offers.filter(o=>o.speaker===i).length})).filter(a=>!offers.some(o=>liveOffer(o)&&o.speaker===a.i));
  if(!actors.length)return null;
  // A returning player sees the same six merchants. Spread first bids across
  // the actual people before spending their remaining attention.
  const least=Math.min(...actors.map(a=>a.spent));
  const available=actors.filter(a=>a.spent===least);
  const mixed=targetPool.filter(c=>size(c.give)>1||size(c.take)>1);
  const simple=targetPool.filter(c=>size(c.give)===1&&size(c.take)===1);
  // Allow recorded offers to select the same actual actor, never a different
  // character. Target and independently selected deal shape are already fixed.
  const initialActor=rng.choice(available);
  const wantMixed=rng.bool(initialActor.m.compound);
  const shape=wantMixed&&mixed.length?mixed:!wantMixed&&simple.length?simple:targetPool;
  const actor=initialActor;
  const persona=actor.m;
  // Personality prices and preferences are independent of audio, which only
  // chooses a complete recording from otherwise admissible alternatives.
  const goal=Math.min(1,Math.max(circuit?.96:0,persona.generosity+(circuit?.12:0)+(rng.next()-.5)*.16));
  let pool=shape;
  const minDistance=Math.min(...pool.map(c=>Math.abs(c.value/c.budget-goal)));
  pool=pool.filter(c=>Math.abs(c.value/c.budget-goal)<=minDistance+(circuit?.04:.16));
  const favors=pool.filter(c=>persona.preferred.some(g=>c.give[g]));
  if(favors.length&&rng.bool(.65))pool=favors;
  const larger=pool.filter(c=>quantity(c.give)>=3||quantity(c.take)>=3);
  if(larger.length&&rng.bool(persona.bulk))pool=larger;
  const chosen=rng.choice(pool);
  return {id:`${world.tick}:${player.cityId}:${sequence}`,cityId:player.cityId,day:world.tick,
    give:chosen.give,take:chosen.take,speaker:actor.i,status:'announcing'};
}
