// A finished transparent video is calibrated once from its real frame.
// All measurements are in original video pixels, never inferred from a
// fixed screen ratio. A standard card is approximately 63 mm wide.
export const HANDSHAKE_MS = 3000;
export const GRIP_CARD_RATIO = 2;
export type HandshakeCalibration = {
  width: number;
  height: number;
  gripWidth: number;
  gripX: number;
  gripY: number;
};
export type HandshakeClip = {url: string; calibration: HandshakeCalibration};

export function isHandshakeCalibration(value: unknown): value is HandshakeCalibration {
  if (!value || typeof value !== 'object') return false;
  const c = value as HandshakeCalibration;
  const {width,height,gripWidth,gripX,gripY}=c;
  return [width,height,gripWidth,gripX,gripY].every(Number.isFinite)
    && width>0 && height>0 && gripWidth>0 && gripWidth<=width
    && gripX>=gripWidth/2 && gripX<=width-gripWidth/2
    && gripY>0 && gripY<height;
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
