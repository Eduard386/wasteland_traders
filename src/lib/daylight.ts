// Presentation only. The calendar, daily economy and provision rules do
// not depend on the time of day. A completed trip chooses a new lighting
// scene via a separate seeded stream; waiting a full day preserves it.
import { createRNG } from './random.ts';

export const DAYLIGHTS = ['morning', 'day', 'evening', 'night'] as const;
export type Daylight = typeof DAYLIGHTS[number];
export const isDaylight = (value: unknown): value is Daylight =>
  DAYLIGHTS.some(period => period === value);

export function arrivalDaylight(seed: number, day: number, cityId: string, previous: Daylight): Daylight {
  return createRNG(seed, day, `desk-light:${cityId}`).choice(DAYLIGHTS.filter(period => period !== previous));
}
