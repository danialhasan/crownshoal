import { DurableObject } from 'cloudflare:workers'
import { create, change, digest, view, type Room } from './app/server/rooms.ts'
import { copyState } from './app/src/draft.ts'
import { RuleError } from './app/src/rules.ts'
import { committedProjector, signature, project } from './app/src/view.ts'
import { pack, type Update } from './app/src/changes.ts'
import type { View, Message, Reply } from './app/src/protocol.ts'

export const codeFormat = /^[A-Z2-9]{6}$/
const ttl = 7 * 86400_000
const pulse = 12000
const headers = {'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'}
const json = (data:unknown,status=200) => Response.json(data,{status,headers})
export const error = (status:number,message:string) => json({error:message},status)
const notFound = () => error(404,'Room not found. Check the six characters.')
type Meta = { parts:number, updated:number, split?:true }
type Sections = { rest:string, tail:string }
type Snapshot = { room:Room, updated:number, parts:number, sections?:Sections, splitBytes?:number, views?:Map<number,View> }
type Attachment = { hash:string, sync:string, compact:boolean, at:number }
const partSize = 512 * 1024
const encoder=new TextEncoder()
const prefix=(seats:Room['seats'])=>'{"seats":'+JSON.stringify(seats)+','

// Keep one ordinary JSON document, readable by older Workers. Put the
// changing fields first. A heartbeat can reuse everything after the seats.
function sectionsFor(room:Room):Sections|undefined {
  const {seats,game,...rest}=room
  if (!game) return
  const {cells,...turn}=game
  const fields=JSON.stringify({...rest,game:turn})
  // Leave the room and its final game object open for the cells field.
  return {rest:fields.slice(1,-2)+',"cells":',tail:JSON.stringify(cells)+'}}'}
}
const seat = (r:Room,hash:string) => r.seats.find(s => !s.bot && s.digest===hash)
function untilChange(r:Room,now:number){
  const g = r.game
  if (g && g.winner===null) {
    const due = g.players[g.active].bot ? r.due : r.deadline
    if (due) return Math.max(0,due-now)
  }
  return Infinity
}

// Each public room code addresses one object. SQLite is authoritative after
// sleep or deployment. No socket key or private return link enters storage.
export class CrownshoalRoom extends DurableObject<Env> {
  private saved?:Snapshot
  private latest = new WeakMap<WebSocket,View>()
  private waiting = new Set<()=>void>()
  private read() {
    if (this.saved) return this.saved
    const kv=this.ctx.storage.kv
    const meta=kv.get<Meta>('live')
    if (!meta) return
    const decoder = new TextDecoder('utf-8',{fatal:true,ignoreBOM:false})
    let body='', head='', splitBytes=0
    for(let i=0;i<meta.parts;i++) {
      const bytes=kv.get<Uint8Array>('live/'+i)
      if (!bytes) throw Error('Incomplete room')
      const fragment=decoder.decode(bytes,{stream:i+1<meta.parts})
      if (i===0 && meta.split) head=fragment
      else {body+=fragment;splitBytes+=bytes.byteLength}
    }
    const room=JSON.parse(head+body) as Room
    const start=prefix(room.seats)
    const sections=head.startsWith(start) ? {rest:head.slice(start.length),tail:body} : undefined
    this.saved={room,updated:meta.updated,parts:meta.parts,sections,splitBytes:sections ? splitBytes : undefined}
    return this.saved
  }
  private write(key:string,text:string|Uint8Array,updated:number,split=false) {
    const kv=this.ctx.storage.kv
    const data=typeof text==='string' ? encoder.encode(text) : text
    const count=kv.get<Meta>(key)?.parts ?? 0
    const first=split ? 1 : 0
    const parts=first+Math.ceil(data.length/partSize)
    for(let i=first;i<parts;i++) {
      const offset=(i-first)*partSize
      kv.put(key+'/'+i,parts-first===1 ? data : data.slice(offset,offset+partSize))
    }
    for(let i=parts;i<count;i++) kv.delete(key+'/'+i)
    kv.put(key,{updated,parts,...(split ? {split:true} : {})})
    return parts
  }
  private save(room:Room,now:number,checkpoint?:string,reuse?:Sections) {
    const storage=this.ctx.storage
    const prior=this.saved
    const sections=reuse ?? sectionsFor(room)
    let splitBytes:number|undefined
    const parts=storage.transactionSync(()=>{
      if(checkpoint) this.write('beforeExpansion',checkpoint,now)
      if (!sections) return this.write('live',JSON.stringify(room),now)
      const text=prefix(room.seats)+sections.rest
      const together=()=>this.write('live',text+sections.tail,now)
      // A single value is always cheaper than two. The byte chunker also
      // handles full Unicode and long histories in the combined path.
      if (text.length+sections.tail.length<=partSize || text.length>partSize) return together()
      const head=encoder.encode(text)
      if (head.length>partSize) return together()
      const tail=prior?.splitBytes && prior.sections?.tail===sections.tail
        ? {length:prior.splitBytes,parts:prior.parts}
        : encoder.encode(sections.tail)
      const length=tail.length
      // Separate the board only when it fits the original part budget.
      if (head.length+length<=Math.ceil(length/partSize)*partSize) return together()
      splitBytes=length
      storage.kv.put('live/0',head)
      if (tail instanceof Uint8Array) return this.write('live',tail,now,true)
      storage.kv.put('live',{updated:now,parts:tail.parts,split:true})
      return tail.parts
    })
    this.saved={room,updated:now,parts,sections,splitBytes,
      views:prior?.room.game===room.game ? prior?.views : undefined}
    if(!prior) this.ctx.waitUntil(storage.setAlarm(now+ttl))
  }
  private touch(current:Snapshot, id:number, now:number) {
    const seats=current.room.seats.slice()
    seats[id]={...seats[id],seenAt:now}
    const next={...current.room,seats}
    // Refresh the seats and timestamp in one transaction.
    this.save(next,now,undefined,current.sections)
    return next
  }
  async alarm(){
    const last=this.read()
    if (last && last.updated+ttl>Date.now()) {
      await this.ctx.storage.setAlarm(last.updated+ttl)
      return
    }
    this.saved=undefined
    this.stop()
    await this.ctx.storage.deleteAll()
  }
  private stop(){
    for (const ws of this.ctx.getWebSockets()) this.close(ws)
    for (const wake of this.waiting) wake()
  }
  private close(ws:WebSocket) {
    this.latest.delete(ws)
    try {ws.close(1008,'Reconnect with your seat.')} catch { /* already closed */ }
  }
  private publish(room:Room,now:number,pinging?:WebSocket,expired=false,reply?:View,receipt?:string,
      prior=this.saved, render?:ReturnType<typeof committedProjector>) {
    const saved=this.saved!
    const views=saved.views??=new Map<number,View>()
    let echo:Update|undefined
    const next=untilChange(room,now)
    const pace=next<3800 ? {next} : {}
    for (const ws of this.ctx.getWebSockets()) {
      try {
        const info:Attachment|null=ws.deserializeAttachment()
        if (!info) continue
        const member=seat(room,info.hash)
        if (!member) { this.close(ws); continue }
        const sync=signature(room,member.id,now)
        if (sync===info.sync) {
          if (ws===pinging) ws.send(JSON.stringify(pace))
          continue
        }
        // Compute all fog, contents and deltas AFTER checking this seat, including
        // on transfers, roster renumbering and wake from WebSocket hibernation.
        const last=this.latest.get(ws)
        const old=last?.sync===info.sync && last.you===member.id ? last : undefined
        // Only carry forward an exact private view previously built by this
        // object from the immediately preceding snapshot. A client supplies
        // neither tiles nor cache keys. A cold socket always takes the full path.
        const trusted=prior?.room.seats[member.id]?.digest===info.hash ? prior?.views?.get(member.id) : undefined
        const projection=reply && reply.you===member.id && reply.sync===sync
          ? reply : (render??=committedProjector(room,prior?.views?.size ? prior.room.game : undefined,
            !!prior?.sections && prior.sections.tail===saved.sections?.tail))(member.id,now,trusted)
        const frame=pack(old,projection,expired,info.compact)
        // Only a matching, authenticated move that was saved above can
        // confirm a command. Other seats and full refreshes never carry it.
        const ack = receipt && projection===reply && frame.compact===1 ? receipt : undefined
        ws.send(JSON.stringify({...frame,...pace,ack}))
        this.latest.set(ws,projection)
        views.set(member.id,projection)
        ws.serializeAttachment({...info,sync})
        // The command response can reuse this exact seat's encoded changes
        // if the HTTP request also refers to this same earlier projection.
        if (projection===reply && frame.compact===1) echo=frame
      } catch { this.close(ws) }
    }
    return echo
  }

  // Use the existing delta protocol only for a verified base from this seat.
  // Transfers, rematches, stale clients and changes of map keep full replies.
  private basis(prior:Room,msg:Message,now:number) {
    if (msg.compact!==1 || !msg.sync || msg.rev!==prior.rev || !prior.game ||
        (msg.op!=='play' && !(msg.op==='poll' && msg.wait)) ||
        typeof msg.key!=='string' || msg.key.length!==48) return
    const member=seat(prior,digest(msg.key))
    if (!member || signature(prior,member.id,now)!==msg.sync) return
    return project(prior,member.id,now)
  }

  // No awaits between reading a committed revision and saving its successor.
  // A rejected command can only mutate the draft.
  private execute(msg:Message, now:number, pinging?:WebSocket):Reply|Update|Response|undefined {
    const current=this.read()
    if(msg.op==='create') {
      if(current) return error(409,'Room code taken.')
      const {room,key}=create(msg,msg.code!,now)
      const reply={room:view(room,key,now),key}
      this.save(room,now)
      return reply
    }
    if (!current || current.updated+ttl<=now || current.room.code!==msg.code || current.room.host===-1)
      return notFound()
    const prior=current.room
    // Check before even a read-only projection or transfer. An older tab
    // cannot render these pieces and should keep its seat or invitation.
    if (prior.settings.roster && msg.unitRules !== 1)
      return error(409,'Refresh this tab to play with the new units. Your invitation is still valid.')
    const reader=msg.op==='poll' && typeof msg.key==='string' && msg.key.length===48
      ? seat(prior,digest(msg.key)) : undefined
    if (reader && now-reader.seenAt<pulse && untilChange(prior,now)>0) {
      if (pinging) this.publish(prior,now,pinging)
      if (pinging || msg.sync===signature(prior,reader.id,now)) return undefined
      return {room:view(prior,msg.key!,now)}
    }
    const g=prior.game
    // A regular presence refresh may cross the away threshold, but it
    // cannot run a due turn, settle a vote or perform a legacy migration.
    if (reader && prior.seats[reader.id]===reader && !prior.expansion &&
        !prior.revokedExpansion?.includes(reader.digest) &&
        !(g && g.winner===null && ((prior.deadline && now>=prior.deadline) ||
          (g.players[g.active].bot && now>=prior.due))) &&
        !g?.units.some(u=>u.command!==undefined || u.leader!==undefined)) {
      const next=this.touch(current,reader.id,now)
      const sync=signature(next,reader.id,now)
      if (signature(prior,reader.id,now)!==sync) for(const wake of this.waiting) wake()
      this.publish(next,now,pinging)
      if (pinging || msg.sync===sync) return undefined
      return {room:project(next,reader.id,now)}
    }
    const room=copyState(prior)
    const mayExpand=room.expansion?.candidate && room.expansion.voters.every(id=>room.expansion!.yes.includes(id))
    const before=room.game
    // Reuse the authenticated sender's last board just like every
    // recipient's. The reply and the broadcast share one immutable
    // projection pass. Nothing is sent before the storage transaction.
    let sections:Sections|undefined, render:ReturnType<typeof committedProjector>|undefined
    const respond=(msg.op==='play' || msg.op==='poll') && prior.game && current.views?.size
      ? (next:Room,you:number,at:number) => {
          const previous=current.views?.get(you)
          if (!previous || prior.seats[you]?.digest!==next.seats[you]?.digest) return project(next,you,at)
          sections=sectionsFor(next)
          render=committedProjector(next,prior.game,!!sections && sections.tail===current.sections?.tail)
          return render(you,at,previous)
        }
      : undefined
    const result=change(room,msg,now,respond)
    const changed=room.rev!==prior.rev || signature(prior,0,now)!==signature(room,0,now)
    if(room.host===-1) {
      this.saved=undefined
      this.stop()
      this.ctx.waitUntil(this.ctx.storage.deleteAll())
      return result
    }
    const checkpoint=mayExpand && room.game!==before && room.settings.size==='vast'
      ? JSON.stringify({...prior,expansion:undefined,revokedExpansion:undefined}) : undefined
    if (changed || msg.op!=='poll' || !reader || now-reader.seenAt>=pulse) this.save(room,now,checkpoint,sections)
    if (changed) for(const wake of this.waiting) wake()
    const reply='room' in result ? result.room : undefined
    const receipt = msg.op==='play' && (msg.action?.type==='end' || msg.action?.type==='approvePlan') &&
      msg.rev===prior.rev && room.rev===prior.rev+1 && reply && !('expired' in result && result.expired) &&
      typeof msg.receipt==='string' && /^[0-9a-f]{32}$/.test(msg.receipt) ? msg.receipt : undefined
    const echo=this.publish(room,now,pinging,'expired' in result && result.expired,reply,receipt,current,render)
    if(msg.op==='poll' && 'room' in result && !result.expired && msg.sync && msg.sync===result.room.sync)
      return undefined
    if (!pinging && 'room' in result && msg.compact===1) {
      if (msg.op==='play' && msg.rev===prior.rev && echo?.from && echo.from===msg.sync)
        return {...echo,expired:result.expired}
      const base=this.basis(prior,msg,now)
      if (base) return pack(base,result.room,result.expired,true)
    }
    return result
  }

  private wait(ms:number) {
    return new Promise<void>((resolve)=>{
      const wake=()=>{this.waiting.delete(wake);clearTimeout(timer);resolve()}
      const timer=setTimeout(wake,ms)
      this.waiting.add(wake)
    })
  }
  async fetch(req:Request):Promise<Response>{
    try {
      if (req.headers.get('Upgrade')?.toLowerCase()==='websocket') {
        const snapshot=this.read()
        if(!snapshot || Date.now()>=snapshot.updated+ttl) return notFound()
        if(this.ctx.getWebSockets().length>=160) return error(429,'Too many active connections.')
        const [client,server]=Object.values(new WebSocketPair())
        this.ctx.acceptWebSocket(server)
        setTimeout(()=>{if (!server.deserializeAttachment()) this.close(server)},5500)
        return new Response(null,{status:101,webSocket:client})
      }
      const msg=await req.json<Message>()
      const now=Date.now()
      let result=this.execute(msg,now)
      if (!result && msg.op==='poll' && msg.wait && this.saved) {
        if(this.waiting.size>=96) return error(429,'Too many active reads.')
        // Retain just this authenticated projection across the wait. A
        // concurrently committed move may replace the entire live room.
        const base=this.basis(this.saved.room,msg,now)
        await this.wait(Math.max(30,Math.min(4400,untilChange(this.saved.room,Date.now()))))
        result=this.execute(msg,Date.now())
        if (base && result && !(result instanceof Response) && 'room' in result && !('from' in result))
          result=pack(base,result.room,result.expired,true)
      }
      if(result instanceof Response) return result
      return result ? json(result) : new Response(null,{status:204,headers})
    } catch(e) {
      if(e instanceof RuleError) return error(400,e.message)
      return error(500,'The room could not save this move. Reopen the room to check the board.')
    }
  }

  webSocketMessage(ws:WebSocket,bytes:string|ArrayBuffer) {
    try {
      if(typeof bytes!=='string' || bytes.length>512) return this.close(ws)
      const input=JSON.parse(bytes)
      if(typeof input?.key!=='string' || !/^[0-9a-f]{48}$/.test(input.key) ||
        typeof input.code!=='string' || !codeFormat.test(input.code) ||
        typeof input.sync!=='string' || input.sync.length>64) return this.close(ws)
      const now=Date.now()
      const hash=digest(input.key)
      const old:Attachment|null=ws.deserializeAttachment()
      const live=this.read()
      if (!live || live.room.code!==input.code || !seat(live.room,hash) ||
        (old && (old.hash!==hash || now-old.at<12))) return this.close(ws)
      ws.serializeAttachment({hash,at:now,sync:old?.sync??input.sync,compact:input.compact===1})
      const result=this.execute({op:'poll',code:input.code,key:input.key,sync:input.sync,unitRules:input.unitRules},now,ws)
      if (result instanceof Response) return this.close(ws)
      // New tabs keep the exact view with which they first subscribed.
      // Never trust a client-supplied board. Recreate it from this seat when
      // the revision and presence still match. Older tabs and hibernated
      // sockets without a matching base get a complete frame as before.
      if (!old && input.baseline===1 && input.compact===1 && !this.latest.has(ws)) {
        const current=this.saved?.room
        const member=current && seat(current,hash)
        if (current?.game && member && signature(current,member.id,now)===input.sync) {
          const projection=committedProjector(current)(member.id,now)
          this.latest.set(ws,projection)
          const views=this.saved!.views??=new Map<number,View>()
          views.set(member.id,projection)
        }
      }
    } catch { this.close(ws) }
  }
  webSocketClose(ws:WebSocket) { this.latest.delete(ws) }
  webSocketError(ws:WebSocket) { this.close(ws) }
}
