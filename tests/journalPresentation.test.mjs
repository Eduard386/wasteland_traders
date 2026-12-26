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
      {day:0,cityId:'rust_town',kind:'barter',title:'',detail:'Exchanged Scrap ×1 for Ammo ×1.'},
      {day:1,cityId:'dusty_oasis',kind:'wait',title:'',detail:'Rested for a day.'},
      {day:2,cityId,kind:'travel',title:'Dusty Oasis → Bottle Cap Canyon',detail:'Departed Day 1; 1 day(s), alone. Arrived safely.'},
      {day:2,cityId,kind:'barter',title:'Barter · Bottle Cap Canyon',detail:barter}
    ]};
    player=recordReport(world,player,{id:'market',day:2,availableAt:2,kind:'market',cityId,good:'medicine',condition:'abundant'});
    player=recordReport(world,player,{id:'road',day:2,availableAt:2,kind:'washout',from:'metal_hill',to:cityId,change:'started'});
    const html=renderToStaticMarkup(createElement(TravelNotebook,{world,player}));
    assert.match(html, /Day 3\. <strong>Bottle Cap Canyon<\/strong>\./);
    assert.equal((html.match(/class="journal-day-heading"/g)??[]).length,1);
    assert.doesNotMatch(html,/Radio archive|Departed Day|Arrived safely|Barter ·|Radio intercepted|<ol|Rust Town|Dusty Oasis|Travel log/);
    assert.match(html, />Back<\/button>/);
    assert.doesNotMatch(html, />Next<\/button>/);
    assert.doesNotMatch(html, /aria-label="Close journal"/);
    const middle=renderToStaticMarkup(createElement(TravelNotebook,{world,player,pageIndex:1}));
    assert.match(middle,/Day 2\. <strong>Dusty Oasis<\/strong>\./);
    assert.match(middle,/>Back<\/button>/);
    assert.match(middle,/>Next<\/button>/);
    assert.doesNotMatch(middle,/Bottle Cap Canyon|Rust Town/);
    const oldest=renderToStaticMarkup(createElement(TravelNotebook,{world,player,pageIndex:2}));
    assert.match(oldest,/Day 1\. <strong>Rust Town<\/strong>\./);
    assert.match(oldest,/>Next<\/button>/);
    assert.doesNotMatch(oldest,/>Back<\/button>|Dusty Oasis|Bottle Cap Canyon/);
    const first=renderToStaticMarkup(createElement(TravelNotebook,{world:{...world,tick:0},player:{cityId:'rust_town',inv:{},journal:[]}}));
    assert.match(first,/Day 1\. <strong>Rust Town<\/strong>\./);
    assert.doesNotMatch(first,/>Back<\/button>|>Next<\/button>|Day 0/);
    const { default: FieldDesk } = await vite.ssrLoadModule('/src/components/FieldDesk.tsx');
    const controls=renderToStaticMarkup(createElement(FieldDesk));
    assert.doesNotMatch(controls,/Radio intercept/);
    assert.match(controls,/<aside class="field-desk" aria-label="Travel journal">/);
    assert.match(controls,/aria-label="Game sound"/);
    assert.doesNotMatch(controls,/<dialog|>Journal<\/button>|Close journal/);
    player=recordReport(world,player,{id:'scarcity',day:2,availableAt:2,kind:'market',cityId,good:'fuel',condition:'scarce'});
    const withShortage=renderToStaticMarkup(createElement(TravelNotebook,{world,player}));
    assert.match(withShortage,/Merchants reported a shortage of Fuel in Bottle Cap Canyon/);
    const news1=html.indexOf('Merchants reported plentiful Medicine supplies in Bottle Cap Canyon.');
    const news2=html.indexOf('Flood damage has blocked the road between Metal Hill and Bottle Cap Canyon.');
    assert.ok(news1>=0 && news1<news2 && news2<html.indexOf(barter));
    assert.match(html, /class="journal-group-heading">Bottle Cap Canyon<\/h4>/);
    assert.match(html, /class="journal-group-heading">Bottle Cap Canyon — Metal Hill<\/h4>/);
    for (const pageHtml of [html, middle, oldest, withShortage]) {
      const notes = [...pageHtml.matchAll(/<li class="journal-note">(.*?)<\/li>/g)];
      assert.ok(notes.length > 0);
      assert.ok(notes.every(note => note[1].startsWith('<span aria-hidden="true">—</span><span>')));
    }
    assert.doesNotMatch(html, /class="field-close"/);
    const failedDetail='The road to Metal Hill was washed out. Returned to Bottle Cap Canyon after 1 day; travel supplies and escort payment were spent.';
    const failed=renderToStaticMarkup(createElement(TravelNotebook,{world,player:{...player,journal:[...player.journal,
      {day:2,cityId,kind:'travel',title:'',detail:failedDetail}
    ]}}));
    assert.match(failed,/The road to Metal Hill was washed out.*escort payment were spent/);

  } finally {
    await vite.close();
  }
});
