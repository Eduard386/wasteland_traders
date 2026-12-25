import type { CityMarket, MarketMode, GoodId } from './types.ts';
import type { SeededRNG } from './random.ts';

// Веса режимов рынков (равные вероятности)
const MARKET_WEIGHTS: Record<MarketMode, number> = {
  ALL2: 0, // Убираем режим без изменений цен
  ONE_CHEAP: 1,
  TWO_CHEAP: 1,
  ONE_EXP: 1,
  CHEAP_EXP: 1
};

// Генерация случайного режима рынка
export function generateMarketMode(rng: SeededRNG): CityMarket {
  const modes: MarketMode[] = Object.keys(MARKET_WEIGHTS) as MarketMode[];
  const weights = modes.map(mode => MARKET_WEIGHTS[mode]);

  // Простой весовой выбор
  const totalWeight = weights.reduce((sum, weight) => sum + weight, 0);
  let random = rng.next() * totalWeight;

  for (let i = 0; i < modes.length; i++) {
    random -= weights[i];
    if (random <= 0) {
      const mode = modes[i];

      switch (mode) {
        case 'ALL2':
          return { mode };
        case 'ONE_CHEAP':
          return {
            mode,
            cheap: [rng.choice(['water', 'food', 'fuel', 'ammo', 'scrap', 'medicine'] as GoodId[])]
          };
        case 'TWO_CHEAP': {
          const goods: GoodId[] = ['water', 'food', 'fuel', 'ammo', 'scrap', 'medicine'];
          const cheap1 = rng.choice(goods);
          const cheap2 = rng.choice(goods.filter(g => g !== cheap1));
          return { mode, cheap: [cheap1, cheap2] };
        }
        case 'ONE_EXP':
          return {
            mode,
            exp: [rng.choice(['water', 'food', 'fuel', 'ammo', 'scrap', 'medicine'] as GoodId[])]
          };
        case 'CHEAP_EXP': {
          const goods: GoodId[] = ['water', 'food', 'fuel', 'ammo', 'scrap', 'medicine'];
          const cheap = rng.choice(goods);
          const exp = rng.choice(goods.filter(g => g !== cheap));
          return { mode, cheap: [cheap], exp: [exp] };
        }
      }
    }
  }

  return { mode: 'ALL2' };
}

