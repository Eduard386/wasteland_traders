import { arrivalGift } from './gifts.ts';
import { gangName } from './gangs.ts';
import { settleRoadServices } from './roadServices.ts';
import { recordPlayerSupply } from './civicAid.ts';
import { pilotCityIds } from './pilotWorld.ts';
import { openingMarketEstimate } from './opening.ts';
import { emptyLegacy, rememberArrival } from './legacy.ts';
import { initialWar, initialInfluence, canEnter } from './war.ts';
import { settleContracts } from './contracts.ts';
import { createWorldGraph, createCircuitGraph, getRoad } from './graph.ts';
import { createRNG } from './random.ts';
import { initialCityState, stockOf, quoteBasket, exchangeStock, WAREHOUSE_CAPACITY, GOOD_IDS } from './markets.ts';
import { advanceWorld, initializeEvents } from './worldEvents.ts';
import { resolveTrip } from './travel.ts';
import { advanceNeeds, initialSurvival, satisfyNeeds, survivalFailure } from './survival.ts';
import { rememberPassage } from './intelligence.ts';
import { addJournal, recordReport } from './journal.ts';
import { receiveNotebook } from './notebookReception.ts';
import { cityName } from './newsText.ts';
import { GOODS, type Inventory, type GoodId, type Player, type World } from './types.ts';

const manifest = (inv: Inventory): string =>
  Object.entries(inv).filter(([,count]) => count > 0).map(([good,count]) => `${GOODS[good as GoodId]} ×${count}`).join(', ') || 'nothing';

export function newGame(seed: number, opening = true, startInPilot=false,circuit=false): { world: World; player: Player } {
  const { cities, roads } = circuit?createCircuitGraph():createWorldGraph();
  const cityStates = Object.fromEntries(cities.map(city => [city.id, {...initialCityState(city.id, seed, 0),...(circuit?{circuit:true as const}:{})}]));
  const rng = createRNG(seed, 0, 'inventory');
  const inv: Inventory = circuit?{water:4,food:4,fuel:6}:{water:3,food:2,fuel:5};
  for (let i = 0; i < 2; i++) {
    // Five packs can cover either the hometown clinic's four-pack request
    // or a five-pack delivery elsewhere, but not both. The second cargo
    // draw must not silently give the player another batch of medicine.
    const good = opening && i===0 ? 'medicine' :
      rng.choice(opening ? ['ammo', 'scrap'] as const : ['ammo', 'scrap', 'medicine'] as const);
    const quantity = opening && i===0 ? 5 : rng.int(3, 4);
    inv[good] = (inv[good] ?? 0) + quantity;
  }
  const cityId = createRNG(seed, 0, 'starting-city').choice(startInPilot?cities.filter(c=>pilotCityIds.some(id=>id===c.id)):cities).id;
  const base = { seed, tick: 0, cities, roads, cityStates };
  const world = initializeEvents({ ...base, war: circuit?initialInfluence(base):initialWar(base) }, cityId, opening);
  const initial:Player={cityId,...(opening?{homeCityId:cityId}:{}),inv,survival:initialSurvival(),reports:[],reputation:{north:0,south:0},contracts:[],legacy:emptyLegacy(),
    journal:[{day:0,cityId,kind:'start',title:'',detail:''}]};
  if(world.opening){
    const o=world.opening,estimate=openingMarketEstimate(world);
    initial.journal!.push({day:0,cityId,kind:'memory',title:'',immediate:true,
      detail:`${cityName(world,cityId)}. Home. Mae needs four medpacks for our clinic. Our stores are low. I have ${inv.medicine??0} packs. ${cityName(world,o.market)} is short of medpacks${estimate?`; four packs might fetch ${GOODS[estimate.good]} ×${estimate.quantity} there`:''}. Help at home, trade elsewhere, or keep my reserves?`});
  }
  const player=receiveNotebook(world,rememberArrival(world,initial));
  return { world, player };
}

// An empty rug is not an instant loss. A trader can wait for a market
// recovery or obtain relief until a survival deadline is actually reached.
export function isBankrupt(_world: World, player: Player): boolean {
  return !!survivalFailure(player);
}

// A live merchant's spoken quote is firm for its stated quantities. Check
// possession, physical warehouse bounds and access separately from pricing.
export function canExchangeStock(world: World, player: Player, give: Inventory, take: Inventory): boolean {
  const city = world.cityStates[player.cityId];
  if (!city || world.war?.winner || survivalFailure(player) || !canEnter(world,player,player.cityId)) return false;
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
  return {world:recordPlayerSupply(world,next,player.cityId,give,take),player:satisfyNeeds({...player,inv},world.tick)};
}

export function barter(world: World, player: Player, give: Inventory, take: Inventory) {
  return canTrade(world,player,give,take)?settleFirmBarter(world,player,give,take):null;
}

export function rest(world: World, player: Player) {
  if(world.war?.winner || survivalFailure(player))return null;
  const next = advanceWorld(world);
  const updated = advanceNeeds(player, next.tick);
  if (survivalFailure(updated)) return {world: next, player: updated};
  const settled=settleContracts(next,settleRoadServices(next,updated));
  const gifted=Object.values(settled.player.inv).reduce((a,b)=>a+b,0)<=4?arrivalGift(settled.world,settled.player):settled;
  return { world: gifted.world, player: receiveNotebook(gifted.world, addJournal(gifted.player,
    { day: next.tick, kind: 'wait', title: 'Rested for a day', detail: 'Rested for a day.' })) };
}

// Shared by the actual game and headless strategies. Commit before animation;
// radio reception happens when the player arrives, not during transit.
export function journey(world: World, player: Player, target: string, guarded = false) {
  const result = resolveTrip(world, player, target, guarded);
  const road = getRoad(player.cityId, target, world.roads);
  if (!result || !road) return null;
  if (survivalFailure(result.player)) return result;
  const failed = result.blockedOn !== undefined;
  const observed = result.returnedAfterAmbush || result.denied ? result.player :
    rememberPassage(result.player, road, result.blockedOn ?? result.world.tick, failed, result.blockedBy==='blockade');
  // A first-hand closure is recorded as a travel outcome, even if the
  // observation day was in transit. A successful crossing updates stale intel.
  const latest = observed !== result.player ? observed.reports?.at(-1) : undefined;
  const informed = latest && !failed ? recordReport(result.world, observed, latest) : observed;
  const detail = [
    result.glasswindPartsSpent ? 'Used Components ×1 to repair glasswind damage.' : '',
    failed ? `The road to ${cityName(world, target)} was ${result.blockedBy==='blockade'?'blocked':'washed out'}. Returned to ${cityName(world, player.cityId)} after ${road.length} ${road.length === 1 ? 'day' : 'days'}; fuel${guarded ? ' and escort payment' : ''} were spent.` : '',
    result.denied ? `Entry denied in ${cityName(world,target)}. Returned to ${cityName(world,player.cityId)}.` : '',
    result.ambushed ? guarded
      ? `Ambushed; guards repelled ${gangName(road,result.gangId)}. No goods stolen. ${result.denied?'Returned to':'Arrived in'} ${cityName(world, result.player.cityId)}.`
      : `Ambushed by ${gangName(road,result.gangId)}; lost ${manifest(result.stolenItems)}. ${result.returnedAfterAmbush ? 'Returned to' : 'Arrived in'} ${cityName(world, result.player.cityId)}.`
      : '',
  ].filter(Boolean).join(' ');
  const arrived={ ...result, player: addJournal(informed, { day: result.world.tick, kind: 'travel', title: '', detail, ...(failed && latest ? { report: latest } : {}) }) };
  return result.player.cityId!==player.cityId ? {...arrived,...arrivalGift(arrived.world,arrived.player)} : arrived;
}
