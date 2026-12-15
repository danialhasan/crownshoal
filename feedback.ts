import { initPaths,addPaths,pathSummary,expirePaths } from './paths.ts'
import type { Counts } from './app/src/pathSchema.ts'
import { DurableObject } from 'cloudflare:workers'
import { Schema as S } from 'effect'
import { error } from './room.ts'

// No room code, name, account, game state, referrer or IP is copied to the inbox.
const report = S.Struct({
  id: S.String.pipe(S.pattern(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/)),
  screen: S.Literal('home','setup','lobby','match','results','sandbox','starwake','notes'),
  category: S.Literal('bug','idea','balance','other'),
  message: S.String.pipe(S.minLength(1),S.maxLength(1200)),
  version: S.String.pipe(S.pattern(/^\d{1,3}\.\d{1,3}\.\d{1,3}$/))
})
type Report = typeof report.Type
const valid = S.is(report,{onExcessProperty:'error'})
const privateText = /(?:[a-z0-9.+_-]+@[a-z0-9.-]+|(?:https?:|www\.|discord\.gg\/|\.workers\.dev\b)|\b[0-9a-f]{32,}\b|\b[0-9]{15,}\b|(?:token|password|private key|authorization|api[_ -]?key|transfer|secret)\s*[:=]|#[a-z2-9]{6}\b|[\x00-\x08\x0b-\x1f\x7f\u200b-\u200f\u202a-\u202e\u2066-\u2069]|\b(?:sk-|ghp_|github_pat_|xox[baprs]-)|[a-z0-9_-]{20,}\.[a-z0-9_-]{5,}\.[a-z0-9_-]{15,})/i
export function feedbackPayload(input:unknown):Report|Response {
  if(!valid(input)||!input.message.trim()||input.message!==input.message.trim())return error(400,'Check the feedback fields.')
  const normalized=input.message.normalize('NFKC')
  const markedCode=/\b(?:room(?:\s+code)?|code|lobby|invite)\s*(?:[=:>#-]|\bis\b)?\s+[a-hj-np-z2-9]{6}\b|\b(?:room|code|lobby|invite)\s*[=:#-]\s*[a-hj-np-z2-9]{6}\b/i
  const mixedCode=/\b(?=[a-z]*[2-9])[a-hj-np-z2-9]{6}\b/i
  if(privateText.test(normalized)||markedCode.test(normalized)||mixedCode.test(normalized)||/\b[A-Z2-9]{6}\b/.test(normalized))
    return error(422,'Remove private details, room codes and links.')
  return input
}

const day=86400000, retention=30*day
const headers={'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'}
type Stored={screen:string,category:string,message:string,version:string}
const accepted=(id:string,status:number)=>Response.json({ok:true,receipt:id.slice(0,8)},{status,headers})

// This separate SQLite namespace is accessible to the operator through Data Studio.
// It has no player read operation and never opens a match or broadcasts a message.
export class CrownshoalFeedback extends DurableObject<Env> {
  private sql:SqlStorage
  constructor(ctx:DurableObjectState,env:Env){
    super(ctx,env)
    this.sql=ctx.storage.sql
    this.sql.exec('CREATE TABLE IF NOT EXISTS feedback (id TEXT PRIMARY KEY, received_ms INTEGER NOT NULL, screen TEXT NOT NULL, category TEXT NOT NULL, message TEXT NOT NULL, version TEXT NOT NULL)')
    this.sql.exec('CREATE INDEX IF NOT EXISTS received ON feedback(received_ms)')
    this.sql.exec('CREATE TABLE IF NOT EXISTS daily_limit (singleton INTEGER PRIMARY KEY, day INTEGER NOT NULL, reports INTEGER NOT NULL)')
  }
  // Separate named objects in the same namespace. No input can select the inbox.
  async collect(batch:Counts) {
    initPaths(this.sql)
    const ok=this.ctx.storage.transactionSync(()=>addPaths(this.sql,batch))
    if (await this.ctx.storage.getAlarm()===null) {
      const next=expirePaths(this.sql)
      if(next!==null)await this.ctx.storage.setAlarm(next)
    }
    return ok
  }
  async counts(){
    initPaths(this.sql)
    return pathSummary(this.sql)
  }
  async fetch(r:Request) {
    if(r.method!=='POST'||r.url!=='https://feedback.internal/submit')return error(404,'Unavailable.')
    const data=feedbackPayload(await r.json())
    if(data instanceof Response)return data
    const {id,screen,category,message,version}=data
    const now=Date.now(), today=Math.floor(now/day)
    // Synchronous queries run together. A timeout and retry cannot add a second report.
    const result=this.ctx.storage.transactionSync(()=>{
      const prior=this.sql.exec<Stored>('SELECT screen,category,message,version FROM feedback WHERE id=?',id).toArray()[0]
      if(prior)return prior.category===category&&prior.screen===screen&&prior.message===message&&prior.version===version?200:409
      const used=this.sql.exec<{reports:number}>('SELECT reports FROM daily_limit WHERE singleton=1 AND day=?',today).toArray()[0]?.reports??0
      if(used>=400)return 429
      this.sql.exec('INSERT INTO feedback (id,received_ms,screen,category,message,version) VALUES (?,?,?,?,?,?)',id,now,screen,category,message,version)
      this.sql.exec('INSERT OR REPLACE INTO daily_limit (singleton,day,reports) VALUES (1,?,?)',today,used+1)
      return 201
    })
    if(result===409)return error(409,'Please edit and send again.')
    if(result===429)return error(429,'Feedback is busy. Try again later.')
    if(await this.ctx.storage.getAlarm()===null)await this.scheduleExpiry()
    return accepted(id,result)
  }
  private async scheduleExpiry(){
    const oldest=this.sql.exec<{first:number}>('SELECT received_ms AS first FROM feedback ORDER BY received_ms LIMIT 1').toArray()[0]
    if(oldest)await this.ctx.storage.setAlarm(oldest.first+retention)
  }
  async alarm(){
    if(this.sql.exec("SELECT 1 FROM sqlite_master WHERE type='table' AND name='path_totals'").toArray().length){
      const next=expirePaths(this.sql)
      if(next!==null)await this.ctx.storage.setAlarm(next)
      return
    }
    this.sql.exec('DELETE FROM feedback WHERE received_ms<=?',Date.now()-retention)
    await this.scheduleExpiry()
  }
}
