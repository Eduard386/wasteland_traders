import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createServer } from 'vite';

test('the notebook renders a single day and town heading, a flat list of audio and text entries', async () => {
  const vite = await createServer({ server: { middlewareMode: true, hmr: false }, optimizeDeps: { noDiscovery: true, include: [] }, appType: 'custom' });
  try {
    const { default: TravelNotebook } = await vite.ssrLoadModule('/src/components/TravelNotebook.tsx');
    const { createWorldGraph } = await vite.ssrLoadModule('/src/lib/graph.ts');
    const { recordReport } = await vite.ssrLoadModule('/src/lib/journal.ts');
    const world = {...createWorldGraph(), seed:1,tick:2,cityStates:{}};
    const cityId='bottle_cap_canyon';
    const barter='Exchanged Food ×1, Ammo ×1 for Medicine ×4.';
    let player={cityId,inv:{},journal:[
      {day:0,cityId:'rust_town',kind:'start',title:'',detail:''},
      {day:1,cityId:'dusty_oasis',kind:'wait',title:'',detail:'Rested for a day.'},
      {day:2,cityId,kind:'travel',title:'Cottonwood → Fairview',detail:'Departed Day 1; 1 day(s), alone. Arrived safely.'}
    ]};
    player=recordReport(world,player,{id:'market',day:2,availableAt:2,kind:'market',cityId:'metal_hill',good:'medicine',condition:'abundant'});
    player=recordReport(world,player,{id:'road',day:2,availableAt:2,kind:'washout',from:'metal_hill',to:cityId,change:'started'});
    player=recordReport(world,player,{id:'patrol',day:2,availableAt:2,kind:'patrol',from:'metal_hill',to:cityId,change:'started',routine:true});
    player={...player,journal:player.journal.map(entry=>entry.report?.id==='patrol' ? {...entry,detail:entry.detail+' The risk of attack is lower while they remain.'} :
      entry.report?.id==='market' ? {...entry,detail:'Merchants reported plentiful Medicine supplies in Mill Creek.'} : entry)};
    player={...player,journal:[...player.journal,
      {day:2,cityId,kind:'radio',title:'',detail:'Local shortage',report:{id:'saved-local',kind:'market',cityId,good:'scrap',condition:'scarce',day:2,availableAt:2}},
      {day:1,cityId:'dusty_oasis',kind:'radio',title:'',detail:'Local surplus',report:{id:'saved-historical',kind:'market',cityId:'dusty_oasis',good:'water',condition:'abundant',day:1,availableAt:1}},
    ]};
    const html=renderToStaticMarkup(createElement(TravelNotebook,{world,player}));
    assert.doesNotMatch(html,/Rangers are patrolling the road between Mill Creek and Fairview|Flood damage has blocked the road between Mill Creek and Fairview/);
    assert.doesNotMatch(html,/Merchants reported|The risk of attack is lower while they remain|Supplies of Spare Parts are limited in Fairview/);
    assert.match(html, /Day 3\. <strong>Fairview<\/strong>\./);
    assert.equal((html.match(/class="journal-day-heading"/g)??[]).length,1);
    assert.match(html, /<p class="journal-landmark">Cliff pharmaculture and a mineral grotto clinic; pumps and sterile equipment depend on fuel<\/p>/);
    assert.doesNotMatch(html,/Radio archive|Departed Day|Arrived safely|Barter ·|Radio intercepted|<ol|Benton|Cottonwood|Travel log/);
    assert.match(html, /aria-label="Back"><span aria-hidden="true">↑<\/span>/);
    assert.doesNotMatch(html, /aria-label="Next"/);
    assert.doesNotMatch(html, /aria-label="Close journal"/);
    const middle=renderToStaticMarkup(createElement(TravelNotebook,{world,player,pageIndex:1}));
    assert.match(middle,/Day 2\. <strong>Cottonwood<\/strong>\./);
    assert.match(middle, /<p class="journal-landmark">Fungus terraces over sealed moisture farms; worn irrigation pumps require spare parts<\/p>/);
    assert.match(middle,/aria-label="Back"/);
    assert.match(middle,/aria-label="Next"><span aria-hidden="true">↓<\/span>/);
    assert.doesNotMatch(middle,/Fairview|Benton|Cottonwood has ample Water/);
    const oldest=renderToStaticMarkup(createElement(TravelNotebook,{world,player,pageIndex:2}));
    assert.match(oldest,/Day 1\. <strong>Benton<\/strong>\./);
    assert.match(oldest, /<p class="journal-landmark">Sandstone spaceport and worn droid workshops; fuel keeps the ancient loading rails moving<\/p>/);
    assert.match(oldest,/aria-label="Next"/);
    assert.doesNotMatch(oldest,/aria-label="Back"|Cottonwood|Fairview/);
    const first=renderToStaticMarkup(createElement(TravelNotebook,{world:{...world,tick:0},player:{cityId:'rust_town',inv:{},journal:[]}}));
    assert.match(first,/Day 1\. <strong>Benton<\/strong>\./);
    assert.doesNotMatch(first,/aria-label="Back"|aria-label="Next"|Day 0/);
    const { default: FieldDesk } = await vite.ssrLoadModule('/src/components/FieldDesk.tsx');
    const controls=renderToStaticMarkup(createElement(FieldDesk));
    assert.doesNotMatch(controls,/Radio intercept/);
    assert.match(controls,/<aside class="field-desk" aria-label="Travel journal">/);
    assert.doesNotMatch(controls,/aria-label="Game sound"/);
    assert.match(controls,/aria-label="Your goods"/);
    assert.doesNotMatch(controls,/<dialog|>Journal<\/button>|Close journal/);
    player=recordReport(world,player,{id:'scarcity',day:2,availableAt:2,kind:'market',cityId:'metal_hill',good:'fuel',condition:'scarce'});
    const withShortage=renderToStaticMarkup(createElement(TravelNotebook,{world,player}));
    assert.match(withShortage,/Supplies of Fuel are limited in Mill Creek/);
    const news1=html.indexOf('Supplies of Medicine are abundant in Mill Creek.');
    const news2=html.indexOf('class="radio-track"');
    assert.ok(news1>=0 && news1<news2);
    assert.ok(!html.includes(barter));
    assert.doesNotMatch(oldest,/Exchanged Spare Parts|<li class="journal-note">/);
    assert.doesNotMatch(html, /journal-group-heading|journal-news-group/);
    assert.equal((html.match(/class="radio-track"/g)??[]).length,2);
    assert.doesNotMatch(html,/radio-message|radio-transcript|radio-date|>Text<|Report from Day/);
    const datedPlayer=recordReport(world,player,{id:'late-patrol',day:0,availableAt:0,kind:'patrol',from:'metal_hill',to:cityId,change:'ended'});
    const dated=renderToStaticMarkup(createElement(TravelNotebook,{world,player:datedPlayer}));
    assert.equal((dated.match(/class="radio-track"/g)??[]).length,2);
    const archived=renderToStaticMarkup(createElement(TravelNotebook,{world,player:datedPlayer,pageIndex:2,
      arrivals:{0:Date.now()}}));
    assert.match(archived,/Day 1\. <strong>Benton<\/strong>\./);
    assert.equal((archived.match(/class="radio-track"/g)??[]).length,1);
    assert.doesNotMatch(archived,/Report from Day 1|Rangers have stopped|radio-transcript|radio-message/);
    assert.doesNotMatch(dated,/Report from Day 1|Rangers have stopped|radio-transcript|radio-message/);
    const waiting=renderToStaticMarkup(createElement(TravelNotebook,{world,player,arrivals:{2:Date.now()}}));
    assert.match(waiting,/Day 3/);
    assert.doesNotMatch(waiting,/radio-track|Supplies of Medicine|Rangers are patrolling/);
    for (const pageHtml of [html, middle, withShortage]) {
      const notes = [...pageHtml.matchAll(/<li class="journal-note">(.*?)<\/li>/g)];
      assert.ok(notes.length > 0);
      assert.ok(notes.every(note => !note[1].startsWith('—') && !note[1].includes('<span aria-hidden="true">—</span>')));
      assert.doesNotMatch(pageHtml, /<span aria-hidden="true">—<\/span>/);
    }
    assert.doesNotMatch(html, /class="field-close"/);
    const oldHarvest={day:2,cityId,kind:'radio',title:'',detail:'Farmers in Fairview expect a good harvest if water, labour and storage hold out; it is not guaranteed.',
      report:{id:'harvest',kind:'harvest',cityId,day:2,availableAt:2,change:'started'}};
    const harvestPage=renderToStaticMarkup(createElement(TravelNotebook,{world,player:{...player,journal:[...player.journal,oldHarvest]}}));
    assert.match(harvestPage,/Farmers in Fairview expect a good harvest if water, labour and storage hold out\./);
    assert.doesNotMatch(harvestPage,/not guaranteed/);
    const {SETTLEMENTS}=await vite.ssrLoadModule('/src/lib/ambience.ts');
    for(const city of world.cities){
      const current=renderToStaticMarkup(createElement(TravelNotebook,{world,player:{cityId:city.id,inv:{},journal:[]}}));
      assert.ok(current.includes(`<strong>${city.name}</strong>.</h3><p class="journal-landmark">${SETTLEMENTS[city.id].landmark}</p>`),city.name);
      assert.equal((current.match(/class="journal-landmark"/g)??[]).length,1);
    }
    const failedDetail='The road to Mill Creek was washed out. Returned to Fairview after 1 day; travel supplies and escort payment were spent.';
    const failed=renderToStaticMarkup(createElement(TravelNotebook,{world,player:{...player,journal:[...player.journal,
      {day:2,cityId,kind:'travel',title:'',detail:failedDetail}
    ]}}));
    assert.match(failed,/The road to Mill Creek was washed out.*escort payment were spent/);

  } finally {
    await vite.close();
  }
});

test('delivery text writes inline and its checkbox appears only after the entire request',async()=>{
  const vite=await createServer({server:{middlewareMode:true,hmr:false},optimizeDeps:{noDiscovery:true,include:[]},appType:'custom'});
  try{
    const {default:TravelNotebook}=await vite.ssrLoadModule('/src/components/TravelNotebook.tsx');
    const {newGame}=await vite.ssrLoadModule('/src/lib/playerRules.ts');
    const {recordDelivery}=await vite.ssrLoadModule('/src/lib/journal.ts');
    const {notebookItems}=await vite.ssrLoadModule('/src/lib/notebook.ts');
    const {notebookTimeline}=await vite.ssrLoadModule('/src/lib/notebookTimeline.ts');
    const {world,player}=newGame(123);
    const offer={id:'ui-test',cityId:'metal_hill',faction:'north',good:'food',quantity:3,rewardGood:'scrap',rewardQuantity:4,offeredAt:0,expiresAt:4,strategic:false};
    const market={...world,war:{...world.war,offers:[offer]},cityStates:{...world.cityStates,metal_hill:{...world.cityStates.metal_hill,stock:{...world.cityStates.metal_hill.stock,scrap:20}}}};
    const recorded=recordDelivery(market,{...player,journal:[]},offer);
    const [scheduled]=notebookTimeline(notebookItems(market,recorded.journal),0);
    const render=(elapsed)=>renderToStaticMarkup(createElement(TravelNotebook,{world:market,player:recorded,arrivals:{0:Date.now()-elapsed}}));
    assert.doesNotMatch(render(0),/data-delivery-id|Accept delivery/);
    const partial=render(scheduled.startsAt+850);
    assert.match(partial,/data-delivery-id="ui-test"/);
    assert.match(partial,/Delivery \(/);
    assert.doesNotMatch(partial,/class="contract-accept"|Payment:/);
    const complete=render(scheduled.endsAt+100);
    assert.match(complete,/Delivery \(<strong>Mill Creek · Northern Union<\/strong>\)/);
    assert.match(complete,/<span>Accept delivery<\/span><input type="checkbox"\/>/);
    assert.match(complete,/Six days to deliver\./);
    assert.doesNotMatch(complete,/offer expires|Due Day|Accepted delivery|>Deliver<|Abandon/);
    // Hire Guards (and other transient modal actions) temporarily disables
    // acceptance without adding a new line to the physical notebook.
    const escortOpen=renderToStaticMarkup(createElement(TravelNotebook,{
      world:market,player:recorded,arrivals:{0:Date.now()-scheduled.endsAt-100},
      contractsLocked:true,acceptanceLocked:true
    }));
    assert.match(escortOpen,/<span>Accept delivery<\/span><input type="checkbox" disabled=""\/>/);
    assert.doesNotMatch(escortOpen,/Finish your current action first/);
    assert.equal(escortOpen.replace('type="checkbox" disabled=""','type="checkbox"'),complete);
    const nextWorld={...market,tick:1};
    const carried=recordDelivery(nextWorld,{...player,journal:[]},offer,0);
    const arrived=renderToStaticMarkup(createElement(TravelNotebook,{world:nextWorld,player:carried,arrivals:{1:Date.now()}}));
    assert.match(arrived,/Delivery \(<strong>Mill Creek · Northern Union<\/strong>\)/);
    assert.match(arrived,/<span>Accept delivery<\/span><input type="checkbox" disabled="" checked=""\/>/);
    const resolved={...carried,journal:carried.journal.map(entry=>({...entry,delivery:{...entry.delivery,resolution:{kind:'delivered',day:1}}}))};
    const completed=renderToStaticMarkup(createElement(TravelNotebook,{world:nextWorld,player:resolved,arrivals:{1:Date.now()}}));
    assert.match(completed,/<span>Deliver<\/span><input type="checkbox" disabled="" checked=""\/><\/label><span class="delivery-payment">Payment received\.<\/span>/);
    assert.equal((completed.match(/type="checkbox"/g)??[]).length,1);
    assert.doesNotMatch(completed,/Accept delivery|Delivered\.|Abandon/);

  } finally{await vite.close();}
});

test('an accepted request has one checkbox in every city; only the destination permits delivery',async()=>{
  const vite=await createServer({server:{middlewareMode:true,hmr:false},optimizeDeps:{noDiscovery:true,include:[]},appType:'custom'});
  try{
    const {default:TravelNotebook}=await vite.ssrLoadModule('/src/components/TravelNotebook.tsx');
    const {newGame}=await vite.ssrLoadModule('/src/lib/playerRules.ts');
    const {recordDelivery}=await vite.ssrLoadModule('/src/lib/journal.ts');
    const {acceptContract,deliverContract}=await vite.ssrLoadModule('/src/lib/contracts.ts');
    const {world,player}=newGame(123);
    const offer={id:'one-checkbox',cityId:'metal_hill',faction:'north',good:'food',quantity:3,rewardGood:'scrap',rewardQuantity:4,offeredAt:0,expiresAt:4,strategic:false};
    const market={...world,war:{...world.war,offers:[offer]},cityStates:{...world.cityStates,metal_hill:{...world.cityStates.metal_hill,stock:{...world.cityStates.metal_hill.stock,scrap:20,food:5}}}};
    const origin={...player,cityId:'rust_town',journal:[],inv:{food:5,water:4}};
    const accepted=acceptContract(market,recordDelivery(market,origin,offer),offer.id);
    assert.ok(accepted);
    const active=accepted.player.contracts[0];
    assert.equal(active.dueAt,6); // Removing the dates does not remove the deadline.
    const render=(w,p,arrivals={})=>renderToStaticMarkup(createElement(TravelNotebook,{world:w,player:p,arrivals}));
    const oneCheckbox=html=>{
      assert.equal((html.match(/type="checkbox"/g)??[]).length,1);
      assert.doesNotMatch(html,/Accepted delivery|offer expires|Due Day|Abandon/);
    };
    const away=render(accepted.world,accepted.player);
    oneCheckbox(away);
    assert.match(away,/<span>Accept delivery<\/span><input type="checkbox" disabled="" checked=""\/>/);
    assert.doesNotMatch(away,/>Deliver</);
    const nextWorld={...accepted.world,tick:1};
    const arrived={...accepted.player,cityId:offer.cityId};
    // The carried record is immediately visible, even if the arrival copy
    // has not yet been written into the underlying journal.
    const here=render(nextWorld,arrived,{1:Date.now()});
    oneCheckbox(here);
    assert.match(here,/<span>Deliver<\/span><input type="checkbox"\/>/);
    assert.doesNotMatch(here,/Accept delivery/);
    const lacking=render(nextWorld,{...arrived,inv:{food:1}},{1:Date.now()});
    oneCheckbox(lacking);
    assert.match(lacking,/<span>Deliver<\/span><input type="checkbox" disabled=""\/>/);
    assert.match(lacking,/Not enough goods/);
    assert.doesNotMatch(lacking,/Accept delivery/);
    const departed=render(nextWorld,{...arrived,cityId:'rust_town'},{1:Date.now()});
    oneCheckbox(departed);
    assert.match(departed,/<span>Accept delivery<\/span><input type="checkbox" disabled="" checked=""\/>/);
    assert.doesNotMatch(departed,/>Deliver</);
    const delivered=deliverContract(nextWorld,arrived,offer.id);
    assert.ok(delivered);
    const paid=render(delivered.world,delivered.player,{1:Date.now()});
    oneCheckbox(paid);
    assert.match(paid,/<span>Deliver<\/span><input type="checkbox" disabled="" checked=""\/><\/label><span class="delivery-payment">Payment received\.<\/span>/);
    assert.doesNotMatch(paid,/Accept delivery|Delivered\./);
    // The immediate receipt uses exactly the same checked box during writing,
    // then reopens fully written without storing presentation timestamps.
    const {default:DeliveryNote}=await vite.ssrLoadModule('/src/components/DeliveryNote.tsx');
    const {notebookItems,notebookPages}=await vite.ssrLoadModule('/src/lib/notebook.ts');
    const page=notebookPages(delivered.world,delivered.player)[0];
    const item=notebookItems(delivered.world,page.entries).find(i=>i.kind==='delivery'&&i.delivery.offer.id===offer.id);
    const writing=renderToStaticMarkup(createElement(DeliveryNote,{item,world:delivered.world,player:delivered.player,locked:false,paymentText:'Paym',onDelivered:()=>{}}));
    oneCheckbox(writing);
    assert.match(writing,/<span>Deliver<\/span><input type="checkbox" disabled="" checked=""\/><\/label><span class="delivery-payment">Paym<\/span>/);
    assert.doesNotMatch(writing,/Payment received/);
    const reloaded=render(delivered.world,JSON.parse(JSON.stringify(delivered.player)),{1:Date.now()});
    assert.match(reloaded,/<span class="delivery-payment">Payment received\.<\/span>/);
  }finally{await vite.close();}
});

test('photographic journal keeps a transparent physical frame and rotates the entire interactive notebook',async()=>{
  const asset=await readFile(new URL('../public/assets/desk/field-notebook.webp',import.meta.url));
  assert.equal(asset.subarray(0,4).toString(),'RIFF');
  assert.equal(asset.subarray(8,12).toString(),'WEBP');
  assert.equal(asset.subarray(12,16).toString(),'VP8X');
  assert.ok(asset[20]&0x10,'notebook silhouette must have alpha');
  const css=await readFile(new URL('../src/components/FieldDesk.css',import.meta.url),'utf8');
  const map=await readFile(new URL('../src/components/MapScreen.css',import.meta.url),'utf8');
  assert.match(css,/\.field-desk \{[^}]*--notebook-tilt: -3deg;[^}]*border-image: url\('\/assets\/desk\/field-notebook\.webp'\) 115 33 80 33 fill stretch;[^}]*transform: rotate\(var\(--notebook-tilt\)\)/);
  assert.match(css,/@media \(max-width: 620px\) \{\s*\.field-desk \{ --notebook-tilt: -1deg/);
  assert.match(css,/\.field-entries \{[^}]*overflow-y: auto/);
  assert.doesNotMatch(css,/notebook-paper\.webp|\.journal-layout::after/);
  assert.match(map,/\.atlas-objects > \.field-desk \{[^}]*top: 8%; left: -8%;/);
  // Fit both axes of the single tabletop sheet. Check the rotated book and
  // atlas bounds rather than a former independent journal-column width.
  const a=3*Math.PI/180, atlasAngle=1.7*Math.PI/180;
  const bookW=.84*760/1110, bookH=.84;
  const bookRotatedW=bookW*Math.cos(a)+bookH*Math.sin(a);
  const atlasRotated=Math.cos(atlasAngle)+Math.sin(atlasAngle);
  for(const [width,height] of [[2560,1440],[1920,1080],[1366,768],[1024,1000],[980,1300],[768,1024],[621,500]]){
    const deskWidth=width>980?Math.min(width*.64,width-340):width;
    const deskHeight=width>980?height:Math.max(700,height);
    const frameW=deskWidth*.976, frameH=deskHeight-height*.035-45;
    const side=Math.min((frameW-18)/1.13,(frameH-16)/1.035);
    const left=(frameW-side)/2+.04*side;
    const center=left+(-.08+bookW/2)*side;
    assert.ok(center-bookRotatedW*side/2>=0,'book left edge: '+width+'x'+height);
    assert.ok(left+(1+atlasRotated)*side/2<=frameW,'paper right edge: '+width+'x'+height);
    assert.ok(atlasRotated*side<=frameH,'paper vertical fit: '+width+'x'+height);
    assert.ok(-.08+bookW/2+bookRotatedW/2<.538,'book does not obscure printed town footprints');
  }
});
