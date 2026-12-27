import test from 'node:test';
import assert from 'node:assert/strict';
import { addJournal } from '../src/lib/journal.ts';
import { journalDays, notebookPages } from '../src/lib/notebook.ts';
import { dayLabel, displayDay, observationAge, observationDate } from '../src/lib/reportDates.ts';
const entry = (day, title) => ({day, title, kind: 'wait', detail: title});

test('one group per day, latest day first, same-day notes in actual sequence', () => {
  const entries = [entry(0,'start'), entry(0,'radio'), entry(2,'trade A'), entry(2,'trade B'), entry(3,'wait')];
  const unchanged = structuredClone(entries);
  assert.deepEqual(journalDays(entries).map(group => [group.day, group.entries.map(note => note.title)]), [
    [3,['wait']], [2,['trade A','trade B']], [0,['start','radio']],
  ]);
  assert.deepEqual(entries, unchanged);
  assert.deepEqual(journalDays([]), []);
});
test('the journal retention boundary never truncates a retained day', () => {
  const oldest = Array.from({length: 20}, (_, i) => entry(0, String(i)));
  const today = Array.from({length: 290}, (_, i) => entry(1, String(i)));
  const player = {cityId:'rust_town',inv:{},journal:[...oldest,...today]};
  const next = addJournal(player, entry(1,'new'));
  assert.equal(next.journal.filter(e => e.day === 0).length, 20);
  assert.equal(next.journal.filter(e => e.day === 1).length, 291);
  const veryBusyDay = Array.from({length: 320}, (_, i) => entry(2, String(i)));
  const later = addJournal({...next,journal:[...next.journal,...veryBusyDay]}, entry(2,'last'));
  assert.equal(later.journal.length, 321);
  assert.equal(later.journal[0].title,'0');
});
test('observations have unambiguous relative ages and retain their original date', () => {
  assert.equal(observationAge(0,0),'Today');
  assert.equal(observationAge(4,3),'Yesterday');
  assert.equal(observationAge(4,2),'2 days ago');
  assert.equal(displayDay(0),1);
  assert.equal(dayLabel(0),'Day 1');
  assert.equal(dayLabel(3),'Day 4');
  assert.equal(observationDate(0,0),'Day 1 · Today');
  assert.equal(observationDate(4,2),'Day 3 · 2 days ago');
  assert.equal(observationAge(4,undefined),'Unknown date');
  assert.equal(observationAge(4,5),'Unknown date');
});

test('radio copy is self-contained without titles, market numbers, or real-time cargo data', async () => {
  const { reportDescription } = await import('../src/lib/newsText.ts');
  const { createWorldGraph } = await import('../src/lib/graph.ts');
  const world={...createWorldGraph(),tick:2};
  const base={id:'test',day:0,availableAt:1};
  for (const [report,expected] of [
    [{kind:'market',cityId:'bottle_cap_canyon',good:'medicine',condition:'abundant'},'Medicine is plentiful in Fairview.'],
    [{kind:'drought',cityId:'iron_wells',change:'started'},'The wells are running dry in Wells. Harvests have failed.'],
    [{kind:'caravan',from:'dusty_oasis',to:'bottle_cap_canyon',good:'water'},'A caravan carrying Water was spotted travelling from Cottonwood to Fairview.'],
    [{kind:'washout',from:'metal_hill',to:'bottle_cap_canyon',change:'started'},'Flood damage has blocked the road between Mill Creek and Fairview.'],
    [{kind:'washout',from:'metal_hill',to:'bottle_cap_canyon',change:'ended'},'The road between Mill Creek and Fairview has reopened.'],
    [{kind:'washout',source:'inspection',from:'metal_hill',to:'bottle_cap_canyon',change:'started'},'Found flood damage blocking the road between Mill Creek and Fairview.'],
  ]) {
    assert.equal(reportDescription(world,{...base,...report}).detail,expected);
  }
});

test('notebook pages begin today, skip empty transit days', () => {
  const player = {cityId:'metal_hill', inv:{}, journal:[
    {...entry(0,'first'),cityId:'rust_town'},
    {...entry(2,'old'),cityId:'dusty_oasis'},
  ]};
  const pages=notebookPages({tick:4},player);
  assert.deepEqual(pages.map(p=>p.kind==='day'?[p.day,p.cityId]:p.kind),[[4,'metal_hill'],[2,'dusty_oasis'],[0,'rust_town']]);
  assert.equal(pages[0].entries.length,0);
  assert.equal(notebookPages({tick:0},{cityId:'rust_town',inv:{}}).length,1);
  assert.equal(notebookPages({tick:2},player).filter(p=>p.kind==='day' && p.day===2).length,1);
});

test('distinct notebook and barter sound effects are shipped as non-empty MP3 assets', async () => {
  const { readFile } = await import('node:fs/promises');
  const effects=await Promise.all(['notebook/page-turn','barter/item-select'].map(async name =>
    readFile(new URL(`../public/assets/${name}.mp3`,import.meta.url))));
  for(const bytes of effects) {
    assert.ok(bytes.length>1000);
    assert.ok(bytes.subarray(0,3).toString()==='ID3' || (bytes[0]===255 && (bytes[1]&224)===224));
  }
  assert.equal(new Set(effects.map(b=>b.toString('base64'))).size,2);
});

test('daily local bulletin records only today’s observations without losing older map intelligence', async () => {
  const { receiveJournalRadio } = await import('../src/lib/journal.ts');
  const { createWorldGraph } = await import('../src/lib/graph.ts');
  const graph = createWorldGraph();
  const cityId = 'rust_town';
  const neighbor = graph.cities.find(c => c.id === cityId).neighbors[0];
  const remote = graph.cities.find(c => c.id !== cityId && !c.neighbors.includes(cityId)).id;
  const base = {day:3,availableAt:3};
  const active = {...base,id:'crisis:started',kind:'drought',change:'started',cityId:neighbor};
  const stale = {...base,id:'old:started',kind:'drought',change:'started',cityId};
  const ended = {...stale,id:'old:ended',change:'ended',day:4,availableAt:4};
  const market = {...base,id:'market',kind:'market',good:'water',condition:'scarce',cityId:neighbor};
  const caravan = {id:'caravan',day:4,availableAt:4,kind:'caravan',from:neighbor,to:cityId,good:'food'};
  const far = {...active,id:'far:started',cityId:remote};
  const future = {...active,id:'future:started',day:5,availableAt:5};
  const world={...graph,tick:4,radioReports:[active,stale,ended,market,caravan,far,future]};
  const before={cityId,inv:{},reports:[active,stale,market],journal:[
    {day:3,cityId,kind:'radio',title:'',detail:'original',report:active},
  ]};
  const after=receiveJournalRadio(world,before);
  assert.deepEqual(after.journal.filter(e=>e.day===4).map(e=>e.report.id),[ended.id,caravan.id]);
  assert.equal(after.journal[0],before.journal[0]);
  assert.equal(new Set(after.reports.map(r=>r.id)).size,after.reports.length);
  assert.equal(receiveJournalRadio(world,after),after);
  // A later arrival never copies old observations onto a new page.
  const arrived=receiveJournalRadio({...world,tick:5},{...after,cityId:neighbor});
  assert.ok(!arrived.journal.some(e=>e.day===5 && e.cityId===neighbor && e.report.id===active.id));
  assert.ok(arrived.reports.some(r=>r.id===active.id));
  assert.ok(arrived.reports.some(r=>r.id===market.id));
  assert.ok(!arrived.journal.some(e=>e.day===5 && e.report.id===ended.id));
});

test('a long-running crisis remains available and is not reannounced as active after recovery', async () => {
  const { publishRadio } = await import('../src/lib/broadcasts.ts');
  const { receiveJournalRadio } = await import('../src/lib/journal.ts');
  const { createWorldGraph } = await import('../src/lib/graph.ts');
  const cityId='rust_town';
  const event={id:'long',kind:'breakdown',cityId,good:'fuel',startsAt:0,endsAt:null,partsRequired:10,remainingParts:3,workDaysRemaining:2};
  const world=publishRadio({...createWorldGraph(),seed:1,tick:20,cityStates:{},events:[event]});
  const player={cityId,inv:{},journal:[],reports:[]};
  const heard=receiveJournalRadio(world,player);
  assert.equal(heard.reports[0].id,'long:started');
  assert.equal(heard.journal.length,1);
  assert.equal(heard.journal[0].localObservation,true);
  assert.match(heard.journal[0].detail,/Mechanics still need Spare Parts ×3/);
  const ended=publishRadio({...world,events:[{...event,endsAt:20}]});
  assert.deepEqual(receiveJournalRadio(ended,player).journal.map(e=>e.report.id),['long:ended']);
});

test('flat notebook prioritizes road broadcasts, preserves order within each channel and ignores stale reports', async () => {
  const { notebookItems } = await import('../src/lib/notebook.ts');
  const { createWorldGraph } = await import('../src/lib/graph.ts');
  const world = {...createWorldGraph(), tick:4};
  const cityId = 'salt_flats', other = 'bottle_cap_canyon';
  const reports = [
    {id:'m1',kind:'market',cityId,good:'water',condition:'scarce'},
    {id:'m2',kind:'market',cityId:other,good:'scrap',condition:'abundant'},
    {id:'m3',kind:'market',cityId,good:'food',condition:'scarce'},
    {id:'m4',kind:'market',cityId:other,good:'medicine',condition:'abundant',day:3},
    {id:'m5',kind:'market',cityId:other,good:'food',condition:'abundant'},
    {id:'c1',kind:'caravan',from:cityId,to:other,good:'ammo'},
    {id:'c2',kind:'caravan',from:cityId,to:other,good:'fuel'},
    {id:'c3',kind:'caravan',from:other,to:cityId,good:'water'},
    {id:'c4',kind:'caravan',from:cityId,to:other,good:'ammo'},
    {id:'l1',kind:'freight_loss',from:cityId,to:other,good:'fuel'},
    {id:'l2',kind:'freight_loss',from:cityId,to:other,good:'fuel'},
  ].map(r=>({day:4,availableAt:4,...r}));
  const entries=reports.map(report=>({day:4,cityId,kind:'radio',title:'',detail:'',report}));
  const before=structuredClone(entries);
  const groups=notebookItems(world,entries,cityId);
  assert.deepEqual(groups.map(item=>[item.key,item.kind]),[
    ['report:l1','radio'],['report:l2','radio'],
    ['report:m2','text'],['report:m5','text'],['report:c1','text'],['report:c2','text'],['report:c3','text'],['report:c4','text'],
  ]);
  assert.match(groups[0].text,/convoy carrying Fuel was attacked/);
  assert.equal(groups[2].text,'Fairview has ample Spare Parts.');
  assert.equal(groups[4].text,'A caravan carrying Ammo was spotted travelling from Alkali to Fairview.');
  assert.equal(groups[6].text,'A caravan carrying Water was spotted travelling from Fairview to Alkali.');
  assert.deepEqual(entries,before);
});

test('late ranger patrol and withdrawal reports remain visible in the notebook without replaying stale news', async () => {
  const { receiveJournalRadio } = await import('../src/lib/journal.ts');
  const { notebookItems } = await import('../src/lib/notebook.ts');
  const { estimatedRoadRisk } = await import('../src/lib/intelligence.ts');
  const { createWorldGraph } = await import('../src/lib/graph.ts');
  const graph = createWorldGraph();
  const road = graph.roads[0];
  const { from, to } = road;
  const start = { id: 'patrol:started', kind: 'patrol', change: 'started', from, to, day: 5, availableAt: 5 };
  const raidEnd = { ...start, id: 'raid:ended', kind: 'raiders', change: 'ended' };
  const oldMarket = { id: 'market', kind: 'market', cityId: to, good: 'water', condition: 'scarce', day: 5, availableAt: 5 };
  const end = { ...start, id: 'patrol:ended', change: 'ended', day: 8, availableAt: 8 };
  const world = { ...graph, tick: 6, radioReports: [raidEnd, start, oldMarket] };
  const player = { cityId: from, inv: {}, journal: [], reports: [] };
  const heard = receiveJournalRadio(world, player);
  assert.deepEqual(heard.journal.map(e => [e.day, e.report.id, e.report.day]), [[6, start.id, 5]]);
  assert.match(notebookItems(world, heard.journal, from)[0].text,
    /^Report from Day 6: Rangers defeated the raider gang and are patrolling the road between Benton and Wells\.$/);
  assert.equal(estimatedRoadRisk(heard, road), road.risk * .15);
  assert.equal(receiveJournalRadio(world, heard), heard);
  assert.equal(receiveJournalRadio({ ...world, tick: 7 }, heard), heard);
  // Older saves may hold an intercepted report that never became a notebook entry.
  const cached = receiveJournalRadio(world, { ...player, reports: [start, raidEnd] });
  assert.equal(cached.journal[0].report.id, start.id);
  // The latest status, not all historical news, is recorded upon arrival.
  const nextWorld = { ...world, tick: 9, radioReports: [...world.radioReports, end] };
  const updated = receiveJournalRadio(nextWorld, { ...heard, cityId: to });
  const last = updated.journal.at(-1);
  assert.equal(last.report.id, end.id);
  assert.equal(last.day, 9);
  assert.match(notebookItems(nextWorld, [last], to)[0].text, /^Report from Day 9: Rangers have stopped patrolling/);
  assert.equal(estimatedRoadRisk(updated, road), road.risk);
  assert.equal(receiveJournalRadio(nextWorld, updated), updated);
  assert.deepEqual(receiveJournalRadio(nextWorld, player).journal, []);
  const far = graph.cities.find(c => c.id !== from && c.id !== to);
  assert.deepEqual(receiveJournalRadio(world, { ...player, cityId: far.id }).journal, []);
  // When a patrol is announced today, the usual daily bulletin still works.
  const sameDay = receiveJournalRadio({ ...world, tick: 5 }, player);
  const report = sameDay.journal.find(e => e.report.id === start.id);
  assert.equal(report.day, 5);
  assert.match(notebookItems(world, [report], from)[0].text, /^Rangers defeated/);
});

test('a closure experienced on the journey and a later reopening are both available in the notebook',async()=>{
  const { receiveJournalRadio } = await import('../src/lib/journal.ts');
  const { notebookItems } = await import('../src/lib/notebook.ts');
  const {createWorldGraph}=await import('../src/lib/graph.ts');
  const graph=createWorldGraph(),from='rust_town',to='metal_hill';
  const closed={id:'inspection',kind:'washout',source:'inspection',change:'started',from,to,day:1,availableAt:1};
  const opened={id:'opened',kind:'washout',change:'ended',from,to,day:2,availableAt:2};
  const player={cityId:from,inv:{food:4},reports:[closed],journal:[{day:3,cityId:from,kind:'travel',title:'',detail:'Turned back.',report:closed}]};
  const world={...graph,seed:4,tick:3,cityStates:{},radioReports:[opened]};
  const received=receiveJournalRadio(world,player);
  assert.ok(received.journal.some(e=>e.report?.id==='opened'&&e.day===3));
  assert.ok(notebookItems(world,received.journal,from).some(item=>item.text.includes('has reopened')));
  assert.deepEqual(receiveJournalRadio(world,received),received);
});

test('a newly heard routine patrol is dated correctly, not described as a victory over a gang',async()=>{
  const { receiveJournalRadio } = await import('../src/lib/journal.ts');
  const { notebookItems } = await import('../src/lib/notebook.ts');
  const {createWorldGraph}=await import('../src/lib/graph.ts');
  const graph=createWorldGraph();
  const {from,to}=graph.roads[0];
  const report={id:'routine:start',day:4,availableAt:4,kind:'patrol',routine:true,change:'started',from,to};
  const world={...graph,tick:6,radioReports:[report]};
  const heard=receiveJournalRadio(world,{cityId:from,inv:{},journal:[],reports:[]});
  assert.equal(heard.journal[0].report.id,report.id);
  const line=notebookItems(world,heard.journal,from)[0].text;
  assert.match(line,/^Report from Day 5: Rangers are patrolling the road/);
  assert.doesNotMatch(line,/risk of attack is lower/);
  assert.doesNotMatch(line,/defeated/);
  assert.equal(receiveJournalRadio(world,heard),heard);
});

test('the notebook omits local stock observations but retains received intelligence and local incidents',async()=>{
  const { receiveJournalRadio } = await import('../src/lib/journal.ts');
  const { notebookItems } = await import('../src/lib/notebook.ts');
  const {createWorldGraph}=await import('../src/lib/graph.ts');
  const graph=createWorldGraph(),cityId='dusty_oasis',other='rust_town';
  const base={kind:'market',cityId,day:3,availableAt:3};
  const reports=[
    {...base,id:'local-shortage',good:'scrap',condition:'scarce'},
    {...base,id:'local-surplus',good:'water',condition:'abundant'},
    {...base,id:'local-recovery',good:'food',condition:'adequate',previous:'scarce'},
    {...base,id:'remote-shortage',cityId:other,good:'fuel',condition:'scarce'},
    {id:'local-drought',kind:'drought',cityId,change:'started',day:3,availableAt:3},
  ];
  const world={...graph,tick:3,radioReports:reports};
  const player={cityId,inv:{},journal:[],reports:[]};
  const heard=receiveJournalRadio(world,player);
  assert.equal(heard.reports.length,reports.length);
  assert.deepEqual(heard.journal.map(e=>e.report.id),['remote-shortage','local-drought']);
  assert.equal(receiveJournalRadio(world,heard),heard);
  const originalEntries=reports.map(report=>({day:3,cityId,kind:'radio',title:'',detail:'',report}));
  const groups=notebookItems(world,originalEntries,cityId);
  assert.deepEqual(groups.map(item=>item.text),[
    'Fuel is scarce in Benton.',
    'The wells are running dry in Cottonwood. Harvests have failed.',
  ]);
  // On a historical page the reception city, not the current location, decides
  // which market observation was redundant.
  assert.deepEqual(notebookItems(world,originalEntries,other).map(item=>item.text).sort(),groups.map(item=>item.text).sort());
});

test('headless knowledge excludes received but unprinted reports', async () => {
  const { notebookKnowledge } = await import('../src/lib/intelligence.ts');
  const hidden = {id:'hidden',kind:'market',cityId:'rust_town',good:'ammo',day:1,availableAt:1,condition:'scarce'};
  const seen = {...hidden,id:'seen',cityId:'metal_hill'};
  const player = {cityId:'rust_town',inv:{},reports:[hidden,seen],journal:[{day:1,cityId:'rust_town',kind:'radio',title:'',detail:'Ammo is scarce.',report:seen}]};
  assert.deepEqual(notebookKnowledge(player).reports,[seen]);
  assert.deepEqual(player.reports,[hidden,seen]);
});


test('late received road and city broadcasts open on their historical dates, never on today’s page', async () => {
  const { notebookItems } = await import('../src/lib/notebook.ts');
  const { createWorldGraph } = await import('../src/lib/graph.ts');
  const graph = createWorldGraph();
  const { from, to } = graph.roads[0];
  const world = {...graph,tick:8};
  const late = {id:'late',kind:'patrol',change:'started',from,to,day:5,availableAt:5};
  const near = {id:'near',kind:'drought',change:'started',cityId:to,day:6,availableAt:6};
  const today = {id:'today',kind:'raiders',change:'started',from,to,day:8,availableAt:8};
  const local = {id:'local',kind:'drought',change:'started',cityId:from,day:3,availableAt:3};
  const entries = [
    {...entry(2,'first visit'),cityId:to},
    ...[late,near,today].map(report=>({day:8,kind:'radio',cityId:from,title:'',detail:'',report})),
    {day:8,kind:'radio',cityId:from,title:'',detail:'Fresh firsthand observation.',report:local,localObservation:true},
  ];
  const player={cityId:from,inv:{},journal:entries};
  const snapshot=structuredClone(player);
  const pages=notebookPages(world,player);
  assert.deepEqual(pages.map(p=>[p.day,p.cityId]),[[8,from],[6,undefined],[5,undefined],[2,to]]);
  const ids = page=>notebookItems(world,page.entries,page.cityId).map(item=>item.key);
  assert.deepEqual(ids(pages[0]),['report:today','report:local']);
  assert.deepEqual(ids(pages[1]),['report:near']);
  assert.deepEqual(ids(pages[2]),['report:late']);
  assert.deepEqual(player,snapshot);
  // A precomputed future arrival must not leak a late report into yesterday.
  const inTransit = notebookPages({...world,tick:7},player);
  assert.deepEqual(inTransit.map(p=>p.day),[7,2]);
});
