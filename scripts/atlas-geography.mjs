// Original cartographic geography for the Serev Basin survey.
// All coordinates use the same continuous projection as the gameplay routes.
// Nothing here introduces a new traversable road or an interactable town.
const p=(x,y)=>({x,y});
const points=coords=>coords.map(([x,y])=>p(x,y));
const hash=(x,y,seed=0)=>{const n=Math.sin(x*127.1+y*311.7+seed*71.9)*43758.5453123;return n-Math.floor(n);};
const mix=(a,b,t)=>a+(b-a)*t;
const smooth=t=>t*t*(3-2*t);
function noise(x,y,seed){
  const a=Math.floor(x),b=Math.floor(y),u=smooth(x-a),v=smooth(y-b);
  return mix(mix(hash(a,b,seed),hash(a+1,b,seed),u),mix(hash(a,b+1,seed),hash(a+1,b+1,seed),u),v);
}
// Summit massifs are located away from the valley roads and inhabited floor.
// Contours below come from this elevation surface, not random decorative lines.
const summits=[
  [-.29,.20,.23,.22,1.08],[-.09,.07,.14,.18,.72],[-.45,.65,.27,.28,.92],
  [-.03,.62,.14,.19,1.03],[-.13,.96,.15,.20,.79],
  [.95,.27,.12,.18,.92],[1.13,.39,.16,.22,.78],
  [.80,.77,.10,.075,.43],[.36,.286,.082,.064,.35],[.40,.835,.10,.078,.30],
  [.58,-.025,.16,.07,.48],
];
function elevation(x,y){
  let z=.055+.028*noise(x*12,y*13,1);
  for(const [cx,cy,rx,ry,h] of summits){
    const d=((x-cx)/rx)**2+((y-cy)/ry)**2;
    z+=h*Math.exp(-d*1.5)*(.78+.38*noise(x*20,y*20,3)+.11*noise(x*52,y*52,9));
  }
  return z;
}
// Serev Wash drains the northern reservoir through the central valley;
// Drelan Wash and the Brook channel join downstream. Their seasonal floodplains and
// cultivated tracts are drawn from these same lines.
export const watercourses=[
  {name:'Serev Wash',width:4.4,coords:[[.41,-.065],[.369,-.023],[.375,.028],[.367,.061],[.372,.10],[.419,.134],[.46,.168],[.479,.207],[.507,.243],[.533,.292],[.555,.333],[.535,.374],[.52,.409],[.486,.445],[.458,.49],[.436,.544],[.414,.583],[.401,.634],[.425,.674],[.435,.723],[.461,.758],[.511,.801],[.55,.845],[.56,.883],[.588,.932],[.611,.992],[.59,1.065]]},
  {name:'Drelan Wash',width:1.9,coords:[[-.38,.32],[-.19,.335],[-.073,.36],[.04,.343],[.105,.378],[.188,.371],[.278,.386],[.342,.379],[.405,.393],[.465,.421],[.52,.409]]},
  {name:'Eshvann Channel',width:1.4,coords:[[-.34,.75],[-.24,.788],[-.135,.827],[-.03,.846],[.073,.848],[.16,.849],[.232,.857],[.32,.869],[.408,.889],[.482,.895],[.56,.883]]},
  {name:'Rulven Creek',width:1.2,coords:[[1.075,.015],[.988,.036],[.926,.048],[.845,.071],[.782,.085],[.71,.067],[.639,.046],[.568,.054],[.486,.071],[.423,.088],[.372,.10]]},
  {name:'Dry Creek',width:1.1,coords:[[1.095,.417],[.994,.421],[.914,.448],[.857,.487],[.813,.512],[.738,.51],[.675,.489],[.614,.479],[.552,.472],[.458,.49]]},
];
const rockExposures=[
  [[-.82,.02],[-.54,-.02],[-.36,.07],[-.20,.13],[-.14,.25],[-.24,.29],[-.38,.23],[-.55,.25],[-.72,.18]],
  [[-.7,.53],[-.52,.43],[-.31,.46],[-.18,.54],[-.14,.63],[-.21,.73],[-.44,.81],[-.62,.73]],
  [[-.14,.08],[.03,.034],[.146,.06],[.167,.131],[.095,.2],[-.017,.221],[-.122,.17]],
  [[.868,.172],[.968,.135],[1.12,.19],[1.12,.36],[1.005,.407],[.918,.347],[.88,.283]],
  [[-.035,.47],[.07,.465],[.103,.555],[.06,.675],[-.04,.715],[-.115,.633],[-.09,.53]],
  [[.727,.723],[.773,.685],[.835,.706],[.872,.76],[.84,.81],[.778,.804],[.737,.774]],
  [[.273,.819],[.34,.773],[.426,.78],[.461,.831],[.424,.869],[.31,.861]],
  [[-.12,.915],[.045,.906],[.09,.967],[.033,1.036],[-.19,1.055],[-.2,.972]],
];
const lakes=[
  {name:'North Cistern',shape:[[.355,-.04],[.399,-.048],[.436,-.029],[.421,-.005],[.393,.007],[.407,.026],[.386,.037],[.361,.025],[.361,.002],[.336,-.012]]},
  {name:'Ashkar Pan',shape:[[.949,.535],[.986,.542],[1.012,.566],[1.016,.601],[.984,.623],[.943,.606],[.93,.577],[.945,.563]]},
  {name:'West Saltpan',shape:[[-.548,.32],[-.489,.3],[-.445,.32],[-.455,.349],[-.43,.373],[-.482,.396],[-.544,.375],[-.578,.35]]},
];
// Pre-war minor roads: very fine, no interactive route trace. Ends at
// farm clusters, dead settlements, and the edge of this atlas sheet.
const minorRoads=[
  [[-.94,.095],[-.64,.12],[-.45,.17],[-.31,.214],[-.09,.243],[.15,.255]],
  [[-.79,.35],[-.66,.4],[-.55,.415],[-.43,.409],[-.29,.41],[-.07,.414],[.075,.405],[.196,.408],[.36,.405]],
  [[-.86,.7],[-.54,.69],[-.31,.729],[-.17,.775],[.03,.777],[.18,.87]],
  [[.31,.078],[.254,.045],[.197,.005],[.184,-.062]],
  [[.31,.078],[.325,.122],[.305,.178],[.279,.204],[.216,.209]],
  [[.80,.11],[.865,.092],[.929,.076],[1.075,.085]],
  [[.67,.20],[.741,.212],[.811,.236],[.877,.249],[.973,.278],[1.08,.287]],
  [[.15,.255],[.095,.282],[.017,.31],[-.1,.317]],
  [[.36,.405],[.357,.459],[.328,.488],[.288,.503]],
  [[.72,.352],[.81,.331],[.859,.366],[.857,.416],[.796,.424]],
  [[.20,.54],[.133,.57],[.109,.614],[.149,.647],[.231,.679],[.33,.73]],
  [[.82,.56],[.885,.55],[.929,.53],[1.07,.517]],
  [[.63,.70],[.576,.759],[.608,.817],[.67,.852],[.77,.90]],
  [[.18,.87],[.118,.904],[.049,.924],[-.092,.94]],
  [[.77,.90],[.856,.928],[.897,.981],[.903,1.07]],
  [[.33,.73],[.345,.792],[.315,.845],[.26,.881]],
  [[.48,.086],[.476,.035],[.506,-.04]],
  [[.553,.496],[.52,.553],[.535,.591],[.604,.628],[.656,.669]],
];
const surveySites=[
  [-.45,.17,'Relay 03'],[-.28,.411,'Dry Shaft'],[-.17,.775,'Old Gate'],[.305,.178,'Intake 4'],
  [.929,.076,'Relay 11'],[.811,.236,'Vent 7'],[.019,.31,'Dry Tank'],[.857,.416,'Old Quarry'],
  [.109,.614,'Casting Pit'],[.885,.55,'Salt Works'],[.608,.817,'Sluice 2'],[.049,.924,'Lower Weir'],
  [.897,.981,'Relay 18'],[.535,.591,'Stonebridge'],
];
const railway=[[-.6,.12],[-.377,.196],[-.14,.224],[.133,.27],[.12,.32],[.18,.401],[.226,.46],[.19,.55],[.214,.602],[.272,.683],[.314,.747],[.395,.759],[.487,.75],[.579,.734],[.644,.718],[.693,.765],[.719,.834],[.745,.913],[.84,1.05]];

// The broad primary highways form the old numbered regional road system.
// All other player routes are visibly mapped as secondary or unsealed roads.
export function roadClass(road){
  const id=[road.from,road.to].sort().join(':');
  const primary=new Set(['dusty_oasis:rust_town','iron_wells:rust_town','ash_depot:iron_wells','ash_depot:brookfield','bottle_cap_canyon:rust_town','bottle_cap_canyon:salt_flats','cinder_crossing:salt_flats','cinder_crossing:garrison','dunham:dusty_oasis','dunham:marlow','bottle_cap_canyon:marlow']);
  const unsealed=new Set(['brookfield:garrison','garrison:salt_flats','cinder_crossing:iron_wells']);
  return primary.has(id)?'primary':unsealed.has(id)?'unsealed':'secondary';
}
const esc=s=>s.replaceAll('&','&amp;').replaceAll('<','&lt;');
const fmt=n=>n.toFixed(2);
export function cartographicLayers(geometry,frame,size){
  const xy=q=>[(frame.left+q.x*frame.width)*size,(frame.top+q.y*frame.height)*size];
  const at=(x,y)=>xy(p(x,y));
  const pair=q=>xy(q).map(fmt).join(' ');
  const path=coords=>points(coords).map((q,i)=>(i?'L':'M')+pair(q)).join(' ');
  function curve(coords,closed=false){
    const ps=points(coords),n=ps.length;
    let s='M'+pair(ps[0]);
    for(let i=0;i<(closed?n:n-1);i++){
      const a=ps[closed?(i-1+n)%n:Math.max(0,i-1)],b=ps[i],c=ps[(i+1)%n],d=ps[closed?(i+2)%n:Math.min(n-1,i+2)];
      const c1=p(b.x+(c.x-a.x)/6,b.y+(c.y-a.y)/6),c2=p(c.x-(d.x-b.x)/6,c.y-(d.y-b.y)/6);
      s+=' C'+pair(c1)+' '+pair(c2)+' '+pair(c);
    }
    return s+(closed?' Z':'');
  }
  const makePath=(d,attr)=>'<path d="'+d+'" '+attr+'/>';
  const label=(str,x,y,attr='')=>{const [u,v]=at(x,y);return '<text x="'+fmt(u)+'" y="'+fmt(v)+'" '+attr+'>'+esc(str)+'</text>';};
  const lx=(.03-frame.left)/frame.width,rx=(.97-frame.left)/frame.width,ty=(.035-frame.top)/frame.height,by=(.965-frame.top)/frame.height;
  // Detailed land-cover boundaries are subdivided with correlated lateral
  // variations, so exposed strata follow irregular survey parcels, not blobs.
  function roughBoundary(coords,seed,amplitude=.014){
    const result=[];
    for(let i=0;i<coords.length;i++){
      const [ax,ay]=coords[i],[bx,by]=coords[(i+1)%coords.length];
      const len=Math.hypot(bx-ax,by-ay),count=Math.max(3,Math.ceil(len/.02));
      for(let j=0;j<count;j++){
        const t=j/count,offset=(hash(i*19+j,seed,8)-.5)*amplitude*Math.sin(Math.PI*t);
        result.push([mix(ax,bx,t)-(by-ay)/Math.max(.001,len)*offset,mix(ay,by,t)+(bx-ax)/Math.max(.001,len)*offset]);
      }
    }
    return result;
  }
  const polygonPath=coords=>path(coords)+' Z';
  const floodplain=(coords,base,seed)=>{
    const a=[],b=[];
    for(let i=0;i<coords.length;i++){
      const [x,y]=coords[i],prev=coords[Math.max(0,i-1)],next=coords[Math.min(coords.length-1,i+1)];
      const dx=next[0]-prev[0],dy=next[1]-prev[1],len=Math.hypot(dx,dy);
      const left=base*(.45+hash(i,seed,2)*.95),right=base*(.44+hash(i,seed,3)*1.15);
      a.push([x-dy/len*left,y+dx/len*left]);b.push([x+dy/len*right,y-dx/len*right]);
    }
    return curve([...a,...b.reverse()],true);
  };
  const mapClip='<clipPath id="map-field"><rect x="'+size*.03+'" y="'+size*.035+'" width="'+size*.94+'" height="'+size*.93+'"/></clipPath>';
  const factor=frame.width/.5; // geographic line weights keep on-screen legibility on each plate.
  const w=v=>fmt(v*factor);
  const geographicText='font-family="DejaVu Sans" fill="#817d66" font-size="'+w(10.2)+'" letter-spacing=".4"';
  // Marching squares over a coherent height field. Fine contours aid the
  // sense of actual relief rather than fake shaded decorative mountains.
  const step=.009;
  const minX=Math.floor(lx/step)*step,minY=Math.floor(ty/step)*step;
  const nx=Math.ceil((rx-minX)/step),ny=Math.ceil((by-minY)/step);
  const grid=Array.from({length:ny+1},(_,j)=>Array.from({length:nx+1},(_,i)=>elevation(minX+i*step,minY+j*step)));
  const contours=[];
  for(const level of [.23,.32,.42,.54,.67,.81,.96,1.12]){
    let d='';
    for(let j=0;j<ny;j++)for(let i=0;i<nx;i++){
      const vals=[grid[j][i],grid[j][i+1],grid[j+1][i+1],grid[j+1][i]];
      const corners=[p(minX+i*step,minY+j*step),p(minX+(i+1)*step,minY+j*step),p(minX+(i+1)*step,minY+(j+1)*step),p(minX+i*step,minY+(j+1)*step)];
      const cuts=[];
      for(let k=0;k<4;k++){
        const m=(k+1)%4;if((vals[k]>=level)===(vals[m]>=level))continue;
        const t=(level-vals[k])/(vals[m]-vals[k]);
        cuts.push(p(mix(corners[k].x,corners[m].x,t),mix(corners[k].y,corners[m].y,t)));
      }
      for(let k=0;k+1<cuts.length;k+=2)d+='M'+pair(cuts[k])+' L'+pair(cuts[k+1])+' ';
    }
    contours.push(makePath(d,'fill="none" stroke="#a39b7c" stroke-width="'+w(level===.54?1.1:.70)+'" opacity="'+(level===.54?.67:.45)+'" stroke-linecap="round"'));
  }
  const rockInk=rockExposures.map((coords,i)=>makePath(polygonPath(roughBoundary(coords,i,.02)),'fill="'+['#d3c0a2','#c4b498','#d5c9af'][i%3]+'" stroke="#b2a087" stroke-width="'+w(.5)+'" opacity=".57"')).join('');
  const plains=watercourses.slice(0,3).map((river,i)=>makePath(floodplain(river.coords,i===0?.033:.014,i),'fill="#d6c7a7" opacity=".49"')).join('');
  const fields=[];
  // Irregular small cultivated parcels near the river (not checkerboard towns).
  for(const [x,y,dx,dy] of [[.28,.127,.1,.064],[.592,.31,.08,.07],[.59,.39,.095,.056],[.295,.48,.075,.056],[.26,.812,.075,.04],[.45,.78,.075,.05],[-.18,.355,.18,.07],[.68,.07,.08,.04]]){
    for(let j=0;j<4;j++)for(let i=0;i<5;i++){
      const a=x+dx*(i/5-.5),b=y+dy*(j/4-.5),rw=dx*.16,rh=dy*.205;
      if(hash(i+x,j+y,2)>.13) fields.push(makePath('M'+pair(p(a,b))+' L'+pair(p(a+rw,b-.002))+' L'+pair(p(a+rw*.92,b+rh))+' L'+pair(p(a+.002,b+rh*.96))+' Z','fill="'+(['#dfd5b1','#cccaab','#e9e2c8'][Math.floor(hash(i,j,5)*3)])+'" stroke="#b9ab92" stroke-width="'+w(.45)+'" opacity=".67"'));
    }
  }
  const water=watercourses.map(r=>makePath(curve(r.coords),'fill="none" stroke="#7ea1ad" stroke-width="'+w(r.width)+'" stroke-linecap="round" stroke-linejoin="round" opacity=".83"'+(r.width<2?' stroke-dasharray="'+w(4)+' '+w(3)+'"':'')+'')).join('')+
    lakes.map((l,i)=>makePath(polygonPath(roughBoundary(l.shape,i+12,.009)),'fill="#a4bbc2" stroke="#7e9aa6" stroke-width="'+w(.9)+'" opacity=".78"')).join('');
  const secondary=minorRoads.map(coords=>makePath(curve(coords),'fill="none" stroke="#a9a99d" stroke-width="'+w(1.1)+'" stroke-linecap="round" opacity=".72"')).join('');
  const rail=makePath(curve(railway),'fill="none" stroke="#85857d" stroke-width="'+w(1.15)+'" opacity=".82"')+
    makePath(curve(railway),'fill="none" stroke="#85857d" stroke-width="'+w(4.1)+'" stroke-dasharray="'+w(1.05)+' '+w(5.8)+'" opacity=".72"');
  const smallTowns=surveySites.map(([x,y,name],index)=>{
    const [u,v]=at(x,y),blocks=[[-2,-1],[2,1],[-1,3]].map(([dx,dy],i)=>'<rect x="'+fmt(u+dx*factor)+'" y="'+fmt(v+dy*factor)+'" width="'+w(2.2+(i%2))+'" height="'+w(2.6)+'" fill="#a29d8e"/>').join('');
    const anchor=index%2?'start':'end',labelX=x+(index%2?.015:-.013);
    const edge=labelX+(anchor==='start'?name.length*.006:-name.length*.006);
    return '<g opacity=" .83">'+blocks+(edge>lx&&edge<rx?label(name,labelX,y+.013,geographicText+' text-anchor="'+anchor+'"'):'')+'</g>';
  }).join('');
  const towns=geometry.towns.map((town,index)=>{
    const polygon=town.outline.map(q=>xy(q).map(fmt).join(',')).join(' ');
    const [cx,cy]=xy(town.center),bw=town.width*frame.width*size,bh=town.height*frame.height*size,clip='town-'+index;
    // Variable block plans and street orientations. Long rail/depot footprints
    // use very different blocks from hillside villages and larger market towns.
    const cols=[13,8,5,11,8,12,6,10,6,8,5,10][index],rows=[8,6,4,5,4,9,4,7,4,6,4,8][index];
    const blocks=[];
    const angle=[-7,17,-21,6,-8,-15,12,10,7,-9,25,-12][index];
    for(let j=0;j<rows;j++)for(let i=0;i<cols;i++){
      const dw=bw/cols,dh=bh/rows;
      const a=cx-bw/2+i*dw+dw*(.06+hash(i,j,index)*.11),b=cy-bh/2+j*dh+dh*(.06+hash(j,i,index+22)*.13);
      const r=hash(i,j,index+3);
      if(r<.10||(i===Math.floor(cols/2)&&j%3!==1))continue;
      const fill=r>.79?'#bbb9ae':r>.46?'#cbc9be':'#d4d0c3';
      blocks.push('<rect x="'+fmt(a)+'" y="'+fmt(b)+'" width="'+fmt(dw*(.61+hash(i,j,index+63)*.2))+'" height="'+fmt(dh*(.55+hash(j,i,index+75)*.20))+'" fill="'+fill+'"/>');
    }
    return '<defs><clipPath id="'+clip+'"><polygon points="'+polygon+'"/></clipPath></defs><polygon points="'+polygon+'" fill="#f1eee7" stroke="#929184" stroke-width="'+w(.9)+'" stroke-linejoin="round"/><g clip-path="url(#'+clip+')"><g transform="rotate('+angle+' '+fmt(cx)+' '+fmt(cy)+')">'+blocks.join('')+'</g></g>';
  }).join('');
  const highway=geometry.roads.map(r=>({d:r.points.map((q,i)=>(i?'L':'M')+pair(q)).join(' '),kind:roadClass(r)}));
  const roadCasing={primary:[5.2,'#a78358'],secondary:[3.9,'#999387'],unsealed:[3.15,'#aa987e']};
  const roadCenter={primary:[3.3,'#e5c58b'],secondary:[2.1,'#f0e5c9'],unsealed:[1.75,'#e6d7b9']};
  const highways=(['unsealed','secondary','primary']).map(kind=>{
    const list=highway.filter(r=>r.kind===kind);
    const stroke=(r,[width,color])=>makePath(r.d,'fill="none" stroke="'+color+'" stroke-width="'+w(width)+'" stroke-linecap="round" stroke-linejoin="round"');
    return list.map(r=>stroke(r,roadCasing[kind])).join('')+list.map(r=>stroke(r,roadCenter[kind])).join('');
  }).join('');
  // The path geometry used for radio annotations and travel is the exact
  // surveyed road centerline. Draw bridge parapets where it crosses water.
  function sampledCurve(coords){
    const ps=points(coords),out=[ps[0]];
    for(let i=0;i<ps.length-1;i++){
      const a=ps[Math.max(0,i-1)],b=ps[i],c=ps[i+1],d=ps[Math.min(ps.length-1,i+2)];
      for(let k=1;k<=8;k++){
        const t=k/8,t2=t*t,t3=t2*t;
        const sample=axis=>.5*((2*b[axis])+(-a[axis]+c[axis])*t+(2*a[axis]-5*b[axis]+4*c[axis]-d[axis])*t2+(-a[axis]+3*b[axis]-3*c[axis]+d[axis])*t3);
        out.push(p(sample('x'),sample('y')));
      }
    }
    return out;
  }
  function crossing(a,b,c,d){
    const dx=b.x-a.x,dy=b.y-a.y,ex=d.x-c.x,ey=d.y-c.y,det=dx*ey-dy*ex;
    if(Math.abs(det)<1e-9)return null;
    const t=((c.x-a.x)*ey-(c.y-a.y)*ex)/det,u=((c.x-a.x)*dy-(c.y-a.y)*dx)/det;
    return t>=0&&t<=1&&u>=0&&u<=1?p(a.x+t*dx,a.y+t*dy):null;
  }
  const bridges=[];
  for(const r of geometry.roads)for(const river of watercourses.slice(0,3)){
    const rp=sampledCurve(river.coords);
    for(let i=1;i<r.points.length;i++)for(let j=1;j<rp.length;j++){
      const a=r.points[i-1],b=r.points[i],q=crossing(a,b,rp[j-1],rp[j]);if(!q)continue;
      const [x,y]=xy(q),[ax,ay]=xy(a),[bx,by]=xy(b),dx=bx-ax,dy=by-ay,len=Math.hypot(dx,dy);
      if(bridges.some(v=>Math.hypot(v.x-x,v.y-y)<6*factor))continue;
      const ux=dx/len,uy=dy/len,half=(river.width>3?5.0:3.2)*factor,offset=3.5*factor;
      const sides=[-1,1].map(sign=>{
        const sx=x-sign*uy*offset,sy=y+sign*ux*offset;
        return '<path d="M'+fmt(sx-ux*half)+' '+fmt(sy-uy*half)+' L'+fmt(sx+ux*half)+' '+fmt(sy+uy*half)+'" stroke="#797b70" stroke-width="'+w(.85)+'" fill="none"/>';
      }).join('');
      bridges.push({x,y,sides});
    }
  }
  const bridgeInk=bridges.map(b=>b.sides).join('');
  // Where old highways cross without a town, the survey marks an overpass.
  // This is deliberately NOT an additional connection in the game graph.
  const overpasses=[];
  for(let i=0;i<geometry.roads.length;i++)for(let j=i+1;j<geometry.roads.length;j++){
    const a=geometry.roads[i],b=geometry.roads[j];
    if([a.from,a.to].some(id=>id===b.from||id===b.to))continue;
    for(let k=1;k<a.points.length;k++)for(let l=1;l<b.points.length;l++){
      const q=crossing(a.points[k-1],a.points[k],b.points[l-1],b.points[l]);
      if(!q)continue;
      const [x,y]=xy(q),[ax,ay]=xy(a.points[k-1]),[bx,by]=xy(a.points[k]),dx=bx-ax,dy=by-ay,len=Math.hypot(dx,dy);
      const ux=dx/len,uy=dy/len,half=6.7*factor;
      const d='M'+fmt(x-ux*half)+' '+fmt(y-uy*half)+' L'+fmt(x+ux*half)+' '+fmt(y+uy*half);
      const kind=roadClass(a);
      overpasses.push(makePath(d,'fill="none" stroke="'+roadCasing[kind][1]+'" stroke-width="'+w(roadCasing[kind][0]+1.6)+'"')+
        makePath(d,'fill="none" stroke="'+roadCenter[kind][1]+'" stroke-width="'+w(roadCenter[kind][0])+'"'));
    }
  }
  // Old road number shields: use actual points on selected printed curves.
  const numberIds=[['dusty_oasis','rust_town','18',.46],['rust_town','iron_wells','18',.57],['ash_depot','brookfield','18',.48],['rust_town','bottle_cap_canyon','42',.48],['bottle_cap_canyon','salt_flats','42',.58],['dunham','dusty_oasis','6',.47],['cinder_crossing','garrison','42',.56]];
  const shields=numberIds.map(([a,b,n,t])=>{
    const r=geometry.roads.find(r=>[r.from,r.to].includes(a)&&[r.from,r.to].includes(b));
    const q=r.points[Math.round((r.points.length-1)*t)],[x,y]=xy(q);
    return '<g opacity=".85"><rect x="'+fmt(x-9*factor)+'" y="'+fmt(y-6.2*factor)+'" width="'+w(18)+'" height="'+w(12.4)+'" rx="'+w(1.6)+'" fill="#f0dfad" stroke="#a99269" stroke-width="'+w(.7)+'"/><text x="'+fmt(x)+'" y="'+fmt(y+3.4*factor)+'" text-anchor="middle" font-family="DejaVu Sans" font-size="'+w(9.6)+'" fill="#776347">'+n+'</text></g>';
  }).join('');
  const waterText='font-family="DejaVu Serif" font-style="italic" fill="#6b8b9b" font-size="'+w(12)+'"';
  const naturalLabels=label('Serev Wash',.459,.557,waterText+' transform="rotate(-66 '+at(.459,.557).join(' ')+')"')
    +label('Drelan',.08,.363,waterText)
    +label('Ashkar Pan',.921,.625,waterText+' text-anchor="middle"')
    +label('S E R E V   B A S I N',.47,.627,'font-family="DejaVu Sans" fill="#a2a087" font-size="'+w(13.5)+'" text-anchor="middle" opacity=".77"')
    +(lx<-.1?label('Ash Ridge',-.055,.585,geographicText+' font-style="italic"'):'')
    +label('Dry Hills',.95,.315,geographicText+' font-style="italic" text-anchor="middle"')
    +label('West Saltpan',-.52,.41,waterText)
    +label('North Cistern',.47,.027,waterText);
  const gridLines=[];
  for(let x=Math.ceil(lx/.2)*.2;x<rx;x+=.2)gridLines.push(makePath(path([[x,ty],[x,by]]),'stroke="#a7a99a" stroke-width=".65" opacity=".32"'));
  for(let y=Math.ceil(ty/.15)*.15;y<by;y+=.15)gridLines.push(makePath(path([[lx,y],[rx,y]]),'stroke="#a7a99a" stroke-width=".65" opacity=".32"'));
  const [scaleX,scaleY]=[size*.065,size*.945];
  const scaleLen=size*frame.width*.125; // 8 km per 0.125 normalized map units.
  const scale='<g font-family="DejaVu Sans" font-size="'+w(10.5)+'" fill="#666858" opacity=".85">'+
    '<text x="'+scaleX+'" y="'+(scaleY-12)+'">0</text><text x="'+(scaleX+scaleLen/2)+'" y="'+(scaleY-12)+'" text-anchor="middle">4</text><text x="'+(scaleX+scaleLen)+'" y="'+(scaleY-12)+'" text-anchor="end">8 km</text>'+
    '<rect x="'+scaleX+'" y="'+(scaleY-5)+'" width="'+scaleLen+'" height="'+w(4)+'" fill="#fff" stroke="#747568" stroke-width="1"/><rect x="'+scaleX+'" y="'+(scaleY-5)+'" width="'+scaleLen/2+'" height="'+w(4)+'" fill="#747568"/></g>';
  const header='<text x="'+size*.06+'" y="'+size*.056+'" font-family="DejaVu Sans" font-weight="bold" font-size="'+w(16)+'" letter-spacing="1.8" fill="#787867">SEREV BASIN</text>'+
    '<text x="'+size*.06+'" y="'+size*.068+'" font-family="DejaVu Sans" font-size="'+w(8.8)+'" letter-spacing=".9" fill="#8e8a77">FREIGHT ROUTE SURVEY</text>';
  const north='<g transform="translate('+size*.94+' '+size*.07+')" fill="#77796b" opacity=".8"><path d="M0 -19 L-4 -4 L0 -8 L4 -4 Z"/><text y="-24" text-anchor="middle" font-family="DejaVu Sans" font-size="11">N</text></g>';
  return '<defs>'+mapClip+'</defs><g clip-path="url(#map-field)">'+rockInk+plains+fields.join('')+contours.join('')+gridLines.join('')+water+secondary+rail+smallTowns+towns+highways+bridgeInk+overpasses.join('')+shields+naturalLabels+'</g>'+
    '<rect x="'+size*.03+'" y="'+size*.035+'" width="'+size*.94+'" height="'+size*.93+'" stroke="#a4a28d" stroke-width="1.1" opacity=".48" fill="none"/>'+header+scale+north;
}
