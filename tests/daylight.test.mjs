import test from 'node:test';
import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createServer } from 'vite';
import { readFile } from 'node:fs/promises';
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

test('four lighting scenes share the desk, only night enables the warm lamp, and no layer intercepts input', async()=>{
  const vite=await createServer({server:{middlewareMode:true,hmr:false},optimizeDeps:{noDiscovery:true,include:[]},appType:'custom'});
  try{
    const {DeskLighting}=await vite.ssrLoadModule('/src/components/TableSurface.tsx');
    for(const period of DAYLIGHTS){
      const html=renderToStaticMarkup(createElement(DeskLighting,{daylight:period}));
      assert.match(html,new RegExp('data-daylight="'+period+'"'));
      assert.equal((html.match(/desk-light desk-light-\w+ active/g)??[]).length,1);
      assert.ok(html.includes('desk-light-'+period+' active'));
      assert.equal(html.includes('desk-lamp active'),period==='night');
      assert.match(html,/aria-hidden="true"/);
    }
    const css=await readFile(new URL('../src/App.css',import.meta.url),'utf8');
    assert.match(css,/\.desk-lighting\s*\{[^}]*pointer-events:\s*none/);
    assert.match(css,/\.desk-light, \.desk-lamp\s*\{[^}]*transition:\s*opacity/);
    assert.match(css,/\.desk-light-night\s*\{[^}]*radial-gradient/);
    assert.match(css,/\.desk-lamp\s*\{[^}]*radial-gradient/);
    assert.match(css,/prefers-reduced-motion:\s*reduce/);
  }finally{await vite.close();}
});
