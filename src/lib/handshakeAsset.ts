import { isHandshakeCalibration, type HandshakeClip } from './handshakeVideo';

// Optional build-time pair. Until genuinely validated footage and its
// calibration exist, there is no media request and no artificial fallback.
const urls=import.meta.glob<string>('/src/assets/barter/handshake.webm',{
  eager:true,query:'?url',import:'default',
});
const calibrations=import.meta.glob<unknown>('/src/assets/barter/handshake.json',{
  eager:true,import:'default',
});
const url=urls['/src/assets/barter/handshake.webm'];
const calibration=calibrations['/src/assets/barter/handshake.json'];
export const handshakeClip:HandshakeClip|null =
  url&&isHandshakeCalibration(calibration)?{url,calibration}:null;
