import { Fragment, useContext } from 'react';
import { AmbienceContext } from '../context/ambience';
import { useGameStore } from '../state/store';
import { availableContracts, canDeliver, MAX_ACTIVE_CONTRACTS } from '../lib/contracts';
import { isHomeRequest } from '../lib/opening';
import { canEnter } from '../lib/war';
import type { Player, World } from '../lib/types';
import { deliveryText, type NotebookItem } from '../lib/notebook';
import { PAYMENT_RECEIVED } from '../lib/notebookTimeline';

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
export default function DeliveryNote({item,world,player,locked,acceptanceLocked=locked,paymentText=PAYMENT_RECEIVED,onDelivered}:{item:DeliveryItem;world:World;player:Player;locked:boolean;acceptanceLocked?:boolean;paymentText?:string;onDelivered:(key:string)=>void}){
  const {acceptOrder,deliverOrder}=useGameStore();
  const sound=useContext(AmbienceContext);
  const {offer,acceptedAt,resolution}=item.delivery;
  const [heading,...lines]=item.text.split('\n');
  const original=deliveryText(world,offer);
  const acceptanceIndex=original.split('\n').length-2;
  const complete=item.text===original;
  const active=player.contracts?.find(c=>c.id===offer.id);
  const accepted=acceptedAt!==undefined||!!active;
  const atDestination=!!active&&!resolution&&player.cityId===offer.cityId;
  const deliverable=!!active&&canDeliver(world,player,active);
  const available=availableContracts(world,player).some(c=>c.id===offer.id);
  const limit=(player.contracts?.length??0)>=MAX_ACTIVE_CONTRACTS;
  const canAccept=!acceptanceLocked&&!accepted&&!resolution&&!limit&&available;
  const unavailable=world.tick>offer.expiresAt?'Offer expired.':limit?'Two deliveries already accepted.':!available?'Offer no longer available here.':null;
  const accept=()=>{if(acceptOrder(offer.id))sound.playEffect(isHomeRequest(world,offer)?'item-select':'contract-accepted');};
  const deliver=()=>{if(deliverOrder(offer.id))onDelivered(item.key);};
  const headingStart='Delivery (';
  const namePart=heading.slice(headingStart.length);
  const status=resolution?.kind==='voided'?'Delivery cancelled.':resolution?.kind==='failed'?'Delivery failed.':null;
  // A request has one checkbox, reused for delivery at the destination.
  const action=resolution?.kind==='delivered'
    ? <Acceptance text="Deliver" accepted disabled/>
    : atDestination
      ? <Acceptance text="Deliver" accepted={false} disabled={locked||!deliverable} onAccept={deliver}/>
      : <Acceptance text="Accept delivery" accepted={accepted} disabled={!canAccept} onAccept={accept}/>;
  return <li className="journal-note journal-delivery" data-delivery-id={offer.id} data-faction={offer.civic||isHomeRequest(world,offer)?undefined:offer.faction}>
    <article className="contract-slip">
      <h4 className="delivery-heading">{heading.slice(0,headingStart.length)}{namePart&&<strong>{namePart.endsWith(')')?namePart.slice(0,-1):namePart}</strong>}{namePart.endsWith(')')&&')'}</h4>
      {lines.map((line,index)=>index===acceptanceIndex?
        complete?<Fragment key={index}>{action}</Fragment>:<span key={index}>{line}</span>:
        index===1||index===2?<small key={index}>{line}</small>:<span key={index}>{line}</span>)}
      {complete&&!accepted&&!resolution&&unavailable&&<small>{unavailable}</small>}
      {complete&&resolution?.kind==='delivered'&&<span className="delivery-payment">{paymentText}</span>}
      {complete&&status&&<small>{status}</small>}
      {complete&&atDestination&&!deliverable&&<small>{!canEnter(world,player,offer.cityId)?'Entry denied.':(player.inv[offer.good]??0)<offer.quantity?'Not enough goods.':'Warehouse cannot receive the full delivery.'}</small>}
    </article>
  </li>;
}
