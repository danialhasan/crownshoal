import { hasRoster } from './unitRoles.ts'
import { adjacentIds, atCoordinate, cities, discoveryMap, has, peace, sightMask, type Game, type Unit } from './rules.ts'

type Route = { at: number; origin: number; via?: Route }

export type SupplyNetwork = {
  remaining: Int16Array
  routes: (Route | undefined)[]
  source: Int32Array
  relays: Set<number>
}

export const logisticsEnabled = (g: Game) => g.settings.strongholds === true && g.settings.logistics === true

// Recompute from the house's own chart and sight. A remembered enemy cannot
// break a route, and a newly explored tile may be visible before charting.
export function supplyNetwork(g: Game, p: number): SupplyNetwork {
  const n = g.cells.length
  const remaining = new Int16Array(n).fill(-1)
  const routes = new Array<Route | undefined>(n)
  const strongest = new Array<Route>(n)
  const source = new Int32Array(n).fill(-1)
  const relays = new Set<number>()
  const network = { remaining, routes, source, relays }
  if (!logisticsEnabled(g) || !g.players[p] || g.players[p].out) return network

  const visible = sightMask(g, p)
  const seen = discoveryMap(g, g.players[p])
  const blocked = new Set<number>()
  for (const u of g.units)
    if (u.p !== p && visible.has(u.at) && !peace(g, p, u.p)) blocked.add(u.at)

  const engineers = new Set(hasRoster(g.settings) ? g.units.filter(u=>u.p===p && u.kind==='engineer').map(u=>u.at) : [])
  const queue: number[] = []
  for (const c of cities(g, p)) {
    if (c.city!.securing || blocked.has(c.id)) continue
    remaining[c.id] = 4
    source[c.id] = c.id
    routes[c.id] = strongest[c.id] = { at: c.id, origin: c.id }
    queue.push(c.id)
  }

  // Terrain is permanent. On previously charted sites use the same remembered
  // terrain as the projected map. Only visible works can extend a route.
  const sea = (id: number) =>
    (visible.has(id) ? g.cells[id] : g.players[p].chart?.[id] ?? g.cells[id]).terrain === 'sea'
  for (let i = 0; i < queue.length; i++) {
    const at = queue[i]
    const water = sea(at)
    for (const id of adjacentIds(g, g.cells[at])) {
      if (blocked.has(id) || (!visible.has(id) && !seen.has(id))) continue
      const tile = g.cells[id]
      const wet = sea(id)
      const relay = visible.has(id) && tile.built !== undefined && g.cells[tile.built]?.owner === p &&
        tile.work === (wet ? 'harbor' : 'fob')
      if (!water && wet && !relay) continue
      // A landing supplies the shore tile. Continuing inland takes a base.
      const base = relay ? (wet ? 6 : 4) : water && !wet ? 0 : remaining[at] - 1
      // Only an already supplied Engineer can extend a route. The bonus
      // cannot cross water or restore a severed chain from the far side.
      const left = !water && !wet && engineers.has(id) && base>=0 ? Math.max(base,2) : base
      if (left <= remaining[id]) continue
      if (relay || left>base) relays.add(id)
      // A stronger wave can travel back through a tile already supplied by
      // another route. Take an immutable snapshot of the actual chain that
      // carried this wave. Only a first visit changes the displayed trace.
      const via = strongest[at]
      strongest[id] = { at: id, origin: via.origin, via }
      if (!routes[id]) {
        routes[id] = strongest[id]
        source[id] = via.origin
      }
      remaining[id] = left
      if (left > 0) queue.push(id)
    }
  }
  return network
}

export function supplyPath(network: SupplyNetwork, at: number, chart?: Game): number[] {
  const path: number[] = []
  for (let node = network.routes[at]; node; node = node.via) path.push(node.at)
  // Chart each leg straight when legal. Keep the actual bends where water,
  // fog, a blocker or another relay rules out a direct connection. Range
  // and supply always come from the network, never from this visual trace.
  if (!chart || path.length < 3) return path
  const line = [at]
  for (let i = 0; i < path.length - 1;) {
    let end = i + 1
    while (end < path.length - 1 && !network.relays.has(path[end])) ++end
    const a = chart.cells[path[i]], b = chart.cells[path[end]]
    const dq = b.q - a.q, dr = b.r - a.r
    const n = Math.max(Math.abs(dq), Math.abs(dr))
    const segment: number[] = []
    for (let k = 1; k < n; k++) {
      const step = (delta: number) => Math.sign(delta) * Math.round(Math.abs(delta) * k / n)
      const c = atCoordinate(chart, a.q + step(dq), a.r + step(dr))
      if (!c || network.remaining[c.id] < 0 || network.relays.has(c.id) ||
          (c.terrain === 'sea') !== (b.terrain === 'sea')) break
      segment.push(c.id)
    }
    if (n && segment.length === n - 1) line.push(...segment, b.id)
    else line.push(...path.slice(i + 1, end + 1))
    i = end
  }
  return line
}

// Idle rest only. Infirmaries apply first and paid treatment is independent.
export function idleRestHP(g: Game, u: Unit, nearCity: boolean, network: SupplyNetwork | undefined) {
  if (network && network.remaining[u.at] < 0) return 1
  return (has(g, u.p, 'lore') ? 4 : 2) + (nearCity && has(g, u.p, 'stores') ? 2 : 0)
}
