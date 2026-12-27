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
    const gaps=geometry.towns.map(({gap})=>{
      const [x,y]=xy(gap);
      return `<rect x="${x}" y="${y}" width="${gap.width*frame.width*size}" height="${gap.height*frame.height*size}" fill="#ffffff"/>`;
    }).join('');
    // Muted double-line highway ink; white is neutral in Multiply, including
    // the gaps. Both printing and the original paper's wear remain visible.
    const svg=`<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}"><rect width="100%" height="100%" fill="#fff"/><g fill="none" stroke="#8c795f" stroke-width="5.4" stroke-linecap="round" stroke-linejoin="round" opacity=".9">${paths}</g><g fill="none" stroke="#d6bf99" stroke-width="2.7" stroke-linecap="round" stroke-linejoin="round">${paths}</g>${gaps}</svg>`;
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
