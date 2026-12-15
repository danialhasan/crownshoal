// Isolated chart, actual game actions and projected views. No saved rooms.
import assert from 'node:assert/strict'
import { make } from './routeFixture.mts'
import { apply, cityGrowth, growingCities, cities, level, movementCost, populationLimit, refreshWorld,
  settlementIssue, territory, army, samCost, range, replyRange, damage, targets, sight, airShield, maxHp, income, capacity } from '../release/src/rules.ts'
import { publicGame } from '../release/src/view.ts'
import { botTurn } from '../release/src/bot.ts'
const copy = g=>JSON.parse(JSON.stringify(g))
for(const terrain of ['grass','wood','hill']){
  const {g,u,at,add,finish}=make('engineer')
  const c=g.cells[u.at]
  const other=add(0,1)
  c.terrain=terrain
  g.players[0].gold=6
  refreshWorld(g)
  assert(growingCities(g))
  const command={type:'found',turn:g.turn,id:u.id,at:c.id}
  const size=army(g,0).length
  u.moved=true
  for(const action of [{...command,turn:g.turn+1},{...command,id:other.id},{...command,at:other.at}])assert.throws(()=>apply(g,0,action))
  apply(g,0,command)
  assert.equal(g.players[0].gold,terrain==='wood'?2:0)
  assert.equal(army(g,0).length,size-1)
  assert(!army(g,0).includes(u))
  assert.equal(c.city.pop,terrain==='grass'?1:0)
  assert.equal(!!c.city.wall,terrain==='hill')
  assert.equal(c.city.capital,null)
  assert(c.city.securing && c.city.trained)
  assert.equal(cities(g,0).length,2)
  assert.equal(territory(g,at(-4,0)),c)
  const persisted=copy(g)
  assert.equal(cities(persisted,0).length,2)
  assert.equal(publicGame(g,0,sight(g,0)).players[0].settledTurn,g.turn)
  assert(!publicGame(g,1,sight(g,1)).players[0].settledTurn)
  assert.match(settlementIssue(g,0,g.cells[other.at]),/one city per turn/)
  assert.throws(()=>apply(g,0,command))
  finish()
  assert(!c.city.securing && !c.city.trained)
  assert.equal(settlementIssue(g,0,g.cells[other.at]),undefined)
}
for(const value of [{resource:'fruit'},{field:0},{scar:'flood'},{work:'fob'},{owner:1},{built:0},{chest:true},{beacon:true},{terrain:'sea'},{control:1},{quarter:true}]){
  const {g,u}=make('engineer')
  Object.assign(g.cells[u.at],value)
  g.players[0].gold=20
  refreshWorld(g)
  if(value.field!==undefined)g.cells[u.at].field=0
  assert.throws(()=>apply(g,0,{type:'found',turn:g.turn,id:u.id,at:u.at}))
  assert.equal(g.players[0].gold,20)
}
{
  const {g,u,city}=make('engineer')
  city(-3,2,null)
  refreshWorld(g)
  assert.match(settlementIssue(g,0,g.cells[u.at]),/3 tiles/)
  delete g.settings.roster
  assert.equal(populationLimit(g),5)
  assert.match(settlementIssue(g,0,g.cells[u.at]),/original/)
}
{
  const {g,u,at,finish}=make('engineer')
  const home=at(-5,-5)
  home.city.pop=5
  const blocked=at(-4,-4)
  blocked.resource='fruit'
  refreshWorld(g)
  const slots=capacity(g,0), earned=income(g,0)
  for(let i=1;i<=13;i++){
    finish()
    assert.equal(home.city.pop,Math.min(17,5+i))
    const expected=i<3?3:i<7?4:i<12?5:6
    assert.equal(level(home),expected)
    const quarters=g.cells.filter(c=>c.quarter)
    assert.equal(quarters.length,expected-3)
    assert(!blocked.quarter)
    assert.equal(capacity(g,0),slots+expected-3)
    assert.equal(income(g,0),earned+expected-3)
    assert.equal(publicGame(g,0,sight(g,0)).cells.filter(c=>c.quarter).length,quarters.length)
  }
  const street=g.cells.find(c=>c.quarter)
  street.terrain='hill'
  assert.equal(movementCost(g,u,street),1)
  assert.equal(cityGrowth(g,home),0)
  assert.equal(copy(g).cells.filter(c=>c.quarter).length,3)
}
{
  const {g,at,finish}=make('engineer')
  const home=at(-5,-5)
  home.city.pop=5
  Object.assign(at(-4,-4),{built:home.id,resource:'fruit'})
  Object.assign(at(-5,-4),{built:home.id,work:'mill'})
  refreshWorld(g)
  assert.equal(cityGrowth(g,home),2)
  finish()
  assert.equal(home.city.pop,7)
  home.city.securing=true
  assert.equal(cityGrowth(g,home),0)
}
console.log('PASS founding, site rules, reload, settlement limit, protected land, food and all six city levels')
{
  const {g,u,add}=make('skyguard')
  const jet=add(1,0,'jet',1),far=add(2,2,'jet',1),land=add(0,0,'guard',1),close=add(-3,0,'guard',1)
  const other=add(-5,1,'guard')
  refreshWorld(g)
  const action={type:'sam',id:u.id,at:u.at,turn:g.turn}
  const ordinary=damage(g,u,close)
  assert(!targets(g,u).includes(jet))
  assert(airShield(g,other))
  g.players[0].gold=samCost-1
  assert.throws(()=>apply(g,0,action))
  g.players[0].gold=samCost
  u.used=true
  assert.throws(()=>apply(g,0,action))
  u.used=false
  assert.throws(()=>apply(g,0,{...action,id:other.id,at:other.at}))
  assert.throws(()=>apply(g,0,{...action,turn:g.turn+1}))
  apply(g,0,action)
  assert.equal(g.players[0].gold,0)
  assert(u.sam && !u.used)
  assert.equal(replyRange(g,u),2)
  assert.equal(range(g,u,jet),6)
  assert.equal(range(g,u,land),2)
  assert.equal(damage(g,u,close),ordinary)
  assert(!targets(g,u).includes(jet),'a contact in the fog is insufficient')
  add(-1,1,'awacs')
  refreshWorld(g)
  assert(targets(g,u).includes(jet))
  assert(!targets(g,u).includes(far))
  assert(!targets(g,u).includes(land))
  assert(targets(g,u).includes(close))
  assert(airShield(g,other))
  g.players[0].gold=samCost
  assert.throws(()=>apply(g,0,action))
  assert.equal(g.players[0].gold,samCost)
  const pov=publicGame(copy(g),0,sight(g,0))
  const guard=pov.units.find(v=>v.id===u.id)
  assert(guard.sam && targets(pov,guard).some(v=>v.id===jet.id))
  const attack={type:'attack',id:u.id,at:jet.at}
  apply(pov,0,attack)
  apply(g,0,attack)
  assert.equal(jet.hp,maxHp(g,jet)-4)
  assert.equal(pov.units.find(v=>v.id===jet.id).hp,jet.hp)
  assert.equal(g.clashes.at(-1).back,0)
  assert(!targets(g,u).length)
}
for(const visible of [false,true]){
  const {g,add}=make('skyguard')
  add(1,0,'jet',1)
  if(visible)add(-1,2,'awacs')
  g.players[0].gold=8
  g.players[0].bot=true
  refreshWorld(g)
  const list=[]
  botTurn(g,a=>list.push(a.type))
  assert.equal(list.includes('sam'),visible)
}
console.log('PASS visible aircraft only, range and counter limits, cover, upgrade cost, bot decisions and preview parity')
