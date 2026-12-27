import test from 'node:test';
import assert from 'node:assert/strict';
import { notebookTimeline, revealedNotes, markNotebookArrival, NEWS_INTERVAL_MS, LETTER_MS } from '../src/lib/notebookTimeline.ts';

const text = { key:'writing', kind:'text', text:'A, B. C!' };
const radio = { key:'broadcast', kind:'radio', text:'Rangers on the road.' };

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

test('raiders, ranger arrivals and withdrawals, closures/reopenings and freight losses are radio; city reports and sightings are text', async () => {
  const { notebookItems } = await import('../src/lib/notebook.ts');
  const { createWorldGraph } = await import('../src/lib/graph.ts');
  const graph=createWorldGraph();
  const {from,to}=graph.roads[0];
  const world={...graph,tick:3};
  const roads=['raiders','patrol','washout'].flatMap(kind=>['started','ended'].map(change=>({kind,change,id:kind+change,from,to})));
  const reports=[
    {kind:'market',id:'market',cityId:to,good:'food',condition:'scarce'},
    {kind:'caravan',id:'sighting',from,to,good:'medicine'},
    ...roads,{kind:'freight_loss',id:'loss',from,to,good:'water'},
    {kind:'drought',id:'drought',cityId:to,change:'started'},
  ].map(report=>({...report,day:3,availableAt:3}));
  const entries=reports.map(report=>({day:3,kind:'radio',cityId:from,report,detail:''}));
  const items=notebookItems(world,entries,from);
  assert.deepEqual(items.map(item=>item.kind),[...Array(7).fill('radio'),...Array(3).fill('text')]);
  assert.deepEqual(items.slice(0,7).map(item=>item.key),[...roads.map(report=>'report:'+report.id),'report:loss']);
});
