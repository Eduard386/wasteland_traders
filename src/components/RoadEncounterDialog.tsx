import { useContext, useEffect, useRef } from 'react';
import { AmbienceContext } from '../context/ambience';
import { GANGS, type GangId } from '../lib/gangs';
import { GOODS, type GoodId, type Inventory } from '../lib/types';
import GoodCardThumbnail from './GoodCardThumbnail';
import GameDialog from './GameDialog';
import './RoadEncounterDialog.css';

interface Props {
  guarded: boolean;
  gangId?: GangId;
  stolenItems: Inventory;
  onDismiss: () => void;
}

// A native modal keeps the notebook, market and route controls inaccessible
// while leaving the atlas and the stopped caravan visible behind the panel.
export default function RoadEncounterDialog({ guarded, gangId, stolenItems, onDismiss }: Props) {
  const gang=gangId?GANGS[gangId].name:"The gang";
  const played = useRef(false);
  const sound = useContext(AmbienceContext);
  const stolen = (Object.entries(stolenItems) as [GoodId, number][]).filter(([, count]) => count > 0);
  useEffect(() => {
    if (played.current) return;
    played.current = true;
    sound.playEffect(guarded ? 'ambush-guarded' : 'ambush-robbed');
  }, [guarded, sound]);
  return (
    <GameDialog titleId="road-encounter-title" className="road-encounter" onDismiss={onDismiss}>
      <h2 id="road-encounter-title">{guarded ? 'Attack repelled!' : 'You were robbed!'}</h2>
      {guarded ? <p>Your guards drove {gang} off. Nothing was stolen.</p> :
        stolen.length ? <>
          <p>{gang} took:</p>
          <ul className="encounter-losses">
            {stolen.map(([id, count]) => (
              <li key={id}><GoodCardThumbnail goodId={id} pile="stolen" count={count} /><span>{GOODS[id]}</span><strong>×{count}</strong></li>
            ))}
          </ul>
        </> : <p>{gang} found nothing left to steal.</p>}
    </GameDialog>
  );
}
