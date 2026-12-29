// No-player world simulation: measure observation coverage, not UI omniscience.
import { createWorldGraph } from '../src/lib/graph.ts';
import { initializeEvents, advanceWorld } from '../src/lib/worldEvents.ts';
import { unreadReports } from '../src/lib/intelligence.ts';

const seeds=Number(process.argv[2] ?? 50), days=Number(process.argv[3] ?? 60);
if (![seeds,days].every(n=>Number.isSafeInteger(n)&&n>0)) throw new Error('Expected positive seeds and days');
const {cities,roads}=createWorldGraph();
const cityId=cities[0].id;
let departures=0, sightings=0, localDepartures=0, finalDepartures=0, localFinalDepartures=0, localSightings=0, patrols=0, patrolDays=0;
for(let seed=0;seed<seeds;seed++){
  let w=initializeEvents({seed,tick:0,cities,roads,cityStates:{}},cityId);
  for(let day=0;day<days;day++){
    const legs=w.caravans.filter(c=>c.leg?.departedAt===w.tick);
    const signals=w.radioReports.filter(r=>r.kind==='caravan'&&r.day===w.tick);
    departures+=legs.length;
    const finalLegs=legs.filter(c=>c.leg.to===c.destination);
    finalDepartures+=finalLegs.length;
    localFinalDepartures+=finalLegs.filter(c=>c.cityId===cityId||c.leg.to===cityId).length;
    sightings+=signals.length;
    localDepartures+=legs.filter(c=>c.cityId===cityId||c.leg.to===cityId).length;
    localSightings+=unreadReports(w,{cityId,inv:{},reports:[]}).filter(r=>r.kind==='caravan'&&r.day===w.tick).length;
    patrols+=w.events.filter(e=>e.kind==='patrol'&&e.startsAt===w.tick).length;
    patrolDays+=w.events.filter(e=>e.kind==='patrol'&&e.startsAt<=w.tick&&w.tick<e.endsAt).length;
    w=advanceWorld(w);
  }
}
console.log(JSON.stringify({seeds,days,departures,finalDepartures,sightings,localDepartures,localFinalDepartures,localSightings,patrols,patrolDays},null,2));
