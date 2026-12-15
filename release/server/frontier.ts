import { newEraPlan } from '../src/eraPlan.ts'
import { fullStart } from '../src/unitRoles.ts'
import { frontierRadius, geography, openHarbors } from '../src/atlas.ts'
import { RuleError, around, deployOpening, openingTech, houses, random, sight, maxHp, dist, type Cell, type Game, type Seat, type Kind } from '../src/rules.ts'
import { cityLabel, tint } from '../src/world.ts'

export const frontierGrant = { gold: 12, population: 2, crews: ['scout', 'guard'], projects: 2 } as const

/** Expand a live Atlas without replaying any turn or exposing old players' private state. */
export function expandFrontier(game: Game, guest: Seat): Game {
  const n = game.players.length
  const equipped = fullStart(game.settings)
  const radius = frontierRadius(game.settings, n, game.radius)
  if (!radius || game.winner !== null)
    throw new RuleError('This match cannot open a Vast frontier.')
  if (!houses[guest.house] || !guest.name.trim() || guest.bot)
    throw new RuleError('Choose a human guest and a valid house.')
  const g = structuredClone(game)
  const generated = geography(radius, n + 1, g.settings.terrain, g.settings.atlas!, g.seed ^ 0x46524f4e)
  const oldByCoordinate = new Map(g.cells.map(c => [`${c.q},${c.r}`, c]))
  const ids = new Map<number, number>()
  g.cells = generated.cells.map((fresh, id) => {
    const old = oldByCoordinate.get(`${fresh.q},${fresh.r}`)
    if (old) { ids.set(old.id, id); return old }
    return fresh
  })
  const remap = (id: number): number => {
    const mapped = ids.get(id)
    if (mapped === undefined) throw new RuleError('The saved map contains an invalid tile reference.')
    return mapped
  }
  function references(c: Cell) {
    if (c.built !== undefined) c.built = remap(c.built)
    if (c.field !== undefined && c.field >= 0) c.field = remap(c.field)
    if (c.jurisdiction !== undefined && c.jurisdiction !== null) c.jurisdiction = remap(c.jurisdiction)
  }
  for (const c of oldByCoordinate.values()) references(c)
  g.cells.forEach((c, id) => { c.id = id })
  for (const p of g.players) {
    p.seen = p.seen.map(remap)
    if (p.survey) p.survey.echoes = p.survey.echoes.map(remap)
    for (const q of p.production ?? []) {
      q.at = remap(q.at)
      for (const order of q.items) {
        order.at = remap(order.at)
        if (order.type === 'build') order.city = remap(order.city)
      }
    }
    for (const group of p.groups ?? []) {
      group.targets = group.targets.map(remap)
      if (group.division) group.division.cities = group.division.cities.map(remap)
    }
    for (const report of p.reports ?? []) {
      report.from = remap(report.from)
      if (report.goal !== undefined) report.goal = remap(report.goal)
      if (report.finish !== undefined) report.finish = remap(report.finish)
      if (report.clearField !== undefined) report.clearField = remap(report.clearField)
      if (report.move !== undefined) report.move = remap(report.move)
      if (report.attack !== undefined) report.attack = remap(report.attack)
    }
    if (p.chart) p.chart = Object.fromEntries(Object.entries(p.chart).map(([key, c]) => {
      references(c)
      c.id = remap(c.id)
      return [remap(Number(key)), c]
    }))
  }
  for (const u of g.units) {
    u.at = remap(u.at)
    if (u.raid !== undefined) u.raid = remap(u.raid)
    delete u.command
    delete u.leader
  }
  for (const entry of [...g.log, ...(g.news ?? [])]) if (entry.at !== undefined) entry.at = remap(entry.at)
  for (const clash of g.clashes ?? []) { clash.from = remap(clash.from); clash.to = remap(clash.to) }
  for (const event of g.disasters ?? []) { event.at = remap(event.at); event.tiles = event.tiles.map(remap); if (event.witnessed) event.witnessed = event.witnessed.map(remap) }
  g.radius = radius
  g.settings.size = 'vast'
  const outside = (c: Cell) => Math.max(Math.abs(c.q), Math.abs(c.r)) > game.radius
  const frontier = g.cells.filter(outside)
  const lookup = new Map(g.cells.map(c => [`${c.q},${c.r}`, c]))
  const at = (q: number, r: number) => lookup.get(`${q},${r}`)!
  const rng = random(g.seed ^ 0x47554553)
  for (const c of frontier) {
    if (!c.deep && rng() < (c.terrain === 'hill' ? .27 : c.terrain === 'wood' ? .23 : .14))
      c.resource = ({ grass: 'fruit', wood: 'timber', hill: 'ore', sea: 'fish' } as const)[c.terrain]
  }
  const borderLand = g.cells.filter(c => !outside(c) && Math.max(Math.abs(c.q), Math.abs(c.r)) === game.radius && c.terrain !== 'sea')
  const oldHomes = g.cells.filter(c => !outside(c) && c.city && c.owner !== null)
  const candidates = frontier.filter(c => Math.max(Math.abs(c.q), Math.abs(c.r)) === (equipped ? radius - 2 : game.radius + 3) && Math.abs(c.q) < radius && Math.abs(c.r) < radius)
  const home = candidates.reduce((best, c) => {
    const value = (b: Cell) => Math.min(...oldHomes.map(h => dist(h, b))) +
      (b.terrain !== 'sea' ? 1 : 0) - (borderLand.length ? .4 * Math.min(...borderLand.map(h => dist(h, b))) : 0)
    return value(c) > value(best) ? c : best
  })
  const dry = (c: Cell) => {
    c.terrain = 'grass'; c.height = 7; c.depth = 0; delete c.deep
    if (c.resource === 'fish' || c.resource === 'ore') c.resource = 'fruit'
  }
  // The developed capital's two-tile territory remains entirely outside the old map.
  for (const c of frontier.filter(c => dist(c, home) <= 1)) dry(c)
  if (borderLand.length) {
    const goal = borderLand.reduce((best, c) => dist(c, home) < dist(best, home) ? c : best)
    let q = home.q, r = home.r
    while (q !== goal.q || r !== goal.r) {
      const c = at(q, r)
      if (outside(c)) dry(c)
      q += Math.sign(goal.q - q); r += Math.sign(goal.r - r)
    }
  }
  // Never cut a port or its connecting channel through the existing map.
  const formation = equipped ? (() => {
    const adjacent: Cell[][] = []
    for (const c of frontier) adjacent[c.id] = around(g,c).filter(outside)
    return openHarbors(frontier, [home], adjacent, new Uint8Array(g.cells.length))[0]
  })() : undefined
  const existingNames = new Set(g.cells.flatMap(c => c.city ? [c.city.name] : []))
  let townNumber = existingNames.size
  function nextName() {
    let name: string
    do name = cityLabel(townNumber++, g.seed)
    while (existingNames.has(name) || name.toLowerCase().endsWith('haven'))
    existingNames.add(name)
    return name
  }
  home.city = { name: nextName(), pop: frontierGrant.population, capital: n, trained: false,
    ...(g.settings.era === 'ready' ? { factory: true } : {}) }
  home.owner = n
  delete home.resource
  const neighbors = frontier.filter(c => dist(c, home) === 1 && c.terrain !== 'sea')
  neighbors[0].resource = 'fruit'; neighbors[0].built = home.id
  neighbors[1].terrain = 'wood'; neighbors[1].resource = 'timber'; neighbors[1].built = home.id
  for (const c of neighbors.slice(2, 5)) c.resource = 'fruit'
  const towns: Cell[] = []
  const townCandidates = frontier.filter(c => c.terrain !== 'sea' && dist(c, home) >= 4 && Math.abs(c.q) < radius && Math.abs(c.r) < radius)
  // Keep three independent settlements spaced apart, including one reachable expansion.
  townCandidates.sort((a, b) => dist(a, home) - dist(b, home) || a.id - b.id)
  for (const c of townCandidates) {
    if (towns.length === 3) break
    if (towns.some(t => dist(t, c) < 5) || oldHomes.some(t => dist(t, c) < 3)) continue
    dry(c); delete c.resource
    c.city = { name: nextName(), pop: 0, capital: null, trained: false }
    towns.push(c)
    const resource = frontier.find(b => dist(b, c) === 1 && (!equipped || b.terrain !== 'sea') && !b.city && b.built === undefined)
    if (resource) { dry(resource); resource.resource = 'fruit' }
  }
  // Recompute only new shoreline metadata; historical tiles remain byte-for-byte equivalent after remapping.
  for (const c of frontier) {
    const adjacent = [[0,-1],[1,0],[0,1],[-1,0]].map(([dq, dr]) => lookup.get(`${c.q+dq},${c.r+dr}`))
    c.coast = adjacent.reduce((mask, b, i) => mask | (b && (b.terrain === 'sea') !== (c.terrain === 'sea') ? 1 << i : 0), 0)
    if (c.terrain === 'sea' && adjacent.some(b => b && b.terrain !== 'sea')) { c.depth = 0; delete c.deep }
  }
  const tech = openingTech(g.settings, guest.house)
  g.players.push({ id: n, name: guest.name, house: guest.house, bot: false,
    ...(g.players.some(p => p.house === guest.house) ? { tint: tint(n) } : {}),
    gold: equipped ? 16 : frontierGrant.gold, light: 0, tech, seen: [], chart: {}, out: false })
  if (equipped) deployOpening(g,n,home,formation)
  else for (const [index, kind] of (frontierGrant.crews as readonly Kind[]).entries()) {
    const u = { id: g.nextId++, p: n, at: index === 0 ? home.id : neighbors[2].id, kind, hp: 0, used: false, moved: false }
    u.hp = maxHp(g, u); g.units.push(u)
  }
  const player = g.players[n]
  if (game.players[0].eraPlan) player.eraPlan = newEraPlan(g.settings, 'A')
  player.seen = [...sight(g, n)]
  for (const id of player.seen) {
    const c = g.cells[id]
    if (c.city || c.built !== undefined) player.chart![id] = structuredClone(c)
  }
  return g
}
