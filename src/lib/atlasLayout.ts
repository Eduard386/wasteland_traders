import { portraitPoint, roadPoints, type Point } from './mapGeometry.ts';
import type { City, Road } from './types.ts';

// Both baked atlas plates and their interactive field use these exact fractions
// of the paper. The phone plate reserves no space for the separate notebook.
export const ATLAS_FIELDS = {
  desktop: { left: .465, top: .06, width: .5, height: .88 },
  phone: { left: .055, top: .06, width: .89, height: .88 },
} as const;

// Atlas survey outlines, not point markers. Each town has its own scale,
// non-rectangular built-up footprint and a neighboring label anchor.
// Coordinates of the outlines are local to the settlement bounding box.
type TownSpec = { w: number; h: number; label: [number, number]; outline: number[][] };
const TOWNS: Record<string, TownSpec> = {
  dusty_oasis: {w:.095,h:.044,label:[-.15,-.005],outline:[[0,34],[17,34],[17,12],[44,8],[44,0],[76,0],[76,17],[91,17],[100,39],[88,48],[88,72],[70,72],[70,89],[43,100],[43,76],[23,80],[23,57],[0,57]]},
  dunham: {w:.089,h:.038,label:[.085,.029],outline:[[0,23],[29,23],[29,0],[53,0],[53,12],[73,12],[73,32],[100,32],[100,69],[79,69],[79,100],[55,100],[55,81],[22,81],[22,62],[0,62]]},
  marlow: {w:.092,h:.043,label:[.093,-.014],outline:[[4,14],[31,14],[31,0],[57,0],[57,17],[88,17],[88,40],[100,40],[100,71],[74,71],[74,91],[42,100],[42,83],[20,83],[20,61],[0,61]]},
  rust_town: {w:.105,h:.050,label:[-.094,-.028],outline:[[0,18],[24,18],[24,0],[59,0],[59,12],[78,12],[78,28],[100,28],[100,56],[88,56],[88,92],[61,92],[61,100],[34,100],[34,81],[10,81],[10,57],[0,57]]},
  metal_hill: {w:.095,h:.045,label:[-.15,.005],outline:[[0,39],[18,39],[18,15],[38,15],[38,0],[72,0],[72,14],[90,14],[90,35],[100,35],[100,66],[79,66],[79,100],[51,100],[51,78],[24,78],[24,58],[0,58]]},
  bottle_cap_canyon: {w:.105,h:.047,label:[.15,-.002],outline:[[0,12],[22,12],[22,0],[55,0],[55,17],[69,17],[69,31],[96,31],[100,55],[82,55],[82,78],[59,78],[59,100],[34,100],[34,81],[12,81],[12,54],[0,54]]},
  iron_wells: {w:.083,h:.040,label:[-.105,.015],outline:[[0,23],[16,23],[16,0],[47,0],[47,12],[66,12],[66,28],[100,28],[100,58],[82,58],[82,88],[59,88],[59,100],[24,100],[24,74],[0,74]]},
  salt_flats: {w:.107,h:.035,label:[.043,-.039],outline:[[0,24],[27,24],[27,0],[66,0],[66,13],[100,13],[100,74],[72,74],[72,100],[38,100],[38,87],[16,87],[16,65],[0,65]]},
  ash_depot: {w:.112,h:.040,label:[-.15,.005],outline:[[0,14],[39,14],[39,0],[66,0],[66,20],[100,20],[100,56],[82,56],[82,76],[58,76],[58,100],[26,100],[26,80],[12,80],[12,48],[0,48]]},
  cinder_crossing: {w:.105,h:.048,label:[.15,.005],outline:[[0,35],[22,35],[22,12],[40,12],[40,0],[67,0],[67,18],[89,18],[89,44],[100,44],[100,73],[77,73],[77,88],[47,100],[47,82],[16,82],[16,63],[0,63]]},
  brookfield: {w:.088,h:.041,label:[.002,.043],outline:[[0,16],[30,16],[30,0],[52,0],[52,15],[77,15],[77,30],[100,30],[100,57],[80,57],[80,81],[55,81],[55,100],[19,100],[19,75],[0,75]]},
  garrison: {w:.095,h:.045,label:[-.013,.042],outline:[[0,33],[18,33],[18,9],[43,9],[43,0],[72,0],[72,12],[100,12],[100,60],[81,60],[81,85],[60,85],[60,100],[32,100],[32,76],[0,76]]},
};

export function townLayout(city: Pick<City,'id'|'x'|'y'|'name'>) {
  const center=portraitPoint(city);
  const spec=TOWNS[city.id]??TOWNS.dusty_oasis;
  const seed=[...city.id].reduce((n,c)=>n+c.charCodeAt(0),0);
  const angle=(seed%21-10)*Math.PI/180;
  const outline:Point[]=spec.outline.map(([x,y],i)=>{
    const lx=(x/100-.5)*.86,ly=(y/100-.5)*.86;
    const wiggle=((seed+i*13)%7-3)*.004;
    return {x:center.x+(lx*Math.cos(angle)-ly*Math.sin(angle)+wiggle)*spec.w,
      y:center.y+(ly*Math.cos(angle)+lx*Math.sin(angle)-wiggle)*spec.h};
  });
  return {center,width:spec.w,height:spec.h,outline,label:{x:center.x+spec.label[0],y:center.y+spec.label[1]}};
}

export function atlasFieldStyle(minFieldHeight: number): Record<string, string> {
  return Object.fromEntries(Object.entries(ATLAS_FIELDS).flatMap(([key, frame]) => [
    ...Object.entries(frame).map(([property, value]) => [`--atlas-${key}-${property}`, `${value*100}%`]),
    [`--atlas-${key}-min-height`, `${Math.ceil(minFieldHeight/frame.height)}px`],
  ]));
}
// The manifest verifies that the printed outline and curves are current.
export function atlasPrintGeometry(graph: { cities: City[]; roads: Road[] }) {
  return {
    fields: ATLAS_FIELDS,
    roads: graph.roads.map(road => ({
      from: road.from, to: road.to,
      points: roadPoints(
        portraitPoint(graph.cities.find(c => c.id === road.from)!),
        portraitPoint(graph.cities.find(c => c.id === road.to)!),
        road,
      ),
    })),
    towns: graph.cities.map(city => ({ id: city.id, name: city.name, ...townLayout(city) })),
  };
}
