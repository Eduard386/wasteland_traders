import { createPortal, preload } from 'react-dom';
import { getAssetPath } from '../utils/assets';
import './TradeHandshake.css';

// Both sleeve ends remain at/past the actual viewport edges. The clasp
// begins around 1.16 s, matching the onset of the gruff Deal! recording.
export const HANDSHAKE_MS = 3000;

const strip = getAssetPath('barter/handshake-full.webp');

export default function TradeHandshake({ active }: { active: boolean }) {
  preload(strip, { as: 'image' });
  if (!active) return null;
  const animation = (
    <div className="trade-handshake" aria-hidden="true">
      <div className="handshake-stage">
        <div className="handshake-hand handshake-enter handshake-upper" />
        <div className="handshake-hand handshake-enter handshake-lower" />
        <div className="handshake-paired" />
        <div className="handshake-hand handshake-exit handshake-upper" />
        <div className="handshake-hand handshake-exit handshake-lower" />
      </div>
    </div>
  );

  // The barter panel clips its own content and establishes a containing
  // block. Portal above the panel, directly below the shared desk lighting,
  // so fixed positioning really uses the screen edges (including on phones).
  const desk = typeof document !== 'undefined' ? document.querySelector('.game-desk') : null;
  return desk ? createPortal(animation, desk) : animation;
}
