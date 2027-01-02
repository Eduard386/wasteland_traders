import test from 'node:test';
import assert from 'node:assert/strict';
import {existsSync} from 'node:fs';
import {hullPath} from '../src/lib/hull.ts';
test('every exterior configuration uses a complete skiff sprite',()=>{
 const paths=new Set();
 for(let i=0;i<32;i++){
 const path=hullPath({mods:{tank:!!(i&1),filter:!!(i&2),locker:!!(i&4)},signal:{receiver:i&8?'repair':undefined,route:{dusty_oasis:i&16?'installed':'examined'}}});
 assert.ok(existsSync(new URL('../public/'+path,import.meta.url)));
 paths.add(path);
 }
 assert.equal(paths.size,32);
});
