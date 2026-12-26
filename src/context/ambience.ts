import { createContext } from 'react';

export type NotebookSound = 'page-turn' | 'book-close';

export const AmbienceContext = createContext({
  enabled: false,
  error: false,
  toggle: () => {},
  playNotebook: (() => {}) as (effect: NotebookSound) => void,
});
