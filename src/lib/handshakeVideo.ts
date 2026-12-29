// A finished transparent video is calibrated once from its real frame.
// All measurements are in original video pixels, never inferred from a
// fixed screen ratio. A standard card is approximately 63 mm wide.
export const HANDSHAKE_MS = 3000;
export const GRIP_CARD_RATIO = 3;
export const MAX_GRIP_CARD_RATIO = 3.7;
export type HandshakeCalibration = {
  width: number;
  height: number;
  gripWidth: number;
  gripX: number;
  gripY: number;
  // Source rows between which all frames are free of cropped sleeve edges.
  safeTop: number;
  safeBottom: number;
};
export type HandshakeClip = {url: string; calibration: HandshakeCalibration};

export function isHandshakeCalibration(value: unknown): value is HandshakeCalibration {
  if (!value || typeof value !== 'object') return false;
  const c = value as HandshakeCalibration;
  const {width,height,gripWidth,gripX,gripY,safeTop,safeBottom}=c;
  return [width,height,gripWidth,gripX,gripY,safeTop,safeBottom].every(Number.isFinite)
    && width>0 && height>0 && gripWidth>0 && gripWidth<=width
    && gripX>=gripWidth/2 && gripX<=width-gripWidth/2
    && safeTop>=0 && safeTop<gripY && gripY<safeBottom && safeBottom<=height;
}

export function handshakeVideoRect(clip:HandshakeCalibration,cardWidth:number,centerX:number,centerY:number){
  const scale=cardWidth*GRIP_CARD_RATIO/clip.gripWidth;
  return {
    width:clip.width*scale,
    height:clip.height*scale,
    left:centerX-clip.gripX*scale,
    top:centerY-clip.gripY*scale,
  };
}

// Keep the cut-off parts of the sleeves outside both screen edges for all
// frames, including approach/withdrawal. The safe band is measured in the
// actual alpha footage. Shift the clasp vertically only as much as needed.
export function handshakeViewportRect(clip:HandshakeCalibration,cardWidth:number,centerX:number,centerY:number,viewportHeight:number){
  if (![cardWidth,centerX,centerY,viewportHeight].every(Number.isFinite)
      ||cardWidth<=0||viewportHeight<=0||centerY<=0||centerY>=viewportHeight)return null;
  const scale=Math.max(
    cardWidth*GRIP_CARD_RATIO/clip.gripWidth,
    viewportHeight/(clip.safeBottom-clip.safeTop),
  );
  if(scale*clip.gripWidth/cardWidth>MAX_GRIP_CARD_RATIO)return null;
  const rect=handshakeVideoRect(clip,scale*clip.gripWidth/GRIP_CARD_RATIO,centerX,centerY);
  // The entire viewport is inside the safe band. The unclipped grip stays
  // near the centre, rather than forcing an even larger (unnatural) scale.
  const top=Math.min(-clip.safeTop*scale,Math.max(viewportHeight-clip.safeBottom*scale,rect.top));
  return {...rect,top};
}
