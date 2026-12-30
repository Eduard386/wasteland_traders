import { type GoodId, type Inventory } from './types.ts';

// The positions use the original fixed camera plate's percentages, not the
// viewport. All six bays stay on the rug even when the viewport crops the shot.
const BAYS: Record<GoodId,{x:number;y:number;width:number}> = {
  water:{x:58.5,y:76.8,width:6.9},
  food:{x:70,y:75.4,width:5.9},
  fuel:{x:83.2,y:76.8,width:7.1},
  medicine:{x:60.4,y:91.6,width:6.2},
  ammo:{x:72,y:90.8,width:6.1},
  scrap:{x:85.1,y:91.6,width:7.2},
};
export const MAX_VISIBLE_UNITS=8;
export type RugUnit={key:string;good:GoodId;x:number;y:number;width:number};
export function rugUnits(inv:Inventory):RugUnit[] {
  return Object.entries(BAYS).flatMap(([good,bay])=>{
    const id=good as GoodId,count=Math.max(0,Math.floor(inv[id]??0));
    return Array.from({length:Math.min(MAX_VISIBLE_UNITS,count)},(_,i)=>{
      const col=i%4,row=Math.floor(i/4),n=(col-1.5);
      return {key:`${good}:${i}`,good:id,x:bay.x+n*2.15,y:bay.y+row*3.3,width:bay.width*(row?1.03:.96)};
    });
  }).sort((a,b)=>a.y-b.y||a.x-b.x);
}
export function rugOverflow(inv:Inventory) {
  return Object.entries(BAYS).flatMap(([good,bay])=>{
    const count=inv[good as GoodId]??0;
    return count>MAX_VISIBLE_UNITS?[{good:good as GoodId,count,x:bay.x,y:bay.y+5.6}]:[];
  });
}
