import type { View } from './protocol.ts'
import type { Action, Game } from './rules.ts'
import { canPlan, extendPlan, planChart, planOrders } from './orders.ts'

export type PlannedOrder = ReturnType<typeof planOrders>['rows'][number]

export function mayPlan(r?: View): r is View & {game: NonNullable<View['game']>} {
  const g = r?.game, p = g && g.players[r.you]
  return !!(r && !r.solo && !r.local && g && g.winner === null && p && !p.out && !p.bot)
}

// A reconnect may skip the entire turn the draft targeted. The next turn for
// this seat stays in the same round until the active seat passes it.
function personalRound(g: Game, seat: number) {
  return g.round + (g.active > seat ? 1 : 0)
}

// One tab, one seat and one upcoming turn. Nothing speculative belongs in a
// room message, the saved game, the reconnect token or another player's view.
export class TurnPlan {
  private pending: Action[] = []
  private estimate?: ReturnType<typeof planOrders>
  private source?: { live: View; known: ReadonlySet<number> }
  private run?: object

  get size() { return this.pending.length }
  get preview() { return this.estimate?.view }
  get sending() { return !!this.run }

  reset() {
    this.pending = []
    this.estimate = this.source = undefined
    this.cancel()
  }
  cancel() { this.run = undefined }

  receive(live: View, old?: View) {
    const game = live.game
    if (!old?.game || !game || !mayPlan(live) || live.code !== old.code || live.you !== old.you ||
        game.seed !== old.game.seed || game.turn < old.game.turn ||
        personalRound(game, live.you) !== personalRound(old.game, old.you)) {
      this.reset()
      return
    }
    if (game.radius !== old.game.radius) {
      this.cancel()
      const before = old.game
      const byCoordinate = new Map(game.cells.map(c => [c.q + ',' + c.r, c.id]))
      const remap = (at: number) => {
        const c = before.cells[at]
        return c && byCoordinate.get(c.q + ',' + c.r)
      }
      this.pending = this.pending.flatMap((a): Action[] => {
        if (!('at' in a)) return [a]
        const at = remap(a.at)
        if (at === undefined) return []
        if (a.type === 'build' && a.city !== undefined) {
          const city = remap(a.city)
          return city === undefined ? [] : [{ ...a, at, city }]
        }
        return [{ ...a, at }]
      })
      this.estimate = this.source = undefined
    }
    if (this.preview) this.show(live, game.active !== live.you)
  }

  show(live: View, enabled: boolean) {
    this.source = enabled && mayPlan(live) && live.game.active !== live.you
      ? { live, known: planChart(live) } : undefined
    this.estimate = this.source && planOrders(live, this.pending, this.source.known)
  }

  add(live: View, action: Action) {
    if (!this.preview || !mayPlan(live) || live.game.active === live.you)
      return 'Your turn changed. Review your orders.'
    if (!canPlan(action)) return 'Do that on the live map during your turn.'
    const source = this.source?.live === live ? this.source : { live, known: planChart(live) }
    const next = this.source === source && this.estimate
      ? extendPlan(live, this.estimate, [action], source.known)
      : planOrders(live, [...this.pending, action], source.known)
    const row = next.rows.at(-1)!
    if (row.problem) return row.problem
    this.pending.push(row.action)
    this.estimate = next
    this.source = source
  }

  remove(live: View, at?: number) {
    if (this.sending) return
    if (at === undefined) this.pending = []
    else if (Number.isInteger(at) && at >= 0) this.pending.splice(at, 1)
    if (this.preview) this.show(live, true)
  }

  review(live: View) {
    return (this.estimate ?? planOrders(live, this.pending)).rows
  }

  // Only commit the rows and prices the player saw. Never retry a lost reply
  // or carry approval into another turn. The server still validates each order.
  async commit(
    live: () => View | undefined,
    reviewed: PlannedOrder[],
    send: (a: Action) => Promise<boolean>,
    progress: () => void,
  ) {
    const start = live()
    if (this.sending || this.preview || !mayPlan(start) || start.game.active !== start.you ||
        reviewed.length !== this.pending.length || !reviewed.some(row => !row.problem)) return
    const token = this.run = {}
    const snapshot = this.pending.slice()
    let applied = 0, skipped = 0, stopped = false
    try {
      progress()
      for (const [i, order] of snapshot.entries()) {
        const r = live()
        if (this.run !== token || !mayPlan(r) || r.code !== start.code || r.you !== start.you ||
            r.game.active !== r.you || r.game.turn !== start.game.turn || r.game.seed !== start.game.seed) {
          stopped = true
          break
        }
        const row = reviewed[i]
        if (row.problem || JSON.stringify(row.action) !== JSON.stringify(order)) { skipped++; continue }
        const current = planOrders(r, [order]).rows[0]
        if (current.problem || current.cost !== row.cost || current.label !== row.label) { skipped++; continue }
        if (!await send(order)) {
          stopped = true
          break
        }
        const index = this.pending.indexOf(order)
        if (index >= 0) this.pending.splice(index, 1)
        applied++
        if (this.run === token) progress()
      }
    } finally {
      if (this.run === token) this.cancel()
    }
    return { applied, skipped, stopped }
  }
}
