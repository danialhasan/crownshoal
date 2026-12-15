// The wall clock belongs to this tab. Only progress inside a cycle is saved.
import * as RT from './realtime.js'
import {delegate} from './campaign.js'
import {advanceMotion,clearMotion} from './motion.js'
const rates=[0.5,1,2]
export const validClock=c=>!c||Number.isFinite(c.elapsed)&&c.elapsed>=0&&c.elapsed<RT.CYCLE&&
 typeof c.units==='object'&&c.units!==null&&!Array.isArray(c.units)&&
 Object.values(c.units).every(v=>v&&['cooldown','credit','steps'].every(k=>Number.isFinite(v[k])&&v[k]>=0))
export function createTempo({state,show,close,btn,report,refresh,draw,settled,cancelAnimation,canPlay,invalidateUndo}){
 let running=false,frame=0,last=0
 const reduced=matchMedia('(prefers-reduced-motion: reduce)')
 const rate=()=>rates.includes(state()?.live?.rate)?state().live.rate:1
 const seconds=s=>Math.max(0,Math.ceil((RT.CYCLE-s.live.elapsed)/1000))
 const idle=s=>s.fleets.filter(f=>!f.policy&&!f.target&&s.units.some(u=>!u.team&&u.fleet===f.id&&!u.refit&&u.standDown!==s.turn))
 function reset(){
  running=false;last=0;cancelAnimationFrame(frame);frame=0
  if(state())clearMotion(state())
 }
 function pause(message){
  if(!running)return
  running=false;last=0;cancelAnimationFrame(frame);frame=0
  refresh()
  if(message)report(message)
 }
 function update(){
  const s=state()
  if(!s.live)return
  const label=document.getElementById('remaining')
  if(!label)return
  const text='R'+s.turn+' · '+seconds(s)+'s'
  if(label.textContent!==text)label.textContent=text
  label.parentNode.style.setProperty('--settled',(100*s.live.elapsed/RT.CYCLE).toFixed(1)+'%')
 }
 function loop(t){
  if(!running)return
  const s=state()
  if(document.hidden||!canPlay())return pause('Paused. Choose Resume when you’re ready.')
  // A suspended/throttled tab must never advance through unattended time.
  if(t-last>1250)return pause('Paused while the map was inactive.')
  const dt=Math.max(0,Math.min(250,t-last))*rate()
  last=t
  const turn=s.turn,step=RT.advance(s,dt)
  const events=step?s.events:[]
  const moving=advanceMotion(s,dt,events,reduced.matches)
  if(step){
   const outcome=events.some(e=>e.type!=='move')
   if(outcome)s.replay=events.filter(e=>e.type!=='move').map(e=>({...e}))
   if(s.winner!==null){reset();settled(true);return}
   if(turn!==s.turn||outcome||events.length)settled(false,events,turn!==s.turn)
   update()
  }
  if(moving||step&&events.length||turn!==s.turn)draw()
  if(running)frame=requestAnimationFrame(loop)
 }
 function play(requestedRate=rate(),claim=false){
  const s=state()
  if(running||s.winner!==null)return
  const err=RT.begin(s)
  if(err)return report(err)
  s.live.rate=rates.includes(requestedRate)?requestedRate:1
  const available=claim?idle(s):[]
  let accepted=0
  for(const f of available)if(!delegate(s,f.id,'claim'))accepted++
  close()
  cancelAnimation()
  invalidateUndo()
  running=true
  refresh();update()
  if(claim&&accepted<available.length)report(accepted+' of '+available.length+' fleets found a reachable target.')
  last=performance.now()
  frame=requestAnimationFrame(loop)
 }
 function changeMode(){
  const s=state()
  if(!s.live||running||s.winner!==null)return
  const ran=RT.finish(s)
  clearMotion(s);close();invalidateUndo()
  if(ran)s.replay=structuredClone(s.events)
  if(s.winner!==null){settled(true);return}
  refresh()
  report(ran?'Cycle complete. You’re back in turn-based play.':'You’re back in turn-based play.')
 }
 function menu(){
  const s=state()
  if(s.winner!==null)return
  pause()
  const free=idle(s).length
  show(s.live?'Clock paused':'Play in real time',
   '<div class="tempo-sheet"><p>Ships move as you give orders. Pause to plan. Every <b>12 game seconds</b>, towers score, gold arrives and refits advance.</p>'+
   '<fieldset><legend>Speed</legend>'+rates.map(v=>'<label><input name="speed" type="radio" value="'+v+'" '+(v===rate()?'checked':'')+'><span>'+v+'×</span></label>').join('')+'</fieldset>'+
   (free?'<label class="claim-idle"><input type="checkbox" id="claim-idle"><span>Send idle fleets to claim towers <b>('+free+')</b></span></label>':'')+
   '<small>Menus pause the clock. Press P or tap Pause on the map. You can undo new orders while paused.</small>'+
   btn('run',s.live?'Resume':'Start clock','gold')+
   (s.live?btn('returnTurns',s.live.elapsed>0?'Finish cycle &amp; switch to turns':'Switch to turns','blue'):btn('close','Stay turn-based','blue'))+
   '</div>')
 }
 function handle(a){
  switch(a){
   case 'tempo':menu();return true
   case 'run':play(Number(document.querySelector('[name=speed]:checked')?.value),!!document.getElementById('claim-idle')?.checked);return true
   case 'toggleClock':
    if(!state().live||!canPlay())return true
    if(running)pause();else play()
    return true
   case 'returnTurns':changeMode();return true
  }
  return false
 }
 function toggleKey(e){
  if(!state()?.live||!canPlay()||e.defaultPrevented||e.altKey||e.metaKey||e.ctrlKey||e.repeat||
    e.target.closest?.('input,textarea,select,[contenteditable]'))return false
  if(e.key.toLowerCase()!=='p'&&!(e.code==='Space'&&!e.target.closest?.('button')))return false
  e.preventDefault()
  return handle('toggleClock')
 }
 const button=()=>btn('toggleClock','<small id="remaining">R'+state().turn+' · '+seconds(state())+'s</small>'+(running?'Pause':'Resume'),'gold finish clock'+(running?' sailing':' resting'))
 const label=()=>state().live?'Speed · '+rate()+'×':'Real time'
 const inactive=()=>pause('Clock paused. Choose Resume to continue.')
 document.addEventListener('visibilitychange',()=>{if(document.hidden)inactive()})
 window.addEventListener('pagehide',inactive)
 window.addEventListener('blur',inactive)
 return {reset,pause,handle,toggleKey,button,label,menu,update,get running(){return running}}
}
