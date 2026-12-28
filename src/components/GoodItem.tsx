import type { CSSProperties, MouseEvent } from 'react';
import { GOODS, type GoodId } from '../lib/types';
import { getGoodCard } from '../utils/assets';
import { cardAppearance } from '../lib/cardAppearance';
import './GoodItem.css';

interface GoodItemProps {
  goodId: GoodId;
  count: number;
  isMarket?: boolean;
  isLimitReached?: boolean;
  onClick?: (event: MouseEvent<HTMLButtonElement>) => void;
  zone?: string;
  pending?: number;
  statusLabel?: string;
  pile?: string; // logical source of the cards, shared with the offer tray
  cardOffset?: number; // first unit in this visible portion of the pile
  reverse?: boolean; // cards moved from the source land newest-first in the offer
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
  pile = isMarket ? 'market' : 'inventory',
  cardOffset = 0,
  reverse = false,
  zone, pending = 0,
}: GoodItemProps) {
  const name = GOODS[goodId];
  const label = `${name}: ${count} available${statusLabel ? ` · ${statusLabel}` : ''}`;
  const visibleCount = Math.max(0, count - pending);
  const layers = Math.min(MAX_BACK_CARDS, Math.max(0, visibleCount - 1));
  const topUnit = cardOffset + (reverse ? 0 : Math.max(0, count - 1));
  const face = cardAppearance(goodId, pile, topUnit);

  return (
    <button
      type="button"
      data-card-pile={zone} data-good={goodId}
      className={`good-item ${isMarket ? 'market' : 'inventory'}${isLimitReached ? ' limit-reached' : ''}${pending > 0 && visibleCount === 0 ? ' receiving' : ''}`}
      title={label}
      aria-label={label}
      disabled={isLimitReached || !onClick}
      onClick={onClick}
    >
      {Array.from({ length: layers }, (_, index) => layers - index).map(layer => {
        const unit = topUnit + (reverse ? layer : -layer);
        const card = cardAppearance(goodId, pile, unit);
        return (
          <img
            key={unit}
            className="good-card-layer"
            src={getGoodCard(goodId)}
            alt=""
            aria-hidden="true"
            draggable={false}
            style={{ '--layer': layer, '--card-angle': `${card.angle}deg` } as CSSProperties}
          />
        );
      })}
      <span className="good-card-face" style={{ '--card-angle': `${face.angle}deg` } as CSSProperties}>
        <img className="good-card-art" src={getGoodCard(goodId)} alt="" draggable={false} />
        <span className="good-count">{visibleCount}</span>
      </span>
    </button>
  );
}
