import {FACTION_RENEWAL_BANK} from '../src/lib/factionRenewalBank.ts';
import {CULTURE_DIALOGUE_BANK} from '../src/lib/cultureDialogueBank.ts';
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {existsSync,statSync} from 'node:fs';
import {newGame} from '../src/lib/playerRules.ts';
import {dailyDemand,GOOD_IDS,withStock} from '../src/lib/markets.ts';
import {advanceFactionEconomy,factionFreightPriority,factionPolicy,FACTION_POLICY} from '../src/lib/factionEconomy.ts';
import {FACTION_AUDIO_BANK} from '../src/lib/factionAudioBank.ts';
import {chooseFactionDialogue,CIVIL_DIALOGUES,factionSoundContext,localStanding,standingDialogue} from '../src/lib/factionSound.ts';
import {isFront,relation} from '../src/lib/war.ts';
const fresh=()=>newGame(123);
const find=(w,faction)=>w.cities.find(c=>w.war.owners[c.id]===faction&&isFront(w,c.id)).id;

test('distinct economically bounded faction policies follow live ownership on capture',()=>{
  const {world}=fresh(),id=find(world,'north');
  assert.equal(factionPolicy(world,id),FACTION_POLICY.north);
  const conquered={...world,war:{...world.war,owners:{...world.war.owners,[id]:'south'}}};
  assert.equal(factionPolicy(conquered,id),FACTION_POLICY.south);
  assert.ok(FACTION_POLICY.north.escortRiskScale<FACTION_POLICY.south.escortRiskScale);
  assert.ok(FACTION_POLICY.north.routeRiskScale>FACTION_POLICY.south.routeRiskScale);
  assert.equal(FACTION_POLICY.south.reserveDays,FACTION_POLICY.north.reserveDays); // preserve common subsistence buffer
  assert.ok(Math.max(...FACTION_POLICY.north.contractMultipliers)-Math.min(...FACTION_POLICY.north.contractMultipliers)<Math.max(...FACTION_POLICY.south.contractMultipliers)-Math.min(...FACTION_POLICY.south.contractMultipliers));
  assert.ok(factionFreightPriority(world,id,'ammo')>factionFreightPriority(world,id,'food'));
});
test('requisition and emergency expenses are real, bounded, local and do not deplete subsistence reserves',()=>{
  let {world}=fresh();
  const south=find(world,'south');
  world={...world,tick:3,events:[],cityStates:Object.fromEntries(Object.entries(world.cityStates).map(([id,s])=>[id,withStock(s,Object.fromEntries(GOOD_IDS.map(g=>[g,16])))]))};
  const regular=advanceFactionEconomy(world);
  assert.equal(regular.factionExpenses.length,1);assert.equal(regular.factionExpenses[0].faction,'north');
  const crisis={...world,events:[{kind:'drought',id:'drought',cityId:south,startsAt:1,endsAt:6}]};
  const emergency=advanceFactionEconomy(crisis);
  assert.equal(emergency.factionExpenses.length,2);
  assert.equal(emergency.factionExpenses.find(e=>e.faction==='south').cityId,south);
  for(const [id,s] of Object.entries(crisis.cityStates))for(const g of GOOD_IDS){
    const expenses=emergency.factionExpenses.filter(e=>e.cityId===id&&e.good===g).reduce((n,e)=>n+e.quantity,0);
    assert.equal(emergency.cityStates[id].stock[g],s.stock[g]-expenses);
    if(expenses)assert.ok(emergency.cityStates[id].stock[g]>=3*dailyDemand(id,g));
  }
  const off=advanceFactionEconomy({...crisis,tick:4});assert.deepEqual(off.factionExpenses,[]);
  const empty={...crisis,cityStates:Object.fromEntries(Object.entries(crisis.cityStates).map(([id,s])=>[id,withStock(s,Object.fromEntries(GOOD_IDS.map(g=>[g,0])))]))};
  assert.equal(advanceFactionEconomy(empty).factionExpenses.length,0);
  assert.ok(factionFreightPriority(crisis,south,'medicine')>factionFreightPriority(world,south,'medicine'));
});
test('five attitude levels preserve jurisdiction thresholds with restrained greetings',()=>{
  const {world,player}=fresh();
  const id=find(world,'north');
  for(const [score,state] of [[-30,'hostile'],[-29,'suspect'],[-10,'suspect'],[-9,'neutral'],[0,'neutral'],[10,'friendly'],[29,'friendly'],[30,'trusted']]){
    const local={...player,cityId:id,reputation:{north:score,south:0}};
    const ctx=factionSoundContext(world,local);
    assert.equal(localStanding(score),state); assert.equal(ctx.standing,state);
    assert.equal(relation(local,'north'),score<=-30?'hostile':score>=30?'trusted':'neutral');
    assert.equal(standingDialogue(ctx).clips[0],state==='hostile'?'n-hostile':state==='trusted'?'vareth-trusted':'vareth-neutral');
    assert.ok(FACTION_AUDIO_BANK[standingDialogue(ctx).clips[0]]||FACTION_RENEWAL_BANK[standingDialogue(ctx).clips[0]]);
  }
});
test('occupation uses both former residents and current ruler, then fades naturally; recapture updates memory',()=>{
  const {world,player}=fresh(),id=find(world,'north'),local={...player,cityId:id};
  const capture={cityId:id,day:4,from:'north',to:'south'};
  const occupied={...world,tick:5,war:{...world.war,owners:{...world.war.owners,[id]:'south'},captures:[capture]}};
  const ctx=factionSoundContext(occupied,local);
  assert.deepEqual(ctx.occupation,{from:'north',to:'south',day:4});
  const event=chooseFactionDialogue(ctx,new Set(),[],()=>0);
  assert.deepEqual(event.clips,['union-capture','n-occupation']);
  assert.equal(factionSoundContext({...occupied,tick:11},local).occupation,undefined);
  const retaken={...occupied,tick:9,war:{...occupied.war,owners:{...occupied.war.owners,[id]:'north'},captures:[capture,{cityId:id,day:9,from:'south',to:'north'}]}};
  assert.deepEqual(chooseFactionDialogue(factionSoundContext(retaken,local),new Set(),[],()=>0).clips,['vareth-capture','s-occupation']);
});
test('local dialogue requires actual published/received events, does not leak remote losses or fabricate deliveries',()=>{
  const {world,player}=fresh(),id=find(world,'south');
  const {from,to}=world.roads.find(r=>r.from===id||r.to===id);
  const loss={kind:'freight_loss',id:'local-loss',from,to,good:'fuel',day:2,availableAt:2};
  const remote=world.roads.find(r=>r.from!==id&&r.to!==id);
  const local={...player,cityId:id,reports:[]};
  const w={...world,tick:2,events:[],radioReports:[loss],deliveries:[],factionExpenses:[]};
  assert.equal(factionSoundContext(w,local).events.some(e=>e.id===loss.id),false);
  assert.equal(factionSoundContext(w,{...local,reports:[{...loss,...remote,id:'remote'}]}).events.some(e=>e.id==='remote'),false);
  const heard=factionSoundContext(w,{...local,reports:[loss]});
  assert.deepEqual(heard.events.find(e=>e.id===loss.id).clips,['s-loss','n-loss-b']);
  assert.equal(factionSoundContext(w,local).events.some(e=>e.id.startsWith('relief')),false);
  const relief=factionSoundContext({...w,deliveries:[{cityId:id,caravanId:'c',good:'medicine',quantity:3}]},local);
  assert.deepEqual(relief.events.find(e=>e.id.startsWith('relief')).clips,['s-relief','s-relief-b']);
  // Previously heard events aren't repeated; normal disagreement still rotates.
  const used=new Set(relief.events.map(e=>e.id));
  const one=chooseFactionDialogue(relief,used,[],()=>.8);
  const two=chooseFactionDialogue(relief,used,[one.id],()=>.8);
  assert.notEqual(one.id,two.id);
});
test('recorded complete phrases cover all dialogue variants with distinct voice reels and readable assets',()=>{
  const base=new URL('../public/assets/ambience/',import.meta.url);
  assert.equal(Object.keys(FACTION_AUDIO_BANK).length,48);
  const reels=new Set();
  for(const [file,offset,duration] of Object.values(FACTION_AUDIO_BANK)){
    assert.ok(offset>=0&&duration>1&&duration<8);
    reels.add(file);
    assert.ok(statSync(new URL('faction-'+file+'.mp3',base)).size>10000);
  }
  assert.equal(reels.size,4);
  for(const faction of ['north','south']){
    assert.ok(existsSync(new URL('faction-'+faction+'-bed.mp3',base)));
    for(const dialogue of CIVIL_DIALOGUES[faction])for(const clip of dialogue.clips)assert.ok(FACTION_AUDIO_BANK[clip]||CULTURE_DIALOGUE_BANK[clip]||FACTION_RENEWAL_BANK[clip],clip);
  }
});

test('House patrol ambience is bounded to House Vareth towns and never fakes combat away from the front',async()=>{
  const {housePatrolScene}=await import('../src/lib/settlementSound.ts');
  assert.equal(housePatrolScene('south',true,false,()=>0),undefined);
  assert.equal(housePatrolScene('north',true,true,()=>0),undefined);
  assert.equal(housePatrolScene('north',false,false,()=>.5),undefined);
  for(let seed=0;seed<100;seed++){
    let n=seed;const random=()=>((n=n*1664525+1013904223>>>0)/4294967296);
    const scene=housePatrolScene('north',true,false,random);
    if(scene){
      assert.match(scene.clip,/^(boots-|command-\d+-(?:move|keep-moving)$)/);
      assert.ok(scene.volume<=.30);
    }
  }
  assert.ok(housePatrolScene('north',true,false,()=>.5));
});

test('standing, civilian and capture scenes never identify the factions by obsolete names',()=>{
  const forbidden=new Set(['n-order-a','n-suspect','n-occupation-order','s-free-a','s-medic-a','s-suspect','s-liberate','s-loss-b','culture-north-standard-a','n-friend','s-friend','n-friendly','s-friendly','n-trusted','s-trusted']);
  const {world,player}=fresh();
  for(const faction of ['north','south']){
    for(const dialogue of CIVIL_DIALOGUES[faction])assert.ok(dialogue.clips.every(clip=>!forbidden.has(clip)));
    const cityId=find(world,faction);
    for(const score of [-35,-15,0,15,35]){
      const ctx=factionSoundContext(world,{...player,cityId,reputation:{[faction]:score}});
      assert.ok(standingDialogue(ctx).clips.every(clip=>!forbidden.has(clip)));
      for(const dialogue of ctx.events)assert.ok(dialogue.clips.every(clip=>!forbidden.has(clip)));
    }
  }
});

test('new complete civic statements ship as a single decoded reel with distinct, bounded clip intervals',()=>{
  assert.equal(Object.keys(FACTION_RENEWAL_BANK).length,15);
  const ranges=Object.values(FACTION_RENEWAL_BANK).sort((a,b)=>a[1]-b[1]);
  for(let i=0;i<ranges.length;i++){
    const [file,start,duration]=ranges[i];
    assert.equal(file,'faction-renewal');
    assert.ok(start>=0&&duration>.5&&duration<10);
    if(i)assert.ok(start>=ranges[i-1][1]+ranges[i-1][2]);
    assert.ok(statSync(new URL('../public/assets/ambience/'+file+'.mp3',import.meta.url)).size>10000);
  }
  assert.ok(CIVIL_DIALOGUES.north.some(d=>d.clips.includes('vareth-contract-a')&&d.clips.includes('vareth-contract-b')));
  assert.ok(CIVIL_DIALOGUES.south.some(d=>d.clips.includes('union-oath-a')&&d.clips.includes('union-oath-b')));
});

test('hospitality is a remembered visit event of The Union, never a free inventory transfer or a hostile greeting',async()=>{
  const {HOSPITALITY_BANK}=await import('../src/lib/hospitalityBank.ts');
  assert.equal(Object.keys(HOSPITALITY_BANK).length,8);
  assert.ok(statSync(new URL('../public/assets/ambience/union-hospitality.mp3',import.meta.url)).size>10000);
  const {world,player}=fresh(),cityId=find(world,'south');
  const local={...player,cityId,reputation:{north:0,south:0},legacy:{...player.legacy,towns:{...player.legacy.towns,[cityId]:{visits:2,firstDay:1,lastDay:3,knownResidents:[],absentResidents:[]}}}};
  const visit=factionSoundContext({...world,tick:3},local),welcome=visit.events.find(e=>e.id.startsWith('hospitality:'));
  assert.ok(welcome&&welcome.clips.every(key=>HOSPITALITY_BANK[key]));
  assert.equal(chooseFactionDialogue(visit,new Set(),[],()=>0).id,welcome.id);
  assert.ok(!chooseFactionDialogue(visit,new Set([welcome.id]),[],()=>0).id.startsWith('hospitality:'));
  assert.equal(factionSoundContext({...world,tick:4},local).events.find(e=>e.id.startsWith('hospitality:')).id,welcome.id);
  const next={...local,legacy:{...local.legacy,towns:{...local.legacy.towns,[cityId]:{...local.legacy.towns[cityId],visits:3}}}};
  assert.notEqual(factionSoundContext({...world,tick:5},next).events.find(e=>e.id.startsWith('hospitality:')).id,welcome.id);
  assert.ok(!factionSoundContext(world,{...local,reputation:{south:-45}}).events.some(e=>e.id.startsWith('hospitality:')));
  const captured={...world,war:{...world.war,owners:{...world.war.owners,[cityId]:'north'}}};
  assert.ok(!factionSoundContext(captured,local).events.some(e=>e.id.startsWith('hospitality:')));
});
