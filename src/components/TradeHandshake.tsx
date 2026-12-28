import { preload } from 'react-dom';
import { getAssetPath } from '../utils/assets';
import './TradeHandshake.css';

// Frame 0 and 15 have separated hands: each half can slide independently
// before/after the paired photographic sequence. The first contact is at
// roughly 0.5 s, during the existing click + "Deal!" recording.
export const HANDSHAKE_MS = 1480;

const strip = getAssetPath('barter/handshake-strip.webp');

export default function TradeHandshake({ active }: { active: boolean }) {
  preload(strip, { as: 'image' });
  if (!active) return null;
  return (
    <div className="trade-handshake" aria-hidden="true">
      <div className="handshake-stage">
        <div className="handshake-half handshake-enter handshake-upper" />
        <div className="handshake-half handshake-enter handshake-lower" />
        <div className="handshake-paired" />
        <div className="handshake-half handshake-exit handshake-upper" />
        <div className="handshake-half handshake-exit handshake-lower" />
      </div>
    </div>
  );
}
