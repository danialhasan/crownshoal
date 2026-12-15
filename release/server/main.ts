import { pack, type Update } from '../src/changes.ts'
import { WebSocketServer, WebSocket } from 'ws'
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http'
import { DatabaseSync } from 'node:sqlite'
import { readFileSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { Context, Data, Effect, Layer } from 'effect'
import { RuleError } from '../src/rules.ts'
import { makeCode, digest } from './rooms.ts'
import { Updates, heartbeat, type NoChange } from './updates.ts'
import { gzipSync } from 'node:zlib'
import { clientAssets } from './client.ts'
import {
  advance,
  begin,
  version,
  promoteLobby,
  type Saved,
  type Command,
  type Edition,
} from './editions.ts'
import type { Reply, View } from '../src/protocol.ts'

const root = fileURLToPath(new URL('../', import.meta.url))
const data = process.env.TIDEHOLD_DATA || join(root, '.preview-games')
function released(): Edition {
  try {
    return readFileSync(join(data, 'edition'), 'utf8').trim() === 'frontiers' ? 'frontiers' : 'classic'
  } catch (e) {
    return (e as NodeJS.ErrnoException).code === 'ENOENT' && process.env.TIDEHOLD_DEFAULT !== 'classic'
      ? 'frontiers'
      : 'classic'
  }
}
type Response = Reply | { edition: Edition } | NoChange | { packet: Update }
type Message = Command & { client?: string }
const port = Number(process.env.PORT || 47192)
const host = process.env.HOST || '127.0.0.1'
const ttl = 7 * 86400_000
const changes = new Updates(ttl)
class ApiError extends Data.TaggedError('ApiError')<{ status: number; message: string }> {}
class Sessions extends Context.Tag('Crownshoal/Sessions')<
  Sessions,
  {
    execute: (message: Message) => Effect.Effect<Response, ApiError>
  }
>() {}
const storage = Layer.scoped(
  Sessions,
  Effect.gen(function* () {
    const db = yield* Effect.acquireRelease(
      Effect.sync(() => {
        mkdirSync(data, { recursive: true, mode: 0o700 })
        return new DatabaseSync(join(data, 'matches.sqlite'))
      }),
      (db) => Effect.sync(() => db.close()),
    )
    db.exec(
      'PRAGMA journal_mode=WAL; CREATE TABLE IF NOT EXISTS rooms(code TEXT PRIMARY KEY, data TEXT, updated INTEGER)',
    )
    db.exec(
      'CREATE TABLE IF NOT EXISTS checkpoints(code TEXT PRIMARY KEY, data TEXT NOT NULL, updated INTEGER NOT NULL)',
    )
    const backup = db.prepare('INSERT INTO checkpoints VALUES (?,?,?)')
    const cleanBackup = db.prepare('DELETE FROM checkpoints WHERE updated<?')
    const booked = db.prepare('SELECT code FROM checkpoints WHERE code=?')
    cleanBackup.run(Date.now() - ttl)
    const get = db.prepare('SELECT data,updated FROM rooms WHERE code=? AND updated>?')
    const save = db.prepare('INSERT OR REPLACE INTO rooms VALUES (?,?,?)')
    const remove = db.prepare('DELETE FROM rooms WHERE code=?')
    const compact = db.prepare('DELETE FROM rooms WHERE updated<?')
    const count = db.prepare('SELECT count(*) AS n FROM rooms')
    compact.run(Date.now() - ttl)
    const lock = yield* Effect.makeSemaphore(1)
    // Each read/validate/write runs synchronously against an isolated copy, with a single writer.
    return {
      execute: (msg: Message) =>
        lock.withPermits(1)(
          Effect.try({
            try: () => {
              const now = Date.now()
              let room: Saved,
                reply: Reply,
                checkpoint: string | undefined,
                switched = false
              const client = msg.client ?? 'classic'
              if (client === 'frontiers' && msg.op === 'poll') {
                const idle = changes.check(msg, now, true)
                if (idle) return idle
              }
              // Only the caller's existing authenticated projection can be
              // used as the base. Stale, expired and legacy requests stay full.
              const baseTicket = client === 'frontiers' && msg.op === 'play' && msg.compact === 1 && msg.sync
                ? changes.check({op:'poll', code:msg.code, key:msg.key, sync:msg.sync}, now)
                : undefined
              const basis = baseTicket && 'idle' in baseTicket ? changes.basis(baseTicket, now) : undefined
              const active = released()
              if (msg.op === 'create') {
                if (client !== active)
                  throw new RuleError('A new edition is available. Refresh before creating a room.')
                compact.run(now - ttl)
                cleanBackup.run(now - ttl)
                if (Number(count.get()?.n) >= 500) throw new RuleError('This server has no free rooms.')
                let code = makeCode()
                while (get.get(code, 0) || booked.get(code)) code = makeCode()
                const created = begin(msg, code, now, active)
                room = created.room
                reply = created.reply
              } else {
                const draft =
                  client === 'frontiers' && msg.op === 'play' && typeof msg.code === 'string'
                    ? changes.turn(msg.code, now)
                    : undefined
                let updated = now
                if (draft) room = draft
                else {
                  const row =
                    typeof msg.code === 'string' &&
                    /^[A-Z2-9]{6}$/.test(msg.code) &&
                    get.get(msg.code, now - ttl)
                  if (!row)
                    throw new ApiError({
                      status: 404,
                      message: 'Room not found. Check the six characters.',
                    })
                  room = JSON.parse(String(row.data))
                  updated = Number(row.updated)
                }
                const prior = room.rev
                // Untagged v1 tabs cannot follow a machine-readable redirect. Their room code
                // stays in the address bar, so a normal refresh retrieves the matching client.
                promoteLobby(room, active)
                if (client !== version(room)) {
                  if (!msg.client)
                    throw new RuleError('Frontiers is ready. Refresh this tab to keep your seat.')
                  return { edition: version(room) }
                }
                const lastSeen =
                  msg.op === 'poll' && typeof msg.key === 'string'
                    ? room.seats.find((s) => s.digest === digest(msg.key!))?.seenAt
                    : undefined
                const pulse = lastSeen === undefined || now - lastSeen >= heartbeat
                const outcome = advance(room, msg, now, active)
                reply = outcome.reply
                checkpoint = outcome.checkpoint
                switched = !!outcome.upgraded
                if (msg.op === 'poll' && prior === room.rev && !pulse) {
                  // A short read must not extend a disconnected seat's persisted lifetime.
                  if (lastSeen !== undefined && 'room' in reply)
                    room.seats[reply.room.you].seenAt = lastSeen
                  changes.remember(room, updated)
                  if (client === 'frontiers') {
                    const idle = changes.check(msg, now)
                    if (idle) return idle
                  }
                  return reply
                }
              }
              if (room.host === -1) remove.run(room.code)
              else if (checkpoint) {
                db.exec('BEGIN IMMEDIATE')
                try {
                  // An older edition upgrade may already own the original
                  // checkpoint. Keep both snapshots on a later map expansion.
                  const snapshotId = booked.get(room.code) ? room.code + '.' + room.rev + '.' + now : room.code
                  backup.run(snapshotId, checkpoint, now)
                  save.run(room.code, JSON.stringify(room), now)
                  db.exec('COMMIT')
                } catch (e) {
                  db.exec('ROLLBACK')
                  throw e
                }
              } else save.run(room.code, JSON.stringify(room), now)
              changes.remember(room, now)
              if (switched) return { edition: version(room) }
              if (client === 'frontiers' && msg.op === 'poll' && 'room' in reply && !reply.expired) {
                const idle = changes.check(msg, now)
                if (idle) return idle
              }
              if (basis && 'room' in reply && !reply.expired && !reply.key && !reply.transfer) {
                const previous = basis()
                if (previous.rev === msg.rev) return { packet: pack(previous, reply.room, false, true) }
              }
              return reply
            },
            catch: (e) =>
              e instanceof ApiError
                ? e
                : e instanceof RuleError
                  ? new ApiError({ status: 400, message: e.message })
                  : new ApiError({ status: 500, message: 'The server could not save this move.' }),
          }),
        ),
    }
  }),
)
function accepts(req: IncomingMessage, codec: string) {
  return (req.headers['accept-encoding'] || '').split(',').some((part) => {
    const [name, ...args] = part.toLowerCase().trim().split(';')
    return name.trim() === codec && !args.some((a) => /^\s*q\s*=\s*0(?:\.0*)?\s*$/.test(a))
  })
}
const assets = await clientAssets(root, host)
const buckets = new Map<string, { time: number; count: number }>()
function allowed(req: IncomingMessage, group: 'create' | 'join' | 'play') {
  const now = Date.now()
  if (buckets.size > 2048) for (const [id, b] of buckets) if (now - b.time > 60000) buckets.delete(id)
  const key = String(req.headers['cf-connecting-ip'] || req.socket.remoteAddress) + '/' + group
  let b = buckets.get(key)
  if (!b || now - b.time > 60000) {
    b = { time: now, count: 0 }
    buckets.set(key, b)
  }
  // A classroom can join through a single connection without consuming the create quota.
  return ++b.count <= ({ create: 30, join: 120, play: 2400 })[group]
}
const read = (req: IncomingMessage) =>
  Effect.tryPromise({
    try: async () => {
      const parts: Buffer[] = []
      let n = 0
      for await (const data of req) {
        n += data.length
        if (n > 4096) throw Error()
        parts.push(data)
      }
      const msg = JSON.parse(Buffer.concat(parts).toString())
      if (!msg || typeof msg.op !== 'string') throw Error()
      return msg as Message
    },
    catch: () => new ApiError({ status: 400, message: 'Invalid request.' }),
  })
const serve = (req: IncomingMessage, res: ServerResponse, slots: Effect.Semaphore) =>
  Effect.gen(function* () {
    const path = req.url?.split('?')[0] || '/'
    res.setHeader('X-Robots-Tag', 'noindex, nofollow')
    res.setHeader('X-Content-Type-Options', 'nosniff')
    res.setHeader('Referrer-Policy', 'no-referrer')
    res.setHeader(
      'Content-Security-Policy',
      "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; frame-ancestors 'none'; object-src 'none'; base-uri 'none'" +
        (path === '/sandbox.html' ? "; worker-src 'self' blob:" : ''),
    )
    res.setHeader('Cache-Control', 'no-store')
    if (path === '/api' && req.method === 'POST') {
      if (!req.headers['content-type']?.startsWith('application/json'))
        return yield* Effect.fail(new ApiError({ status: 415, message: 'Send JSON.' }))
      const msg = yield* slots.withPermits(1)(read(req))
      if (!allowed(req, msg.op === 'joinExpansion' ? 'join' : msg.op === 'create' || msg.op === 'join' ? msg.op : 'play'))
        return yield* Effect.fail(
          new ApiError({ status: 429, message: 'Too many requests. Wait a minute.' }),
        )
      const sessions = yield* Sessions
      let response = yield* sessions.execute(msg)
      if ('idle' in response && msg.op === 'poll' && msg.wait === true) {
        // No database transaction, writer lock, or request reader is held here.
        const basis = msg.compact === 1 && msg.client === 'frontiers'
          ? changes.basis(response, Date.now()) : undefined
        yield* changes.wait(response)
        response = yield* sessions.execute(msg)
        if (basis && 'room' in response && !response.expired && !response.key && !response.transfer)
          response = { packet: pack(basis(), response.room, false, true) }
      }
      if ('idle' in response) {
        res.writeHead(204)
        res.end()
        return
      }
      const payload = JSON.stringify('packet' in response ? response.packet : response)
      const compress =
        payload.length >= 1024 &&
        ('packet' in response || ('room' in response && !response.key && !response.transfer)) &&
        accepts(req, 'gzip')
      const output = compress ? gzipSync(payload, { level: 1 }) : Buffer.from(payload)
      res.writeHead(200, {
        'Content-Type': 'application/json',
        'Content-Length': output.length,
        Vary: 'Accept-Encoding',
        ...(compress ? { 'Content-Encoding': 'gzip' } : {}),
      })
      res.end(output)
      return
    }
    const requested = new URLSearchParams(req.url?.split('?')[1]).get('edition')
    const edition = requested === 'classic' || requested === 'frontiers' ? requested : released()
    const file = assets.get(
      path === '/' || path === '/index.html'
        ? edition === 'classic'
          ? '/classic.html'
          : '/index.html'
        : path,
    )
    if (file && (req.method === 'GET' || req.method === 'HEAD')) {
      const encoding =
        file.br && accepts(req, 'br') ? 'br' : file.gzip && accepts(req, 'gzip') ? 'gzip' : undefined
      const output = encoding ? file[encoding]! : file.body
      res.writeHead(200, {
        'Content-Type': file.type,
        ...((path === '/' || path === '/index.html') ? { 'X-Crownshoal-Version': assets.version } : {}),
        'Content-Length': output.length,
        Vary: 'Accept-Encoding',
        ...(encoding ? { 'Content-Encoding': encoding } : {}),
        'Cache-Control': path.startsWith('/assets/') ? 'public, max-age=31536000, immutable' : 'no-store',
      })
      res.end(req.method === 'GET' ? output : undefined)
    } else {
      res.writeHead(404)
      res.end('Not found')
    }
  }).pipe(
    Effect.catchTag('ApiError', (e) =>
      Effect.sync(() => {
        res.writeHead(e.status, { 'Content-Type': 'application/json' })
        res.end(JSON.stringify({ error: e.message }))
      }),
    ),
  )
const app = Effect.gen(function* () {
  const sessions = yield* Sessions
  const slots = yield* Effect.makeSemaphore(32)
  const server = createServer({ requestTimeout: 10000, headersTimeout: 10000 }, (req, res) => {
    const abort = new AbortController()
    res.on('close', () => {
      if (!res.writableEnded) abort.abort()
    })
    const task = serve(req, res, slots).pipe(
      Effect.provideService(Sessions, sessions),
      Effect.timeout('12 seconds'),
    )
    Effect.runPromise(task, { signal: abort.signal }).catch(() => {
      if (!res.writableEnded) res.destroy()
    })
  })
  // A socket is a read-only notification channel. The authenticated HTTP path
  // is still the single writer and remains the fallback if upgrades are blocked.
  const streams = new WebSocketServer({
    noServer: true,
    maxPayload: 512,
    perMessageDeflate: {
      clientNoContextTakeover: true,
      serverNoContextTakeover: true,
      zlibDeflateOptions: { level: 1 },
      threshold: 1024,
    },
  })
  server.on('upgrade', (req, socket, head) => {
    let origin: URL
    try {
      origin = new URL(req.headers.origin || '')
    } catch {
      return socket.destroy()
    }
    if (
      req.url !== '/updates' ||
      !['https:', 'http:'].includes(origin.protocol) ||
      origin.host.toLowerCase() !== req.headers.host?.toLowerCase() ||
      streams.clients.size >= 160 ||
      !allowed(req, 'play')
    )
      return socket.destroy()
    streams.handleUpgrade(req, socket, head, (ws) => {
      const controller = new AbortController()
      const limit = setTimeout(() => ws.terminate(), 4000)
      ws.once('error', () => ws.terminate())
      ws.once('close', () => {
        clearTimeout(limit)
        controller.abort()
      })
      ws.once('message', (bytes, binary) => {
        clearTimeout(limit)
        let input
        try {
          input = JSON.parse(bytes.toString())
        } catch {
          return ws.terminate()
        }
        if (
          binary ||
          typeof input?.code !== 'string' ||
          !/^[A-Z2-9]{6}$/.test(input.code) ||
          typeof input.key !== 'string' ||
          !/^[a-f0-9]{48}$/.test(input.key) ||
          typeof input.sync !== 'string' ||
          input.sync.length > 64
        )
          return ws.terminate()
        ws.once('message', () => ws.terminate())
        const sub: Message = {
          client: 'frontiers',
          op: 'poll',
          key: input.key,
          code: input.code,
          sync: input.sync,
        }
        const pump = Effect.gen(function* () {
          let previous: View | undefined
          let last = 0
          while (ws.readyState === WebSocket.OPEN && ws.bufferedAmount < 512 * 1024) {
            const result = yield* sessions.execute(sub)
            if ('idle' in result) {
              if (Date.now() - last >= 4900) {
                ws.send('{}')
                last = Date.now()
              }
              yield* changes.wait(result)
              continue
            }
            if (!('room' in result) || !result.room.sync) break
            // Only a projection for this authenticated seat may leave the process.
            // Auth keys and transfer links are never sent on the stream.
            sub.sync = result.room.sync
            const message = pack(previous, result.room, result.expired, input.compact === 1)
            const payload = JSON.stringify(message)
            ws.send(payload, { compress: payload.length > 12000 })
            previous = result.room
            last = Date.now()
          }
        })
        Effect.runPromise(pump, { signal: controller.signal }).then(
          () => ws.close(),
          () => ws.terminate(),
        )
      })
    })
  })
  yield* Effect.acquireRelease(
    Effect.sync(() =>
      server.listen(port, host, () => console.log('Crownshoal ready at http://' + host + ':' + port)),
    ),
    (s) =>
      Effect.sync(() => {
        for (const ws of streams.clients) ws.terminate()
        streams.close()
        s.close()
        s.closeAllConnections()
      }),
  )
  return yield* Effect.never
}).pipe(Effect.scoped, Effect.provide(storage))
const controller = new AbortController()
for (const signal of ['SIGINT', 'SIGTERM']) process.once(signal, () => controller.abort())
Effect.runPromise(app, { signal: controller.signal }).catch((err) => {
  if (!controller.signal.aborted) {
    console.error(err)
    process.exitCode = 1
  }
})
