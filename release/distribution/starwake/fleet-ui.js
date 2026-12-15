import {category,membership,composition,mapRole} from './identity.js'
import * as E from './engine.js'

// The main controller owns selection, orders and Undo. These panels only
// describe the current snapshot and dispatch existing button actions.
export function fleetUI(s,{img,btn,show,esc,rule,cell,icon,name,place,ui,member,members,target,title,tower,teamName,refitLabel,sel,group}){
 const units=s.units.filter(u=>u.team===0)
 const fleetOf=u=>s.fleets.find(f=>f.id===u.fleet)
 const fleetName=u=>esc(membership(s,u))
 const loc=u=>cell(u.x,u.y)
 const art=u=>img(u.artKey||u.type)
 const hp=u=>u.hp+'/'+(u.maxHp||E.TYPES[u.type].hp)+' HP'
 const time=n=>n+' turn'+(n===1?'':'s')
 const side=t=>t.land?'Land':t.air?t.era===3?'Orbit':'Air':'Sea'
 // Probe the same reachability rule as the actual order without changing
 // membership, the current route or the Undo stack.
 const canJoin=(u,id)=>!E.assign({...s,units:[{...u}]},u.id,id)
 function row(u,action){
  const actionText=u.standDown===s.turn?'Standing down':u.refit?'Refitting · '+refitLabel(u):
   (fleetOf(u)?.target||u.target)?'To '+place(fleetOf(u)?.target||u.target):''
  return btn(action+':'+u.id,art(u)+'<span>'+name(u)+' #'+u.id+
   '<small>'+category(u)+' · '+fleetName(u)+'</small><small>'+hp(u)+' · '+loc(u)+'</small>'+
   (actionText?'<small>'+actionText+'</small>':'')+'</span>'+icon('next'),'row '+(u.id===sel?'gold':'blue'))
 }
 function fleets(){
  const controls=s.fleets.map(f=>{
   const rows=units.filter(u=>u.fleet===f.id)
   const refitting=rows.filter(u=>u.refit).length
   const detail=(composition(rows)||'Empty')+(refitting?' · '+refitting+' refitting':'')
   return '<div class="fleetline">'+btn('fleet:'+f.id,icon('flag','#aaddff')+'<span>Fleet · '+esc(f.name)+
    '<small>'+detail+' · '+place(f.target)+'</small></span>'+icon('next'),'row '+(group===f.id?'gold':'blue'),!rows.length)+
    btn('orders:'+f.id,f.policy==='claim'?'Claim':f.policy==='guard'?'Guard':'Orders','pale policy',!rows.length)+'</div>'
  }).join('')
  const ready=units.filter(u=>u.fleet==null&&!u.refit&&u.standDown!==s.turn&&u.type!=='ground'&&!E.TYPES[u.type].land)
  const air=ready.filter(u=>E.TYPES[u.type].air&&canJoin(u,2)).length
  const sea=ready.filter(u=>!E.TYPES[u.type].air&&canJoin(u,1)).length
  const gather=(id,n,what)=>btn('gather:'+id,'Group '+what+' ('+n+')','pale',!n)
  const refits=units.filter(u=>u.refit)
  const active=units.filter(u=>!u.refit)
  show('Fleets','<div class="list">'+controls+'</div>'+
   '<div class="stack">'+gather(1,sea,'ships')+(s.trial==='naval'?'':gather(2,air,'flyers'))+'</div>'+
   '<small class="tip">Solo ships join Northwind.'+(s.trial==='naval'?'':' Air and orbital units join Sundrift.')+
    (ready.length>air+sea?' Only units that can reach the current course can join.':'')+'</small>'+
   (refits.length?rule+'<h3>Refitting · '+refits.length+'</h3><div class="list">'+refits.map(u=>row(u,'unit')).join('')+'</div>':'')+
   (active.length?rule+'<h3>Your units · '+active.length+'</h3><div class="list">'+active.map(u=>row(u,'unit')).join('')+'</div>':
     refits.length?'':'<div class="list">'+btn('yard','Open shipyard','gold')+'</div>'))
 }
 function inspect(){
  const u=member()
  if(!u)return fleets()
  const spec=E.TYPES[u.type],base=tower(u),f=fleetOf(u)
  const summary='Move '+E.movement(s,u)+' · Range '+(u.range??spec.range)+' · Power '+E.power(u)
  const pending=u.refit,skipped=u.standDown===s.turn
  const course=f?.target||u.target
  const orders=course?'<p>'+fleetName(u)+' · To '+place(course)+'</p>':''
  const blocked=s.fleets.filter(q=>!pending&&!skipped&&q.id!==u.fleet&&!canJoin(u,q.id))
  const assign=(id,label)=>btn('assign:'+id,label,(u.fleet??0)===id?'gold':'blue',skipped||blocked.some(q=>q.id===id))
  const reason=blocked.length?'This unit cannot reach the current course of '+blocked.map(q=>esc(q.name)).join(' or ')+'.':
    f?'Solo detaches this unit from '+esc(f.name)+'.':'Joining a fleet replaces this unit’s course.'
  const actions=pending?
   '<div class="row">'+img(pending.type)+'<span><b>Refitting · '+refitLabel(u)+'</b><small>Stationary until complete. Canceling forfeits '+pending.cost+' gold.</small></span></div>'+
   '<div class="stack">'+btn('center','Locate')+btn('cancelRefit','Cancel refit','pale')+'</div>':
   '<div class="stack">'+btn('center','Locate')+btn('stop',group?'Clear fleet course':'Clear course','blue',skipped||!target())+
    (s.trial==='naval'?'':btn('evolution','Evolve','gold',skipped))+'</div>'+
   '<div class="stack">'+btn('keyActions','Unit orders','blue',skipped)+(!u.acted?btn('keySkip',skipped?'Revisit':'Stand down','pale'):'')+'</div>'+rule+
   '<h3>Assign '+name(u)+'</h3><div class="stack">'+assign(0,'Solo')+s.fleets.map(q=>assign(q.id,esc(q.name))).join('')+'</div>'+
   (skipped?'':'<small class="tip">'+reason+'</small>')
  show(name(u)+' #'+u.id,'<div class="row identity">'+art(u)+'<span><b>'+category(u)+'</b><small>'+fleetName(u)+'</small></span><small>'+loc(u)+'</small></div>'+ui().bars(u)+'<p>'+summary+'</p>'+(mapRole(u)?'<p>'+mapRole(u)+'</p>':'')+
   (u.used||u.moved?'<p>Orders begin next round.</p>':'')+
   (u.originalType&&!u.lineage?.length?'<p>Original design · '+esc(u.originalType)+(u.embarked?' · Embarked':'')+'</p>':'<p>'+esc(spec.description)+'</p>')+
   (u.lineage?.length?'<p>'+u.lineage.map(l=>esc(E.TYPES[l.to].name)+' · '+l.cost+' gold').join(' → ')+'</p>':'')+
   (base?'<p>'+place(u)+' · '+teamName(base.team)+(base.city?' · '+esc(base.hp)+' HP':'')+'</p>':'')+
   (skipped?'<p>Standing down this turn. Choose Revisit to give orders.</p>':'')+orders+actions+
   (group?rule+'<h3>Fleet · '+esc(f.name)+'</h3><div class="list">'+members().map(v=>row(v,'inspect')).join('')+'</div>':''))
 }
 function evolution(){
  const u=member()
  if(!u)return fleets()
  const current=E.TYPES[u.type],choices=E.evolutionOptions(s,u)
  const domain=E.domain(u)
  const same=t=>({Land:'land',Sea:'sea',Air:'air',Orbit:'space'})[side(t)]===domain
  choices.sort((a,b)=>Number(same(E.TYPES[b.type]))-Number(same(E.TYPES[a.type]))||E.TYPES[a.type].era-E.TYPES[b.type].era||a.cost-b.cost)
  const list=choices.map(({type,cost})=>{
   const t=E.TYPES[type],turns=t.era-current.era>1?2:1
   const health=Math.ceil(u.hp*t.hp/(u.maxHp||current.hp))
   return btn('evolve:'+type,img(type)+'<span>'+esc(t.name)+
    '<small>'+side(t)+' · '+time(turns)+' · '+health+'/'+t.hp+' HP'+(t.armor?' · '+t.armor+' armor':'')+'</small>'+
    '<small>Move '+t.move+' · Range '+t.range+' · Power '+(t.power+E.veterancy(u))+'</small>'+
    '<small>'+esc(t.description)+'</small></span>'+cost+icon('coin','#ffe374'),'row blue',s.gold<cost)
  }).join('')
  const empty=s.era===current.era?(s.era===3?'This unit has reached the final era.':s.progression?'Unlock the next era to refit this unit.':'This voyage stays in the current era.'):'No later design can use this tile and course.'
  show('Evolve '+name(u),'<div class="row">'+art(u)+'<span>Unit #'+u.id+' · '+hp(u)+'<small>'+s.gold+' gold available · '+u.xp+' XP retained</small></span></div>'+
   (choices.length?'<p>Choose a design to start. The unit holds position during the refit. Health assumes no further damage.</p><div class="list">'+list+'</div>':'<p>'+empty+'</p>')+
   '<div class="stack">'+btn('inspect','Back')+btn('era','Eras')+'</div>')
 }
 return {fleets,inspect,evolution}
}
