import test from 'node:test';
import assert from 'node:assert/strict';
import {airwaves} from '../src/lib/airwaves.ts';
import {newGame} from '../src/lib/playerRules.ts';
import {fit} from '../src/lib/workshop.ts';
import {travelFuelCost,resolveTrip} from '../src/lib/travel.ts';
import {REGION_IDS,roadInRegion} from '../src/lib/regions.ts';

test('flight, forecast, road and caravan recordings share one staggered channel without market speech',()=>{
 const {world,player}=newGame(3);
 const items=[{key:'storm',kind:'radio',text:'storm'},{key:'cargo',kind:'text',speech:{parts:['destination-metal_hill','cargo-fuel']}},{key:'rumor',kind:'text',speech:{parts:['city-metal_hill']}}];
 const q=airwaves(world,player,items,500);
 assert.deepEqual(q.map(x=>x.startsAt),[500,10500,20500,30500]);
 assert.ok(q.every(x=>x.kind==='radio'));
 assert.equal(q.at(-1).text,'convoy/destination-metal_hill/cargo-fuel');
});
test('workshop charges once and the departure quote accounts for both storm and filters',()=>{
 const {world,player}=newGame(3);
 const road=world.roads.find(r=>r.from===player.cityId&&REGION_IDS.some(id=>roadInRegion(world,r,id)));
 const region=REGION_IDS.find(id=>roadInRegion(world,road,id));
 const w={...world,events:[{id:'dust',kind:'region',effect:'dust-storm',region,startsAt:0,endsAt:6}]};
 const p={...player,tank:road.length*2-1,mods:{tank:true},inv:{scrap:3,food:3,water:10,fuel:road.length*2-1}};
 assert.equal(travelFuelCost(road,w,p),road.length*2);
 assert.equal(resolveTrip(w,p,road.to),null);
 assert.equal(fit(p,'locker'),null);
 const next=fit(p,'filter');
 assert.equal(next.inv.scrap+next.inv.food,0);
 assert.equal(fit({...next,inv:p.inv},'filter'),null);
 assert.equal(travelFuelCost(road,w,next),p.inv.fuel);
 const result=resolveTrip(w,next,road.to);
 assert.equal(result.duration,road.length*2);
 assert.equal(result.player.tank,0);
});

test('outbound patrol and real convoy losses reach the pad before routine traffic',async()=>{
 const {notebookItems,notebookPages}=await import('../src/lib/notebook.ts');
 const {radioVoiceParts}=await import('../src/lib/radioVoice.ts');
 const {newsSpeech}=await import('../src/lib/newsSpeech.ts');
 const {world,player}=newGame(7);
 const page=notebookPages(world,player)[0];
 const items=notebookItems(world,page.entries,page.cityId);
 const patrol=world.events.find(e=>e.kind==='patrol');
 assert.equal(patrol.from,player.cityId);
 const loss={kind:'text',key:'lost',speech:newsSpeech({kind:'freight_loss',to:patrol.to,good:'fuel'})};
 const queue=airwaves(world,player,[...items,loss],0);
 assert.ok(radioVoiceParts(queue[0].text).includes('radio-destination-'+patrol.to));
 assert.equal(queue.find(n=>n.key==='lost').text,'convoy/city-'+patrol.to+'/loss-fuel');
 assert.ok(!airwaves({...world,tick:4},player,[loss],0).some(n=>n.key==='lost'));
});
