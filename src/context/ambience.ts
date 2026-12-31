import { createContext } from 'react';

export const MERCHANT_DEAL_EFFECTS = ['merchant-deal-0','merchant-deal-1','merchant-deal-2','merchant-deal-3','merchant-deal-4','merchant-deal-5'] as const;
export type MerchantDealEffect=(typeof MERCHANT_DEAL_EFFECTS)[number];

export type GameEffect = MerchantDealEffect | 'page-turn' | 'item-select' | 'trade-success' | 'ambush-robbed' | 'ambush-guarded' | 'map-pencil' | 'map-eraser' | 'contract-accepted' | 'contract-delivered' | 'home-relief-delivered' | 'engine-start' | 'engine-stop' | 'radio-arrival' | 'drink-water' | 'eat-ration';

export const AmbienceContext = createContext({
  enabled: true,
  error: false,
  toggle: () => {},
  setNotebookWriting: (() => {}) as (writing: boolean) => void,
  setForegroundVoice: (() => {}) as (speaking: boolean) => void,
  playEffect: (() => {}) as (effect: GameEffect) => void,
});
