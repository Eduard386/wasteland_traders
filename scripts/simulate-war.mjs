// Headless campaign diagnostic: same physical world as the browser, without
// player intervention. Usage: node scripts/simulate-war.mjs [seeds] [days] [offset]
import {newGame} from '../src/lib/playerRules.ts';
import {advanceWorld} from '../src/lib/worldEvents.ts';
import {ownsCount} from '../src/lib/war.ts';
import {availableContracts} from '../src/lib/contracts.ts';
const seeds=Number(process.argv[2]??64),days=Number(process.argv[3]??120),offset=Number(process.argv[4]??0);
if(![seeds,days].every(n=>Number.isSafeInteger(n)&&n>0)||!Number.isSafeInteger(offset)||offset<0)throw Error('Invalid seeds/days/offset');
const rows=[],median=values=>{const xs=[...values].sort((a,b)=>a-b);return xs.length?xs[Math.floor(xs.length/2)]:null;};
for(let seed=offset;seed<offset+seeds;seed++){
  const {player,world:initial}=newGame(seed);
  let world=initial,battles=0,offers=0,recaptures=0;
  const captured=new Set();
  for(let day=0;day<days&&!world.war.winner;day++){
    offers+=availableContracts(world,player).length;
    world=advanceWorld(world);
    battles+=Number(world.war.lastBattle?.day===world.tick);
  }
  for(const event of world.war.captures){if(captured.has(event.cityId))recaptures++;captured.add(event.cityId);}
  rows.push({seed,day:world.tick,winner:world.war.winner??null,north:ownsCount(world,'north'),battles,captures:world.war.captures.length,recaptures,offers:offers/world.tick});
}
console.log(JSON.stringify({seeds,days,offset,northWins:rows.filter(r=>r.winner==='north').length,southWins:rows.filter(r=>r.winner==='south').length,
  unresolved:rows.filter(r=>!r.winner).length,medianFinishedDay:median(rows.filter(r=>r.winner).map(r=>r.day)),
  medianCaptures:median(rows.map(r=>r.captures)),medianBattles:median(rows.map(r=>r.battles)),medianRecaptures:median(rows.map(r=>r.recaptures)),
  medianLocalOffers:Number(median(rows.map(r=>r.offers)).toFixed(2))},null,2));
