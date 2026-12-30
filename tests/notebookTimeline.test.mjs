import test from 'node:test';
import assert from 'node:assert/strict';
import { notebookTimeline, revealedNotes, markNotebookArrival, NEWS_INTERVAL_MS, LETTER_MS } from '../src/lib/notebookTimeline.ts';

const text = { key:'writing', kind:'text', text:'A, B. C!' };
const radio = { key:'broadcast', kind:'radio', text:'Patrol on the road.' };

test('each new page starts blank for ten seconds and then reveals one letter at a time', () => {
  const now = 100_000;
  const queue = notebookTimeline([text, radio], now);
  assert.deepEqual(revealedNotes(queue, now+NEWS_INTERVAL_MS-1), []);
  assert.deepEqual(revealedNotes(queue, now+NEWS_INTERVAL_MS), [{...text,text:'A'}]);
  assert.equal(revealedNotes(queue, now+NEWS_INTERVAL_MS+LETTER_MS)[0].text, 'A,');
  assert.equal(revealedNotes(queue, now+NEWS_INTERVAL_MS+2*LETTER_MS)[0].text, 'A,');
  assert.equal(queue[0].lettersAt[2]-queue[0].lettersAt[1],LETTER_MS+150);
  assert.equal(queue[0].lettersAt[5]-queue[0].lettersAt[4],LETTER_MS+280);
  assert.deepEqual(revealedNotes(queue, now+NEWS_INTERVAL_MS*2-1), [text]);
  assert.deepEqual(revealedNotes(queue, now+NEWS_INTERVAL_MS*2), [text,radio]);
});

test('long notes finish before the next message, and a radio track appears complete',()=>{
  const long={...text,text:'a'.repeat(330)};
  const queue=notebookTimeline([long,radio],0);
  assert.ok(queue[0].endsAt>20_000);
  assert.equal(queue[1].startsAt,queue[0].endsAt);
  assert.equal(revealedNotes(queue,queue[0].endsAt-1).length,1);
  assert.deepEqual(revealedNotes(queue,queue[1].startsAt),[long,radio]);
});

test('returning to a historical page uses the original clock and no duplicate queue',()=>{
  const arrivals=markNotebookArrival({0:100,1:200},3,[1,3],300);
  assert.deepEqual(arrivals,{1:200,3:300});
  const history=notebookTimeline([text,radio],arrivals[1]);
  assert.deepEqual(revealedNotes(history,30_000),[text,radio]);
  assert.deepEqual(notebookTimeline([text,radio],arrivals[1]),history);
  assert.deepEqual(revealedNotes(notebookTimeline([text],-Infinity),0),[text]);
});

test('bandits, patrols and freight losses remain radio; regional warnings are prioritized radio intercepts', async () => {
  const { notebookItems } = await import('../src/lib/notebook.ts');
  const { createWorldGraph } = await import('../src/lib/graph.ts');
  const graph=createWorldGraph();
  const {from,to}=graph.roads[0];
  const world={...graph,tick:3};
  const roads=[...['bandits','patrol'].flatMap(kind=>['started','ended'].map(change=>({kind,change,id:kind+change,from,to}))),...['started','ended'].map(change=>({kind:'region',region:'serev',effect:'dust-storm',change,id:'region'+change}))];
  const reports=[
    {kind:'market',id:'market',cityId:to,good:'food',condition:'scarce'},
    {kind:'caravan',id:'sighting',from,to,good:'medicine'},
    ...roads,{kind:'freight_loss',id:'loss',from,to,good:'water'},
    {kind:'drought',id:'drought',cityId:to,change:'started'},
  ].map(report=>({...report,day:3,availableAt:3}));
  const entries=reports.map(report=>({day:3,kind:'radio',cityId:from,report,detail:''}));
  const items=notebookItems(world,entries,from);
  assert.deepEqual(items.map(item=>item.kind),['radio','radio','text','text',...Array(5).fill('radio'),'text']);
  assert.deepEqual(items.slice(0,2).map(item=>item.key),['report:regionstarted','report:regionended']);
  assert.ok(items.slice(0,2).every(item=>item.regional===true));
  assert.deepEqual(items.slice(4,9).map(item=>item.key),[...roads.slice(0,4).map(report=>'report:'+report.id),'report:loss']);
});

test('bundled voice bank covers every road, direction, incident variant, good and late report date', async()=>{
  const { createWorldGraph } = await import('../src/lib/graph.ts');
  const { journalReportText } = await import('../src/lib/newsText.ts');
  const { radioVoiceParts, radioDayWords, RADIO_DATE_PHRASES } = await import('../src/lib/radioVoice.ts');
  const { RADIO_VOICE_BANK } = await import('../src/lib/radioVoiceBank.ts');
  const { RADIO_WAR_BANK } = await import('../src/lib/radioWarBank.ts');
  const bank = {...RADIO_VOICE_BANK,...RADIO_WAR_BANK};
  const { stat } = await import('node:fs/promises');
  const world={...createWorldGraph(),tick:9};
  for(const road of world.roads){
    for(const {from,to} of [road,{from:road.to,to:road.from}]){
      const variants=[
        ...['started','ended'].flatMap(change=>[
          {kind:'bandits',change},{kind:'patrol',change},{kind:'patrol',change,routine:true},
        ]),
        ...['water','food','fuel','ammo','scrap','medicine'].map(good=>({kind:'freight_loss',good})),
      ];
      for(const variant of variants){
        const report={...variant,id:'test',from,to,day:3,availableAt:3};
        for(const day of [3,9]){
          const message=journalReportText(world,report,day);
          const parts=radioVoiceParts(message);
          assert.ok(parts.length>=2,message);
          assert.ok(parts.every(part=>bank[part]?.[1]>0),message);
          if(day===9)assert.deepEqual(parts.slice(0,2),['Report from Day','four']);
        }
      }
    }
  }
  for(const phrase of RADIO_DATE_PHRASES)assert.ok(RADIO_VOICE_BANK[phrase]?.[1]>0,phrase);
  assert.deepEqual(radioDayWords('67'),['sixty','seven']);
  assert.deepEqual(radioDayWords('101'),['one','hundred','one']);
  assert.deepEqual(radioDayWords('100042'),['one','hundred','thousand','forty','two']);
  assert.ok(radioDayWords('9007199254740991').every(part=>RADIO_VOICE_BANK[part]?.[1]>0));
  const mp3=await stat(new URL('../public/assets/notebook/radio-voice-neural-v2.mp3',import.meta.url));
  assert.ok(mp3.size>100_000);
  for (const asset of ['radio-war-v4.mp3','radio-regional-sectors.mp3','radio-static.mp3','pencil-writing.mp3','map-pencil.mp3','map-eraser.mp3']) {
    assert.ok((await stat(new URL('../public/assets/notebook/'+asset,import.meta.url))).size>1000,asset);
  }
});

test('writing sound follows actual letter strokes, remains silent at punctuation and radio', async () => {
  const { isNotebookWriting } = await import('../src/lib/notebookTimeline.ts');
  const queue = notebookTimeline([text, radio], 0);
  assert.equal(isNotebookWriting(queue, 9_999), false);
  assert.equal(isNotebookWriting(queue, 10_000), true);
  assert.equal(isNotebookWriting(queue, 10_036), true);
  assert.equal(isNotebookWriting(queue, 10_072), false);
  assert.equal(isNotebookWriting(queue, 10_222), true);
  assert.equal(isNotebookWriting(queue, queue[0].endsAt - 1), false);
  assert.equal(isNotebookWriting(queue, queue[1].startsAt), false);
  assert.equal(isNotebookWriting(notebookTimeline([text], -Infinity), 0), false);
});

test('voice precedes the first letter by exactly two seconds, and radio remains standalone', async()=>{
  const {newsSpeech,newsSpeechDuration}=await import('../src/lib/newsSpeech.ts');
  const {NEWS_SPEECH_BANK,NEWS_VOICES}=await import('../src/lib/newsSpeechBank.ts');
  const report={id:'shortage',day:4,kind:'market',cityId:'rust_town',good:'food',condition:'scarce'};
  const speech=newsSpeech(report);
  assert.ok(speech);
  assert.deepEqual(speech.parts,['city-rust_town','scarce-food']);
  assert.ok(NEWS_VOICES.some(voice=>speech.parts.every(part=>NEWS_SPEECH_BANK[voice][part]?.[1]>0)));
  const q=notebookTimeline([{...text,speech},radio],0);
  assert.equal(q[0].speechAt,NEWS_INTERVAL_MS);
  assert.equal(q[0].startsAt,q[0].speechAt+Math.round(newsSpeechDuration(speech)*1000)+2000);
  assert.equal(revealedNotes(q,q[0].startsAt-1).length,0);
  assert.equal(q[1].speechAt,undefined);
});
