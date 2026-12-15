import {special} from './unitRoles.ts'
import type { Cell, Clash, Game, Unit } from './rules.ts'
/** Compass indices clockwise from screen-right. The board's q/r axes are diagonal. */
export const vehicle = (kind: string) =>
  (special(kind) && kind!=='engineer') || kind === 'tank' || kind === 'breaker' || kind === 'artillery' || kind === 'plane' || kind === 'battleship'
export function bearingOnBoard(a: Cell, b: Cell) {
  const dq = b.q - a.q,
    dr = b.r - a.r
  return (8 + Math.round((Math.atan2((dq + dr) * 24, (dq - dr) * 40) * 4) / Math.PI)) % 8
}
// This is local presentation state. Use only observations in the viewer's projection.
// Retain the last visible order, including reduced motion and turns with no new orders.
export class Headings {
  private directions = new Map<number, number>()
  private pending?: { attacker: number; defender: number; angle: number }
  private seed?: number
  private previous = new Map<number, number>()
  private initialized = false
  private previewing = false
  aim(a: Unit, b: Unit, cells: Cell[]) {
    this.pending = { attacker: a.id, defender: b.id, angle: bearingOnBoard(cells[a.at], cells[b.at]) }
    this.previewing = true
  }
  cancel() {
    this.previewing = false
    this.pending = undefined
  }
  get(unit: Unit) {
    const p = this.pending
    if (p && this.previewing) {
      if (p.attacker === unit.id) return p.angle
      if (p.defender === unit.id) return (p.angle + 4) % 8
    }
    return this.directions.get(unit.id) ?? 7
  }
  sync(g: Game, seen: Set<number>, fresh: Clash[]) {
    if (this.seed !== g.seed) {
      this.seed = g.seed
      this.directions.clear()
      this.previous.clear()
      this.initialized = false
      this.cancel()
    }
    const here = new Map<number, number>()
    const arrivals: Unit[] = []
    for (const u of g.units) {
      if (!vehicle(u.kind) || !seen.has(u.at)) continue
      here.set(u.id, u.at)
      const from = this.previous.get(u.id)
      if (from === undefined) arrivals.push(u)
      else if (from !== u.at) this.directions.set(u.id, bearingOnBoard(g.cells[from], g.cells[u.at]))
    }
    for (const id of this.previous.keys()) if (!here.has(id)) this.directions.delete(id)
    // On first sight, give idle pieces a natural pose facing nearby visible rivals.
    // Only a new piece needs a proximity check, never every frame.
    for (const u of arrivals) {
      const c = g.cells[u.at]
      let closest = Infinity,
        angle = 7
      for (const v of g.units) {
        if (u.p === v.p || !seen.has(v.at)) continue
        const other = g.cells[v.at],
          dq = other.q - c.q,
          dr = other.r - c.r
        if (Math.abs(dq) > 4 || Math.abs(dr) > 4) continue
        const d = dq * dq + dr * dr
        if (d < closest) {
          closest = d
          angle = bearingOnBoard(c, other)
        }
      }
      this.directions.set(u.id, angle)
    }
    // On reload the log may contain attacks from earlier locations. Restore
    // an attack pose only for a unit still on the appropriate tile.
    const clashes = this.initialized ? fresh : (g.clashes ?? [])
    for (const b of clashes) {
      if (!seen.has(b.from) || !seen.has(b.to)) continue
      const angle = bearingOnBoard(g.cells[b.from], g.cells[b.to])
      const at = here.get(b.unit)
      if (at === b.from || (at === b.to && !here.has(b.other))) this.directions.set(b.unit, angle)
      if (here.get(b.other) === b.to) this.directions.set(b.other, (angle + 4) % 8)
    }
    this.previous = here
    this.initialized = true
  }
}
