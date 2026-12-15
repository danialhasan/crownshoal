import {buttons, modes, validBatch, type Counts, type PathMode} from './app/src/pathSchema.ts'

// One named object per mode. It receives only a validated, sorted histogram.
// Store one bounded pool per UTC day. No raw events, batch records or visitor keys.
const day=86_400_000
const windowDays=14
const limit=1500
const minimum=5
type Row={bucket:number,totals:string,batches:number}
export function initPaths(sql:SqlStorage) {
  sql.exec('CREATE TABLE IF NOT EXISTS path_totals (bucket INTEGER PRIMARY KEY, batches INTEGER NOT NULL, totals TEXT NOT NULL)')
}
export function addPaths(sql:SqlStorage,counts:Counts) {
  const bucket=Math.floor(Date.now()/day)
  const row=sql.exec<Row>('SELECT * FROM path_totals WHERE bucket=?',bucket).toArray()[0]
  if(row && row.batches>=2000)return false
  const totals:Record<string,number>=row?JSON.parse(row.totals):{}
  let used=Object.keys(totals).length
  for(const [key,n] of counts) {
    // At capacity retain action totals while dropping the uncommon context.
    const k=used>=limit && !Object.hasOwn(totals,key)?key.split('/').at(-1)!:key
    if(!Object.hasOwn(totals,k))used++
    totals[k]=(totals[k]??0)+n
  }
  sql.exec('INSERT OR REPLACE INTO path_totals(bucket,batches,totals) VALUES(?,?,?)',
    bucket,(row?.batches??0)+1,JSON.stringify(totals))
  return true
}
export function expirePaths(sql:SqlStorage) {
  sql.exec('DELETE FROM path_totals WHERE bucket<=?',Math.floor(Date.now()/day)-windowDays)
  const first=sql.exec<{bucket:number}>('SELECT bucket FROM path_totals ORDER BY bucket LIMIT 1').toArray()[0]
  return first ? (first.bucket+windowDays)*day : null
}
export function pathSummary(sql:SqlStorage) {
  const byKey=new Map<string,number>()
  // Each button contributes exactly once at each available path length.
  const rows=sql.exec<Row>('SELECT totals FROM path_totals WHERE bucket>?',Math.floor(Date.now()/day)-windowDays)
  for(const row of rows) {
    for(const [key,n] of Object.entries(JSON.parse(row.totals) as Record<string,number>)){
      const tokens=key.split('/')
      if(tokens.some(t=>!buttons.has(t)))continue
      while(tokens.length){
        const suffix=tokens.join('/')
        byKey.set(suffix,(byKey.get(suffix)??0)+n)
        tokens.shift()
      }
    }
  }
  const totals:Counts=[...byKey].filter(([,n])=>n>=minimum).sort(([a,x],[b,y])=>y-x||a.localeCompare(b))
  return totals
}
const headers={'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'}
const status=(code:number)=>new Response(null,{status:code,headers})
// Each deployment must opt in to signed reporting with its own public verifier.
// An unconfigured copy still aggregates local counts, but never serves reports.
const verifier: string = ''
function decode(s:string){return Uint8Array.from(atob(s),c=>c.charCodeAt(0))}
async function allowed(req:Request,url:URL) {
  if(!verifier)return false
  const time=req.headers.get('X-Report-Time')??'', sig=req.headers.get('X-Report-Signature')??''
  if(!/^\d{13}$/.test(time)||Math.abs(Date.now()-Number(time))>30000||!/^[a-zA-Z0-9+/]{86}==$/.test(sig))return false
  const key=await crypto.subtle.importKey('spki',decode(verifier),{name:'ECDSA',namedCurve:'P-256'},false,['verify'])
  return crypto.subtle.verify({name:'ECDSA',hash:'SHA-256'},key,decode(sig),
    new TextEncoder().encode('Crownshoal counts v1\n'+url.origin+'/paths/report\n'+time))
}
export async function pathRequest(req:Request,env:Env,url:URL,read:(r:Request,max:number)=>Promise<unknown>){
  if(req.method!=='POST'||url.search)return status(405)
  const store=(mode:PathMode)=>env.FEEDBACK.getByName('paths-v1-'+mode)
  if(url.pathname==='/paths/report'){
    if(!await allowed(req,url))return status(403)
    const report=await Promise.all(modes.map(async mode=>[mode,await store(mode).counts()]))
    return Response.json({windowDays,minimum,modes:Object.fromEntries(report)},{headers})
  }
  const site=req.headers.get('Sec-Fetch-Site')
  if(req.headers.get('Origin')!==url.origin||(site&&site!=='same-origin')||req.headers.get('Sec-GPC')==='1'||req.headers.get('DNT')==='1')return status(403)
  if(req.headers.get('Content-Type')?.split(';')[0].trim().toLowerCase()!=='application/json')return status(415)
  const input=await read(req,6100).catch(()=>null)
  if(!validBatch(input))return status(400)
  if(!(await env.PATHS.limit({key:input.mode})).success)return status(429)
  return status(await store(input.mode).collect(input.counts)?204:429)
}
