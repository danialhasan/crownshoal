import Simulation from './simulation.worker.ts?worker&inline'
import type { Message, Reply } from './protocol.ts'
import { localRequest } from './local.ts'

let worker: Worker | undefined,
  disabled = false,
  sequence = 0
type Result = { id: number; reply?: Reply }
const waiting = new Map<number, (reply?: Reply) => void>()
function fallback() {
  disabled = true
  worker?.terminate()
  worker = undefined
  for (const finish of [...waiting.values()]) finish()
}
function connect() {
  if (worker) return worker
  const w = new Simulation({ name: 'Crownshoal simulation' })
  w.onmessage = ({ data }: MessageEvent<Result>) => {
    if (!data.reply) fallback()
    else waiting.get(data.id)?.(data.reply)
  }
  w.onerror = (e) => {
    e.preventDefault()
    fallback()
  }
  w.onmessageerror = fallback
  return (worker = w)
}
// Only revision-checked bot polls enter the worker. If a browser cannot run
// one, rereading that revision on the main thread cannot play a move twice.
export async function portableRequest(msg: Message, signal: AbortSignal): Promise<Reply> {
  // Blob workers cannot see the page path that selects the legacy database.
  // Never read a normal save in place of a same-code archived game.
  if (location.pathname.endsWith('/practice.html')) return localRequest(msg, signal)
  if (msg.op !== 'poll' || !msg.batch || !msg.rev || disabled) {
    const result = await localRequest(msg, signal)
    // Overlap startup with the normal pause before a solo rival acts.
    // The idle worker receives no save or request until the scheduled poll.
    if (!worker && !disabled && 'room' in result && result.room.solo) {
      const g = result.room.game
      if (g && g.winner === null && !g.settings.sandbox?.watch && g.players[g.active].bot)
        setTimeout(() => {
          if (signal.aborted || disabled || worker || document.hidden) return
          try { connect() } catch { fallback() }
        }, 0)
    }
    return result
  }
  if (signal.aborted) throw signal.reason
  const id = ++sequence
  const reply = await new Promise<Reply | undefined>((resolve, reject) => {
    const cancel = () => {
      waiting.delete(id)
      worker?.postMessage({ id })
      reject(signal.reason)
    }
    waiting.set(id, (response) => {
      waiting.delete(id)
      signal.removeEventListener('abort', cancel)
      resolve(response)
    })
    signal.addEventListener('abort', cancel, { once: true })
    try {
      connect().postMessage({ id, msg })
    } catch {
      fallback()
    }
  })
  return reply ?? localRequest(msg, signal)
}
