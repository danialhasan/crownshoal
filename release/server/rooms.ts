import { startEras } from '../src/eras.ts'
import { isDirection } from '../src/eraPlan.ts'
import { trackSupply, type SupplyHistory } from '../src/supplyState.ts'
import { randomBytes, randomInt, createHash } from 'node:crypto'
import {
  apply,
  retireOfficers,
  defaults,
  houses,
  modes,
  newGame,
  refreshWorld,
  note,
  RuleError,
  type Seat,
  type Settings,
  type Game,
} from '../src/rules.ts'
import { atlasSettings, landscapes, frontierRadius } from '../src/atlas.ts'
import { expandFrontier } from './frontier.ts'
import { awayLimit, canTakeHost, project } from '../src/view.ts'
import { advanceRoom, beatDelay, rivalDelay, type BotSave } from '../src/pacing.ts'
import { assignLineup, clans } from '../src/rivals.ts'
import { nextBot } from '../src/world.ts'
import { roomCapacity, type Message, type Reply, type View } from '../src/protocol.ts'
export type Member = Seat & {
  eraPreference?: Settings['eraPreference']
  digest: string
  seenAt: number
  ready?: boolean
  readyAt?: number
  transfer?: { hash: string; expires: number; returnHost?: number }
}
export type Room = {
  code: string
  rev: number
  commandRev?: number
  paceVote?: NonNullable<View['paceVote']> & { round: number }
  expansion?: NonNullable<View['expansion']> & {
    round: number
    identities: string[]
    invitation: string
    candidate?: Member
  }
  revokedExpansion?: string[]
  host: number
  solo: boolean
  seats: Member[]
  settings: Settings
  rotate?: boolean
  game?: Game
  supplyBySeat?: SupplyHistory
  plan?: BotSave['plan']
  due: number
  deadline: number
}
export const digest = (s: string) => createHash('sha256').update(s).digest('hex')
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
const paces: Settings['pace'][] = ['open', 'live', 'quick', 'daily', 'blitz', 'long']
function options(s: Settings): Settings {
  ensure(
    s &&
      Object.hasOwn(modes, s.mode) &&
      typeof s.mode === 'string' &&
      ['small', 'normal', 'large', 'vast'].includes(s.size) &&
      typeof s.terrain === 'string' &&
      Object.hasOwn(landscapes, s.terrain) &&
      ['easy', 'normal', 'hard'].includes(s.difficulty),
  )
  ensure(s.rivals === undefined || s.rivals === 'classic' || s.rivals === 'mixed' || clans.includes(s.rivals))
  ensure(paces.includes(s.pace))
  ensure(s.roster === undefined || (s.roster === true && s.strongholds === true &&
    (s.era === 'works' || s.era === 'ready')))
  ensure(s.logistics === undefined || typeof s.logistics === 'boolean')
  ensure(['off', 'on'].includes(s.raids))
  return {
    ...(s.strongholds === true ? { strongholds: true } : {}),
    ...(s.roster === true ? { roster: true, fairOrders: true, ...(s.logistics ? { logistics:true } : {}) } : {}),
    ...(s.strongholds === true && s.minefields === true && ['armor','works','ready'].includes(s.era ?? '')
      ? { minefields: true } : {}),
    ...(s.atlas?.version === 1 ? { atlas: atlasSettings(s.atlas.water, s.atlas.relief) } : {}),
    ...(s.era && ['classic', 'armor', 'works', 'ready'].includes(s.era) ? { era: s.era } : {}),
    ...(s.rivals ? { rivals:s.rivals } : {}),
    raids: s.raids,
    mode: s.mode,
    terrain: s.terrain,
    size: s.size,
    difficulty: s.difficulty,
    pace: s.pace,
  }
}
function chooseHouse(room: Room, h: number, joining = false) {
  ensure(Number.isInteger(h) && houses[h])
  if (room.seats.length < houses.length && room.seats.some((s) => s.house === h)) {
    ensure(joining, 'That house has already been claimed.')
    return houses.findIndex((_, i) => !room.seats.some((s) => s.house === i))
  }
  return h
}
function addBots(room: Room, count: number) {
  ensure(Number.isInteger(count) && count > 0 && count <= roomCapacity - room.seats.length,
    'Choose a bot count that fits the open seats.')
  for (let i = 0; i < count; i++)
    room.seats.push({ ...nextBot(room.seats), digest: '', seenAt: 0 })
}
function resetClock(room: Room, now: number) {
  // Let the last movement settle before the next computer player acts.
  room.due = now + 1100
  const game = room.game
  room.deadline =
    room.solo ||
    room.settings.pace === 'open' ||
    !game ||
    game.winner !== null ||
    game.players[game.active].bot
      ? 0
      : now + (room.settings.pace === 'daily' ? 86400000 :
          room.settings.pace === 'quick' && game.round <= 3 ? 30000 :
          room.settings.pace === 'blitz' ? 60000 : room.settings.pace === 'long' ? 180000 : 120000)
}
// Votes and removal of obsolete metadata commute with game commands; every other mutation restores
// the normal stale-command barrier. Missing fields preserve old saved rooms.
function bump(room: Room, voteOnly = false) {
  room.commandRev ??= room.rev
  room.rev++
  if (!voteOnly) {
    room.commandRev = room.rev
    trackSupply(room)
  }
}
const electorate = (room: Room) => room.game?.players
  .filter((p) => !p.bot && !p.out).map((p) => p.id) ?? []
function reconcilePace(room: Room) {
  const vote = room.paceVote, g = room.game
  if (!vote) return
  const voters = electorate(room)
  if (!g || g.winner !== null || voters.length !== vote.voters.length ||
    voters.some((id, i) => id !== vote.voters[i])) {
    delete room.paceVote
    return
  }
  if (g.round > vote.round && vote.voters.every((id) => vote.yes.includes(id))) {
    room.settings.pace = vote.pace
    g.settings.pace = vote.pace
    const label = { open: 'No timer', quick: 'Quick start', live: '2 minutes',
      daily: '24 hours', blitz: '1 minute', long: '3 minutes' }[vote.pace]
    note(g, room.host, 'changed the turn timer to ' + label + ' by unanimous agreement.')
    delete room.paceVote
  }
}
const inactiveInvitation = 'Your invitation is no longer active. Ask the host for a new link.'
function cancelExpansion(r: Room) {
  if (r.expansion?.candidate) {
    r.revokedExpansion ??= []
    r.revokedExpansion.push(r.expansion.candidate.digest)
  }
  delete r.expansion
}
// Only a computer seat that started as a bot is available. A bot temporarily
// covering a friend retains that friend's existing return path.
function openBot(r: Room, id: number) {
  const seat = r.seats[id], player = r.game?.players[id]
  return Number.isInteger(id) && id >= 0 && seat?.id === id && seat.bot && seat.seenAt === 0 &&
    !seat.transfer && player?.id === id && player.bot && !player.out
}
function reconcileExpansion(r: Room, now: number) {
  const v = r.expansion, g = r.game
  if (!v) return
  const people = electorate(r)
  if (!g || g.winner !== null || people.join() !== v.voters.join() ||
      (v.botSeat !== undefined && !openBot(r, v.botSeat)) ||
      people.some((id, i) => r.seats[id].digest !== v.identities[i])) {
    cancelExpansion(r)
    return
  }
  if (g.round > v.round && v.candidate && v.voters.every((id) => v.yes.includes(id))) {
    const guest = v.candidate
    if (v.botSeat !== undefined) {
      const id = v.botSeat, player = g.players[id]
      if (guest.id !== id || guest.house !== player.house) return cancelExpansion(r)
      guest.seenAt = now
      guest.ready = true
      r.seats[id] = guest
      player.name = guest.name
      player.bot = false
      delete player.rival
      delete player.campaignTurn
      delete r.plan
      delete r.expansion
      note(g, id, 'took over the bot in House ' + (id + 1) + ' with everyone’s approval.')
      return
    }
    const next = expandFrontier(g, { id: guest.id, name: guest.name, house: guest.house, bot: false })
    // Discover the newly visible coastline from old border positions as well.
    refreshWorld(next)
    r.game = next
    guest.seenAt = now
    r.seats.push(guest)
    r.settings.size = 'vast'
    delete r.plan
    note(next, r.host, 'expanded the frontier to Vast and welcomed ' + guest.name + ' by unanimous agreement.')
    delete r.expansion
  }
}
function waiting(r: Room, now: number): View {
  const v = r.expansion!, c = v.candidate!
  return { code: r.code, rev: r.rev, you: c.id, host: r.host, solo: false,
    settings: { ...r.settings }, deadline: 0, visible: [], serverTime: now,
    seats: [{ id: c.id, name: c.name, house: c.house, bot: false, ready: true, away: false }],
    waitingForExpansion: true,
    expansion: { id: v.id, name: v.name, ...(v.botSeat !== undefined ? { botSeat: v.botSeat } : {}),
      voters: [...v.voters], yes: [...v.yes], joined: true, expires: v.expires } }
}
const unready = (room: Room) => {
  for (const s of room.seats) {
    s.ready = false
    s.readyAt = room.rev + 1
  }
}
function start(room: Room, now: number) {
  ensure(room.seats.length >= 2, 'Invite a friend or add a computer player.')
  ensure(
    room.seats.every((s) => s.bot || s.id === room.host || s.ready),
    'Wait for your friends to ready up.',
  )
  // Randomize the first game. A continuing group rotates by one seat each rematch.
  const first = room.rotate ? 1 : randomInt(room.seats.length)
  delete room.rotate
  room.seats.push(...room.seats.splice(0, first))
  room.host = room.seats.findIndex((s) => s.id === room.host)
  room.seats.forEach((s, id) => (s.id = id))
  delete room.plan
  delete room.paceVote
  cancelExpansion(room)
  delete room.supplyBySeat
  room.game = newGame(
    room.seats.map(({ name, id, house, bot }) => ({ id, name, house, bot })),
    room.settings,
    randomInt(2 ** 32),
  )
  assignLineup(room.game.players, room.settings.rivals ?? (room.game.campaignRivals ? 'mixed' : undefined), room.game.seed)
  startEras(room.game, room.seats.map(s => s.eraPreference))
  if (room.solo) trackSupply(room)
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
    ...(room.solo && isDirection(msg.settings?.eraPreference) ? { eraPreference: msg.settings.eraPreference } : {}),
    house: chooseHouse(room, msg.house),
    bot: false,
    digest: digest(key),
    seenAt: now,
  })
  if (room.solo) {
    addBots(room, msg.opponents)
    start(room, now)
  }
  return { room, key }
}
type Render = (room: Room, seat: number, now: number) => View
export function view(r: Room, key: string, now: number, render: Render = project): View {
  const hash = digest(key)
  if (r.expansion?.candidate?.digest === hash) return waiting(r, now)
  ensure(!r.revokedExpansion?.includes(hash), inactiveInvitation)
  const you = r.seats.findIndex((s) => s.digest === hash)
  ensure(you >= 0, 'Your seat is no longer in this room.')
  return render(r, you, now)
}
export function change(r: Room, msg: Message, now: number, render?: Render): Reply {
  // A returning tab needs a new projection even when its first message is a poll.
  // This migration changes no running action and can commute with an in-flight move.
  if (r.game && retireOfficers(r.game)) bump(r, true)
  let key = msg.key || ''
  reconcileExpansion(r, now)
  if (msg.op === 'joinExpansion') {
    const v = r.expansion
    ensure(typeof msg.transfer === 'string' && msg.transfer.length === 48 && v &&
      v.botSeat === msg.botSeat && !v.candidate && v.expires > now && v.invitation === digest(msg.transfer), inactiveInvitation)
    ensure(!key || !r.seats.some((s) => s.digest === digest(key)),
      'This browser already has a seat here. Open the link in the guest’s browser.')
    key = token()
    const house = v.botSeat !== undefined ? r.seats[v.botSeat].house :
      houses.findIndex((_, i) => !r.seats.some((s) => s.house === i))
    ensure(house >= 0, 'No house is available.')
    v.candidate = { id: v.botSeat ?? r.seats.length, name: v.name, house, bot: false, digest: digest(key), seenAt: now }
    v.joined = true
    v.invitation = ''
    v.round = r.game!.round
    bump(r, true)
    return { room: view(r, key, now), key }
  }
  if (msg.op === 'claim') {
    ensure(typeof msg.transfer === 'string' && msg.transfer.length === 48, 'Invalid transfer link.')
    const seat = r.seats.find(
      (s) => s.transfer && s.transfer.expires > now && s.transfer.hash === digest(msg.transfer),
    )
    ensure(seat, 'This transfer link was already used or expired.')
    if (seat.bot) {
      // A bot never has a transferable seat of its own. For old rooms, the
      // retained human heartbeat distinguishes substitutes from original bots.
      const g = r.game
      ensure(!r.solo && g && g.winner === null && seat.seenAt > 0 &&
        seat.transfer?.returnHost === r.host && g.players[seat.id]?.bot && !g.players[seat.id].out,
        'This return link was already used or expired.')
      ensure(!key || !r.seats.some((s) => !s.bot && s.digest === digest(key)),
        'This browser already has a seat here. Open the link in the returning player’s browser.')
      seat.bot = false
      g.players[seat.id].bot = false
      if (g.active === seat.id) {
        delete r.plan
        resetClock(r, now)
      }
    } else ensure(seat.transfer?.returnHost === undefined, 'This return link expired.')
    delete seat.transfer
    delete r.paceVote
    cancelExpansion(r)
    key = token()
    seat.digest = digest(key)
    seat.seenAt = now
    bump(r)
    return { room: view(r, key, now), key }
  }
  if (msg.op === 'join') {
    ensure(!r.solo && !r.game, 'This match has already started.')
    ensure(r.seats.length < roomCapacity, 'The room is full.')
    key = token()
    delete r.rotate
    const who = name(msg.name)
    ensure(
      !r.seats.some((s) => s.name.toLowerCase() === who.toLowerCase()),
      'That name is taken. Try another.',
    )
    r.seats.push({
      id: r.seats.length,
      name: who,
      house: chooseHouse(r, msg.house, true),
      readyAt: r.rev + 1,
      bot: false,
      digest: digest(key),
      seenAt: now,
    })
    bump(r)
    return { room: view(r, key, now), key }
  }
  ensure(typeof key === 'string' && key.length === 48, 'Rejoin with your room code.')
  const hash = digest(key)
  const candidate = r.expansion?.candidate?.digest === hash
  ensure(!r.revokedExpansion?.includes(hash), inactiveInvitation)
  if (candidate) ensure(msg.op === 'poll', 'Wait for the next round to join the game.')
  const me = r.seats.find((s) => s.digest === hash) ?? (candidate ? r.expansion!.candidate : undefined)
  ensure(me, 'Your seat is no longer in this room.')
  me.seenAt = now
  const g = r.game,
    host = r.host === me.id
  // Expiry wins over any command that arrives at or after the deadline.
  if (g && g.winner === null && r.deadline && now >= r.deadline) {
    note(g, g.active, 'ran out of time and passed.')
    apply(g, g.active, { type: 'end' })
    reconcilePace(r)
    reconcileExpansion(r, now)
    resetClock(r, now)
    bump(r)
    return { room: view(r, key, now, render), expired: true }
  }
  if (msg.op === 'inviteBack') {
    const target = r.seats[msg.id]
    ensure(host && !r.solo && g && g.winner === null && Number.isInteger(msg.id) &&
      target?.bot && target.seenAt > 0 && g.players[msg.id]?.bot && !g.players[msg.id].out,
      'Only the host can invite back a player whose seat is held by a bot.')
    const transfer = token()
    target.transfer = { hash: digest(transfer), expires: now + 600000, returnHost: me.id }
    return { room: view(r, key, now), transfer }
  }
  if (msg.op === 'transfer') {
    const transfer = token()
    me.transfer = { hash: digest(transfer), expires: now + 600000 }
    return { room: view(r, key, now), transfer }
  }
  if (msg.op === 'poll') {
    if (g && g.winner === null && g.players[g.active].bot && now >= r.due) {
      const state: BotSave = { game: g, plan: r.plan }
      const large = g.players.length > 8
      const beat = advanceRoom(state)
      reconcilePace(r)
      reconcileExpansion(r, now)
      if (state.plan && r.game === g && g.players[g.active].bot) r.plan = state.plan
      else delete r.plan
      resetClock(r, now)
      if (g.players[g.active].bot && (large || beat))
        r.due = now + (large ? rivalDelay(beat, g.players.length, 'steady') : beatDelay(beat, 'steady'))
      bump(r)
    }
    return { room: view(r, key, now, render) }
  }
  // A lobby exit is tied only to the authenticated seat. A concurrent departure
  // may renumber the other seats without changing the caller's intent.
  // Explicit readiness from different seats commutes. Never let an old tap undo a
  // newer choice, or carry readiness over a settings change or rematch.
  const independent = !g && msg.op === 'ready' && typeof msg.ready === 'boolean' &&
    Number.isInteger(msg.rev) && msg.rev! >= (me.readyAt ?? 1) && msg.rev! <= r.rev
  const voteRevision = Number.isInteger(msg.rev) && msg.rev! >= (r.commandRev ?? r.rev) && msg.rev! <= r.rev
  ensure(msg.rev === r.rev || voteRevision || msg.op === 'paceVote' || msg.op === 'expansionVote' || independent || (msg.op === 'leave' && !g),
    'The room changed. Try that again.')
  switch (msg.op) {
    case 'proposeExpansion': {
      ensure(host && !r.solo && g && g.winner === null && !g.players[me.id].out,
        'Only an active host can invite a guest.')
      const botSeat = msg.botSeat
      if (botSeat !== undefined) ensure(openBot(r, botSeat), 'Choose an active bot that is not covering a player.')
      else ensure(frontierRadius(g.settings, g.players.length, g.radius) > 0,
        'This map cannot expand further.')
      ensure(!r.expansion && !r.paceVote, 'Finish or cancel the current vote first.')
      const who = name(msg.name)
      ensure(!r.seats.some((s) => s.name.toLowerCase() === who.toLowerCase()), 'That name is taken. Try another.')
      const transfer = token(), voters = electorate(r)
      r.expansion = { id: r.rev + 1, name: who, voters, yes: [me.id], joined: false,
        ...(botSeat !== undefined ? { botSeat } : {}),
        expires: now + 600000, round: g.round, identities: voters.map((id) => r.seats[id].digest), invitation: digest(transfer) }
      bump(r, true)
      return { room: view(r, key, now), transfer }
    }
    case 'renewExpansion': {
      const v = r.expansion
      ensure(host && v && v.id === msg.proposal && !v.candidate, 'This invitation cannot be renewed.')
      const transfer = token()
      v.invitation = digest(transfer)
      v.expires = now + 600000
      bump(r, true)
      return { room: view(r, key, now), transfer }
    }
    case 'expansionVote': {
      const v = r.expansion
      ensure(v && Number.isInteger(msg.proposal) && v.id === msg.proposal,
        'This expansion vote has ended. Check the current proposal.')
      ensure(typeof msg.approve === 'boolean' && v.voters.includes(me.id), 'Only active human players can vote.')
      if (msg.approve) ensure(v.botSeat === msg.botSeat, 'Refresh to review the correct guest seat before approving.')
      if (!msg.approve) cancelExpansion(r)
      else if (!v.yes.includes(me.id)) {
        v.yes.push(me.id)
        if (v.voters.every((id) => v.yes.includes(id))) v.round = g!.round
      } else return { room: view(r, key, now) }
      bump(r, true)
      return { room: view(r, key, now) }
    }
    case 'proposePace': {
      ensure(host && !r.solo && g && g.winner === null && !g.players[me.id].out,
        'Only the active host can propose a timer change.')
      ensure(paces.includes(msg.pace), 'Choose a valid timer.')
      ensure(msg.pace !== r.settings.pace, 'That timer is already in use.')
      ensure(!r.expansion, 'Finish or cancel the guest vote first.')
      ensure(!r.paceVote, 'Cancel the current timer vote before proposing another.')
      r.paceVote = { id: r.rev + 1, pace: msg.pace, voters: electorate(r), yes: [me.id], round: g.round }
      bump(r, true)
      return { room: view(r, key, now) }
    }
    case 'paceVote': {
      reconcilePace(r)
      const vote = r.paceVote
      ensure(vote && Number.isInteger(msg.proposal) && msg.proposal === vote.id,
        'This timer vote has ended. Check the current proposal.')
      ensure(typeof msg.approve === 'boolean' && vote.voters.includes(me.id),
        'Only active human players can vote.')
      if (!msg.approve) delete r.paceVote
      else if (!vote.yes.includes(me.id)) {
        vote.yes.push(me.id)
        // A vote completed after a round boundary starts at the next boundary.
        if (vote.voters.every((id) => vote.yes.includes(id))) vote.round = g!.round
      } else return { room: view(r, key, now) }
      bump(r, true)
      return { room: view(r, key, now) }
    }
    case 'play': {
      ensure(g && msg.action && typeof msg.action === 'object', 'Start a match first.')
      const old = g.active
      apply(g, me.id, msg.action)
      // An out-of-turn resignation can remove the target of a pending bot move.
      if (msg.action.type === 'resign') delete r.plan
      reconcilePace(r)
      reconcileExpansion(r, now)
      if (old !== g.active || g.winner !== null) resetClock(r, now)
      break
    }
    case 'eraPreference':
      ensure(!g && !r.solo && r.settings.roster && isDirection(msg.pref), 'Choose your era plan before the match starts.')
      me.eraPreference = msg.pref
      break
    case 'configure':
      ensure(host && !g)
      // An older lobby may still contain connected 2.6 clients.
      ensure(msg.settings?.roster === r.settings.roster, 'Create a new room to change the roster.')
      r.settings = options(msg.settings)
      unready(r)
      break
    case 'ready':
      ensure(!host && !g)
      ensure(msg.ready === undefined || typeof msg.ready === 'boolean')
      if (msg.ready === !!me.ready) return { room: view(r, key, now) }
      me.ready = msg.ready ?? !me.ready
      me.readyAt = r.rev + 1
      break
    case 'passHost': {
      const recipient = r.seats[msg.id]
      ensure(host && !r.solo && g && g.winner === null, 'Only the host can pass control during a match.')
      ensure(Number.isInteger(msg.id) && recipient && recipient.id !== me.id && !recipient.bot &&
        !g.players[recipient.id].out && now - recipient.seenAt <= awayLimit(r),
        'Choose another active player who is online.')
      ensure(!r.expansion && !r.paceVote, 'Finish or cancel the current vote before passing host.')
      r.host = recipient.id
      // Invitations issued by an old host must stay invalid even if a later handoff restores them.
      for (const seat of r.seats) if (seat.bot) delete seat.transfer
      break
    }
    case 'takeover':
      ensure(canTakeHost(r, me.id, now), 'Wait until the host is away. During a match, the host must also be eliminated.')
      r.host = me.id
      delete r.paceVote
      cancelExpansion(r)
      for (const seat of r.seats) if (seat.bot) delete seat.transfer
      break
    case 'house':
      ensure(!g)
      me.house = chooseHouse(r, msg.house)
      me.ready = false
      me.readyAt = r.rev + 1
      break
    case 'bot':
      ensure(host && !g)
      addBots(r, msg.count === undefined ? 1 : msg.count)
      delete r.rotate
      break
    case 'start':
      ensure(host && !g)
      start(r, now)
      break
    case 'rematch':
      ensure(host && g && g.winner !== null)
      delete r.paceVote
      cancelExpansion(r)
      r.rotate = true
      if (r.solo) start(r, now)
      else {
        delete r.game
        for (const s of r.seats) if (s.bot) {
          delete s.transfer
          s.seenAt = 0
        }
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
          !g.players[s.id].out && !g.players[me.id].out && Number.isInteger(msg.id) &&
          now - s.seenAt > awayLimit(r) &&
          (host || s.id === r.host),
        'Only an absent player can be replaced.',
      )
      if (s.id === r.host) {
        r.host = me.id
        for (const bot of r.seats) if (bot.bot) delete bot.transfer
      }
      delete s.transfer
      delete r.paceVote
      cancelExpansion(r)
      s.bot = true
      s.digest = ''
      g.players[s.id].bot = true
      if (g.active === s.id) resetClock(r, now)
      break
    }
    case 'remove':
    case 'leave': {
      ensure(!g, 'Use the game menu to resign.')
      const id = msg.op === 'remove' ? msg.id : me.id
      ensure(Number.isInteger(id) && r.seats[id] && (msg.op === 'leave' || (host && id !== me.id)))
      delete r.rotate
      const oldHost = r.seats[r.host]
      r.seats.splice(id, 1)
      r.seats.forEach((s, i) => (s.id = i))
      r.host = r.seats.includes(oldHost) ? oldHost.id : r.seats.findIndex((s) => !s.bot)
      if (msg.op === 'leave') {
        bump(r)
        return { left: true }
      }
      break
    }
    default:
      throw new RuleError('Unknown room command.')
  }
  bump(r)
  // Only the final, authenticated view can reuse one projection pass
  // with the broadcaster. Special replies above keep their separate paths.
  return { room: view(r, key, now, render) }
}
