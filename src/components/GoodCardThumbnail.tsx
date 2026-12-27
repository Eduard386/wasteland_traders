import { cardAppearance } from '../lib/cardAppearance';
import { getGoodCard } from '../utils/assets';

export default function GoodCardThumbnail({ goodId, pile, count, alt = '' }: {
  goodId: string;
  pile: string;
  count: number;
  alt?: string;
}) {
  const card = cardAppearance(goodId, pile, Math.max(0, count - 1));
  return <img className="good-card-thumbnail" src={getGoodCard(goodId, card.variant)}
    alt={alt} draggable={false} style={{ transform: `rotate(${card.angle}deg)`, borderRadius: '4%', border: '1px solid #b6a18a', objectFit: 'cover' }} />;
}
