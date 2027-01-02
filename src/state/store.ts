import {freezeFeed,archiveDay} from '../lib/feed.ts';
import {fit,refuel,type Job} from "../lib/workshop.ts";
import {signalAction,flightSignal,type SignalAction} from '../lib/signal.ts';
import { migrateCircuit, cleanCircuitWorld, cleanCircuitPlayer, cleanCircuitTrip } from '../lib/saveCleanup.ts';
import { dusk, inbound, unload } from '../lib/pad.ts';
import { acceptContract, deliverContract, removeIntroDelivery, refreshContracts, MIN_CIRCUIT_DELIVERY } from '../lib/contracts.ts';
import {cleanRouteNotes,toggleRoadNote,markRoute} from '../lib/routeNotes.ts';
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { World, Player, GoodId } from '../lib/types.ts';
import { markNotebookArrival, notebookTimeline } from '../lib/notebookTimeline.ts';
import { notebookItems, notebookPages } from '../lib/notebook.ts';
import { receiveNotebook } from '../lib/notebookReception.ts';
import { syncDailyDeliveries } from '../lib/journal.ts';
import { publishRadio } from '../lib/broadcasts.ts';
import { newGame, isBankrupt, rest, settleFirmBarter, journey } from '../lib/playerRules.ts';
import { createFreeGraph, forwardRoad } from '../lib/graph.ts';
import { GOOD_IDS } from '../lib/markets.ts';
import type { TripPresentation } from '../lib/tripPresentation.ts';
import { offerAvailable,offerBasket,proposeBazaarOffer,refreshOffers,MAX_LIVE_OFFERS,liveOffer,TRADE_CONFIRMATION_MS,type BazaarOffer } from '../lib/bazaar.ts';

export type GamePhase = 'briefing' | 'planning' | 'travelling' | 'encounter' | 'bankrupt';
interface SavedGame {
  world: World;
  player: Player;
  trip: TripPresentation | null;
  notebookArrivals: Record<number, number>;
  introPending: boolean;
  bazaarOffers: BazaarOffer[];
  bazaarSequence: number;
  bazaarRequested: GoodId | null;
  bazaarQuiet: boolean;
  notesPausedAt: number | null;
}
interface GameState extends SavedGame {
  investigate:(action:SignalAction)=>void;
  escortOpen: boolean;
  fill:(n:1|2|3|"full")=>boolean;
  install:(id:Job)=>void; cleanHull:()=>void;
  visit: () => void;
  tradeConfirmedUntil: number;
  bazaarConfirmation: number;
  toggleRouteAnnotation: (target:string, note:string) => void;
  checkFlight: (advance?:boolean) => void;
  requestBazaarGood: (good: GoodId | null) => void;
  nextBazaarOffer: () => boolean;
  revealBazaarOffer: (id: string) => void;
  declineBazaarOffer: (id: string) => boolean;
  dealBazaarOffer: (id: string) => boolean;
  doTick: () => boolean;
  acceptOrder: (id: string) => boolean;
  deliverOrder: (id: string) => boolean;
  setEscortOpen: (open: boolean) => void;
  startTravel: (toCityId: string, guarded?: boolean) => boolean;
  pauseEncounter: () => void;
  dismissEncounter: () => void;
  completeTravel: () => boolean;
  initializeGame: (seed?: number) => void;
  beginCampaign: () => void;
}

export function gamePhase({world, player, trip, introPending}: Pick<SavedGame,'world'|'player'|'trip'> & {introPending?: boolean;bazaarOffers?:BazaarOffer[];bazaarSequence?:number;bazaarQuiet?:boolean}): GamePhase {
  if (trip) return trip.encounter?.phase === 'paused' ? 'encounter' : 'travelling';
  if(world.cities.length && isBankrupt(world,player))return 'bankrupt';
  return introPending ? 'briefing' : 'planning';
}
const canPlan = (state: GameState) => gamePhase(state) === 'planning';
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
export const signalDemo=typeof window!=='undefined'&&new URLSearchParams(window.location?.search??'').get('story')==='signal';
const sceneDemo=typeof window!=='undefined'&&new URLSearchParams(window.location?.search??'').get('scene')==='demo';
// Isolated, repeatable visual trial. Never load or overwrite a real campaign.
const freeMode=typeof window!=='undefined'&&new URLSearchParams(window.location?.search??'').get('routes')!=='circuit'&&!signalDemo&&!sceneDemo&&!pilotMode;
export const SAVE_KEY = `wasteland-traders-save-v25-circuit${freeMode?'-free':''}${signalDemo?'-signal-v1':sceneDemo?'-scene-demo':pilotMode?'-pilot':''}`;
// A trial save takes precedence. Otherwise import the circuit once,
 // leaving its original key intact for rollback.
if(freeMode){
  try{
    const previous=localStorage.getItem('wasteland-traders-save-v25-circuit');
    if(previous&&!localStorage.getItem(SAVE_KEY))localStorage.setItem(SAVE_KEY,previous);
  }catch{ /* Storage may be disabled in private browsing. */ }
}
function archive(state:GameState,player:Player){
  const now=Date.now();
  return archiveDay(state.world,player,state.notebookArrivals[state.world.tick]??now,now);
}
function initialCampaign(seed?:number){
  if(signalDemo){
    const g=newGame(15);
    return {...g,player:{...g.player,signalDay:0,inv:{...g.player.inv,scrap:3,food:3}}};
  }
  if(!sceneDemo)return newGame(seed??Math.floor(Math.random()*1000000),pilotMode,freeMode);
  const game=newGame(2);
  return {...game,player:{...game.player,market:true,visits:{0:Date.now()},inv:{water:4,food:3,medicine:5,fuel:3,ammo:2,scrap:2}}};
}
export const useGameStore = create<GameState>()(
  persist(
    (set, get) => ({
      world: { seed: 0, tick: 0, cities: [], roads: [], cityStates: {} },
      player: { cityId: '', inv: {} },
      escortOpen: false, trip: null, notebookArrivals: {}, introPending: false, bazaarOffers: [], bazaarSequence: 0, bazaarRequested:null,bazaarQuiet:false, notesPausedAt: null, tradeConfirmedUntil: 0, bazaarConfirmation: 0,
      initializeGame: (seed) => set({
        ...initialCampaign(seed),
        escortOpen: false, trip: null, notebookArrivals: sceneDemo?{0:Date.now()}:{}, introPending: !sceneDemo&&!signalDemo, bazaarOffers: [], bazaarSequence: 0, bazaarRequested:null,bazaarQuiet:false, notesPausedAt: null, tradeConfirmedUntil: 0, bazaarConfirmation: 0,
      }),
      investigate:(action)=>{
        const s=get();
        if(!canBarter(s)||s.player.signalDay===undefined||s.player.market)return;
        const changed=signalAction(s.player,action);
        const player=changed&&{...changed,signal:{...changed.signal,dates:{...changed.signal?.dates,
          ...(action==='listen'?{}:{[action==='equip'||action==='observe'||action==='examine'?changed.cityId:action]:s.world.tick})}}};
        if(!player)return;
        if(action==='equip'){set({player,bazaarOffers:refreshOffers(s.world,player,s.bazaarOffers),bazaarQuiet:false});return;}
        if(action!=='repair'){set({player});return;}
        const arrival=unload(s.world,player);
        const next=rest(arrival?.world??s.world,archive(s,arrival?.player??player));
        if(next)set({...next,bazaarOffers:[],bazaarSequence:0,bazaarQuiet:false,bazaarRequested:null,
          notebookArrivals:markNotebookArrival(s.notebookArrivals,next.world.tick,(next.player.journal??[]).map(e=>e.day),Date.now())});
      },
      beginCampaign: () => {
        const state = get();
        if (gamePhase(state) !== 'briefing') return;
        set({ introPending: false, notebookArrivals: { [state.world.tick]: Date.now() } });
      },
      toggleRouteAnnotation:(target,note)=>{
        const s=get();if(!canPlan(s)||!s.world.cities.find(c=>c.id===s.player.cityId)?.neighbors.includes(target))return;
        if(s.world.freeRoutes){set({player:markRoute(s.world,s.player,target,note)});return;}
        const key=`${s.player.cityId}:${target}`,notes=s.player.routeAnnotations?.[key]??[];
        set({player:{...s.player,routeAnnotations:{...s.player.routeAnnotations,[key]:toggleRoadNote(notes,note)}}});
      },
      fill:(n)=>{
        const s=get();if(!canBarter(s)||s.player.market)return false;
        const player=refuel(s.player,n);if(!player)return false;
        set({player,bazaarOffers:refreshOffers(s.world,player,s.bazaarOffers),bazaarQuiet:false});return true;
      },
      cleanHull:()=>{
        const s=get(),p=s.player;
        if(!canBarter(s)||p.market||!(p.wear??0)||(p.inv.food??0)<1)return;
        const player={...p,wear:0,inv:{...p.inv,food:p.inv.food!-1}};
        set({player,bazaarOffers:refreshOffers(s.world,player,s.bazaarOffers),bazaarQuiet:false});
      },
      install:(id)=>{
        const s=get();if(!canBarter(s)||s.player.market)return;
        const player=fit(s.player,id);
        if(player)set({player,bazaarOffers:refreshOffers(s.world,player,s.bazaarOffers),bazaarQuiet:false});
      },
      visit:()=>{
        const s=get();if(!canBarter(s))return;
        const {player:p,world:w}=s, market=!p.market;
        const arriving=inbound(w,p);const flight=arriving?{...arriving}:undefined;
        const now=Date.now();
        const feed=freezeFeed(w,p,s.notebookArrivals[w.tick]??-Infinity,now);
        if(market&&flight?.receipt&&!feed.entries.some(n=>n.key==='unloaded'))flight.reportAt=now;
        const visits=market?{...p.visits,[w.tick]:now-(p.marketTime?.[w.tick]??0)}:p.visits;
        const marketTime=market?p.marketTime:{...p.marketTime,[w.tick]:now-(p.visits?.[w.tick]??now)};
        const started=s.notebookArrivals[w.tick]??now;
        const notebookArrivals=market?s.notebookArrivals:{...s.notebookArrivals,[w.tick]:started+Math.max(0,now-(p.visits?.[w.tick]??now)-(p.marketTime?.[w.tick]??0))};
        set({notebookArrivals,player:{...p,feed,market,visits,marketTime,flight:market&&flight&&!flight.due?{...flight,due:Date.now()+30000}:flight}});
      },
      checkFlight:(advance=false)=>{
        const {world,player}=get(),f=player.flight;
        if(!f||f.day!==world.tick||f.receipt||(!advance&&(!f.due||Date.now()<f.due)))return;
        const change=unload(world,player);
        if(change)set({...change,bazaarOffers:[],bazaarQuiet:false});
      },
      requestBazaarGood: (good) => {
        get().checkFlight();const state=get();
        if(!state.player.market||!canBarter(state)||(good!==null&&!GOOD_IDS.includes(good)))return;
        set({bazaarRequested:good,bazaarQuiet:false});
      },
      nextBazaarOffer: () => {
        get().checkFlight();const state=get();
        if(!state.player.market||!canBarter(state)||Date.now()<state.tradeConfirmedUntil)return false;
        const refreshed=refreshOffers(state.world,state.player,state.bazaarOffers);
        // A full board or a pending announcement is not exhausted demand.
        const busy=refreshed.filter(liveOffer).length>=MAX_LIVE_OFFERS||refreshed.some(o=>o.status==='announcing');
        if(busy)return false;
        const next=proposeBazaarOffer(state.world,state.player,refreshed,state.bazaarSequence,state.bazaarRequested);
        if(!next){
          set({bazaarOffers:refreshed,bazaarQuiet:true});
          return false;
        }
        set({bazaarOffers:[...refreshed.filter(liveOffer),...refreshed.filter(o=>!liveOffer(o)).slice(-30),next],bazaarSequence:state.bazaarSequence+1,bazaarQuiet:false});
        return true;
      },
      revealBazaarOffer: (id) => {
        get().checkFlight();const state=get();
        if(!state.player.market||!canBarter(state)||Date.now()<state.tradeConfirmedUntil)return;
        const row=state.bazaarOffers.find(o=>o.id===id&&o.status==='announcing');
        if(!row)return;
        set({bazaarOffers:state.bazaarOffers.map(o=>o===row?{...o,
          status:offerAvailable(state.world,state.player,o)?'active':'expired',revealedAt:Date.now()}:o)});
      },
      declineBazaarOffer: (id) => {
        get().checkFlight();const state=get();
        if(!state.player.market||!canBarter(state))return false;
        const row=state.bazaarOffers.find(o=>o.id===id&&o.status==='active');
        if(!row)return false;
        set({bazaarOffers:state.bazaarOffers.map(o=>o===row?{...o,status:'declined'}:o)});
        return true;
      },
      dealBazaarOffer: (id) => {
        get().checkFlight();const state=get();
        if(!state.player.market||!canBarter(state)||Date.now()<state.tradeConfirmedUntil)return false;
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
        if (!canBarter(state)||state.player.market) return false;
        const {world,player}=unload(state.world,state.player)??state;
        const next = rest(world, archive(state,player));
        if(next&&world.tick>=20&&world.tick%16===4&&player.signalDay===undefined)
          next.player={...next.player,signalDay:next.world.tick,signal:{origin:player.cityId}};
        if (!next) return false;
        set({ ...next, notesPausedAt:null, bazaarOffers:[], bazaarSequence:0,bazaarRequested:null,bazaarQuiet:false, tradeConfirmedUntil:0, notebookArrivals: markNotebookArrival(state.notebookArrivals, next.world.tick, (next.player.journal ?? []).map(e => e.day), Date.now()) });
        return true;
      },
      acceptOrder: (id) => {
        const state=get(); if(!canBarter(state))return false;
        const next=acceptContract(state.world,state.player,id);
        if(!next)return false; set({...next,bazaarQuiet:false,bazaarOffers:refreshOffers(next.world,next.player,state.bazaarOffers)}); return true;
      },
      deliverOrder: (id) => {
        const state=get(); if(!canBarter(state))return false;
        const next=deliverContract(state.world,state.player,id);
        if(!next)return false; set({...next,bazaarQuiet:false,bazaarOffers:refreshOffers(next.world,next.player,state.bazaarOffers)}); return true;
      },
      setEscortOpen: (open) => {
        const state = get();
        if (canPlan(state)&&!state.player.market&&!dusk(state.world.tick)) set({ escortOpen: open });
      },
      startTravel: (toCityId, guarded = false) => {
        const state = get();
        if (state.player.market||dusk(state.world.tick)||!canPlan(state) || guarded !== state.escortOpen) return false;
        const { world, player } = unload(state.world,state.player)??state;
        const road = forwardRoad(player.cityId, toCityId, world.roads);
        const result = journey(world, archive(state,player), toCityId, guarded);
        if (!result || !road) return false;
        const trip: TripPresentation = {
          from: player.cityId, to: toCityId, duration: result.duration, departedAt: world.tick,
          ...(result.fatalProgress!==undefined ? {fatalProgress:result.fatalProgress} : {}),
          ...(result.ambushed ? { encounter: {
            guarded, returned: result.returnedAfterAmbush,
            phase: 'approaching', stolenItems: result.stolenItems, gangId:result.gangId,
          } } : {}),
          departureWorld: world, departureInventory: player.inv, departureNoticeId:player.survival?.notices.at(-1)?.id??0, departureReports: player.reports, departureReputation: player.reputation, departureContracts: player.contracts, departureLegacy:player.legacy,
        };
        // Resolve once, persist before any animation. No hidden re-roll on reload.
        set({ world: result.world, player: {...flightSignal(player,result.player,result.world.tick),wear:Math.min(6,(player.wear??0)+1)}, trip, escortOpen: false, notesPausedAt:null,bazaarOffers:[],bazaarSequence:0,bazaarRequested:null,bazaarQuiet:false,tradeConfirmedUntil:0 });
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
        const { world, player, trip, notebookArrivals } = get();
        if (!trip || (trip.encounter && trip.encounter.phase !== 'resolved')) return false;
        const arrived = isBankrupt(world, player) ? player : receiveNotebook(world, player);
        set({ trip: null, player: arrived,  notesPausedAt:null, notebookArrivals: markNotebookArrival(notebookArrivals, world.tick, (arrived.journal ?? []).map(e => e.day), Date.now()) });
        return true;
      },
    }),
    {
      name: SAVE_KEY,
      partialize: ({ world, player, trip, notebookArrivals, introPending, bazaarOffers,bazaarSequence,bazaarRequested,bazaarQuiet,notesPausedAt }): SavedGame => ({ world, player, trip, notebookArrivals, introPending,bazaarOffers,bazaarSequence,bazaarRequested,bazaarQuiet,notesPausedAt }),
      merge: (persisted, current) => {
        const saved = persisted as SavedGame | undefined;
        if (!saved?.world?.cities.length || !saved.player || !saved.world.cityStates[saved.player.cityId]) return current;
        const arrivals=saved.notebookArrivals??{};
        const day=saved.world.tick;
        const paused=typeof saved.notesPausedAt==='number'&&arrivals[day]!==undefined;
        const migrated=migrateCircuit(cleanCircuitWorld(saved.world),cleanCircuitPlayer(saved.player));
        if(freeMode&&!migrated.world.freeRoutes){
          migrated.world={...migrated.world,...createFreeGraph(),freeRoutes:true};
          for(const [edge,notes] of Object.entries(migrated.player.routeAnnotations??{})){
            const [from,to]=edge.split(':');
            if(from===migrated.player.cityId)for(const text of cleanRouteNotes(notes))
              migrated.player=markRoute(migrated.world,migrated.player,to,text);
          }
        }
        const clean=removeIntroDelivery(migrated.world,migrated.player);
        const resized=clean.world.war?.influence&&clean.world.war.offers.some(o=>o.id.startsWith('circuit:')&&o.quantity<MIN_CIRCUIT_DELIVERY)?refreshContracts(clean.world):clean.world;
        const world=resized.war?.influence?publishRadio(resized):resized;
        const restored=saved.trip?clean.player:receiveNotebook(world,syncDailyDeliveries(world,clean.player));
        const player={...restored,routeAnnotations:Object.fromEntries(Object.entries(saved.trip?{}:restored.routeAnnotations??{}).filter(([id])=>id.startsWith(`${restored.cityId}:`)).map(([id,notes])=>[id,cleanRouteNotes(notes)]))};
        return { ...current,
          notesPausedAt:null,tradeConfirmedUntil:0,bazaarConfirmation:0,
          bazaarOffers:saved.trip?[]:refreshOffers(world,player,saved.player.cityId===player.cityId?saved.bazaarOffers??[]:[]),
          bazaarSequence:saved.bazaarSequence??0,
          bazaarRequested:saved.trip?null:saved.bazaarRequested??null,bazaarQuiet:!saved.trip&&!!saved.bazaarQuiet,
          world, player, trip: cleanCircuitTrip(saved.trip ?? null),
          notebookArrivals: paused?completedNotesArrival(world,player,arrivals,Date.now()):arrivals, introPending: saved.introPending === true,
          escortOpen: false,
        };
      },
    },
  ),
);
