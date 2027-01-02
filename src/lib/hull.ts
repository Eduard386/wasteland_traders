import type {Player} from './types.ts';

// Full pre-rendered hulls. The auxiliary bus and second ash screen are internal.
export function hullPath(p:Pick<Player,'mods'|'signal'>){
 const {mods,signal}=p;
 const route=signal?.route;
 const variant=(mods?.tank?1:0)|(mods?.filter?2:0)|(mods?.locker?4:0)|
  (signal?.receiver?8:0)|(route?.dusty_oasis==='installed'?16:0);
 return `./pad/hulls/${variant}.webp`;
}
