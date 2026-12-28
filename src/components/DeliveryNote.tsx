import { useState } from 'react';
import { useGameStore } from '../state/store';
import { availableContracts, canDeliver, MAX_ACTIVE_CONTRACTS } from '../lib/contracts';
import { canEnter } from '../lib/war';
import type { Player, World } from '../lib/types';
import { dayLabel } from '../lib/reportDates';
import { deliveryText, type NotebookItem } from '../lib/notebook';

type DeliveryItem = Extract<NotebookItem,{kind:'delivery'}>;

function Acceptance({text,accepted,disabled,onAccept}:{text:string;accepted:boolean;disabled:boolean;onAccept?:()=>void}){
  return <label className="contract-accept">
    <span>{text}</span>
    <input type="checkbox" checked={accepted} disabled={accepted||disabled}
      onChange={event=>{if(event.currentTarget.checked&&!accepted)onAccept?.();}} />
  </label>;
}

// One written request is one journal entry. Its original heading and terms
// never change. Acceptance and later outcomes only annotate that record.
export default function DeliveryNote({item,world,player,locked}:{item:DeliveryItem;world:World;player:Player;locked:boolean}){
  const {acceptOrder,deliverOrder,cancelOrder}=useGameStore();
  const [abandon,setAbandon]=useState(false);
  const {offer,acceptedAt,resolution}=item.delivery;
  const [heading,...lines]=item.text.split('\n');
  const original=deliveryText(world,offer);
  const acceptanceIndex=original.split('\n').length-2;
  const complete=item.text===original;
  const accepted=acceptedAt!==undefined;
  const active=player.contracts?.find(c=>c.id===offer.id);
  const deliverable=!!active&&canDeliver(world,player,active);
  const canAccept=!locked&&!accepted&&!resolution&&(player.contracts?.length??0)<MAX_ACTIVE_CONTRACTS&&
    availableContracts(world,player).some(c=>c.id===offer.id);
  const headingStart='Delivery (';
  const namePart=heading.slice(headingStart.length);
  const status=resolution?.kind==='delivered'?'Delivered. Payment received.':resolution?.kind==='voided'?'Voided after capture.':resolution?.kind==='failed'?'Delivery failed.':null;
  return <li className="journal-note journal-delivery" data-delivery-id={offer.id} data-faction={offer.faction}>
    <article className="contract-slip">
      <h4 className="delivery-heading">{heading.slice(0,headingStart.length)}{namePart&&<strong>{namePart.endsWith(')')?namePart.slice(0,-1):namePart}</strong>}{namePart.endsWith(')')&&')'}</h4>
      {lines.map((line,index)=>index===acceptanceIndex?
        complete?<Acceptance key={index} text={line} accepted={accepted} disabled={!canAccept} onAccept={()=>acceptOrder(offer.id)}/>:<span key={index}>{line}</span>:
        index===1||index===2?<small key={index}>{line}</small>:<span key={index}>{line}</span>)}
      {complete&&accepted&&<small>Due {dayLabel(acceptedAt+6)}.</small>}
      {complete&&status&&<small>{status}</small>}
      {complete&&active&&!resolution&&<>
        {player.cityId===offer.cityId&&!deliverable&&<small>{!canEnter(world,player,offer.cityId)?'Entry denied.':(player.inv[offer.good]??0)<offer.quantity?'Not enough goods.':'Warehouse cannot receive the full delivery.'}</small>}
        <div className="contract-actions">
          <button disabled={locked||!deliverable} onClick={()=>deliverOrder(offer.id)}>Deliver</button>
          {abandon?<><button disabled={locked} onClick={()=>{cancelOrder(offer.id);setAbandon(false);}}>Confirm abandon</button><button onClick={()=>setAbandon(false)}>Keep</button></>:
            <button disabled={locked} className="abandon-order" onClick={()=>setAbandon(true)}>Abandon</button>}
        </div>
        {abandon&&<small>This will harm relations.</small>}
      </>}
    </article>
  </li>;
}
