import { SETTLEMENTS } from '../lib/ambience';
import { getAssetPath } from '../utils/assets';

// All plates remain mounted so arrival changes only opacity, never the objects
// resting on the tabletop. Settlement ownership does not change the material.
export default function TableSurface({ cityId }: { cityId: string }) {
  return <div className="table-surfaces" aria-hidden="true">
    {Object.keys(SETTLEMENTS).map(id => <div key={id} className={`table-surface${id === cityId ? ' active' : ''}`}
      style={{backgroundImage: `url("${getAssetPath(`desk/tables/${id}.webp`)}")`}} />)}
    <div className="table-light" />
  </div>;
}
