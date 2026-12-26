import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { GOODS, type World, type Player, type CityState, type GoodId } from '../lib/types.ts';
import { createWorldGraph, getRoad } from '../lib/graph.ts';
import { createRNG } from '../lib/random.ts';
import { initialCityState, stockOf, quoteBasket, quoteItem, exchangeStock, WAREHOUSE_CAPACITY } from '../lib/markets.ts';
import { advanceWorld, initializeEvents, isRoadClosed } from '../lib/worldEvents.ts';
import { consumeRations, rationCount, resolveTrip } from '../lib/travel.ts';
import { rememberPassage } from '../lib/radio.ts';
import { addJournal, manifest, migrateJournal, receiveJournalRadio, recordReport } from '../lib/journal.ts';
import { expandWorld } from '../lib/migration.ts';
import { normalizeMapNotes, placeMapNote, removeMapNote, type MapNote, type MapNoteKind } from '../lib/mapNotes.ts';

interface GameState {
  // Состояние
  world: World;
  player: Player;
  currentScreen: 'city' | 'map' | 'guards' | 'travel' | 'robbed';
  selectedCityId: string | null;
  mapNotes: MapNote[];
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
  placeNote: (kind: MapNoteKind, target: string, source?: string) => void;
  removeNote: (kind: MapNoteKind, roadId: string) => void;
  checkPassage: (toCityId: string) => boolean;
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
      mapNotes: [],
      isRobbed: false,
      robbedItems: {},

      // Инициализация игры
      initializeGame: (seed?: number) => {
        const gameSeed = seed ?? Math.floor(Math.random() * 1000000);
        const { cities, roads } = createWorldGraph();

        // Создаем начальные рынки для всех городов
        const cityStates: Record<string, CityState> = {};
        cities.forEach(city => {
          cityStates[city.id] = initialCityState(city.id, gameSeed, 0);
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

        const world = initializeEvents({ seed: gameSeed, tick: 0, cities, roads, cityStates }, cities[0].id);
        set({
          world,
          player: receiveJournalRadio(world, {
            cityId: cities[0].id, // Начинаем с первого города
            inv: initialInv,
            reports: [],
            journalVersion: 2,
            journal: [{ day: 0, cityId: cities[0].id, kind: 'start', title: '', detail: '' }],
            tradeLimits: {
              boughtItems: {},
              soldItems: {},
              lastCityId: cities[0].id
            }
          }),
          currentScreen: 'city',
          selectedCityId: null,
          mapNotes: [],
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

        if (rationCount(inv) > 0) return false;
        const city = world.cityStates[player.cityId];
        if (!city) return !Object.values(inv).some(count => count > 0);
        const stock = stockOf(city);
        const cheapestRation = Math.min(...(['water', 'food'] as const)
          .filter(good => stock[good] > 0)
          .map(good => quoteItem(city, good, 1, 'buy')));
        const availableValue = (Object.keys(GOODS) as GoodId[]).reduce((sum, good) =>
          sum + quoteItem(city, good, Math.min(inv[good] ?? 0, WAREHOUSE_CAPACITY - stock[good]), 'sell'), 0);
        return availableValue < cheapestRation;
      },

      // Функция для траты ресурсов (вода или еда)
      spendResource: () => {
        const { world, player } = get();
        return consumeRations(player.inv, 1, world.seed, world.tick) ?? false;
      },

      // Тик рынков
      doTick: () => {
        const { world, player, currentScreen } = get();
        if (currentScreen !== 'city') return false;

        // Проверяем и тратим ресурсы
        const newInv = get().spendResource();
        if (newInv === false) {
          return false; // Не можем сделать тик без ресурсов
        }

        const nextWorld = advanceWorld(world);
        set({
          world: nextWorld,
          player: receiveJournalRadio(nextWorld, addJournal({
            ...player,
            inv: newInv,
            tradeLimits: {
              boughtItems: {},
              soldItems: {},
              lastCityId: player.cityId
            }
          }, { day: world.tick + 1, kind: 'wait', title: 'Rested for a day',
            detail: 'Rested for a day.' }))
        });

        return true;
      },

      // Предложение сделки
      proposeTrade: (give, take) => {
        const { world, player, currentScreen } = get();
        const city = world.cityStates[player.cityId];
        if (!city || currentScreen !== 'city') return false;
        const stock = stockOf(city);
        const validItems = (items: Record<GoodId, number>) =>
          Object.entries(items).every(([good, count]) =>
            Object.hasOwn(GOODS, good) && Number.isSafeInteger(count) && count > 0);
        if (!Object.keys(give).length || !Object.keys(take).length || !validItems(give) || !validItems(take)) return false;
        for (const [good, count] of Object.entries(give) as [GoodId, number][]) {
          if (count > (player.inv[good] ?? 0) || count + stock[good] > WAREHOUSE_CAPACITY || take[good]) return false;
        }
        for (const [good, count] of Object.entries(take) as [GoodId, number][]) {
          if (count > stock[good]) return false;
        }
        return quoteBasket(city, give, 'sell') >= quoteBasket(city, take, 'buy');
      },

      // Выполнение сделки
      executeTrade: (give: Record<GoodId, number>, take: Record<GoodId, number>) => {
        const { world, player } = get();

        if (!get().proposeTrade(give, take)) return false;

        const currentCity = world.cityStates[player.cityId];
        if (!currentCity) return false;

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
          world: { ...world, cityStates: { ...world.cityStates, [player.cityId]: exchangeStock(currentCity, give, take) } },
          player: addJournal({ ...player, inv: newInv }, { day: world.tick, kind: 'barter', title: '', detail: `Exchanged ${manifest(give)} for ${manifest(take)}.` })
        });

        return true;
      },

      setScreen: (screen) => {
        const { world, player } = get();
        set(screen === 'city' ? { currentScreen: screen, player: receiveJournalRadio(world, player) } : { currentScreen: screen });
      },
      setSelectedCity: (cityId) => set({ selectedCityId: cityId }),
      placeNote: (kind, target, source) => {
        const { world, mapNotes } = get();
        const notes = placeMapNote(mapNotes, world.roads, world.tick, kind, target, source);
        if (notes !== mapNotes) set({ mapNotes: notes });
      },
      removeNote: (kind, roadId) => {
        const { mapNotes } = get();
        const notes = removeMapNote(mapNotes, kind, roadId);
        if (notes !== mapNotes) set({ mapNotes: notes });
      },

      // Check only this adjacent road at departure, without consuming rations.
      checkPassage: (toCityId) => {
        const { world, player, currentScreen } = get();
        if (currentScreen !== 'city' && currentScreen !== 'map' && currentScreen !== 'guards') return false;
        const road = getRoad(player.cityId, toCityId, world.roads);
        if (!road) return false;
        const closed = isRoadClosed(world, road);
        const observed = rememberPassage(player, road, world.tick, closed);
        if (observed !== player) {
          const report = observed.reports?.at(-1);
          set({ player: report ? recordReport(world, observed, report) : observed });
        }
        return !closed;
      },

      // Resolve and persist the entire trip before playing the animation.
      // Reloading or duplicate animation callbacks cannot reroll the outcome.
      startTravel: (toCityId, guarded = false) => {
        const { world, currentScreen } = get();
        if (guarded ? currentScreen !== 'guards' : currentScreen !== 'city' && currentScreen !== 'map') return false;
        if (!get().checkPassage(toCityId)) return false;
        const result = resolveTrip(world, get().player, toCityId, guarded);
        if (!result) return false;
        set({
          world: result.world,
          player: addJournal(result.player, { day: result.world.tick, kind: 'travel',
            title: '', detail: result.ambushed ? `Ambushed; lost ${manifest(result.stolenItems)}.` : '' }),
          selectedCityId: null,
          isRobbed: result.ambushed,
          robbedItems: result.stolenItems,
          currentScreen: 'travel'
        });
        return true;
      },

      completeTravel: () => {
        const { world, player, currentScreen, isRobbed } = get();
        if (currentScreen !== 'travel') return;
        if (isRobbed) set({ currentScreen: 'robbed' });
        else set({ currentScreen: 'city', player: receiveJournalRadio(world, player) });
      },

      completeRobbery: () => {
        const { world, player, currentScreen } = get();
        if (currentScreen !== 'robbed') return;
        set({ isRobbed: false, robbedItems: {}, currentScreen: 'city', player: receiveJournalRadio(world, player) });
      }
    }),
    {
      name: 'wasteland-traders-save',
      partialize: (state) => ({
        world: state.world,
        player: state.player,
        mapNotes: state.mapNotes,
        currentScreen: state.currentScreen === 'travel' || state.currentScreen === 'robbed'
          ? state.currentScreen : 'city',
        isRobbed: state.isRobbed,
        robbedItems: state.robbedItems
      }),
      merge: (persisted, current) => {
        const saved = persisted as Partial<GameState> | undefined;
        const world = expandWorld(saved?.world ?? current.world);
        const currentScreen = saved?.currentScreen ?? current.currentScreen;
        const player = migrateJournal(world, saved?.player ?? current.player);
        return { ...current, ...saved, world, mapNotes: normalizeMapNotes(saved?.mapNotes, world.roads, world.tick), player: currentScreen === 'city' && world.cities.length
          ? receiveJournalRadio(world, player) : player };
      }
    }
  )
);
