import test from 'node:test';
import assert from 'node:assert/strict';
import {archiveDay,arrivalNotes,newestFirst} from '../src/lib/feed.ts';
import {newGame,rest} from '../src/lib/playerRules.ts';

test('an arrival starts with local observations before the first scheduled radio',()=>{
 const {world,player}=newGame(3,false,true);
 const notes=arrivalNotes(world,player);
 assert.equal(notes.filter(n=>n.text.startsWith('Old ceramic condensers')).length,1);
 const saved=archiveDay(world,player,100,10000);
 assert.equal(saved.history[0].entries.length,notes.length);
 const later=archiveDay(world,player,100,10101);
 assert.equal(later.history[0].entries[0].kind,'radio');
 const next=rest(world,JSON.parse(JSON.stringify(later)));
 assert.deepEqual(next.player.history,later.history);
 assert.ok(!arrivalNotes(next.world,next.player).some(n=>n.text.startsWith('Old ceramic condensers')));
});
test('active contracts stay pinned above new entries without reversing playback order',()=>{
 const active={kind:'delivery',delivery:{acceptedAt:0}};
 const items=[{kind:'text'},active,{kind:'radio'}];
 assert.deepEqual(newestFirst(items),[active,items[2],items[0]]);
 assert.equal(items[0].kind,'text');
});
test('history preserves a recording after a market visit and removes live actions',()=>{
 const {world,player}=newGame(3,false,true);
 const prior={day:0,entries:[{kind:'radio',key:'pad/1',text:'pad/1'}]};
 const archived=archiveDay(world,{...player,market:true,feed:prior},0,120000);
 const entries=archived.history[0].entries;
 assert.equal(entries.filter(e=>e.text==='pad/1').length,1);
 assert.ok(entries.some(e=>e.kind==='delivery'));
 assert.ok(entries.every(e=>!e.text.includes('Accept delivery')));
});
