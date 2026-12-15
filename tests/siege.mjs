import assert from 'node:assert/strict'
import { make } from './routeFixture.mts'
import { apply, army, cities, refreshWorld, RuleError, sight } from '../release/src/rules.ts'
import { occupiedTown, waitingOutSiege } from '../release/src/siege.ts'
import { nextTip } from '../release/src/turnTips.ts'
import { publicGame } from '../release/src/view.ts'
import { fobIssue } from '../release/src/works.ts'

for (const scenario of ['last town', 'all occupied', 'second town', 'survivor', 'clear']) {
  const {g, u, add, at, city, reveal} = make('guard')
  const c = at(-5,-5)
  g.round = 24
  g.players[0].gold = 27
  if (scenario === 'second town' || scenario === 'all occupied') city(-2,-4,0)
  if (scenario === 'all occupied') add(-2,-4,'guard',1)
  if (scenario !== 'clear') add(-5,-5,'guard',1)
  if (scenario !== 'survivor') g.units = g.units.filter(v => v !== u)
  const post = at(-3,-5)
  Object.assign(post, {work:'fob',built:c.id})
  reveal()
  refreshWorld(g)
  const visible = sight(g,0)
  const game = publicGame(g,0,visible)
  const room = {game,you:0,visible:[...visible],solo:true}
  const wait = scenario === 'last town' || scenario === 'all occupied'
  assert.equal(waitingOutSiege(game,0), wait)
  assert.equal(Boolean(occupiedTown(game,0)), scenario !== 'clear')
  for (const sel of [-1, c.id]) {
    const tip = nextTip(room,sel,-1,false,0)
    assert.equal(tip.text.includes('End turn to wait'), wait)
    if (wait) assert.equal(tip.highlight,'end')
  }
  if (wait) {
    assert.equal(army(g,0).length, 0)
    assert.match(fobIssue(g,post,0),/occupier/)
    for (const t of cities(g,0))
      assert.throws(()=>apply(g,0,{type:'train',at:t.id,kind:'guard'}),RuleError)
    game.active = 1
    assert.equal(waitingOutSiege(game,0),false)
    game.active = 0
    game.winner = 1
    assert.equal(waitingOutSiege(game,0),false)
  } else if (scenario !== 'survivor') {
    apply(g,0,{type:'train',at:scenario==='clear' ? c.id : at(-2,-4).id,kind:'guard'})
    assert.equal(army(g,0).length,1)
  }
}
console.log('PASS no crews while occupied, free towns, remaining crews, forward bases and turn guidance')
