import { useState } from 'react';
import { useGameStore } from '../state/store';
import { availableContracts, canDeliver, MAX_ACTIVE_CONTRACTS } from '../lib/contracts';
import { FACTION_NAMES, canEnter } from '../lib/war';
import { GOODS, type ContractOffer, type Player, type World } from '../lib/types';
import { dayLabel } from '../lib/reportDates';
import { cityName } from '../lib/newsText';


function Acceptance({accepted,disabled,onAccept}:{accepted:boolean;disabled:boolean;onAccept?:()=>void}){
  return <label className="contract-accept">
    <span>Accept delivery</span>
    <input type="checkbox" checked={accepted} disabled={accepted||disabled}
      onChange={event=>{if(event.currentTarget.checked&&!accepted)onAccept?.();}} />
  </label>;
}

export default function ContractDesk({world,player,locked}:{world:World;player:Player;locked:boolean}){
  const {acceptOrder,deliverOrder,cancelOrder}=useGameStore();
  const [abandon,setAbandon]=useState<string|null>(null);
  if(!world.war||world.war.winner)return null;
  const active=player.contracts??[];
  const offers=availableContracts(world,player);
  if(!active.length&&!offers.length)return null;
  const offerSlip=(c:ContractOffer)=><article key={c.id} data-faction={c.faction} className="contract-slip">
      <strong>{cityName(world,c.cityId)} · {FACTION_NAMES[c.faction]}</strong>
      <span>{GOODS[c.good]} ×{c.quantity} needed. Payment: {GOODS[c.rewardGood]} ×{c.rewardQuantity}.</span>
      <small>Six days to deliver · offer expires {dayLabel(c.expiresAt)}.{c.strategic?' Frontline supply; rival will object.':''}</small>
      <Acceptance accepted={false} disabled={locked} onAccept={()=>acceptOrder(c.id)} />
    </article>;
  return <section className="contract-desk" aria-label="Delivery contracts">
    {active.length>0&&<h4>Accepted deliveries</h4>}
    {active.map(c=>{
      const deliverable=canDeliver(world,player,c);
      const here=player.cityId===c.cityId;
      return <article key={c.id} className="contract-slip" data-faction={c.faction}>
        <strong>{cityName(world,c.cityId)} · {FACTION_NAMES[c.faction]}</strong>
        <span>Deliver {GOODS[c.good]} ×{c.quantity} by {dayLabel(c.dueAt)}.</span>
        <span>Payment: {GOODS[c.rewardGood]} ×{c.rewardQuantity} · set aside</span>
        {c.strategic&&<small>Frontline supplies · rival will object.</small>}
        {here&&!deliverable&&<small>{!canEnter(world,player,c.cityId)?'Entry denied.':(player.inv[c.good]??0)<c.quantity?'Not enough goods.':'Warehouse cannot receive the full delivery.'}</small>}
        <Acceptance accepted disabled={false} />
        <div className="contract-actions">
          <button disabled={locked||!deliverable} onClick={()=>deliverOrder(c.id)}>Deliver</button>
          {abandon===c.id?<><button disabled={locked} onClick={()=>{cancelOrder(c.id);setAbandon(null);}}>Confirm abandon</button><button onClick={()=>setAbandon(null)}>Keep</button></>:
            <button disabled={locked} className="abandon-order" onClick={()=>setAbandon(c.id)}>Abandon</button>}
        </div>
        {abandon===c.id&&<small>This will harm relations.</small>}
      </article>;
    })}
    {offers.length>0&&active.length<MAX_ACTIVE_CONTRACTS&&<><h4>Delivery requests</h4>
      {offers.map(offerSlip)}
    </>}
  </section>;
}
