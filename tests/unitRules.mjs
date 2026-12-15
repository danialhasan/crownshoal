import test from 'node:test'
import assert from 'node:assert/strict'
import {fixture,token} from './unitFixture.mjs'
import {newGame,defaults,army,cities,capacity,dist,atCoordinate,moves,sight,canSee,scoutContacts,targets,apply,
 range,replyRange,maxHp,trainCost,troops,canField,damage,airShield,refreshWorld,has,needsFactory,traversable,
 trainQueued,price,studies,RuleError} from '../release/src/rules.ts'
import {publicGame} from '../release/src/view.ts'
import {supplyNetwork,supplyPath} from '../release/src/supply.ts'
import {additions,roster,supportOnly,sectorOf,careBonus,shared,surveyCost} from '../release/src/unitRoles.ts'
import {ownSight,spottedBy} from '../release/src/airCover.ts'
import {campaignView,campaignDraft,reviewKey} from '../release/src/campaignOrders.ts'
import {commandPlan,reachable} from '../release/src/commandPlan.ts'
import {executeOrders} from '../release/src/groupExecution.ts'
import {runProduction} from '../release/src/production.ts'

const at=(g,q,r)=>atCoordinate(g,q,r).id
const home=(g,p=0)=>cities(g,p).find(c=>c.city.capital===p)
const view=(g,p=0)=>publicGame(g,p,sight(g,p))
const marks=(g,p=0)=>scoutContacts(g,p,sight(g,p))
const survey=(g,sector=2)=>({type:'survey',turn:g.turn,sector})
const expectFail=(g,p,a)=>{
 const before=structuredClone(g)
 assert.throws(()=>apply(g,p,a),RuleError)
 assert.deepEqual(g,before)
}
for(const build of [false,true])test('Mirrored budgets and city access · '+(build?'build':'all'),()=>{
 const g=fixture(build)
 assert.equal(g.radius,12)
 assert.deepEqual(army(g,0).map(u=>u.kind).sort(),build?['engineer','scout']:[...roster,'guard'].sort())
 assert.equal(g.active,0)
 assert.equal(g.players[0].gold,build?20:16)
 assert.equal(g.players[0].gold,g.players[1].gold)
 assert.equal(capacity(g,0),capacity(g,1))
 for(const u of army(g,0)){
  const foe=token(g,u.kind,1),c=g.cells[u.at],d=g.cells[foe.at]
  assert(foe && u.hp===foe.hp && c.q+d.q===0 && c.r+d.r===0)
  assert(has(g,0,troops[u.kind].tech),u.kind)
  assert.equal(traversable(u.kind,c),true)
 }
 assert.equal(sight(g,0).size,sight(g,1).size)
 assert.equal(new Set(g.units.map(u=>u.at)).size,g.units.length)
 for(const c of g.cells){
  const d=atCoordinate(g,-c.q,-c.r)
  assert.equal(d.terrain,c.terrain)
  assert.equal(d.resource,c.resource)
 }
})
test('All eight can be built and queued, with ordinary saves isolated',()=>{
 for(const k of roster){
  for(const source of ['train','enqueue','trainQueued']){
   const g=fixture(), city=home(g),gold=g.players[0].gold
   const a={type:'train',kind:k,at:city.id}
   const doIt=()=>{
    if(source==='trainQueued')trainQueued(g,0,city,k)
    else if(source==='train')apply(g,0,a)
    else {
     apply(g,0,{type:'enqueue',at:city.id,order:a})
     g.round++
     runProduction(g,0)
    }
   }
   delete g.settings.roster
   assert(!canField(g,k))
   assert.throws(doIt,RuleError)
   assert.equal(g.players[0].gold,gold)
   g.settings.roster=true
   doIt()
   const u=g.units.at(-1)
   assert.equal(u.kind,k)
   assert.equal(army(g,0).length,10)
   assert.equal(gold-g.players[0].gold,trainCost(g,0,k))
   assert.equal(g.cells[u.at].terrain==='sea',k==='destroyer')
   assert(u.used && city.city.trained)
   assert.equal(u.hp,maxHp(g,u))
  }
 }
})
test('Research and factory costs gate Build up as described',()=>{
 for(const k of roster){
  const g=fixture(true), city=home(g)
  const a={type:'train',kind:k,at:city.id}
  if(k!=='engineer')expectFail(g,0,a)
  const path=[]
  let t=troops[k].tech
  while(t&&!has(g,0,t)){assert(!path.includes(t));path.unshift(t);t=studies[t][2]}
  g.players[0].gold=500
  for(const tech of path)apply(g,0,{type:'research',tech})
  city.city.factory=false
  if(needsFactory(k))expectFail(g,0,a)
  city.city.factory=true
  if(k==='destroyer')expectFail(g,0,{...a,at:cities(g,0).find(c=>Math.abs(c.r)>=7).id})
  g.players[0].gold=trainCost(g,0,k)-1
  expectFail(g,0,a)
  g.players[0].gold++
  apply(g,0,a)
  assert.equal(g.players[0].gold,0)
 }
})
test('Allied sight permits a real action past own sight, including after a reload',()=>{
 for(const k of ['destroyer','jet','railgun']){
  const g=fixture()
  const u=token(g,k)
  const friend=token(g,'awacs')
  const target=targets(g,u).find(v=>dist(g.cells[v.at],g.cells[u.at])>ownSight(g,u))
  assert(target,'Beyond own sight for '+k)
  assert.match(spottedBy(g,u,target),/BVR · Seen by AWACS/)
  const hit=Math.min(damage(g,u,target),target.hp)
  const attack={type:'attack',id:u.id,at:target.at}
  const copy=structuredClone(g)
  const chart=view(copy)
  assert(targets(chart,token(chart,k)).some(v=>v.at===target.at))
  apply(copy,0,attack)
  assert.equal(copy.clashes.at(-1).hit,hit)
  assert.equal(copy.clashes.at(-1).back,0)
  // Strip every other source of shared sight. A mark alone is insufficient.
  g.units=g.units.filter(other=>other.p!==0||u===other)
  for(const city of cities(g,0)){city.owner=null}
  assert(!canSee(g,0,g.cells[target.at]))
  expectFail(g,0,attack)
  apply(g,0,survey(g,sectorOf(g.cells[target.at])))
  assert(marks(g).includes(target.at))
  assert(!view(g).units.some(v=>v.at===target.at))
  expectFail(g,0,attack)
  g.units.push(friend)
  assert(!marks(g).includes(target.at))
  apply(g,0,attack)
  assert.equal(g.clashes.at(-1).hit,hit)
 }
})
test('A forecast never borrows sight from a former position',()=>{
 const g=fixture(), jet=token(g,'jet'), foe=token(g,'engineer',1)
 g.units=[jet,foe]
 for(const c of cities(g,0))c.owner=null
 jet.at=at(g,0,2)
 const projected={...jet,at:at(g,0,-4)}
 assert(canSee(g,0,g.cells[foe.at]))
 assert(!canSee(g,0,g.cells[foe.at],projected))
 assert(!targets(g,projected).length)
})
test('A division sees the same cover as its preview and removes known support only after it falls',()=>{
 for(const hidden of [true,false]){
  const g=fixture(),first=token(g,'jet'),rival=token(g,'railgun',1),shield=token(g,'skyguard',1)
  const second={...first,id:g.nextId++},third={...first,id:g.nextId++}
  for(const c of g.cells){delete c.city;c.terrain='grass';c.owner=null}
  g.units=[first,second,third,rival,shield]
  first.at=at(g,0,0);second.at=at(g,0,-1);third.at=at(g,0,1)
  rival.at=at(g,hidden?4:3,0);rival.hp=3;shield.at=at(g,hidden?5:2,0);shield.hp=1
  refreshWorld(g)
  const visible=view(g)
  assert.equal(visible.units.some(u=>u.id===shield.id),!hidden)
  assert.equal(damage(g,first,rival),2)
  const task=(id,crew,goal)=>({id,members:crew.map(u=>u.id),targets:[goal.at],fire:'free',job:'capture',radius:2})
  const orders=hidden?[task(1,[first,second],rival)]:[task(2,[first],shield),task(3,[second,third],rival)]
  const plan=commandPlan(g,0,orders)
  assert.deepEqual(plan,commandPlan(visible,0,orders))
  assert.deepEqual(plan.map(b=>b.attack),hidden?[rival.at,rival.at]:[shield.at,rival.at,undefined])
  assert.equal(rival.airShield,undefined)
 }
})
test('Fog at overlapping cover yields the same plan and only spends the follow-up when needed',()=>{
 const plans=[]
 for(const behind of [false,true]){
  const g=fixture(),first=token(g,'jet'),rival=token(g,'railgun',1),shield=token(g,'skyguard',1)
  const second={...first,id:g.nextId++},third={...first,id:g.nextId++}
  for(const c of g.cells){delete c.city;c.terrain='grass';c.owner=null}
  g.units=[first,second,third,rival,shield]
  first.at=at(g,0,0);second.at=at(g,0,-1);third.at=at(g,0,1)
  rival.at=at(g,4,0);rival.hp=3;shield.at=at(g,3,0);shield.hp=1
  const more={...shield,id:g.nextId++,at:at(g,5,0)}
  if(behind)g.units.push(more)
  refreshWorld(g)
  const visible=view(g)
  assert(!visible.units.some(u=>u.id===more.id))
  const task=(id,crew,goal)=>({id,members:crew.map(u=>u.id),targets:[goal.at],fire:'free',job:'capture',radius:2})
  const orders=[task(2,[first],shield),task(3,[second,third],rival)]
  const plan=commandPlan(g,0,orders)
  assert.deepEqual(plan,commandPlan(visible,0,orders))
  assert.equal(plan[2].ifPresent,rival.id)
  plans.push(plan)
  const start=third.at
  executeOrders(g,0,plan)
  assert(!g.units.some(u=>u.id===rival.id))
  assert.equal(!!third.used,behind)
  if(!behind){
    assert.equal(third.at,start)
    assert.equal(third.orderedTurn,g.turn)
    assert.equal(commandPlan(g,0,orders).length,0)
    assert(moves(g,third).size>0)
  }
 }
 assert.deepEqual(plans[0],plans[1])
})
test('Aircraft cover uses one bonus and does not stack with terrain',()=>{
 const g=fixture(), a=token(g,'jet'), b=token(g,'railgun',1), cover=token(g,'skyguard',1)
 const c=g.cells[b.at]
 c.terrain='grass'
 assert.equal(airShield(g,b),true)
 const base=damage(g,a,{...b,airShield:false})
 const sea=token(g,'destroyer'), land=token(g,'railgun')
 assert.equal(damage(g,a,b),base-1)
 for(const u of [sea,land])assert.equal(damage(g,u,b),damage(g,u,{...b,airShield:false}))
 assert.equal(airShield(view(g),token(view(g),'railgun',1)),true)
 g.units.push({...cover,id:g.nextId++,at:at(g,c.q+1,c.r+1)})
 assert.equal(damage(g,a,b),base-1)
 c.terrain='wood'
 assert.equal(damage(g,a,b),base-1)
})
test('Support cannot act on rivals or capture. Railgun movement ends its turn.',()=>{
 const g=fixture()
 for(const u of army(g,0)){
  if(!supportOnly(u.kind))continue
  const enemy=token(g,'engineer',1)
  assert.equal(damage(g,u,enemy),0)
  assert.equal(range(g,u),0)
  assert.equal(replyRange(g,u),0)
  assert.deepEqual(targets(g,u),[])
  for(const [at] of moves(g,u))assert(!g.cells[at].city&&!g.cells[at].beacon)
  expectFail(g,0,{type:'attack',id:u.id,at:enemy.at})
 }
 const rail=token(g,'railgun')
 apply(g,0,{type:'move',id:rail.id,at:moves(g,rail).keys().next().value})
 assert(rail.moved && rail.used)
 assert.deepEqual(targets(g,rail),[])
})
test('Space Force has an isolated turn budget, validation, fog and snapshot semantics',()=>{
 const g=fixture(),me=g.players[0],gold=me.gold,seen=structuredClone(me.seen)
 const a=survey(g)
 assert.equal(marks(g).length,0)
 for(const sector of [-1,4,2.5,'2',NaN])expectFail(g,0,{...a,sector})
 expectFail(g,0,{...a,turn:g.turn+2})
 expectFail(g,1,a)
 const old=structuredClone(g)
 delete old.settings.roster
 expectFail(old,0,a)
 const start=fixture(true)
 expectFail(start,0,survey(start))
 me.gold=surveyCost-1;expectFail(g,0,a)
 me.gold=gold
 const before=view(g)
 apply(g,0,a)
 const positions=marks(g)
 assert(positions.length>0)
 assert.deepEqual(view(g).units,before.units)
 assert.deepEqual(view(g).cells,before.cells)
 assert.equal(me.gold,gold-surveyCost)
 assert.deepEqual(me.seen,seen)
 assert.deepEqual(marks(structuredClone(g)),positions)
 assert.equal(view(g,1).players[0].survey,undefined)
 const rival=g.units.find(v=>v.at===positions[0])
 const oldTile=rival.at
 rival.at=at(g,12,12)
 assert.deepEqual(marks(g),positions)
 rival.at=oldTile
 for(let i=0;i<4;i++)expectFail(g,0,survey(g,i))
 apply(g,0,{type:'end'})
 assert.equal(me.survey,undefined)
 assert.equal(marks(g).length,0)
 apply(g,1,{type:'end'})
 assert.deepEqual(marks(g),[])
 apply(g,0,survey(g,0))
 assert.deepEqual(marks(g),[])
})
test('Drone shows an anonymous contact, then identifies it as it approaches',()=>{
 const g=fixture(),u=token(g,'drone'),v=token(g,'awacs',1)
 g.units=[u,v]
 u.at=at(g,6,6)
 v.at=at(g,11,6)
 refreshWorld(g)
 assert(!sight(g,0).has(v.at))
 assert.deepEqual(marks(g),[v.at])
 assert(!view(g).units.some(i=>i.id===v.id))
 apply(g,0,{type:'move',id:u.id,at:at(g,8,6)})
 assert.deepEqual(marks(g),[])
 assert(view(g).units.some(i=>i.id===v.id))
})
test('A recovery truck helps resting neighbors once, never moving ones',()=>{
 for(const count of [0,1,2]){
  for(const moved of [true,false]){
   const g=fixture(),u=token(g,'guard'),r=token(g,'recovery')
   if(!count)g.units=g.units.filter(v=>v!==r)
   if(count===2)g.units.push({...r,id:g.nextId++,at:at(g,-4,-5)})
   assert.equal(careBonus(g,u),Number(count>0))
   const before=u.hp
   u.moved=moved
   apply(g,0,{type:'end'})
   assert.equal(u.hp,moved?before:before+4+Number(count>0))
  }
 }
})
test('An Engineer extends a connected land chain and loses it on a break',()=>{
 const g=fixture(), e=token(g,'engineer'), rival=token(g,'engineer',1)
 g.cells=g.cells.map(({id,q,r})=>({id,q,r,owner:null,terrain:r===-8?'grass':'sea'}))
 const site=at(g,-10,-8)
 g.cells[site].owner=0
 g.cells[site].city={capital:0,name:'Bridge',pop:1,trained:false}
 e.at=at(g,-6,-8)
 g.units=[e,rival]
 g.players[0].seen=g.cells.map(c=>c.id)
 g.players[0].chart={}
 refreshWorld(g)
 const tip=at(g,-4,-8), chain=supplyNetwork(g,0)
 assert.equal(chain.remaining[tip],0)
 assert.equal(chain.remaining[at(g,-3,-8)],-1)
 assert(supplyPath(chain,tip).includes(e.at))
 rival.at=at(g,-7,-8)
 assert.equal(supplyNetwork(g,0).remaining[tip],-1)
 rival.at=at(g,1,1)
 e.at=at(g,-5,-8)
 assert.equal(supplyNetwork(g,0).remaining[tip],-1)
})
test('Routes follow the normal movement rule for every new kind',()=>{
 const g=fixture()
 for(const kind of roster){
  const u=token(g,kind)
  const manual=new Set(moves(g,u).keys()), group=new Set(reachable(g,u,sight(g,0)))
  group.delete(u.at)
  assert(manual.size>0,kind)
  assert.deepEqual(group,new Set([...manual].filter(id=>sight(g,0).has(id))),kind)
  const game=structuredClone(g)
  const order={members:[u.id],targets:[[...manual][0]],job:'move',fire:'return',radius:2}
  apply(game,0,{type:'groupOrder',order,dispatch:true})
  assert.equal(token(game,kind).at,order.targets[0],kind)
 }
})
test('Marks cannot change a division review or automated actions',()=>{
 const g=fixture()
 const options={style:'division',cities:false,reserves:false,launch:true}
 const draft=()=>campaignDraft(campaignView(g,0),0,options)
 const before=draft()
 apply(g,0,survey(g))
 assert.deepEqual(draft(),before)
 assert(before.orders.length>0)
 const a={type:'approvePlan',turn:g.turn,options,review:reviewKey(before),finishTurn:false}
 apply(g,0,a)
 const members=g.players[0].groups.flatMap(m=>m.members)
 for(const u of army(g,0))assert(members.includes(u.id))
 expectFail(g,0,a)
 assert.equal(g.active,0)
})

test('A fixed route still stops for added danger, a wounded crew or a lethal move',()=>{
 for(const k of ['engineer','drone','railgun']){
  const g=fixture(),u=token(g,k),friend=token(g,'awacs'),foe=token(g,'jet',1)
  g.units=[u,friend,foe]
  u.at=at(g,-4,-4);friend.at=at(g,-2,-5);foe.at=at(g,3,-4)
  const next=at(g,-3,-4)
  refreshWorld(g)
  const run=()=>commandPlan(g,0,[{id:1,members:[u.id],job:'move',fire:'return',radius:2,targets:[next]}])[0]
  assert.equal(run().move,undefined)
  assert.match(run().reason,/exposure|unsafe/)
  foe.at=at(g,2,-4)
  assert.equal(run().move,next)
  u.hp=1
  assert.equal(run().move,undefined)
  assert.match(run().reason,/recover|unsafe/)
 }
})
