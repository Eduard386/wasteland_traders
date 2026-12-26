import type { World } from './types.ts';
import { activeDrought } from './worldEvents.ts';
import { activeBreakdown } from './industry.ts';
import { activeEpidemic } from './epidemic.ts';
import { activeFire } from './fire.ts';

export type AmbienceTrack = 'wind' | 'industry' | 'oasis';
type Screen = 'city' | 'map' | 'guards' | 'travel' | 'robbed';
type Settlement = { landmark: string; track: AmbienceTrack };

// A settlement's physical character follows its established resource economy.
export const SETTLEMENTS: Record<string, Settlement> = {
  rust_town: { landmark: 'Scrapyards among the rusted ruins', track: 'industry' },
  metal_hill: { landmark: 'Foundries and ammunition workshops', track: 'industry' },
  iron_wells: { landmark: 'Deep wells and iron pumping towers', track: 'oasis' },
  ash_depot: { landmark: 'Salvaged refinery tanks and fuel stores', track: 'industry' },
  dusty_oasis: { landmark: 'Irrigated crops around the desert springs', track: 'oasis' },
  bottle_cap_canyon: { landmark: 'Sheltered farms and a canyon clinic', track: 'oasis' },
  salt_flats: { landmark: 'Isolated fuel recovery station on the salt plain', track: 'wind' },
  cinder_crossing: { landmark: 'Armorer workshops and a field clinic', track: 'industry' },
};

export function ambienceScene(world: World, cityId: string, screen: Screen) {
  // No remote city or route state is eligible for audible cues.
  if (screen !== 'city') return { track: 'wind' as AmbienceTrack, volume: .35, fire: false };
  const normal = SETTLEMENTS[cityId]?.track ?? 'wind';
  const dry = normal === 'oasis' && !!activeDrought(world, cityId);
  const sick = (activeEpidemic(world, cityId)?.severity ?? 0) >= 4;
  const silentWorkshop = normal === 'industry' && !!activeBreakdown(world, cityId);
  return {
    track: dry || sick ? 'wind' as AmbienceTrack : normal,
    volume: sick || silentWorkshop ? .18 : .45,
    fire: !!activeFire(world, cityId),
  };
}
