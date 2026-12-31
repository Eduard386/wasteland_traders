// Dated local merchant observations. This module has no effect on economy,
// travel risk, freight or world-event RNG streams.
import { GOOD_IDS, quoteItem } from './markets.ts';
import { createRNG } from './random.ts';
import type { CityState, GoodId, MarketCondition, MarketRumor, Player, RadioReport, World } from './types.ts';

const CITY_COOLDOWN = 2;
const REPEAT_AFTER = 5;
const REPORT_CHANCE = .70;
export const MARKET_RUMOR_MAX_AGE = 4;

// Use the market's actual next buy quote, excluding uncommitted draft goods.
// Cheap = surplus, expensive = shortage; these values are not displayed.
// A sold-out good also has a shortage quote. The observation is historical,
// not a promise that the same price will be available on arrival.
export function marketCondition(state: CityState, good: GoodId): MarketCondition {
  const price = quoteItem(state, good, 1, 'buy');
  return price === 4 ? 'scarce' : price === 1 ? 'abundant' : 'adequate';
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
// in the archive but are not fresh observations.
export function knownMarketRumors(world: Pick<World,'tick'>, player: Player, cityId: string): MarketRumor[] {
  return (player.reports ?? []).filter((r): r is MarketRumor =>
    r.kind === "market" && r.cityId === cityId && r.day === world.tick && r.availableAt <= world.tick);
}

export function marketRumorLabel(r: MarketRumor): string {
  if (r.condition === 'scarce') return 'Shortage';
  if (r.condition === 'abundant') return 'Surplus';
  return r.previous === 'scarce' ? 'Shortage eased' : 'Surplus eased';
}

// Sample AFTER stock changes and freight on a real daily step (or day zero).
// Do not use on reload, radio listening, map opening, or individual barter.
// A city broadcasts at most once per two days. Prioritize changes, then new
// signals, then occasional reminders. If both a shortage and a surplus are
// newsworthy, include one of each rather than letting plentiful goods crowd
// out shortages. Never add a second report merely as a reminder.
export function publishMarketRumors(world: World): World {
  if (world.war?.influence) {
    const reports = (world.radioReports ?? []).filter(r => r.kind !== 'market' || r.day === world.tick);
    const additions: MarketRumor[] = [];
    for (const city of world.cities) {
      if (reports.some(r => r.kind === 'market' && r.cityId === city.id && r.day === world.tick)) continue;
      const rng = createRNG(world.seed, world.tick, `radio:market-circuit:${city.id}`);
      if (!rng.bool(.85)) continue;
      const state = world.cityStates[city.id];
      const candidates = GOOD_IDS.map(good => ({good, condition: marketCondition(state, good)}))
        .filter(c => c.condition !== 'adequate');
      if (!candidates.length) continue;
      const first = rng.choice(candidates);
      const opposite = candidates.filter(c => c.condition !== first.condition);
      const selected = opposite.length && rng.bool(.65) ? [first, rng.choice(opposite)] : [first];
      for (const {good, condition} of selected) {
        const claims: MarketCondition[] = [condition];
        // A conflicting source is plausible, but an unchallenged report
        // describes the actual stock on the day it was published.
        if (rng.bool(.28)) {
          claims.push(condition === 'scarce' ? 'abundant' : 'scarce');
          if (rng.bool(.5)) claims.reverse();
        }
        const voice = rng.int(0,2);
        claims.forEach((claim,index) => additions.push({
          id: `market:${world.tick}:${city.id}:${good}:${index}`, kind:'market', cityId:city.id,
          good, condition:claim, day:world.tick, availableAt:world.tick, rumorVoice: (voice+index)%2===0?0:1,
        }));
      }
    }
    return {...world, radioReports:[...reports,...additions]};
  }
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
    const pick = (pool: typeof candidates) => {
      const priority = Math.max(...pool.map(c => c.priority));
      return rng.choice(pool.filter(c => c.priority === priority));
    };
    const first = pick(candidates);
    const other = candidates.filter(c => c.priority >= 2 &&
      c.condition !== 'adequate' && c.condition !== first.condition);
    // Do not turn a reminder or an easing into a batch of routine reports.
    const second = first.condition !== 'adequate' && first.priority >= 2 && other.length ? pick(other) : undefined;
    for (const chosen of second ? [first, second] : [first]) {
      additions.push({
        kind: 'market', id: `market:${world.tick}:${city.id}:${chosen.good}`, cityId: city.id,
        good: chosen.good, condition: chosen.condition, day: world.tick,
        availableAt: world.tick,
        ...(chosen.prior && chosen.prior.condition !== chosen.condition ? { previous: chosen.prior.condition } : {}),
      });
    }
  }
  return additions.length ? { ...world, radioReports: [...reports,...additions] } : world;
}
