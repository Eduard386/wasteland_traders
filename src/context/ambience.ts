import { createContext } from 'react';

export type GameEffect = 'page-turn' | 'item-select' | 'trade-success' | 'ambush-robbed' | 'ambush-guarded' | 'map-pencil' | 'map-eraser' | 'contract-accepted' | 'contract-delivered' | 'engine-start' | 'engine-stop' | 'radio-arrival';

export const AmbienceContext = createContext({
  enabled: true,
  error: false,
  toggle: () => {},
  setForegroundVoice: (() => {}) as (speaking: boolean) => void,
  playEffect: (() => {}) as (effect: GameEffect) => void,
});
