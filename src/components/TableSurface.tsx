import { DAYLIGHTS, type Daylight } from '../lib/daylight';
import { useEffect, useState, type CSSProperties } from 'react';
import { SETTLEMENTS } from '../lib/ambience';
import { createWorldGraph } from '../lib/graph';
import { getAssetPath } from '../utils/assets';

const nearby = new Map(createWorldGraph().cities.map(city => [city.id, city.neighbors]));

// Keep visited surfaces mounted so arrival changes only opacity. Preload the
// reachable neighboring plates instead of fetching all twelve large textures
// on the first screen. Ownership never changes the material.
export default function TableSurface({ cityId }: { cityId: string }) {
  const [visited, setVisited] = useState<string[]>([cityId]);
  useEffect(() => {
    setVisited(previous => previous.includes(cityId) ? previous : [...previous, cityId]);
  }, [cityId]);
  const buffered = new Set([...visited, cityId, ...(nearby.get(cityId) ?? [])]);
  return <div className="table-surfaces" aria-hidden="true">
    {Object.keys(SETTLEMENTS).map((id,index) => <div key={id} className={`table-surface${id === cityId ? ' active' : ''}`}
      style={buffered.has(id) ? {backgroundImage: `url("${getAssetPath(`desk/tables/${id}.webp`)}")`, '--desk-wear': `url("${getAssetPath('desk/wear.webp')}")`, '--wear-flip': index%2 ? -1 : 1, '--wear-turn': index%4<2?'0deg':'180deg', '--wear-opacity': .68+(index%3)*.10} as CSSProperties : undefined} />)}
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
