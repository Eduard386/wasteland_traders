import test from 'node:test';
import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createServer } from 'vite';

test('the notebook renders a single day and town heading, news then concise actions', async () => {
  const vite = await createServer({ server: { middlewareMode: true, hmr: false }, optimizeDeps: { noDiscovery: true, include: [] }, appType: 'custom' });
  try {
    const { default: TravelNotebook } = await vite.ssrLoadModule('/src/components/TravelNotebook.tsx');
    const { createWorldGraph } = await vite.ssrLoadModule('/src/lib/graph.ts');
    const { recordReport } = await vite.ssrLoadModule('/src/lib/journal.ts');
    const world = {...createWorldGraph(), seed:1,tick:2,cityStates:{}};
    const cityId='bottle_cap_canyon';
    const barter='Exchanged Food ×1, Ammo ×1 for Medicine ×4.';
    let player={cityId,inv:{},journal:[
      {day:2,cityId,kind:'travel',title:'Dusty Oasis → Bottle Cap Canyon',detail:'Departed Day 1; 1 day(s), alone. Arrived safely.'},
      {day:2,cityId,kind:'barter',title:'Barter · Bottle Cap Canyon',detail:barter}
    ]};
    player=recordReport(world,player,{id:'market',day:1,availableAt:2,kind:'market',cityId,good:'medicine',condition:'abundant'});
    player=recordReport(world,player,{id:'road',day:1,availableAt:2,kind:'washout',from:'metal_hill',to:cityId,change:'started'});
    const html=renderToStaticMarkup(createElement(TravelNotebook,{world,player}));
    assert.match(html, /Day 2\. <strong>Bottle Cap Canyon<\/strong>\./);
    assert.equal((html.match(/class="journal-day-heading"/g)??[]).length,1);
    assert.doesNotMatch(html,/Radio archive|Departed Day|Arrived safely|Barter ·|Radio intercepted|<ol/);
    const news1=html.indexOf('Merchants reported plentiful Medicine supplies in Bottle Cap Canyon.');
    const news2=html.indexOf('Flood damage has blocked the road between Metal Hill and Bottle Cap Canyon.');
    assert.ok(news1>=0 && news1<news2 && news2<html.indexOf(barter));
  } finally {
    await vite.close();
  }
});
