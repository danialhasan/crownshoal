import { localRequest } from './local.ts'
import type { Message } from './protocol.ts'

type Job = { id: number; msg?: Message }
const pending = new Map<number, AbortController>()
globalThis.onmessage = async ({ data: { id, msg } }: MessageEvent<Job>) => {
  if (!msg) {
    pending.get(id)?.abort()
    return
  }
  if (msg.op !== 'poll' || !msg.batch || !msg.rev) {
    postMessage({ id, unsupported: true })
    return
  }
  const controller = new AbortController()
  pending.set(id, controller)
  try {
    const reply = await localRequest(msg, controller.signal)
    if (!controller.signal.aborted) postMessage({ id, reply })
  } catch {
    // An embedded browser may make IndexedDB unavailable to blob workers.
    if (!controller.signal.aborted) postMessage({ id, unsupported: true })
  } finally {
    pending.delete(id)
  }
}
