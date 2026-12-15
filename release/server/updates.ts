import { Effect } from 'effect'
import { committedProjector, signature, awayLimit } from '../src/view.ts'
import type { Message, View } from '../src/protocol.ts'
import { digest } from './rooms.ts'
import { version, type Saved } from './editions.ts'

export type NoChange = { idle: true; code: string; sync: string; you: number; until: number }
export const heartbeat = 10000
// Index only committed state. Mutations always work on a separate draft.
// No view or authentication result is shared between seats or stored in the browser cache.
export class Updates {
  private latest = new Map<string, { room: Saved; updated: number; render?: ReturnType<typeof committedProjector> }>()
  private listeners = new Map<string, Set<() => void>>()
  private waiting = 0

  constructor(private ttl: number) {}

  remember(room: Saved, now: number) {
    const prev = this.latest.get(room.code)?.room
    this.latest.delete(room.code)
    if (room.host !== -1 && version(room) === 'frontiers') {
      this.latest.set(room.code, { room, updated: now })
      if (this.latest.size > 64) this.latest.delete(this.latest.keys().next().value!)
    }
    if (
      !prev ||
      prev.rev !== room.rev ||
      signature(prev, 0, now) !== signature(room, 0, now) ||
      room.host === -1
    )
      for (const wake of this.listeners.get(room.code) ?? []) wake()
  }

  // Use only for play commands. A failed rule check or database write must leave
  // the committed room untouched. Notes and chart entries are immutable records,
  // replaced on observation. Copy their containers and all mutable game objects.
  turn(code: string, now: number): Saved | undefined {
    const latest = this.latest.get(code)
    if (!latest || now - latest.updated >= this.ttl) return
    const room = latest.room,
      g = room.game
    if (!g) return
    return {
      ...room,
      settings: { ...room.settings },
      ...(room.paceVote ? { paceVote: structuredClone(room.paceVote) } : {}),
      ...(room.expansion ? { expansion: structuredClone(room.expansion) } : {}),
      ...(room.revokedExpansion ? { revokedExpansion: room.revokedExpansion.slice() } : {}),
      seats: room.seats.map((s) => ({ ...s, transfer: s.transfer && { ...s.transfer } })),
      game: {
        ...g,
        settings: { ...g.settings },
        cells: g.cells.map((c) => (c.city ? { ...c, city: { ...c.city } } : { ...c })),
        units: g.units.map((u) => ({ ...u })),
        pacts: g.pacts.map((t) => ({ ...t })),
        // Writers append, shift and truncate all four histories. A lazy
        // projection held by a long poll must see the committed arrays.
        log: g.log.slice(),
        ...(g.clashes ? { clashes: g.clashes.slice() } : {}),
        ...(g.news ? { news: g.news.slice() } : {}),
        ...(g.disasters ? { disasters: g.disasters.slice() } : {}),
        players: g.players.map((p) => ({
          ...p,
          tech: p.tech.slice(),
          seen: p.seen.slice(),
          chart: p.chart && { ...p.chart },
          ...(p.groups ? { groups: structuredClone(p.groups) } : {}),
          ...(p.eraPlan ? { eraPlan: structuredClone(p.eraPlan) } : {}),
          ...(p.eraLoss ? { eraLoss: { ...p.eraLoss } } : {}),
          ...(p.production ? { production: structuredClone(p.production) } : {}),
          ...(p.reports ? { reports: p.reports.slice() } : {}),
        })),
      },
    }
  }
  // An identical query can skip both SQLite and the fog-of-war projection.
  check(msg: Message, now: number, allowRead = false): NoChange | { room: View } | undefined {
    if (msg.op !== 'poll' || !msg.code || typeof msg.key !== 'string' || msg.key.length !== 48) return
    const current = this.latest.get(msg.code)
    if (!current || now - current.updated >= this.ttl) return
    const { room } = current
    const key = digest(msg.key)
    const seat = room.seats.find((s) => !s.bot && s.digest === key)
    if (!seat || now - seat.seenAt >= heartbeat) return
    let until = now + 5100
    const g = room.game
    if (g && g.winner === null) {
      if (room.deadline) until = Math.min(until, room.deadline)
      if (g.players[g.active].bot) until = Math.min(until, room.due)
    }
    for (const other of room.seats) {
      const awayAt = other.seenAt + awayLimit(room) + 1
      if (!other.bot && awayAt > now) until = Math.min(until, awayAt)
    }
    if (until <= now) return
    if (msg.sync !== signature(room, seat.id, now))
      return allowRead ? { room: (current.render ??= committedProjector(room))(seat.id, now) } : undefined
    return { idle: true, code: room.code, sync: msg.sync, you: seat.id, until }
  }

  // A matching, authenticated ticket is the only source for an HTTP delta.
  // Remember the committed state by reference and project it only if an
  // update is actually sent. Each writer already receives a separate draft.
  basis(ticket: NoChange, now: number) {
    const entry = this.latest.get(ticket.code)
    if (!entry || now - entry.updated >= this.ttl ||
        ticket.sync !== signature(entry.room, ticket.you, now)) return
    return () => (entry.render ??= committedProjector(entry.room))(ticket.you, now)
  }

  wait(ticket: NoChange) {
    return Effect.async<void>((resume) => {
      const { code, sync, you, until } = ticket
      const current = this.latest.get(code)
      const now = Date.now()
      // Check again after acquiring the listener. There is no asynchronous gap
      // between the comparison and registration, so a move cannot be missed.
      if (!current || signature(current.room, you, now) !== sync || until <= now) {
        resume(Effect.void)
        return
      }
      const listeners = this.listeners.get(code) ?? new Set<() => void>()
      if (this.waiting >= 256 || listeners.size >= 96) {
        const timer = setTimeout(() => resume(Effect.void), 1100)
        return Effect.sync(() => clearTimeout(timer))
      }
      const cleanup = () => {
        clearTimeout(timer)
        if (listeners.delete(wake)) this.waiting--
        if (!listeners.size) this.listeners.delete(code)
      }
      const wake = () => {
        cleanup()
        resume(Effect.void)
      }
      const timer = setTimeout(wake, until - now)
      listeners.add(wake)
      this.listeners.set(code, listeners)
      this.waiting++
      return Effect.sync(cleanup)
    })
  }
}
