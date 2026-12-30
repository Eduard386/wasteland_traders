import test from 'node:test';
import assert from 'node:assert/strict';
import { createWorldGraph } from '../src/lib/graph.ts';
import { publishRadio } from '../src/lib/broadcasts.ts';
import { notebookItems, notebookPages } from '../src/lib/notebook.ts';
import { receiveJournalRadio } from '../src/lib/journal.ts';

const graph = createWorldGraph();
const cityId = 'rust_town';
const neighbor = graph.cities.find(c => c.id === cityId).neighbors[0];
const remote = graph.cities.find(c => c.id !== cityId && !c.neighbors.includes(cityId)).id;
const playerAt = cityId => ({cityId,inv:{},journal:[],reports:[]});
const outbreak = (id, cityId) => ({id,kind:'epidemic',cityId,startsAt:1,endsAt:null,severity:4,treatedToday:1});
const base = { ...graph, seed:5,tick:4,cityStates:{} };
const groups = (world, player, day=world.tick) => {
  const page = notebookPages(world,player).find(page=>page.day===day);
  return page ? notebookItems(world,page.entries,page.cityId) : [];
};
const lines = (world, player, day=world.tick) => groups(world,player,day).map(item=>item.text);

test('ongoing local incidents are observed on arrival; neighboring radio is dated and no remote details leak', () => {
  const events = [outbreak('local',cityId),outbreak('near',neighbor),outbreak('remote',remote)];
  const world = publishRadio({...base,events});
  const observed = receiveJournalRadio(world,playerAt(cityId));
  const news = groups(world,observed);
  assert.equal(news.length,1);
  assert.equal(news[0].key,'report:local:started');
  assert.match(news[0].text,/Medpacks ×2 each day.*Last treatment: 1\/2 supplied/);
  const archive = groups(world,observed,1);
  assert.equal(archive.length,1);
  assert.equal(archive[0].key,'report:near:started');
  assert.match(archive[0].text,/^Report from Day 2: The clinic in .* Medpacks are urgently needed/);
  assert.doesNotMatch(archive[0].text,/×2|1\/2|severe/);
  assert.equal(receiveJournalRadio(world,observed),observed);
  // A new day updates local conditions without reannouncing the earlier radio bulletin.
  const tomorrow = publishRadio({...world,tick:5,events:events.map(e=>({...e,treatedToday:2}))});
  const rested = receiveJournalRadio(tomorrow,observed);
  assert.equal(lines(tomorrow,rested).length,1);
  assert.match(lines(tomorrow,rested)[0],/2\/2 supplied/);
  assert.ok(lines(tomorrow,rested,4).some(line=>/1\/2 supplied/.test(line)));
  const arrived = receiveJournalRadio(tomorrow,{...observed,cityId:neighbor});
  assert.ok(lines(tomorrow,arrived).some(line=>/2\/2 supplied/.test(line)));
});

test('local snapshots cover all city incidents, replace same-day generic radio and remain fixed', () => {
  const events = [
    {...outbreak('clinic',cityId),startsAt:4,treatedToday:0},
    {id:'workshop',kind:'breakdown',cityId,startsAt:1,endsAt:null,good:'fuel',partsRequired:5,remainingParts:3,workDaysRemaining:2},
    {id:'fire',kind:'fire',cityId,startsAt:1,endsAt:null,goods:['food'],remainingWater:4,destroyed:{food:7}},
    {id:'dry',kind:'drought',cityId,startsAt:1,endsAt:6},
    {id:'harvest',kind:'harvest',cityId,startsAt:1,endsAt:6,lastYield:{day:4,food:0,water:0,constraint:'drought'}},
  ];
  const world = publishRadio({...base,events});
  const initial = playerAt(cityId);
  const observation = receiveJournalRadio(world,initial);
  const news = lines(world,observation);
  assert.equal(news.length,5);
  for (const expected of [/New cases reported/, /Components ×3/, /Rations ×7.*Water ×4/, /Harvests have failed/, /Drought prevents the extra harvest/]) {
    assert.ok(news.some(line=>expected.test(line)),String(expected));
  }
  const generic = observation.journal.map(e=>({...e,localObservation:undefined,detail:'Generic report'}));
  const upgraded = receiveJournalRadio(world,{...observation,journal:generic});
  assert.deepEqual(lines(world,upgraded),news);
  const updated = {...world,events:events.map(e=>e.kind==='breakdown'?{...e,remainingParts:0}:e)};
  assert.equal(receiveJournalRadio(updated,observation),observation);
  const next = publishRadio({...world,tick:5,events:events.map(e=>({...e,endsAt:5}))});
  const recovered = receiveJournalRadio(next,observation);
  assert.equal(lines(next,recovered).length,5);
  assert.ok(lines(next,recovered).some(line=>/outbreak has subsided/.test(line)));
  assert.ok(lines(next,recovered).every(line=>!/still need|needs Medpacks|running dry/.test(line)));
  assert.deepEqual(lines(next,recovered,4),news);
});

test('late neighbor recovery does not resurrect an outbreak that has already ended', () => {
  const world = publishRadio({...base,events:[{...outbreak('near',neighbor),endsAt:3}]});
  assert.equal(lines(world,receiveJournalRadio(world,playerAt(cityId))).length,0);
  const earlier = publishRadio({...world,tick:2,radioReports:[],events:[outbreak('near',neighbor)]});
  const known = receiveJournalRadio(earlier,playerAt(cityId));
  const recovered = receiveJournalRadio(world,known);
  assert.equal(lines(world,recovered).length,0);
  assert.equal(lines(world,recovered,3).length,1);
  assert.match(lines(world,recovered,3)[0],/^Report from Day 4: The outbreak in .* has subsided/);
});
