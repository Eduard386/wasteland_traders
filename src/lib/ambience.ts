import { EXPANDED_SETTLEMENTS, expandedSettlement } from './settlementSetting.ts';
import { PILOT_SETTLEMENTS, pilotSettlement, tideState } from './pilotWorld.ts';
import type { World } from './types.ts';
import { activeDrought } from './worldEvents.ts';
import { activeBreakdown } from './industry.ts';
import { activeEpidemic } from './epidemic.ts';
import { activeFire } from './fire.ts';

export type AmbienceTrack = 'wind' | 'industry' | 'oasis' | 'port' | 'monolith' | typeof EXPANDED_SETTLEMENTS[keyof typeof EXPANDED_SETTLEMENTS]['track'];
type Settlement = { landmark: string; track: AmbienceTrack };

// The two pilot settlements and the remaining ten all use the same physical
// world profiles for the notebook and soundscape, independent of ownership.
export const SETTLEMENTS: Record<string, Settlement> = {
  ...EXPANDED_SETTLEMENTS,
  rust_town: { landmark: PILOT_SETTLEMENTS.rust_town.landmark, track: 'port' },
  iron_wells: { landmark: PILOT_SETTLEMENTS.iron_wells.landmark, track: 'monolith' },
};

export function ambienceScene(world: World, cityId: string, inSettlement: boolean) {
  // No remote city or route state is eligible for audible cues.
  if (!inSettlement) return { track: 'wind' as AmbienceTrack, volume: .35, fire: false };
  const normal = SETTLEMENTS[cityId]?.track ?? 'wind';
  const local=expandedSettlement(cityId);
  const dry = (normal==='monolith'||local?.droughtSensitive) && !!activeDrought(world, cityId);
  const sick = (activeEpidemic(world, cityId)?.severity ?? 0) >= 4;
  const silentWorkshop = (normal==='port'||normal==='monolith'||local?.mechanical) && !!activeBreakdown(world, cityId);
  const tideSilence=!!pilotSettlement(cityId)&&Number.isFinite(world.seed)&&tideState(world).phase==='active';
  return {
    track: dry || sick ? 'wind' as AmbienceTrack : normal,
    volume: sick || silentWorkshop ? .18 : tideSilence ? .28 : .45,
    fire: !!activeFire(world, cityId),
  };
}
