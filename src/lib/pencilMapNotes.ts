import { MAP_NOTE_KINDS, type MapNote, type MapNoteKind } from './mapNotes.ts';
import { pointAlongRoad, segmentDistance, type Point, type RoadDrawing } from './mapGeometry.ts';
import type { City } from './types.ts';
import { townLayout } from './atlasLayout.ts';

export const NOTE_LABELS: Record<MapNoteKind, string> = {
  raiders: 'Danger!', rangers: 'Rangers', washout: 'Blocked road', caravan: 'Caravan',
};
// Match the decoded 1.55-second map-pencil recording: write the label,
// then finish the shaft and arrowhead without a change in layout.
export const MAP_WRITE_MS = 1550;
export const MAP_LABEL_MS = 1100;
export const MAP_SHAFT_MS = 300;
export const mapLetterDelay = (index: number, count: number) =>
  index * MAP_LABEL_MS / Math.max(1, count);
export interface Rect { x: number; y: number; w: number; h: number }
export interface PencilNote {
  note: MapNote;
  label: string;
  bounds: Rect;
  start: Point;
  target: Point;
  control: Point;
  fontSize: number;
  textWidth: number;
  shaft: string;
  head: string;
}
export const rectanglesOverlap = (a: Rect, b: Rect) =>
  a.x < b.x+b.w && a.x+a.w > b.x && a.y < b.y+b.h && a.y+a.h > b.y;

// More annotations require more usable paper on a narrow map. The map can
// scroll, so even a fully marked network need not stack text over itself.
export const annotationMinHeight = (count: number) => Math.max(490, 360+count*13);
const xy = (point: Point, width: number, height: number): Point => ({x:point.x*width,y:point.y*height});
const center = (rect: Rect): Point => ({x:rect.x+rect.w/2,y:rect.y+rect.h/2});
const intersects = (a: Point,b: Point,c: Point,d: Point) => {
  const cross=(p:Point,q:Point,r:Point)=>(q.x-p.x)*(r.y-p.y)-(q.y-p.y)*(r.x-p.x);
  return cross(a,b,c)*cross(a,b,d)<0 && cross(c,d,a)*cross(c,d,b)<0;
};
function lineHitsRect(a: Point,b: Point,rect: Rect) {
  if(Math.max(a.x,b.x)<rect.x||Math.min(a.x,b.x)>rect.x+rect.w||Math.max(a.y,b.y)<rect.y||Math.min(a.y,b.y)>rect.y+rect.h)return false;
  const corners=[{x:rect.x,y:rect.y},{x:rect.x+rect.w,y:rect.y},{x:rect.x+rect.w,y:rect.y+rect.h},{x:rect.x,y:rect.y+rect.h}];
  const inside=(p:Point)=>p.x>rect.x&&p.x<rect.x+rect.w&&p.y>rect.y&&p.y<rect.y+rect.h;
  return inside(a)||inside(b)||corners.some((p,i)=>intersects(a,b,p,corners[(i+1)%4]));
}
function labelStart(rect: Rect,target: Point): Point {
  const c=center(rect),dx=target.x-c.x,dy=target.y-c.y;
  const k=Math.min(rect.w/2/Math.max(.001,Math.abs(dx)),rect.h/2/Math.max(.001,Math.abs(dy)));
  return {x:c.x+dx*k,y:c.y+dy*k};
}

function layout(drawings: readonly RoadDrawing[], notes: readonly MapNote[], cities: readonly City[], width: number, height: number, fontSize: number): PencilNote[] | null {
  const townObstacles: Rect[]=cities.flatMap(city=>{
    const town=townLayout(city),p=xy(town.center,width,height),label=xy(town.label,width,height);
    const fontSize=Math.max(13,Math.min(19,width*.035));
    const w=(city.name.length>12?5.3*fontSize:city.name.length*fontSize*.6)+10;
    const townW=town.width*width,townH=town.height*height;
    // Label and printed outline are separate obstacles. Reserve the arrow
    // above each footprint so notes do not shift as the player travels.
    return [
      {x:p.x-58,y:p.y-Math.max(56, townH/2+47),w:116,h:Math.max(56,townH/2+47)},
      {x:p.x-townW/2-5,y:p.y-townH/2-4,w:townW+10,h:townH+8},
      {x:label.x-w/2,y:label.y-(city.name.length>12?1.08*fontSize+4:.54*fontSize+4),w,h:(city.name.length>12?2.16:1.08)*fontSize+8},
    ];
  });
  const obstacles=[...townObstacles];
  const roadSegments=drawings.flatMap(d=>d.points.slice(1).map((p,i)=>[xy(d.points[i],width,height),xy(p,width,height)] as const));
  // Spatial buckets keep the extra curved-road samples cheap even when the
  // player has annotated every road. Exact segment/rectangle tests follow.
  const cells=new Map<string,(typeof roadSegments)[number][]>();
  const cellSize=48;
  for(const segment of roadSegments){
    const [a,b]=segment;
    for(let x=Math.floor(Math.min(a.x,b.x)/cellSize);x<=Math.floor(Math.max(a.x,b.x)/cellSize);x++)
      for(let y=Math.floor(Math.min(a.y,b.y)/cellSize);y<=Math.floor(Math.max(a.y,b.y)/cellSize);y++){
        const key=`${x}:${y}`;
        const existing=cells.get(key);
        if(existing)existing.push(segment);else cells.set(key,[segment]);
      }
  }
  const overlapsRoad=(rect:Rect)=>{
    for(let x=Math.floor(rect.x/cellSize);x<=Math.floor((rect.x+rect.w)/cellSize);x++)
      for(let y=Math.floor(rect.y/cellSize);y<=Math.floor((rect.y+rect.h)/cellSize);y++)
        if(cells.get(`${x}:${y}`)?.some(([a,b])=>lineHitsRect(a,b,rect)))return true;
    return false;
  };
  const result: PencilNote[]=[];
  for(const note of notes){
    const drawing=drawings.find(d=>d.id===note.roadId);
    if(!drawing)continue;
    const label=NOTE_LABELS[note.kind];
    const pixelPath=drawing.points.map(p=>xy(p,width,height));
    const length=pixelPath.slice(1).reduce((sum,p,i)=>sum+Math.hypot(p.x-pixelPath[i].x,p.y-pixelPath[i].y),0);
    const siblings=MAP_NOTE_KINDS.filter(kind=>notes.some(n=>n.roadId===note.roadId&&n.kind===kind));
    const offset=(siblings.indexOf(note.kind)-(siblings.length-1)/2)*8;
    const target=pointAlongRoad(pixelPath,.5+offset/Math.max(1,length));
    const textWidth=Math.ceil(label.length*fontSize*.48);
    const w=textWidth+10,h=fontSize+9;
    let best: {rect:Rect;start:Point;score:number}|undefined;
    const consider=(cx:number,cy:number)=>{
      const rect={x:cx-w/2,y:cy-h/2,w,h};
      if(rect.x<5||rect.y<5||rect.x+w>width-5||rect.y+h>height-5||
        obstacles.some(o=>rectanglesOverlap(o,rect)))return;
      const start=labelStart(rect,target);
      if(Math.hypot(start.x-target.x,start.y-target.y)<13)return;
      const distance=Math.hypot(cx-target.x,cy-target.y);
      const hitsLabels=result.filter(p=>lineHitsRect(start,target,p.bounds)||lineHitsRect(p.start,p.target,rect)).length;
      const hitsArrows=result.filter(p=>intersects(start,target,p.start,p.target)).length;
      const overRoad=overlapsRoad(rect);
      const hitsTowns=townObstacles.filter(r=>lineHitsRect(start,target,r)).length;
      const score=distance+hitsLabels*1500+hitsArrows*750+hitsTowns*200+(overRoad?80:0);
      if(!best||score<best.score)best={rect,start,score};
    };
    // Search around the actual road midpoint in all directions; the score
    // strongly prefers uncrossed shafts and avoids printed cartography.
    for(let radius=44;radius<=Math.min(Math.max(width,height),330);radius+=18){
      for(let step=0;step<24;step++){
        const angle=step*Math.PI/12;
        consider(target.x+Math.cos(angle)*radius,target.y+Math.sin(angle)*radius);
      }
      if(best&&best.score<radius+18)break;
    }
    // Dense annotations use the entire sheet as a fallback.
    if(!best||best.score>600){
      for(let y=h/2+5;y<=height-h/2-5;y+=10)
        for(let x=w/2+5;x<=width-w/2-5;x+=10)consider(x,y);
    }
    if(!best)return null;
    const {rect,start}=best;
    const vx=target.x-start.x,vy=target.y-start.y,dist=Math.hypot(vx,vy)||1;
    const bend=Math.min(5,dist*.035)*(MAP_NOTE_KINDS.indexOf(note.kind)%2?1:-1);
    const control={x:(start.x+target.x)/2-vy/dist*bend,y:(start.y+target.y)/2+vx/dist*bend};
    const ax=target.x-control.x,ay=target.y-control.y,alen=Math.hypot(ax,ay)||1;
    const ux=ax/alen,uy=ay/alen;
    const left={x:target.x-ux*9-uy*4.5,y:target.y-uy*9+ux*4.5};
    const right={x:target.x-ux*7+uy*4,y:target.y-uy*7-ux*4};
    result.push({note,label,bounds:rect,start,target,control,fontSize,textWidth,
      shaft:`M ${start.x} ${start.y} Q ${control.x} ${control.y} ${target.x} ${target.y}`,
      head:`M ${left.x} ${left.y} L ${target.x} ${target.y} L ${right.x} ${right.y}`});
    obstacles.push(rect);
  }
  return result;
}

export function layoutPencilNotes(drawings: readonly RoadDrawing[], notes: readonly MapNote[], cities: readonly City[], width: number, height: number): PencilNote[] {
  // Font size yields only when exceptionally dense; ordinary marks remain
  // natural handwriting, at the same size on narrow and large screens.
  for(const fontSize of [21,19,17,15,13]){
    const result=layout(drawings,notes,cities,width,height,fontSize);
    if(result)return result;
  }
  // The caller reserves additional paper proportional to annotation count.
  // This guard avoids ever displaying overlapping labels on invalid geometry.
  return [];
}

export function distanceToRoad(point: Point, drawing: RoadDrawing, width: number, height: number): number {
  const points=drawing.points.map(p=>xy(p,width,height));
  return Math.min(...points.slice(1).map((p,i)=>segmentDistance(point.x,point.y,points[i],p)));
}
