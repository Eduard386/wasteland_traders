import test from 'node:test';
import assert from 'node:assert/strict';
import { createWorldGraph } from '../src/lib/graph.ts';
import { GOODS } from '../src/lib/types.ts';
import { NEWS_SPEECH_BANK, NEWS_VOICES } from '../src/lib/newsSpeechBank.ts';
import { newsSpeech } from '../src/lib/newsSpeech.ts';
import { notebookItems } from '../src/lib/notebook.ts';
import { notebookTimeline } from '../src/lib/notebookTimeline.ts';
import { dueReception } from '../src/lib/receptionAudio.ts';
import { frontierDelay, frontierEffect } from '../src/lib/frontierAudio.ts';
import { initialWar, isFront } from '../src/lib/war.ts';

test('the four speakers rotate in receipt order, and each caravan has complete sentence clips in a single voice',()=>{
  const graph=createWorldGraph(), world={...graph,tick:2}, road=graph.roads[0];
  const reports=Object.keys(GOODS).map((good,i)=>({id:'news-'+i,day:2,kind:'caravan',...road,good}));
  const notes=notebookItems(world,reports.map(report=>({day:2,kind:'radio',report,detail:''})));
  assert.equal(new Set(notes.slice(0,4).map(n=>n.speech.voice)).size,4);
  for(const [i,n] of notes.entries()){
    assert.deepEqual(n.speech.parts,[`from-${road.from}`,`to-${road.to}`,`cargo-${reports[i].good}`]);
    assert.ok(n.speech.parts.every(k=>NEWS_SPEECH_BANK[n.speech.voice][k]?.[1]>0));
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

test('frontier-only first gunfire is promptly scheduled; explosions are rare and captures relocate the frontier',()=>{
  assert.equal(frontierDelay(true,0),3500);
  assert.equal(frontierDelay(true,1),7000);
  assert.equal(frontierDelay(false,0),10000);
  assert.equal(frontierDelay(false,1),25000);
  assert.equal(frontierEffect(true,.99),'frontier-gunfire');
  const choices=Array.from({length:100},(_,i)=>frontierEffect(false,i/100));
  assert.equal(choices.filter(x=>x==='frontier-explosion').length,6);
  const graph=createWorldGraph();
  const world={...graph,seed:7,war:initialWar({...graph,seed:7})};
  assert.ok(graph.cities.some(c=>isFront(world,c.id)));
  assert.ok(graph.cities.some(c=>!isFront(world,c.id)));
  const peace={...world,war:{...world.war,owners:Object.fromEntries(graph.cities.map(c=>[c.id,'north']))}};
  assert.ok(graph.cities.every(c=>!isFront(peace,c.id)));
});
