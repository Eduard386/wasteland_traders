import { arrivalDaylight, isDaylight, type Daylight } from '../lib/daylight.ts';
import { acceptContract, deliverContract } from '../lib/contracts.ts';
import { canEnter, canUseRoad, isExiled } from '../lib/war.ts';
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { World, Player, Inventory, GoodId, RoadServiceKind } from '../lib/types.ts';
import { markNotebookArrival } from '../lib/notebookTimeline.ts';
import { receiveNotebook } from '../lib/notebookReception.ts';
import { syncDailyDeliveries } from '../lib/journal.ts';
import { newGame, isBankrupt, rest, canTrade, barter, journey } from '../lib/playerRules.ts';
import { commissionRoadService } from '../lib/roadServices.ts';
import { getRoad } from '../lib/graph.ts';
import type { TripPresentation } from '../lib/tripPresentation.ts';
import { normalizeMapNotes, placeMapNote, removeMapNote, roadKey, type MapNote, type MapNoteKind } from '../lib/mapNotes.ts';

export type GamePhase = 'briefing' | 'planning' | 'travelling' | 'encounter' | 'bankrupt' | 'finished' | 'exiled';
interface SavedGame {
  world: World;
  player: Player;
  mapNotes: MapNote[];
  trip: TripPresentation | null;
  notebookArrivals: Record<number, number>;
  introPending: boolean;
  daylight: Daylight; // presentation only; changes on committed arrival
}
interface GameState extends SavedGame {
  selectedCityId: string | null;
  escortOpen: boolean;
  doTick: () => boolean;
  fundRoadService: (kind: RoadServiceKind, from: string, to: string) => boolean;
  acceptOrder: (id: string) => boolean;
  deliverOrder: (id: string) => boolean;
  proposeTrade: (give: Inventory, take: Inventory) => boolean;
  executeTrade: (give: Inventory, take: Inventory) => boolean;
  setEscortOpen: (open: boolean) => void;
  setSelectedCity: (cityId: string | null) => void;
  placeNote: (kind: MapNoteKind, target: string, cargo?: GoodId) => void;
  removeNote: (kind: MapNoteKind, roadId: string) => void;
  startTravel: (toCityId: string, guarded?: boolean) => boolean;
  pauseEncounter: () => void;
  dismissEncounter: () => void;
  completeTravel: () => boolean;
  initializeGame: (seed?: number) => void;
  beginCampaign: () => void;
}

export function gamePhase({world, player, trip, introPending}: Pick<SavedGame,'world'|'player'|'trip'> & {introPending?: boolean}): GamePhase {
  if (trip) return trip.encounter?.phase === 'paused' ? 'encounter' : 'travelling';
  if(world.war?.winner)return 'finished';
  if(isExiled(world,player))return 'exiled';
  return world.cities.length && isBankrupt(world, player) ? 'bankrupt' : introPending ? 'briefing' : 'planning';
}
const canPlan = (state: GameState) => gamePhase(state) === 'planning';
const legalRoadNote = (state:GameState, id:string) => state.world.roads.some(road=>roadKey(road)===id&&canUseRoad(state.world,state.player,road));
const legalSelection = (state:GameState, world:World, player:Player) => state.selectedCityId && !canEnter(world,player,state.selectedCityId) ? {selectedCityId:null,escortOpen:false} : {};
const canBarter = (state: GameState) => canPlan(state) && !state.escortOpen;

// A clean save namespace deliberately abandons pre-tabletop schemas. The
// current run is still atomic and survives ordinary page reloads.
export const SAVE_KEY = 'wasteland-traders-save-v17';
export const useGameStore = create<GameState>()(
  persist(
    (set, get) => ({
      world: { seed: 0, tick: 0, cities: [], roads: [], cityStates: {} },
      player: { cityId: '', inv: {} },
      selectedCityId: null, escortOpen: false, mapNotes: [], trip: null, notebookArrivals: {}, introPending: false, daylight: "morning",
      initializeGame: (seed) => set({
        ...newGame(seed ?? Math.floor(Math.random() * 1000000)),
        selectedCityId: null, escortOpen: false, mapNotes: [], trip: null, notebookArrivals: {}, introPending: true, daylight: "morning",
      }),
      beginCampaign: () => {
        const state = get();
        if (gamePhase(state) !== 'briefing') return;
        set({ introPending: false, notebookArrivals: { [state.world.tick]: Date.now() } });
      },
      doTick: () => {
        const state = get();
        if (!canBarter(state)) return false;
        const next = rest(state.world, state.player);
        if (!next) return false;
        set({ ...next, ...legalSelection(state,next.world,next.player), notebookArrivals: markNotebookArrival(state.notebookArrivals, next.world.tick, (next.player.journal ?? []).map(e => e.day), Date.now()) });
        return true;
      },
      fundRoadService: (kind, from, to) => {
        const state=get(); if(!canBarter(state))return false;
        const next=commissionRoadService(state.world,state.player,{from,to},kind);
        if(!next)return false; set(next); return true;
      },
      acceptOrder: (id) => {
        const state=get(); if(!canBarter(state))return false;
        const next=acceptContract(state.world,state.player,id);
        if(!next)return false; set(next); return true;
      },
      deliverOrder: (id) => {
        const state=get(); if(!canBarter(state))return false;
        const next=deliverContract(state.world,state.player,id);
        if(!next)return false; set({...next,...legalSelection(state,next.world,next.player)}); return true;
      },
      proposeTrade: (give, take) => {
        const state = get();
        return canBarter(state) && canTrade(state.world, state.player, give, take);
      },
      executeTrade: (give, take) => {
        const state = get();
        if (!canBarter(state)) return false;
        const next = barter(state.world, state.player, give, take);
        if (!next) return false;
        set(next);
        return true;
      },
      setEscortOpen: (open) => {
        const state = get();
        if (canPlan(state)) set({ escortOpen: open });
      },
      setSelectedCity: (cityId) => {
        const state=get();
        if (canPlan(state)&&(!cityId||canEnter(state.world,state.player,cityId))) set({ selectedCityId: cityId, escortOpen: false });
      },
      placeNote: (kind, target, cargo) => {
        const state = get();
        if (!canPlan(state)||!legalRoadNote(state,target)) return;
        const notes = placeMapNote(state.mapNotes, state.world.roads, state.world.tick, kind, target, cargo);
        if (notes !== state.mapNotes) set({ mapNotes: notes });
      },
      removeNote: (kind, roadId) => {
        const state = get();
        if (!canPlan(state)||!legalRoadNote(state,roadId)) return;
        const notes = removeMapNote(state.mapNotes, kind, roadId);
        if (notes !== state.mapNotes) set({ mapNotes: notes });
      },
      startTravel: (toCityId, guarded = false) => {
        const state = get();
        if (!canPlan(state) || guarded !== state.escortOpen) return false;
        const { world, player } = state;
        const road = getRoad(player.cityId, toCityId, world.roads);
        const result = journey(world, player, toCityId, guarded);
        if (!result || !road) return false;
        const trip: TripPresentation = {
          from: player.cityId, to: toCityId, duration: road.length, departedAt: world.tick,
          ...(result.blockedOn !== undefined ? { blockedOn: result.blockedOn } : {}),
          ...(result.denied ? { denied: true } : {}),
          ...(result.ambushed ? { encounter: {
            guarded, returned: result.returnedAfterAmbush || !!result.denied,
            phase: 'approaching', stolenItems: result.stolenItems,
          } } : {}),
          departureWorld: world, departureInventory: player.inv, departureReports: player.reports, departureReputation: player.reputation, departureContracts: player.contracts, departureLegacy:player.legacy,
        };
        // Resolve once, persist before any animation. No hidden re-roll on reload.
        set({ world: result.world, player: result.player, trip, selectedCityId: null, escortOpen: false });
        return true;
      },
      pauseEncounter: () => {
        const { trip } = get();
        if (trip?.encounter?.phase === 'approaching') set({ trip: { ...trip, encounter: { ...trip.encounter, phase: 'paused' } } });
      },
      dismissEncounter: () => {
        const { trip } = get();
        if (trip?.encounter?.phase === 'paused') set({ trip: { ...trip, encounter: { ...trip.encounter, phase: 'resolved' } } });
      },
      completeTravel: () => {
        const { world, player, trip, notebookArrivals, daylight } = get();
        if (!trip || (trip.encounter && trip.encounter.phase !== 'resolved')) return false;
        const arrived = receiveNotebook(world, player);
        set({ trip: null, player: arrived, daylight: arrivalDaylight(world.seed, world.tick, arrived.cityId, daylight), notebookArrivals: markNotebookArrival(notebookArrivals, world.tick, (arrived.journal ?? []).map(e => e.day), Date.now()) });
        return true;
      },
    }),
    {
      name: SAVE_KEY,
      partialize: ({ world, player, mapNotes, trip, notebookArrivals, introPending, daylight }): SavedGame => ({ world, player, mapNotes, trip, notebookArrivals, introPending, daylight }),
      merge: (persisted, current) => {
        const saved = persisted as SavedGame | undefined;
        if (!saved?.world?.cities.length || !saved.player || !saved.world.cityStates[saved.player.cityId]) return current;
        return { ...current,
          world: saved.world, player: saved.trip ? saved.player : syncDailyDeliveries(saved.world,saved.player), trip: saved.trip ?? null,
          notebookArrivals: saved.notebookArrivals ?? {}, introPending: saved.introPending === true,
          daylight: isDaylight(saved.daylight) ? saved.daylight : "morning",
          mapNotes: normalizeMapNotes(saved.mapNotes, saved.world.roads, saved.world.tick),
          selectedCityId: null, escortOpen: false,
        };
      },
    },
  ),
);
