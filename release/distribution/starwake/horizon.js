import {TYPES,createGame,initializeExpansion,refresh,distance,echoReach,echoPower,echoDesign,echoBlock,echoEligible,tideEcho} from './engine.js'
import {contact,invalidateSight} from './sight.js'

// A fixed training chart with one shared identification, one anonymous
// signal still within reach, and another rival completely outside team sight.
export function horizonDemo() {
  const s=createGame({width:128,era:2,density:0,seed:416})
  s.trial='horizon'
  s.units=[]
  s.nextId=1
  const add=(type,x,y,team=0)=>s.units.push({
    type,x,y,team,id:s.nextId++,fleet:null,target:null,hp:TYPES[type].hp,acted:false
  })
  add('carrier',51,40)
  add('manta',52,42)
  add('survey',48,38)
  add('ironclad',63,40,1)
  add('cutter',66,43,1)
  add('kite',76,38,1)
  s.fog.fill(0)
  refresh(s)
  s.log=['Try Tide echo with both the Cloud Carrier and Dusk Manta while Sunlens has a clear view.']
  return initializeExpansion(s)
}

const tag=u=>TYPES[u.type].name+' #'+u.id
const tile=v=>v.x+', '+v.y
const order=(s,u,v)=>[u.id,v.id,v.x,v.y,s.turn].join(':')
const review=(s,u,v,btn)=>btn('horizonReview:'+order(s,u,v),
  '<span>Review · '+TYPES[v.type].name+'<small>'+tile(v)+' · '+distance(s,u,v)+' tiles away</small></span>','gold')
const unavailable='That choice is no longer available. Review shared sight.'
const explanation='<p>Only rivals identified by your side count. Anonymous signals and unseen tiles stay off this list.</p>'

export function horizonContext(s,u,v,btn) {
  if (!echoDesign(u) || s.era<2 || s.width<64 || contact(s,v)!==2) return ''
  const d=distance(s,u,v),sight=TYPES[u.type].sight
  const reason=echoBlock(s,u) || (d<=sight?'Inside personal sight.':d>echoReach?'Beyond Tide echo reach.':'')
  return '<p><b>Tide echo · '+tag(u)+'</b><br>Sight '+sight+' · Distance '+d+' · Team identified</p>'+
    (reason?'<p>'+reason+'</p>':'<div class="list">'+review(s,u,v,btn)+'</div>')
}

export function horizonPanel(s,selected,btn) {
  const options=s.units.filter(q=>q.team===0&&echoDesign(q))
  if (s.width<64 || s.era<2 || !options.length) return '<p>Tide echo unlocks in Sky on maps at least 64 tiles wide. Build a Cloud Carrier (Steam) or Dusk Manta (Sky).</p>'+explanation
  const u=options.includes(selected)?selected:options[0]
  const reason=echoBlock(s,u)
  const choices=reason?[]:s.units.filter(v=>echoEligible(s,u,v))
  const sight=TYPES[u.type].sight
  const trial=s.trial==='horizon'&&s.turn===1
  return (trial?'<p>Try both units. Your Sunlens survey plane identifies rivals within 16 tiles.</p>':'')+
    '<h3>'+tag(u)+' · '+(TYPES[u.type].air?'Air':'Sea')+'</h3>'+
    '<p>Personal sight ends at <b>'+sight+' tiles</b>. Tide echo reaches <b>'+(sight+1)+'–'+echoReach+'</b> using shared sight.</p>'+
    (reason?'<p>'+reason+'</p>':choices.length?
      '<h3>Team identified</h3><div class="list">'+choices.map(v=>review(s,u,v,btn)).join('')+'</div>':
      '<p>No identified rivals in this band. Bring a Sunlens closer.</p>')+
    explanation+'<div class="list">'+options.filter(q=>q!==u).map(q=>btn('horizonPick:'+q.id,'Switch to '+tag(q))).join('')+
    btn('horizonFocus:'+u.id,'Find '+tag(u))+'</div>'
}

export function horizonAction(action,{s,u,btn,show,close,edit,select,say,focus,paint,animate}) {
  const [key,...args]=action.split(':')
  if (!['horizon','horizonPick','horizonFocus','horizonReview','horizonCast'].includes(key)) return false
  invalidateSight(s)
  const [id,rivalId,x,y,turn]=args.map(Number)
  const actor=s.units.find(q=>q.id===id&&q.team===0&&echoDesign(q))
  const panel=selected=>show('Horizon · Tide echo',horizonPanel(s,selected,btn))
  if (key==='horizon') panel(u)
  else if (key==='horizonPick') panel(actor)
  else if (key==='horizonFocus') {
    if (actor) {close();select(actor,false,true)}
    else panel(u)
  } else {
    const v=s.units.find(q=>q.id===rivalId&&q.x===x&&q.y===y)
    if (turn!==s.turn || echoBlock(s,actor) || !echoEligible(s,actor,v)) {
      show('Horizon','<p>'+unavailable+'</p>'+btn('horizon','Review shared sight'))
    } else if (key==='horizonReview') {
      show('Cast Tide echo?', '<p><b>'+tag(actor)+'</b> sees '+TYPES[actor.type].sight+' tiles. Your side identifies the <b>'+TYPES[v.type].name+'</b> at '+tile(v)+', '+distance(s,actor,v)+' tiles away.</p>'+
        '<p>The echo deals '+echoPower+' damage before protection and spends this unit’s '+(s.live?'cycle':'turn')+'. Existing orders resume next '+(s.live?'cycle':'turn')+'.</p>'+
        '<div class="stack">'+btn('horizonPick:'+actor.id,'Back')+btn('horizonCast:'+order(s,actor,v),'Cast Tide echo','gold')+'</div>')
    } else {
      const n=s.events.length
      const ok=edit(()=>tideEcho(s,id,rivalId,x,y,turn),()=>{
        close()
        focus(v)
        select(actor,false)
        animate(s.events.slice(n),paint)
        say('Tide echo · '+s.events[n].text+' at '+tile(v)+'. Open Voyage → Horizon to switch units.')
      })
      if (!ok) panel(actor)
    }
  }
  return true
}
