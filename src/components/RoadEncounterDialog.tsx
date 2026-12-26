import { useContext, useEffect, useRef } from 'react';
import { AmbienceContext } from '../context/ambience';
import { GOODS, type GoodId, type Inventory } from '../lib/types';
import { getGoodImage } from '../utils/assets';
import './RoadEncounterDialog.css';

interface Props {
  guarded: boolean;
  stolenItems: Inventory;
  onDismiss: () => void;
}

// A native modal keeps the notebook, market and route controls inaccessible
// while leaving the atlas and the stopped caravan visible behind the panel.
export default function RoadEncounterDialog({ guarded, stolenItems, onDismiss }: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  const played = useRef(false);
  const sound = useContext(AmbienceContext);
  const stolen = (Object.entries(stolenItems) as [GoodId, number][]).filter(([, count]) => count > 0);
  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (!dialog.open) dialog.showModal();
    return () => { if (dialog.open) dialog.close(); };
  }, []);
  useEffect(() => {
    if (played.current) return;
    played.current = true;
    sound.playEffect(guarded ? 'ambush-guarded' : 'ambush-robbed');
  }, [guarded, sound]);
  return (
    <dialog ref={ref} className="road-encounter" aria-labelledby="road-encounter-title"
      onCancel={event => { event.preventDefault(); onDismiss(); }}>
      <button type="button" className="encounter-close" aria-label="Close encounter" onClick={onDismiss}>×</button>
      <h2 id="road-encounter-title">{guarded ? 'Attack repelled!' : 'You were robbed!'}</h2>
      {guarded ? <p>Your guards drove the raiders off. Nothing was stolen.</p> :
        stolen.length ? <>
          <p>Stolen goods</p>
          <ul className="encounter-losses">
            {stolen.map(([id, count]) => (
              <li key={id}><img src={getGoodImage(id)} alt="" /><span>{GOODS[id]}</span><strong>×{count}</strong></li>
            ))}
          </ul>
        </> : <p>The raiders found nothing left to steal.</p>}
    </dialog>
  );
}
