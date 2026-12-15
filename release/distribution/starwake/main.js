import {feedbackButton,installPlayerFeedback} from '../../src/playerFeedback.ts'
import {horizonDemo,horizonContext,horizonAction} from './horizon.js'
import {createTempo,validClock} from './tempo.js'
import {category,membership,composition} from './identity.js'
import {initMusic,musicRow} from './music.js'
import {welcome} from './welcome.js'
import * as E from './engine.js'
import {mountTravel,chartPoint} from './travel.js'
import {fleetUI} from './fleet-ui.js'
import {controlDeck,paused} from './unit-control.js'
import {emblem} from './iso.js'
import {draw,cam,size,focus,toTile,zoom,world,animate,dragBy,color} from './map.js'
import {mountGlobe} from './globe.js'
import {importMission} from './mission.js'
import {icon} from './icons.js'
import {panels} from './harbor-ui.js'
import {openSea,lastBeacon,starts,newVoyage,delegate,resolve} from './campaign.js'
import {contact} from './sight.js'
import {evolveBase} from './bases.js'
import {orbitStatus,orbitOrder} from './orbit.js'
import {battleFocus} from './effects.js'
import {stopAnimation} from './map.js'
const ui=()=>panels(s,{img,btn,show,esc,rule,cell,icon})
const $=id=>document.getElementById(id), sea=$('sea'), sheet=$('sheet'), key='crownshoal.starwake.v1'
const esc=t=>String(t??'').replace(/[&<>"']/g,a=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[a])
const pictures=new Map()
function img(k){
 const id=k+'-'+color(s,0)
 if(!pictures.has(id))pictures.set(id,emblem(s,k,0).toDataURL())
 return '<img alt="" src="'+pictures.get(id)+'">'
}
function prepareArt(){
 for(const u of s.units){
  u.artKey=u.embarked?'embarked':u.originalType&&!u.lineage?.length&&['battleship','plane','scout','rider','guard','corsair','ranger','titan','tank','breaker','artillery','mage'].includes(u.originalType)?'original-'+u.originalType:u.type
 }
}
const btn=(a,label,cls='blue',off=false)=>'<button data-a="'+a+'" class="'+cls+'" '+(off?'disabled':'')+'>'+label+'</button>'
const rule='<div class="rule"></div>'
const cell=(x,y)=>x+', '+y
const pick=(options,chosen)=>options.map(([v,t])=>'<option value="'+v+'" '+(v==chosen?'selected':'')+'>'+esc(t)+'</option>').join('')
let s,initial,sel,group,crewId=null,undo=[],spell=false,hover=null,dispose=null,messageTimer,framePending=0
for(const el of document.querySelectorAll('[data-icon]'))el.innerHTML=icon(el.dataset.icon)
const units=()=>s.units.filter(u=>!u.team), member=()=>units().find(u=>u.id===sel), fleet=()=>s.fleets.find(f=>f.id===group)
const members=()=>group!=null?units().filter(u=>u.fleet===group):member()?[member()]:[]
const target=()=>fleet()?.target||(!group&&member()?.target)||null
const name=u=>esc(u?.lineage?.length?E.TYPES[u.type].name:u?.name||E.TYPES[u?.type]?.name||'Shipyard')
const teamName=i=>esc(s.houses?.[i]?.name||['Pearl Haven','Cinder Bay'][i]||'Free port')
const tower=p=>p&&s.towers.find(t=>t.x===p.x&&t.y===p.y&&(!s.continuation||s.fog[t.y*s.width+t.x]===2))
const title=()=>fleet()?'Fleet · '+esc(fleet().name):name(member())
const place=p=>p?esc(tower(p)?.name||cell(p.x,p.y)):'No orders'
function paint(){draw(s,members(),target(),hover,spell)}
function schedule(){if(framePending)return;framePending=requestAnimationFrame(()=>{framePending=0;paint()})}
function say(t,ms=3300){
 clearTimeout(messageTimer);$('notice').textContent=t
 if(ms)messageTimer=setTimeout(hint,ms)
}
function charted(){return Math.round(s.fog.reduce((n,q)=>n+Number(q>0),0)*100/s.fog.length)}
const naval=()=>s.trial==='naval'
function seaRoute(){
 if(!naval()||s.winner!==null)return null
 for(const [id,name] of [[1,'Bell Reef'],[2,'Saffron']]){
  const f=s.fleets.find(f=>f.id===id)
  const t=s.towers.find(q=>q.name===name)
  if(t.team!==0&&!f.target&&!f.policy&&units().some(u=>u.fleet===id))return {f,t}
 }
 return null
}
function seaHint(){
 const next=seaRoute()
 if(next)return (s.turn===1?'Open Sea · Steam. ':'')+'Send '+next.f.name+' to '+next.t.name+'. Hold towers to reach 40.'
 if(s.turn===1)return 'Choose End turn to sail. Each tower earns 1 point per turn. Reach 40 to win.'
 if(s.turn<=3)return 'Send both fleets after more towers in Fleets → Orders → Claim towers.'
 return 'Hold towers for 1 point each turn. Reach 40 with the lead.'
}
function clockHint(){
 if(!tempo.running)return 'Clock paused. Give orders, then choose Resume.'
 const next=seaRoute()
 if(next)return 'Send '+next.f.name+' to '+next.t.name+' or choose Fleets to delegate.'
 return ''
}
function hint(){
 say(spell?'Choose any tile for Starlight, even beyond sight.':s.winner!==null?'The race is over. Open the score to see the result.':
 s.live?clockHint():naval()?seaHint():
 s.trial==='beacon'&&s.turn<=3?ui().hint():
 s.continuation&&s.turn===initial.turn&&!target()?'Round '+s.turn+' copy · '+charted()+'% charted · Tap a destination.':
 !s.continuation&&s.turn===1&&!target()&&group===1?'Send Northwind to Bell Reef, then end your turn.':
 !s.continuation&&s.turn===1&&target()?'Orders repeat each turn. Use Undo to revise them.':'',0)
}
// The automatic focus on launch or after a loss is silent until the player selects a unit.
function select(u,asFleet=true,center=false){
 sel=u?.id??null;group=asFleet?u?.fleet??null:null
 if(center)focus(u||s.towers.find(t=>!t.team))
 spell=false;render()
}
const previousMarkup=new Map()
function hud(id,content){
 if(previousMarkup.get(id)===content)return
 previousMarkup.set(id,content)
 const el=$(id)
 const prior=el.contains(document.activeElement)?document.activeElement?.dataset.a:null
 el.innerHTML=content
 if(prior)el.querySelector('button[data-a="'+prior+'"]')?.focus({preventScroll:true})
}
function readout(){
 const other=Math.max(0,...s.score.slice(1)),leader=s.score.indexOf(other,1)
 $('score').innerHTML='<span>'+icon('flag',color(s,0))+s.score[0]+'</span><small>First to '+s.goal+'</small><span>'+other+icon('flag',color(s,Math.max(1,leader)))+'</span>'
 if(s.continuation){
  $('score').innerHTML='<span>'+icon('flag',color(s,0))+'<i><small>You</small>'+s.score[0]+'</i></span><small>To '+s.goal+'</small><span><i><small>House '+((s.houses[leader]?.id??0)+1)+'</small>'+other+'</i>'+icon('flag',color(s,Math.max(1,leader)))+'</span>'
 }
 $('gold').innerHTML=icon('coin','#ffdc5b')+s.gold+'<small>+'+E.income(s)+'</small>'
 const act=(a,k,t,off=false)=>btn(a,icon(k)+t,'act blue',off)
 const m=member()
 const sub=paused(s,m)?'Standing down':m?.refit?refitLabel(m):fleet()?.policy?(fleet().policy==='claim'?'Claim · ':'Guard · ')+place(target()):target()?'To '+place(target()):group?composition(members())+' · Set course':m?m.hp+'/'+(m.maxHp||E.TYPES[m.type].hp)+' HP · '+(m.maxArmor?m.armor+' armor':m.xp+' XP'):'Build a new unit'
 const hasReplay=s.replay?.length&&battleFocus(s,s.replay,E.visible)
 const next=seaRoute()
 hud('quick',(naval()?(next?btn('sail','Sail to '+next.t.name,'gold'):btn('guide','Open Sea · Steam','navy')):'')+(s.trial==='beacon'?btn('brief','Last Beacon','navy'):'')+
  (s.era===3?btn('orbit',icon('era')+'Orbit support','navy'):'')+
  (hasReplay?btn('replay','Replay','gold'):'')+
  (s.crews.length?btn('crews',s.crews.length+' crew'+(s.crews.length===1?'':'s'),'navy'):'')
  +(s.winner===null?btn('tempo','<i aria-hidden="true">◷</i>'+tempo.label(),'navy tempo'):''))
 hud('dock','<div class="navy command">'+btn(m?'inspect':'yard',img(m?.artKey||m?.type||'home')+'<span>'+title()+(m&&!group?'<small class="unitIdentity">'+category(m)+' · '+esc(membership(s,m))+'</small>':'')+'<small>'+sub+'</small></span>'+icon('next'),'pick')+
 '<div class="row actions">'+act('fleets','crew',naval()?'Fleets<sup>'+units().length+'</sup>':'Fleets')+act('yard','yard','Shipyard')+(naval()?btn('guide','<i aria-hidden="true">?</i>Help','act blue'):act('era','era',s.era===3?'Eras':E.ERAS[s.era]))+
 (s.era===3?act('spell',spell?'cancel':'era',spell?'Cancel':s.cooldown?'Wait '+s.cooldown:'Starlight',!!s.cooldown):'')+
 act('undo','undo','Undo',tempo.running||!undo.length)+'</div></div>'+(s.live&&s.winner===null?tempo.button():btn(s.winner===null?'end':'log','<small>'+(s.continuation?'Round ':'Turn ')+s.turn+'</small>'+(s.winner===null?'End turn':'Results'),'gold finish')))
 tempo.update()
}
function render(){prepareArt();readout();deck.update();paint();hint()}
// A Sandbox continuation owns a dedicated slot. Only that world can write to it.
const inMission=window!==window.parent && !!window.STARWAKE_MISSION
const sameWorld=state=>state.continuation && state.seed===window.STARWAKE_MISSION.seed &&
 state.sourcePlayer===window.STARWAKE_MISSION.player && state.width===window.STARWAKE_MISSION.width &&
 state.height===window.STARWAKE_MISSION.height
let slotAtOpen=null,linked=false,approval
try{slotAtOpen=localStorage.getItem(key)}catch{}
function saveSlot(confirm=false){
 if(inMission&&!sameWorld(s))return say('Return to Strongholds to open your mission.')
 try{
  const current=localStorage.getItem(key)
  if((!confirm||approval!==current)&&((current!==slotAtOpen)||(!linked&&current!==null))){
   approval=current
   let prior
   try{prior=JSON.parse(current)?.turn}catch{}
   const what=prior!=null?'round '+esc(prior):current===null?'the cleared slot':'an unreadable copy'
   return show('Replace saved copy?', '<p>'+(current!==slotAtOpen?'The saved slot changed in another tab. ':'')+'Saving this voyage at round '+s.turn+' will replace '+what+'.</p><div class="stack">'+btn('close','Cancel')+btn('replace','Replace copy','gold')+'</div>')
  }
  const text=JSON.stringify(s)
  localStorage.setItem(key,text);slotAtOpen=text;linked=true;approval=undefined
  close();say('Your Starwake copy is saved in this browser.')
 }catch{close();say('This browser cannot store the copy.')}
}
function resumeSlot(){
 const raw=localStorage.getItem(key),state=JSON.parse(raw)
 if(!state||!Array.isArray(state.units)||!Array.isArray(state.towers)||!state.width||!state.height||!state.turn||!Array.isArray(state.land)||!Array.isArray(state.fog)||!Array.isArray(state.score)||!Array.isArray(state.fleets)||state.units.some(u=>!Object.hasOwn(E.TYPES,u.type)))throw Error('Unavailable save.')
 if(inMission&&!sameWorld(state))throw Error('Different world.')
 start(state,true);slotAtOpen=raw
}
function start(state,resumed=false){
 if(!validClock(state.live))throw Error('Invalid real-time clock.')
 tempo.reset()
 deck.reset()
 linked=resumed;approval=undefined
 close();stopAnimation();s=E.initializeExpansion(state);crewId=null;initial=structuredClone(s);undo=[];hover=null;spell=false
 document.body.classList.toggle('naval',naval())
 cam.iso=true
 const u=units().find(q=>q.originalType==='battleship'&&!q.lineage?.length)||units()[0],base=s.towers.find(t=>!t.team)||{x:s.width/2,y:s.height/2}
 focus(u||base,true)
 if(!s.continuation&&innerWidth<650)cam.x+=1.5
 if(s.continuation){cam.x=(u||base).x;cam.y=(u||base).y;cam.z=Math.min(80,Math.max(58,Math.round(innerWidth/14)))}
 if(naval()&&s.turn===1){cam.x=21;cam.y=20.5;cam.z=Math.max(29,Math.min(83,Math.floor(innerWidth/9.8),Math.floor(innerHeight/9.4)))}
 if(s.trial==='beacon'&&s.turn===1){cam.x=innerWidth<650?(innerHeight<730?19:17):18;cam.y=innerWidth<650?(innerHeight<730?15:13):14.5;cam.z=innerWidth<650?Math.max(30,Math.min(58,Math.round((innerHeight-285)/9.5))):Math.min(88,Math.max(39,Math.round(innerHeight/11.7)))}
 select(u)
 if(!u){focus(base);paint()}
 if(resumed)say(s.live?'Saved voyage open. The clock is paused.':'Your saved copy is open.')
}
function close(){dispose?.();dispose=null;if(sheet.open)sheet.close()}
function show(heading,html){
 tempo.pause()
 dispose?.();dispose=null
 $('inside').innerHTML='<div class="line"><h2>'+heading+'</h2>'+btn('close','×','close blue')+'</div>'+html
 if(!sheet.open)sheet.showModal()
 sheet.scrollTop=0
}
function edit(fn,after){
 const before=tempo.running?null:{state:JSON.stringify(s),sel,group}
 const error=fn()
 if(error){if(sheet.open){let p=$('error');if(!p){p=document.createElement('p');p.id='error';$('inside').firstElementChild.after(p)}p.textContent=error;sheet.scrollTop=0}else say(error);return false}
 if(before){undo.push(before);if(undo.length>12)undo.shift()}
 after?.();return true
}
function refitLabel(u){
 const r=E.visibleRefit(s,u)
 return r?E.TYPES[r.type].name+' · '+r.remaining+' turn'+(r.remaining===1?'':'s')+' left':''
}
function tap(p,confirmed=false){
 if(s.winner!==null)return log()
 if(p.y<0||p.y>=s.height)return say('The poles mark the edge of the chart.')
 if(spell){
  const n=s.events.length
  if(edit(()=>E.starlight(s,p.x,p.y))){spell=false;render();animate(s.events.slice(n),paint);say('Starlight revealed the area around '+cell(p.x,p.y)+'.')}
  return
 }
 if(s.continuation&&!s.fog[p.y*s.width+p.x]&&members().some(u=>!E.TYPES[u.type].air))
  return say('Uncharted tile. Send a flyer or use Starlight to survey it first.')
 const rival=!confirmed&&s.units.find(u=>u.team&&u.x===p.x&&u.y===p.y&&contact(s,u))
 if(naval()&&rival&&contact(s,rival)===1)return show('Unidentified ship','<p>Move a ship closer to identify the contact at '+cell(p.x,p.y)+'.</p>'+btn('close','Return','gold'))
 if(rival&&contact(s,rival)===1)return show('Unidentified contact','<p>A signal occupies '+cell(p.x,p.y)+'. Move a scout closer or bring a Sunlens survey plane within 16 tiles to identify it.</p><div class="stack">'+btn('surveyFocus','Find survey plane')+btn('close','Return','gold')+'</div>')
 if(rival){
  const design=E.TYPES[rival.type]
  show(name(rival),'<p><b>'+category(rival)+'</b></p>'+ui().bars(rival)+'<p>'+teamName(rival.team)+' · '+rival.hp+'/'+(rival.maxHp||design.hp)+' HP · Range '+(rival.range??design.range)+'</p>'+
   (E.visibleRefit(s,rival)?'<p><b>Refitting</b> '+refitLabel(rival)+'</p>':'')+
   horizonContext(s,member(),rival,btn)+'<div class="stack">'+btn('close','Back')+btn('follow:'+rival.id,'Set course','gold',!member())+'</div>')
  return
 }
 const own=units().find(u=>u.x===p.x&&u.y===p.y)
 if(own){
  if(own.id===sel)return inspect()
  select(own);return
 }
 if(!member())return yard()
 if(!group&&paused(s,member()))return say('Standing down. Press X to restore this unit before ordering.')
 if(edit(()=>group?E.fleetOrder(s,group,p.x,p.y):E.order(s,sel,p.x,p.y))){
  if(group)fleet().policy=null;render();say('Course set for '+(tower(p)?.name||cell(p.x,p.y))+(s.live?(tempo.running?'.':'. Choose Resume to sail.'):'. End your turn to move.'))
 }
}
function end(){
 if(s.live||s.winner!==null)return
 const old=s.turn
 stopAnimation();resolve(s);s.replay=structuredClone(s.events);undo=[];spell=false;hover=null
 if(!member()){const u=members()[0]||units()[0];sel=u?.id??null;group=u?.fleet??null}
 
 render();animate(s.replay,paint,s.trial==='beacon'&&old<3?2550:1600)
 const recent=s.events.filter(e=>e.type==='capture'&&tower(e)?.team===0)
 const clash=s.events.filter(e=>e.type==='hit')
 if(s.winner!==null)return log()
 if(s.losses?.[0]?.turn===old){
  const loss=s.losses[0];say(s.trial==='beacon'&&s.crews.length?ui().hint():loss.outcome==='lost'?loss.name+' was lost.':loss.name+' · '+loss.xp+' XP recovered. Choose Crews to assign a replacement.',5200)
 }
 else if(s.trial==='beacon'&&old===1&&s.events.some(e=>e.unitId===1&&e.absorbed))say('Atlas armor absorbed part of the exchange. Choose Orbit support to protect your Atlas.',4500)
 else if(recent.length)say(recent[0].text)
 else if(clash.length)say(clash.length+' hits this round. Tap the score for the log.')
 else if(!s.continuation&&!s.trial&&old===1)say('Choose Sundrift in Fleets and sail to Saffron.')
 else say('Turn '+s.turn+' · Treasury +'+E.income(s),1800)
}
function brief(){return ui().brief()}
function menu(first=false){
 let saved=false
 try {
   const raw=localStorage.getItem(key)
   saved=!!raw&&(!inMission||sameWorld(JSON.parse(raw)))
 }catch{}
 if(first)welcome({show,img,btn,saved,feedback:feedbackButton('starwake','blue')})
 else show('Voyage menu','<div class="hero">Crownshoal<strong>Starwake</strong></div>'+musicRow()+(s.winner===null?btn('tempo',s.live?'Clock paused · '+tempo.label():'Play in real time','blue menu-tempo'):'')+'<div class="list">'+
 (inMission?'':btn('naval','Naval only · Open Sea','gold')+btn('beacon','The Last Beacon')+btn('new','Custom voyage')+(s.trial==='naval'?'':btn('horizon','Horizon · Shared sight'))+btn('load','Continue a Crownshoal mission')+'<input id="file" type="file" accept=".json,application/json" style="display:none">')+
 btn('restart','Restart this voyage')+'</div><div class="stack">'+btn('save','Save copy')+btn('resume','Resume copy','blue',!saved)+'</div>'+
 '<div class="stack">'+btn('guide','How to play')+btn('log','Captain’s log')+'</div>'+feedbackButton('starwake','navy pf-voyage',true)+'<p>Starwake saves one copy in this browser. Your original Crownshoal mission stays untouched.</p>')
 if($('file'))$('file').onchange=async e=>{const file=e.target.files?.[0];if(!file)return
  try{if(file.size>16000000)throw Error();start(importMission(JSON.parse(await file.text())))}catch{show('Could not import','<p>Select a Starwake mission JSON exported from Crownshoal.</p>'+btn('menu','Back'))}}
}
function newGame(){
 show('New voyage','<div class="hero">Crownshoal<strong>Starwake</strong></div><label class="setting">Ocean size<select id="width">'+pick([[64,'Straits · 64 × 40'],[128,'Ocean · 128 × 80'],[256,'Great sea · 256 × 160']],s.width)+'</select></label>'+
 '<div class="stack"><label class="setting">Islands<select id="density">'+pick([[8,'Scattered'],[30,'Archipelago'],[48,'Dense'],[0,'Open sea']],s.density)+'</select></label><label class="setting">Starting era<select id="era">'+pick(E.ERAS.map((v,i)=>[i,v]),s.era)+'</select></label></div>'+
 '<label class="setting">Starting fleet<select id="style">'+pick(starts,'balanced')+'</select></label><label><input id="progress" type="checkbox" checked>Advance through eras during play</label><label class="setting">World seed<input id="seed" type="number" min="0" max="4294967295" value="'+(Math.random()*4294967295>>>0)+'"></label><p>All oceans wrap east to west. The northern and southern poles stop travel.</p><div class="list">'+btn('launch','Set sail','gold')+'</div>')
}
function guide(){
 const keys='<p><b>WASD</b> pans the map. Use ← and → to browse units, R for ready or all, X to skip or restore, Enter for orders and T for tiles.</p>'
 if(s.live)return show('Real-time fleets','<p>Give a fleet a destination, or choose <b>Fleets → Orders</b> to delegate. You can change course while ships are moving. Nearby visible rivals engage automatically.</p><p>'+ (naval()?'Hold towers to reach 40 points. ':'')+'Points, gold and refits update every 12 game seconds. The countdown shows the next update.</p><p>Press <b>P</b> or use Pause. Opening a panel pauses the clock. You can undo new orders until you resume. Open Speed to change pace or go back to turns.</p>'+keys+'<div class="stack">'+btn('tempo','Speed')+btn('close','Return','gold')+'</div>')
 if(naval())return show('Open Sea · Steam','<div class="row">'+img('ironclad')+'<span>Lead the blue fleet. Hold tide towers to reach <b>40 points</b> ahead of red.</span></div>'+
 '<p>Send Northwind to Bell Reef and Sundrift to Saffron. Choose <b>End turn</b> to move both fleets. Each tower you hold adds one point per turn.</p>'+
 '<p>Tap a ship and a tower to set a new course. Ships engage nearby rivals automatically. The Cutter moves fastest, the Ironclad absorbs damage, and the Carrier repairs ships nearby.</p>'+
 '<p>Open <b>Fleets → Orders</b> to delegate claims or guard towers. Choose <b>Shipyard</b> to add ships. The era stays at Steam.</p>'+
 keys+
 '<div class="stack">'+btn('menu','Voyage menu')+btn('close','Return','gold')+'</div>')
 show('How to play','<p><b>Win the race.</b> Reach '+s.goal+' points with a clear lead. '+(s.continuation?'Your score carries over. Each city earns one point per round. Victory can begin at round '+s.eligibleTurn+'. This copy uses Starwake rules for movement, production and victory.':'Occupy tide towers to score each turn. Distant towers pay three points. Home ports stay safe.')+'</p>'+rule+
 '<p><b>Set a course.</b> Tap your unit, then a destination. Fleets navigate together, engage nearby rivals and hold their goal until you change it. Tap the selection below to switch to individual orders or change fleet.</p>'+
 '<p><b>End turn</b> moves both sides, resolves encounters and awards income. Undo revises an order or purchase before you end your turn.</p>'+
 '<p><b>Evolve</b> a selected unit in its detail panel after unlocking later designs. The same crew keeps its orders and relative health.</p><p><b>Shipyard</b> adds new units. Tap your era to unlock new designs. In Orbit, Starlight reveals distant tiles and affects rivals within two tiles, including beyond your sight.</p>'+
 '<p><b>Map units.</b> Northwind and Sundrift are fleets. Look for cyan wings on aircraft and a violet star on orbital units. All use the same tiles as ships and land crews. Orbit support sends separate craft to moving sectors.</p>'+
 '<p><b>Shipyard</b> also houses base improvements and crew recovery. A cyan bar shows armor, which absorbs damage before health. The question mark on the map is a contact. Send a Sunlens to identify it.</p>'+
 '<p><b>Keyboard.</b> WASD pans the map. Left and right browse units. R switches between all and ready. X stands down or restores one unit for this turn. Enter opens orders, then chooses and confirms. T moves the cursor by tile. Escape goes back.</p>'+
 '<p><b>Explore.</b> Drag, pinch or scroll. Use the map button to turn the globe or switch views. Travel wraps east and west only. Dark water hides opponents.</p>'+
 '<div class="stack">'+btn('chart','World chart')+btn('close','Return','gold')+'</div>')
}
function log(){
 const rows=s.score.map((score,i)=>({score,i})).sort((a,b)=>b.score-a.score).slice(0,5)
 show(s.winner===null?'Captain’s log':s.winner===0?'Victory!':teamName(s.winner)+' wins',
 '<p>First to '+s.goal+' points with a clear lead wins. Your treasury earns '+E.income(s)+' gold per turn.</p>'+
 rows.map(({score,i})=>'<div class="line"><span>'+teamName(i)+(i===0?' (you)':'')+'</span><b>'+score+'</b></div>').join('')+rule+
 (s.continuation?'<p>Mission copy · '+s.houses.length+' houses · '+s.width+' × '+s.height+' · Victory from round '+s.eligibleTurn+' · Original turn '+esc(s.sourceTurn)+'</p>':'')+
 (s.winner!==null?feedbackButton('starwake','navy pf-voyage'):'')+
 (s.replay?.length?btn('replay','Replay last turn','gold'):'')+s.log.slice(0,8).map(t=>'<p>'+esc(t)+'</p>').join('')+'<div class="stack">'+btn('restart','Restart')+ (inMission?btn('menu','Voyage menu','gold'):btn('new','New voyage','gold'))+'</div>')
}
const fleetPanel=()=>fleetUI(s,{img,btn,show,esc,rule,cell,icon,name,place,ui,member,members,target,title,tower,teamName,refitLabel,sel,group})
function fleets(){fleetPanel().fleets()}
function inspect(){fleetPanel().inspect()}
function evolution(){fleetPanel().evolution()}
function yard(era=s.era){
 const crew=s.crews.find(q=>q.id===crewId)
 show('Shipyard','<div class="stack">'+btn('crews','Crews · '+s.crews.length)+btn('bases','Bases')+(s.era===3?btn('orbit','Orbit'):'')+'</div>'+
 (crew?'<p><b>'+esc(crew.name)+' · '+crew.xp+' XP</b> will board your next design.</p>':'')+'<div class="line"><p>New units launch at your '+(s.continuation?'cities.':'home port.')+'</p><b>'+s.gold+' gold</b></div><div class="weave">'+(naval()?'<b>Steam ships only</b>':E.ERAS.map((t,i)=>btn('yard:'+i,t,i===era?'gold':'blue')).join(''))+'</div><div class="list">'+
 Object.entries(E.TYPES).filter(([k,t])=>t.era===era&&(!naval()||(!t.land&&!t.air&&t.era===1))&&(k!=='ground'||s.continuation)).map(([k,t])=>btn('buy:'+k,img(k)+'<span>'+esc(t.name)+'<small>'+category({type:k})+' · '+t.hp+' HP · Move '+t.move+' · Range '+t.range+' · Power '+t.power+'</small><small>'+esc(t.description)+'</small></span><strong>'+t.cost+'</strong>'+icon('coin','#ffdf73'),'row blue',era>s.era||s.gold<t.cost)).join('')+'</div>'+
 (era>s.era?'<p>Reach '+E.ERAS[era]+' to build these designs.</p>':'<p>Choose a design to build it. You can undo purchases before ending your turn.</p>')+
 '<div class="stack">'+(naval()?'':btn('era','Eras'))+btn('close','Return','pale')+'</div>')
}
function era(){
 show('Age of '+E.ERAS[s.era],'<p>'+s.gold+' gold · '+(s.progression?'Spend gold to unlock the next era. Earlier designs remain available.':'This voyage stays in its starting era.')+'</p><div class="list">'+E.ERAS.map((v,i)=>{
  const designs=Object.entries(E.TYPES).filter(([k,t])=>t.era===i&&k!=='ground')
  return btn('yard:'+i,img(designs[0][0])+'<span>'+v+'<small>'+designs.map(([k,t])=>t.name).join(' · ')+'</small></span>'+icon('next'),'row '+(i===s.era?'gold':'blue'))
 }).join('')+ (s.era<3&&s.progression?btn('advance','Reach '+E.ERAS[s.era+1]+' · '+E.advanceCost(s)+' gold','gold',s.gold<E.advanceCost(s)):s.era===3?btn('spell',s.cooldown?'Starlight in '+s.cooldown+' turns':'Call Starlight','gold',!!s.cooldown):'')+'</div><p>Starlight reveals a radius of six tiles, dealing 3 damage to rivals within two tiles. It recharges in four turns.</p>')
}
function chart(globe=false){
 show(globe?'Globe':'World chart','<div class="stack">'+btn('chart','Chart',!globe?'gold':'blue')+btn('globe','Globe',globe?'gold':'blue')+btn('iso',cam.iso?'Flat view':'Isometric')+'</div><canvas id="world" style="aspect-ratio:'+(globe?'1':s.width+'/'+s.height)+'"></canvas><small>'+(globe?'Drag to rotate. ':'')+'Tap to center the same tile. Routes wrap east and west, with limits at both poles.</small>'+rule+
 '<div class="line"><h3>'+s.width+' × '+s.height+'</h3><small>'+(s.continuation?charted()+'% charted · ':'')+'Seed '+s.seed+'</small></div>'+
 '<div class="list">'+s.towers.filter(t=>!s.continuation||t.team===0).map(t=>btn('locate:'+t.id,icon('flag',color(s,t.team))+'<span>'+esc(t.name)+'</span><small>'+cell(t.x,t.y)+'</small>','row blue')).join('')+'</div>')
 if(globe)dispose=mountGlobe($('world'),s,cam,jump)
 else{world(s,$('world'),true);$('world').onclick=miniTap}
}
function jump(p){close();cam.x=p.x;cam.y=p.y;hover=p;paint();say('Tile '+cell(p.x,p.y)+(s.tileIds?' · #'+s.tileIds[p.y*s.width+p.x]:''))}
function miniTap(e){jump(chartPoint(e,s))}
$('mini').onclick=miniTap
function act(action){
 const [a,v,w]=action.split(':'),id=+v,u=units().find(q=>q.id===id)
 if(inMission&&['new','launch','naval','beacon','load'].includes(a))return
 if(tempo.handle(a))return
 if(deck.dispatch(a,v))return
 if(!a.startsWith('key'))deck.clear()
 if(horizonAction(action,{s,u:member(),btn,show,close,edit,select,say,render,focus,paint,animate}))return
 switch(a){
  case 'close':approval=undefined;crewId=null;return close()
  case 'end':return end()
  case 'new':return newGame()
  case 'launch':return start(newVoyage({width:+$('width').value,density:+$('density').value,era:+$('era').value,progression:$('progress').checked,seed:+$('seed').value},$('style').value))
  case 'menu':return menu()
  case 'naval':return start(openSea())
  case 'sail':{
   const route=seaRoute()
   if(!route)return
   const {f,t}=route
   return edit(()=>E.fleetOrder(s,f.id,t.x,t.y),()=>{
    select(units().find(q=>q.fleet===f.id),true)
    say(f.name+' → '+t.name+'. '+(s.live?clockHint():seaRoute()?'Send '+seaRoute().f.name+' to '+seaRoute().t.name+' too, then end your turn.':'Choose End turn to sail.'),3000)
   })
  }
  case 'beacon':return start(lastBeacon())
  case 'brief':return brief()
  case 'atlasFocus':{
   const q=units().find(q=>q.id===1)
   if(!q)return ui().crews()
   select(q,false,true);return inspect()
  }
  case 'surveyFocus':{
   const plane=units().find(q=>q.type==='survey')
   if(!plane)return yard(2)
   close();select(plane,false,true);return say('Fly closer to unidentified signals. Sunlens identifies within 16 tiles.')
  }
  case 'orders':return ui().orders(s.fleets.find(f=>f.id===id))
  case 'policy':return edit(()=>delegate(s,id,w),()=>{close();select(units().find(q=>q.fleet===id),true,true);say('Fleet orders updated. Tap a destination to take over.')})
  case 'replay':{
   tempo.pause()
   const point=s.replay&&battleFocus(s,s.replay,E.visible)
   close();if(!point)return say('No visible encounter to replay.')
   cam.x=point.x;cam.y=point.y;cam.z=Math.max(cam.z,innerWidth<650?60:86)
   hover=null;animate(s.replay,paint,3100,true);say('Replay · Turn '+(s.turn-1),3100);return
  }
  case 'orbit':return ui().orbit(v)
  case 'sector':{
   const sector=orbitStatus(s).sectors.find(q=>q.id===v)
   jump(sector);say(sector.name+' · Radius '+sector.radius+' · Next center '+cell(sector.nextX,sector.nextY));return
  }
  case 'orbitOrder':return edit(()=>orbitOrder(s,v,w),()=>{close();render();say(s.log[0])})
  case 'bases':return ui().bases(id)
  case 'baseUpgrade':return edit(()=>evolveBase(s,id,w),()=>{render();ui().bases(id)})
  case 'crews':return ui().crews()
  case 'research':return edit(()=>E.researchRecovery(s),()=>{render();ui().crews()})
  case 'recrew':crewId=id;return yard(E.TYPES[s.crews.find(q=>q.id===id).sourceType].era)
  case 'guide':return guide()
  case 'log':return log()
  case 'restart':return show('Restart voyage?','<p>Return to the opening position of this voyage. Your saved copy stays available.</p><div class="stack">'+btn('close','Cancel')+btn('confirmRestart','Restart','gold')+'</div>')
  case 'confirmRestart':return start(structuredClone(initial))
  case 'load':return $('file').click()
  case 'save':return saveSlot()
  case 'replace':return saveSlot(true)
  case 'resume':
   try{resumeSlot()}catch{close();say('That saved copy could not be opened.')}return
  case 'unit':close();select(u,false,true);if(u.refit||paused(s,u))return inspect();return say(u.fleet!=null?'A solo order detaches this unit from its fleet.':'Selected '+E.TYPES[u.type].name+'.')
  case 'gather':{
   const list=units().filter(q=>q.fleet==null&&!q.refit&&!paused(s,q)&&q.type!=='ground'&&!E.TYPES[q.type].land&&Number(E.TYPES[q.type].air)===id-1)
   if(!list.length){close();return say('No unassigned units of this kind.')}
   return edit(()=>{let count=0;for(const q of list)if(!E.assign(s,q.id,id))count++;return count?null:'Clear the fleet course before adding these units.'},()=>{
    close();select(list.find(q=>q.fleet===id),true,true);say(members().length+' units in '+fleet().name+'. Tap a destination.')
   })
  }
  case 'fleet':close();return select(units().find(q=>q.fleet===id),true,true)
  case 'fleets':return fleets()
  case 'inspect':if(u)select(u);return inspect()
  case 'assign':return edit(()=>E.assign(s,sel,id||null),()=>{close();select(member(),true,true)})
  case 'stop':return edit(()=>group?E.fleetOrder(s,group,null):E.order(s,sel,null),()=>{if(group)fleet().policy=null;close();render()})
  case 'follow':{
   const q=s.units.find(q=>q.id===id&&q.team&&contact(s,q)===2)
   close();if(q)tap(q,true);return
  }
  case 'cancelRefit':return edit(()=>E.cancelRefit(s,sel),()=>{close();render();say('Refit canceled. The crew is ready for orders.')})
  case 'evolution':return evolution()
  case 'evolve':return edit(()=>E.evolve(s,sel,v),()=>{close();render();say('Refitting unit #'+sel+' · '+refitLabel(member()))})
  case 'yard':return yard(v==null?s.era:id)
  case 'buy':return edit(()=>E.build(s,v,crewId),()=>{crewId=null;close();select(s.units.at(-1),false,true);say('Ready to sail. Tap a destination or join a fleet.')})
  case 'era':return era()
  case 'advance':return edit(()=>E.advance(s),()=>{render();yard()})
  case 'spell':tempo.pause();close();spell=!spell;render();return
  case 'undo':{
   if(tempo.running)return
   const snap=undo.pop();if(!snap)return
   s=JSON.parse(snap.state);sel=snap.sel;group=snap.group;spell=false;render();return say('Last change undone.')
  }
  case 'chart':return chart()
  case 'globe':return chart(true)
  case 'iso':close();cam.iso=!cam.iso;paint();return say(cam.iso?'Isometric view':'Flat view')
  case 'locate':return jump(s.towers.find(t=>t.id===id))
  case 'home':case 'center':close();focus(member()||s.towers.find(t=>t.team===0));return paint()
  case 'plus':zoom(1.25);return paint()
  case 'minus':zoom(.8);return paint()
 }
}
document.addEventListener('click',e=>{const a=e.target.closest('button[data-a]');if(a)act(a.dataset.a)})
sheet.addEventListener('cancel',()=>{dispose?.();dispose=null})
sheet.addEventListener('click',e=>{if(e.target===sheet){if(deck.panel)deck.back();else close()}})
function settleClock(finished,events=[],cycle=false){
 const lost=!member()
 if(lost){
  const u=members()[0]||units()[0]
  sel=u?.id??null;group=u?.fleet??null
  if(deck.cursor){deck.clear();hover=null}
 }
 if(finished){render();log();return}
 if(cycle)prepareArt()
 readout()
 if(lost||cycle||events.some(e=>e.type==='sunk'))deck.update()
 const taken=events.find(e=>e.type==='capture'&&tower(e)?.team===0)
 if(taken)say(taken.text,1700)
 else if(cycle)hint()
}
const tempo=createTempo({state:()=>s,show,close,btn,report:say,refresh:render,draw:paint,
 settled:settleClock,cancelAnimation:stopAnimation,canPlay:()=>!sheet.open&&!deck.cursor&&!spell,
 invalidateUndo:()=>{undo=[]}})
const deck=controlDeck({get:()=>({s,u:member()}),select,show,close,edit,render,say,paint,btn,esc,name,img,focus:p=>{cam.x=p.x;cam.y=p.y},sea,sheet,act,showTile:p=>{hover=p;paint()},routeSpell:()=>spell})
installPlayerFeedback(GAME_VERSION,()=>{
 if(sheet.open||!s)return
 tempo.pause()
 return 'starwake'
})
mountTravel(sea,{cam,sheet,dragBy,zoom,toTile:(x,y,hit)=>toTile(x,y,hit&&!spell&&!deck.cursor),tap:p=>{if(!deck.choose(p)){deck.clear();tap(p)}},schedule,hover:p=>{if(!deck.cursor)hover=p}})
addEventListener('resize',()=>{size();schedule()})
addEventListener('keydown',e=>{
 if(e.defaultPrevented||e.isComposing||e.target.isContentEditable||e.target.closest?.('input,textarea,select'))return
 if(e.key==='Escape'&&!sheet.open&&spell){spell=false;deck.clear();hover=null;render();return}
 if(tempo.toggleKey(e))return
 if((e.key==='t'||e.key==='T')&&!sheet.open&&tempo.running)tempo.pause()
 if(deck.keydown(e)||sheet.open||e.target.closest('button,input,select'))return
 if(e.key==='Escape'){spell=false;render()}

 if(e.key==='m')chart()
 if(e.key==='g')chart(true)
 if(e.key==='z'&&(e.ctrlKey||e.metaKey)){e.preventDefault();act('undo')}
 if(e.key.startsWith('Arrow')){dragBy(({ArrowRight:-1,ArrowLeft:1}[e.key]||0)*cam.z,({ArrowUp:1,ArrowDown:-1}[e.key]||0)*cam.z);paint()}
})
initMusic()
size()
let restored=false
if(window.STARWAKE_RESUME===true){
 try{resumeSlot();restored=true}catch{}
}
window.STARWAKE_RESUMED=restored
if(!restored&&window.STARWAKE_MISSION){
 try{start(importMission(window.STARWAKE_MISSION))}
 catch{if(!inMission){start(E.createGame());say('The mission could not be opened. This is a fresh voyage.',0)}}
}else if(!restored){
 if(window.STARWAKE_LIVE===true||location.hash==='#live'){start(openSea());tempo.menu()}
 else if(window.STARWAKE_NAVAL===true||location.hash==='#naval')start(openSea())
 else if(location.hash==='#horizon'){start(horizonDemo());act('horizon')}
 else if(location.hash==='#voyage')start(E.createGame({seed:173,width:128}))
 else if(location.hash==='#beacon')start(lastBeacon())
 else{start(openSea());menu(true)}
}
if(s)document.fonts.ready.then(paint)
