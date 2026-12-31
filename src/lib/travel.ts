import { travelDays, needleflyBlocked, glasswindWear } from './regions.ts';
import { gangForRoad, type GangId } from './gangs.ts';
import { settleRoadServices } from './roadServices.ts';
import { rememberArrival } from './legacy.ts';
import { canEnter } from './war.ts';
import { settleContracts } from './contracts.ts';
import { forwardRoad, getRoad } from './graph.ts';
import { estimatedRoadRisk } from './intelligence.ts';
import { roadRisk, guardedRisk, activeRaid } from './roadThreat.ts';
import { createRNG } from './random.ts';
import { recordTraffic } from './roadActivity.ts';
import { advanceWorld, activeWashout } from './worldEvents.ts';
import { getAllPrices, inventoryValue, guardCost } from './values.ts';
import { advanceNeeds, survivalFailure, suppliesNeeded } from './survival.ts';
import { GOODS, type GoodId, type Inventory, type Player, type Road, type World } from './types.ts';

export const rationCount = (inv: Inventory) => (inv.water ?? 0) + (inv.food ?? 0);

// Fuel pays for distance; delays increase the time spent, not distance.
export const travelFuelCost = (road: Pick<Road, 'length'>) => road.length;
function departureInventory(player: Player, road: Road): Inventory | null {
  const fuel = travelFuelCost(road);
  if (survivalFailure(player) || (player.inv.fuel ?? 0) < fuel) return null;
  const inv: Inventory = { ...player.inv, fuel: (player.inv.fuel ?? 0) - fuel };
  if (!inv.fuel) delete inv.fuel;
  return inv;
}

export interface GuardQuote { items: Inventory; value: number; risk: number; unguardedRisk: number }

// Route length, baseline danger and cargo value determine the fee.
// Reading a report must neither raise the price nor reveal a hidden threat. Never charge
// the rations reserved for the trip. The same quote is deducted on consent.
export function quoteGuards(world: World, player: Player, target: string): GuardQuote | null {
  const road = world.war?.influence?forwardRoad(player.cityId,target,world.roads):getRoad(player.cityId, target, world.roads);
  const market = world.cityStates[player.cityId];
  if (!road || !market || world.war?.winner || !canEnter(world,player,target)) return null;
  if(needleflyBlocked(world,road))return null;
  const cargo = departureInventory(player, road);
  const provisions = suppliesNeeded(player, travelDays(world, road, player.inv));
  if (cargo) for (const good of ['water'] as const) {
    cargo[good] = Math.max(0, (cargo[good] ?? 0) - (provisions[good] ?? 0));
    if (!cargo[good]) delete cargo[good];
  }
  if(cargo&&glasswindWear(world,road)&&(cargo.scrap??0)>0){cargo.scrap!--;if(!cargo.scrap)delete cargo.scrap;}
  if (!cargo) return null;
  const risk = estimatedRoadRisk(player, road);
  const cargoValue = inventoryValue(cargo, market);
  const cost = guardCost(cargoValue, travelDays(world,road,player.inv), road.risk);
  if (cargoValue < cost) return null;
  const prices = getAllPrices(market);
  // Small integer barter fee: minimize overpayment, then avoid paying with
  // provisions and prefer fewer cards. No charge depends on hidden danger.
  const goods = Object.keys(GOODS) as GoodId[];
  const tenders = new Map<number, {items: Inventory; provisionUnits: number; units: number}>();
  tenders.set(0, {items: {}, provisionUnits: 0, units: 0});
  for (const good of goods) {
    const price = prices[good];
    for (let i = 0; i < Math.min(cargo[good] ?? 0, Math.ceil((cost+3)/price)); i++) {
      for (const [value, tender] of [...tenders].sort((a,b)=>b[0]-a[0])) {
        const next = value + price;
        if (next > cost + 3) continue;
        const provisionUnits = tender.provisionUnits + Number(good === 'water' || good === 'fuel');
        const units = tender.units + 1;
        const existing = tenders.get(next);
        if (existing && (existing.provisionUnits < provisionUnits ||
          (existing.provisionUnits === provisionUnits && existing.units <= units))) continue;
        tenders.set(next, { items: { ...tender.items, [good]: (tender.items[good] ?? 0)+1 }, provisionUnits, units });
      }
    }
  }
  const value = [...tenders.keys()].filter(n=>n>=cost).sort((a,b)=>a-b)[0];
  if (value === undefined) return null;
  return { items: tenders.get(value)!.items, value, risk: guardedRisk(risk), unguardedRisk: risk };

}

export interface TripResult {
  world: World; player: Player; stolenItems: Inventory; ambushed: boolean; duration: number;
  returnedAfterAmbush: boolean; gangId?: GangId; blockedOn?: number; blockedBy?: 'blockade' | 'flood'; denied?: boolean; guardPayment: Inventory; glasswindPartsSpent?:number; fatalProgress?:number;
}

// Risk is per attempt, not per day; every outcome advances the same scheduled
// days. Escorts repel any attempted robbery, but cannot repair a blocked road.
export function resolveTrip(world: World, player: Player, target: string, guarded = false): TripResult | null {
  const road = world.war?.influence?forwardRoad(player.cityId,target,world.roads):getRoad(player.cityId, target, world.roads);
  const market = world.cityStates[player.cityId];
  if (!road || !market || !world.cityStates[target] || world.war?.winner || !canEnter(world,player,target)) return null;
  if(needleflyBlocked(world,road))return null;
  let inv = departureInventory(player, road);
  if (!inv) return null;
  const glasswindPartsSpent=glasswindWear(world,road)&&(inv.scrap??0)>0?1:0;
  if(glasswindPartsSpent){inv.scrap!--;if(!inv.scrap)delete inv.scrap;}
  let guardPayment: Inventory = {};
  if (guarded) {
    const quote = quoteGuards(world, player, target);
    if (!quote) return null;
    guardPayment = quote.items;
    for (const [good, count] of Object.entries(quote.items) as [GoodId, number][]) {
      inv[good] = (inv[good] ?? 0) - count;
      if (!inv[good]) delete inv[good];
    }
  }
  const key = [road.from, road.to].sort().join(':');
  const risk = roadRisk(world, road);
  const roll = createRNG(world.seed, world.tick, `robbery:${key}`);
  // Count traffic with the load leaving town (after provisions/escort payment).
  // A washout is its own failed crossing, not a second event combined with
  // an ambush that promises safe arrival or an even chance of turning back.
  let nextWorld = recordTraffic(world, road, inventoryValue(inv, market));
  let blockedOn: number | undefined;
  let blockedBy: TripResult['blockedBy'];
  const scheduledDuration=travelDays(world,road,player.inv);
  let travelingPlayer: Player = {...player, inv};
  let duration = 0;
  for (let day = 0; day < scheduledDuration; day++) {
    const obstruction=activeWashout(nextWorld,road);
    if (blockedOn === undefined && obstruction){blockedOn=nextWorld.tick;blockedBy=obstruction.blockade?'blockade':'flood';}
    nextWorld = advanceWorld(nextWorld);
    duration++;
    travelingPlayer = advanceNeeds(travelingPlayer, nextWorld.tick);
    if (survivalFailure(travelingPlayer)) break;
  }
  inv = travelingPlayer.inv;
  if (survivalFailure(travelingPlayer)) return {
    world: nextWorld, player: travelingPlayer, stolenItems: {}, ambushed: false,
    duration, returnedAfterAmbush: false, guardPayment, fatalProgress:Math.min(.96,duration/scheduledDuration), ...(glasswindPartsSpent?{glasswindPartsSpent}:{})
  };
  const ambushed = blockedOn === undefined && roll.bool(guarded ? guardedRisk(risk) : risk);
  const returnedAfterAmbush = ambushed && !guarded &&
    createRNG(world.seed, world.tick, `ambush-return:${key}`).bool(.5);
  const stolenItems: Inventory = {};
  if (ambushed && !guarded) {
    const prices = getAllPrices(market);
    // Variable loss size from the same seeded encounter for unescorted cargo.
    const raid = !!activeRaid(world, road);
    const severity = raid ? .75 + .25 * roll.next() : .50 + .30 * roll.next();
    const targetValue = Math.floor(inventoryValue(inv, market) * severity);
    const goods = (Object.keys(GOODS) as GoodId[]).sort((a, b) => prices[b] - prices[a]);
    let stolenValue = 0;
    for (const good of goods) {
      const count = Math.min(inv[good] ?? 0, Math.floor((targetValue - stolenValue) / prices[good]));
      if (count > 0) {
        stolenItems[good] = count;
        stolenValue += count * prices[good];
      }
    }
    // A successful ambush takes at least one unit if cargo remains.
    if (!stolenValue) {
      const good = [...goods].reverse().find(g => (inv[g] ?? 0) > 0);
      if (good) stolenItems[good] = 1;
    }
    for (const [good, count] of Object.entries(stolenItems) as [GoodId, number][]) {
      inv[good] = (inv[good] ?? 0) - count;
      if (!inv[good]) delete inv[good];
    }
  }
  const provisional=blockedOn!==undefined||returnedAfterAmbush?player.cityId:target;
  const settled=settleContracts(nextWorld,settleRoadServices(nextWorld,{...travelingPlayer,inv,cityId:provisional}));
  const denied=provisional===target&&!canEnter(settled.world,settled.player,target);
  const destination = denied ? player.cityId : provisional;
  if(denied&&settled.player.journal)settled.player={...settled.player,journal:settled.player.journal.map((entry,i)=>i>=(player.journal?.length??0)&&entry.day===nextWorld.tick?{...entry,cityId:destination}:entry)};
  return {
    world: settled.world,
    player: rememberArrival(settled.world,{ ...settled.player, cityId: destination }),
    ...(denied?{denied:true}:{}),
    stolenItems, ambushed, duration, ...(ambushed?{gangId:activeRaid(world,road)?.gangId??gangForRoad(road)}:{}), returnedAfterAmbush, blockedOn, blockedBy, guardPayment, ...(glasswindPartsSpent?{glasswindPartsSpent}:{}),
  };
}
