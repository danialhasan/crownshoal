import { skipsSites } from './unitRoles.ts'
import {
  adjacentIds, charted, dist, fieldStops, has, movementCost, peace, sight, stride, traversable, troops,
  type Cell, type Game, type Unit,
} from './rules.ts'

export type Itinerary = {
  path: number[]
  next?: number
  turns: number
  uncertain: boolean
  blocked?: string
}
type Chart = { known: ReadonlySet<number>; visible: ReadonlySet<number> }

// An uncharted cell contributes only its coordinates. It is optimistic until
// revealed, never the placeholder ocean from a client's blank board.
export function canLand(kind: Unit['kind'], c: Cell) {
  return traversable(kind,c) && !(skipsSites(kind) && (c.city || c.beacon))
}

// Search arrival time in turns, then remaining movement. The earliest visit
// dominates every later visit because a crew can finish its turn on any tile.
// Entering a neutral site, or stopping in a field, uses up the current turn.
// Speed for the next turn depends on the *new* starting tile.
export function travelPlan(g: Game, u: Unit, goal: number, bias = 1, chart?: Chart, radius = 0): Itinerary {
  const blocked = (message: string): Itinerary => ({ path: [], turns: 0, uncertain: false, blocked: message })
  const start = g.cells[u.at], end = g.cells[goal]
  if (!end || !start || !g.players[u.p]) return blocked('Choose a point on the map.')
  if (dist(start,end) <= radius) return { path: [], turns: 0, uncertain: false }
  const visible = chart?.visible ?? sight(g,u.p)
  const known = chart?.known ?? new Set([...g.players[u.p].seen, ...visible])
  const n = g.cells.length
  // Cache each destination once per query. Several neighboring visits may
  // consider it with different budgets, but use the same private chart.
  const occupied = 1, closed = 2, unknown = 3, openTile = 4, stopTile = 5
  const state = new Uint8Array(n)
  const fee = new Uint8Array(n)
  const speed = new Uint8Array(n)
  for (const v of g.units) if (v.id !== u.id && (v.p === u.p || visible.has(v.at))) state[v.at] = occupied
  const sailing = has(g,u.p,'sailing')
  const base = troops[u.kind].move
  const initial = stride(g,u)
  // The cost of the first step must stay positive, including on a turn
  // when a project adds more movement than the usual land or sea budget.
  const scale = Math.max(initial, base + (sailing ? 1 : 0)) + 1
  const inspect = (id: number) => {
    speed[id] = base
    fee[id] = 1
    if (!known.has(id)) return unknown
    const c = g.cells[id]
    const tile = chart || visible.has(id) || c.remembered ? c : charted(g,u.p,c,visible,known)
    if (!canLand(u.kind,tile) ||
        (tile.owner !== null && g.pacts.length && peace(g,u.p,tile.owner))) return closed
    if (sailing && tile.terrain === 'sea') speed[id]++
    fee[id] = movementCost(g,u,tile,Math.max(2,base))
    return ((tile.city || tile.beacon) && tile.owner !== u.p) || fieldStops(g,tile,u) ? stopTile : openTile
  }

  // Integer buckets keep the search small on large boards. The remaining
  // straight-line distance is a lower bound, even at sea or on a diagonal.
  const cost = new Uint32Array(n).fill(0xffffffff)
  const tie = new Uint32Array(n)
  const parent = new Int32Array(n)
  const open: number[][] = []
  const gap = (id: number) => Math.max(0, dist(g.cells[id],end) - radius)
  cost[u.at] = 0
  open[gap(u.at)] = [u.at]
  for (let key = gap(u.at); key < open.length; key++) {
    const bin = open[key]
    while (bin?.length) {
      const id = bin.pop()!
      const remaining = gap(id)
      if (cost[id] + remaining !== key) continue
      if (remaining === 0) {
        const path: number[] = []
        let next: number | undefined, uncertain = false
        for (let i = id; i !== u.at; i = parent[i]) {
          path.push(i)
          if (!visible.has(i)) uncertain = true
          if (next === undefined && cost[i] <= scale) next = i
        }
        path.reverse()
        return { path, next, turns: Math.ceil(cost[id] / scale), uncertain }
      }
      const turns = Math.ceil(cost[id] / scale)
      const left = turns * scale - cost[id]
      const fresh = id === u.at ? initial : speed[id]
      for (const to of adjacentIds(g,g.cells[id])) {
        if (cost[to] <= cost[id]) continue
        const tile = state[to] ||= inspect(to)
        if (tile === occupied || tile === closed) continue
        // A fast unit can have points left at the edge of team sight. End this
        // leg at the last visible tile, then recheck the next leg on its turn.
        // Charging the boundary during search keeps review and dispatch in sync
        // and still permits a longer first leg when a teammate sees the route.
        const restart = left < fee[to] || (turns === 1 && !visible.has(to))
        // movementCost always allows a single-step turn to enter one tile.
        const price = restart && fresh === 1 ? 1 : fee[to]
        const points = restart ? fresh : left
        if (points < price) continue
        const value = (turns + Number(restart)) * scale - (tile === stopTile ? 0 : points - price)
        if (value > cost[to]) continue
        // Prefer direct paths when the turn count and spare moves tie.
        const cell = g.cells[to]
        const offset = Math.abs((cell.q-start.q)*(end.r-start.r) - (cell.r-start.r)*(end.q-start.q))
        const preference = tie[id] + 32 + Math.min(31,offset) +
          (bias === 0 ? 0 : bias === 1 ? (tile === unknown ? 0 : 8) : (tile === unknown ? 8 : 0))
        if (value === cost[to] && preference >= tie[to]) continue
        if (value < cost[to]) (open[value + gap(to)] ??= []).push(to)
        cost[to] = value
        tie[to] = preference
        parent[to] = id
      }
    }
  }
  return blocked(state[goal] === occupied ? 'The stop is occupied.' : 'No open route to this stop.')
}
