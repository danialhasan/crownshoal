import { pathRequest } from './paths.ts'
import { Effect } from 'effect'
import { makeCode } from './app/server/rooms.ts'
import type { Message } from './app/src/protocol.ts'
import { error, codeFormat } from './room.ts'
import { feedbackPayload } from './feedback.ts'
export { CrownshoalFeedback } from './feedback.ts'
export { CrownshoalRoom } from './room.ts'

// Only the six-character, public room code is used for routing. Seat and
// transfer keys travel in protected message bodies, never in URLs.
async function readJson(req:Request, limit:number) {
  const reader = req.body?.getReader()
  if (!reader || Number(req.headers.get('Content-Length')) > limit) throw Error()
  const bytes = new Uint8Array(limit)
  let size = 0
  try {
    for (;;) {
      const {done, value} = await reader.read()
      if (done) break
      if (size + value.length > bytes.length) {
        await reader.cancel()
        throw Error()
      }
      bytes.set(value, size)
      size += value.length
    }
  } finally { reader.releaseLock() }
  return JSON.parse(new TextDecoder('utf-8',{fatal:true,ignoreBOM:false}).decode(bytes.subarray(0,size)))
}
async function message(req: Request): Promise<Message & {client?:string}> {
  const msg=await readJson(req,4096)
  if (!msg || typeof msg.op !== 'string') throw Error()
  return msg
}

async function route(req:Request, env:Env): Promise<Response> {
  const url = new URL(req.url)
  if(url.pathname==='/paths'||url.pathname==='/paths/report')return pathRequest(req,env,url,readJson)
  if (url.pathname === '/feedback') {
    if(req.method!=='POST')return error(405,'Use POST.')
    const site=req.headers.get('Sec-Fetch-Site')
    if(url.search||req.headers.get('Origin')!==url.origin||(site&&site!=='same-origin'))return error(403,'Open the game in its own tab.')
    if(req.headers.get('Content-Type')?.split(';')[0].trim().toLowerCase()!=='application/json')return error(415,'Send JSON.')
    if(!(await env.REPORTS.limit({key:req.headers.get('CF-Connecting-IP')??'local'})).success)return error(429,'Try again later.')
    const data=feedbackPayload(await readJson(req,5400).catch(()=>undefined))
    if(data instanceof Response)return data
    return env.FEEDBACK.getByName('inbox').fetch('https://feedback.internal/submit',{method:'POST',body:JSON.stringify(data)})
  }
  if (url.pathname !== '/api' && url.pathname !== '/updates') {
    if (req.method !== 'GET' && req.method !== 'HEAD') return error(405,'Use GET.')
    if (url.pathname === '/') url.pathname = '/index.html'
    return env.SITE.fetch(new Request(url,req))
  }
  const origin = req.headers.get('Origin')
  if (origin && origin !== url.origin) return error(403,'Open the game in its own tab.')
  const ip = req.headers.get('CF-Connecting-IP') ?? 'local'
  const busy = () => error(429,'Too many requests. Wait a minute.')
  if (url.pathname === '/updates') {
    const code = url.searchParams.get('room')
    if (!code || !codeFormat.test(code) || req.method !== 'GET' || origin !== url.origin ||
      req.headers.get('Upgrade')?.toLowerCase() !== 'websocket') return error(400,'Invalid subscription.')
    if (!(await env.PLAY.limit({key:ip})).success) return busy()
    return env.MATCHES.getByName(code).fetch(req)
  }
  if (req.method !== 'POST') return error(405,'Use POST.')
  if (req.headers.get('Content-Type')?.split(';')[0].trim().toLowerCase() !== 'application/json')
    return error(415,'Send JSON.')
  const msg = await message(req).catch(()=>undefined)
  if (!msg) return error(400,'Invalid request.')
  if (msg.client !== 'frontiers') return error(409,'Refresh this tab for the current version.')
  const creating = msg.op === 'create'
  const limiter = creating ? env.CREATES : msg.op === 'join' || msg.op === 'joinExpansion' ? env.JOINS : env.PLAY
  if (!(await limiter.limit({key:ip})).success) return busy()
  for (let n=0; n<4; n++) {
    const code = creating ? makeCode() : msg.code
    if (typeof code !== 'string' || !codeFormat.test(code)) return error(404,'Room not found. Check the six characters.')
    const reply = await env.MATCHES.getByName(code).fetch('https://room.internal/api',{
      method:'POST',body:JSON.stringify({...msg,code})})
    if (!creating || reply.status !== 409) return reply
    await reply.body?.cancel()
  }
  return error(503,'No room is available. Try again.')
}

export default {
  fetch(req,env) {
    // Changing a move twice would be unsafe. The client alone retries reads.
    return Effect.runPromise(Effect.tryPromise(() => route(req,env)).pipe(
      Effect.catchAll(() => Effect.succeed(error(503,new URL(req.url).pathname==='/feedback'?'Feedback is unavailable. Retry later.':'The room is reconnecting. Refresh the board.')))
    ))
  }
} satisfies ExportedHandler<Env>
