import type { Inventory, Player } from './types.ts';

// Abstract game days, not physiological measurements.
export const PROVISIONS = ['water'] as const;
export type Provision = 'water' | 'food'; // food remains a legacy save key, never consumed in circuit
export const NEED_INTERVAL = { water: 4, food: 4 } as const;
const FATAL_AFTER = { water: 7, food: 7 } as const;
export type SurvivalNotice = { id: number; day: number; good: Provision; kind: 'consumed' | 'missing' };
export type Survival = {
  days: Record<Provision, number>;
  notices: SurvivalNotice[];
  cause?: 'thirst' | 'hunger';
};
export const initialSurvival = (): Survival => ({ days: { water: 0, food: 0 }, notices: [] });
export const survivalOf = (player: Player) => player.survival ?? initialSurvival();
export const survivalFailure = (player: Player) => player.survival?.cause;
export const needsProvision = (player: Player, good: Provision) => good==='water' && survivalOf(player).days[good] >= NEED_INTERVAL[good];

function updateNeeds(player: Player, tick: number, advance: boolean): Player {
  const previous = survivalOf(player);
  if (previous.cause) return player;
  const survival: Survival = { days: {...previous.days}, notices: [...previous.notices] };
  const inv = {...player.inv};
  let changed = advance;
  const note = (good: Provision, kind: SurvivalNotice['kind']) => {
    survival.notices.push({ id: (survival.notices.at(-1)?.id ?? 0) + 1, day: tick, good, kind });
  };
  for (const good of PROVISIONS) {
    if (advance) survival.days[good]++;
    if (survival.days[good] < NEED_INTERVAL[good]) continue;
    if ((inv[good] ?? 0) > 0) {
      inv[good]!--;
      if (!inv[good]) delete inv[good];
      survival.days[good] = 0;
      note(good, 'consumed');
      changed = true;
    } else if (advance) {
      note(good, 'missing');
      if (survival.days[good] >= FATAL_AFTER[good] && !survival.cause)
        survival.cause = good === 'water' ? 'thirst' : 'hunger';
    }
  }
  survival.notices = survival.notices.slice(-24);
  return changed ? {...player, inv, survival} : player;
}

// Time is the only source of need. Acquiring supplies when overdue satisfies
// it immediately, without advancing a day or consuming a second unit.
export const satisfyNeeds = (player: Player, tick: number) => updateNeeds(player, tick, false);
export const advanceNeeds = (player: Player, tick: number) => updateNeeds(player, tick, true);

// Minimum units to avoid missing a meal/drink over the projected journey.
// Used by guard quotes and strategy planning; no hidden world information.
export function suppliesNeeded(player: Player, days: number): Inventory {
  const state = survivalOf(player);
  return Object.fromEntries(PROVISIONS.map(good => [good, Math.max(0, Math.floor((state.days[good] + days) / NEED_INTERVAL[good]))]));
}
