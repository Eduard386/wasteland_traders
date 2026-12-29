import { EXPANDED_SETTLEMENTS, expandedSettlement } from './settlementSetting.ts';
import { PILOT_SETTLEMENTS, pilotSettlement, tideState } from './pilotWorld.ts';
import type { World } from './types.ts';
import { activeDrought } from './worldEvents.ts';
import { activeBreakdown } from './industry.ts';
import { activeEpidemic } from './epidemic.ts';
import { activeFire } from './fire.ts';

export type AmbienceTrack = 'wind' | 'industry' | 'oasis' | 'port' | 'monolith' | typeof EXPANDED_SETTLEMENTS[keyof typeof EXPANDED_SETTLEMENTS]['track'];
export type EnvironmentTrack = AmbienceTrack | 'fire';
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
  rust_town: [['port',.78],['wind',.22]],
  iron_wells: [['monolith',.77],['wind',.23]],
  dusty_oasis: [['fungus-farm',.86],['wind',.14]],
  ash_depot: [['solar-distillery',.78],['wind',.22]],
  metal_hill: [['industry',.78],['port',.12],['wind',.10]],
  bottle_cap_canyon: [['oasis',.81],['wind',.19]],
  salt_flats: [['wind',.76],['solar-distillery',.24]],
  cinder_crossing: [['oasis',.50],['port',.38],['wind',.12]],
  dunham: [['wind',.51],['solar-distillery',.34],['port',.15]],
  marlow: [['industry',.71],['wind',.29]],
  brookfield: [['oasis',.64],['fungus-farm',.22],['wind',.14]],
  garrison: [['industry',.54],['port',.30],['wind',.16]],
};

export function ambienceScene(world: World, cityId: string, inSettlement: boolean) {
  if (!inSettlement) return { track: 'wind' as AmbienceTrack, volume: .35, fire: false, layers: [{track:'wind',gain:.35}] as AmbientLayer[] };
  const normal = SETTLEMENTS[cityId]?.track ?? 'wind';
  const local=expandedSettlement(cityId);
  const dry = (normal==='monolith'||local?.droughtSensitive) && !!activeDrought(world, cityId);
  const sick = (activeEpidemic(world, cityId)?.severity ?? 0) >= 4;
  const silentWorkshop = (normal==='port'||normal==='monolith'||local?.mechanical) && !!activeBreakdown(world, cityId);
  const tideSilence=!!pilotSettlement(cityId)&&Number.isFinite(world.seed)&&tideState(world).phase==='active';
  const track = dry || sick ? 'wind' as AmbienceTrack : normal;
  const volume = sick || silentWorkshop ? .18 : tideSilence ? .28 : .45;
  const fire = !!activeFire(world, cityId);
  const mix: readonly [AmbienceTrack,number][] = dry || sick ? [['wind',1]] : MIXES[cityId] ?? [['wind',1]];
  const layers: AmbientLayer[] = mix.map(([track,ratio])=>({track,gain:volume*ratio}));
  if(fire)layers.push({track:'fire',gain:.17});
  return {track,volume,fire,layers};
}
