import type {World} from '../lib/types';
import {influenceOf,FACTION_NAMES} from '../lib/factions';

export default function Influence({world,cityId}:{world:World;cityId:string}){
  const share=influenceOf(world,cityId);
  return <div className="route-influence"><div className="influence-label"><span>{FACTION_NAMES.north} {share.north}%</span><span>{FACTION_NAMES.south} {share.south}%</span></div><div className="influence-line" aria-hidden="true"><i style={{width:`${share.north}%`}}/><i style={{width:`${share.south}%`}}/></div></div>;
}
