import {composition} from './identity.js'
import * as E from './engine.js'
import {battleFocus} from './effects.js'
import {contact} from './sight.js'
import {orbitStatus} from './orbit.js'
import {baseInfo,baseOptions} from './bases.js'

export function panels(s,{img,btn,show,esc,rule,cell,icon}){
 function bars(u){
  const meter=(label,value,max,klass)=>'<div class="meter '+klass+'"><small>'+label+'</small><span><i style="width:'+Math.min(100,Math.round(100*value/max))+'%"></i></span><b>'+value+'/'+max+'</b></div>'
  return '<div class="vitals">'+meter('Health',u.hp,u.maxHp,'health')+
   (u.maxArmor?meter('Armor',u.armor,u.maxArmor,'armor'):'')+
   '<div class="line"><small>'+esc(u.crewName||'Crew #'+u.id)+'</small><b>'+u.xp+' XP · Rank '+E.veterancy(u)+'</b></div></div>'
 }
 function veteran(){return s.units.find(u=>!u.team&&u.id===1)}
 function covers(sector,u){
  return !!u&&Number.isInteger(u.x)&&Number.isInteger(u.y)&&u.x>=0&&u.y>=0&&u.x<s.width&&u.y<s.height&&E.distance(s,sector,u)<=sector.radius
 }
 function recoverySector(status,q){
  if(q.outcome!=='partial'||q.xp>=q.originalXp)return
  return status.sectors.filter(t=>t.recoverable&&covers(t,q)).sort((a,b)=>a.fuelCost-b.fuelCost)[0]
 }
 function recoveryOffer(status){
  for(const crew of s.crews){
   const sector=recoverySector(status,crew)
   if(sector)return {crew,sector,ready:canSend(status,sector,'shuttle')}
  }
 }
 function canSend(status,sector,id){
  return !!sector&&!status.used&&s.winner==null&&sector.fuelCost<=status.fuel&&status.craft.some(q=>q.id===id&&q.cost<=status.energy)
 }
 function hint(){
  const status=orbitStatus(s),u=veteran()
  const offer=recoveryOffer(status)
  if(offer?.ready){
   const {crew,sector}=offer
   return crew.name+' kept '+crew.xp+' XP. Use Orbit support to send a Shuttle to '+sector.name+' for '+(crew.originalXp-crew.xp)+' more XP.'
  }
  if(!u){
   if(s.crews.length)return s.crews[0].name+' has '+s.crews[0].xp+' XP. Open Crews to choose a new unit.'
   return 'The Last Beacon · Hold the tower for 3 points each turn.'
  }
  if(status.used)return s.live?'Resume the clock to move Northwind.':'The Last Beacon · Order sent. End turn to move Northwind and resolve the encounter.'
  if(s.turn===1)return 'The Last Beacon · Open Orbit support to protect the blue Atlas, or end turn to watch.'
  if(u.hp<u.maxHp&&status.sectors.some(t=>covers(t,u)&&canSend(status,t,'shuttle')))
   return 'The Last Beacon · Your '+E.TYPES[u.type].name+' has '+u.hp+' HP. Send a Shuttle from Orbit support to repair it.'
  return 'The Last Beacon · Hold the tower for 3 points each turn.'
 }
 function brief(){
  const status=orbitStatus(s),u=veteran(),offer=recoveryOffer(status)
  const t=s.towers.find(t=>t.name==='Last Beacon')
  const fleet=s.fleets.find(f=>f.id===1)
  const destination=t&&fleet?.target&&E.distance(s,fleet.target,t)===0
  const sector=offer?.ready?offer.sector:status.sectors.filter(q=>covers(q,u)).sort((a,b)=>a.fuelCost-b.fuelCost)[0]
  const replay=s.replay?.length&&battleFocus(s,s.replay,E.visible)
  const hasSignal=s.units.some(v=>v.team!==0&&contact(s,v)===1)
  const action=(a,k,title,detail,style='blue')=>btn(a,img(k)+'<span>'+title+'<small>'+detail+'</small></span>'+icon('next'),'row '+style)
  let body='<p>'+ (t?.team===0?'You hold the beacon and earn 3 points each turn.':'Hold the beacon for 3 points each turn.')+' Reach '+s.goal+' before Cinder Bay.</p><div class="list">'
  if(u){
   const name=E.TYPES[u.type].name
   const stats=u.hp+'/'+u.maxHp+' HP · '+(u.armor||0)+' armor · '+u.xp+' XP'
   body+=action('atlasFocus',u.type,u.type==='atlas'?'Save the Atlas':'Inspect '+name,stats+'<br>Inspect your unit or choose a refit.')
  }else if(s.crews.length){
   const q=offer?.crew||s.crews[0]
   body+=action('crews',q.sourceType,'Assign a veteran crew',esc(q.name)+' kept '+q.xp+' XP. Choose a new design in the Shipyard.')
  }else if(s.losses.length){
   body+=action('crews','atlas','Review the encounter','Check crew returns and improve future recovery odds.')
  }
  if(offer?.ready){
   body+=action('orbit:'+sector.id,'shuttle','Restore '+(offer.crew.originalXp-offer.crew.xp)+' XP','Send the Shuttle to '+sector.name+' before assigning '+esc(offer.crew.name)+'.','gold')
  }else if(u&&canSend(status,sector,'escort')){
   body+=action('orbit:'+sector.id,'escort','Choose support in '+sector.name,'Escort reduces incoming damage. Shuttle repairs up to 3 HP now.','gold')
  }else body+=action('orbit','escort','Orbit support',status.used?'Order sent. Your next order is available next turn.':'Check which allies are in each sector.')
  if(replay)body+=btn('replay','Replay turn '+(s.turn-1),'pale')
  if(fleet)body+=action('fleet:1','cutter','Lead Northwind',destination?
   (t.team===0?'Northwind is guarding the beacon. Choose the fleet to change its orders.':s.live?'Resume the clock to sail toward the beacon.':'Northwind will sail toward the beacon when you end the turn.'):
   'Select the fleet and tap the beacon to set its course.')
  if(s.units.some(q=>!q.team&&q.type==='survey'))body+=action('surveyFocus','survey',hasSignal?'Identify a contact':'Scout the coast',hasSignal?'Move the Sunlens within 16 tiles of a question mark.':'Send the Sunlens ahead to reveal new territory.')
  show('The Last Beacon',body+btn('close','Return to play','blue')+'</div>')
 }
 function crews(){
  const odds=E.recoveryChances(s),cost=E.recoveryCost(s),status=orbitStatus(s)
  const offer=recoveryOffer(status)
  const list=s.crews.map(q=>btn('recrew:'+q.id,img(q.sourceType)+'<span>'+esc(q.name)+'<small>'+q.xp+' XP retained · Choose a design</small></span>'+icon('next'),'row blue')).join('')
  const rescue=offer?.ready?btn('orbit:'+offer.sector.id,img('shuttle')+'<span>Restore '+(offer.crew.originalXp-offer.crew.xp)+' XP first<small>'+esc(offer.crew.name)+' · Send the Shuttle to '+offer.sector.name+' before assigning this crew.</small></span>'+icon('next'),'row gold'):''
  show('Veteran crews',
   (list?'<p>Choose a crew to take its experience into a new unit.</p><div class="list">'+rescue+list+'</div>':'<p>No crews are waiting for a new unit.</p>')+
   (s.losses.length?rule+'<h3>At the time of loss</h3>'+s.losses.slice(0,6).map(q=>'<p>Turn '+q.turn+' · '+esc(q.name)+' · '+esc(q.cause||'wreck')+' · '+(q.outcome==='lost'?'Crew lost':q.xp+' of '+q.originalXp+' XP saved')+'</p>').join(''):'')+
   rule+'<div class="line"><h3>Future recovery</h3><b>'+s.gold+' gold</b></div>'+
   '<p>Level '+s.recoveryLevel+' · Chance of keeping experience after a wreck</p>'+
   '<div class="chances"><span style="flex:'+odds.safe+'">Full '+odds.safe+'%</span><span style="flex:'+odds.partial+'">Half '+odds.partial+'%</span><span style="flex:'+odds.lost+'">Lost '+odds.lost+'%</span></div>'+
   '<p>Full recovery is '+E.recoveryChances(s,'fall').safe+'% after a fall and '+E.recoveryChances(s,'rift').safe+'% after a rift. Each rank adds one power at 10, 20 and 35 XP.</p>'+
   (cost?'<div class="list">'+btn('research','Improve recovery · '+cost+' gold','gold',s.gold<cost)+'</div>':'<b>Recovery research complete</b>'))
 }
 function bases(id){
  const list=s.towers.filter(t=>t.team===0)
  const t=list.find(q=>q.id===id)||list[0]
  if(!t)return show('Bases','<p>Claim a city or tide tower to start improving it.</p>')
  const b=baseInfo(t),opts=baseOptions(s,t)
  show('Develop a base','<div class="row">'+img(t.base||(t.city?'city':t.home?'home':'tower'))+'<span>'+esc(t.name)+'<small>'+esc(b?.name||'Unimproved')+' · '+cell(t.x,t.y)+'</small></span>'+btn('locate:'+t.id,'Locate')+'</div>'+
   '<p>'+(b?.description||'Choose a market for income or a pool for repairs. An occupied base changes hands with its improvements.')+'</p>'+
   '<div class="list">'+(opts.length?opts.map(o=>btn('baseUpgrade:'+t.id+':'+o.type,img(o.type)+'<span>'+o.name+'<small>'+o.description+'</small></span>'+o.cost+icon('coin','#ffdd6f'),'row blue',s.gold<o.cost)).join(''):t.baseTurn===s.turn?'<p>Work complete for this turn.</p>':'<b>Fully developed</b>')+'</div>'+rule+
   '<div class="line"><h3>Owned bases</h3><b>'+s.gold+' gold</b></div><div class="list">'+list.map(q=>btn('bases:'+q.id,img(q.base||(q.city?'city':q.home?'home':'tower'))+'<span>'+esc(q.name)+'<small>'+esc(baseInfo(q)?.name||'Unimproved')+'</small></span>'+icon('next'),'row '+(q===t?'gold':'blue'))).join('')+'</div>')
 }
 function orbit(id){
  const status=orbitStatus(s),sector=status.sectors.find(t=>t.id===id)||status.sectors[0]
  if(!sector)return show('Orbital fleet','<p>Reach Orbit to send a support craft.</p>')
  const allies=s.units.filter(u=>!u.team&&u.hp>0&&covers(sector,u))
  const repairs=allies.reduce((n,u)=>n+Math.max(0,Math.min(3,E.maxHealth(u)-u.hp)),0)
  const xp=s.crews.filter(q=>q.outcome==='partial'&&q.xp<q.originalXp&&covers(sector,q)).reduce((n,q)=>n+q.originalXp-q.xp,0)
  const atlas=s.trial==='beacon'&&veteran(),inRange=atlas&&covers(sector,atlas)
  const fuel=sector.fuelCost
  const locked=status.used?(s.live?'Order sent. Wait for the next cycle.':'Order sent. End turn to order again.'):fuel>status.fuel?'Resupply before traveling to '+sector.name+'.':status.energy<2?'End turn to restore 1 energy.':'Send one craft this turn.'
  const action=q=>{
   const needs=q.id==='cruiser'&&!sector.allies?'Needs an ally in this sector.':q.id==='shuttle'&&!sector.damaged&&!sector.recoverable?'No repairs or crew XP to restore.':q.cost>status.energy?'Needs '+(q.cost-status.energy)+' more energy.':''
   const effect=q.id==='escort'?'Allies here during the clash take 2 less damage per hit, down to 1.':
    q.id==='shuttle'?'Restore '+[repairs&&repairs+' HP',xp&&xp+' crew XP'].filter(Boolean).join(' and ')+' now.':'Collect 6 gold now.'
   const cost=q.cost+' energy · '+fuel+' fuel'
   const rescue=q.id==='shuttle'&&xp>0&&canSend(status,sector,q.id)
   return btn('orbitOrder:'+q.id+':'+sector.id,img(q.id)+'<span>'+q.name+'<small>'+cost+'</small><small>'+(needs||effect)+'</small></span>',rescue?'row gold':'row blue',status.used||fuel>status.fuel||!!needs)
  }
  show('Orbit support','<p>Send one support craft to a moving sector. Your orbital map units keep their own orders.</p><div class="line"><p>Turn '+s.turn+'</p><b>'+status.energy+'/'+status.capacity+' energy · '+status.fuel+'/'+status.fuelCapacity+' fuel</b></div><div class="weave">'+
   status.sectors.map(t=>btn('orbit:'+t.id,t.name,t===sector?'gold':'blue')).join('')+'</div>'+
   '<div class="line"><p>'+sector.allies+(sector.allies===1?' ally':' allies')+' · '+sector.damaged+' damaged'+(sector.recoverable?' · '+sector.recoverable+(sector.recoverable===1?' crew':' crews'):'')+'<small>'+
   (atlas?(inRange?E.TYPES[atlas.type].name+' is here. ':'Your '+E.TYPES[atlas.type].name+' is outside. '):'')+'Radius '+sector.radius+' tiles</small></p>'+btn('sector:'+sector.id,'View')+'</div>'+
   '<small>Center '+cell(sector.x,sector.y)+' · Next turn '+cell(sector.nextX,sector.nextY)+'</small>'+
   '<p><b>'+locked+'</b></p><div class="list">'+status.craft.map(action).join('')+'</div>'+
   '<div class="line"><p>Refilling fuel uses this turn’s order.</p>'+btn('orbitOrder:resupply:'+sector.id,'Resupply','pale',status.used||status.fuel>=status.fuelCapacity)+'</div>'+
   '<small>Gain 1 energy each turn. Sending a craft costs 1 fuel in the same sector or 2 to travel. Drifting is free.</small>'+
   '<div class="stack">'+btn('chart','World chart')+btn('spell',s.cooldown?'Wait '+s.cooldown+' turns':'Starlight','gold',!!s.cooldown)+'</div>')
 }
 function orders(f){
  const policy=f.policy||'manual'
  show('Fleet · '+esc(f.name),'<p><b>'+composition(s.units.filter(u=>!u.team&&u.fleet===f.id))+'</b></p><p>Choose a standing objective. You can check the first destination before ending the turn.</p><div class="list">'+
   [['claim','Claim towers','Seek a reachable rival or neutral base, then choose the next one.'],['guard','Guard bases','Move toward your base nearest a known rival or contact.'],['manual','Hold course','Stay with the current destination until you give a new order.']].map(([id,t,d])=>btn('policy:'+f.id+':'+id,icon('flag')+'<span>'+t+'<small>'+d+'</small></span>','row '+(policy===id?'gold':'blue'))).join('')+'</div>'+(s.trial==='naval'?'<p>Each tide tower earns one point per turn. Home ports stay safe.</p>':'<p>Sea fleets can hold the coast beside a land city. Send a land crew or flyer to claim the city itself.</p>'))
 }
 return {crews,bases,orbit,orders,bars,brief,hint}
}
