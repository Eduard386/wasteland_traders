import { GOOD_IDS, WAREHOUSE_CAPACITY, quoteItem, stockOf } from './markets.ts';
import { canExchangeStock, canTrade } from './playerRules.ts';
import { createRNG } from './random.ts';
import { canEnter } from './war.ts';
import { BAZAAR_SPEECH_BANK } from './bazaarSpeechBank.ts';
import { GOODS, type GoodId, type Inventory, type Player, type World } from './types.ts';

export const MAX_LIVE_OFFERS = 5;
export const OFFER_INTERVAL_MS = 2400;
export const TRADE_CONFIRMATION_MS = 3400;
export type OfferStatus = 'announcing' | 'active' | 'declined' | 'dealt' | 'expired';
export interface BazaarOffer {
  id: string;
  cityId: string;
  day: number;
  giveGood: GoodId;
  giveCount: number;
  takeGood: GoodId;
  takeCount: number;
  speaker: number;
  status: OfferStatus;
  revealedAt?: number;
}
export const liveOffer = (o: BazaarOffer) => o.status === 'active' || o.status === 'announcing';
export const offerBasket = (o: BazaarOffer): { give: Inventory; take: Inventory } => ({
  give: { [o.giveGood]: o.giveCount }, take: { [o.takeGood]: o.takeCount },
});
export const offerKey = (o: BazaarOffer) => `${o.giveGood}:${o.giveCount}:${o.takeGood}:${o.takeCount}`;
export const offerText = (o: BazaarOffer) => `Get x${o.takeCount} ${GOODS[o.takeGood]} for x${o.giveCount} ${GOODS[o.giveGood]}.`;

function spokenGood(good: GoodId, count: number): string {
  const units: Record<GoodId, [string,string]> = {
    water: ['jug of water','jugs of water'], food: ['can of food','cans of food'],
    fuel: ['can of fuel','cans of fuel'], ammo: ['box of ammo','boxes of ammo'],
    medicine: ['pack of medicine','packs of medicine'], scrap: ['set of spare parts','sets of spare parts'],
  };
  return `${count} ${units[good][count === 1 ? 0 : 1]}`;
}
// Whole sentences in a single voice; never assemble recorded numbers/words.
export function offerSpeech(o: BazaarOffer): string {
  const give = spokenGood(o.giveGood,o.giveCount);
  const take = spokenGood(o.takeGood,o.takeCount);
  return [
    `I've got ${take}. Give me ${give} and they're yours.`,
    `Hey, trader! How about ${take} for ${give}?`,
    `I need ${give}. I can offer you ${take} in return.`,
    `Listen, I'll trade you ${take} for ${give}. What do you say?`,
  ][o.speaker % 4];
}

export function offerAvailable(world: World, player: Player, offer: BazaarOffer): boolean {
  const {give,take}=offerBasket(offer);
  return offer.cityId===player.cityId && offer.day===world.tick && canExchangeStock(world,player,give,take);
}
export function refreshOffers(world: World, player: Player, offers: readonly BazaarOffer[]): BazaarOffer[] {
  return offers.map(o => liveOffer(o) && !offerAvailable(world,player,o)
    ? {...o,status:'expired',revealedAt:o.revealedAt??0} : o);
}

// Use the exact same marginal sell/buy quote as the manual barter panel.
// Candidate enumeration consumes no goods and never advances the world.
export function proposeBazaarOffer(world: World, player: Player, offers: readonly BazaarOffer[], sequence: number): BazaarOffer | null {
  if (offers.filter(liveOffer).length>=MAX_LIVE_OFFERS || offers.some(o=>o.status==='announcing') ||
      !canEnter(world,player,player.cityId) || world.war?.winner) return null;
  const city=world.cityStates[player.cityId];
  if(!city)return null;
  const stock=stockOf(city);
  const active=new Set(offers.filter(liveOffer).map(offerKey));
  const recent=new Set(offers.slice(-8).map(offerKey));
  const candidates: {offer:BazaarOffer;best:boolean}[]=[];
  const rng=createRNG(world.seed,world.tick,`bazaar:${player.cityId}:${sequence}`);
  for(const giveGood of GOOD_IDS) {
    const maxGive=Math.min(player.inv[giveGood]??0,WAREHOUSE_CAPACITY-stock[giveGood],6);
    for(const takeGood of GOOD_IDS) {
      if(giveGood===takeGood||!stock[takeGood])continue;
      for(let giveCount=1;giveCount<=maxGive;giveCount++) {
        const budget=quoteItem(city,giveGood,giveCount,'sell');
        let best=0;
        // City stock can exceed a small deal, but a verbal bid stays concise.
        for(let n=1;n<=Math.min(stock[takeGood],12);n++){
          if(quoteItem(city,takeGood,n,'buy')>budget)break;
          best=n;
        }
        if(!best)continue;
        for(const takeCount of new Set([best,Math.max(1,Math.floor(best*.75))])){
          const offer:BazaarOffer={
            id:`${world.tick}:${player.cityId}:${sequence}`,cityId:player.cityId,day:world.tick,
            giveGood,giveCount,takeGood,takeCount,speaker:sequence%4,status:'announcing',
          };
          const {give,take}=offerBasket(offer);
          if(!active.has(offerKey(offer))&&canTrade(world,player,give,take))candidates.push({offer,best:takeCount===best});
        }
      }
    }
  }
  if(!candidates.length)return null;
  // Avoid identical concurrent bids and recently rejected ones if there are
  // alternatives. Once the pool is exhausted, fresh merchants may repeat.
  const fresh=candidates.filter(c=>!recent.has(offerKey(c.offer)));
  const pool=fresh.length?fresh:candidates;
  const exact=rng.bool(.7);
  const preferred=pool.filter(c=>c.best===exact);
  // Favor fully recorded bids without changing the legal candidate set,
  // physical availability or the chosen full-value/discount category.
  const matching=preferred.length?preferred:pool;
  const recorded=matching.filter(c=>BAZAAR_SPEECH_BANK[offerKey(c.offer)]);
  const sameVoice=recorded.filter(c=>BAZAAR_SPEECH_BANK[offerKey(c.offer)][0]===sequence%6);
  // Retain a chance for less common larger lots even if no recording
  // exists yet; they still use the exact original quote and full speech.
  const voiced=recorded.length>0&&rng.bool(.92);
  const selected=rng.choice(voiced?(sameVoice.length?sameVoice:recorded):matching).offer;
  return selected;
}
