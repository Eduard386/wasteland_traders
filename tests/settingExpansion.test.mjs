import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFileSync,statSync} from 'node:fs';
import {newGame} from '../src/lib/playerRules.ts';
import {FACTION_CULTURES,localFactionCulture} from '../src/lib/factionCulture.ts';
import {expandedSettlement,EXPANDED_SETTLEMENTS} from '../src/lib/settlementSetting.ts';
import {receiveNotebook} from '../src/lib/notebookReception.ts';
import {SETTLEMENTS,ambienceScene} from '../src/lib/ambience.ts';
import {settlementScene} from '../src/lib/settlementSound.ts';
import {CIVIL_DIALOGUES,factionSoundContext} from '../src/lib/factionSound.ts';
import {CULTURE_DIALOGUE_BANK} from '../src/lib/cultureDialogueBank.ts';
import {advanceWorld} from '../src/lib/worldEvents.ts';
import {tideState, tideDispatchNotice} from '../src/lib/pilotWorld.ts';

test('four original settlement references are full-size development art, not a new game screen',()=>{
  for(const name of ['benton','wells','cottonwood','hawthorne']){
    const image=readFileSync(new URL('../art/settlements/'+name+'.webp',import.meta.url));
    assert.equal(image.toString('ascii',8,12),'WEBP');assert.ok(image.length>100000);
  }
  const app=readFileSync(new URL('../src/App.tsx',import.meta.url),'utf8');
  assert.doesNotMatch(app,/art\/settlements|SettlementView/);
});
test('all remaining settlements have coherent local ambience and observations, without old Earth livestock/vehicles',()=>{
  const {world:initial,player}=newGame(17);
  const world={...initial,tick:Array.from({length:10},(_,i)=>i).find(tick=>tideState({...initial,tick}).phase==='ordinary')};
  for(const [cityId,profile] of Object.entries(EXPANDED_SETTLEMENTS)){
    assert.equal(SETTLEMENTS[cityId].landmark,profile.landmark);
    assert.equal(ambienceScene({...world,events:[]},cityId,true).track,profile.track);
    assert.ok(statSync(new URL('../public/assets/ambience/'+profile.track+'.mp3',import.meta.url)).size>100000);
    const local=receiveNotebook(world,{...player,cityId,journal:[]});
    assert.equal(local.journal.filter(e=>e.detail===profile.observation).length,1);
    assert.deepEqual(receiveNotebook(world,local).journal,local.journal);
    assert.ok(!local.journal.some(e=>e.detail===expandedSettlement(cityId==='ash_depot'?'dusty_oasis':'ash_depot')?.observation));
    for(let i=0;i<20;i++)assert.doesNotMatch(settlementScene(false,false,()=>i/20,undefined,cityId).clip,/^(truck|jeep|cow|sheep|goat|mosquito)-/);
  }
});
test('political customs follow the actual new owner; receive once, never expose remote faction state',()=>{
  const {world:initial,player}=newGame(17);
  const world={...initial,tick:Array.from({length:10},(_,i)=>i).find(tick=>tideState({...initial,tick}).phase==='ordinary')};
  const id='marlow',local={...player,cityId:id,journal:[]};
  const first=receiveNotebook(world,local);
  assert.ok(first.journal.some(e=>e.detail===expandedSettlement(id).observation));
  const nextDay=Array.from({length:10},(_,i)=>world.tick+1+i).find(tick=>tideState({...world,tick}).phase==='ordinary');
  const north=receiveNotebook({...world,tick:nextDay},first),observation=FACTION_CULTURES.north.observation;
  assert.ok(north.journal.some(e=>e.detail===observation));
  assert.equal(north.journal.filter(e=>e.detail===FACTION_CULTURES.south.observation).length,0);
  const occupied={...world,tick:nextDay+1,war:{...world.war,owners:{...world.war.owners,[id]:'south'}}};
  assert.equal(localFactionCulture(occupied,id),FACTION_CULTURES.south);
  const south=receiveNotebook(occupied,north);
  assert.equal(south.journal.filter(e=>e.detail===FACTION_CULTURES.south.observation).length,1);
  assert.equal(receiveNotebook(occupied,south).journal.filter(e=>e.detail===FACTION_CULTURES.south.observation).length,1);
  assert.equal(factionSoundContext(occupied,south).faction,'south');
});
test('new culture conversations contain complete slices and only occur for the appropriate faction',()=>{
  assert.equal(Object.keys(CULTURE_DIALOGUE_BANK).length,9);
  for(const [file,start,duration] of Object.values(CULTURE_DIALOGUE_BANK)){
    assert.ok(start>=0&&duration>=3&&duration<11);
    assert.ok(statSync(new URL('../public/assets/ambience/'+file+'.mp3',import.meta.url)).size>100000);
  }
  for(const faction of ['north','south']){
    const clips=CIVIL_DIALOGUES[faction].flatMap(d=>d.clips).filter(id=>id.startsWith('culture-'));
    assert.ok(clips.length>=2);
    assert.ok(clips.every(id=>id.startsWith('culture-'+faction+'-')&&CULTURE_DIALOGUE_BANK[id]));
  }
});
test('production switch permits a matched-seed comparison through the real advanceWorld path',()=>{
  let different=false;
  for(let seed=0;seed<14;seed++){
    const {world}=newGame(seed,false);
    let on=world,off=structuredClone(world);
    for(let day=0;day<15;day++){
      on=advanceWorld(on);off=advanceWorld(off,{hollowTide:false});
      if(tideState(on).phase==='active'&&on.cityStates.rust_town.stock.scrap<off.cityStates.rust_town.stock.scrap)different=true;
    }
  }
  assert.ok(different);
});

test('a Tide dispatch warning is local, dated, politically bounded and not silently duplicated',()=>{
  const {world,player}=newGame(17);
  const source='rust_town',neighbor='metal_hill';
  const tick=Array.from({length:10},(_,i)=>i).find(tick=>tideState({...world,tick}).phase==='warning');
  const current={...world,tick};
  const notice=tideDispatchNotice(current,neighbor);
  assert.ok(notice?.detail.includes('Vardesh')&&notice.detail.includes('tomorrow'));
  const local={...player,cityId:neighbor,journal:[{day:tick-1,cityId:neighbor,kind:'memory',title:'',detail:expandedSettlement(neighbor).observation}]};
  const firstVisit=receiveNotebook(current,{...local,journal:[]});
  assert.ok(firstVisit.journal.some(e=>e.detail===notice.detail));
  assert.ok(!firstVisit.journal.some(e=>e.detail===expandedSettlement(neighbor).observation));
  const once=receiveNotebook(current,local);
  assert.equal(once.journal.filter(e=>e.detail===notice.detail).length,1);
  assert.deepEqual(receiveNotebook(current,once),once);
  const captured={...current,war:{...world.war,owners:{...world.war.owners,[source]:'south'}}};
  assert.ok(!tideDispatchNotice(captured,neighbor)?.detail.includes('Vardesh'));
  assert.equal(tideDispatchNotice(current,'garrison'),undefined);
  assert.equal(tideDispatchNotice({...current,tick:tick+3},neighbor),undefined);
});
