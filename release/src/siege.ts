import { takesLand } from './unitRoles.ts'
import { cities, type Cell, type Game, type Unit } from './rules.ts'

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

// An occupied home also blocks recruitment at its forward bases. Check every
// owned town so a second training site or a surviving crew keeps its controls.
export function waitingOutSiege(g: Game, player: number) {
  if (g.active !== player || g.winner !== null || g.players[player].out ||
      g.units.some(u => u.p === player)) return false
  const homes = cities(g, player)
  return homes.length > 0 && homes.every(c => g.units.some(u => occupying(c, u)))
}
