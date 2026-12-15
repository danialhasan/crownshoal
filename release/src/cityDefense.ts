import { takesLand, still as needsRest } from './unitRoles.ts'
import {
  army, capacity, cities, damage, dist, fieldStops, moveOptions, on, peace, range, sightMask,
  stride, targets, trainCost, type Action, type Cell, type Game, type Unit,
} from './rules.ts'
import { reachable } from './commandPlan.ts'
import { wallCost, wallIssue } from './works.ts'

type Act = (a: Action) => void
type Threat = { city: Cell; rivals: Unit[] }
const ready = (g: Game, u: Unit) => !u.used && u.skipTurn !== g.turn
const canClaim = (g: Game, u: Unit) => u.p >= 0 && u.p !== g.active &&
  takesLand(u.kind) && (!g.pacts.length || !peace(g, g.active, u.p))

// Check next turn's routes on visible tiles only. A friendly blocker could
// move away this turn. Keeping it in place might be the only safe choice.
function approaches(g: Game, towns: Cell[]): Threat[] {
  const p = g.active, threats = new Map<number, Threat>()
  const nearby: Unit[] = []
  for (const u of g.units) {
    if (!canClaim(g, u)) continue
    const start = g.cells[u.at], speed = stride(g, u)
    for (const c of towns) if (dist(c, start) <= speed) {
      nearby.push(u)
      break
    }
  }
  if (!nearby.length) return []
  const visible = sightMask(g, p)
  const forecast = { ...g, units: g.units.filter(u => visible.has(u.at) &&
    !(u.p === p && ready(g, u) && !u.moved)) }
  for (const v of nearby) {
    if (!visible.has(v.at)) continue
    for (const at of reachable(forecast, v, visible)) {
      const city = g.cells[at]
      if (!city.city || city.owner !== p || at === v.at) continue
      if (!threats.has(at)) threats.set(at, { city, rivals: [] })
      threats.get(at)!.rivals.push(v)
    }
  }
  const priority = (t: Threat) => (t.city.city!.capital !== null ? 2 : 0) + (t.city.city!.wall ? 0 : 1)
  return [...threats.values()].sort((a, b) => priority(b) - priority(a) || a.city.id - b.city.id)
}

// A city changes hands at the start of the occupier's next turn. Recheck
// after each action and release everyone else as soon as the tile is clear.
function relieve(g: Game, foe: Unit, act: Act) {
  const city = g.cells[foe.at]
  const crew = army(g, g.active).filter(u => ready(g, u) &&
    dist(g.cells[u.at], city) <= stride(g, u) + Math.max(2, range(g, u, foe)))
  while (foe.hp > 0) {
    let best: { u: Unit; at: number; value: number } | undefined
    for (const u of crew) {
      if (!ready(g, u)) continue
      const still = u.moved || needsRest(u.kind)
      if (still && !targets(g, u).includes(foe)) continue
      for (const at of still ? [u.at] : moveOptions(g, u)) {
        const cell = g.cells[at], d = dist(cell, city)
        if (at !== u.at && fieldStops(g, cell, u)) continue
        const piece = at === u.at ? u : { ...u, at }
        if (d > range(g, piece, foe)) continue
        const hit = damage(g, piece, foe)
        const value = (hit >= foe.hp ? 40 : 0) + (d > range(g, foe) ? 5 : 0) + Math.min(hit, foe.hp) * 7 -
          dist(g.cells[u.at], cell) - (g.cells[u.at].city && at !== u.at ? 2 : 0)
        if (!best || value > best.value) best = { u, at, value }
      }
    }
    if (!best) return
    const { u, at } = best
    if (at !== u.at) act({ type: 'move', id: u.id, at })
    act({ type: 'attack', id: u.id, at: city.id })
  }
}

// Prefer a crew with no other exposed town in reach. Never keep the shared
// moveOptions buffer across a second route search or a committed action.
function returningCrew(g: Game, city: Cell, risks: Threat[], holding: Set<number>) {
  const available = []
  for (const u of army(g, g.active)) {
    if (!ready(g, u) || u.moved || holding.has(u.id)) continue
    const distance = dist(g.cells[u.at], city)
    if (distance > stride(g, u)) continue
    const steps = moveOptions(g, u)
    if (steps.includes(city.id))
      available.push({ u, distance, options: risks.filter(r => steps.includes(r.city.id)).length })
  }
  available.sort((a, b) => a.options - b.options || b.u.hp - a.u.hp || a.distance - b.distance || a.u.id - b.u.id)
  return available[0]?.u
}

// Melee victories can automatically move the winner off the city. Avoid
// chasing a wounded decoy while another visible rival can walk straight in.
function cover(g: Game, guard: Unit, rivals: Unit[], act: Act) {
  if (!ready(g, guard)) return
  const options = targets(g, guard).filter(v => rivals.includes(v) &&
    (damage(g, guard, v) >= v.hp
      ? range(g, guard) > 1 || rivals.length === 1
      : dist(g.cells[v.at], g.cells[guard.at]) > range(g, v) || guard.hp > damage(g, v, guard)))
  options.sort((a, b) => a.hp - b.hp || a.id - b.id)
  if (options.length) act({ type: 'attack', id: guard.id, at: options[0].at })
}

export function defendCities(g: Game, act: Act) {
  const p = g.active, holding = new Set<number>(), recruits: Threat[] = []
  const towns = cities(g, p)
  const taken = g.units.filter(u => g.cells[u.at].owner === p && g.cells[u.at].city && canClaim(g, u))
  const urgent = (v: Unit) => {
    const town = g.cells[v.at].city!
    return (town.wall ? 0 : 40) + (town.capital !== null ? 3 : 0) - v.hp
  }
  for (const v of taken.sort((a, b) => urgent(b) - urgent(a))) relieve(g, v, act)

  const risks = approaches(g, towns).filter(({ city }) => {
    const guard = on(g, city.id)
    if (!guard) return true
    if (guard.p !== p || !ready(g, guard)) return false
    holding.add(guard.id)
    return true
  })
  if (!risks.length) return { holding, recruits }
  const slots = capacity(g, p) - army(g, p).length
  let affordable = Math.min(slots, Math.floor(g.players[p].gold / trainCost(g, p, 'scout')))
  for (const [i, { city, rivals }] of risks.entries()) {
    const remaining = rivals.filter(v => v.hp > 0)
    if (!remaining.length) continue
    let guard = on(g, city.id)
    // A single free slot can save a second town if we send a local defender
    // to the first. Only let the defenders leave when replacements fit.
    const canTrain = !city.city!.trained && !city.city!.securing && affordable > 0
    const needCrew = !canTrain || affordable < risks.length - i
    if (needCrew && !guard) {
      guard = returningCrew(g, city, risks, holding)
      if (guard) act({ type: 'move', id: guard.id, at: city.id })
    }
    if (needCrew && guard) {
      holding.add(guard.id)
      cover(g, guard, remaining, act)
    } else {
      if (guard) holding.delete(guard.id)
      if (canTrain) affordable--
      recruits.push({ city, rivals: remaining })
    }
  }
  return { holding, recruits }
}

// Wait until normal moves finish. A defender may have stayed behind or the
// approaching rival may already be gone. Spend only on still-exposed cities.
export function trainDefenders(g: Game, recruits: Threat[], act: Act) {
  if (!recruits.length) return
  const p = g.active
  const open = recruits.filter(({ city, rivals }) =>
    !on(g, city.id) && !city.city!.trained && !city.city!.securing && rivals.some(v => v.hp > 0))
  let slots = capacity(g, p) - army(g, p).length
  const scout = trainCost(g, p, 'scout'), guard = trainCost(g, p, 'guard')
  for (const [i, { city }] of open.entries()) {
    const gold = g.players[p].gold
    if (slots > 0 && gold >= scout) {
      const count = Math.min(slots, open.length - i, Math.floor(gold / scout))
      const kind = gold >= guard + (count - 1) * scout ? 'guard' : 'scout'
      act({ type: 'train', kind, at: city.id })
      slots--
    } else if (gold >= wallCost && !wallIssue(g, city, p)) act({ type: 'wall', at: city.id })
  }
}
