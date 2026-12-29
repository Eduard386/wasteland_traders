import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { handshakeViewportRect, type HandshakeClip } from '../lib/handshakeVideo';
import './TradeHandshake.css';

type Props = {clip:HandshakeClip;active:boolean;onFinished:()=>void};

// Native video playback only. No stills, sprites, geometric stretching or
// fallback canvas. Audio is handled separately by the trade confirmation.
export default function TradeHandshake({clip,active,onFinished}:Props) {
  const video=useRef<HTMLVideoElement>(null);
  const [rect,setRect]=useState<ReturnType<typeof handshakeViewportRect>>(null);
  useEffect(()=>{
    const element=video.current;
    if(!element)return;
    if(!active){element.pause();element.currentTime=0;return;}
    const measure=()=>{
      const pane=document.querySelector('.barter-pane');
      const visibleCard=pane?.querySelector<HTMLElement>('[data-card-pile="market"] .good-card-face');
      const card=visibleCard?.offsetWidth?visibleCard:pane?.querySelector<HTMLElement>('.handshake-scale-reference');
      if(!pane||!card||!card.offsetWidth)return null;
      const bounds=pane.getBoundingClientRect();
      return handshakeViewportRect(clip.calibration,card.offsetWidth,bounds.left+bounds.width/2,innerHeight/2,innerHeight);
    };
    const initial=measure();
    if(!initial){onFinished();return;}
    setRect(initial);
    const resize=()=>{
      const next=measure();
      if(!next)onFinished();
      else setRect(next);
    };
    window.addEventListener('resize',resize);
    element.currentTime=0;
    void element.play().catch(onFinished);
    return ()=>{window.removeEventListener('resize',resize);element.pause();};
  },[active,clip,onFinished]);
  const desk=typeof document!=='undefined'?document.querySelector('.game-desk'):null;
  const overlay=<div className="trade-handshake" aria-hidden="true" hidden={!active||!rect}>
    <video ref={video} className="handshake-video" src={clip.url} preload="auto"
      muted playsInline disablePictureInPicture onEnded={onFinished} onError={onFinished}
      style={rect??undefined}/>
  </div>;
  return desk?createPortal(overlay,desk):overlay;
}
