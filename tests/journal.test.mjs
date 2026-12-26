import test from 'node:test';
import assert from 'node:assert/strict';
import { addJournal, journalDays, notebookPages } from '../src/lib/journal.ts';
import { dayLabel, displayDay, observationAge, observationDate } from '../src/lib/reportDates.ts';
const entry = (day, title) => ({day, title, kind: 'barter', detail: title});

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

test('legacy reception batches keep arrival day and settlement, without inventing dates', async () => {
  const { migrateJournal, noteText } = await import('../src/lib/journal.ts');
  const { createWorldGraph } = await import('../src/lib/graph.ts');
  const world = { ...createWorldGraph(), tick: 4 };
  const first = { id:'old-market', kind:'market', day:0, availableAt:0, cityId:'rust_town', good:'medicine', condition:'abundant' };
  const later = { id:'old-caravan', kind:'caravan', day:2, availableAt:2, from:'dusty_oasis', to:'bottle_cap_canyon', good:'water' };
  const unmatched = { id:'old-inspection', kind:'washout', source:'inspection', day:1, availableAt:1, from:'rust_town', to:'metal_hill', change:'started' };
  const player = { cityId:'bottle_cap_canyon', inv:{}, reports:[first,unmatched,later], journal:[
    {day:0,kind:'start',title:'Journey begins',detail:'Started in Rust Town with Food ×1.'},
    {day:0,kind:'radio',title:'Radio intercepted',detail:'1 transmission(s) received in Rust Town.'},
    {day:2,kind:'travel',title:'Rust Town → Bottle Cap Canyon',detail:'Departed Day 0; 2 day(s), alone. Arrived safely.'},
    {day:2,kind:'radio',title:'Radio intercepted',detail:'1 transmission(s) received in Bottle Cap Canyon.'},
    {day:2,kind:'barter',title:'Barter · Bottle Cap Canyon',detail:'Gave Food ×1, Ammo ×1; received Medicine ×4.'},
  ] };
  const unchanged=structuredClone(player);
  const migrated=migrateJournal(world,player);
  assert.deepEqual(player,unchanged);
  assert.deepEqual(migrated.reports,player.reports);
  assert.deepEqual(journalDays(migrated.journal).map(({day,cityId})=>[day,cityId]), [[2,'bottle_cap_canyon'],[0,'rust_town']]);
  assert.deepEqual(migrated.journal.filter(e=>e.report).map(e=>[e.day,e.cityId,e.report.id]), [[0,'rust_town',first.id],[2,'bottle_cap_canyon',later.id]]);
  assert.deepEqual(migrated.legacyRadio,[unmatched]);
  assert.equal(noteText(migrated.journal[2]),'');
  assert.equal(noteText(migrated.journal.at(-1)),'Exchanged Food ×1, Ammo ×1 for Medicine ×4.');
  assert.equal(migrateJournal(world,migrated),migrated);
  // An impossible reception date must not be treated as a known history.
  const damaged = {...player,reports:[{...later,day:5,availableAt:6}]};
  assert.equal(migrateJournal(world,damaged).legacyRadio[0].id,later.id);
});

test('radio copy is self-contained without titles, market numbers, or real-time cargo data', async () => {
  const { reportDescription } = await import('../src/lib/radio.ts');
  const { createWorldGraph } = await import('../src/lib/graph.ts');
  const world={...createWorldGraph(),tick:2};
  const base={id:'test',day:0,availableAt:1};
  for (const [report,expected] of [
    [{kind:'market',cityId:'bottle_cap_canyon',good:'medicine',condition:'abundant'},'Merchants reported plentiful Medicine supplies in Bottle Cap Canyon.'],
    [{kind:'drought',cityId:'iron_wells',change:'started'},'The wells are running dry in Iron Wells. Harvests have failed. Food and water stocks are falling.'],
    [{kind:'caravan',from:'dusty_oasis',to:'bottle_cap_canyon',good:'water'},'A caravan carrying Water was spotted travelling from Dusty Oasis to Bottle Cap Canyon.'],
    [{kind:'washout',from:'metal_hill',to:'bottle_cap_canyon',change:'started'},'Flood damage has blocked the road between Metal Hill and Bottle Cap Canyon.'],
    [{kind:'washout',from:'metal_hill',to:'bottle_cap_canyon',change:'ended'},'The road between Metal Hill and Bottle Cap Canyon has reopened.'],
    [{kind:'washout',source:'inspection',from:'metal_hill',to:'bottle_cap_canyon',change:'started'},'Found flood damage blocking the road between Metal Hill and Bottle Cap Canyon.'],
  ]) {
    assert.equal(reportDescription(world,{...base,...report}).detail,expected);
  }
});

test('notebook pages begin today, skip empty transit days and keep undated observations separate', () => {
  const player = {cityId:'metal_hill', inv:{}, journal:[
    {...entry(0,'first'),cityId:'rust_town'},
    {...entry(2,'old'),cityId:'dusty_oasis'},
  ], legacyRadio:[{id:'legacy'}]};
  const pages=notebookPages({tick:4},player);
  assert.deepEqual(pages.map(p=>p.kind==='day'?[p.day,p.cityId]:p.kind),[[4,'metal_hill'],[2,'dusty_oasis'],[0,'rust_town'],'legacy']);
  assert.equal(pages[0].entries.length,0);
  assert.equal(notebookPages({tick:0},{cityId:'rust_town',inv:{}}).length,1);
  assert.equal(notebookPages({tick:2},player).filter(p=>p.kind==='day' && p.day===2).length,1);
});

test('both distinct notebook sound effects are shipped as non-empty MP3 assets', async () => {
  const { readFile } = await import('node:fs/promises');
  const effects=await Promise.all(['page-turn','book-close'].map(async name =>
    readFile(new URL(`../public/assets/notebook/${name}.mp3`,import.meta.url))));
  for(const bytes of effects) {
    assert.ok(bytes.length>1000);
    assert.ok(bytes.subarray(0,3).toString()==='ID3' || (bytes[0]===255 && (bytes[1]&224)===224));
  }
  assert.notDeepEqual(effects[0],effects[1]);
});
