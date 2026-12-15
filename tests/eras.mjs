import assert from 'node:assert/strict'
import { apply, army, around, cities, defaults, income, moves, newGame, refreshWorld, studies } from '../release/src/rules.ts'
import { beginProjects, startEras } from '../release/src/eras.ts'
import { eraGate, qualifies, renewalRounds } from '../release/src/eraPlan.ts'
import { travelPlan } from '../release/src/travelPlan.ts'
import { make } from './routeFixture.mts'
import { planOrders } from '../release/src/orders.ts'
import { create, change, view } from '../release/server/rooms.ts'
import { Updates } from '../release/server/updates.ts'

const seats = ['Cloud', 'Cove'].map((name, id) => ({ name, id, bot: false, house: id }))
const settings = { ...defaults, mode:'conquest', strongholds:true, era:'works', roster:true, fairOrders:true }
function game(pref = 'A', extras = {}) {
  const g = newGame(seats, { ...settings, ...extras }, 70021)
  startEras(g, [pref, 'A'])
  return g
}
const end = g => apply(g, g.active, {type:'end'})
const nextRound = g => { end(g); end(g) }
const copy = x => JSON.parse(JSON.stringify(x))
const own = g => g.players[0]
const fixture = g => ({game:g, you:0, visible:own(g).seen})

// Invoke both real room boundaries, including random first-seat rotation.
for (const era of ['works', 'ready']) {
  const now = 12000
  const setup = {...settings, era, eraPreference:'B'}
  const solo = create({ op:'create', solo:true, settings:setup, name:'Local', house:0, opponents:3 }, 'SHOALS', now)
  assert(solo.room.game.players.every(p => p.eraPlan))
  assert.equal(solo.room.game.players[solo.room.host].eraPlan.pref,'B')
  const {room, key} = create({ op:'create', settings:setup, name:'Blue', house:0 }, 'GARDEN', now)
  const send = (key, op, params = {}) => change(room, {op, key, rev:room.rev, ...params}, now)
  const second = send(undefined,'join',{name:'Gold',house:1}).key
  send(key,'eraPreference',{pref:'E'})
  send(second,'eraPreference',{pref:'B'})
  assert.throws(() => send(key,'eraPreference',{pref:'Z'}))
  assert.equal(view(room,key,now).eraPreference,'E')
  assert.equal(view(room,second,now).eraPreference,'B')
  send(second,'ready',{ready:true})
  send(key,'start')
  const keys = [key,second].sort((a,b) => view(room,a,now).you - view(room,b,now).you)
  const g = room.game
  assert.equal(g.players[0].eraPlan.next,era === 'ready' ? 4 : 1)
  const at = g.players[0].eraPlan.next - 1
  const first = g.players[0].eraPlan.choices[at]
  assert.equal(first,keys[0] === key ? 'E' : 'B')
  assert.throws(() => send(keys[1],'play',{action:{type:'eraDirection',pref:'A',turn:g.turn}}))
  for (const pref of ['Z', null, {}, 1]) assert.throws(() => send(keys[0],'play',{action:{type:'eraDirection',pref,turn:g.turn}}))
  assert.throws(() => send(keys[0],'play',{action:{type:'eraDirection',pref:'A',turn:g.turn-1}}))
  const oldGold = own(g).gold
  send(keys[0],'play',{action:{type:'eraDirection',pref:'A',turn:g.turn}})
  assert.equal(own(g).eraPlan.choices[at],first)
  assert.equal(own(g).gold,oldGold)
  assert.equal(own(g).eraPlan.pref,'A')
  own(g).eraLoss = {id:4,kind:'guard'}
  const foreign = view(room,keys[1],now)
  assert.equal(foreign.game.players[0].eraPlan,undefined)
  assert.equal(foreign.game.players[0].eraLoss,undefined)
  assert.equal(foreign.game.settings.eraPreference,undefined)
  assert(foreign.game.units.filter(u=>u.p===0).every(u=>!u.eraMove&&!u.eraSight&&u.eraSource===undefined))
  const mine = view(room,keys[0],now)
  mine.game.players[0].eraPlan.earned[at] = 999
  assert.equal(own(g).eraPlan.earned[at],1)
  const cache = new Updates(10000)
  const committed = {...room,edition:'frontiers'}
  cache.remember(committed,now)
  const draft = cache.turn(room.code,now)
  const snapshot = copy(g)
  end(draft.game)
  own(draft.game).eraLoss.id = 999
  assert.deepEqual(copy(g),snapshot, 'discarding a pending turn must leave the committed match intact')
  const restored = copy(room)
  change(restored,{op:'play',key:keys[0],rev:room.rev,action:{type:'end'}},now)
  assert.equal(restored.game.players[1].eraPlan.earned[at],1)
  assert.equal(restored.game.players[1].eraPlan.choices[at],keys[1] === key ? 'E' : 'B')
}
console.log('PASS new solo and multiplayer starts, private plans, failed drafts and reload')

// No implicit upgrade. A real pre-release state has no era plan or project bonuses.
{
  const g = newGame(seats,settings,70021)
  const saved = copy(g)
  nextRound(saved)
  assert(saved.players.every(p=>!p.eraPlan))
  assert.throws(()=>apply(saved,0,{type:'eraDirection',pref:'E',turn:saved.turn}))
  assert.throws(()=>apply(saved,0,{type:'recover',at:cities(saved,0)[0].id,patient:1}))
}
for (const era of ['ready','works']) for (const mode of ['conquest','score','beacon']) {
  for (let i=era==='ready'?3:0; i<6; i++) {
    const s={era,mode}, gate=eraGate(s,i)
    assert(!qualifies(s,i,18,gate.earliest-1))
    assert(qualifies(s,i,gate.studies,gate.earliest))
    assert(!qualifies(s,i,gate.studies-1,gate.automatic-1))
    assert(qualifies(s,i,0,gate.automatic))
  }
}
{
  const g = game('B'), me=own(g)
  me.gold=80
  me.tech=['trade','masonry','tactics']
  while (g.round < 8) nextRound(g)
  assert.equal(me.eraPlan.next,2)
  apply(g,0,{type:'research',tech:'drill'})
  assert.equal(me.eraPlan.next,2)
  nextRound(g)
  assert.equal(me.eraPlan.earned[2],9)
  assert.equal(me.eraPlan.first[2],9)
}
{
  const g=game('E')
  nextRound(g)
  end(g)
  const before = copy(g)
  const scout=army(g,0).find(u=>u.kind==='scout')
  assert.equal(scout.eraMove,1)
  const projected=planOrders(fixture(g),[]).view.game
  assert.equal(projected.round,3)
  assert.equal(army(projected,0).find(u=>u.id===scout.id).eraMove,undefined)
  assert.deepEqual(copy(g),before)
  end(g)
  assert.equal(scout.eraMove,undefined)
  assert.equal(scout.eraSight,undefined)
}
console.log('PASS older rooms, all calendars, delayed research and expiration in off-turn plans')

// The paid queue runs before a free recruit. A lost crew is still eligible next round.
for (const situation of ['empty','repeat','occupied','both']) {
  const g=game(), me=own(g), city=cities(g,0)[0], crew=army(g,0)[0]
  g.round=17; g.turn=34; g.active=1
  me.gold=50; me.tech=Object.keys(studies)
  me.eraLoss={id:8,kind:'guard'}
  Object.assign(me.eraPlan,{next:4,earned:[1,4,8,13,0,0],choices:['B','B','B','B',0,0]})
  if (situation==='repeat'||situation==='both') me.production=[{at:city.id,items:[],repeat:'guard'}]
  city.city.pop=8
  g.units=g.units.filter(u=>u.p!==0||u===crew)
  crew.at=['both','occupied'].includes(situation)?city.id:around(g,city).find(c=>c.terrain!=='sea'&&!c.city).id
  refreshWorld(g)
  end(g)
  assert.equal(me.eraPlan.choices[4],'E')
  if (situation==='empty') {
    assert.equal(me.eraPlan.first[4],18)
    assert.equal(me.gold,50+income(g,0))
    assert.equal(army(g,0).at(-1).kind,'guard')
    assert.equal(me.eraLoss,undefined)
  } else {
    assert.equal(me.eraPlan.waiting.reason,situation==='occupied'?'occupied':'training')
    assert.equal(me.eraPlan.first[4],0)
    me.production=[]
    g.units=g.units.filter(u=>u.at!==city.id)
    nextRound(g)
    assert.equal(me.eraPlan.first[4],19)
    assert.equal(me.eraPlan.waiting,undefined)
  }
}
console.log('PASS earlier losses, paid queue priority, occupied cities and automatic retry')

// A Fold gates bonus must be usable even without Sailing. Mark the
// offer separately from using a tile outside the normal movement budget.
for (const sailing of [false, true]) for (const distance of [0, 1, 4]) {
  const {g,u,at,add,reveal} = make('titan')
  add(-1,1,'scout') // Keep the fourth step visible without occupying the route.
  g.settings.roster = true
  if (sailing) own(g).tech.push('sailing')
  startEras(g, ['E','A'])
  const plan = own(g).eraPlan
  Object.assign(plan, {next:6,earned:[1,4,8,13,18,27],choices:Array(6).fill('E')})
  g.round = 28
  beginProjects(g)
  reveal()
  assert.equal(u.eraMove, 2)
  assert.equal(plan.moveReady[27], 28)
  assert.equal(plan.first[5], 0)
  const goal = at(-1).id
  const route = travelPlan(g, u, goal)
  assert.equal(route.turns, 1)
  assert.equal(route.next, goal)
  assert.equal(route.path.length, 4)
  if (distance) apply(g, 0, {type:'move',id:u.id,at:at(-5+distance).id})
  assert.equal(plan.first[5], distance === 4 ? 28 : 0)
  nextRound(g)
  assert.equal(plan.moveReady[27], 28)
}
console.log('PASS Fold gates travel, short moves, skipped moves and separate bonus history')

for (const day of renewalRounds) for (const pref of ['B','E']) {
  const g=game(pref), me=own(g)
  g.round=day
  Object.assign(me.eraPlan,{next:6,earned:[1,4,8,13,18,24],choices:Array(6).fill(pref)})
  assert.throws(()=>apply(g,0,{type:'eraDirection',turn:g.turn,pref:'A'}))
  const town=cities(g,0)[0]
  town.city.pop=3
  beginProjects(g)
  if (pref==='B') {
    assert.equal(town.city.pop,5)
    assert.deepEqual(me.eraPlan.delivered,[[day,'level',2,day]])
  } else {
    const crew=army(g,0).filter(u=>u.eraMove===1)
    assert.equal(crew.length,2)
    assert.equal(me.eraPlan.moveReady[day],day)
    assert.equal(me.eraPlan.moveReady[24],undefined)
    assert.equal(me.eraPlan.delivered.length,0)
    const u=crew[0], ordinary=moves(g,{...u,eraMove:0})
    const target=[...moves(g,u).keys()].find(at=>!ordinary.has(at))
    assert.notEqual(target,undefined)
    assert.throws(()=>apply(g,0,{type:'move',id:u.id,at:-1}))
    assert.equal(me.eraPlan.delivered.length,0)
    apply(g,0,{type:'move',id:u.id,at:target})
    assert.deepEqual(me.eraPlan.delivered,[[day,'travel',1,day]])
  }
  nextRound(g)
  assert.equal(me.eraPlan.delivered.length,1)
  assert(!army(g,0).some(u=>u.eraMove))
}
{
  const g=game(), me=own(g), city=cities(g,0)[0], [a,b]=army(g,0)
  me.tech.push('drill')
  me.gold=7
  Object.assign(a,{kind:'guard',hp:8,at:city.id})
  Object.assign(b,{kind:'guard',hp:7,at:around(g,city)[0].id})
  const all={type:'recover',at:city.id}
  const one={...all,patient:b.id}
  for (const bad of [all,{...all,patient:null},{...all,patient:army(g,1)[0].id}])
    assert.throws(()=>apply(g,0,bad))
  const draft=planOrders(fixture(g),[one])
  assert.equal(draft.rows[0].cost,4)
  assert.equal(draft.rows[0].problem,undefined)
  assert.equal(me.gold,7)
  apply(g,0,one)
  assert.deepEqual([me.gold,a.hp,b.hp],[3,8,9])
  me.gold=10
  assert.throws(()=>apply(g,0,one))
  apply(g,0,all)
  assert.deepEqual([me.gold,a.hp,b.hp],[6,10,9])
}
console.log('PASS both capped renewals and exact 4-gold recovery with preview and repeat protection')
