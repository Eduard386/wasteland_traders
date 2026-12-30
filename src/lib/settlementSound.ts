import { expandedSettlement } from './settlementSetting.ts';
import { pilotSettlement } from './pilotWorld.ts';
import type { FactionId } from './types.ts';
import { WORLD_CUE_BANK } from './worldCueBank.ts';
import { SETTLEMENT_AUDIO_BANK } from './settlementAudioBank.ts';

export type SoundScene = { clip: string; boots?: string; volume: number; pan: number; moving?: boolean };
const bank = {...SETTLEMENT_AUDIO_BANK,...WORLD_CUE_BANK};
const available = (prefix: string) => Object.keys(bank).filter(key => key.startsWith(prefix));
const common = [
  { weight: 28, clips: [...available('truck-'), ...available('jeep-')], volume: .55, moving: true },
  { weight: 27, clips: [...available('cow-'), ...available('sheep-'), ...available('goat-')], volume: .43 },
  { weight: 19, clips: available('mosquito-'), volume: .55, moving: true },
  { weight: 22, clips: available('cough-'), volume: .43 },
  { weight: 4, clips: available('cry-'), volume: .36 },
];
const combat = [
  { weight: 31, clips: available('command-'), volume: .57, moving: true, command: true },
  { weight: 16, clips: available('boots-'), volume: .52, moving: true },
  { weight: 31, clips: ['frontier-gunfire'], volume: .55 },
  { weight: 13, clips: ['frontier-bullet'], volume: .70, moving: true },
  { weight: 5, clips: ['frontier-explosion'], volume: .55 },
  { weight: 4, clips: available('shout-'), volume: .38 },
];
const desertCommon = [
  { weight: 34, clips: available('mosquito-'), volume: .55, moving: true },
  { weight: 30, clips: available('droid-'), volume: .58, moving: true },
  { weight: 24, clips: available('transport-heavy'), volume: .61, moving: true },
  { weight: 24, clips: available('transport-fast'), volume: .62, moving: true },
  { weight: 15, clips: available('cough-'), volume: .39 },
  { weight: 3, clips: available('cry-'), volume: .33 },
];
const packBeast = {weight: 16, clips: available('pack-beast-'),volume: .52};
const warning = (owner: FactionId | undefined): Category[] => owner
  ? [{weight: 20, clips: available(owner==='north'?'frontier-siren-':'frontier-horn-'), volume: .64}]
  : [];
type Category = { weight: number; clips: string[]; volume: number; moving?: boolean; command?: boolean };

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

// Every settlement has civilian life. Frontier events are an additional
// weighted category and cannot occur in a non-frontier town. The separate
// presentation RNG is never shared with the simulation.
export function settlementScene(front: boolean, first: boolean, random: () => number, previous?: string, cityId?:string, owner?:FactionId): SoundScene {
  if(front && first && bank['frontier-gunfire']) return {clip:'frontier-gunfire',volume:.55,pan:random()*.8-.4};
  // Alternate naturally between everyday life and the hostile frontier.
  const localCommon=cityId&&(pilotSettlement(cityId)||expandedSettlement(cityId))
    ? [...desertCommon,...(owner==='south'?[packBeast]:[])] : common;
  const categories=front && random()<.62 ? [...combat,...warning(owner)] : localCommon;
  const category=chooseCategory(categories,random,previous);
  const candidates=category.clips.filter(clip=>bank[clip]&&clip!==previous);
  const clip=pick(candidates.length?candidates:category.clips.filter(key=>bank[key]),random);
  const pan=category.moving?(random()<.5?-.75:.75):(random()-.5)*1.16;
  const boots=category.command && available('boots-').length && random()<.76 ? pick(available('boots-'),random) : undefined;
  return {clip,volume:category.volume,pan,...(category.moving?{moving:true}:{}),...(boots?{boots}:{})};
}
// Routine authority is audible even away from the front. A patrol is not
// fictional combat: no gunfire, explosions, cries for medics or injured people.
export function housePatrolScene(owner: FactionId | undefined, occupied: boolean, front: boolean, random: () => number): SoundScene | undefined {
  if(owner!=='north'||front||random()>=(occupied ? .65 : .30))return;
  const direction=random()<.5?-.72:.72;
  const boots=pick(available('boots-'),random);
  const orders=available('command-').filter(key=>key.endsWith('-move')||key.endsWith('-keep-moving'));
  if(orders.length&&random()<.45)return {clip:pick(orders,random),boots,volume:.28,pan:direction,moving:true};
  return {clip:boots,volume:.30,pan:direction,moving:true};
}
export function settlementDelay(front: boolean, first: boolean, random: number) {
  return first ? (front ? 3500+random*3500 : 4000+random*4500)
    : front ? 6500+random*11000 : 8500+random*13500;
}
export function soundSceneDuration(scene: SoundScene) {
  const voiceDelay=scene.boots?.length ? .65 : 0;
  return Math.max((bank[scene.clip]?.[1]??0)+voiceDelay,scene.boots?bank[scene.boots]?.[1]??0:0);
}
