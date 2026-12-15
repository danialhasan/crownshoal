import { takesLand } from './unitRoles.ts'
import type { Cell, Game, Unit } from './rules.ts'

// Use only units from the player's current projected view. A neighboring unit
// and an occupier that can claim the town are two different warnings.
export function occupying(c: Cell, u: Unit) {
  return !!c.city && c.owner !== u.p && u.p >= 0 && u.at === c.id &&
    takesLand(u.kind)
}
export function occupiedTown(g: Game, player: number) {
  if (g.winner !== null || g.players[player].out) return
  for (const u of g.units) {
    const cell = g.cells[u.at]
    if (u.p !== player && cell?.owner === player && occupying(cell, u)) return cell
  }
}
