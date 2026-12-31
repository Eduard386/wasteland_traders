import {speechAsset} from './speechAssets.ts';
import type {BazaarOffer} from './bazaar.ts';
import type {GoodId} from './types.ts';
import {MERCHANT_DEAL_EFFECTS,type MerchantDealEffect} from '../context/ambience.ts';
import {TRADE_VOICE_BANK} from './tradeVoiceBank.ts';
import {playRecordedParts,prepareSpeech} from './recordedSpeech.ts';

export const prepareBazaarVoice=prepareSpeech;
const goods:GoodId[]=['water','food','fuel','ammo','scrap','medicine'];
export function offerCueGood(offer:BazaarOffer):GoodId{return goods.find(g=>(offer.take[g]??0)>0)??'water';}
export function merchantDealEffect(speaker:number):MerchantDealEffect{return MERCHANT_DEAL_EFFECTS[speaker]??MERCHANT_DEAL_EFFECTS[0];}
function cue(actor:string,good:GoodId,enabled:boolean,finished:()=>void){
  if(!enabled){const timer=setTimeout(finished,0);return ()=>clearTimeout(timer);}
  const part=TRADE_VOICE_BANK[actor]?.[good];
  if(!part){const timer=setTimeout(finished,0);return ()=>clearTimeout(timer);}
  return playRecordedParts([part],finished,speechAsset);
}
export function announceBazaarOffer(offer:BazaarOffer,enabled:boolean,finished:()=>void):()=>void{
  return cue(`merchant-${offer.speaker}`,offerCueGood(offer),enabled,finished);
}
export function announcePlayerRequest(good:GoodId,enabled:boolean,finished:()=>void):()=>void{
  return cue('player',good,enabled,finished);
}
