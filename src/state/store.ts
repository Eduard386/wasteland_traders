import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { GOODS, type World, type Player, type CityState, type GoodId } from '../lib/types.ts';
import { createWorldGraph } from '../lib/graph.ts';
import { createRNG } from '../lib/random.ts';
import { generateMarketMode } from '../lib/markets.ts';
import { advanceWorld, initializeEvents } from '../lib/worldEvents.ts';
import { getAllPrices } from '../lib/values.ts';
import { consumeRations, rationCount, resolveTrip } from '../lib/travel.ts';
import { expandWorld } from '../lib/migration.ts';

interface GameState {
  // Состояние
  world: World;
  player: Player;
  currentScreen: 'city' | 'map' | 'guards' | 'travel' | 'robbed';
  selectedCityId: string | null;
  isRobbed: boolean;
  robbedItems: Partial<Record<GoodId, number>>;

  // Экшены
  canSpendResource: () => boolean;
  spendResource: () => Partial<Record<GoodId, number>> | false;
  isBankrupt: () => boolean;
  doTick: () => boolean;
  proposeTrade: (give: Record<GoodId, number>, take: Record<GoodId, number>) => boolean;
  executeTrade: (give: Record<GoodId, number>, take: Record<GoodId, number>) => boolean;
  setScreen: (screen: 'city' | 'map' | 'guards' | 'travel' | 'robbed') => void;
  setSelectedCity: (cityId: string | null) => void;
  startTravel: (toCityId: string, guarded?: boolean) => boolean;
  completeTravel: () => void;
  completeRobbery: () => void;
  initializeGame: (seed?: number) => void;
}

export const useGameStore = create<GameState>()(
  persist(
    (set, get) => ({
      // Начальное состояние
      world: {
        seed: 0,
        tick: 0,
        cities: [],
        roads: [],
        cityStates: {}
      },
      player: {
        cityId: '',
        inv: {}
      },
      currentScreen: 'city',
      selectedCityId: null,
      isRobbed: false,
      robbedItems: {},

      // Инициализация игры
      initializeGame: (seed?: number) => {
        const gameSeed = seed ?? Math.floor(Math.random() * 1000000);
        const { cities, roads } = createWorldGraph();

        // Создаем начальные рынки для всех городов
        const cityStates: Record<string, CityState> = {};
        const rng = createRNG(gameSeed, 0, 'init');

        cities.forEach(city => {
          cityStates[city.id] = {
            cityId: city.id,
            market: generateMarketMode(rng),
            updatedAtTick: 0
          };
        });

        // Начальный инвентарь - 1 вода, 1 еда, и 2 случайных товара
        const initialInv: Partial<Record<GoodId, number>> = {};
        const invRng = createRNG(gameSeed, 0, 'inventory');

        // Гарантированно добавляем 1 воду и 1 еду
        initialInv['water'] = 1;
        initialInv['food'] = 1;

        // Добавляем 2 случайных товара (исключая воду и еду)
        const remainingGoods: GoodId[] = ['fuel', 'ammo', 'scrap', 'medicine'];
        for (let i = 0; i < 2; i++) {
          const good = invRng.choice(remainingGoods);
          initialInv[good] = (initialInv[good] || 0) + invRng.int(1, 4);
        }

        set({
          world: initializeEvents({
            seed: gameSeed,
            tick: 0,
            cities,
            roads,
            cityStates
          }, cities[0].id),
          player: {
            cityId: cities[0].id, // Начинаем с первого города
            inv: initialInv,
            tradeLimits: {
              boughtItems: {},
              soldItems: {},
              lastCityId: cities[0].id
            }
          },
          currentScreen: 'city',
          selectedCityId: null,
          isRobbed: false,
          robbedItems: {}
        });

        // console.log('Game initialized with cities:', cities.map(c => ({ id: c.id, name: c.name })));
      },

      // Функция для проверки наличия ресурсов
      canSpendResource: () => rationCount(get().player.inv) > 0,

      // Функция для проверки банкротства
      isBankrupt: () => {
        const { player, world } = get();
        const inv = player.inv;

        // Проверяем, есть ли хоть что-то в инвентаре
        if (Object.keys(inv).length === 0 || Object.values(inv).every(count => count <= 0)) {
          return true;
        }

        // Получаем текущий город и его цены
        const currentCity = world.cityStates[player.cityId];
        if (!currentCity) return false;

        const prices = getAllPrices(currentCity.market);
        const waterPrice = prices['water'];
        const foodPrice = prices['food'];

        // Проверяем новые условия банкротства
        const inventoryItems = Object.entries(inv).filter(([, count]) => count > 0);

        // Если у игрока остался только 1 товар
        if (inventoryItems.length === 1) {
          const [goodId, count] = inventoryItems[0];

          // Если это не еда и не вода, и у игрока только 1 единица
          if (goodId !== 'water' && goodId !== 'food' && count === 1) {
            const itemPrice = prices[goodId as GoodId];

            // Если товар дешевый (стоимость 1) и еда/вода стоят больше 1
            if (itemPrice === 1 && waterPrice > 1 && foodPrice > 1) {
              return true; // Банкротство
            }
          }
        }

        return false;
      },

      // Функция для траты ресурсов (вода или еда)
      spendResource: () => {
        const { world, player } = get();
        return consumeRations(player.inv, 1, world.seed, world.tick) ?? false;
      },

      // Тик рынков
      doTick: () => {
        const { world, player } = get();

        // Проверяем и тратим ресурсы
        const newInv = get().spendResource();
        if (newInv === false) {
          return false; // Не можем сделать тик без ресурсов
        }

        set({
          world: advanceWorld(world),
          player: {
            ...player,
            inv: newInv,
            tradeLimits: {
              boughtItems: {},
              soldItems: {},
              lastCityId: player.cityId
            }
          }
        });

        return true;
      },

      // Предложение сделки
      proposeTrade: (give, take) => {
        const { world, player, currentScreen } = get();
        const market = world.cityStates[player.cityId]?.market;
        if (!market || currentScreen !== 'city') return false;
        const prices = getAllPrices(market);
        const limits = player.tradeLimits;
        const validItems = (items: Record<GoodId, number>) =>
          Object.entries(items).every(([good, count]) =>
            Object.hasOwn(GOODS, good) && Number.isInteger(count) && count > 0);
        if (!Object.keys(give).length || !Object.keys(take).length || !validItems(give) || !validItems(take)) return false;
        let offered = 0, requested = 0;
        for (const [good, count] of Object.entries(give) as [GoodId, number][]) {
          if (count > (player.inv[good] ?? 0) || count + (limits?.soldItems[good] ?? 0) > 4 || take[good]) return false;
          offered += count * prices[good];
        }
        for (const [good, count] of Object.entries(take) as [GoodId, number][]) {
          if (count + (limits?.boughtItems[good] ?? 0) > 4) return false;
          requested += count * prices[good];
        }
        return offered >= requested;
      },

      // Выполнение сделки
      executeTrade: (give: Record<GoodId, number>, take: Record<GoodId, number>) => {
        const { world, player } = get();

        if (!get().proposeTrade(give, take)) return false;

        const currentCity = world.cityStates[player.cityId];
        if (!currentCity) return false;

        // Backward compatibility for tradeLimits
        const tradeLimits = player.tradeLimits || { boughtItems: {}, soldItems: {}, lastCityId: player.cityId };
        const boughtItems = { ...tradeLimits.boughtItems };
        const soldItems = { ...tradeLimits.soldItems };

        // Check and update buy limits
        for (const [good, count] of Object.entries(take)) {
          const goodId = good as GoodId;
          const currentBought = boughtItems[goodId] || 0;
          if (currentBought + count > 4) return false; // Limit 4 per item
          boughtItems[goodId] = currentBought + count;
        }

        // Check and update sell limits
        for (const [good, count] of Object.entries(give)) {
          const goodId = good as GoodId;
          const currentSold = soldItems[goodId] || 0;
          if (currentSold + count > 4) return false; // Limit 4 per item
          soldItems[goodId] = currentSold + count;
        }

        // Обновляем инвентарь игрока
        const newInv = { ...player.inv };

        // Убираем отданные товары
        for (const [good, count] of Object.entries(give)) {
          newInv[good as GoodId] = (newInv[good as GoodId] || 0) - count;
          if ((newInv[good as GoodId] || 0) <= 0) {
            delete newInv[good as GoodId];
          }
        }

        // Добавляем полученные товары
        for (const [good, count] of Object.entries(take)) {
          newInv[good as GoodId] = (newInv[good as GoodId] || 0) + count;
        }

        set({
          player: {
            ...player,
            inv: newInv,
            tradeLimits: {
              boughtItems,
              soldItems,
              lastCityId: player.cityId
            }
          }
        });

        return true;
      },

      setScreen: (screen) => set({ currentScreen: screen }),
      setSelectedCity: (cityId) => set({ selectedCityId: cityId }),

      // Resolve and persist the entire trip before playing the animation.
      // Reloading or duplicate animation callbacks cannot reroll the outcome.
      startTravel: (toCityId, guarded = false) => {
        const { world, player, currentScreen } = get();
        if (currentScreen !== (guarded ? 'guards' : 'map')) return false;
        const result = resolveTrip(world, player, toCityId, guarded);
        if (!result) return false;
        set({
          world: result.world,
          player: result.player,
          selectedCityId: null,
          isRobbed: result.ambushed,
          robbedItems: result.stolenItems,
          currentScreen: 'travel'
        });
        return true;
      },

      completeTravel: () => {
        if (get().currentScreen !== 'travel') return;
        set({ currentScreen: get().isRobbed ? 'robbed' : 'city' });
      },

      completeRobbery: () => {
        if (get().currentScreen !== 'robbed') return;
        set({ isRobbed: false, robbedItems: {}, currentScreen: 'city' });
      }
    }),
    {
      name: 'wasteland-traders-save',
      partialize: (state) => ({
        world: state.world,
        player: state.player,
        currentScreen: state.currentScreen === 'travel' || state.currentScreen === 'robbed'
          ? state.currentScreen : 'city',
        isRobbed: state.isRobbed,
        robbedItems: state.robbedItems
      }),
      merge: (persisted, current) => {
        const saved = persisted as Partial<GameState> | undefined;
        return { ...current, ...saved, world: expandWorld(saved?.world ?? current.world) };
      }
    }
  )
);
