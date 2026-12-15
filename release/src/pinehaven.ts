import { atCoordinate, cities, maxHp, refreshWorld, type Game, type Kind, type Unit } from './rules.ts'

// Play the exact same opening with the standard rules, just contacts or
// both experimental orders. This is a new position, never a player save.
export function pinehaven(g: Game) {
  const tile = (q: number, r: number) => atCoordinate(g, q, r)!
  const home = cities(g, 0)[0], town = tile(1, 1), me = g.players[0]
  if (g.players.length !== 2 || !town.city || town.owner !== null || !home?.city)
    throw Error('Pinehaven needs the two-house Inland opening.')
  town.city.name = 'Pinehaven'
  home.city.pop = 2
  home.city.factory = true
  me.tech = ['trade','tactics']
  me.gold = 12
  g.units = []
  g.nextId = 1
  function add(p: number, kind: Kind, q: number, r: number) {
    const c = tile(q,r)
    c.terrain = 'grass'
    c.height = 7
    delete c.deep
    delete c.chest
    delete c.resource
    const u: Unit = { id: g.nextId++, at: c.id, p, kind, hp: 0, used: false, moved: false }
    u.hp = maxHp(g,u)
    g.units.push(u)
    return u.id
  }
  const patrol = [add(0,'artillery',-2,0), add(0,'ranger',-1,1)]
  const watch = add(0,'guard',-3,2)
  add(0,'scout',0,2)
  add(1,'guard',1,1)
  add(1,'scout',0,-1)
  add(1,'ranger',4,2)
  g.players[1].tech = ['trade','tactics']
  me.groups = [
    { id:1, members:patrol, job:'capture', targets:[town.id], radius:3, fire:'objective',
      division:{name:'Pinewatch', mode:'auto', cities:[], roe:'objective'} },
    { id:2, members:[watch], job:'defend', targets:[home.id], radius:2, fire:'return',
      division:{name:'Harbor Guard', mode:'auto', cities:[home.id], roe:'return'} }
  ]
  me.groupSeq = 2
  for (const p of g.players) { p.chart = {}; p.seen = [] }
  refreshWorld(g)
}
