// Short mechanical relay impulses, with a delayed answer from the cockpit.
export function relay(count:number){
  if(!window.AudioContext)return;
  const ctx=new AudioContext();
  for(let i=0;i<count;i++){
    const at=ctx.currentTime+[0,.24,1.12][i];
    const node=ctx.createOscillator(),gain=ctx.createGain();
    node.type='square';
    node.frequency.setValueAtTime(i===2?480:920,at);
    node.frequency.exponentialRampToValueAtTime(90,at+.045);
    gain.gain.setValueAtTime(.1,at);
    gain.gain.exponentialRampToValueAtTime(.0001,at+.07);
    node.connect(gain).connect(ctx.destination);node.start(at);node.stop(at+.08);
    if(i===count-1)node.onended=()=>void ctx.close();
  }
}
