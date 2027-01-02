// The display and playback share the same pulse times.
export const pulses=[0,.24,1.12];
export function relay(count:number,failed?:()=>void){
 if(!window.AudioContext){failed?.();return}
 try{
  const ctx=new AudioContext();
  const fail=()=>{failed?.();void ctx.close()};
  void ctx.resume().then(()=>{
   const start=ctx.currentTime+.04;
   pulses.slice(0,count).forEach((delay,i)=>{
    const at=start+delay;
    const node=ctx.createOscillator(),gain=ctx.createGain();
    node.type='triangle';
    node.frequency.setValueAtTime(i===2?530:1050,at);
    node.frequency.exponentialRampToValueAtTime(180,at+.115);
    gain.gain.setValueAtTime(.001,at);
    gain.gain.linearRampToValueAtTime(.46,at+.004);
    gain.gain.exponentialRampToValueAtTime(.001,at+.18);
    node.connect(gain).connect(ctx.destination);node.start(at);node.stop(at+.19);
    if(i===count-1)node.onended=()=>void ctx.close();
   });
  }).catch(fail);
 }catch{failed?.()}
}
