import * as classic from '../classic/server/rooms.ts'
import { RuleError as ClassicError } from '../classic/src/rules.ts'
import type { Message as ClassicMessage } from '../classic/src/protocol.ts'
import * as current from './rooms.ts'
import { RuleError, dist, note } from '../src/rules.ts'
import type { Message, Reply } from '../src/protocol.ts'

export const editions = ['classic', 'frontiers'] as const
export type Edition = (typeof editions)[number]
type Ballot = { voters: number[]; yes: number[] }
export type Saved = current.Room & { edition?: Edition; upgrade?: Ballot }
export type Command =
  Message | { op: 'vote'; code: string; key: string; rev: number; vote: 'propose' | 'accept' | 'decline' }
export const version = (r: Saved) => r.edition ?? 'classic'

export function begin(
  msg: Extract<Message, { op: 'create' }>,
  code: string,
  now: number,
  edition: Edition,
) {
  const result =
    edition === 'classic'
      ? classic.create(msg as Extract<ClassicMessage, { op: 'create' }>, code, now)
      : current.create(msg, code, now)
  const room: Saved = { ...result.room, edition } as Saved
  const key = result.key
  const v =
    edition === 'classic' ? classic.view(room as classic.Room, key, now) : current.view(room, key, now)
  return { room, reply: { room: v, key } as Reply }
}
const voters = (r: Saved) => r.seats.filter((s) => !s.bot && !r.game?.players[s.id].out).map((s) => s.id)
const unanimous = (b: Ballot) => b.voters.every((id) => b.yes.includes(id))
function vote(r: Saved, msg: Extract<Command, { op: 'vote' }>, now: number, active: Edition) {
  if (!r.game || r.game.winner !== null || active !== 'frontiers' || version(r) !== 'classic')
    throw new RuleError('No upgrade is available for this match.')
  if (r.rev !== msg.rev || !msg.key || typeof msg.key !== 'string' || msg.key.length !== 48)
    throw new RuleError('Refresh this room before voting.')
  const me = classic.view(r as classic.Room, msg.key, now).you
  const people = voters(r)
  if (!people.includes(me)) throw new RuleError('Only active players can vote.')
  if (msg.vote === 'propose') {
    const lead = people.includes(r.host) ? r.host : people[0]
    if (me !== lead || r.upgrade) throw new RuleError('Only the host can propose an upgrade.')
    r.upgrade = { voters: people, yes: [me] }
  } else {
    if (!r.upgrade || !r.upgrade.voters.includes(me)) throw new RuleError('There is no pending vote.')
    if (msg.vote === 'decline') delete r.upgrade
    else if (msg.vote === 'accept' && !r.upgrade.yes.includes(me)) r.upgrade.yes.push(me)
    else throw new RuleError('Invalid vote.')
  }
  r.seats[me].seenAt = now
  r.rev++
  return { room: classic.view(r as classic.Room, msg.key, now) } as Reply
}
export function promoteLobby(r: Saved, active: Edition) {
  if (r.game || version(r) !== 'classic' || active !== 'frontiers') return false
  r.edition = 'frontiers'
  r.settings = { ...r.settings, raids: 'off' }
  for (const s of r.seats) s.ready = false
  r.rev++
  return true
}
export function convert(r: Saved) {
  const g = r.game!
  if (version(r) !== 'classic' || g.winner !== null)
    throw new RuleError('Only continuing classic matches can upgrade.')
  // Preserve geography and every previously public town as a last-known sighting.
  r.settings = { ...r.settings, raids: 'off' }
  g.settings = { ...r.settings }
  for (const c of g.cells)
    if (
      c.terrain === 'sea' &&
      !c.resource &&
      !c.chest &&
      !g.cells.some((b) => dist(b, c) === 1 && b.terrain !== 'sea')
    )
      c.deep = true
  for (const p of g.players) {
    const seen = new Set(p.seen)
    p.chart = {}
    for (const c of g.cells)
      if (c.city || (seen.has(c.id) && c.built !== undefined)) {
        seen.add(c.id)
        p.chart[c.id] = structuredClone(c)
        if (p.chart[c.id].city) p.chart[c.id].city!.trained = false
      }
    p.seen = [...seen]
  }
  delete r.upgrade
  r.edition = 'frontiers'
  r.rev++
  note(g, g.active, 'started the first round under Frontiers rules.')
}
export function advance(
  r: Saved,
  msg: Command,
  now: number,
  active: Edition,
): { reply: Reply; checkpoint?: string; upgraded?: boolean } {
  const oldRound = r.game?.round
  if (version(r) === 'frontiers') {
    if (msg.op === 'vote') throw new RuleError('This match is already upgraded.')
    const before = r.expansion?.candidate && r.expansion.voters.every((id) => r.expansion!.yes.includes(id))
      ? JSON.stringify({ ...r, expansion: undefined, revokedExpansion: undefined }) : undefined
    const oldGame = r.game
    const reply = current.change(r, msg, now)
    return { reply, ...(before && r.game !== oldGame && r.settings.size === 'vast' ? { checkpoint: before } : {}) }
  }
  try {
    if (active === 'frontiers' && msg.op === 'rematch' && r.solo && r.game && r.game.winner !== null) {
      r.edition = 'frontiers'
      r.settings = { ...r.settings, raids: 'off' }
      return { reply: current.change(r, msg, now), upgraded: true }
    }
    const expired = !!r.deadline && now >= r.deadline
    const reply =
      msg.op === 'vote' && !expired
        ? vote(r, msg, now, active)
        : (classic.change(r as classic.Room, msg as ClassicMessage, now) as Reply)
    if ('left' in reply) return { reply }
    if (msg.op === 'rematch' && promoteLobby(r, active)) {
      r.rotate = true
      return { reply, upgraded: true }
    }
    const eligible = voters(r)
    // A change of human participants invalidates consent instead of shortening the ballot.
    if (
      r.upgrade &&
      (!r.game ||
        r.game.winner !== null ||
        active !== 'frontiers' ||
        eligible.join() !== r.upgrade.voters.join())
    ) {
      delete r.upgrade
      r.rev++
      reply.room.rev = r.rev
    }
    if (r.upgrade && unanimous(r.upgrade) && oldRound !== undefined && r.game!.round > oldRound) {
      const checkpoint = JSON.stringify({ ...r, upgrade: undefined })
      convert(r)
      reply.room = current.view(r, msg.key!, now)
      return { reply, checkpoint, upgraded: true }
    }
    Object.assign(reply.room, {
      pending: r.upgrade,
      canUpgrade: active === 'frontiers',
      leader: eligible.includes(r.host) ? r.host : eligible[0],
    })
    return { reply }
  } catch (e) {
    if (e instanceof ClassicError) throw new RuleError(e.message)
    throw e
  }
}
