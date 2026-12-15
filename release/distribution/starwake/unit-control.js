import {category,membership} from './identity.js'
import * as E from './engine.js'
import {contact} from './sight.js'

export const assigned=(s,u)=>s.fleets.find(f=>f.id===u?.fleet)
export const paused=(s,u)=>!!u&&u.standDown===s.turn
export function ready(s,u){
 const f=assigned(s,u)
 return !!u&&!u.team&&s.winner===null&&!u.acted&&!u.refit&&!paused(s,u)&&!u.target&&!f?.target&&!f?.policy
}
export function standDown(s,u){
 if(!u||u.team||u.acted||u.refit||s.winner!==null)return 'This unit cannot stand down now.'
 if(paused(s,u))delete u.standDown
 else u.standDown=s.turn
 return null
}
export function describe(s,u){
 if(!u)return 'No unit selected'
 if(paused(s,u))return 'Standing down · X to revisit'
 if(u.refit)return 'Refitting · '+u.refit.remaining+' left'
 if(u.acted)return 'Already acted this turn'
 const f=assigned(s,u)
 const target=f?.target||u.target
 return (f?f.name+' · ':'')+(f?.policy==='claim'?'Claim bases':f?.policy==='guard'?'Guard bases':target?'To '+target.x+', '+target.y:'Ready')
}
export function controlDeck({get,select,show,close,edit,render,say,paint,btn,esc,name,img,focus,sea,sheet,act,showTile,routeSpell}){
 let filtering=false,active=false,panel='',cursor=null,pending=null,choices=[],kind=''
 const deck=document.getElementById('cycle')
 const mine=()=>get().s.units.filter(u=>!u.team)
 const subset=()=>mine().filter(u=>!filtering||ready(get().s,u))
 const description=()=>{
  const {s,u}=get(),a=mine(),b=a.filter(q=>ready(s,q))
  const list=filtering?b:a,index=list.indexOf(u)
  return (filtering?'Ready':'All')+' '+(index<0?'–':index+1)+'/'+list.length+(filtering?'':' · '+b.length+' ready')
 }
 function reset(){
  filtering=false;active=false;panel='';cursor=null;pending=null;kind=''
 }
 function center(u){
  if(!u)return
  select(u,false)
  focus(u)
  sea.focus({preventScroll:true})
  paint()
 }
 function update(){
  const {s,u}=get()
  const count=mine().length
  deck.hidden=!count||s.winner!==null
  if(deck.hidden)return
  deck.classList.toggle('using',active)
  const tile=cursor&&kind
  deck.innerHTML=tile?
   '<span>'+tileName(cursor)+'</span>'+btn('keyPlot','Review','blue')+btn('keyBack','Back','blue'):
   btn('keyPrev','‹','step')+btn('keyFilter',description(),'filter')+btn('keyNext','›','step')+
   (u?btn('keyActions',active?'Orders · Enter':'Unit orders','blue'):'')+
   (active&&u?btn('keySkip',paused(s,u)?'Revisit · X':'Skip · X','blue',u.acted||u.refit):'')
  for(const [action,title] of [['keyPrev','Previous unit (Left arrow)'],['keyNext','Next unit (Right arrow)'],['keyFilter','Switch all and ready units (R)']]){
   const el=deck.querySelector('[data-a="'+action+'"]')
   if(el){el.title=title;if(action!=='keyFilter')el.setAttribute('aria-label',title)}
  }
 }
 function status(){
  const {s,u}=get()
  if(u)say(E.TYPES[u.type].name+' #'+u.id+' · '+category(u)+' · '+describe(s,u)+' · '+(u.acted||u.refit?'Enter for details':'Enter for orders'),0)
  else say('No units are available. Open Shipyard to build one.')
 }
 function cycle(step=1){
  active=true;cursor=null;kind=''
  const all=mine(),list=subset(),{u}=get()
  if(!list.length){update();say(get().s.live?'No ready units. Press R to see everyone.':'No ready units. Press R to revisit all units or end the turn.',0);return}
  let i=all.indexOf(u)
  for(let n=0;n<all.length;n++){
   i=(i+step+all.length)%all.length
   if(list.includes(all[i])){center(all[i]);break}
  }
  update();status()
 }
 function filter(){
  active=true;filtering=!filtering
  if(!subset().includes(get().u)&&filtering)return cycle()
  center(get().u);update();status()
 }
 function skip(){
  const {s,u}=get()
  close();panel='';active=true;kind='';cursor=null
  if(!u||u.acted||u.refit)return status()
  edit(()=>standDown(s,u),()=>{
   render();center(u);update()
   say(paused(s,u)?'Standing down this turn. Orders resume next turn. Press X to revisit.':'Orders restored for this turn.',0)
  })
 }
 function tileName(p){
  const {s}=get(),i=p.y*s.width+p.x
  const prefix=p.x+', '+p.y+' · '
  if(s.continuation&&!s.fog[i])return prefix+'Uncharted'
  const unit=s.units.find(q=>q.x===p.x&&q.y===p.y&&contact(s,q)>0)
  if(unit)return prefix+(contact(s,unit)===1?'Contact':esc(E.TYPES[unit.type].name))
  const tower=s.towers.find(q=>q.x===p.x&&q.y===p.y&&(!s.continuation||!q.team||s.fog[i]===2))
  return prefix+esc(tower?.name|| (s.land[i]?'Land':'Water'))
 }
 function move(dx,dy){
  const {s}=get()
  cursor={x:E.wrapX(s,cursor.x+dx),y:Math.max(0,Math.min(s.height-1,cursor.y+dy))}
  focus(cursor);showTile(cursor);update()
  say((kind==='spell'?'Starlight':kind==='fleet'?'Fleet course':kind==='solo'?'Solo course':'Tile mode')+' · Arrows move · Enter reviews · Esc returns',0)
 }
 function target(action){
  const {u}=get()
  close();panel='';active=true;kind=action
  cursor={x:u.x,y:u.y};sea.focus({preventScroll:true});move(0,0)
 }
 function offer(label,note,fn){
  if(fn)choices.push({label,note,fn})
 }
 function actions(){
  const {s,u}=get()
  if(!u||s.winner!==null)return say('No available unit.')
  active=true;panel='orders';cursor=null;kind='';pending=null;choices=[]
  const f=assigned(s,u),stopped=paused(s,u)
  if(u.refit){
   offer('Cancel refit','The gold already spent stays spent.',()=>confirm('Cancel this refit?',()=>E.cancelRefit(s,u.id)))
  }else if(!u.acted&&!stopped){
   offer('Set solo course',f?'This detaches the unit from '+f.name+'.':'Use arrows or tap a destination.',()=>target('solo'))
   if(f)offer('Set fleet course','Replace the objective for '+f.name+'.',()=>target('fleet'))
   if(u.target)offer('Clear course','Stop traveling and keep automatic encounters.',()=>confirm('Clear this course?',()=>E.order(s,u.id,null)))
   if(f)offer('Leave '+f.name,'Other members keep their orders.',()=>confirm('Leave '+f.name+'?',()=>E.assign(s,u.id,null)))
   for(const other of s.fleets)if(other!==f){
    const probe={...s,units:[{...u}]}
    if(!E.assign(probe,u.id,other.id))offer('Join '+other.name,'Follow its standing objective.',()=>confirm('Join '+other.name+'?',()=>E.assign(s,u.id,other.id)))
   }
   for(const o of E.evolutionOptions(s,u).filter(o=>o.cost<=s.gold)){
    const t=E.TYPES[o.type],turns=t.era-E.TYPES[u.type].era===1?'1 turn':'2 turns'
    offer('Refit to '+t.name,o.cost+' gold · '+turns,()=>confirm('Spend '+o.cost+' gold on '+t.name+'?',()=>E.evolve(s,u.id,o.type)))
   }
  }
  if(!u.acted&&!u.refit)offer(stopped?'Revisit unit':'Stand down',stopped?'Restore its existing orders.':'Skip this unit for one turn. Keep future orders.',()=>confirm(stopped?'Restore orders?':'Stand down for this turn?',()=>standDown(s,u)))
  show(name(u)+' #'+u.id,'<div id="unitOrders"><p><b>'+category(u)+'</b> · '+esc(membership(s,u))+'</p><p>'+esc(describe(s,u))+' · '+choices.length+' available</p><div class="list">'+
   choices.map((q,i)=>btn('keyChoice:'+i,'<span>'+esc(q.label)+'<small>'+esc(q.note)+'</small></span>','row blue')).join('')+
   (!choices.length?'<p>This unit has already acted. You can still review the map or another unit.</p>':'')+
   btn('keyBack','Back','pale')+'</div><p>Arrows browse. Enter chooses an order. You can review it before confirming.</p></div>')
  document.querySelector('#unitOrders button')?.focus({preventScroll:true})
  update()
 }
 function confirm(label,fn){
  panel='confirm';pending=fn
  const {u}=get()
  show('Confirm order','<div id="unitOrders"><div class="row">'+img(u.artKey||u.type)+'<span>'+name(u)+' #'+u.id+'<small>'+category(u)+' · '+esc(membership(get().s,u))+'</small></span></div><p>'+esc(label)+'</p><div class="stack">'+btn('keyBack','Back')+btn('keyConfirm','Confirm','gold')+'</div></div>')
  document.querySelector('[data-a="keyConfirm"]').focus()
 }
 function accept(){
  if(!pending||panel!=='confirm')return
  const fn=pending
  const {u}=get()
  if(edit(fn,()=>{
   close();panel='';cursor=null;kind='';pending=null;showTile(null);render();center(u);update()
   say('Order confirmed · '+describe(get().s,u)+(get().s.live?'. Choose Resume when ready.':'. Undo is available before the turn ends.'))
  }))return
 }
 function review(){
  const {s,u}=get()
  if(!u||!cursor)return
  const point={...cursor}
  if(kind==='spell')return confirm('Use Starlight at '+point.x+', '+point.y+'?',()=>E.starlight(s,point.x,point.y))
  if(paused(s,u)||u.refit||u.acted)return say('This unit cannot take a course now. Press Esc to return.')
  const f=assigned(s,u),fleet=kind==='fleet'&&f
  const list=fleet?s.units.filter(q=>!q.team&&q.fleet===f.id):[u]
  if(s.continuation&&!s.fog[point.y*s.width+point.x]&&list.some(q=>!E.TYPES[q.type].air))return say('Uncharted tile. Send a flyer or use Starlight to survey it first.')
  const plan=state=>fleet?E.fleetOrder(state,f.id,point.x,point.y):E.order(state,u.id,point.x,point.y)
  const probe={...s,units:list.map(q=>({...q})),fleets:s.fleets.map(q=>({...q}))}
  const error=plan(probe)
  if(error)return say(error)
  const who=fleet?'Send '+f.name:f?'Detach this unit and sail':'Set course'
  confirm(who+' to '+point.x+', '+point.y+'?',()=>{const failed=plan(s);if(!failed&&fleet)f.policy=null;return failed})
 }
 function back(){
  const prior=panel
  close();panel='';pending=null
  if(prior==='confirm'){
   if(kind){move(0,0);sea.focus({preventScroll:true});return}
   return actions()
  }
  const prev=kind
  cursor=null;kind='';showTile(null)
  if(prev==='solo'||prev==='fleet')return actions()
  active=prior==='orders'
  if(active)status()
  else say('',0)
  update();sea.focus({preventScroll:true})
 }
 function dispatch(a,v){
  if(!a.startsWith('key'))return false
  if(a==='keyPrev')cycle(-1)
  if(a==='keyNext')cycle(1)
  if(a==='keyFilter')filter()
  if(a==='keySkip')skip()
  if(a==='keyActions')actions()
  if(a==='keyChoice')choices[+v]?.fn()
  if(a==='keyConfirm')accept()
  if(a==='keyBack')back()
  if(a==='keyPlot')review()
  return true
 }
 function keydown(e){
  if(e.defaultPrevented||e.ctrlKey||e.altKey||e.metaKey||e.target.closest('input,textarea,select,[contenteditable=true]'))return false
  const k=e.key.length===1?e.key.toLowerCase():e.key
  const dx=Number(k==='ArrowRight')-Number(k==='ArrowLeft'),dy=Number(k==='ArrowDown')-Number(k==='ArrowUp')
  if(sheet.open){
   if(!panel||!document.getElementById('unitOrders'))return false
   if(k==='Escape'){e.preventDefault();back();return true}
   if(dx||dy){
    const buttons=[...sheet.querySelectorAll('#unitOrders button:enabled')]
    const i=buttons.indexOf(document.activeElement)
    buttons[(i+(dx||dy)+buttons.length)%buttons.length]?.focus()
    e.preventDefault();return true
   }
   if(k==='Enter'&&e.repeat)e.preventDefault()
   return true
  }
  if(k==='Enter'&&e.target.closest('button'))return false
  if(!['r','x','t','Enter','Escape','ArrowRight','ArrowLeft','ArrowUp','ArrowDown'].includes(k))return false
  if(!mine().length||get().s.winner!==null)return false
  if(e.repeat&&!dx&&!dy){e.preventDefault();return true}
  e.preventDefault()
  if(k==='Escape')back()
  else if(kind){
   if(dx||dy)move(dx,dy)
   if(k==='Enter')review()
   if(k==='t')back()
  }
  else if(k==='Enter')actions()
  else if(k==='t')target(routeSpell()?'spell':'tile')
  else if(dx)cycle(dx)
  else if(k==='r')filter()
  else if(k==='x')skip()
  else if(dy){target('tile');move(0,dy)}
  return true
 }
 return {keydown,dispatch,update,reset,back,get cursor(){return cursor},get panel(){return panel},
  choose(p){if(!kind)return false;cursor=p;move(0,0);review();return true},
  clear(){active=false;cursor=null;kind='';panel='';pending=null;update()}}
}
