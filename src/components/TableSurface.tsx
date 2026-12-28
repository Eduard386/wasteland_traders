import { useEffect, useState } from 'react';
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
    {Object.keys(SETTLEMENTS).map(id => <div key={id} className={`table-surface${id === cityId ? ' active' : ''}`}
      style={buffered.has(id) ? {backgroundImage: `url("${getAssetPath(`desk/tables/${id}.webp`)}")`} : undefined} />)}
    <div className="table-light" />
  </div>;
}
