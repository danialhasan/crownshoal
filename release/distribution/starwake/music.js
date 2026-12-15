// "The Lantern Current" • an original 6/8 score for Starwake.
// Bass note and upper voicing (MIDI), followed by the tune in eighth notes.
// A dot sustains the previous pitch. A dash breathes.
const chords={
 d:[38,57,62,65,69], g:[43,59,62,67,69], c:[36,55,60,64,67],
 f:[41,57,60,65,69], a:[33,57,60,64,67], b:[34,53,58,62,65],
 e:[40,55,59,64,67], s:[33,57,62,64,69]
}
const chart=[
 ['d','A..DE.'],['g','G..BA.'],['c','E.GDC.'],['f','A...-G'],
 ['e','B..G.E'],['a','C..ED.'],['g','B..AG.'],['s','E...--'],
 ['d','D..AF.'],['b','D.CBA.'],['f','A..C.F'],['c','E...-G'],
 ['g','B.DGA.'],['e','B..GE.'],['s','D..EC.'],['d','D...--'],
 ['f','F..A.c'],['c','G.EG..'],['g','B..D.G'],['d','A...-E'],
 ['b','F..D.C'],['c','E.GDC.'],['e','B..G.E'],['s','A...--'],
 ['d','A..DE.'],['g','G..B.d'],['c','c.GE.C'],['a','A...-G'],
 ['g','B..D.G'],['c','E.GDC.'],['s','A..ED.'],['d','D...--']
]
const pitches={A:69,B:71,C:72,D:74,E:76,F:77,G:79,c:84,d:86}
const pulse=60/(68*3)
const waves={
 harp:[0,1,.34,.13,.09,.045,.025],
 reed:[0,1,.06,.12,.025,.04],
 swell:[0,1,.22,.16,.09,.07,.035,.025,.02]
}
function orchestra(ctx){
 const master=ctx.createGain(), room=ctx.createDelay(), reflection=ctx.createGain()
 master.gain.value=0
 master.connect(ctx.destination)
 room.delayTime.value=pulse*1.5
 reflection.gain.value=.18
 room.connect(reflection).connect(master)
 const instruments={}
 for(const [key,partials] of Object.entries(waves)){
  instruments[key]=ctx.createPeriodicWave(new Float32Array(partials.length),new Float32Array(partials))
 }
 const buses=[-.38,0,.38].map(pan=>{
  const out=ctx.createStereoPanner()
  out.pan.value=pan
  out.connect(master)
  out.connect(room)
  return out
 })
 function play(t,note,length,timbre,level,side=1,cents=0){
  const tone=ctx.createOscillator(), env=ctx.createGain()
  tone.setPeriodicWave(instruments[timbre])
  tone.frequency.value=440*2**((note-69)/12)
  tone.detune.value=cents
  const pluck=timbre==='harp', pad=timbre==='swell'
  const attack=pluck?.012:pad?.34:.072
  const end=t+length*pulse
  env.gain.setValueAtTime(0,t)
  env.gain.linearRampToValueAtTime(level,t+attack)
  if(pluck)env.gain.exponentialRampToValueAtTime(.0001,end)
  else{
   env.gain.linearRampToValueAtTime(level*.78,end)
   env.gain.linearRampToValueAtTime(0,end+(pad?.52:.16))
  }
  tone.connect(env).connect(buses[side])
  tone.start(t)
  tone.stop(end+.56)
 }
 function score(t,step){
  const i=step%6, bar=Math.floor(step/6), part=bar%chart.length
  const [symbol,line]=chart[part], chord=chords[symbol]
  const second=Math.floor(bar/chart.length)%2
  const broad=part>=8&&part<24
  if(i===0){
   play(t,chord[0],5.65,'swell',.105)
   play(t,chord[2],5.8,'swell',.045,0,-4)
   play(t,chord[3],5.6,'swell',.043,2,4)
   if(broad)play(t,chord[1],5.5,'swell',.043,2,-3)
  }
  if(i!==2||broad){
   const pattern=second?[2,3,4,1,4,3]:[1,3,4,2,3,4]
   play(t,chord[pattern[i]],3.8,'harp',i%3===0?.11:.072,i<3?0:2)
  }
  if(pitches[line[i]]){
   let count=1
   while(line[i+count]==='.')count++
   const pitch=symbol==='b'&&line[i]==='B'?70:pitches[line[i]]
   // Leave a space between phrases on the second pass for a lower answer.
   if(!second||part%4!==3)play(t,pitch,count*.94,'reed',.095)
   if(second&&(part%4===3||broad))play(t+.025,pitch-12,count+1,'harp',.11,2)
  }
 }
 let next=ctx.currentTime+.065, step=0, timer
 function schedule(){
  const now=ctx.currentTime
  // A stalled frame must never compress missed notes into a burst.
  if(next<now)next=now+.035
  while(next<now+.4){
   score(next,step++)
   next+=pulse
  }
 }
 let active=false
 function clock(){
  clearInterval(timer)
  if(active&&ctx.state==='running'){
   schedule()
   timer=setInterval(schedule,95)
  }
 }
 ctx.addEventListener('statechange',clock)
 return level=>{
  master.gain.setTargetAtTime(level,ctx.currentTime,.025)
  if(active!==(level>0)){active=level>0;clock()}
 }
}

const key='crownshoal.starwake.music.v1'
let enabled=false, volume=45, initialized=false, ctx, level, sleep, unavailable=false
const supported=()=>window.AudioContext||window.webkitAudioContext
function buttonText(){return unavailable?'Audio unavailable':enabled?'Music on':'Music off'}
export function musicRow(){
 return `<div data-music-row style="display:grid;grid-template-columns:auto minmax(0,1fr) 42px;gap:9px;align-items:center;margin:12px 0">
 <button type="button" role="switch" aria-label="Music" aria-checked="${enabled}" data-music-switch class="${enabled?'gold':'blue'}" style="font-size:21px;min-width:98px;padding-inline:6px" ${unavailable?'disabled':''}>${buttonText()}</button>
 <input type="range" min="0" max="100" value="${volume}" aria-label="Music volume" aria-valuetext="${volume}%" style="min-width:0;margin:0;padding:0;accent-color:var(--gold);box-shadow:none;background:none;border:none" ${unavailable?'disabled':''}>
 <span style="text-align:right">${volume}%</span></div>`
}
function update(){
 const row=document.querySelector('[data-music-row]')
 if(!row)return
 const button=row.querySelector('button'), input=row.querySelector('input')
 button.textContent=buttonText()
 button.setAttribute('aria-checked',String(enabled))
 button.className=enabled?'gold':'blue'
 button.disabled=input.disabled=unavailable
 input.value=volume
 input.setAttribute('aria-valuetext',volume+'%')
 row.querySelector('span').textContent=volume+'%'
}
function save(){
 try{localStorage.setItem(key,JSON.stringify({enabled,volume}))}catch{}
 update()
}
function sync(gesture=false){
 clearTimeout(sleep)
 const music=enabled&&volume>0&&!document.hidden
 if(!music){
  if(ctx&&ctx.state!=='closed'){
   level?.(0)
   const suspend=()=>ctx.suspend().catch(()=>{})
   if(document.hidden)suspend()
   else sleep=setTimeout(suspend,180)
  }
  return
 }
 try{
  if(!ctx||ctx.state==='closed'){
   if(!gesture)return
   const Audio=supported()
   ctx=new Audio()
   level=null
  }
  if(!level)level=orchestra(ctx)
  level((volume/100)**1.5)
  if(ctx.state!=='running')ctx.resume().catch(()=>{
   // An interrupted mobile session can require another explicit gesture.
   if(gesture){enabled=false;save()}
  })
 }catch{
  enabled=false
  unavailable=true
  save()
 }
}

export function initMusic(){
 if(initialized)return
 initialized=true
 try{
  const prefs=JSON.parse(localStorage.getItem(key))
  enabled=prefs?.enabled===true
  if(Number.isInteger(prefs?.volume)&&prefs.volume>=0&&prefs.volume<=100)volume=prefs.volume
 }catch{}
 unavailable=!supported()
 if(unavailable)enabled=false
 update()
 // The sheet replaces its content on every open. Delegate once to the document.
 document.addEventListener('click',e=>{
  if(!e.isTrusted)return
  if(e.target.closest('[data-music-switch]')){
   enabled=!enabled
   if(enabled&&!volume)volume=45
   save()
   sync(true)
  }
 })
 document.addEventListener('input',e=>{
  if(!e.isTrusted||!e.target.matches('[data-music-row] input'))return
  volume=+e.target.value
  save()
  sync(true)
 })
 // A saved music choice can resume on the next user gesture.
 for(const type of ['pointerup','click','keydown','keyup'])window.addEventListener(type,e=>{
  if(e.isTrusted&&ctx?.state!=='running'&&!e.target.closest('[data-music-row]'))sync(true)
 })
 const refresh=()=>sync()
 document.addEventListener('visibilitychange',refresh)
}
