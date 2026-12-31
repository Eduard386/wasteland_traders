import test from 'node:test';
import assert from 'node:assert/strict';
import {existsSync,readdirSync} from 'node:fs';
import {CITY_SCENE_IDS,cityScenePath,cargoSpritePath} from '../src/lib/cityScene.ts';
import {GOOD_IDS} from '../src/lib/markets.ts';
import {SETTLEMENTS,ambienceScene} from '../src/lib/ambience.ts';
import {NEWS_CLIPS} from '../src/lib/newsSpeechBank.ts';
import {RADIO_CLIPS} from '../src/lib/radioVoiceBank.ts';
import {TRADE_VOICE_BANK} from '../src/lib/tradeVoiceBank.ts';
import {CULTURE_DIALOGUE_BANK} from '../src/lib/cultureDialogueBank.ts';
import {FACTION_RENEWAL_BANK} from '../src/lib/factionRenewalBank.ts';
import {FACTION_AUDIO_BANK} from '../src/lib/factionAudioBank.ts';
import {RESIDENT_AUDIO_BANK} from '../src/lib/residentAudioBank.ts';
import {CIVIL_DIALOGUES} from '../src/lib/factionSound.ts';
import {SETTLEMENT_AUDIO_BANK} from '../src/lib/settlementAudioBank.ts';
import {WORLD_CUE_BANK} from '../src/lib/worldCueBank.ts';
const root=new URL('../public/assets/',import.meta.url);
const path=(f)=>new URL(f,root);
const full=existsSync(path('ambience/wind.mp3'));
test('the full distribution contains precisely the assets used by the active game', {skip:!full},()=>{
  const assets=new Set(['fonts/caveat-latin-regular.woff','fonts/Caveat-OFL.txt',
    'city-scenes/vardesh/bound-notebook.webp','city-scenes/vardesh/rug-crosswise.webp',
    'ambience/fire.mp3','ambience/bazaar-bed.mp3','ambience/settlement-soundscape.mp3','ambience/desert-world-cues.mp3','ambience/union-hospitality.mp3',
    'barter/item-select.mp3','notebook/v4-radio-receiver.mp3',
    ...['map-eraser','map-pencil','page-turn','pencil-writing','radio-arrival'].map(f=>'notebook/'+f+'.mp3'),
    ...['ambush-guarded','ambush-robbed'].map(f=>'encounters/'+f+'.mp3'),
    ...['accepted','delivered'].map(f=>'contracts/'+f+'.mp3'),
    ...['engine-start','engine-stop'].map(f=>'travel/'+f+'.mp3'),
    ...['drink-water','eat-ration'].map(f=>'survival/'+f+'.mp3'),
    ...['clinic','fire','north','south','relief','workshop'].map(f=>'keepsakes/'+f+'.webp'),
    ...Array.from({length:6},(_,i)=>'bazaar/deal-'+i+'.mp3'),
  ]);
  for(const city of CITY_SCENE_IDS)assets.add(cityScenePath(city));
  for(const good of GOOD_IDS){
    assets.add('goods/cards/'+(good==='scrap'?'spare-parts':good)+'.webp');
    for(let variant=0;variant<3;variant++)assets.add(cargoSpritePath({good,variant}));
  }
  for(const city of Object.keys(SETTLEMENTS))for(const layer of ambienceScene({tick:0,events:[]},city,true).layers)assets.add('ambience/'+layer.track+'.mp3');
  for(const range of [...Object.values(NEWS_CLIPS),...Object.values(RADIO_CLIPS),...Object.values(TRADE_VOICE_BANK).flatMap(Object.values)])assets.add(range[0]);
  for(const range of [...Object.values(CULTURE_DIALOGUE_BANK),...Object.values(FACTION_RENEWAL_BANK),...Object.values(RESIDENT_AUDIO_BANK)])assets.add('ambience/'+range[0]+'.mp3');
  for(const range of Object.values(FACTION_AUDIO_BANK))assets.add('ambience/faction-'+range[0]+'.mp3');
  const actual=readdirSync(root,{recursive:true,withFileTypes:true}).filter(e=>e.isFile()).map(e=>new URL(e.name,'file://'+e.parentPath+'/').pathname.slice(root.pathname.length));
  assert.deepEqual(actual.sort(),[...assets].sort());
});
test('civilian dialogue and sound banks contain no unreachable combat or frontier cues',()=>{
  const used=new Set(Object.values(CIVIL_DIALOGUES).flatMap(dialogues=>dialogues.flatMap(d=>d.clips)));
  const indexed={...CULTURE_DIALOGUE_BANK,...FACTION_AUDIO_BANK,...FACTION_RENEWAL_BANK};
  assert.deepEqual([...used].sort(),Object.keys(indexed).sort());
  assert.ok(Object.keys(SETTLEMENT_AUDIO_BANK).every(k=>/^(cough|mosquito|cry)-/.test(k)));
  assert.ok(Object.keys(WORLD_CUE_BANK).every(k=>/^(droid|transport|pack-beast)-/.test(k)));
  assert.ok(Object.keys(RESIDENT_AUDIO_BANK).every(k=>k.endsWith('-thanks')));
  assert.ok(Object.values(NEWS_CLIPS).every(c=>!/(v2-radio|v3-dust)/.test(c[0])));
});
