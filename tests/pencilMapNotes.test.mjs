import assert from 'node:assert/strict';
import test from 'node:test';
import { createWorldGraph } from '../src/lib/graph.ts';
import { townLayout } from '../src/lib/atlasLayout.ts';
import { MAP_NOTE_KINDS, roadKey, placeMapNote, normalizeMapNotes } from '../src/lib/mapNotes.ts';
import { portraitPoint, roadPoints, pointAlongRoad } from '../src/lib/mapGeometry.ts';
import { layoutPencilNotes, rectanglesOverlap, distanceToRoad } from '../src/lib/pencilMapNotes.ts';
const graph=createWorldGraph();
const drawings=graph.roads.map(road=>{
  const from=graph.cities.find(c=>c.id===road.from),to=graph.cities.find(c=>c.id===road.to);
  return {road,id:roadKey(road),points:roadPoints(portraitPoint(from),portraitPoint(to),road),label:`${from.name} — ${to.name}`};
});
const notesFor=drawing=>MAP_NOTE_KINDS.map(kind=>({roadId:drawing.id,kind,markedAt:0}));
function assertNoOverlap(result,width,height){
  for(const [i,note] of result.entries()){
    assert.ok(note.bounds.x>=0&&note.bounds.y>=0&&note.bounds.x+note.bounds.w<=width&&note.bounds.y+note.bounds.h<=height);
    assert.ok(!result.slice(i+1).some(other=>rectanglesOverlap(note.bounds,other.bounds)),note.label);
    for(const city of graph.cities){
      const p=portraitPoint(city);
      assert.ok(!rectanglesOverlap(note.bounds,{x:p.x*width-48,y:p.y*height-(townLayout(city).height*height/2+42),w:96,h:townLayout(city).height*height/2+42}),`location label: ${city.name}`);
    }
    assert.ok(note.shaft.includes(' Q ')&&note.head.includes(' L '));
    const drawing=drawings.find(d=>d.id===note.note.roadId);
    assert.ok(distanceToRoad(note.target,drawing,width,height)<3);
    const midpoint=pointAlongRoad(drawing.points.map(p=>({x:p.x*width,y:p.y*height})),.5);
    assert.ok(Math.hypot(note.target.x-midpoint.x,note.target.y-midpoint.y)<=13);
  }
}
test('three distinct handwritten entries on every individual road fan toward its midpoint without overlapping labels',()=>{
  for(const drawing of drawings){
    const notes=notesFor(drawing);
    const result=layoutPencilNotes(drawings,notes,graph.cities,315,680);
    assert.equal(result.length,3);
    assert.equal(new Set(result.map(n=>`${n.target.x}:${n.target.y}`)).size,3);
    assertNoOverlap(result,315,680);
  }
});
test('all personal annotations fit on fixed-size maps with deterministic placement',()=>{
  const notes=drawings.flatMap(notesFor);
  for(const [width,height] of [[315,520],[450,700],[650,800]]){
    const result=layoutPencilNotes(drawings,notes,graph.cities,width,height);
    assert.equal(result.length,notes.length);
    assertNoOverlap(result,width,height);
    assert.deepEqual(layoutPencilNotes(drawings,notes,graph.cities,width,height),result);
  }
});


test('a caravan cargo label is player-authored, validates on reload, and fits alongside danger notes',()=>{
  for(const drawing of drawings){
    const marks=placeMapNote(notesFor(drawing),graph.roads,1,'caravan',drawing.id,'scrap');
    const cleaned=normalizeMapNotes(marks,graph.roads,1);
    assert.deepEqual(cleaned,marks);
    const result=layoutPencilNotes(drawings,cleaned,graph.cities,315,680);
    assert.equal(result.find(n=>n.note.kind==='caravan').label,'Caravan · Spare Parts');
    assertNoOverlap(result,315,680);
    const invalid=normalizeMapNotes([{roadId:drawing.id,kind:'bandits',markedAt:1,cargo:'fuel'},{roadId:drawing.id,kind:'caravan',markedAt:1,cargo:'fake'}],graph.roads,1);
    assert.ok(invalid.every(n=>!n.cargo));
  }
});
