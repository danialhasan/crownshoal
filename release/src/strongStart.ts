import { atCoordinate, cities, refreshWorld, maxHp, landmarks, type Game, type Kind, type Unit } from './rules.ts'

// A reproducible, isolated solo opening. The rest of the match uses the same
// rules, save system, AI, victory conditions and fog as other Strongholds games.
export function strongStart(g: Game) {
  const p = g.players[0], home = cities(g, 0)[0]
  const tile = (q: number, r: number) => atCoordinate(g, home.q + q, home.r + r)!
  const town = landmarks(g).towns.find(c => c.owner === null && c.q === home.q - 4 && c.r === home.r + 6)!
  town.owner = 0
  town.city!.pop = 1
  home.city!.pop = 2
  home.city!.industry = true
  for (const c of [tile(-1, 0), tile(1, 1)]) c.built = home.id
  p.gold = 32
  p.tech = ['trade','tactics','sailing']
  const scout = g.units.find(u => u.p === 0)!
  scout.at = tile(1, 0).id
  const add = (kind: Kind, q: number, r: number) => {
    const u: Unit = { id: g.nextId++, hp: 0, kind, at: tile(q, r).id, p: 0, moved: false, used: false }
    u.hp = maxHp(g, u)
    g.units.push(u)
  }
  add('guard', 0, 2)
  add('ranger', 1, 2)
  add('scout', 2, 1)
  // A charted start makes the first campaign available without revealing enemy crews.
  refreshWorld(g)
  for (const c of g.cells) if (Math.max(Math.abs(home.q - c.q), Math.abs(home.r - c.r)) <= 7) {
    if (!p.seen.includes(c.id)) p.seen.push(c.id)
    if (c.city && c.owner === null) (p.chart ??= {})[c.id] = { ...c, city: { ...c.city } }
  }
}
