import { createContext } from 'react';

export type GameEffect = 'page-turn' | 'book-close' | 'book-open' | 'item-select';

export const AmbienceContext = createContext({
  enabled: false,
  error: false,
  toggle: () => {},
  playEffect: (() => {}) as (effect: GameEffect) => void,
});
