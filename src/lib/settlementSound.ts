import type { FactionId } from './types.ts';
import { WORLD_CUE_BANK } from './worldCueBank.ts';
import { SETTLEMENT_AUDIO_BANK } from './settlementAudioBank.ts';

export type SoundScene = { clip: string; volume: number; pan: number; moving?: boolean };
const bank = {...SETTLEMENT_AUDIO_BANK,...WORLD_CUE_BANK};
const available = (prefix: string) => Object.keys(bank).filter(key => key.startsWith(prefix));
const desertCommon = [
  { weight: 34, clips: available('mosquito-'), volume: .55, moving: true },
  { weight: 30, clips: available('droid-'), volume: .58, moving: true },
  { weight: 24, clips: available('transport-heavy'), volume: .61, moving: true },
  { weight: 24, clips: available('transport-fast'), volume: .62, moving: true },
  { weight: 15, clips: available('cough-'), volume: .39 },
  { weight: 3, clips: available('cry-'), volume: .33 },
];
const packBeast = {weight: 16, clips: available('pack-beast-'),volume: .52};
type Category = { weight: number; clips: string[]; volume: number; moving?: boolean };

function pick<T>(list: readonly T[], random: () => number): T {
  return list[Math.min(list.length-1, Math.floor(random()*list.length))];
}
function chooseCategory(items: readonly Category[], random: () => number, previous?: string): Category {
  const eligible = items.filter(item=>item.clips.some(clip=>clip!==previous && bank[clip]));
  const total = eligible.reduce((sum,item)=>sum+item.weight,0);
  let draw=random()*total;
  for(const item of eligible){draw-=item.weight;if(draw<0)return item;}
  return eligible.at(-1) ?? items[0];
}

// Civilian town life. No frontier or marching soldiers.
export function settlementScene(random: () => number, previous?: string, owner?:FactionId): SoundScene {
  const categories=[...desertCommon,...(owner==='south'?[packBeast]:[])];
  // Preserve the previous civilian random draw sequence.
  const category=chooseCategory(categories,random,previous);
  const candidates=category.clips.filter(clip=>bank[clip]&&clip!==previous);
  const clip=pick(candidates.length?candidates:category.clips.filter(key=>bank[key]),random);
  const pan=category.moving?(random()<.5?-.75:.75):(random()-.5)*1.16;
  return {clip,volume:category.volume,pan,...(category.moving?{moving:true}:{})};
}
export function settlementDelay(first: boolean, random: number) {
  return first ? 4000+random*4500 : 8500+random*13500;
}
export function soundSceneDuration(scene: SoundScene) {
  return bank[scene.clip]?.[1]??0;
}
