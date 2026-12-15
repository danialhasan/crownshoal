import { randomBytes, randomInt, createHash } from 'node:crypto'
import {
  apply,
  defaults,
  houses,
  modes,
  newGame,
  note,
  RuleError,
  score,
  sight,
  type Seat,
  type Settings,
  type Game,
} from '../src/rules.ts'
import { botTurn } from '../src/bot.ts'
import type { Message, Reply, View } from '../src/protocol.ts'
export type Member = Seat & {
  digest: string
  seenAt: number
  ready?: boolean
  transfer?: { hash: string; expires: number }
}
export type Room = {
  code: string
  rev: number
  host: number
  solo: boolean
  seats: Member[]
  settings: Settings
  game?: Game
  due: number
  deadline: number
}
const digest = (s: string) => createHash('sha256').update(s).digest('hex')
export const token = () => randomBytes(24).toString('hex')
export const makeCode = () =>
  Array.from({ length: 6 }, () => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[randomInt(32)]).join('')
function ensure(v: unknown, message = 'Check your game settings.'): asserts v {
  if (!v) throw new RuleError(message)
}
function name(s: string) {
  ensure(typeof s === 'string', 'Enter your name.')
  const clean = s
    .normalize('NFKC')
    .replace(/[\p{C}<>]/gu, '')
    .trim()
    .replace(/\s+/g, ' ')
  ensure(clean.length >= 1 && clean.length <= 18, 'Enter a name with 1 to 18 characters.')
  return clean
}
function options(s: Settings): Settings {
  ensure(
    s &&
      Object.hasOwn(modes, s.mode) &&
      typeof s.mode === 'string' &&
      ['small', 'normal', 'large'].includes(s.size) &&
      ['islands', 'inland'].includes(s.terrain) &&
      ['easy', 'normal', 'hard'].includes(s.difficulty),
  )
  ensure(['open', 'live', 'daily'].includes(s.pace))
  return { mode: s.mode, terrain: s.terrain, size: s.size, difficulty: s.difficulty, pace: s.pace }
}
function chooseHouse(room: Room, h: number) {
  ensure(Number.isInteger(h) && houses[h])
  ensure(!room.seats.some((s) => s.house === h), 'That house has already been claimed.')
  return h
}
function addBot(room: Room) {
  const house = houses.findIndex((_, i) => !room.seats.some((s) => s.house === i))
  ensure(house >= 0, 'The room is full.')
  room.seats.push({
    id: room.seats.length,
    name: ['Robin', 'Marina', 'Rowan', 'Luna'][house],
    house,
    bot: true,
    digest: '',
    seenAt: 0,
  })
}
function resetClock(room: Room, now: number) {
  room.due = now + 1150
  const game = room.game
  room.deadline =
    room.solo ||
    room.settings.pace === 'open' ||
    !game ||
    game.winner !== null ||
    game.players[game.active].bot
      ? 0
      : now + (room.settings.pace === 'daily' ? 86400000 : 120000)
}
const unready = (room: Room) => {
  for (const s of room.seats) s.ready = false
}
function start(room: Room, now: number) {
  ensure(room.seats.length >= 2, 'Invite a friend or add a computer player.')
  ensure(
    room.seats.every((s) => s.bot || s.id === room.host || s.ready),
    'Wait for your friends to ready up.',
  )
  // Randomize which seat moves first while keeping authentication tied to its player.
  const first = randomInt(room.seats.length)
  room.seats.push(...room.seats.splice(0, first))
  room.host = room.seats.findIndex((s) => s.id === room.host)
  room.seats.forEach((s, id) => (s.id = id))
  room.game = newGame(
    room.seats.map(({ name, id, house, bot }) => ({ id, name, house, bot })),
    room.settings,
    randomInt(2 ** 32),
  )
  resetClock(room, now)
}
export function create(msg: Extract<Message, { op: 'create' }>, code: string, now: number) {
  const room: Room = {
    code,
    rev: 1,
    host: 0,
    solo: !!msg.solo,
    seats: [],
    settings: options(msg.settings || defaults),
    due: 0,
    deadline: 0,
  }
  const key = token()
  room.seats.push({
    id: 0,
    name: name(msg.name),
    house: chooseHouse(room, msg.house),
    bot: false,
    digest: digest(key),
    seenAt: now,
  })
  if (room.solo) {
    ensure(Number.isInteger(msg.opponents) && msg.opponents >= 1 && msg.opponents <= 3)
    for (let i = 0; i < msg.opponents; i++) addBot(room)
    start(room, now)
  }
  return { room, key }
}
function publicGame(g: Game, id: number, visible: Set<number>) {
  const ended = g.winner !== null
  const seen = new Set(g.players[id].seen)
  const copy = structuredClone(g)
  copy.seed = 0
  for (const p of copy.players) if (p.id !== id && !ended) p.seen = []
  if (!ended) {
    copy.units = copy.units.filter((u) => visible.has(u.at))
    for (const c of copy.cells) {
      if (!seen.has(c.id) && !c.city && !c.beacon) {
        delete c.chest
        delete c.resource
        delete c.built
        c.terrain = 'sea'
      }
      if (!visible.has(c.id)) {
        delete c.chest
        delete c.built
      }
    }
    copy.log = copy.log.filter((l) => !l.audience || l.audience.includes(id))
  }
  for (const entry of copy.log) delete entry.audience
  return copy
}
export function view(r: Room, key: string, now: number): View {
  const you = r.seats.findIndex((s) => s.digest === digest(key))
  ensure(you >= 0, 'Your seat is no longer in this room.')
  const visible = r.game
    ? r.game.winner !== null
      ? new Set(r.game.cells.map((c) => c.id))
      : sight(r.game, you)
    : new Set<number>()
  return {
    code: r.code,
    rev: r.rev,
    you,
    host: r.host,
    solo: r.solo,
    settings: r.settings,
    seats: r.seats.map(({ id, name, house, bot, seenAt, ready }) => ({
      id,
      name,
      house,
      bot,
      ready: bot || id === r.host || !!ready,
      away: !bot && now - seenAt > (r.game && r.settings.pace === 'daily' ? 86400000 : 60000),
    })),
    deadline: r.deadline,
    scores: r.game?.players.map((p) => score(r.game!, p.id)),
    game: r.game && publicGame(r.game, you, visible),
    visible: [...visible],
    serverTime: now,
  }
}
export function change(r: Room, msg: Message, now: number): Reply {
  let key = msg.key || ''
  if (msg.op === 'claim') {
    ensure(typeof msg.transfer === 'string' && msg.transfer.length === 48, 'Invalid transfer link.')
    const seat = r.seats.find(
      (s) => !s.bot && s.transfer && s.transfer.expires > now && s.transfer.hash === digest(msg.transfer),
    )
    ensure(seat, 'This transfer link was already used or expired.')
    delete seat.transfer
    key = token()
    seat.digest = digest(key)
    seat.seenAt = now
    r.rev++
    return { room: view(r, key, now), key }
  }
  if (msg.op === 'join') {
    ensure(!r.solo && !r.game, 'This match has already started.')
    ensure(r.seats.length < 4, 'The room is full.')
    key = token()
    const who = name(msg.name)
    ensure(
      !r.seats.some((s) => s.name.toLowerCase() === who.toLowerCase()),
      'That name is taken. Try another.',
    )
    const house = r.seats.some((s) => s.house === msg.house)
      ? houses.findIndex((_, i) => !r.seats.some((s) => s.house === i))
      : msg.house
    r.seats.push({
      id: r.seats.length,
      name: who,
      house: chooseHouse(r, house),
      bot: false,
      digest: digest(key),
      seenAt: now,
    })
    r.rev++
    return { room: view(r, key, now), key }
  }
  ensure(typeof key === 'string' && key.length === 48, 'Rejoin with your room code.')
  const me = r.seats.find((s) => s.digest === digest(key))
  ensure(me, 'Your seat is no longer in this room.')
  me.seenAt = now
  const g = r.game,
    host = r.host === me.id
  // Expiry wins over any command that arrives at or after the deadline.
  if (g && g.winner === null && r.deadline && now >= r.deadline) {
    note(g, g.active, 'ran out of time and passed.')
    apply(g, g.active, { type: 'end' })
    resetClock(r, now)
    r.rev++
    return { room: view(r, key, now), expired: true }
  }
  if (msg.op === 'transfer') {
    const transfer = token()
    me.transfer = { hash: digest(transfer), expires: now + 600000 }
    return { room: view(r, key, now), transfer }
  }
  if (msg.op === 'poll') {
    if (g && g.winner === null && g.players[g.active].bot && now >= r.due) {
      botTurn(g)
      resetClock(r, now)
      r.rev++
    }
    return { room: view(r, key, now) }
  }
  ensure(msg.rev === r.rev, 'The room changed. Try that again.')
  switch (msg.op) {
    case 'play': {
      ensure(g && msg.action && typeof msg.action === 'object', 'Start a match first.')
      const old = g.active
      apply(g, me.id, msg.action)
      if (old !== g.active || g.winner !== null) resetClock(r, now)
      break
    }
    case 'configure':
      ensure(host && !g)
      r.settings = options(msg.settings)
      unready(r)
      break
    case 'ready':
      ensure(!host && !g)
      me.ready = !me.ready
      break
    case 'takeover':
      ensure(!g && !host && now - r.seats[r.host].seenAt > 60000)
      r.host = me.id
      break
    case 'house':
      ensure(!g)
      me.house = chooseHouse(r, msg.house)
      me.ready = false
      break
    case 'bot':
      ensure(host && !g)
      addBot(r)
      unready(r)
      break
    case 'start':
      ensure(host && !g)
      start(r, now)
      break
    case 'rematch':
      ensure(host && g && g.winner !== null)
      if (r.solo) start(r, now)
      else {
        delete r.game
        unready(r)
      }
      break
    case 'replace': {
      const s = r.seats[msg.id]
      ensure(
        g &&
          g.winner === null &&
          s &&
          !s.bot &&
          s.id !== me.id &&
          now - s.seenAt > (r.settings.pace === 'daily' ? 86400000 : 60000) &&
          (host || s.id === r.host),
        'Only an absent player can be replaced.',
      )
      if (s.id === r.host) r.host = me.id
      s.bot = true
      s.digest = ''
      g.players[s.id].bot = true
      break
    }
    case 'remove':
    case 'leave': {
      ensure(!g, 'Use the game menu to resign.')
      const id = msg.op === 'remove' ? msg.id : me.id
      ensure(Number.isInteger(id) && r.seats[id] && (msg.op === 'leave' || (host && id !== me.id)))
      const oldHost = r.seats[r.host]
      r.seats.splice(id, 1)
      r.seats.forEach((s, i) => (s.id = i))
      r.host = r.seats.includes(oldHost) ? oldHost.id : r.seats.findIndex((s) => !s.bot)
      if (msg.op === 'leave') {
        r.rev++
        return { left: true }
      }
      break
    }
    default:
      throw new RuleError('Unknown room command.')
  }
  r.rev++
  return { room: view(r, key, now) }
}
