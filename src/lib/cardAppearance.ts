import { createRNG } from './random.ts';

export const CARD_VARIANT_COUNT = 3;

// Presentation-only randomness: a card's art and angle follow its index in
// a named pile. Rendering, trading and reloading consume no simulation RNG.
export function cardAppearance(goodId: string, pile: string, unit: number) {
  const key = `commodity-card:${pile}:${goodId}`;
  const phase = createRNG(0, 0, key).int(0, CARD_VARIANT_COUNT - 1);
  const rng = createRNG(0, unit, `${key}:angle`);
  return {
    variant: (phase + unit) % CARD_VARIANT_COUNT + 1,
    angle: (rng.bool(.5) ? -1 : 1) * rng.int(12, 40) / 10,
  };
}
