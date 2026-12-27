// 6 товаров
export type GoodId = "water" | "food" | "fuel" | "ammo" | "scrap" | "medicine";

export const GOODS: Record<GoodId, string> = {
  water: "Water",
  food: "Food",
  fuel: "Fuel",
  ammo: "Ammo",
  scrap: "Scrap",
  medicine: "Medicine",
};

// Рынки (режимы города)
export type MarketMode = "ALL2" | "ONE_CHEAP" | "TWO_CHEAP" | "ONE_EXP" | "CHEAP_EXP";

export interface CityMarket {
  mode: MarketMode | "EVENT" | "STOCK";
  cheap?: GoodId[]; // значения 1
  exp?: GoodId[];   // значения 4
}

// Город и дорога
export interface City {
  id: string;
  name: string;
  neighbors: string[]; // adjacent settlement IDs
  x: number; y: number; // для мини-карты
}

export interface Road {
  from: string; to: string;
  length: 1 | 2 | 3 | 4 | 5;
  risk: number; // ambush probability per trip
}

// Состояние города (рынок)
export interface CityState {
  cityId: string;
  market: CityMarket;
  updatedAtTick: number;
  stock?: Stock; // absent only in legacy saves
  repairParts?: number; // outstanding one-off scrap demand, derived from active breakdown
  clinicDemand?: number; // additional medicine units needed per day during an outbreak
  fireWater?: number; // outstanding water needed to contain a warehouse fire
  // Legacy price-overlay field, discarded during migration.
  baseMarket?: CityMarket;
}

// Инвентарь (локальный, без сервера)
export type Inventory = Partial<Record<GoodId, number>>;
export type Stock = Record<GoodId, number>;

// Игрок
export interface Player {
  cityId: string;
  inv: Inventory;
  reports?: RadioReport[]; // intercepted, dated observations
  journal?: JournalEntry[];
  journalVersion?: 2;
  legacyRadio?: RadioReport[]; // old reports whose reception date cannot be recovered
  tradeLimits?: {
    boughtItems: Partial<Record<GoodId, number>>;  // how many of each item bought in current city
    soldItems: Partial<Record<GoodId, number>>;    // how many of each item sold in current city
    lastCityId: string;                             // last city where trade occurred
  };
}

interface EventTiming {
  id: string;
  startsAt: number;
  endsAt: number; // exclusive; not shown to the player
}

export interface DroughtEvent extends EventTiming {
  kind: "drought";
  cityId: string;
}
export interface WashoutEvent extends EventTiming {
  kind: "washout";
  from: string;
  to: string;
}
export interface RaidEvent extends EventTiming {
  kind: "raiders";
  from: string;
  to: string;
}
export interface PatrolEvent extends EventTiming {
  kind: "patrol";
  from: string;
  to: string;
  routine?: true; // older patrols followed a defeated raider gang
}
// A failure ends when actual replacement parts and labour have been supplied.
export interface BreakdownEvent {
  id: string;
  kind: 'breakdown';
  cityId: string;
  good: GoodId;
  startsAt: number;
  endsAt: number | null;
  partsRequired: number;
  remainingParts: number;
  workDaysRemaining: number;
}
// Fictional outbreak; severity is a game pressure index, not a population count.
export interface EpidemicEvent {
  id: string;
  kind: 'epidemic';
  cityId: string;
  startsAt: number;
  endsAt: number | null;
  severity: number;
  treatedToday: number;
  sourceCityId?: string;
}
export interface FireEvent {
  id: string;
  kind: 'fire';
  cityId: string;
  startsAt: number;
  endsAt: number | null;
  goods: GoodId[];
  waterRequired: number;
  remainingWater: number;
  destroyed: Inventory;
}
// Favorable weather opens a short production window. Actual bonus is recorded
// after ordinary production, resource use and storage constraints.
export type HarvestConstraint = 'drought' | 'fire' | 'labour' | 'water' | 'storage';
export interface HarvestEvent extends EventTiming {
  kind: 'harvest';
  cityId: string;
  lastYield?: { day: number; food: number; water: number; constraint?: HarvestConstraint };
}
export type WorldEvent = DroughtEvent | WashoutEvent | RaidEvent | PatrolEvent | BreakdownEvent | EpidemicEvent | FireEvent | HarvestEvent;

// Cargo exists independently of city inventories until it is delivered.
export interface Caravan {
  id: string;
  origin: string;
  destination: string;
  good: GoodId;
  quantity: number;
  cityId: string; // last settlement reached, or start of current leg
  escorted?: boolean; // legacy convoys retain basic escort
  waitingDays?: number; // days queued at a full destination
  leg?: { to: string; length: number; remaining: number; exposure?: number; departedAt?: number };
}

// City-owned freight businesses have physical equipment. Destruction leaves
// an outfit without a cart until its city can fund replacement from stock.
export interface FreightOutfit {
  generation: number;
  launches: number;
  delivered: number;
  lost: number;
  failedContracts: number;
  replacementNeeded: boolean;
  insolventSince?: number;
}
export interface FreightOrder { cityId: string; good: GoodId; quantity: number }
export interface FreightExpense { origin: string; good: GoodId; quantity: number; reason: 'provisions' | 'escort' | 'replacement' }

export interface FreightDelivery {
  caravanId: string;
  cityId: string;
  good: GoodId;
  quantity: number;
}

export interface FreightLoss {
  caravanId: string;
  from: string;
  to: string;
  destination: string;
  good: GoodId;
  quantity: number;
  tick: number;
}

// Мир демо
export interface World {
  seed: number;
  tick: number;           // номер тика рынков
  cities: City[];
  roads: Road[];          // не обязателен для MVP логики, но нужен для UI
  cityStates: Record<string, CityState>;
  events?: WorldEvent[]; // optional for saves predating world events
  caravans?: Caravan[]; // optional for saves before freight
  radioReports?: RadioReport[]; // bounded broadcast queue
  freightLosses?: FreightLoss[]; // recent reports, not cargo in storage
  deliveries?: FreightDelivery[]; // accepted at warehouses during current day
  freightOutfits?: Record<string, FreightOutfit>;
  freightOrders?: { day: number; orders: FreightOrder[] };
  freightExpenses?: FreightExpense[]; // actual resources spent this day
  roadActivity?: Record<string, { trips: number; cargoValue: number }>; // recent physical movements
  washoutIntroduced?: boolean; // legacy saves get first road event on next day
}

// Reports are historical observations, never a live reference to a world event.
interface RadioObservation {
  id: string;
  day: number;
  availableAt: number;
  source?: 'inspection'; // direct local observation, rather than intercepted broadcast
}
// Coarse market observation; intentionally no quantities, quotes or forecasts.
export type MarketCondition = 'scarce' | 'abundant' | 'adequate';
export interface MarketRumor extends RadioObservation {
  kind: 'market';
  cityId: string;
  good: GoodId;
  condition: MarketCondition;
  previous?: MarketCondition;
}
export type RadioReport =
  | (RadioObservation & { kind: 'breakdown'; change: 'started' | 'ended'; cityId: string; good: GoodId; partsRequired: number })
  | (RadioObservation & { kind: 'epidemic'; change: 'started' | 'ended'; cityId: string; sourceCityId?: string })
  | (RadioObservation & { kind: 'fire'; change: 'started' | 'ended'; cityId: string; goods: GoodId[] })
  | (RadioObservation & { kind: 'drought'; change: 'started' | 'ended'; cityId: string })
  | (RadioObservation & { kind: 'harvest'; change: 'started' | 'ended'; cityId: string })
  | (RadioObservation & { kind: 'washout' | 'raiders' | 'patrol'; change: 'started' | 'ended'; from: string; to: string; routine?: true })
  | CaravanSighting
  | MarketRumor
  | (RadioObservation & { kind: 'freight_loss'; from: string; to: string; good: GoodId });
export interface CaravanSighting extends RadioObservation {
  kind: 'caravan';
  from: string;
  to: string;
  good: GoodId;
}

export interface JournalEntry {
  day: number;
  cityId?: string; // where the note was made; optional for legacy saves
  report?: RadioReport; // immutable observation, ready for future audio playback
  localObservation?: true; // first-hand crisis detail fixed on the reception day
  kind: 'start' | 'wait' | 'barter' | 'travel' | 'radio';
  title: string;
  detail: string;
}
