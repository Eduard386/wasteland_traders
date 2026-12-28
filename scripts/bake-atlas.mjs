// Deterministic print production. Requires Node 24+, Inkscape and ImageMagick 7.
// Run from repo root: node scripts/bake-atlas.mjs
// The weathered blank sheet is the source plate; the road ink is multiplied
// into it and saved as pixels, not drawn by the browser.
import { createWorldGraph } from '../src/lib/graph.ts';
import { atlasPrintGeometry } from '../src/lib/atlasLayout.ts';
import { createHash } from 'node:crypto';
import { mkdtempSync, writeFileSync, rmSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
const root=fileURLToPath(new URL('../',import.meta.url));
const dir=join(root,'public','assets','desk');
const size=1152;
const geometry=atlasPrintGeometry(createWorldGraph());
const hash=value=>createHash('sha256').update(value).digest('hex');
const assets={};
const source=join(dir,'road-atlas.webp');
const work=mkdtempSync(join(tmpdir(),'atlas-press-'));
const magick=(...args)=>execFileSync('magick',args,{stdio:'inherit'});
try {
  for(const [key,frame] of Object.entries(geometry.fields)){
    const xy=p=>[(frame.left+p.x*frame.width)*size,(frame.top+p.y*frame.height)*size];
    const paths=geometry.roads.map(road=>{
      return '<path d="'+road.points.map((p,i)=>`${i?'L':'M'} ${xy(p).join(' ')}`).join(' ')+'"/>';
    }).join('');
    // Irregular settlement silhouettes represent built-up land, with
    // individual blocks and local streets clipped into every footprint.
    // The roads connect through their centers, as on a printed street atlas.
    const towns=geometry.towns.map((town,index)=>{
      const polygon=town.outline.map(p=>xy(p).join(',')).join(' ');
      const [left,top]=xy({x:town.center.x-town.width/2,y:town.center.y-town.height/2});
      const w=town.width*frame.width*size,h=town.height*frame.height*size;
      const clip='built-'+index;
      const blocks=[];
      for(let row=0;row<5;row++)for(let col=0;col<5;col++){
        const shift=((row+col+index)%3-1)*.014;
        blocks.push(`<rect x="${left+w*(.02+col*.2+shift)}" y="${top+h*(.015+row*.2)}" width="${w*(.13+(index+row+col)%3*.012)}" height="${h*(.12+(index+col)%3*.013)}" fill="${(row+col+index)%4===0?'#a9afa6':'#c5c4b9'}"/>`);
      }
      return `<defs><clipPath id="${clip}"><polygon points="${polygon}"/></clipPath></defs><polygon points="${polygon}" fill="#f1eee4" stroke="#797e73" stroke-width="1.25" stroke-linejoin="round"/><g clip-path="url(#${clip})" opacity=".72">${blocks.join('')}</g>`;
    }).join('');
    // White remains neutral in Multiply. The ink is muted and fine, so the
    // existing paper's folds and wear remain visible even inside town areas.
    const svg=`<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}"><rect width="100%" height="100%" fill="#fff"/>${towns}<g fill="none" stroke="#8e826e" stroke-width="4.1" stroke-linecap="round" stroke-linejoin="round" opacity=".93">${paths}</g><g fill="none" stroke="#dcc8a4" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">${paths}</g></svg>`;
    const plate=join(work,key+'.svg'),ink=join(work,key+'.png');
    writeFileSync(plate,svg);
    execFileSync('inkscape',[plate,'--export-type=png','--export-filename='+ink],{stdio:'inherit'});
    // Reapply the original alpha channel so no transparent ragged edge
    // becomes a rectangular white border in the finished atlas.
    const dest=join(dir,`atlas-${key}.webp`);
    magick(source,ink,'-compose','Multiply','-composite','(',source,'-alpha','extract',')','-compose','CopyOpacity','-composite','-quality','88',dest);
    assets[`atlas-${key}.webp`]=hash(readFileSync(dest));
  }
  writeFileSync(join(dir,'atlas-manifest.json'),JSON.stringify({geometry:hash(JSON.stringify(geometry)),assets},null,2)+'\n');
} finally { rmSync(work,{recursive:true,force:true}); }
