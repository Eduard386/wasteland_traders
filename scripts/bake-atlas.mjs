// Deterministic print production. Requires Node 24+, Inkscape and ImageMagick 7.
// Run from repo root: node scripts/bake-atlas.mjs
// Landscape, buildings, minor roads, railway, and graph roads share the same
// projection. All are ink baked into an authentic weathered paper substrate.
import { createWorldGraph } from '../src/lib/graph.ts';
import { atlasPrintGeometry } from '../src/lib/atlasLayout.ts';
import { cartographicLayers } from './atlas-geography.mjs';
import { createHash } from 'node:crypto';
import { mkdtempSync, writeFileSync, rmSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
const root=fileURLToPath(new URL('../',import.meta.url));
const dir=join(root,'public','assets','desk');
const size=1600;
const geometry=atlasPrintGeometry(createWorldGraph());
const hash=value=>createHash('sha256').update(value).digest('hex');
const assets={};
const source=join(dir,'road-atlas.webp');
const work=mkdtempSync(join(tmpdir(),'atlas-press-'));
const magick=(...args)=>execFileSync('magick',args,{stdio:'inherit'});
try {
  for(const [key,frame] of Object.entries(geometry.fields)){
    const svg='<svg xmlns="http://www.w3.org/2000/svg" width="'+size+'" height="'+size+'" viewBox="0 0 '+size+' '+size+'"><rect width="100%" height="100%" fill="#fff"/>'+cartographicLayers(geometry,frame,size)+'</svg>';
    const plate=join(work,key+'.svg'),ink=join(work,key+'.png');
    writeFileSync(plate,svg);
    execFileSync('inkscape',[plate,'--export-type=png','--export-filename='+ink],{stdio:'inherit'});
    const dest=join(dir,'atlas-'+key+'.webp');
    magick(source,ink,'-compose','Multiply','-composite','(',source,'-alpha','extract',')','-compose','CopyOpacity','-composite','-quality','86',dest);
    assets['atlas-'+key+'.webp']=hash(readFileSync(dest));
    // For the bound notebook, use the exact same survey ink without the
    // loose atlas's baked folds, tears or paper. CSS prints it on the book page.
    if(key==='phone'){
      const book=join(dir,'atlas-book.webp');
      magick(ink,'-alpha','off','-quality','90',book);
      assets['atlas-book.webp']=hash(readFileSync(book));
    }
  }
  const survey=hash(readFileSync(join(root,'scripts','atlas-geography.mjs')));
  writeFileSync(join(dir,'atlas-manifest.json'),JSON.stringify({geometry:hash(JSON.stringify(geometry)),survey,substrate:hash(readFileSync(source)),assets},null,2)+'\n');
} finally { rmSync(work,{recursive:true,force:true}); }
