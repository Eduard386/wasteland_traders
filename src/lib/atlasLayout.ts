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
  // Larger industrial towns have multiple districts; villages follow a road
  // or river. Footprints are fixed survey polygons, not scaled marker icons.
  dusty_oasis: {w:.10,h:.034,label:[.12,-.022],outline:[[0,43],[17,32],[20,18],[38,18],[38,7],[61,9],[65,0],[93,0],[100,19],[86,38],[97,50],[83,72],[67,70],[65,88],[44,92],[33,100],[25,72],[8,70]]},
  dunham: {w:.063,h:.025,label:[.083,-.021],outline:[[0,35],[15,22],[31,28],[40,0],[62,6],[64,24],[88,23],[100,41],[83,51],[90,68],[77,99],[51,100],[41,74],[18,80],[18,60]]},
  marlow: {w:.089,h:.045,label:[.13,.006],outline:[[3,20],[20,18],[23,0],[47,5],[49,27],[70,22],[83,31],[95,23],[100,51],[84,66],[80,89],[57,92],[53,100],[34,83],[30,64],[8,56],[0,36]]},
  rust_town: {w:.152,h:.062,label:[.13,.015],outline:[[0,42],[11,31],[4,12],[28,8],[41,14],[55,0],[74,3],[75,17],[96,20],[100,38],[85,43],[90,65],[73,68],[71,86],[47,83],[41,100],[17,92],[12,72],[0,64]]},
  metal_hill: {w:.094,h:.048,label:[-.15,.004],outline:[[0,29],[12,26],[17,0],[45,8],[51,27],[72,25],[80,12],[96,23],[100,52],[81,54],[83,77],[66,99],[45,100],[25,84],[34,63],[10,64],[0,46]]},
  bottle_cap_canyon: {w:.135,h:.062,label:[.145,.006],outline:[[0,42],[10,20],[34,23],[37,2],[64,0],[65,17],[91,20],[100,44],[88,52],[95,76],[75,87],[72,100],[46,97],[39,75],[20,81],[8,65],[0,57]]},
  iron_wells: {w:.060,h:.026,label:[-.086,-.028],outline:[[0,37],[15,33],[16,6],[36,0],[49,15],[70,7],[75,30],[100,43],[89,64],[64,68],[57,93],[35,100],[26,76],[13,67],[0,62]]},
  salt_flats: {w:.081,h:.030,label:[.04,-.037],outline:[[0,20],[17,20],[22,0],[57,4],[55,23],[75,23],[100,34],[97,65],[79,70],[77,100],[55,100],[52,82],[29,82],[16,69],[0,64]]},
  ash_depot: {w:.121,h:.035,label:[-.15,.006],outline:[[0,15],[24,15],[36,0],[52,12],[66,14],[80,0],[99,11],[100,47],[84,49],[86,70],[65,75],[61,100],[40,84],[38,66],[12,70],[0,51]]},
  cinder_crossing: {w:.113,h:.052,label:[.16,.016],outline:[[0,27],[15,17],[32,21],[38,0],[68,5],[74,32],[93,32],[100,52],[94,80],[72,78],[65,100],[42,94],[43,72],[23,72],[13,59],[2,58]]},
  brookfield: {w:.062,h:.037,label:[-.005,.041],outline:[[0,38],[15,34],[17,13],[35,6],[46,15],[60,0],[76,9],[79,33],[100,36],[97,60],[83,60],[75,85],[51,100],[37,77],[19,85],[8,65]]},
  garrison: {w:.114,h:.060,label:[.0,.053],outline:[[0,26],[17,18],[23,0],[58,7],[58,22],[85,22],[100,41],[94,75],[79,82],[79,99],[49,100],[47,80],[18,75],[18,52],[0,48]]},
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
