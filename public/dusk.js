export const scenes = {
  signal:['Drelan • Dusk, day four','Flight 17 · 02:13','“Drelan, cargo seventeen. Eight minutes out. Clear the strip.”\n\nThe tower has been dark for four days. Something under my seat clicks twice.',
    ['Follow the cable','socket'],['Keep the recording until dawn','yard']],
  socket:['Under the seat','A second receiver','The fuse is gone. Someone scratched two words into the casing. OLD APPROACH.',
    ['Take the unit to the landing yard after the Dusk','yard']],
  yard:['Drelan • First light','Mara, night watch','“If you’re here about the noise, take a number. If you’re here about the ship, lower your voice.”',
    ['Play her the 02:13 call','listen'],['Did anything land?','deny'],['Visit the workshop without naming her','bench']],
  deny:['Landing yard','Mara','“No. I swept the strip myself. There was ash over every stone.”',
    ['Show her the time of the call','listen'],['Back to the yard','yard']],
  listen:['Landing yard','Mara','“That’s my father calling the tower. I buried him eleven years ago. Come inside. You can read my log. If the House gets the signed sheet, I lose this post.”',
    ['Compare the night records','logs'],['Leave the log with her','bench']],
  logs:['Dispatch office','Which circuit answered?','02:13   Cargo 17 • Eight minutes out\n02:20   Public clock • Routine pulse\n02:21   Approach lamps • 14 A for 6 seconds\n02:30   Strip inspection • No landing',
    ['Test the public clock','clock'],['Test the approach circuit','reply']],
  clock:['Dispatch office','One short pulse','The same pulse repeats every ten minutes. It was already running before the call.',
    ['Check the records again','logs']],
  reply:['Dispatch office','Two clicks','The relay answers twice. Mara reaches under the desk and pulls out the signed strip. “You know what it will cost me.”',
    ['Give the House her signed log for a loan receiver • Mara loses her post','loan'],
    ['Copy only the wiring diagram • protect Mara','bench']],
  bench:['Workshop • Ship','Burnt receiver relay','“I can rewind it by tomorrow. Two Components, one Textile for the insulation. Or leave me the housing and I’ll fit a spare while you work here for two days.”',
    ['Repair • 2 Components, 1 Textile, 1 day','private',{parts:2,cloth:1,days:1}],
    ['Work for the mechanic • 2 days, 1 Supply','private',{supplies:1,days:2}],['Return to Mara','yard']],
  loan:['House Vareth • Ship','Loan unit fitted','A clerk takes the log and stamps a replacement watch order. Your receiver is tuned to the House relay.',
    ['Prepare for Sarnuk','flight']],
  private:['Workshop • Ship','Receiver restored','Mara slips you a pencilled bearing. “If you hear two clicks over the ridge, listen for a third.”',
    ['Prepare for Sarnuk','flight']],
  flight:['Drelan → Sarnuk','One working aerial','I can monitor the patrol channel or record the old approach frequency. The ridge will block the other signal.',
    ['Record the old channel • 2 Fuel Cells','ridge',{fuel:2,days:1}],['Monitor traffic • 2 Fuel Cells','patrol',{fuel:2,days:1}]],
  patrol:['Sarnuk • Water station','A safe crossing','The patrol guided me around a raided convoy. The keeper offers to run the test against the stone after dark.',
    ['Stay for the ground test • 1 day','ridge',{days:1}]],
  ridge:['Sarnuk • The keeper','The third click','“The first two are the tower giving permission. The third is your ship answering. How long have you had that receiver?”',
    ['Call Drelan back','report']],
  report:['Return channel','Drelan responds','', ['Try the rescue flight','rescue']],
  rescue:['Drelan • Long Dusk','Two distress calls','Sarnuk has six hours of water pressure left. Ashkar’s clinic is down to its last sterile dressings. Both beacons will fade before I can make a second run.',
    ['Sarnuk • carry 2 Components','pump'],['Ashkar • carry 2 Medpacks','clinic'],['Keep the ship grounded','stay']],
  pump:['Sarnuk • Approach','Stone relay','The keeper says the real beacon answers twice. The western signal is loud and steady. East is faint, paired. My reactor can power one instrument.',
    ['Power navigation • follow the eastern pair','land',{fuel:3}],['Power filters • take the strong western signal','drift',{fuel:2}],['Reconsider the calls','rescue']],
  clinic:['Ashkar • Approach','Salt flats','“Ignore the paired echo off the rocks. Our lamp burns steady to the west.” The filter warning is flashing. Only one circuit can stay on.',
    ['Power navigation • follow the eastern pair','drift',{fuel:2}],['Power filters • follow the western lamp','land',{fuel:3}],['Reconsider the calls','rescue']],
  drift:['Over the ridge','False bearing','The altimeter is falling and the call has grown weaker. One reserve cell will get me home. Two could buy another approach.',
    ['Spend the reserve • correct course','land',{fuel:2}],['Turn back safely','abort',{fuel:1}]],
  land:['Unloading bay','A voice at the hatch','“We can give you a fuel cell from the emergency generator. It’ll cost us a night of light.”',
    ['Unload • leave the generator running','saved'],['Unload • take the offered cell','paid']],
  saved:['Return channel','Cargo received',''],paid:['Return channel','Cargo received',''],
  stay:['Drelan • Shelter','Engines cold','The calls grow shorter. A water ration order comes through, then a list of cancelled operations. My cargo is still here.'],
  abort:['Drelan • Return','Back on the strip','The flight recorder shows exactly where the false signal took me. The window has closed.']
}
export function start(mode){
  return {at:mode,parts:2,cloth:1,supplies:3,fuel:4,med:2,days:0,history:[],route:'',watch:''}
}
export function choose(state,index){
  const option=scenes[state.at]?.[index+3]
  if(!Array.isArray(option))return state
  const [label,at,cost={}]=option
  const next={...state,at,history:[...state.history,label].slice(-20)}
  for(const [key,n] of Object.entries(cost)){
    next[key]+=key==='days'?n:-n
    if(next[key]<0)return state
  }
  if(['loan','private'].includes(at))next.watch=at
  if(['pump','clinic'].includes(at))next.route=at
  if(state.at==='land'){
    const key=state.route==='pump'?'parts':'med'
    if(next[key]<2)return state
    next[key]-=2
    if(at==='paid')next.fuel++
  }
  return next
}
export function outcome(s){
  if(s.at==='report')return s.watch==='loan'?'“House relay here. Mara was relieved this morning. All pilots now receive the approach warning.” A new voice reads my bearing aloud.':'“Three clicks, then?” Mara whispers. “Keep the receiver. I’ll call you before the next safe window.”'
  if(['saved','paid'].includes(s.at))return (s.route==='pump'?'Two components fitted. The pumps start, one after the other. Ashkar postpones surgery until morning.':'The clinic opens both packs. The first operation begins. Sarnuk switches to hand pumps and rationing.')+(s.at==='paid'?' The lights go out behind me.':' The landing lights stay on for the next pilot.')
  return scenes[s.at][2]
}
