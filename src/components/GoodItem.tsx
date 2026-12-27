import type { CSSProperties } from 'react';
import { GOODS, type GoodId } from '../lib/types';
import { getGoodCard } from '../utils/assets';
import './GoodItem.css';

interface GoodItemProps {
  goodId: GoodId;
  count: number;
  isMarket?: boolean;
  isLimitReached?: boolean;
  onClick?: () => void;
  statusLabel?: string;
}

// Reserve a fixed footprint even for large inventories. Each additional
// layer is a visual cue; the number always shows the exact quantity.
const MAX_BACK_CARDS = 5;

export default function GoodItem({
  goodId,
  count,
  isMarket = false,
  isLimitReached = false,
  statusLabel,
  onClick,
}: GoodItemProps) {
  const name = GOODS[goodId];
  const label = `${name}: ${count} available${statusLabel ? ` · ${statusLabel}` : ''}`;
  const layers = Math.min(MAX_BACK_CARDS, Math.max(0, count - 1));
  const image = getGoodCard(goodId);

  return (
    <button
      type="button"
      className={`good-item ${isMarket ? 'market' : 'inventory'}${isLimitReached ? ' limit-reached' : ''}`}
      title={label}
      aria-label={label}
      disabled={isLimitReached || !onClick}
      onClick={onClick}
    >
      {Array.from({ length: layers }, (_, index) => layers - index).map(layer => (
        <img
          key={layer}
          className="good-card-layer"
          src={image}
          alt=""
          aria-hidden="true"
          draggable={false}
          style={{ '--layer': layer } as CSSProperties}
        />
      ))}
      <img className="good-card-face" src={image} alt="" draggable={false} />
      <span className="good-count">{count}</span>
    </button>
  );
}
