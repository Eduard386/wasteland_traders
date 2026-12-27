import { createContext } from 'react';

export type GameEffect = 'page-turn' | 'item-select' | 'trade-success' | 'ambush-robbed' | 'ambush-guarded' | 'map-pencil' | 'map-eraser';

export const AmbienceContext = createContext({
  enabled: true,
  error: false,
  toggle: () => {},
  playEffect: (() => {}) as (effect: GameEffect) => void,
});
