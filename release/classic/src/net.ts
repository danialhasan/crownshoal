import { Data, Effect, Schedule, Duration } from 'effect'
import type { Message, Reply } from './protocol.ts'
export class RequestError extends Data.TaggedError('RequestError')<{ message: string; network: boolean }> {}
export function request(msg: Message, signal?: AbortSignal) {
  const job = Effect.tryPromise({
    try: async (signal) => {
      const r = await fetch('/api', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...msg, client: 'classic' }),
        signal,
      })
      const body = await r.json()
      if (body.edition === 'classic' || body.edition === 'frontiers') {
        const fragment = msg.op === 'claim' ? msg.code + '.' + msg.transfer : msg.code
        location.replace('/?edition=' + body.edition + '#' + fragment)
        return await new Promise<Reply>(() => {})
      }
      if (!r.ok)
        throw new RequestError({ message: body.error || 'The server is busy.', network: r.status >= 500 })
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
  return Effect.runPromise(Effect.either(call), { signal })
}
