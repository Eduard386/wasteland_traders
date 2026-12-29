import { GOOD_IDS } from '../lib/markets';
import { GOODS, type GoodId, type Inventory } from '../lib/types';
import { getGoodCard } from '../utils/assets';

// A pressed icon is an inquiry, not a filter or a barter draft. All six
// goods remain selectable even at zero, without revealing the market stock.
export default function NotebookCargo({inventory,requested=null,onRequest}:{inventory:Inventory;requested?:GoodId|null;onRequest?:(good:GoodId)=>void}) {
  return <ul className="notebook-cargo" aria-label="Your goods">
    {GOOD_IDS.map(good=>{
      const count=inventory[good]??0;
      return <li key={good} data-good={good} className={count?'cargo-slot':'cargo-slot empty'}>
        <button type="button" className="cargo-inquiry" aria-label={`${GOODS[good]}: ${count}. Looking for ${GOODS[good]}`}
          title={requested===good?`Clear request for ${GOODS[good]}`:`Looking for ${GOODS[good]}`}
          aria-pressed={requested===good} disabled={!onRequest} onClick={()=>onRequest?.(good)}>
          <img src={getGoodCard(good)} alt="" draggable={false}/>
          <span aria-hidden="true">{count}</span>
        </button>
      </li>
    })}
  </ul>;
}
