import type { Game } from './rules.ts'
import { logisticsEnabled, supplyNetwork } from './supply.ts'

// Store history outside Game and expose only the viewer's own broken routes.
export type SupplyHistory = Record<number, SupplyStatus | undefined>
export function trackSupply(r: { game?: Game; supplyBySeat?: SupplyHistory }) {
  const g = r.game
  if (!g || !logisticsEnabled(g) || g.winner !== null) {
    delete r.supplyBySeat
    return
  }
  if (!g.settings.roster || g.players[g.active].bot || g.settings.sandbox?.watch) return
  const last = (r.supplyBySeat ??= {})
  last[g.active] = assessSupply(g,g.active,last[g.active])
}
export type SupplyStatus = {
  round: number
  disconnected: number[]
  broken: number[]
}
export function assessSupply(g: Game, p: number, last?: SupplyStatus): SupplyStatus | undefined {
  if (!logisticsEnabled(g) || g.settings.sandbox?.watch || g.winner !== null || g.players[p]?.out) return
  if (g.active !== p) return last
  const net = supplyNetwork(g, p)
  const disconnected = g.units.filter(u => u.p === p && net.remaining[u.at] < 0).map(u => u.id)
  const before = new Set(last?.disconnected)
  const earlier = new Set(last?.round === g.round ? last.broken : [])
  const broken = last ? disconnected.filter(id=>!before.has(id) || earlier.has(id)) : []
  return { round: g.round, disconnected, broken }
}
