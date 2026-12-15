// node --experimental-strip-types tests/chatter.mjs
import assert from 'node:assert/strict'
import { exchange } from '../release/src/crewTalk.ts'
import { apply, maxHp, sight } from '../release/src/rules.ts'
import { publicGame } from '../release/src/view.ts'
import { make } from './routeFixture.mts'

function say(g, action, shown = g.units, visible = sight(g, 0)) {
  const view = publicGame(g, 0, visible)
  const before = structuredClone(view)
  const lines = exchange(view, 0, visible, new Set(shown.map(u => u.id)), action, 0)
  assert.deepEqual(view, before)
  return lines
}

// A Guard can be aboard ship without being a naval unit type.
{
  const {g, u, add, reveal} = make('guard')
  for (const c of g.cells) if (!c.city) c.terrain = 'sea'
  const target = add(-4, 0, 'guard', 1)
  const friend = add(-6, 0)
  reveal()
  const action = {type:'attack', id:u.id, at:target.at}
  apply(g, 0, action)
  assert.ok(u.hp > 0 && u.hp < maxHp(g, u))
  const [speaker, reply] = say(g, action)
  assert.deepEqual(speaker, {id:u.id, line:'Still afloat. ' + u.hp + ' HP.'})
  assert.deepEqual(reply, {id:friend.id, line:'Check the hull.'})
  assert.deepEqual(say(g, action, [friend, target]), [])
  assert.deepEqual(say(g, action, [u, target], new Set([u.at])), [speaker])
  assert.deepEqual(say(g, action, [u, friend], new Set([friend.at])), [])
  // No hidden defender, score, or combat log is needed to report the crew's condition.
  g.clashes = []
  target.hp = 1
  assert.deepEqual(say(g, action, [u]), [speaker])
}

for (const [kind, expected] of [['plane', 'Still flying.'], ['guard', 'Still standing.'], ['ranger', 'No damage here.']]) {
  const {g, u, add, reveal} = make(kind)
  const target = add(-4, 0, 'guard', 1)
  if (kind === 'ranger') target.hp = 1
  reveal()
  const action = {type:'attack', id:u.id, at:target.at}
  apply(g, 0, action)
  const suffix = u.hp === maxHp(g, u) ? '' : ' ' + u.hp + ' HP.'
  assert.equal(say(g, action)[0].line, expected + suffix)
}

// An old wound is not a new hit. An adjacent crew or water tile cannot
// change the outcome of this exchange.
{
  const {g, u, add, at, reveal} = make('titan')
  u.hp = 5
  at(-5, 1).terrain = 'sea'
  const target = add(-4, 0, 'guard', 1)
  target.hp = 1
  reveal()
  const action = {type:'attack', id:u.id, at:target.at}
  const before = structuredClone(publicGame(g,0,sight(g,0)))
  apply(g,0,action)
  const visible = sight(g,0), view = publicGame(g,0,visible)
  assert.equal(u.hp,5)
  assert(!view.units.some(v => v.id === target.id))
  const lines = exchange(view,0,visible,new Set([u.id]),action,0,-1,before)
  assert.equal(lines[0].line,'No new damage.')
}

// A saved route, a trip in progress and a reached stop all use return fire.
for (const [q, dispatch, expected] of [
  [4, false, 'Route marked.'], [4, true, 'On course.'], [-2, true, 'At our stop.'],
]) {
  const {g, u, at, task, reveal} = make()
  reveal()
  const action = {type:'groupOrder', order:task([at(q).id]), dispatch}
  apply(g, 0, action)
  assert.equal(say(g, action)[0].line, expected)
  if (q === 4 && dispatch) {
    g.players[0].reports[0].round--
    assert.equal(say(g, action)[0].line, 'Route received.')
  }
  const rule = {type:'engagement', members:[u.id], policy:'return'}
  apply(g, 0, rule)
  assert.equal(say(g, rule)[0].line, 'Return fire only.')
}

// The healthy unit in town must not speak for a patient next door.
for (const missing of [2, 4]) {
  const {g, u, at, add, reveal} = make('guard')
  const bystander = add(-5, -5)
  u.at = at(-5, -4).id
  u.hp -= missing
  g.players[0].gold = 20
  reveal()
  const action = {type:'recover', at:bystander.at}
  apply(g, 0, action)
  assert.deepEqual(say(g, action)[0], {id:u.id,
    line:missing === 2 ? 'Back to full strength!' : 'Up to ' + u.hp + ' HP.'})
  assert.deepEqual(say(g, action, [bystander]), [])
}
console.log('Crew chatter passed for combat, routes, engagement, recovery and visibility.')
