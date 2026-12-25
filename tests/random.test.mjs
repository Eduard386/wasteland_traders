import assert from 'node:assert/strict';
import test from 'node:test';
import { createRNG, SeededRNG } from '../src/lib/random.ts';

const sequence = (seed, day, scope) => {
  const rng = createRNG(seed, day, scope);
  return Array.from({ length: 8 }, () => rng.next());
};

test('same seed, day and scope reproduce the same sequence', () => {
  assert.deepEqual(sequence(12345, 7, 'market'), sequence(12345, 7, 'market'));
});

test('scopes sharing a first letter do not share a stream', () => {
  for (let seed = 0; seed < 1000; seed++) {
    assert.notDeepEqual(sequence(seed, 0, 'init'), sequence(seed, 0, 'inventory'));
    assert.notDeepEqual(sequence(seed, 7, 'resource'), sequence(seed, 7, 'robbery'));
    assert.notDeepEqual(sequence(seed, 7, 'tick'), sequence(seed, 7, 'travel'));
  }
});

test('different seeds, days and full scope names change the sequence', () => {
  const original = sequence(1, 2, 'market:city-a');
  assert.notDeepEqual(original, sequence(1001, 1, 'market:city-a'));
  assert.notDeepEqual(original, sequence(1, 3, 'market:city-a'));
  assert.notDeepEqual(original, sequence(1, 2, 'market:city-b'));
});

test('drawing from one stream does not consume another stream', () => {
  const expected = sequence(7, 1, 'market');
  const encounters = createRNG(7, 1, 'encounters');
  for (let i = 0; i < 50; i++) encounters.next();
  assert.deepEqual(sequence(7, 1, 'market'), expected);
});

test('random values and integer draws stay within their specified bounds', () => {
  const rng = new SeededRNG(42);
  for (let i = 0; i < 10000; i++) {
    const value = rng.next();
    const integer = rng.int(2, 6);
    assert.ok(value >= 0 && value < 1);
    assert.ok(Number.isInteger(integer) && integer >= 2 && integer < 6);
  }
  assert.equal(rng.bool(0), false);
  assert.equal(rng.bool(1), true);
  assert.equal(rng.choice(['only']), 'only');
  assert.throws(() => rng.choice([]));
});
