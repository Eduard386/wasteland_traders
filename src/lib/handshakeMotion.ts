// Presentation only. Coordinates are fractions of the portrait stage;
// roll is in radians and depth is a small perspective change.
export const HANDSHAKE_MS = 3000;
type Motion = readonly [x:number,y:number,roll:number,bend:number,depth:number];
type Key = readonly [ms:number,...Motion];
export type HandshakePose = 'upper' | 'lower' | 'contact' | 'clasp';
export type HandshakeLayer = {pose:HandshakePose;opacity:number;motion:Motion};

const upper: readonly Key[] = [
  [0,-.16,-.66,.20,.08,.96],
  [180,-.15,-.56,.18,.10,.97],
  [430,-.07,-.34,-.06,.07,.99],
  [700,.015,-.12,-.12,-.045,1.015],
  [940,.055,.04,.025,0,1.025],
  [1100,.06,.055,.04,0,1.02],
  [2140,.055,.04,.025,0,1.02],
  [2320,.035,-.015,-.055,.035,1.02],
  [2490,-.04,-.19,-.20,.07,1.00],
  [2730,-.13,-.43,-.08,.10,.98],
  [3000,-.22,-.70,.19,.08,.96],
];
const lower: readonly Key[] = [
  [0,.16,.69,-.19,-.06,.96],
  [110,.17,.66,-.19,-.07,.96],
  [350,.14,.48,-.15,-.08,.98],
  [620,.04,.21,.11,.05,1.01],
  [930,-.055,-.035,-.025,0,1.025],
  [1100,-.065,-.05,-.01,0,1.02],
  [2140,-.055,-.035,-.025,0,1.02],
  [2310,-.02,.035,.09,-.05,1.025],
  [2500,.06,.22,.18,-.075,1.01],
  [2760,.18,.48,.035,-.08,.98],
  [3000,.23,.72,-.15,-.05,.96],
];
const paired: readonly Key[] = [
  [900,.005,.015,.005,0,1.02],
  [1070,.018,-.012,-.055,.012,1.025],
  [1210,-.005,-.028,-.09,.034,1.035],
  [1370,-.04,.038,.11,-.045,1.005],
  [1560,.035,-.033,-.10,.04,1.04],
  [1740,-.027,.025,.082,-.028,1.008],
  [1910,.022,-.014,-.055,.025,1.025],
  [2080,.004,.006,.016,-.01,1.015],
  [2250,.002,.017,.025,0,1.015],
  [2390,.005,.026,.03,0,1.01],
];

// Use time-aware cubic Hermite interpolation: nonzero velocity carries
// through each intermediate key rather than stopping at every pose.
function curve(keys:readonly Key[],at:number):Motion {
  if(at<=keys[0][0])return keys[0].slice(1) as unknown as Motion;
  if(at>=keys.at(-1)![0])return keys.at(-1)!.slice(1) as unknown as Motion;
  const i=keys.findIndex(key=>key[0]>at)-1;
  const a=keys[i],b=keys[i+1],p=keys[Math.max(i-1,0)],n=keys[Math.min(i+2,keys.length-1)];
  const dt=b[0]-a[0],u=(at-a[0])/dt,u2=u*u,u3=u2*u;
  return [1,2,3,4,5].map(j=>{
    const m0=(b[j]-p[j])/(b[0]-p[0])*dt;
    const m1=(n[j]-a[j])/(n[0]-a[0])*dt;
    return (2*u3-3*u2+1)*a[j]+(u3-2*u2+u)*m0+(-2*u3+3*u2)*b[j]+(u3-u2)*m1;
  }) as unknown as Motion;
}
function ramp(at:number,start:number,end:number){
  const u=Math.max(0,Math.min(1,(at-start)/(end-start)));
  return u*u*(3-2*u);
}

// Six transitions, independently curved approaches and retreats. Keep the
// new grip moving during the whole spoken confirmation; no held still pose.
export function handshakeLayers(at:number):HandshakeLayer[]{
  if(at<0||at>=HANDSHAKE_MS)return [];
  const joined=ramp(at,930,1080)*(1-ramp(at,2180,2330));
  const closed=ramp(at,1075,1210)*(1-ramp(at,2020,2170));
  const split=1-joined;
  const layers:HandshakeLayer[]=[
    {pose:'upper',opacity:split,motion:curve(upper,at)},
    {pose:'lower',opacity:split,motion:curve(lower,at)},
    {pose:'contact',opacity:joined*(1-closed),motion:curve(paired,at)},
    {pose:'clasp',opacity:joined*closed,motion:curve(paired,at)},
  ];
  return layers.filter(layer=>layer.opacity>0.001);
}
