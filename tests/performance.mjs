// Behavioral contracts for the hot paths. Timing belongs in paired release
// measurements, so these checks also work under contention and in CI.
import assert from 'node:assert/strict'
import { newGame, defaults, houses, troops, cities, score, around, stride, range, sight, sightMask,
  movementCost, peace, traversable, fieldStops, publicTotals, moves, note, targets, canSee, dist } from '../release/src/rules.ts'
import { skipsSites, eyes, supportOnly } from '../release/src/unitRoles.ts'
import { defaultAtlas } from '../release/src/atlas.ts'
import { project, committedProjector } from '../release/src/view.ts'
import { pack, unpack } from '../release/src/changes.ts'
import { copyDraft, copyState } from '../release/src/draft.ts'
import { TurnPlan } from '../release/src/turnPlan.ts'
import { planOrders } from '../release/src/orders.ts'
import { reachable } from '../release/src/commandPlan.ts'
import { advanceBots, advanceRivals, advanceRoom } from '../release/src/pacing.ts'
import { botTurn } from '../release/src/bot.ts'

const wire=value=>JSON.parse(JSON.stringify(value))
function freeze(x) {
  if (x && typeof x==='object' && !Object.isFrozen(x)) {
    Object.freeze(x)
    for(const v of Object.values(x))freeze(v)
  }
  return x
}
function match(n, seed, era='ready') {
  const seats=Array.from({length:n},(_,id)=>({id,name:'Seat '+id,house:id%houses.length,bot:false,seenAt:1000}))
  const settings={...defaults,era,roster:true,strongholds:true,minefields:true,logistics:true,
    fairOrders:true,terrain:'islands',size:'normal',atlas:defaultAtlas}
  const game=newGame(seats,settings,seed)
  return {code:'CEDARS',host:0,seats,rev:29,settings,game,deadline:0,solo:false}
}

// A straightforward search with independent bookkeeping and no sentinel slots.
function reference(g,u,visible) {
  const taken=new Set(g.units.map(v=>v.at))
  const best=new Map([[u.at,stride(g,u)]]),queue=[u.at]
  for(const at of queue)for(const c of around(g,g.cells[at])) {
    if(!visible.has(c.id)||taken.has(c.id)||!traversable(u.kind,c)||
       (skipsSites(u.kind)&&(c.city||c.beacon))||
       (c.owner!==null&&peace(g,u.p,c.owner)))continue
    const left=best.get(at)-movementCost(g,u,c)
    if(left<0||left<=(best.get(c.id)??-1))continue
    best.set(c.id,left)
    if(left&&!fieldStops(g,c,u)&&(!(c.city||c.beacon)||c.owner===u.p))queue.push(c.id)
  }
  return Array.from(best.keys()).sort((a,b)=>a-b)
}
let searches=0,frames=0,commits=0
for(const n of [2,5,8,64]){
  const state=match(n,12585+n)
  const g=state.game
  for(const p of g.players)p.bot=true
  for(let i=0;i<2;i++){
    if(i)for(let j=0;j<n&&g.winner===null;j++)botTurn(g)
    const {counts,scores}=publicTotals(g)
    assert.deepEqual(counts,g.players.map(p=>cities(g,p.id).length))
    assert.deepEqual(scores,g.players.map(p=>score(g,p.id)))
    const render=committedProjector(state)
    const combined=sightMask(g,...g.players.map(p=>p.id))
    const union=new Set(g.players.flatMap(p=>[...sight(g,p.id)]))
    for(const cell of g.cells)assert.equal(combined.has(cell.id),union.has(cell.id))
    for(const p of g.players){
      const one=project(state,p.id,1000)
      assert.deepEqual(render(p.id,1000),one)
      const second={...state,rev:state.rev+1}
      const after=committedProjector(second)(p.id,1001)
      assert.deepEqual(wire(unpack(wire(one),wire(pack(one,after,false,true)))),wire(project(second,p.id,1001)))
      frames++
      const crew=g.units.find(u=>u.p===p.id)
      if(!crew)continue
      const visible=sight(g,p.id), mask=sightMask(g,p.id)
      for(const cell of g.cells)assert.equal(mask.has(cell.id),visible.has(cell.id))
      for(const kind of Object.keys(troops)){
        const u={...crew,kind}
        assert(range(g,u)<=6,'update the maximum range used by the rival planner')
        assert(eyes(u,troops[kind].move+1)+1<=7,'update the bound used by witnesses')
        assert(stride(g,u)<254)
        assert.deepEqual(reachable(g,u,visible),reference(g,u,visible))
        searches++
      }
    }
    const source=freeze(structuredClone(state))
    const isolated=copyState(source)
    assert.deepEqual(isolated,source)
    assert.notEqual(isolated.game.players[0].seen,source.game.players[0].seen)
    for(const p of isolated.game.players)for(const [id,c] of Object.entries(p.chart??{})){
      assert.notEqual(c,source.game.players[p.id].chart[id])
      if(c.city)assert.notEqual(c.city,source.game.players[p.id].chart[id].city)
    }
    const paced={game:isolated.game},direct=structuredClone(source.game)
    const actions=[]
    botTurn(direct,a=>actions.push(a))
    for(const action of actions){
      assert.deepEqual(advanceBots(paced,1,true)?.action,action)
      commits++
    }
    assert.equal(paced.plan,undefined)
    assert.deepEqual(paced.game,direct)
    assert.deepEqual(source,state)
  }
}
const sparse=JSON.parse('{"__proto__":{"neverOnObject":true}}')
sparse.a=[,0,null,,false,{k:5}]
sparse.b=sparse.a
const clone=copyDraft(sparse)
assert.deepEqual(clone,sparse)
assert.equal(clone.a,clone.b)
assert.equal(clone.neverOnObject,undefined)
assert.notEqual(clone.b[5],sparse.a[5])

for(const era of ['ready','works']){
  const state=match(8,751,era),p=1
  state.game.players[p].tech=[]
  state.game.players[p].gold=250
  const v=freeze(wire(project(state,p,1000)))
  const plan=new TurnPlan()
  plan.show(v,true)
  const actions=[]
  function append(a){
    const prior=freeze(plan.preview)
    const before=structuredClone(prior)
    assert.equal(plan.add(v,a),undefined)
    actions.push(a)
    assert.deepEqual(prior,before)
    const full=planOrders(v,actions)
    assert.deepEqual(plan.preview,full.view)
    assert.deepEqual(plan.review(v),full.rows)
    assert.deepEqual(plan.preview.game.players[p].seen,v.game.players[p].seen)
    assert.deepEqual(plan.preview.visible,v.visible)
  }
  append({type:'research',tech:'trade'})
  append({type:'research',tech:'trails'})
  for(const unit of plan.preview.game.units.filter(u=>u.p===p)){
    const g=plan.preview.game,ready=g.units.find(u=>u.id===unit.id)
    const at=Array.from(moves(g,ready).keys()).filter(id=>v.visible.includes(id)).at(-1)
    if(at!==undefined)append({type:'move',id:unit.id,at})
  }
  assert(actions.length>=3)
  const stale=structuredClone(plan.preview)
  const hidden=v.game.cells.find(c=>!v.visible.includes(c.id)&&!v.game.players[p].seen.includes(c.id))
  assert(hidden)
  assert.match(plan.add(v,{type:'move',id:actions.at(-1).id,at:hidden.id}),/not charted/)
  assert.deepEqual(plan.preview,stale)
  const next=structuredClone(v)
  next.game.players[p].gold=0
  next.rev++
  plan.receive(freeze(next),v)
  assert(plan.review(next).some(row=>row.problem))
  assert.deepEqual(plan.preview,planOrders(next,actions).view)
  plan.remove(next,0)
  assert.deepEqual(plan.review(next),planOrders(next,actions.slice(1)).rows)
  plan.reset()
  assert.equal(plan.preview,undefined)
  assert.equal(plan.size,0)
}

// Compare a cached seat with a full projection from scratch. Touch visible,
// unexplored and remembered cells, including a change only to an old chart.
{
  const saved=match(5,84571),seat=saved.game.active
  const player=saved.game.players[seat],visible=sight(saved.game,seat)
  const hidden=saved.game.cells.filter(c=>!visible.has(c.id)&&!c.beacon&&!player.seen.includes(c.id))
  assert(hidden.length>=2)
  const [unknown,remembered]=hidden
  player.seen.push(remembered.id)
  player.chart??={}
  player.chart[remembered.id]={...remembered,terrain:'wood'}
  const shown=[...visible].find(id=>!saved.game.cells[id].city)
  const source=freeze(saved),prior=freeze(committedProjector(source)(seat,2000))
  function verify(edit) {
    const next=structuredClone(source)
    next.rev++
    edit(next.game)
    const same=JSON.stringify(source.game.cells)===JSON.stringify(next.game.cells)
    const render=committedProjector(next,source.game,same)
    const cached=render(seat,2100,prior),fresh=project(next,seat,2100)
    assert.deepEqual(cached,fresh)
    assert.deepEqual(wire(unpack(wire(prior),wire(pack(prior,cached,false,true)))),wire(fresh))
    const other=(seat+1)%5
    assert.deepEqual(render(other,2100,prior),project(next,other,2100))
    return cached.game.cells
  }
  assert.equal(verify(()=>{}),prior.game.cells)
  assert.equal(verify(g=>{g.cells[unknown.id].chest=!g.cells[unknown.id].chest}),prior.game.cells)
  assert.notEqual(verify(g=>{g.cells[shown].chest=!g.cells[shown].chest}),prior.game.cells)
  assert.equal(verify(g=>{g.players[seat].chart[remembered.id].terrain='hill'})[remembered.id].terrain,'hill')
  verify(g=>{g.players[seat].seen.push(unknown.id)})
  verify(g=>{g.units=g.units.filter(u=>u.p!==seat)})
  verify(g=>{g.cells.find(c=>c.city&&c.owner===seat).owner=null})
  verify(g=>{g.cells.find(c=>c.city&&c.owner===seat).city.pop=5})
  verify(g=>{g.winner=seat})
  assert.deepEqual(prior,project(source,seat,2000))
}

// Replaying a plan from an earlier save is the independent reference for
// the fast path. Compare state at every stop, before and after a reload.
let checkpoints=0,partial=0
for (const hosted of [true,false]) for(const n of [2,5,8]){
  const {game}=match(n,21749+n)
  for(const p of game.players)p.bot=true
  for(let i=0;i<n*4&&game.winner===null;i++)botTurn(game)
  const observer=game.players.find(p=>p.id!==game.active&&!p.out).id
  game.players[observer].bot=false
  let state={game},expected=structuredClone(state)
  for(let step=0;step<n*5&&state.game.winner===null;step++){
    if(state.game.active===observer){
      botTurn(state.game)
      botTurn(expected.game)
      assert.deepEqual(state,expected)
      continue
    }
    if(!expected.plan){
      const actions=[]
      botTurn(structuredClone(expected.game),action=>actions.push(action))
      expected.plan={turn:expected.game.turn,actions,version:1}
    }
    const run=s=>hosted?advanceRoom(s):advanceRivals(s,observer,1)
    assert.deepEqual(run(state),run(expected))
    assert.deepEqual(state,expected)
    checkpoints++
    if(state.plan)partial++
    if(step%3===0){
      state=wire(state)
      expected=wire(expected)
    }
  }
}
assert(checkpoints>0&&partial>0)


assert(searches>=2000&&frames>=150&&commits>0)
console.log('PASS isolated drafts, movement, player projections and paced play',JSON.stringify({searches,frames,commits,checkpoints,partial}))


// A piece in a preview may have moved. Its old position cannot give it
// extra sight. Check the original per-target test, in the same unit order.
let comparisons=0,events=0
for (const n of [5,8,30,31,64,65]) {
  const g=match(n,751003+n).game
  const first=g.units.find(u=>u.p===0)
  const original=first.kind
  const position=first.at
  const kinds=Object.keys(troops)
  for (let k=0;k<kinds.length;k++) {
    first.kind=kinds[k]
    first.used=false
    first.moved=false
    for(let offset=0;offset<12;offset++) {
      first.at=(position+offset*101)%g.cells.length
      for(const u of [first,{...first,at:(first.at+43)%g.cells.length}]){
        const reach=range(g,u)
        const expected=supportOnly(u.kind)?[]:g.units.filter(v=>v.p!==u.p &&
          dist(g.cells[u.at],g.cells[v.at])<=reach &&
          (reach<=3 || canSee(g,u.p,g.cells[v.at],u)) &&
          (!g.pacts.length || !peace(g,u.p,v.p)))
        assert.deepEqual(targets(g,u),expected)
        comparisons++
      }
    }
  }
  first.kind=original
  first.at=position
  // Event audiences are frozen at the moment of the action. Compare to
  // individual ordered sight on both sides of the small-world boundary.
  const visible=g.players.map(p=>sight(g,p.id))
  const before=g.log
  g.log=[]
  for(let i=0;i<g.cells.length;i+=3) {
    if(g.cells[i].beacon)continue
    const also=i%4===0?g.players.length-1:undefined
    const expected=g.players.filter(p=>p.id===0||p.id===also||visible[p.id].has(i)).map(p=>p.id)
    note(g,0,'Observed',i,also)
    assert.deepEqual(g.log[0].audience,expected)
    events++
  }
  g.log=before
}
assert(comparisons>1000&&events>1000)
console.log('PASS unit lookup order, projected sight and event audiences',comparisons,events)

