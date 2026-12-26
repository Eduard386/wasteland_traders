import test from 'node:test';
import assert from 'node:assert/strict';
import { addJournal, journalDays } from '../src/lib/journal.ts';
import { observationAge, observationDate } from '../src/lib/reportDates.ts';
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
  assert.equal(observationDate(4,2),'Day 2 · 2 days ago');
  assert.equal(observationAge(4,undefined),'Unknown date');
  assert.equal(observationAge(4,5),'Unknown date');
});
