import { createContext } from 'react';

export const AmbienceContext = createContext({
  enabled: false,
  error: false,
  toggle: () => {},
});
