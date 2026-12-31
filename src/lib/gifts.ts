import {createRNG} from './random.ts';
import {FACTIONS, FACTION_NAMES, influenceOf, isCircuit} from './factions.ts';
import {GOOD_IDS, withStock} from './markets.ts';
import {satisfyNeeds, needsProvision} from './survival.ts';
import {addJournal} from './journal.ts';
import {GOODS,type World,type Player} from './types.ts';

/** A gift is a physical transfer, at most once per city per circuit-scale cooldown. */
export function arrivalGift(world:World,player:Player):{world:World;player:Player}{
  const poor=Object.values(player.inv).reduce((a,b)=>a+b,0)<=4;
  if(!isCircuit(world)||world.tick-(player.giftDays?.[player.cityId]??-100)<(poor?3:12))return {world,player};
  const city=world.cityStates[player.cityId];
  const rng=createRNG(world.seed,world.tick,`welcome:${player.cityId}`);
  const share=influenceOf(world,player.cityId);
  const faction=rng.bool(share.north/100)?FACTIONS[0]:FACTIONS[1];
  const standing=player.reputation?.[faction]??0;
  const nextPlayer={...player,giftDays:{...player.giftDays,[player.cityId]:world.tick}};
  if(!rng.bool(Math.max(.02,Math.min(.80,(poor?.65:.15)+standing/200))))return {world,player:nextPlayer};
  const possible=GOOD_IDS.filter(g=>city.stock[g]>2);
  if(!possible.length)return {world,player:nextPlayer};
  const good=poor&&(player.inv.water??0)===0&&needsProvision(player,'water')&&possible.includes('water')?'water':
    poor&&(player.inv.fuel??0)===0&&possible.includes('fuel')?'fuel':rng.choice(possible);
  const next={...world,cityStates:{...world.cityStates,[player.cityId]:withStock(city,{...city.stock,[good]:city.stock[good]-1})}};
  return {world:next,player:satisfyNeeds(addJournal({...nextPlayer,inv:{...player.inv,[good]:(player.inv[good]??0)+1}},{day:world.tick,kind:'memory',title:'',detail:`${FACTION_NAMES[faction]} offered me ${GOODS[good]} ×1 as a gift.`,immediate:true}),world.tick)};
}
