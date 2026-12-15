import { Data, Effect, Either, Schedule, Duration } from 'effect'
import { unpack } from './changes.ts'
import type { Message, Reply, View } from './protocol.ts'
export class RequestError extends Data.TaggedError('RequestError')<{ message: string; network: boolean }> {}
// One POST per move. Its private stream may deliver the committed view
// first. An unrelated revision (including a move in another tab) cannot
// resolve this promise. The normal response still covers lost sockets.
const receipts = new Map<string, (view: View, from: string) => void>()
export function confirmPlay(id: string, view: View, from: string) {
  receipts.get(id)?.(view, from)
}
export function request(msg: Message, signal?: AbortSignal, base?: View, listening = false) {
  const receipt = listening && base?.game && base.sync && base.code === msg.code && base.rev === msg.rev &&
    msg.op === 'play' && (msg.action.type === 'end' || msg.action.type === 'approvePlan')
    ? Array.from(crypto.getRandomValues(new Uint8Array(16)), n => n.toString(16).padStart(2,'0')).join('')
    : undefined
  const job = Effect.tryPromise({
    try: async (signal) => {
      if (import.meta.env.MODE === 'portable') {
        try {
          return await (await import('./simulation.ts')).portableRequest(msg, signal)
        } catch (e) {
          throw new RequestError({
            message: e instanceof Error ? e.message : 'Your device could not save the move.',
            network: false,
          })
        }
      }
      const r = await fetch('/api', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...msg, receipt, client: 'frontiers', unitRules: 1,
          ...(base?.sync && base.game && base.code === msg.code && base.rev === msg.rev &&
            (msg.op === 'play' || (msg.op === 'poll' && msg.wait && msg.sync === base.sync))
            ? { compact: 1, sync: base.sync } : {}) }),
        signal,
      })
      if (r.status === 204 && msg.op === 'poll') return { unchanged: true as const }
      const body = await r.json()
      if (body.edition === 'classic' || body.edition === 'frontiers') {
        const fragment = msg.op === 'claim' ? msg.code + '.' + msg.transfer : msg.code
        location.replace('/?edition=' + body.edition + '#' + fragment)
        return await new Promise<Reply>(() => {})
      }
      if (!r.ok)
        throw new RequestError({ message: body.error || 'The server is busy.', network: r.status >= 500 })
      // Decode against the exact snapshot at send time. A stream may already
      // have delivered a newer revision. A bad delta needs a fresh read, never
      // a retry of the write that created it.
      if (body.from || body.compact) {
        try {
          return { room: unpack(base, body), expired: body.expired } as Reply
        } catch {
          throw new RequestError({ message: 'Refreshing the map…', network: true })
        }
      }
      return body as Reply
    },
    catch: (e) =>
      e instanceof RequestError
        ? e
        : new RequestError({ message: 'Can’t reach the game. Check your connection.', network: true }),
  }).pipe(
    Effect.timeoutFail({
      duration: '8 seconds',
      onTimeout: () => new RequestError({ message: 'The game took too long to respond.', network: true }),
    }),
  )
  // Retrying read requests is safe. Commands carry a revision and are never replayed here.
  const call =
    msg.op === 'poll'
      ? Effect.retry(job, {
          times: 1,
          schedule: Schedule.spaced(Duration.millis(500)),
          while: (e) => e.network,
        })
      : job
  const reply = Effect.runPromise(Effect.either(call), { signal })
  if (!receipt || !base) return reply
  const confirmed = new Promise<Awaited<typeof reply>>(resolve => {
    receipts.set(receipt, (room, from) => {
      if (!signal?.aborted && from === base.sync && room.code === base.code && room.you === base.you &&
          room.rev === base.rev + 1 && room.game) resolve(Either.right({ room }))
    })
  })
  return Promise.race([reply, confirmed]).finally(() => receipts.delete(receipt))
}
