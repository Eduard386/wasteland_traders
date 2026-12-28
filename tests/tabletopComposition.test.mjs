import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const file=relative=>readFile(new URL('../'+relative,import.meta.url),'utf8');

test('the square atlas fits both frame axes and the physical notebook shares its paper coordinate system',async()=>{
  const css=await file('src/components/MapScreen.css');
  assert.match(css,/\.atlas-objects \{[^}]*100cqw[^}]*100cqh[^}]*aspect-ratio: 1/);
  assert.match(css,/\.atlas-sheet \{[^}]*background:[^}]*contain/);
  assert.match(css,/\.atlas-objects > \.field-desk \{[^}]*height: 84%; width: calc\(84% \* 760 \/ 1110\)/);
  assert.match(css,/\.map-footer \{[^}]*flex: 0 0 45px/);
  const markup=await file('src/components/MapScreen.tsx');
  assert.match(markup,/className="atlas-objects"[\s\S]*className="atlas-sheet"[\s\S]*\{journal\}/);
});

test('cards and moving cards share their true photo proportions, centers and desk shadow direction',async()=>{
  const card=await file('src/components/GoodItem.css');
  const desk=await file('src/App.css');
  const flights=await file('src/hooks/useCardFlights.tsx');
  assert.match(card,/var\(--face-width\) \* 1\.51/);
  assert.match(card,/var\(--card-contact/);
  assert.match(desk,/--paper-shadow:[^;]+3px 5px/);
  assert.match(desk,/--book-shadow:[^;]+5px 8px/);
  assert.match(flights,/face\.offsetWidth[^;]*face\.offsetHeight/);
  assert.match(flights,/box\.left \+ \(box\.width-width\)\/2/);
  assert.match(flights,/document\.querySelector\('\.game-desk'\)/);
});
