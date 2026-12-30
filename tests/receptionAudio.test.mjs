import test from 'node:test';
import assert from 'node:assert/strict';
import { createWorldGraph } from '../src/lib/graph.ts';
import { GOODS } from '../src/lib/types.ts';
import { NEWS_SPEECH_BANK, NEWS_VOICES } from '../src/lib/newsSpeechBank.ts';
import { newsSpeech, newsSpeechDuration, SPEECH_GAP, REPLY_GAP } from '../src/lib/newsSpeech.ts';
import { notebookItems } from '../src/lib/notebook.ts';
import { notebookTimeline } from '../src/lib/notebookTimeline.ts';
import { dueReception } from '../src/lib/receptionAudio.ts';
import { settlementDelay, settlementScene, soundSceneDuration } from '../src/lib/settlementSound.ts';
import { SETTLEMENT_AUDIO_BANK } from '../src/lib/settlementAudioBank.ts';
import { NEWS_REPLY_BANK } from '../src/lib/newsReplyBank.ts';
import { initialWar, isFront } from '../src/lib/war.ts';

test('four lead speakers rotate in receipt order, and each caravan has complete origin, destination and cargo sentences in a single voice',()=>{
  const graph=createWorldGraph(), world={...graph,tick:2}, road=graph.roads[0];
  const reports=Object.keys(GOODS).map((good,i)=>({id:'news-'+i,day:2,kind:'caravan',...road,good}));
  const notes=notebookItems(world,reports.map(report=>({day:2,kind:'radio',report,detail:''})));
  assert.equal(new Set(notes.slice(0,4).map(n=>n.speech.voice)).size,4);
  for(const [i,n] of notes.entries()){
    assert.deepEqual(n.speech.parts,[`origin-${road.from}`,`destination-${road.to}`,`cargo-${reports[i].good}`]);
    assert.ok(n.speech.parts.every(k=>NEWS_SPEECH_BANK[n.speech.voice][k]?.[1]>0));
    assert.equal(n.speech.reply,undefined);
    assert.equal(newsSpeechDuration(n.speech),n.speech.parts.reduce((total,key)=>total+NEWS_SPEECH_BANK[n.speech.voice][key][1],0)+SPEECH_GAP*2);
  }
});

test('all actual directed roads, cargo types and city conditions have intelligible sentence assets',()=>{
  const graph=createWorldGraph();
  let index=0;
  function check(report){
    for(let n=0;n<NEWS_VOICES.length;n++){
      const s=newsSpeech({day:1,id:'report-'+index++,...report},n);
      assert.ok(s, JSON.stringify(report));
      assert.ok(s.parts.every(k=>NEWS_SPEECH_BANK[s.voice][k]?.[1]>0));
      if(report.kind==='caravan')assert.equal(s.reply,undefined);
      else {
        assert.notEqual(s.reply.voice,s.voice);
        assert.ok(NEWS_REPLY_BANK[s.reply.voice][s.reply.part]?.[1]>0);
      }
    }
  }
  for(const {from,to} of graph.roads)for(const good of Object.keys(GOODS)){
    check({kind:'caravan',from,to,good});check({kind:'caravan',from:to,to:from,good});
  }
  for(const city of graph.cities){
    for(const good of Object.keys(GOODS)){
      for(const condition of ['scarce','abundant','normal'])check({kind:'market',cityId:city.id,good,condition,previous:'scarce'});
      check({kind:'market',cityId:city.id,good,condition:'normal',previous:'abundant'});
      for(const change of ['started','ended'])check({kind:'breakdown',change,cityId:city.id,good});
    }
    for(const kind of ['drought','harvest','epidemic','fire'])for(const change of ['started','ended']){
      check({kind,change,cityId:city.id,sourceCityId:'rust_town',goods:Object.keys(GOODS)});
    }
  }
});

test('a fresh radio recording triggers once; historical and stale cues never replay',()=>{
  const radio={key:'radio-one',kind:'radio',text:'Report'};
  const q=notebookTimeline([radio],0), seen=new Set();
  assert.deepEqual(dueReception(q,9999,seen),[]);
  assert.equal(dueReception(q,10070,seen).length,1);
  assert.deepEqual(dueReception(q,10100,seen),[]);
  assert.deepEqual(dueReception(q,15000,new Set()),[]);
  assert.deepEqual(dueReception(notebookTimeline([radio],-Infinity),15000,new Set()),[]);
});

test('ordinary reports have independently varied listeners and sentiment; radio does not',()=>{
  const base={day:3,cityId:'rust_town',good:'food',kind:'market'};
  const pairings=new Set(), lines=new Set();
  for(const [condition,mood] of [['scarce','bad'],['abundant','good'],['normal','neutral']]){
    for(let i=0;i<300;i++){
      const report={...base,id:'market-'+i,condition,previous:'abundant'};
      const speech=newsSpeech(report,i);
      assert.ok(speech.reply.part.startsWith(mood+'-'));
      assert.deepEqual(newsSpeech(report,i),speech);
      pairings.add(speech.voice+'-'+speech.reply.voice);
      lines.add(speech.reply.voice+'-'+speech.reply.part);
      const duration=speech.parts.reduce((n,k)=>n+NEWS_SPEECH_BANK[speech.voice][k][1],0)+
        SPEECH_GAP*(speech.parts.length-1)+REPLY_GAP+NEWS_REPLY_BANK[speech.reply.voice][speech.reply.part][1];
      assert.equal(newsSpeechDuration(speech),duration);
    }
  }
  assert.equal(pairings.size,12);
  assert.equal(lines.size,24);
  assert.equal(newsSpeech({kind:'bandits',id:'radio',day:3}),undefined);
});

test('settlement soundscape includes civilian life everywhere and combat only at a dynamically changing frontier',()=>{
  assert.equal(settlementDelay(true,true,0),3500);
  assert.equal(settlementDelay(true,true,1),7000);
  assert.equal(settlementDelay(false,false,0),8500);
  assert.equal(settlementDelay(false,false,1),22000);
  assert.equal(settlementScene(true,true,()=>.99).clip,'frontier-gunfire');
  let seed=451;
  const random=()=>((seed=Math.imul(seed,1664525)+1013904223|0)>>>0)/4294967296;
  const civilian=new Set(), front=new Set();
  for(const [isFrontier,heard] of [[false,civilian],[true,front]]){
    let previous;
    for(let i=0;i<5000;i++){
      const scene=settlementScene(isFrontier,false,random,previous);
      assert.notEqual(scene.clip,previous);
      assert.ok(SETTLEMENT_AUDIO_BANK[scene.clip]?.[1]>0);
      assert.ok(soundSceneDuration(scene)>0);
      assert.ok(Math.abs(scene.pan)<=1);
      if(scene.boots)assert.ok(isFrontier&&scene.clip.startsWith('command-'));
      heard.add(scene.clip);previous=scene.clip;
    }
  }
  for(const prefix of ['truck-','jeep-','cow-','sheep-','goat-','mosquito-','cough-','cry-']){
    assert.ok([...civilian].some(key=>key.startsWith(prefix)),prefix);
  }
  assert.ok([...civilian].every(k=>! /^(command|boots|frontier|shout)-/.test(k)));
  assert.equal(front.size,Object.keys(SETTLEMENT_AUDIO_BANK).length);
  const graph=createWorldGraph();
  const world={...graph,seed:7,war:initialWar({...graph,seed:7})};
  assert.ok(graph.cities.some(c=>isFront(world,c.id)));
  assert.ok(graph.cities.some(c=>!isFront(world,c.id)));
  const peace={...world,war:{...world.war,owners:Object.fromEntries(graph.cities.map(c=>[c.id,'north']))}};
  assert.ok(graph.cities.every(c=>!isFront(peace,c.id)));
});

test('droids and both vehicle speeds occur throughout the desert; animals and horns belong only to The Union; sirens belong only to House Vareth frontiers',async()=>{
  const {WORLD_CUE_BANK}=await import('../src/lib/worldCueBank.ts');
  assert.equal(Object.keys(WORLD_CUE_BANK).length,10);
  let seed=73;
  const rand=()=>((seed=Math.imul(seed,1664525)+1013904223|0)>>>0)/4294967296;
  for(const owner of ['north','south'])for(const frontier of [false,true]){
    const heard=new Set();let previous;
    for(let i=0;i<5000;i++){
      const scene=settlementScene(frontier,false,rand,previous,'rust_town',owner);
      previous=scene.clip;heard.add(scene.clip);
      assert.ok(soundSceneDuration(scene)>0);
    }
    for(const k of ['droid-a','droid-b','transport-heavy','transport-fast','mosquito-1','mosquito-2'])assert.ok(heard.has(k),k);
    for(const k of ['pack-beast-a','pack-beast-b'])assert.equal(heard.has(k),owner==='south',k);
    for(const k of ['frontier-horn-a','frontier-horn-b'])assert.equal(heard.has(k),frontier&&owner==='south',k);
    for(const k of ['frontier-siren-a','frontier-siren-b'])assert.equal(heard.has(k),frontier&&owner==='north',k);
    assert.ok([...heard].every(k=>!/^(truck|jeep|cow|sheep|goat)-/.test(k)));
  }
});

test('new speech assets preserve complete role-specific utterances and have measured natural sentence cadence',async()=>{
  const {readFile}=await import('node:fs/promises');
  const {RADIO_WAR_BANK}=await import('../src/lib/radioWarBank.ts');
  const {HOSPITALITY_BANK}=await import('../src/lib/hospitalityBank.ts');
  const original=JSON.parse(await readFile(new URL('../scripts/world-voice-script.json',import.meta.url),'utf8'));
  const additions=JSON.parse(await readFile(new URL('../scripts/character-voice-script.json',import.meta.url),'utf8')).accepted;
  const median=xs=>[...xs].sort((a,b)=>a-b)[Math.floor(xs.length/2)];
  const words=s=>s.trim().split(/\s+/).length;
  const radio=original.radio.map(row=>words(row.line)*60/RADIO_WAR_BANK[row.key][1]);
  assert.ok(median(radio)>=110&&median(radio)<=180,'radio pacing: '+median(radio));
  for(const voice of ['male2','female2']){
    const lines=additions.filter(row=>row.voice===voice&&!row.key.startsWith('reply-')&&!row.key.startsWith('hospitality-'));
    assert.equal(lines.length,93);
    assert.equal(Object.keys(NEWS_SPEECH_BANK[voice]).length,lines.length);
    const speeds=lines.map(row=>words(row.line)*60/NEWS_SPEECH_BANK[voice][row.key][1]);
    assert.ok(median(speeds)>=110&&median(speeds)<=180,voice+' pacing: '+median(speeds));
  }
  const hospitality=original.hospitality.flatMap(group=>group.rows).map(row=>words(row.line)*60/HOSPITALITY_BANK[row.key][1]);
  assert.ok(median(hospitality)>=105&&median(hospitality)<=180);
  assert.ok(SPEECH_GAP<=.2&&REPLY_GAP<=.45);
});
