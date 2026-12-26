import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { type World, type Player, type GoodId } from '../lib/types.ts';
import { consumeRations, rationCount } from '../lib/travel.ts';
import { receiveJournalRadio, migrateJournal } from '../lib/journal.ts';
import { newGame, isBankrupt, rest, canTrade, barter, journey } from '../lib/playerRules.ts';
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
        const { world, player } = newGame(seed ?? Math.floor(Math.random() * 1000000));
        set({ world, player,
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
      isBankrupt: () => isBankrupt(get().world, get().player),

      // Функция для траты ресурсов (вода или еда)
      spendResource: () => {
        const { world, player } = get();
        return consumeRations(player.inv, 1, world.seed, world.tick) ?? false;
      },

      // Тик рынков
      doTick: () => {
        const { world, player, currentScreen } = get();
        if (currentScreen !== 'city') return false;
        const next = rest(world, player);
        if (!next) return false;
        set(next);
        return true;
      },

      proposeTrade: (give, take) => {
        const { world, player, currentScreen } = get();
        return currentScreen === 'city' && canTrade(world, player, give, take);
      },

      executeTrade: (give, take) => {
        const { world, player, currentScreen } = get();
        if (currentScreen !== 'city') return false;
        const next = barter(world, player, give, take);
        if (!next) return false;
        set(next);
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

      // Resolve and persist the entire trip before playing the animation.
      // Reloading or duplicate animation callbacks cannot reroll the outcome.
      startTravel: (toCityId, guarded = false) => {
        const { world, currentScreen } = get();
        if (guarded ? currentScreen !== 'guards' : currentScreen !== 'city' && currentScreen !== 'map') return false;
        const result = journey(world, get().player, toCityId, guarded);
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
