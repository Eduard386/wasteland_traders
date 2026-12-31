// Wire-format compatibility for a previously saved introductory delivery.
import type { World, ContractOffer } from './types.ts';
export const isHomeRequest=(world:Pick<World,'opening'>,offer:Pick<ContractOffer,'id'>)=>world.opening?.offerId===offer.id;
