import { gangName } from './gangs.ts';
import { settleRoadServices } from './roadServices.ts';
import { recordPlayerSupply } from './civicAid.ts';
import { pilotCityIds } from './pilotWorld.ts';
import { openingMarketEstimate } from './opening.ts';
import { emptyLegacy, rememberArrival } from './legacy.ts';
import { initialWar, canEnter } from './war.ts';
import { settleContracts } from './contracts.ts';
import { createWorldGraph, getRoad } from './graph.ts';
import { createRNG } from './random.ts';
import { initialCityState, stockOf, quoteBasket, quoteItem, exchangeStock, WAREHOUSE_CAPACITY, GOOD_IDS } from './markets.ts';
import { advanceWorld, initializeEvents } from './worldEvents.ts';
import { consumeRations, rationCount, resolveTrip } from './travel.ts';
import { rememberPassage } from './intelligence.ts';
import { addJournal, recordReport } from './journal.ts';
import { receiveNotebook } from './notebookReception.ts';
import { cityName } from './newsText.ts';
import { GOODS, type Inventory, type GoodId, type Player, type World } from './types.ts';

const manifest = (inv: Inventory): string =>
  Object.entries(inv).filter(([,count]) => count > 0).map(([good,count]) => `${GOODS[good as GoodId]} ×${count}`).join(', ') || 'nothing';

export function newGame(seed: number, opening = true, startInPilot=false): { world: World; player: Player } {
  const { cities, roads } = createWorldGraph();
  const cityStates = Object.fromEntries(cities.map(city => [city.id, initialCityState(city.id, seed, 0)]));
  const rng = createRNG(seed, 0, 'inventory');
  const inv: Inventory = { water: 3, food: 3 };
  for (let i = 0; i < 2; i++) {
    // Five packs can cover either the hometown clinic's four-pack request
    // or a five-pack delivery elsewhere, but not both. The second cargo
    // draw must not silently give the player another batch of medicine.
    const good = opening && i===0 ? 'medicine' :
      rng.choice(opening ? ['fuel', 'ammo', 'scrap'] as const : ['fuel', 'ammo', 'scrap', 'medicine'] as const);
    const quantity = opening && i===0 ? 5 : rng.int(4, 7);
    inv[good] = (inv[good] ?? 0) + quantity;
  }
  const cityId = createRNG(seed, 0, 'starting-city').choice(startInPilot?cities.filter(c=>pilotCityIds.some(id=>id===c.id)):cities).id;
  const base = { seed, tick: 0, cities, roads, cityStates };
  const world = initializeEvents({ ...base, war: initialWar(base) }, cityId, opening);
  const initial:Player={cityId,...(opening?{homeCityId:cityId}:{}),inv,reports:[],reputation:{north:0,south:0},contracts:[],legacy:emptyLegacy(),
    journal:[{day:0,cityId,kind:'start',title:'',detail:''}]};
  if(world.opening){
    const o=world.opening,estimate=openingMarketEstimate(world);
    initial.journal!.push({day:0,cityId,kind:'memory',title:'',immediate:true,
      detail:`${cityName(world,cityId)}. Home. Mae needs four medicine packs for our clinic. Our stores are low. I have ${inv.medicine??0} packs. ${cityName(world,o.market)} is short of medicine${estimate?`; four packs might fetch ${GOODS[estimate.good]} ×${estimate.quantity} there`:''}. Help at home, trade elsewhere, or keep my reserves?`});
  }
  const player=receiveNotebook(world,rememberArrival(world,initial));
  return { world, player };
}

export function isBankrupt(world: World, player: Player): boolean {
  const inv = player.inv;
  if (rationCount(inv) > 0) return false;
  if (!canEnter(world, player, player.cityId)) return true;
  const city = world.cityStates[player.cityId];
  if (!city) return !Object.values(inv).some(count => count > 0);
  const stock = stockOf(city);
  const cheapest = Math.min(...(['water', 'food'] as const).filter(g => stock[g] > 0).map(g => quoteItem(city, g, 1, 'buy')));
  const available = GOOD_IDS.reduce((sum, good) =>
    sum + quoteItem(city, good, Math.min(inv[good] ?? 0, WAREHOUSE_CAPACITY - stock[good]), 'sell'), 0);
  return available < cheapest;
}

// A live merchant's spoken quote is firm for its stated quantities. Check
// possession, physical warehouse bounds and access separately from pricing.
export function canExchangeStock(world: World, player: Player, give: Inventory, take: Inventory): boolean {
  const city = world.cityStates[player.cityId];
  if (!city || world.war?.winner || !canEnter(world,player,player.cityId)) return false;
  const stock = stockOf(city);
  const valid = (items: Inventory) => Object.entries(items).every(([good, count]) =>
    Object.hasOwn(GOODS, good) && Number.isSafeInteger(count) && count > 0);
  if (!Object.keys(give).length || !Object.keys(take).length || !valid(give) || !valid(take)) return false;
  for (const [good, count] of Object.entries(give) as [GoodId, number][]) {
    if (count > (player.inv[good] ?? 0) || count + stock[good] > WAREHOUSE_CAPACITY || take[good]) return false;
  }
  for (const [good, count] of Object.entries(take) as [GoodId, number][]) if (count > stock[good]) return false;
  return true;
}

export function canTrade(world: World, player: Player, give: Inventory, take: Inventory): boolean {
  if(!canExchangeStock(world,player,give,take))return false;
  const city=world.cityStates[player.cityId];
  return quoteBasket(city, give, 'sell') >= quoteBasket(city, take, 'buy');
}

// Both fresh card trades and previously quoted NPC bids use exactly the
// same physical transfer and civic-aid accounting. Only the price gate
// differs; a firm bid must be validated when it is generated and committed
// by its existing ID, never by an arbitrary player-supplied basket.
export function settleFirmBarter(world: World, player: Player, give: Inventory, take: Inventory) {
  if (!canExchangeStock(world, player, give, take)) return null;
  const inv = { ...player.inv };
  for (const good of GOOD_IDS) {
    const count = (inv[good] ?? 0) - (give[good] ?? 0) + (take[good] ?? 0);
    if (count) inv[good] = count; else delete inv[good];
  }
  const next={...world,cityStates:{...world.cityStates,[player.cityId]:exchangeStock(world.cityStates[player.cityId],give,take)}};
  return {world:recordPlayerSupply(world,next,player.cityId,give,take),player:{...player,inv}};
}

export function barter(world: World, player: Player, give: Inventory, take: Inventory) {
  return canTrade(world,player,give,take)?settleFirmBarter(world,player,give,take):null;
}

export function rest(world: World, player: Player) {
  if(world.war?.winner)return null;
  const inv = consumeRations(player.inv, 1, world.seed, world.tick);
  if (!inv) return null;
  const next = advanceWorld(world);
  const settled=settleContracts(next,settleRoadServices(next,{...player,inv}));
  return { world: settled.world, player: receiveNotebook(settled.world, addJournal(settled.player,
    { day: next.tick, kind: 'wait', title: 'Rested for a day', detail: 'Rested for a day.' })) };
}

// Shared by the actual game and headless strategies. Commit before animation;
// radio reception happens when the player arrives, not during transit.
export function journey(world: World, player: Player, target: string, guarded = false) {
  const result = resolveTrip(world, player, target, guarded);
  const road = getRoad(player.cityId, target, world.roads);
  if (!result || !road) return null;
  const failed = result.blockedOn !== undefined;
  const observed = result.returnedAfterAmbush || result.denied ? result.player :
    rememberPassage(result.player, road, result.blockedOn ?? result.world.tick, failed, result.blockedBy==='blockade');
  // A first-hand closure is recorded as a travel outcome, even if the
  // observation day was in transit. A successful crossing updates stale intel.
  const latest = observed !== result.player ? observed.reports?.at(-1) : undefined;
  const informed = latest && !failed ? recordReport(result.world, observed, latest) : observed;
  const detail = [
    result.glasswindPartsSpent ? 'Used Spare Parts ×1 to repair glasswind damage.' : '',
    failed ? `The road to ${cityName(world, target)} was ${result.blockedBy==='blockade'?'blocked':'washed out'}. Returned to ${cityName(world, player.cityId)} after ${road.length} ${road.length === 1 ? 'day' : 'days'}; travel supplies${guarded ? ' and escort payment' : ''} were spent.` : '',
    result.denied ? `Entry denied in ${cityName(world,target)}. Returned to ${cityName(world,player.cityId)}.` : '',
    result.ambushed ? guarded
      ? `Ambushed; guards repelled ${gangName(road,result.gangId)}. No goods stolen. ${result.denied?'Returned to':'Arrived in'} ${cityName(world, result.player.cityId)}.`
      : `Ambushed by ${gangName(road,result.gangId)}; lost ${manifest(result.stolenItems)}. ${result.returnedAfterAmbush ? 'Returned to' : 'Arrived in'} ${cityName(world, result.player.cityId)}.`
      : '',
  ].filter(Boolean).join(' ');
  return { ...result, player: addJournal(informed, { day: result.world.tick, kind: 'travel', title: '', detail, ...(failed && latest ? { report: latest } : {}) }) };
}
