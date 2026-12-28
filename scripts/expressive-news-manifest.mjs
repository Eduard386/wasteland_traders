// Regenerate the exact per-character scripts; assets remain recorded AI takes,
// not browser TTS. Each route is one complete spoken sentence.
import {readFileSync,writeFileSync} from 'node:fs';
import {createWorldGraph} from '../src/lib/graph.ts';
const events=JSON.parse(readFileSync(new URL('./news-event-script.json',import.meta.url),'utf8'));
const graph=createWorldGraph();
const names=Object.fromEntries(graph.cities.map(c=>[c.id,c.name]));
const voices=['male1','female1','male2','female2'];
const materials={water:'water',food:'food',fuel:'fuel',ammo:'ammunition',scrap:'spare parts',medicine:'medicine'};
const replies=[
 ['neutral-1','[intrigued, a quick rise] Really?','Really?'],
 ['neutral-2','[interested, thoughtful] Well, that’s worth remembering.','Well, that’s worth remembering.'],
 ['neutral-3','[quiet, alert] Huh. Good to know.','Huh. Good to know.'],
 ['neutral-4','[surprised, curious] No kidding!','No kidding!'],
 ['bad-1','[shocked and worried] Damn. That’s bad news.','Damn. That’s bad news.'],
 ['bad-2','[anxious, breath catches] Oh, that doesn’t sound good.','Oh, that doesn’t sound good.'],
 ['bad-3','[grim sympathy] Hell, I hope they pull through.','Hell, I hope they pull through.'],
 ['good-1','[genuine delighted relief] Well, that’s a relief!','Well, that’s a relief!'],
 ['good-2','[warm, surprised laugh in voice] Now that’s good news!','Now that’s good news!'],
 ['good-3','[pleased, upbeat] Ah, finally!','Ah, finally!'],
];
const routeStyles=[
 (a,b)=>`Hey, I spotted a caravan heading from ${a} to ${b}!`,
 (a,b)=>`Guess what? I saw a caravan going from ${a} to ${b}!`,
 (a,b)=>`Listen, there was a caravan on its way from ${a} to ${b}.`,
 (a,b)=>`I saw a caravan leave ${a} for ${b}. No kidding!`,
];
const routeCues=[
 'animated and confidential, rough excited emphasis, a quick rush and falling finish',
 'wide-eyed surprise and excited gossip, bright pitch leap, lively and intimate',
 'a little breathless with discovery, amused curiosity, natural uneven rhythm',
 'insistent, a sharp attention-getting onset then a conspiratorial aside',
];
const cityStyles=[
 x=>`Hey, some news out of ${x}.`,
 x=>`Did you hear about ${x}?`,
 x=>`Oh, I heard something from ${x}.`,
 x=>`Listen, word from ${x}.`,
];
const cargoStyles=[
 x=>`They were hauling ${x}, wouldn't you know it!`,
 x=>`And get this, they were carrying ${x}!`,
 x=>`Turns out they had a load of ${x}.`,
 x=>`Their cargo? It was ${x}!`,
];
function mood(key){
 if(/^(scarce|breakdown-started|drought-started|epidemic-started|fire-started|fire-good|convoy-sick)/.test(key))return ['worried, alarmed, breath catches, stressed words, genuinely upset','Damn, '];
 if(/^(abundant|recovered|breakdown-ended|drought-ended|epidemic-ended|fire-ended|harvest-started)/.test(key))return ['relief and excitement, lifts pitch on good news, a smile in the voice','Well, '];
 if(/^(normal|harvest-ended)/.test(key))return ['disappointed, a rueful downward turn, no announcer rhythm','Ah, '];
 return ['curious and engaged, as a conversation',''];
}
function tim(rows){
 let pos=0;
 return {rows:rows.map(({key,phrase,cue})=>{
 // Allocate enough for dramatic phrasing plus a full quiet gap. Not a
 // metronome: each attempt is directed as a fresh thought.
 const words=phrase.split(/\s+/).length;
 const duration=Math.ceil(Math.max(1.15,words*.295+.48)*10)/10;
 const slot= Math.ceil((duration+.85)*10)/10;
 const row={key,phrase,cue,slotStart:+pos.toFixed(2),start:+(pos+.16).toFixed(2),end:+(pos+.16+duration).toFixed(2),slotEnd:+(pos+slot).toFixed(2)};
 pos+=slot;
 return row;
 }),seconds:+pos.toFixed(1)};
}
const result={};
for(const [i,voice] of voices.entries()){
 const routeRows=graph.roads.flatMap(({from,to})=>[[from,to],[to,from]]).map(([a,b])=>({key:`route-${a}-${b}`,phrase:routeStyles[i](names[a],names[b]),cue:routeCues[i]}));
 const cargos=Object.entries(materials).map(([key,text])=>({key:'cargo-'+key,phrase:cargoStyles[i](text),cue:routeCues[i]+', deliver like the surprising detail of the preceding sighting'}));
 const answerRows=replies.map(([key,directed,phrase])=>({key:'reply-'+key,phrase,cue:directed.match(/^\[([^\]]+)\]/)[1]}));
 const cityRows=graph.cities.map(city=>({key:'city-'+city.id,phrase:cityStyles[i](city.name),cue:'draw in the other person, confidential, curious, a pitch lift on the name'}));
 const eventRows=events.map(({key,phrase})=>{
  let [cue,lead]=mood(key);
  // Keep facts intact, but do not deliver them like a bulletin.
  // Lead-ins vary by character; emphatic punctuation directs a real reaction.
  if(i===1 && lead==='Damn, ')lead='Oh no, ';
  if(i===2 && lead==='Well, ')lead='Ah, ';
  if(i===3 && lead==='Damn, ')lead='Look, ';
  if(lead)phrase=lead+phrase[0].toLowerCase()+phrase.slice(1);
  if(/^(abundant|recovered|scarce|harvest-started)/.test(key))phrase=phrase.replace(/\.$/,'!');
  return {key,phrase,cue};
 });
 // Packs under the 180-second limit. Their line keys and timings are stable.
 const raw=[routeRows.slice(0,21),[...routeRows.slice(21),...cargos,...answerRows], [...cityRows,...eventRows.slice(0,24)],eventRows.slice(24)];
 result[voice]=raw.map(tim);
 if(result[voice].some(p=>p.seconds>177))throw Error(voice+': pack too long: '+result[voice].map(p=>p.seconds));
}
writeFileSync(new URL('./expressive-news-manifest.json',import.meta.url),JSON.stringify(result,null,2)+'\n');
console.log(Object.fromEntries(voices.map(v=>[v,result[v].map(p=>[p.rows.length,p.seconds])])));
