import { GOOD_IDS } from '../lib/markets';
import { GOODS, type Inventory } from '../lib/types';
import { getGoodCard } from '../utils/assets';

// Always keep all six slots, even at zero: inventory is read-only here
// and deliberately independent of the hidden manual barter draft.
export default function NotebookCargo({inventory}:{inventory:Inventory}) {
  return <ul className="notebook-cargo" aria-label="Your goods">
    {GOOD_IDS.map(good=>{
      const count=inventory[good]??0;
      return <li key={good} data-good={good} className={count?'cargo-slot':'cargo-slot empty'}
        title={`${GOODS[good]}: ${count}`} aria-label={`${GOODS[good]}: ${count}`}>
        <img src={getGoodCard(good)} alt="" draggable={false}/>
        <span aria-hidden="true">{count}</span>
      </li>;
    })}
  </ul>;
}
