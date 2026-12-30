import { EXPANDED_SETTLEMENTS, expandedSettlement } from './settlementSetting.ts';
import { PILOT_SETTLEMENTS, pilotSettlement, tideState } from './pilotWorld.ts';
import type { World } from './types.ts';
import { activeDrought } from './worldEvents.ts';
import { activeBreakdown } from './industry.ts';
import { activeEpidemic } from './epidemic.ts';
import { activeFire } from './fire.ts';

export type AmbienceTrack = 'wind' | 'industry' | 'oasis' | 'port' | 'monolith' | typeof EXPANDED_SETTLEMENTS[keyof typeof EXPANDED_SETTLEMENTS]['track'];
export type EnvironmentTrack = AmbienceTrack | 'fire' | 'bazaar-bed' | 'town-bed' | 'mechanism-bed';
export type AmbientLayer = { track: EnvironmentTrack; gain: number };
type Settlement = { landmark: string; track: AmbienceTrack };

// The two pilot settlements and the remaining ten all use the same physical
// world profiles for the notebook and soundscape, independent of ownership.
export const SETTLEMENTS: Record<string, Settlement> = {
  ...EXPANDED_SETTLEMENTS,
  rust_town: { landmark: PILOT_SETTLEMENTS.rust_town.landmark, track: 'port' },
  iron_wells: { landmark: PILOT_SETTLEMENTS.iron_wells.landmark, track: 'monolith' },
};

// Mix familiar physical sources, not a different supernatural sound per town.
// Ratios are independent of faction and sum to one before the local fire layer.
const MIXES: Record<string, readonly [AmbienceTrack, number][]> = {
  rust_town: [['port',.64],['wind',.36]],
  iron_wells: [['monolith',.67],['wind',.33]],
  dusty_oasis: [['fungus-farm',.64],['wind',.36]],
  ash_depot: [['solar-distillery',.55],['wind',.45]],
  metal_hill: [['industry',.60],['port',.12],['wind',.28]],
  bottle_cap_canyon: [['oasis',.76],['wind',.24]],
  salt_flats: [['wind',.80],['solar-distillery',.20]],
  cinder_crossing: [['oasis',.45],['port',.27],['wind',.28]],
  dunham: [['wind',.51],['solar-distillery',.34],['port',.15]],
  marlow: [['industry',.58],['wind',.42]],
  brookfield: [['oasis',.56],['fungus-farm',.19],['wind',.25]],
  garrison: [['industry',.47],['port',.25],['wind',.28]],
};

export function ambienceScene(world: World, cityId: string, inSettlement: boolean) {
  if (!inSettlement) return { track: 'wind' as AmbienceTrack, volume: .48, fire: false, layers: [{track:'wind',gain:.48}] as AmbientLayer[] };
  const normal = SETTLEMENTS[cityId]?.track ?? 'wind';
  const local=expandedSettlement(cityId);
  const dry = (normal==='monolith'||local?.droughtSensitive) && !!activeDrought(world, cityId);
  const sick = (activeEpidemic(world, cityId)?.severity ?? 0) >= 4;
  const silentWorkshop = (normal==='port'||normal==='monolith'||local?.mechanical) && !!activeBreakdown(world, cityId);
  const tideSilence=!!pilotSettlement(cityId)&&Number.isFinite(world.seed)&&tideState(world).phase==='active';
  const track = dry || sick ? 'wind' as AmbienceTrack : normal;
  const volume = sick ? .72 : silentWorkshop ? 1.02 : tideSilence ? 1.08 : 1.28;
  const fire = !!activeFire(world, cityId);
  const mix: readonly [AmbienceTrack,number][] = dry || sick ? [['wind',1]] : MIXES[cityId] ?? [['wind',1]];
  // Keep three continuous beds audible, even in the quietest settlement.
  // Each local specialty still changes the balance; quiet workshops suppress
  // machinery without silencing the inhabited street or wind.
  const base=new Map<EnvironmentTrack,number>();
  const add=(track:EnvironmentTrack,gain:number)=>base.set(track,(base.get(track)??0)+gain);
  const mechanical=(sick||silentWorkshop) ? .04 : tideSilence ? .11 : .20;
  const street=sick ? .17 : .32;
  for(const [track,ratio] of mix)add(track,(1-.20-street-mechanical)*ratio);
  add('wind',.20);add('town-bed',street);add('mechanism-bed',mechanical);
  const layers: AmbientLayer[] = [...base].map(([track,ratio])=>({track,gain:volume*ratio}));
  if(fire)layers.push({track:'fire',gain:.17});
  return {track,volume,fire,layers};
}
