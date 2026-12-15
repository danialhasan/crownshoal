import type { View } from './protocol.ts'
import type { Cell, Game } from './rules.ts'

// Both operands are already filtered for one authenticated player's vision.
// Apply deltas only to the matching authenticated base. Old tabs receive the
// original full HTTP views and the original cell-only stream format.
type Full = { room: View; expired?: boolean; from?: string; compact?: never }
const roomFields = ['seats', 'settings', 'visible', 'counts', 'scores'] as const
const gameFields = ['units', 'settings', 'log', 'pacts', 'clashes', 'news', 'disasters'] as const
type Sparse<T, K extends keyof T> = Omit<T, K> & Partial<Pick<T, K>>
type SparseGame = Sparse<Game, typeof gameFields[number]>
type SparseView = Omit<Sparse<View, typeof roomFields[number]>, 'game'> & { game: SparseGame }
export type Update = Full | {
  room: SparseView
  expired?: boolean
  from: string
  compact: 1
  keep: number
  keepGame: number
  logTail?: number
  keepSight?: boolean
}

// Compare only plain projected data. When a field is removed we must drop it,
// not silently retain the previous snapshot's optional value.
export function equal(a: unknown, b: unknown): boolean {
  if (a === b) return true
  if (!a || !b || typeof a !== 'object' || typeof b !== 'object') return false
  if (Array.isArray(a)) {
    if (!Array.isArray(b) || a.length !== b.length) return false
    for (let i = 0; i < a.length; i++) if (a[i] !== b[i] && !equal(a[i], b[i])) return false
    return true
  }
  if (Array.isArray(b)) return false
  const left = a as Record<string, unknown>, right = b as Record<string, unknown>
  const keys = Object.keys(left)
  if (keys.length !== Object.keys(right).length) return false
  for (const k of keys)
    if (!Object.hasOwn(right, k) || (left[k] !== right[k] && !equal(left[k], right[k]))) return false
  return true
}

// The masks refer to the two fixed field lists above, never arbitrary keys
// supplied by a peer. All other properties use replacement semantics.
function omitSame<T extends object>(before: T, copy: T, keys: readonly (keyof T)[]) {
  let mask = 0
  keys.forEach((key, bit) => {
    if (copy[key] !== undefined && equal(before[key], copy[key])) {
      delete copy[key]
      mask |= 1 << bit
    }
  })
  return mask
}
function restore<T extends object, K extends keyof T>(base: T, delta: Sparse<T,K>, keys: readonly K[], mask: number): T {
  if (!Number.isInteger(mask) || mask < 0 || mask >= 1 << keys.length) throw Error('Bad update')
  const result = { ...delta } as T
  keys.forEach((key, bit) => {
    if (mask & (1 << bit)) result[key] = base[key]
  })
  return result
}
// Logs are newest first. Reuse a prefix of the *recipient's filtered*
// history only after an exact comparison. If older entries were removed
// elsewhere in the list, send a normal replacement.
function priorNotes(before: Game['log'], after: Game['log']) {
  if (!before.length) return 0
  for (let start = 0; start < Math.min(5, after.length); start++) {
    const count = after.length - start
    if (count > before.length) continue
    let i = 0
    while (i < count && equal(after[start + i], before[i])) i++
    if (i === count) return count
  }
  return 0
}

export function equalTile(a: Cell, b: Cell) {
  if (a === b) return true
  return (
    a.id === b.id &&
    a.q === b.q &&
    a.r === b.r &&
    a.terrain === b.terrain &&
    a.height === b.height &&
    a.depth === b.depth &&
    a.coast === b.coast &&
    a.biome === b.biome &&
    a.deep === b.deep &&
    a.beacon === b.beacon &&
    a.owner === b.owner &&
    a.control === b.control &&
    a.scar === b.scar &&
    a.field === b.field &&
    a.fieldOwner === b.fieldOwner &&
    a.work === b.work &&
    a.quarter === b.quarter &&
    a.district === b.district &&
    a.remembered === b.remembered &&
    a.jurisdiction === b.jurisdiction &&
    a.resource === b.resource &&
    a.built === b.built &&
    a.chest === b.chest &&
    (a.city === b.city || JSON.stringify(a.city) === JSON.stringify(b.city))
  )
}
export function pack(previous: View | undefined, room: View, expired?: boolean, compact = false): Update {
  const cells = previous?.game?.cells
  if (
    !previous?.sync ||
    previous.code !== room.code ||
    previous.you !== room.you ||
    !room.game ||
    !cells ||
    room.game.cells.length !== cells.length ||
    previous.rev > room.rev ||
    !previous.game || previous.game.players.length !== room.game.players.length ||
    previous.game.radius !== room.game.radius ||
    room.game.turn < previous.game.turn ||
    previous.game.winner !== null || room.game.winner !== null
  )
    return { room, expired }
  const nextCells = room.game.cells
  const changed: Cell[] = []
  if (nextCells !== cells) for (let i = 0; i < nextCells.length; i++) {
    const c = nextCells[i]
    if (c !== cells[i] && !equalTile(c, cells[i])) changed.push(c)
  }
  const game = { ...room.game, cells: changed }
  const next = { ...room, game }
  if (!compact) return { from: previous.sync, room: next, expired }
  const old = previous.game
  game.players = game.players.filter((p, i) => !equal(old.players[i], p))
  const mine = game.players.findIndex(p => p.id === room.you)
  const keepSight = mine !== -1 && game.players[mine].seen.length > 0 &&
    equal(game.players[mine].seen, old.players[room.you].seen)
  if (keepSight) game.players[mine] = { ...game.players[mine], seen: [] }
  const keep = omitSame<View>(previous, next, roomFields)
  const keepGame = omitSame<Game>(old, game, gameFields)
  const logTail = game.log ? priorNotes(old.log, game.log) : 0
  if (logTail) game.log = game.log.slice(0, game.log.length - logTail)
  return { from: previous.sync, room: next, expired, compact: 1, keep, keepGame,
    ...(keepSight ? { keepSight: true } : {}), ...(logTail ? { logTail } : {}) }
}
export function unpack(previous: View | undefined, message: Update): View {
  const { room, from } = message
  if (!from && !message.compact) return message.room
  if (
    !from || !previous?.game ||
    !room.game ||
    previous.sync !== from ||
    previous.code !== room.code ||
    previous.you !== room.you
  )
    throw new Error('A full refresh is required')
  const cells = previous.game.cells.slice()
  for (const tile of room.game.cells) {
    if (!cells[tile.id] || cells[tile.id].q !== tile.q || cells[tile.id].r !== tile.r)
      throw new Error('Map changed')
    cells[tile.id] = tile
  }
  if (message.compact === 1) {
    const { game: patch, ...fields } = message.room
    const restored = restore<Omit<View,'game'>, typeof roomFields[number]>(previous, fields, roomFields, message.keep)
    const game = restore(previous.game, patch, gameFields, message.keepGame)
    if (message.logTail !== undefined) {
      const count = message.logTail
      if (!patch.log || !Number.isInteger(count) || count < 1 || count > previous.game.log.length)
        throw Error('Bad history')
      game.log = patch.log.concat(previous.game.log.slice(0, count))
    }
    const players = previous.game.players.slice()
    for (const player of game.players) {
      if (players[player.id]?.id !== player.id) throw Error('Players changed')
      players[player.id] = message.keepSight && player.id === room.you
        ? { ...player, seen: players[player.id].seen } : player
    }
    return { ...restored, game: { ...game, players, cells } }
  }
  return { ...message.room, game: { ...message.room.game!, cells } }
}
