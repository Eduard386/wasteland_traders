import test from 'node:test';
import assert from 'node:assert/strict';
import { DAYLIGHTS, arrivalDaylight, isDaylight } from '../src/lib/daylight.ts';

test('arrival lighting is reproducible, independent of game rules and always switches scenes',()=>{
  const seen=new Set();
  for(let seed=0;seed<100;seed++){
    for(const previous of DAYLIGHTS){
      const next=arrivalDaylight(seed,5,'rust_town',previous);
      assert.notEqual(next,previous);
      assert.ok(isDaylight(next));
      assert.equal(arrivalDaylight(seed,5,'rust_town',previous),next);
      seen.add(next);
    }
  }
  assert.deepEqual([...seen].sort(),[...DAYLIGHTS].sort());
  assert.equal(isDaylight('invalid'),false);
});
