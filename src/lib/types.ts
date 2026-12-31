// 6 товаров
export type GoodId = "water" | "food" | "fuel" | "ammo" | "scrap" | "medicine";

export const GOODS: Record<GoodId, string> = {
  water: "Supplies",
  food: "Textiles",
  fuel: "Fuel Cells",
  ammo: "Ammo",
  scrap: "Components",
  medicine: "Medpacks",
};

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
  updatedAtTick: number;
  stock: Stock;
  circuit?: true; // travel economy uses cheaper provisions at healthy stock levels
  repairParts?: number; // outstanding one-off scrap demand, derived from active breakdown
  clinicDemand?: number; // additional medicine units needed per day during an outbreak
  fireWater?: number; // outstanding water needed to contain a warehouse fire

}

// Инвентарь (локальный, без сервера)
export type Inventory = Partial<Record<GoodId, number>>;
export type Stock = Record<GoodId, number>;

// Игрок
export interface Player {
  cityId: string;
  homeCityId?: string; // fixed at the beginning, never changes with conquest
  inv: Inventory;
  routeAnnotations?: Record<string, string[]>;
  giftDays?: Record<string, number>;
  survival?: import("./survival.ts").Survival;
  reports?: RadioReport[]; // intercepted, dated observations
  journal?: JournalEntry[];
  reputation?: Record<FactionId, number>;
  contracts?: ActiveContract[];
  completedContracts?: number;
  failedContracts?: number;
  legacy?: PlayerLegacy;
  roadOrderReceipts?: string[]; // settled, once-only contractor messages and consequences

}

export type CivicKind = 'clinic' | 'workshop' | 'relief' | 'fire';
export type AwardKind = CivicKind | 'faction';
export interface CivicAid {
  id: string; cityId: string; kind: CivicKind; good: GoodId; eventId?: string;
  startedAt: number; tagged: number; used: number; status: 'pending' | 'earned' | 'expired';
  resolvedAt?: number; issuer?: FactionId;
}
export interface Keepsake {
  id: string; kind: AwardKind; cityId: string; faction: FactionId; issuedAt: number;
  reason: string; aidId?: string;
  rivalDeliveriesAtIssue?: number; rivalBattleSuppliesAtIssue?: number;
  lostAt?: number; lossReason?: 'revoked';
}
export interface TownMemory { visits: number; firstDay: number; lastDay: number; lastOwner?: FactionId; knownResidents: string[]; absentResidents: string[] }
export interface PlayerLegacy {
  towns: Record<string, TownMemory>;
  keepsakes: Keepsake[];
  lastVisit?: { cityId: string; day: number };
  delivered: Record<FactionId, number>;
  failed: Record<string, number>;
  homeReliefDelivered?: number;
  homeCaptureReports?: string[];
}
export interface OpeningSituation { clinic: string; market: string; offerId: string; quantity: number; rewardGood: GoodId; rewardQuantity: number }
export interface WarSupport { units: number; battles: number }

interface EventTiming {
  id: string;
  startsAt: number;
  endsAt: number; // exclusive; not shown to the player
}

export interface DroughtEvent extends EventTiming {
  kind: "drought";
  cityId: string;
}
export interface RegionEvent extends EventTiming {
  kind: "region";
  region: import("./regions.ts").RegionId;
  effect: import("./regions.ts").RegionEffect;
}
export interface WashoutEvent extends EventTiming {
  kind: "washout";
  blockade?: true; // commissioned temporary obstruction, not flood damage
  from: string;
  to: string;
}
export interface RaidEvent extends EventTiming {
  kind: "bandits";
  gangId?: import("./gangs.ts").GangId;
  from: string;
  to: string;
}
export interface PatrolEvent extends EventTiming {
  kind: "patrol";
  from: string;
  to: string;
  routine?: true;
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
export type WorldEvent = RegionEvent | DroughtEvent | WashoutEvent | RaidEvent | PatrolEvent | BreakdownEvent | EpidemicEvent | FireEvent | HarvestEvent;

// Cargo exists independently of city inventories until it is delivered.
export interface Caravan {
  id: string;
  origin: string;
  destination: string;
  good: GoodId;
  quantity: number;
  cityId: string; // last settlement reached, or start of current leg
  escorted?: boolean;
  waitingDays?: number; // days queued at a full destination
  returning?: true; // return cargo does not initiate a second exchange
  deliveryCredit?: number; // internal barter value of partially unloaded outbound cargo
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
export interface FreightExpense { origin: string; good: GoodId; quantity: number; reason: 'provisions' | 'fuel' | 'escort' | 'replacement' }

export interface FreightDelivery {
  caravanId: string;
  cityId: string;
  good: GoodId;
  quantity: number;
}

export interface FreightLoss {
  gangId?: import("./gangs.ts").GangId;
  caravanId: string;
  from: string;
  to: string;
  destination: string;
  good: GoodId;
  quantity: number;
  tick: number;
}

export type FactionId = 'north' | 'south';
export interface Capture {
  day: number;
  cityId: string;
  from: FactionId;
  to: FactionId;
}
export interface ContractOffer {
  id: string;
  cityId: string;
  faction: FactionId;
  good: GoodId;
  quantity: number;
  rewardGood: GoodId;
  rewardQuantity: number;
  offeredAt: number;
  expiresAt: number;
  strategic: boolean;
  civic?: "Clinic" | "Workshop" | "Relief office";
}
export interface ActiveContract extends ContractOffer {
  acceptedAt: number;
  dueAt: number;
}
export interface FactionExpense { cityId:string; faction:FactionId; good:GoodId; quantity:number; day:number; reason:"requisition"|"emergency" }
export interface WarState {
  owners: Record<string, FactionId>;
  influence?: Record<string, number>; // House Vareth share; Union has the remainder
  nextAttack: FactionId;
  nextBattleAt: number;
  captures: Capture[];
  offers: ContractOffer[];
  winner?: FactionId;
  lastBattle?: { day: number; attacker: FactionId; source: string; target: string; captured: boolean; spent: { cityId: string; goods: Inventory }[] };
}

// Мир демо
export type RoadServiceKind = 'patrol' | 'raid';
export interface RoadServiceOrder {
  id: string;
  kind: RoadServiceKind;
  from: string;
  to: string;
  commissionedAt: number;
  origin: string;
  cost: Inventory;
  status: 'pending' | 'active' | 'completed' | 'failed';
  resolvedAt?: number;
  endsAt?: number;
  eventId?: string;
  exposedTo?: FactionId[];
}

// Мир демо
export interface World {
  seed: number;
  tick: number;           // номер тика рынков
  cities: City[];
  roads: Road[];          // не обязателен для MVP логики, но нужен для UI
  cityStates: Record<string, CityState>;
  events?: WorldEvent[];
  caravans?: Caravan[];
  radioReports?: RadioReport[]; // bounded broadcast queue
  freightLosses?: FreightLoss[]; // recent reports, not cargo in storage
  deliveries?: FreightDelivery[]; // accepted at warehouses during current day
  freightOutfits?: Record<string, FreightOutfit>;
  freightOrders?: { day: number; orders: FreightOrder[] };
  factionExpenses?: FactionExpense[]; // actual local military/logistics overhead for the day
  roadOrders?: RoadServiceOrder[]; // paid, physical service commitments
  freightExpenses?: FreightExpense[]; // actual resources spent this day
  war?: WarState;
  opening?: OpeningSituation;
  civicAid?: CivicAid[];
  warSupplyTags?: Record<string, Inventory>;
  warSupport?: Record<FactionId, WarSupport>;
  roadActivity?: Record<string, { trips: number; cargoValue: number }>; // recent physical movements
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
  rumorVoice?: 0 | 1; // independent source, not a reliability indicator
}
export type RadioReport =
  | (RadioObservation & {kind:'region'; change:'started'|'ended'; region:import('./regions.ts').RegionId; effect:import('./regions.ts').RegionEffect; route?:Pick<Road,'from'|'to'>})
  | (RadioObservation & { kind: 'breakdown'; change: 'started' | 'ended'; cityId: string; good: GoodId; partsRequired: number })
  | (RadioObservation & { kind: 'epidemic'; change: 'started' | 'ended'; cityId: string; sourceCityId?: string })
  | (RadioObservation & { kind: 'fire'; change: 'started' | 'ended'; cityId: string; goods: GoodId[] })
  | (RadioObservation & { kind: 'drought'; change: 'started' | 'ended'; cityId: string })
  | (RadioObservation & { kind: 'harvest'; change: 'started' | 'ended'; cityId: string })
  | (RadioObservation & { kind: 'washout' | 'bandits' | 'patrol'; change: 'started' | 'ended'; from: string; to: string; routine?: true; blockade?: true; gangId?: import('./gangs.ts').GangId })
  | (RadioObservation & { kind: 'capture'; cityId: string; faction: FactionId })
  | CaravanSighting
  | MarketRumor
  | (RadioObservation & { kind: 'freight_loss'; from: string; to: string; good: GoodId; gangId?: import('./gangs.ts').GangId });
export interface CaravanSighting extends RadioObservation {
  kind: 'caravan';
  expectedArrival?: number; // published estimate, not a promise
  from: string;
  to: string;
  good: GoodId;
}

export interface DeliveryRecord {
  offer: ContractOffer;
  acceptedAt?: number;
  copied?: true; // already-written accepted order reconstructed onto this page
  resolution?: { kind: 'delivered' | 'failed' | 'voided'; day: number };
}

export interface JournalEntry {
  day: number;
  cityId?: string; // where the note was made; 
  report?: RadioReport; // immutable observation, ready for future audio playback
  localObservation?: true; // first-hand crisis detail fixed on the reception day
  // Receipt order is fixed once the day's batch has been mixed; later
  // events append to the page and never displace handwritten entries.
  notebookOrder?: number;
  delivery?: DeliveryRecord;
  immediate?: true; // an already-written opening or personal record
  kind: 'start' | 'wait' | 'travel' | 'radio' | 'contract' | 'delivery' | 'memory';
  title: string;
  detail: string;
}
