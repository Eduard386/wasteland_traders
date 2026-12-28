import { useEffect, useRef } from 'react';
import { createPortal, preload } from 'react-dom';
import { getAssetPath } from '../utils/assets';
import { HANDSHAKE_MS, handshakeLayers, type HandshakeLayer, type HandshakePose } from '../lib/handshakeMotion';
import './TradeHandshake.css';

const photos = {
  open: getAssetPath('barter/handshake-open.webp'),
  contact: getAssetPath('barter/handshake-contact.webp'),
  clasp: getAssetPath('barter/handshake-clasp.webp'),
};
const W=1024,H=1536;
type Poses=Record<HandshakePose,CanvasImageSource>;

function loadPhoto(src:string):Promise<HTMLImageElement>{
  const image=new Image();
  image.src=src;
  return image.decode().then(()=>image);
}

// The separation follows the transparent diagonal gap in the open photo.
// Only the open fingers are split; both joined poses are anatomically whole.
function splitOpen(image:HTMLImageElement,upper:boolean){
  const canvas=document.createElement('canvas');
  canvas.width=W;canvas.height=H;
  const ctx=canvas.getContext('2d')!;
  const boundary=[[0,.59],[.37,.59],[.48,.53],[.64,.435],[1,.435]];
  const vertices=upper?[[0,0],[1,0],...boundary.slice().reverse()]:[...boundary,[1,1],[0,1]];
  ctx.beginPath();
  vertices.forEach(([x,y],i)=>i?ctx.lineTo(x*W,y*H):ctx.moveTo(x*W,y*H));
  ctx.closePath();ctx.clip();ctx.drawImage(image,0,0,W,H);
  return canvas;
}

async function loadPoses():Promise<Poses>{
  const [open,contact,clasp]=await Promise.all(Object.values(photos).map(loadPhoto));
  return {upper:splitOpen(open,true),lower:splitOpen(open,false),contact,clasp};
}

// At portrait/narrow sizes the sleeves, not hands, absorb extra height.
// Piecewise affine bands add soft forearm curvature as wrists turn; they
// preserve the high-resolution photographic texture instead of enlarging
// cropped sprite cells or sliding one rigid rectangle up and down.
function paintLayer(ctx:CanvasRenderingContext2D,source:CanvasImageSource,layer:HandshakeLayer,w:number,h:number){
  const [x,y,roll,bend,depth]=layer.motion;
  const handHeight=Math.min(h,w*H/W);
  const margin=(h-handHeight)/2;
  const mapY=(v:number)=>{
    if(v<.30)return v/.30*(margin+.30*handHeight);
    if(v>.79)return h-(1-v)/.21*(h-margin-.79*handHeight);
    return margin+v*handHeight;
  };
  const mapX=(v:number)=>bend*w*Math.sin(v*Math.PI*2);
  ctx.save();
  ctx.globalAlpha=layer.opacity;
  // Blend premultiplied photographic poses without making the common
  // opaque silhouette translucent during a grip transition.
  if(layer.pose==='contact'||layer.pose==='clasp')ctx.globalCompositeOperation='lighter';
  ctx.translate(w*(.5+x),h*(.5+y));
  ctx.rotate(roll);
  ctx.scale(depth,depth);
  ctx.translate(-w/2,-h/2);
  const step=48;
  for(let sy=0;sy<H;sy+=step){
    const end=Math.min(H,sy+step),v=sy/H,v2=end/H;
    const a=mapY(v),b=mapY(v2),dx=mapX(v),dx2=mapX(v2);
    ctx.save();
    ctx.transform(w/W,0,(dx2-dx)/(end-sy),(b-a)/(end-sy),dx,a);
    // Overlap by a fractional source pixel to prevent hairline seams
    // between the warped bands at noninteger device scales.
    const sh=Math.min(H-sy,end-sy+.5);
    ctx.drawImage(source,0,sy,W,sh,0,0,W,sh);
    ctx.restore();
  }
  ctx.restore();
}

function HandshakeCanvas({poses}:{poses:Promise<Poses>}){
  const ref=useRef<HTMLCanvasElement>(null);
  useEffect(()=>{
    let cancelled=false;
    let frame=0;
    const started=performance.now();
    const canvas=ref.current;
    if(!canvas)return;
    const context=canvas.getContext('2d');
    if(!context)return;
    const resize=()=>{
      const {width,height}=canvas.getBoundingClientRect();
      // Use physical display pixels, not the old 384px sprite resolution.
      const dpr=Math.min(devicePixelRatio||1,2);
      canvas.width=Math.max(1,Math.round(width*dpr));
      canvas.height=Math.max(1,Math.round(height*dpr));
    };
    resize();
    const observer=new ResizeObserver(resize);
    observer.observe(canvas);
    void poses.then(images=>{
      if(cancelled)return;
      const draw=(now:number)=>{
        const elapsed=now-started;
        const {width,height}=canvas;
        context.clearRect(0,0,width,height);
        for(const layer of handshakeLayers(elapsed))paintLayer(context,images[layer.pose],layer,width,height);
        if(elapsed<HANDSHAKE_MS)frame=requestAnimationFrame(draw);
      };
      frame=requestAnimationFrame(draw);
    }).catch(()=>{/* A missing visual cannot roll back a successful trade. */});
    return ()=>{cancelled=true;cancelAnimationFrame(frame);observer.disconnect();};
  },[poses]);
  return <canvas className="handshake-canvas" ref={ref}/>;
}


export default function TradeHandshake({ active }: { active: boolean }) {
  for(const src of Object.values(photos))preload(src,{as:'image'});
  const poses=useRef<Promise<Poses>|null>(null);
  useEffect(()=>{
    // Decode while idle, so the first successful barter needn't wait for
    // three photographs to load or the open pose to be split.
    const ready=loadPoses();
    void ready.catch(()=>{});
    poses.current=ready;
    return ()=>{poses.current=null;};
  },[]);
  if (!active) return null;
  const animation = (
    <div className="trade-handshake" aria-hidden="true">
      <div className="handshake-stage">
        {poses.current&&<HandshakeCanvas poses={poses.current}/>}
      </div>
    </div>
  );

  // Direct desk portal: the fixed overlay extends beyond the actual screen
  // edges and shares the same lighting as the paper and goods.
  const desk = typeof document !== 'undefined' ? document.querySelector('.game-desk') : null;
  return desk ? createPortal(animation, desk) : animation;
}
