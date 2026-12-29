import { createContext } from 'react';

export type GameEffect = 'page-turn' | 'item-select' | 'trade-success' | 'ambush-robbed' | 'ambush-guarded' | 'map-pencil' | 'map-eraser' | 'contract-accepted' | 'contract-delivered' | 'home-relief-delivered' | 'engine-start' | 'engine-stop' | 'radio-arrival';

export const AmbienceContext = createContext({
  enabled: true,
  error: false,
  toggle: () => {},
  setNotebookWriting: (() => {}) as (writing: boolean) => void,
  setForegroundVoice: (() => {}) as (speaking: boolean) => void,
  playEffect: (() => {}) as (effect: GameEffect) => void,
});
