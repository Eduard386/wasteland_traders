import test from 'node:test';
import assert from 'node:assert/strict';
import { routeInkDashes, ROUTE_DRAW_MS, TARGET_DRAW_MS, strokeProgress } from '../src/lib/routeInk.ts';
import { createWorldGraph } from '../src/lib/graph.ts';
import { portraitPoint, roadPoints } from '../src/lib/mapGeometry.ts';

test('every road has separate sequential graphite dashes in both travel directions', () => {
  const graph = createWorldGraph();
  for (const road of graph.roads) {
    const from = portraitPoint(graph.cities.find(c=>c.id===road.from));
    const to = portraitPoint(graph.cities.find(c=>c.id===road.to));
    const points = roadPoints(from,to,road);
    for (const reversed of [false,true]) {
      const dashes = routeInkDashes(points, 390, 790, reversed);
      assert.ok(dashes.length>=2);
      assert.equal(dashes[0].delay,0);
      for(let i=1;i<dashes.length;i++)assert.ok(dashes[i].delay >= dashes[i-1].delay+dashes[i-1].duration);
      assert.ok(dashes.at(-1).delay+dashes.at(-1).duration <= ROUTE_DRAW_MS);
      const start = reversed?to:from;
      const end = reversed?from:to;
      const distance = (p,c)=>Math.hypot(p.x-c.x*390,p.y-c.y*790);
      assert.ok(distance(dashes[0].points[0], start)<15);
      assert.ok(distance(dashes.at(-1).points.at(-1), end)<25);
      // No dash begins on the wrong end of the route when clicked in reverse.
      assert.ok(distance(dashes[0].points[0],start)<distance(dashes[0].points[0],end));
    }
  }
});
test('the cross follows all dashes, fits the single 1.62-second pencil sample, and partial strokes can fade without flashing',()=>{
  assert.ok(TARGET_DRAW_MS>ROUTE_DRAW_MS);
  assert.ok(TARGET_DRAW_MS<=1620);
  assert.equal(strokeProgress(35,50,20),0);
  assert.equal(strokeProgress(60,50,20),.5);
  assert.equal(strokeProgress(80,50,20),1);
});
