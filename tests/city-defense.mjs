// Run with node --experimental-strip-types tests/city-defense.mjs.
// These games are synthetic. Decisions go through the same action validator as a human turn.
import assert from 'node:assert/strict'
import { apply, army, atCoordinate, capacity, defaults, moves, newGame, on, refreshWorld, sight, troops } from '../release/src/rules.ts'
import { botTurn } from '../release/src/bot.ts'
import { defendCities, trainDefenders } from '../release/src/cityDefense.ts'
import { advanceBots } from '../release/src/pacing.ts'
import { clans } from '../release/src/rivals.ts'

export function example({town=false, funds=4, strongholds=false, difficulty='normal', rival, mode='conquest'}={}) {
  const seats = [{id:0, name:'West', bot:true, house:1, rival}, {id:1, name:'East', bot:false, house:0}]
  const settings = {...defaults, size:'large', era:'classic', strongholds, fairOrders:true, difficulty, mode, rivals:rival ?? 'classic'}
  const g = newGame(seats,settings,4321)
  g.round=6
  g.turn=11
  g.cells=g.cells.map(({id,q,r})=>({id,q,r,terrain:'grass',owner:null}))
  g.units=[]
  const tile=(q,r=0)=>atCoordinate(g,q,r)
  for(const p of g.players) {p.seen=[];p.chart={};p.gold=funds}
  function city(q,r,p,capital) {
    const c=tile(q,r)
    c.owner=p
    c.city={name:p?'Eastport':capital===null?'Meadow':'Westport',pop:0,capital,trained:false}
    return c
  }
  const home=city(town?4:0,0,0,0), front=town?city(0,0,0,null):home
  city(-5,5,1,1)
  tile(1,-2).beacon=true
  function piece(p,kind,q,r=0) {
    const u={p,kind,at:tile(q,r).id,id:g.nextId++,hp:troops[kind].hp,used:false,moved:false}
    assert(!on(g,u.at))
    g.units.push(u)
    return u
  }
  return {g,settings,seats,tile,piece,front,home}
}

function play(g) {
  refreshWorld(g)
  const replay=structuredClone(g), saved={game:structuredClone(g)}, log=[]
  botTurn(g,a=>log.push(a))
  for(const a of log) apply(replay,0,a)
  assert.deepEqual(replay,g)
  // Replay the same plan one beat at a time, including an in-progress reload.
  for(const a of log) {
    const beat=advanceBots(saved,1,true)
    assert.deepEqual(beat.action,a)
    if(saved.plan) saved.plan=structuredClone(saved.plan)
  }
  assert.deepEqual(saved.game,g)
  assert.equal(g.active,1)
  return log
}

function test() {
  let count=0
  for(const rival of [undefined,...clans]) for(const mode of ['conquest','score','beacon'])
  for(const difficulty of ['easy','normal','hard']) for(const strongholds of [true,false]) {
    const {g,home,piece}=example({rival,mode,difficulty,strongholds})
    const visitor=piece(1,'scout',-3,-3)
    const responder=piece(0,'scout',-1,-1)
    piece(0,'guard',5,5);piece(0,'guard',4,5)
    assert.equal(capacity(g,0),army(g,0).length)
    assert(sight(g,0).has(visitor.at))
    assert(moves(g,responder).has(home.id))
    play(g)
    assert.equal(on(g,home.id)?.p,0)
    assert(!moves(g,visitor).has(home.id))
    count++
  }
  console.log('PASS',count,'visible Scout cases with a mobile blocker, full capacity and replay')
  for(const funds of [3,4]) {
    const {g,home,piece}=example({funds})
    piece(1,'scout',-2)
    piece(0,'guard',4,5);piece(0,'guard',5,5)
    const log=play(g)
    assert.equal(on(g,home.id)?.kind,funds===4?'guard':'scout')
    assert.equal(log.filter(a=>a.type==='train').length,1)
    assert.equal(g.players[0].gold,0)
  }
  for(const variant of ['one slot','two slots','no slots']) {
    const {g,home,front,piece}=example({town:true,funds:variant==='two slots'?6:4})
    piece(1,'scout',2)
    const other=piece(0,'guard',5,5)
    piece(0,'guard',4,5)
    if(variant!=='two slots') piece(0,'guard',6,1).hp=7
    if(variant==='no slots') piece(0,'guard',2,1)
    const log=play(g)
    assert.equal(on(g,home.id)?.p,0,variant)
    assert.equal(on(g,front.id)?.p,0,variant)
    assert(log.some(a=>a.type==='move'&&a.id===other.id))
    assert.equal(log.filter(a=>a.type==='train').length,variant==='one slot'?1:variant==='two slots'?2:0)
  }
  console.log('PASS constrained training, two exposed cities, competing routes and unrelated movement')
  {
    const {g,home,piece}=example({funds:0})
    const v=piece(1,'scout',0)
    piece(0,'guard',-1);piece(0,'guard',1)
    const actions=play(g)
    assert(!g.units.includes(v))
    assert.equal(home.owner,0)
    assert.equal(actions.filter(a=>a.type==='attack'&&a.at===home.id).length,2)
  }
  {
    const {g,home,piece}=example({funds:2,strongholds:true})
    piece(1,'scout',-2)
    play(g)
    assert(home.city.wall)
    assert.equal(g.players[0].gold,0)
  }
  console.log('PASS active occupation cleared before capture and legal palisade fallback')
  for(const reason of ['fog','truce','cannot reach','plane','battleship','rogue','no funds','securing','already trained']) {
    const {g,piece,tile,home}=example({funds:reason==='no funds'?0:4})
    const kind=['plane','battleship'].includes(reason)?reason:'scout'
    const visitor=piece(reason==='rogue'?-1:1,kind,reason==='fog'?-4:-2,reason==='cannot reach'?-2:0)
    if(reason==='fog') assert(!sight(g,0).has(visitor.at))
    if(reason==='cannot reach') {tile(-1,-1).terrain='wood';home.terrain='hill';assert(!moves(g,visitor).has(home.id))}
    if(reason==='truce') g.pacts=[{from:0,to:1,until:g.round+2}]
    if(reason==='securing') home.city.securing=true
    if(reason==='already trained') home.city.trained=true
    const log=[],act=a=>{apply(g,0,a);log.push(a)}
    const {holding,recruits}=defendCities(g,act)
    trainDefenders(g,recruits,act)
    assert.equal(holding.size,0,reason)
    assert.deepEqual(log,[],reason)
  }
  const hidden=q=>{
    const {g,piece}=example()
    piece(1,'scout',q)
    piece(0,'guard',4,5)
    return play(g)
  }
  assert.deepEqual(hidden(-5),hidden(-6))
  console.log('PASS fog, truces, terrain, non-claimants, resource limits and city eligibility')
}
if(import.meta.url===new URL(process.argv[1],'file:').href) test()
