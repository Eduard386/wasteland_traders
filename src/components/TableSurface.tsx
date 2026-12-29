import { DAYLIGHTS, type Daylight } from '../lib/daylight';
import { useEffect, useState, type CSSProperties } from 'react';
import { SETTLEMENTS } from '../lib/ambience';
import { createWorldGraph } from '../lib/graph';
import { getAssetPath } from '../utils/assets';

const nearby = new Map(createWorldGraph().cities.map(city => [city.id, city.neighbors]));

// Load neighboring plates first. Keep the last fully loaded surface under the
// incoming one so the transition never briefly exposes the fallback desk.
const wear: Record<string,number> = { rust_town:.30,iron_wells:.25,metal_hill:.32,marlow:.30 };
export default function TableSurface({ cityId }: { cityId: string }) {
  const [ready,setReady]=useState<Set<string>>(()=>new Set());
  const [shown,setShown]=useState<{front?:string;under?:string}>({});
  useEffect(()=>{
    let cancelled=false;
    for(const id of [cityId,...(nearby.get(cityId)??[])]){
      if(!SETTLEMENTS[id]||ready.has(id))continue;
      const image=new Image();
      image.onload=()=>{if(!cancelled)setReady(previous=>previous.has(id)?previous:new Set([...previous,id]));};
      image.src=getAssetPath(`desk/tables/${id}.webp`);
    }
    return ()=>{cancelled=true;};
  },[cityId,ready]);
  useEffect(()=>{
    if(ready.has(cityId))setShown(previous=>previous.front===cityId?previous:{front:cityId,under:previous.front});
  },[cityId,ready]);
  return <div className="table-surfaces" aria-hidden="true">
    {Object.keys(SETTLEMENTS).map((id,index) => <div key={id} className={`table-surface${id===shown.front?' active':id===shown.under?' underlay':''}`}
      style={ready.has(id) ? {backgroundImage: `url("${getAssetPath(`desk/tables/${id}.webp`)}")`, '--desk-wear': `url("${getAssetPath('desk/wear.webp')}")`, '--wear-flip': index%2 ? -1 : 1, '--wear-turn': index%4<2?'0deg':'180deg', '--wear-opacity': wear[id]??.18} as CSSProperties : undefined} />)}
  </div>;
}

// Illumination falls on the physical objects as well as the bare desk. Each
// plate stays mounted, so CSS opacity crossfades even between very different
// gradients. The pool of warm light is centered over the atlas at night.
export function DeskLighting({ daylight }: { daylight: Daylight }) {
  return <div className="desk-lighting" data-daylight={daylight} aria-hidden="true">
    {DAYLIGHTS.map(period =>
      <div key={period} className={`desk-light desk-light-${period}${period===daylight?' active':''}`} />)}
    <div className={`desk-lamp${daylight==='night'?' active':''}`} />
  </div>;
}
