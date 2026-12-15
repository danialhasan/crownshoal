import type { Action, CommandRecord, Game } from './rules.ts'

// Count only accepted player inputs. A delegated action is evidence of work the
// game performed, never another choice attributed to the person who sent it.
export function category(type: Action['type']) {
  switch (type) {
    case 'doctrine': case 'end': case 'resign': return null
    case 'move': case 'attack': case 'clearField': case 'standDown': return 'units'
    case 'train': case 'research': case 'build': case 'recover': case 'construct':
    case 'field': case 'district': case 'housing': case 'wall': case 'upgrade':
    case 'eraDirection': case 'factory': case 'enqueue': case 'queue': return 'development'
    case 'gift': case 'cancel': case 'peace': return 'diplomacy'
    default: return 'orders'
  }
}

function tally(round: number) {
  return { round, units: 0, development: 0, diplomacy: 0, orders: 0, direct: 0, delegated: 0 }
}
export type Choices = {
  campaignTurn?: number
  current?: ReturnType<typeof tally>
  last?: ReturnType<typeof tally>
  history?: ReturnType<typeof tally>[]
  completed: number
  total: number
  peak: number
  automated: number
}
export function recordChoice(
  prev: Choices | undefined, round: number, action: Action, g: Game, p: number, prior?: CommandRecord,
): Choices {
  const stats: Choices = prev ?? { completed: 0, total: 0, peak: 0, automated: 0 }
  const current = stats.current ??= tally(round)
  const key = category(action.type)
  if (key) {
    current[key]++
    current.direct++
  }
  for (const row of g.players[p].reports ?? []) {
    if (row === prior || row.round !== round) break
    if (row.move !== undefined || row.attack !== undefined || row.clearField !== undefined) current.delegated++
  }
  if (action.type === 'end' || action.type === 'resign' || g.winner !== null) {
    stats.completed++
    stats.total += current.direct
    stats.automated += current.delegated
    stats.peak = Math.max(stats.peak, current.direct)
    stats.last = current
    stats.history = [current, ...(stats.history ?? [])].slice(0, 10)
    delete stats.current
  }
  return stats
}
