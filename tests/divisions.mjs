// Isolated game tests. No user data or network access.
import assert from 'node:assert/strict'
import {defaults,newGame,apply,army,sight,cities,RuleError,refreshWorld,dist,territory,canHouse} from '../release/src/rules.ts'
import {botTurn} from '../release/src/bot.ts'
import {defaultAtlas} from '../release/src/atlas.ts'
import {campaignDraft, campaignView, campaignLimit, canReviewCampaign, hasCitySuggestion, reviewKey} from '../release/src/campaignOrders.ts'
import {campaignPanel} from '../release/src/campaignPanel.ts'
import {commandPlan} from '../release/src/commandPlan.ts'
import {publicGame} from '../release/src/view.ts'
import {assignLineup} from '../release/src/rivals.ts'
import {nextTip} from '../release/src/turnTips.ts'

const opts={style:'division',launch:true,reserves:true,cities:true}
function fresh(seed=1,settings={},count=2) {
 const seats=Array.from({length:count},(_,id)=>({id,house:id%6,bot:id!==0,name:'Side '+id}))
 const g=newGame(seats,{...defaults,strongholds:true,...settings},seed)
 assignLineup(g.players,g.settings.rivals,seed)
 return g
}
// A stationary field order also has a destination. Tile zero is valid.
{
 const g=fresh()
 const u=army(g,0)[0], c=g.cells[0]
 const row={id:u.id, from:u.at, clearField:0, reason:'Clear the marked tile.'}
 const panel=campaignPanel(g,0,opts,{orders:[],now:[],later:[row]},false)
 const loc=c.city?.name ?? (c.beacon?'Beacon ':'')+'('+c.q+', '+c.r+')'
 assert(panel.includes('Clear field '+loc),'a reviewed stationary order needs a destination')
}
const clone=structuredClone
const preview=(g,options=opts)=>campaignDraft(campaignView(g,0),0,options)
function request(g,options=opts,finishTurn=false){
 const d=preview(g,options)
 return {type:'approvePlan',turn:g.turn,options,review:reviewKey(d),finishTurn}
}
function reject(g,p,req){
 const old=clone(g)
 assert.throws(()=>apply(g,p,req),RuleError)
 assert.deepEqual(g,old)
}
{
 const g=fresh(),before=clone(g)
 const req=request(g)
 assert.deepEqual(before,g)
 reject(g,1,req)
 for(const change of [{turn:g.turn-1},{finishTurn:true},{finishTurn:1},{review:'stale'},{options:{}},
   {options:{...opts,cities:0}},{options:{...opts,launch:'true'}},{options:{...opts,style:'move'}}])reject(g,0,{...req,...change})
 const changed=clone(g)
 changed.players[0].gold=0
 if(request(changed).review!==req.review)reject(changed,0,req)
 const safe=clone(g)
 apply(safe,0,req)
 apply(g,0,{...req,orders:[{type:'end'}],cost:-20,options:{...opts,extra:200}})
 assert.deepEqual(g,safe)
 assert.equal(g.players[0].campaignTurn,g.turn)
 reject(g,0,req)
 const privateFields=['groups','production','reports','campaignTurn','groupSeq']
 for(const key of privateFields)assert.equal(publicGame(g,1,sight(g,1)).players[0][key],undefined)
 assert.equal(campaignView(g,0).players[0].campaignTurn,g.turn)
 assert.equal(nextTip({game:campaignView(g,0),you:0,visible:[...sight(g,0)]},-1,-1,false,0).highlight,'end')
}
{
 const g=fresh(8),roster=army(g,0)
 const policy={...opts,cities:false,launch:false,reserves:false}
 const backup=clone(g)
 const d=preview(g,policy)
 assert.equal(d.now.length,0)
 assert.deepEqual(d.orders.map(q=>q.action.type),['groupOrder','division'])
 apply(g,0,request(g,policy))
 assert.equal(g.players[0].gold,backup.players[0].gold)
 assert.deepEqual(g.players[0].tech,backup.players[0].tech)
 assert.deepEqual(g.units,backup.units)
 assert.equal(g.players[0].production,undefined)
 const m=g.players[0].groups[0]
 assert.equal(m.division.reserves,undefined)
 assert.deepEqual(m.members,roster.map(u=>u.id))
 for(const mode of ['paused','review']){
  const test=clone(g)
  test.players[0].groups[0].division.mode=mode
  assert(!canReviewCampaign(test,0))
  assert.equal(preview(test).orders.length,0)
  apply(test,0,{type:'end'})
  assert(!test.players[0].reports?.length)
 }
 for(const job of ['capture','control','defend','move']){
  const test=clone(backup)
  const order={job,targets:[roster[0].at],members:[roster[0].id],radius:3,fire:'free'}
  apply(test,0,{type:'groupOrder',order})
  assert(!canReviewCampaign(test,0))
  assert.equal(preview(test).orders.length,0)
  reject(test,0,request(backup))
 }
 for(const partial of [{manual:true},{skipTurn:backup.turn},{orderedTurn:backup.turn}]){
  const test=clone(backup)
  Object.assign(army(test,0)[0],partial)
  assert(!preview(test).orders.some(q=>q.action.type==='groupOrder'))
 }
}
{
 // The player chart records current borders. A level-up can add a new
 // resource in the second ring before the chart has refreshed. Do not
 // offer a second growth order that the room would correctly reject.
 const g=fresh(1,{mode:'score'}), home=cities(g,0)[0]
 const me=g.players[0]
 g.round=9
 home.city.pop=1
 home.city.trained=true
 me.gold=16
 me.tech=['trade','trails','tactics','drill','steel','sailing']
 const ring=d=>g.cells.filter(c=>dist(c,home)===d&&!c.city&&!c.beacon&&!c.chest&&
      !g.units.some(u=>c.id===u.at)&&c.built===undefined)
 for(const c of g.cells)if(dist(c,home)<=2)delete c.resource
 const inside=ring(1).find(c=>territory(g,c)===home)
 const edge=ring(2).find(c=>!territory(g,c))
 assert(inside&&edge)
 inside.resource=edge.resource='fruit'
 inside.terrain=edge.terrain='grass'
 refreshWorld(g)
 apply(g,0,{type:'enqueue',at:home.id,order:{type:'train',kind:'guard',at:home.id},repeat:true})
 apply(g,0,request(g,{...opts,cities:false,launch:false}))
 delete me.campaignTurn
 const d=preview(g)
 assert.equal(d.orders[0]?.action.type,'build')
 assert.equal(d.orders[0]?.action.at,inside.id)
 assert(!d.orders.some(({action})=>action.type==='housing'))
 apply(g,0,request(g))
 assert.equal(home.city.pop,2)
 assert.equal(territory(g,edge),home)
 assert(!canHouse(g,home,0))
}
for(const condition of ['queued','paused','stopped','repeat']){
 const g=fresh()
 assert.equal(cities(g,0)[0].id,56)
 if(condition==='queued'||condition==='paused'){
  apply(g,0,{type:'enqueue',at:56,order:{type:'district',at:36,district:'tower'}})
  if(condition==='paused')apply(g,0,{type:'queue',at:56,op:'pause'})
 }else{
  apply(g,0,{type:'enqueue',at:56,order:{type:'train',kind:'guard',at:56},repeat:true})
  if(condition==='stopped')apply(g,0,{type:'queue',at:56,op:'stop'})
 }
 const before=clone(g.players[0].production)
 const plan=preview(g)
 assert.equal(plan.orders.some(q=>q.action.type==='enqueue'&&q.action.at===56),false)
 if(condition!=='repeat')assert(!plan.orders.some(q=>q.action.at===36||q.action.at===56))
 apply(g,0,request(g))
 assert.deepEqual(g.players[0].production,before)
 apply(g,0,{type:'end'}); apply(g,1,{type:'end'})
 if(condition==='queued'||condition==='paused'){
  const pending=g.players[0].production?.some(q=>q.items.some(o=>o.at===36&&o.district==='tower'))
  assert(pending||g.cells[36].district==='tower','reserved tower disappeared')
  if(condition==='paused')assert(pending)
 }
}
{
 // Reserve a growth site from a different city without locking the city's own queue.
 const g=fresh()
 const v=campaignView(g,0).cells.find(c=>c.id!==36&&c.id!==56&&c.terrain!=='sea'&&!c.city&&!c.beacon&&!c.chest&&!c.resource)
 assert(v)
 g.cells[v.id].owner=0;g.cells[v.id].city={name:'Harbor',capital:null,trained:false,pop:1}
 refreshWorld(g)
 g.players[0].production=[{at:v.id,paused:true,items:[{type:'district',at:36,district:'tower'}]}]
 g.players[0].gold=100
 assert(!preview(g).orders.some(q=>q.action.at===36))
}
for(const job of ['control','capture','defend','move']){
 const g=fresh(5,{mode:'score',era:'works',atlas:defaultAtlas})
 const player=g.players[0],original=army(g,0)[0],home=cities(g,0)[0]
 player.gold=60
 const order={job,targets:[home.id],members:[original.id],radius:2,fire:'return'}
 apply(g,0,{type:'groupOrder',order})
 apply(g,0,{type:'division',id:player.groups[0].id,division:{mode:'auto',name:'Elm',cities:[home.id]}})
 assert(canReviewCampaign(g,0))
 const saved=clone(player.groups[0])
 const policies={...opts,style:'support'}
 assert(preview(g).warning,'a new Campaign cannot overwrite an existing route')
 reject(g,0,request(g))
 const d=preview(g,policies)
 assert(!d.warning&&d.orders.length>0&&d.orders.length<=2)
 assert(d.orders.every(q=>!['division','groupOrder','dispatchGroup'].includes(q.action.type)))
 const req=request(g,policies)
 apply(g,0,req)
 const group=player.groups[0]
 assert.equal(group.id,saved.id)
 assert.deepEqual(group.division,saved.division)
 assert.equal(group.job,job)
 assert.deepEqual(group.targets,saved.targets)
 assert.equal(group.fire,'return')
 assert.equal(original.moved,false)
 assert(group.members.includes(original.id))
 assert.deepEqual(commandPlan(g,0,player.groups),d.later)
}
console.log('Approval, replay, manual orders, original missions, queue and site protection passed.')
let completed=0,approvals=0,commands=0,turns=0,finishes=0
for(const mode of ['beacon','score','conquest'])for(let i=0;i<12;i++){
 const g=fresh(92923+i*309,{mode,rivals:'mixed',era:['works','armor','ready','classic'][i%4],
  atlas:defaultAtlas,terrain:['islands','inland','divide','delta','caldera','fjords'][i%6],
  size:i%3===0?'small':'normal',difficulty:i%3===1?'hard':'normal',logistics:i===2,minefields:i===5,raids:i===9?'on':'off'},i===11?5:2)
 while(g.winner===null&&g.round<=120){
  if(g.active){botTurn(g);continue}
  const turn=g.turn,r=g.round
  turns++
  const visible=sight(g,0),chart=publicGame(g,0,visible)
  const draft=campaignDraft(chart,0,opts)
  assert(!draft.warning)
  if(g.players[0].groups?.length){
   const before=JSON.stringify(chart)
   assert.equal(hasCitySuggestion(chart,0),!!draft.orders.length)
   assert.equal(JSON.stringify(chart),before,'the shortcut may not spend or change the visible chart')
  }
  assert(draft.orders.length<=Math.max(2,campaignLimit(r,g.settings.mode)))
  const expected=clone(g),after=draft.orders.some(x=>x.action.type==='groupOrder')
  const finishTurn=!!(r>1&&draft.orders.length&&!after&&g.players[0].groups?.length&&r%2===0)
  for(const q of draft.orders)apply(expected,0,q.action)
  if(draft.orders.length){
   const req={type:'approvePlan',turn,review:reviewKey(JSON.parse(JSON.stringify(draft))),finishTurn,options:opts}
   const saved=JSON.parse(JSON.stringify(chart))
   assert.equal(reviewKey(campaignDraft(saved,0,opts)),req.review)
   apply(g,0,req);approvals++;commands+=draft.orders.length
   expected.players[0].campaignTurn=turn
   if(finishTurn&&expected.winner===null){apply(expected,0,{type:'end'});finishes++}
   assert.deepEqual(g,expected)
  }
  if(g.turn===turn&&g.winner===null){
   const v=campaignView(g,0)
   assert.deepEqual(commandPlan(g,0,g.players[0].groups),commandPlan(v,0,v.players[0].groups))
   apply(g,0,{type:'end'})
  }
 }
 assert.notEqual(g.winner,null)
 completed++
}
console.log(JSON.stringify({completed,turns,approvals,commands,finishes}))
