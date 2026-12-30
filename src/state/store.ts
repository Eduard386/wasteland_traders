import { REGION_IDS, REGION_EFFECT_IDS, normalizeRegionNotes, type RegionId, type RegionNote, type RegionEffect } from '../lib/regions.ts';
import { restoreHomeLetter } from '../lib/legacy.ts';
import { arrivalDaylight, isDaylight, type Daylight } from '../lib/daylight.ts';
import { acceptContract, canDeliver, deliverContract } from '../lib/contracts.ts';
import { canEnter, canUseRoad, isExiled } from '../lib/war.ts';
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { World, Player, Inventory, GoodId, RoadServiceKind } from '../lib/types.ts';
import { markNotebookArrival, notebookTimeline } from '../lib/notebookTimeline.ts';
import { notebookItems, notebookPages } from '../lib/notebook.ts';
import { receiveNotebook } from '../lib/notebookReception.ts';
import { syncDailyDeliveries } from '../lib/journal.ts';
import { newGame, isBankrupt, rest, canTrade, barter, settleFirmBarter, journey } from '../lib/playerRules.ts';
import { commissionRoadService } from '../lib/roadServices.ts';
import { getRoad } from '../lib/graph.ts';
import { GOOD_IDS } from '../lib/markets.ts';
import { rationCount } from '../lib/travel.ts';
import type { TripPresentation } from '../lib/tripPresentation.ts';
import { offerAvailable,offerBasket,offersRations,proposeBazaarOffer,refreshOffers,MAX_DAILY_OFFERS,MAX_LIVE_OFFERS,liveOffer,TRADE_CONFIRMATION_MS,type BazaarOffer } from '../lib/bazaar.ts';
import { normalizeMapNotes, placeMapNote, removeMapNote, roadKey, type MapNote, type MapNoteKind } from '../lib/mapNotes.ts';

export type GamePhase = 'briefing' | 'planning' | 'travelling' | 'encounter' | 'bankrupt' | 'finished' | 'exiled';
interface SavedGame {
  world: World;
  player: Player;
  mapNotes: MapNote[];
  regionNotes: RegionNote[];
  trip: TripPresentation | null;
  notebookArrivals: Record<number, number>;
  introPending: boolean;
  bazaarOffers: BazaarOffer[];
  bazaarSequence: number;
  bazaarRequested: GoodId | null;
  bazaarQuiet: boolean;
  notesPausedAt: number | null;
  daylight: Daylight; // presentation only; changes on committed arrival
}
interface GameState extends SavedGame {
  selectedCityId: string | null;
  escortOpen: boolean;
  notebookTradeOpen: boolean;
  notebookRewardsOpen: boolean;
  tradeConfirmedUntil: number;
  bazaarConfirmation: number;
  setNotebookTrade: (open: boolean) => void;
  setNotebookRewards: (open: boolean) => void;
  requestBazaarGood: (good: GoodId | null) => void;
  nextBazaarOffer: () => boolean;
  revealBazaarOffer: (id: string) => void;
  declineBazaarOffer: (id: string) => boolean;
  dealBazaarOffer: (id: string) => boolean;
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
  toggleRegionNote:(id:RegionId,effect:RegionEffect)=>void;
  startTravel: (toCityId: string, guarded?: boolean) => boolean;
  pauseEncounter: () => void;
  dismissEncounter: () => void;
  completeTravel: () => boolean;
  initializeGame: (seed?: number) => void;
  beginCampaign: () => void;
}

export function gamePhase({world, player, trip, introPending, bazaarOffers=[],bazaarSequence=0,bazaarQuiet=false}: Pick<SavedGame,'world'|'player'|'trip'> & {introPending?: boolean;bazaarOffers?:BazaarOffer[];bazaarSequence?:number;bazaarQuiet?:boolean}): GamePhase {
  if (trip) return trip.encounter?.phase === 'paused' ? 'encounter' : 'travelling';
  if(world.war?.winner)return 'finished';
  if(isExiled(world,player))return 'exiled';
  if(world.cities.length && (isBankrupt(world,player)||
    (rationCount(player.inv)===0&&(bazaarSequence>=MAX_DAILY_OFFERS||bazaarQuiet)))){
    // A firm outstanding price can still buy a survival ration even when
    // today's ordinary market would declare this trader insolvent.
    const rescue=bazaarOffers.some(o=>(o.status==='active'||o.status==='announcing')&&
      offersRations(o)&&offerAvailable(world,player,o));
    const deliverable=player.contracts?.some(c=>canDeliver(world,player,c));
    if(!rescue&&!deliverable)return 'bankrupt';
  }
  return introPending ? 'briefing' : 'planning';
}
const canPlan = (state: GameState) => gamePhase(state) === 'planning';
const legalRoadNote = (state:GameState, id:string) => state.world.roads.some(road=>roadKey(road)===id&&canUseRoad(state.world,state.player,road));
const legalSelection = (state:GameState, world:World, player:Player) => state.selectedCityId && !canEnter(world,player,state.selectedCityId) ? {selectedCityId:null,escortOpen:false} : {};
const canBarter = (state: GameState) => canPlan(state) && !state.escortOpen;

// Opening Notes is a page change, not a new reception. Reveal every
// recorded item immediately and place its cue outside the live audio window.
// A new city/day still starts its normal fresh reception clock.
function completedNotesArrival(world:World,player:Player,arrivals:Record<number,number>,now:number){
  const day=world.tick,arrival=arrivals[day];
  if(arrival===undefined)return arrivals;
  const page=notebookPages(world,player)[0];
  const items=notebookItems(world,page.entries,page.cityId);
  const introDelay=page.day===0&&items.some(item=>item.kind==='delivery'&&item.prewritten&&item.delivery.offer.id===world.opening?.offerId)?4000:0;
  const end=Math.max(0,...notebookTimeline(items,0).map(note=>note.endsAt));
  const completed=Math.min(arrival,now-end-introDelay-2000);
  return completed===arrival?arrivals:{...arrivals,[day]:completed};
}

// A clean save namespace deliberately abandons pre-tabletop schemas. The
// current run is still atomic and survives ordinary page reloads.
const pilotMode=typeof window!=='undefined'&&new URLSearchParams(window.location?.search??'').get('pilot')==='1';
const sceneDemo=typeof window!=='undefined'&&new URLSearchParams(window.location?.search??'').get('scene')==='demo';
// Isolated, repeatable visual trial. Never load or overwrite a real campaign.
export const SAVE_KEY = `wasteland-traders-save-v23${sceneDemo?'-scene-demo':pilotMode?'-pilot':''}`;
function initialCampaign(seed?:number){
  if(!sceneDemo)return newGame(seed??Math.floor(Math.random()*1000000),true,pilotMode);
  const game=newGame(2);
  return {...game,player:{...game.player,inv:{water:4,food:3,medicine:5,fuel:3,ammo:2,scrap:2}}};
}
export const useGameStore = create<GameState>()(
  persist(
    (set, get) => ({
      world: { seed: 0, tick: 0, cities: [], roads: [], cityStates: {} },
      player: { cityId: '', inv: {} },
      selectedCityId: null, escortOpen: false, mapNotes: [], regionNotes:[], trip: null, notebookArrivals: {}, introPending: false, daylight: "morning", bazaarOffers: [], bazaarSequence: 0, bazaarRequested:null,bazaarQuiet:false, notesPausedAt: null, notebookTradeOpen: false, notebookRewardsOpen: false, tradeConfirmedUntil: 0, bazaarConfirmation: 0,
      initializeGame: (seed) => set({
        ...initialCampaign(seed),
        selectedCityId: null, escortOpen: false, mapNotes: [], regionNotes:[], trip: null, notebookArrivals: sceneDemo?{0:Date.now()}:{}, introPending: !sceneDemo, daylight: "morning", bazaarOffers: [], bazaarSequence: 0, bazaarRequested:null,bazaarQuiet:false, notesPausedAt: null, notebookTradeOpen: false, notebookRewardsOpen: false, tradeConfirmedUntil: 0, bazaarConfirmation: 0,
      }),
      beginCampaign: () => {
        const state = get();
        if (gamePhase(state) !== 'briefing') return;
        set({ introPending: false, notebookArrivals: { [state.world.tick]: Date.now() } });
      },
      setNotebookTrade: (open) => {
        const state=get();
        if(open===state.notebookTradeOpen || (open&&!canBarter(state)))return;
        const now=Date.now();
        set({
          notebookTradeOpen:open, notebookRewardsOpen:false, notesPausedAt:open?(state.notesPausedAt??now):null,
          notebookArrivals:!open?completedNotesArrival(state.world,state.player,state.notebookArrivals,now):state.notebookArrivals,
        });
      },
      setNotebookRewards: (open) => {
        const state=get();
        if(open===state.notebookRewardsOpen || (open&&!['planning','travelling'].includes(gamePhase(state))))return;
        const now=Date.now();
        set({
          notebookTradeOpen:false, notebookRewardsOpen:open,
          notesPausedAt:open?(state.notesPausedAt??now):null,
          notebookArrivals:!open?completedNotesArrival(state.world,state.player,state.notebookArrivals,now):state.notebookArrivals,
        });
      },
      requestBazaarGood: (good) => {
        const state=get();
        if(!state.notebookTradeOpen||!canBarter(state)||(good!==null&&!GOOD_IDS.includes(good)))return;
        set({bazaarRequested:good,bazaarQuiet:false});
      },
      nextBazaarOffer: () => {
        const state=get();
        if(!state.notebookTradeOpen||!canBarter(state)||Date.now()<state.tradeConfirmedUntil)return false;
        const refreshed=refreshOffers(state.world,state.player,state.bazaarOffers);
        // A full board or a pending announcement is not exhausted demand.
        const busy=refreshed.filter(liveOffer).length>=MAX_LIVE_OFFERS||refreshed.some(o=>o.status==='announcing');
        if(busy||state.bazaarSequence>=MAX_DAILY_OFFERS)return false;
        const next=proposeBazaarOffer(state.world,state.player,refreshed,state.bazaarSequence,state.bazaarRequested);
        if(!next){
          set({bazaarOffers:refreshed,bazaarQuiet:true});
          return false;
        }
        set({bazaarOffers:[...refreshed,next],bazaarSequence:state.bazaarSequence+1,bazaarQuiet:false});
        return true;
      },
      revealBazaarOffer: (id) => {
        const state=get();
        if(!state.notebookTradeOpen||!canBarter(state)||Date.now()<state.tradeConfirmedUntil)return;
        const row=state.bazaarOffers.find(o=>o.id===id&&o.status==='announcing');
        if(!row)return;
        set({bazaarOffers:state.bazaarOffers.map(o=>o===row?{...o,
          status:offerAvailable(state.world,state.player,o)?'active':'expired',revealedAt:Date.now()}:o)});
      },
      declineBazaarOffer: (id) => {
        const state=get();
        if(!state.notebookTradeOpen||!canBarter(state))return false;
        const row=state.bazaarOffers.find(o=>o.id===id&&o.status==='active');
        if(!row)return false;
        set({bazaarOffers:state.bazaarOffers.map(o=>o===row?{...o,status:'declined'}:o)});
        return true;
      },
      dealBazaarOffer: (id) => {
        const state=get();
        if(!state.notebookTradeOpen||!canBarter(state)||Date.now()<state.tradeConfirmedUntil)return false;
        const row=state.bazaarOffers.find(o=>o.id===id&&o.status==='active');
        if(!row)return false;
        if(!offerAvailable(state.world,state.player,row)){
          set({bazaarOffers:refreshOffers(state.world,state.player,state.bazaarOffers)});
          return false;
        }
        const {give,take}=offerBasket(row);
        const next=settleFirmBarter(state.world,state.player,give,take);
        if(!next)return false;
        set({...next,bazaarOffers:refreshOffers(next.world,next.player,state.bazaarOffers.map(o=>o===row?{...o,status:'dealt'}:o)),
          bazaarQuiet:false,bazaarConfirmation:state.bazaarConfirmation+1,tradeConfirmedUntil:Date.now()+TRADE_CONFIRMATION_MS});
        return true;
      },
      doTick: () => {
        const state = get();
        if (!canBarter(state)) return false;
        const next = rest(state.world, state.player);
        if (!next) return false;
        set({ ...next, ...legalSelection(state,next.world,next.player), notebookTradeOpen:false,notebookRewardsOpen:false, notesPausedAt:null, bazaarOffers:[], bazaarSequence:0,bazaarRequested:null,bazaarQuiet:false, tradeConfirmedUntil:0, notebookArrivals: markNotebookArrival(state.notebookArrivals, next.world.tick, (next.player.journal ?? []).map(e => e.day), Date.now()) });
        return true;
      },
      fundRoadService: (kind, from, to) => {
        const state=get(); if(!canBarter(state))return false;
        const next=commissionRoadService(state.world,state.player,{from,to},kind);
        if(!next)return false; set({...next,bazaarQuiet:false,bazaarOffers:refreshOffers(next.world,next.player,state.bazaarOffers)}); return true;
      },
      acceptOrder: (id) => {
        const state=get(); if(!canBarter(state))return false;
        const next=acceptContract(state.world,state.player,id);
        if(!next)return false; set({...next,bazaarQuiet:false,bazaarOffers:refreshOffers(next.world,next.player,state.bazaarOffers)}); return true;
      },
      deliverOrder: (id) => {
        const state=get(); if(!canBarter(state))return false;
        const next=deliverContract(state.world,state.player,id);
        if(!next)return false; set({...next,...legalSelection(state,next.world,next.player),bazaarQuiet:false,bazaarOffers:refreshOffers(next.world,next.player,state.bazaarOffers)}); return true;
      },
      proposeTrade: (give, take) => {
        const state = get();
        return canBarter(state) && canTrade(state.world, state.player, give, take);
      },
      executeTrade: (give, take) => {
        const state = get();
        if (!canBarter(state)||Date.now()<state.tradeConfirmedUntil) return false;
        const next = barter(state.world, state.player, give, take);
        if (!next) return false;
        set({...next,bazaarQuiet:false,bazaarOffers:refreshOffers(next.world,next.player,state.bazaarOffers),tradeConfirmedUntil:Date.now()+TRADE_CONFIRMATION_MS});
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
      toggleRegionNote:(region,effect)=>{
        const state=get();if(!canPlan(state)||!REGION_IDS.includes(region)||!REGION_EFFECT_IDS.includes(effect))return;
        const notes=state.regionNotes;
        set({regionNotes:notes.some(n=>n.region===region&&n.effect===effect)?notes.filter(n=>n.region!==region||n.effect!==effect):[...notes,{region,effect}]});
      },
      startTravel: (toCityId, guarded = false) => {
        const state = get();
        if (!canPlan(state) || guarded !== state.escortOpen) return false;
        const { world, player } = state;
        const road = getRoad(player.cityId, toCityId, world.roads);
        const result = journey(world, player, toCityId, guarded);
        if (!result || !road) return false;
        const trip: TripPresentation = {
          from: player.cityId, to: toCityId, duration: result.duration, departedAt: world.tick,
          ...(result.blockedOn !== undefined ? { blockedOn: result.blockedOn } : {}),
          ...(result.denied ? { denied: true } : {}),
          ...(result.ambushed ? { encounter: {
            guarded, returned: result.returnedAfterAmbush || !!result.denied,
            phase: 'approaching', stolenItems: result.stolenItems, gangId:result.gangId,
          } } : {}),
          departureWorld: world, departureInventory: player.inv, departureReports: player.reports, departureReputation: player.reputation, departureContracts: player.contracts, departureLegacy:player.legacy,
        };
        // Resolve once, persist before any animation. No hidden re-roll on reload.
        set({ world: result.world, player: result.player, trip, selectedCityId: null, escortOpen: false, notebookTradeOpen:false,notebookRewardsOpen:false,notesPausedAt:null,bazaarOffers:[],bazaarSequence:0,bazaarRequested:null,bazaarQuiet:false,tradeConfirmedUntil:0 });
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
        set({ trip: null, player: arrived, notebookTradeOpen:false, notebookRewardsOpen:false, notesPausedAt:null, daylight: arrivalDaylight(world.seed, world.tick, arrived.cityId, daylight), notebookArrivals: markNotebookArrival(notebookArrivals, world.tick, (arrived.journal ?? []).map(e => e.day), Date.now()) });
        return true;
      },
    }),
    {
      name: SAVE_KEY,
      partialize: ({ world, player, mapNotes, regionNotes, trip, notebookArrivals, introPending, daylight, bazaarOffers,bazaarSequence,bazaarRequested,bazaarQuiet,notesPausedAt }): SavedGame => ({ world, player, mapNotes, regionNotes, trip, notebookArrivals, introPending, daylight,bazaarOffers,bazaarSequence,bazaarRequested,bazaarQuiet,notesPausedAt }),
      merge: (persisted, current) => {
        const saved = persisted as SavedGame | undefined;
        if (!saved?.world?.cities.length || !saved.player || !saved.world.cityStates[saved.player.cityId]) return current;
        const arrivals=saved.notebookArrivals??{};
        const day=saved.world.tick;
        const paused=typeof saved.notesPausedAt==='number'&&arrivals[day]!==undefined;
        const player=restoreHomeLetter(saved.world,saved.trip ? saved.player : syncDailyDeliveries(saved.world,saved.player));
        return { ...current,
          notebookTradeOpen:false,notebookRewardsOpen:false,notesPausedAt:null,tradeConfirmedUntil:0,bazaarConfirmation:0,
          bazaarOffers:saved.trip?[]:refreshOffers(saved.world,saved.player,saved.bazaarOffers??[]),
          bazaarSequence:saved.bazaarSequence??0,
          bazaarRequested:saved.trip?null:saved.bazaarRequested??null,bazaarQuiet:!saved.trip&&!!saved.bazaarQuiet,
          world: saved.world, player, trip: saved.trip ?? null,
          notebookArrivals: paused?completedNotesArrival(saved.world,player,arrivals,Date.now()):arrivals, introPending: saved.introPending === true,
          daylight: isDaylight(saved.daylight) ? saved.daylight : "morning",
          mapNotes: normalizeMapNotes(saved.mapNotes, saved.world.roads, saved.world.tick),
          regionNotes:normalizeRegionNotes(saved.regionNotes),
          selectedCityId: null, escortOpen: false,
        };
      },
    },
  ),
);
