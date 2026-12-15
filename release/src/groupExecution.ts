import { apply, fieldClearers, moves, targets, type Action, type CommandRecord, type Game } from './rules.ts'
import type { CommandStep } from './commandPlan.ts'

// Revalidate each approved group step in order against the authoritative position.
// A blocked move must not cancel other units' orders or spend a second action.
export function executeOrders(g: Game, p: number, orders: CommandStep[]) {
  runSteps(g, p, orders, action => apply(g, p, action), true)
}

// Paced and online turns replay the ordinary actions alone. Never write
// a report or an orderedTurn marker that their action log cannot reproduce.
export function executeBotOrders(g: Game, p: number, orders: CommandStep[], act: (a: Action) => void) {
  if (g.campaignRivals && g.active === p && g.players[p]?.bot) runSteps(g, p, orders, act, false)
}

function runSteps(g: Game, p: number, orders: CommandStep[], act: (a: Action) => void, record: boolean) {
  const me = g.players[p]
  const records: CommandRecord[] = []
  for (const order of orders) {
    const u = g.units.find(b => b.p === p && b.id === order.id)
    if (!u || u.used || u.moved || u.at !== order.from || u.orderedTurn === g.turn || u.skipTurn === g.turn) continue
    const report: CommandRecord = {
      leader: order.leader, unit: u.id, kind: u.kind, round: g.round, from: u.at, reason: order.reason,
    }
    if (order.goal !== undefined) report.goal = order.goal
    if (record) u.orderedTurn = g.turn
    // A visible protector was removed at the edge of fog. Never move a
    // follow-up piece if the preceding hit already resolved the encounter.
    if (order.ifPresent !== undefined &&
        !g.units.some(v => v.id === order.ifPresent && v.at === order.attack && v.p !== p)) {
      report.reason = 'Rival already gone. Held position.'
      records.push(report)
      continue
    }
    if (order.clearField !== undefined) {
      const field = g.cells[order.clearField]
      if (field && fieldClearers(g, field, p).some(v => v.id === u.id)) {
        act({ type: 'clearField', id: u.id, at: field.id })
        report.clearField = field.id
      } else report.reason = 'Tile changed. Held position.'
      records.push(report)
      continue
    }
    if (order.move !== undefined) {
      if (!moves(g, u).has(order.move)) {
        records.push({ ...report, reason: 'Route blocked. Held position.' })
        continue
      }
      act({ type: 'move', id: u.id, at: order.move })
      report.move = order.move
    }
    if (order.attack !== undefined) {
      if (targets(g, u).some(v => v.at === order.attack)) {
        act({ type: 'attack', id: u.id, at: order.attack })
        report.attack = order.attack
        if (u.at !== (report.move ?? report.from)) report.finish = u.at
      } else report.reason = 'Target changed. Held fire.'
    }
    records.push(report)
  }
  if (record && records.length) me.reports = [...records, ...(me.reports ?? [])].slice(0, 96)
}
