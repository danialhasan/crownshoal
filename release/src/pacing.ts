import { copyState } from './draft.ts'
import { hull } from './unitRoles.ts'
import { botTurn } from './bot.ts'
import { sightMask, apply, type Action, type Game, type Kind } from './rules.ts'

// The plan is private to the local save, separate from the public game and the
// rules. Commit one decision at a time so Pause and Reload work between moves.
export type BotSave = { game: Game; plan?: { turn: number; actions: Action[]; version?: 1 } }
export type Beat = { player: number; action: Action; kind?: Kind }
export function advanceBots(s: BotSave, limit: number, paced = false): Beat | undefined {
  const g = s.game,
    round = g.round
  for (let i = 0; i < limit && g.winner === null && g.players[g.active].bot && g.round === round; i++) {
    // Re-evaluate older serialized plans once on upgrade. They may refer
    // to a player who resigned while a previous client had a move queued.
    if (s.plan && (s.plan.turn !== g.turn || s.plan.version !== 1)) delete s.plan
    if (paced && !s.plan) {
      const actions: Action[] = []
      botTurn(copyState(g), (a) => actions.push(a))
      s.plan = { turn: g.turn, actions, version: 1 }
    }
    if (!s.plan) {
      botTurn(g)
      continue
    }
    const player = g.active
    while (s.plan.actions.length) {
      const action = s.plan.actions.shift()!
      const kind = 'id' in action ? g.units.find((u) => u.id === action.id)?.kind : undefined
      apply(g, player, action)
      if (paced) {
        if (!s.plan.actions.length) delete s.plan
        return { player, action, kind }
      }
    }
    delete s.plan
  }
}
export const tempoOptions = { steady: 'Standard', slow: 'Relaxed', quick: 'Brisk' }
export type Tempo = keyof typeof tempoOptions
export function beatDelay(beat: Beat | undefined, tempo: Tempo) {
  const act = beat?.action.type
  const ms = !act
    ? 1400
    : act === 'attack'
      ? 1550
      : act === 'move'
        ? 1200
        : act === 'end'
          ? 930
          : act === 'train'
            ? 1000
            : 800
  return Math.round(ms * { steady: 1, slow: 1.7, quick: 0.58 }[tempo])
}

// Human games show activity inside this seat’s sight. Resolve the rest in
// bounded groups so a 64-house world never needs 64 separate blind pauses.
export function rivalGroup(size: number) {
  return size <= 8 ? 1 : Math.ceil((size - 1) / 8)
}
export function rivalDelay(beat: Beat | undefined, size: number, tempo: Tempo) {
  const base =
    beat?.action.type === 'attack'
      ? 1800
      : beat?.action.type === 'move'
        ? 1250
        : beat
          ? 950
          : size <= 8
            ? 1100
            : 400
  return Math.round(base * { steady: 1, slow: 1.65, quick: 0.55 }[tempo])
}
// The save adapters give us an isolated, synchronous turn. Play its unseen
// prefix once. Only a real playback boundary needs a snapshot. In that case
// keep the decisions after it in the same resumable plan as older saves.
function throughTurn(s: BotSave, pause: (action: Action) => boolean): Beat | undefined {
  const g = s.game, player = g.active, turn = g.turn
  if (s.plan) {
    // Also handles old plan versions and a substitute player taking over.
    while (g.turn === turn && g.winner === null && g.players[g.active].bot) {
      const beat = advanceBots(s, 1, true)
      if (!beat || pause(beat.action)) return beat
    }
    return
  }
  let boundary: Game | undefined, beat: Beat | undefined
  const actions: Action[] = []
  let units = g.units
  botTurn(g, action => {
    if (beat) {
      actions.push(action)
    } else if (pause(action)) {
      // Casualties can leave the board before the action is displayed.
      const kind = 'id' in action ? units.find(u => u.id === action.id)?.kind : undefined
      beat = { player, action, kind }
      if (action.type !== 'end' && g.winner === null) boundary = copyState(g)
    }
    units = g.units
  })
  if (boundary && actions.length) {
    // Restore the entire checkpoint, including the absence of optional
    // fields created later. No further action or its history is public.
    for (const key of Object.keys(g) as (keyof Game)[])
      if (!Object.hasOwn(boundary, key)) delete g[key]
    boundary.settings = g.settings
    Object.assign(g, boundary)
    s.plan = { turn, actions, version: 1 }
  }
  return beat
}

// Resolve one bot's unobserved actions together instead of delaying and
// writing a room snapshot for each one. This set is for playback only.
// Each client's view and each bot decision still use their own player sight.
export function advanceRoom(s: BotSave): Beat | undefined {
  const g = s.game
  if (g.players.length > 8) return advanceBots(s,rivalGroup(g.players.length))
  if (!g.settings.roster) return advanceBots(s,1,true)
  const visible = sightMask(g, ...g.players.filter(p => !p.bot && !p.out).map(p => p.id))
  const pieces = new Set(g.units.filter(u=>u.p===g.active && visible.has(u.at)).map(u=>u.id))
  // Bound one poll even on a large board. Never advance the next seat here.
  let hidden = 0
  const beat = throughTurn(s, a => {
    if (a.type === 'end' || g.winner !== null) return true
    if ('at' in a && visible.has(a.at)) return true
    if ((a.type === 'move' || a.type === 'attack') && pieces.has(a.id)) return true
    if (a.type === 'train' && hull(a.kind) && visible.has(g.units.at(-1)!.at)) return true
    return ++hidden === 12
  })
  return hidden === 12 ? undefined : beat
}

export function advanceRivals(s: BotSave, observer: number, limit: number): Beat | undefined {
  const g = s.game
  const stopAt = g.turn + limit
  const round = g.round
  if (g.players[observer].out) {
    advanceBots(s, limit)
    return
  }
  let visible = sightMask(g, observer)
  const pause = (a: Action) => {
    if (a.type === 'end' || !('at' in a)) return false
    const before = visible
    // Ordinary rival motion leaves this player's sight sources in place.
    // A changed beacon, a casualty or a turn transition can remove one.
    if (a.type === 'attack' || (a.type === 'move' && g.cells[a.at].beacon)) visible = sightMask(g, observer)
    if (!visible.has(a.at)) return false
    if (a.type === 'attack') {
      const strike = g.clashes?.at(-1)
      if (!strike || strike.unit !== a.id || !before.has(strike.from) || !visible.has(strike.from)) return false
    }
    if (a.type === 'train' && hull(a.kind)) {
      const ship = g.units.at(-1)
      if (!ship || !hull(ship.kind) || !visible.has(ship.at)) return false
    }
    return true
  }
  while (g.turn < stopAt && g.round === round && g.winner === null && g.players[g.active].bot) {
    const turn = g.turn
    const beat = throughTurn(s, pause)
    if (beat || g.turn === turn) return beat
    // Only a following bot in this same poll needs the refreshed view.
    if (g.turn < stopAt && g.round === round && g.winner === null && g.players[g.active].bot)
      visible = sightMask(g, observer)
  }
}
