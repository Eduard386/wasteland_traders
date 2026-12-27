import { createRNG } from './random.ts';

// Presentation-only randomness: a card's angle follow its index in
// a named pile. Rendering, trading and reloading consume no simulation RNG.
export function cardAppearance(goodId: string, pile: string, unit: number) {
  const key = `commodity-card:${pile}:${goodId}`;
  const rng = createRNG(0, unit, `${key}:angle`);
  return {
    angle: (rng.bool(.5) ? -1 : 1) * rng.int(12, 40) / 10,
  };
}
