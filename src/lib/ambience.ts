import type { World } from './types.ts';
import { activeDrought } from './worldEvents.ts';
import { activeBreakdown } from './industry.ts';
import { activeEpidemic } from './epidemic.ts';
import { activeFire } from './fire.ts';

export type AmbienceTrack = 'wind' | 'industry' | 'oasis';
type Settlement = { landmark: string; track: AmbienceTrack };

// A settlement's physical character follows its established resource economy.
export const SETTLEMENTS: Record<string, Settlement> = {
  rust_town: { landmark: 'Spare parts yards among the rusted ruins, reliant on imported fuel', track: 'industry' },
  metal_hill: { landmark: 'Spare parts and ammunition workshops, reliant on imported food', track: 'industry' },
  iron_wells: { landmark: 'Deep water wells and pumping towers; guards need ammunition', track: 'oasis' },
  ash_depot: { landmark: 'Salvaged refinery tanks and fuel stores; medicine is imported', track: 'industry' },
  dusty_oasis: { landmark: 'Irrigated crops around the desert springs; pumps need spare parts', track: 'oasis' },
  bottle_cap_canyon: { landmark: 'Sheltered farms and a canyon clinic, both dependent on fuel', track: 'oasis' },
  salt_flats: { landmark: 'Fuel recovery and ammunition workshops on the salt plain; water is imported', track: 'wind' },
  cinder_crossing: { landmark: 'Armorer workshops and a field clinic; workers need food', track: 'industry' },
  dunham: { landmark: 'Fuel distilleries in abandoned depots; medicine is imported', track: 'industry' },
  marlow: { landmark: 'Ammunition workshops; water comes from other settlements', track: 'industry' },
  brookfield: { landmark: 'Irrigated farms and water pumps, reliant on imported fuel', track: 'oasis' },
  garrison: { landmark: 'Repair yards and a clinic; workers need imported food', track: 'industry' },
};

export function ambienceScene(world: World, cityId: string, inSettlement: boolean) {
  // No remote city or route state is eligible for audible cues.
  if (!inSettlement) return { track: 'wind' as AmbienceTrack, volume: .35, fire: false };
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
