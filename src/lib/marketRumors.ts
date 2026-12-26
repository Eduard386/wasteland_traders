// Dated local merchant observations. This module has no effect on economy,
// travel risk, freight or world-event RNG streams.
import { dailyDemand, GOOD_IDS, stockOf } from './markets.ts';
import { createRNG } from './random.ts';
import type { CityState, GoodId, MarketCondition, MarketRumor, Player, RadioReport, World } from './types.ts';

const CITY_COOLDOWN = 2;
const REPEAT_AFTER = 5;
const REPORT_CHANCE = .70;
export const MARKET_RUMOR_MAX_AGE = 4;

// Deliberately broader than price tiers (3 and 10 days of demand).
// Either report can correspond to multiple actual price tiers even on
// observation day, and market conditions continue changing independently.
export function marketCondition(state: CityState, good: GoodId): MarketCondition {
  const demand = dailyDemand(state.cityId, good) + (good === 'medicine' ? state.clinicDemand ?? 0 : 0);
  const committed = good === 'water' ? state.fireWater ?? 0 : good === 'scrap' ? state.repairParts ?? 0 : 0;
  const available = Math.max(0, stockOf(state)[good] - committed);
  return available <= 4 * demand ? 'scarce' : available >= 8 * demand ? 'abundant' : 'adequate';
}

const key = (r: MarketRumor) => `${r.cityId}:${r.good}`;

export function latestMarketRumors(reports: readonly RadioReport[]): MarketRumor[] {
  const byGood = new Map<string, MarketRumor>();
  for (const report of reports) {
    if (report.kind !== 'market') continue;
    const prior = byGood.get(key(report));
    if (!prior || report.day > prior.day) byGood.set(key(report), report);
  }
  return [...byGood.values()].sort((a,b) => b.day - a.day || a.cityId.localeCompare(b.cityId) || a.good.localeCompare(b.good));
}

export function freshMarketRumor(day: number, rumor: MarketRumor): boolean {
  return rumor.availableAt <= day && day >= rumor.day && day - rumor.day <= MARKET_RUMOR_MAX_AGE;
}

// Only player-owned reports, never remote stocks or current market state.
// A later received recovery replaces the old warning; expired rumors stay
// in the archive but vanish from the map and route hints.
export function knownMarketRumors(world: Pick<World,'tick'>, player: Player, cityId: string): MarketRumor[] {
  return latestMarketRumors(player.reports ?? [])
    .filter(r => r.cityId === cityId && freshMarketRumor(world.tick, r));
}

export function marketRumorLabel(r: MarketRumor): string {
  if (r.condition === 'scarce') return 'Shortage';
  if (r.condition === 'abundant') return 'Surplus';
  return r.previous === 'scarce' ? 'Shortage eased' : 'Surplus eased';
}

// Sample AFTER stock changes and freight on a real daily step (or day zero).
// Do not use on reload, radio listening, map opening, or individual barter.
// At most one report per town per two days; prioritize changes, then new
// signals, then occasional reminders. An independent seed roll selects
// whether a broadcast is made. No made-up stock changes or false observations.
export function publishMarketRumors(world: World): World {
  const reports = world.radioReports ?? [];
  const previous = latestMarketRumors(reports);
  const additions: MarketRumor[] = [];
  for (const city of [...world.cities].sort((a,b) => a.id.localeCompare(b.id))) {
    const last = previous.filter(r => r.cityId === city.id);
    if (last.some(r => world.tick - r.day < CITY_COOLDOWN)) continue;
    const rng = createRNG(world.seed, world.tick, `radio:market:${city.id}`);
    if (!rng.bool(REPORT_CHANCE)) continue;
    const state = world.cityStates[city.id];
    if (!state) continue;
    const candidates = GOOD_IDS.flatMap(good => {
      const condition = marketCondition(state, good);
      const prior = last.find(r => r.good === good);
      const priority = prior && prior.condition !== condition ? 3 :
        !prior && condition !== 'adequate' ? 2 :
        prior && condition !== 'adequate' && world.tick - prior.day >= REPEAT_AFTER ? 1 : 0;
      return priority > 0 ? [{good, condition, prior, priority}] : [];
    });
    if (!candidates.length) continue;
    const priority = Math.max(...candidates.map(c => c.priority));
    const chosen = rng.choice(candidates.filter(c => c.priority === priority));
    additions.push({
      kind: 'market', id: `market:${world.tick}:${city.id}:${chosen.good}`, cityId: city.id,
      good: chosen.good, condition: chosen.condition, day: world.tick,
      availableAt: world.tick === 0 ? 0 : world.tick + 1,
      ...(chosen.prior && chosen.prior.condition !== chosen.condition ? { previous: chosen.prior.condition } : {}),
    });
  }
  return additions.length ? { ...world, radioReports: [...reports,...additions] } : world;
}
