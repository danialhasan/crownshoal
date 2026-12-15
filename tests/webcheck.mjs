import '../app/tools/silent-test.cjs'
import {chromium,webkit} from '../app/node_modules/playwright/index.mjs'
import {createHash} from 'node:crypto'
import {mkdirSync} from 'node:fs'
import A from 'node:assert/strict'
const origin=process.argv[2]
const local=new URL(origin).hostname==='127.0.0.1'
if(!local)A.match(origin,/^https:\/\/crownshoal[.][a-z0-9-]+[.]workers[.]dev\/$/)
const dir='proof/sandbox'
mkdirSync(dir,{recursive:true,mode:0o700})
const hash=t=>createHash('sha256').update(t).digest('hex')
const runs=[[chromium,1512,834],[webkit,390,844]]
for(const [engine,width,height] of runs){
 if(process.env.ONLY&&width!=process.env.ONLY)continue
 const br=await engine.launch(engine===chromium?(process.env.CHROME_PATH?{executablePath:process.env.CHROME_PATH}:{channel:'chrome'}):{})
 const touch=width<900
 const ctx=await br.newContext({viewport:{width,height},isMobile:touch,hasTouch:touch,reducedMotion:'reduce',serviceWorkers:'block'})
 const p=await ctx.newPage()
 const err=[],bad=[],csp=[]
 const btn=a=>p.locator('[data-do="'+a+'"]:visible').last()
 const f=p.frameLocator('#wake-view'), a=n=>f.locator('[data-a="'+n+'"]:visible').first()
 const hit=async l=>touch?l.tap():l.click()
 const wait=ms=>p.waitForTimeout(ms)
 const shot=n=>p.screenshot({path:dir+'/'+width+'-'+n+'.png'})
 p.on('pageerror',e=>err.push(e.message.slice(0,110)))
 p.on('console',m=>{if(m.type()==='error'&&/blocked|content security|violat/i.test(m.text()))csp.push(m.text().slice(0,132))})
 await ctx.route('**/*',r=>{
   const q=r.request(),u=new URL(q.url())
   // WebKit can route reads of in-memory object URLs through its XHR hook.
   // Only a same-origin, read-only blob may bypass the HTTP origin check.
   if(u.protocol==='blob:'&&u.origin===new URL(origin).origin&&q.method()==='GET'&&q.resourceType()==='xhr'&&!q.postData()&&!u.search)return r.continue()
   if(!q.url().startsWith(origin)||!['GET','HEAD'].includes(q.method())||q.postData()||u.search&&u.search!=='?solo'||u.pathname.startsWith('/api/')){bad.push(q.method()+' '+q.resourceType());return r.abort()}
   return r.continue()
 })
 p.setDefaultTimeout(local?6500:16000)
 let step='load'
 try{
  await p.addInitScript(()=>{if(top===window){localStorage.setItem('cs-local-sound','off');localStorage.setItem('crownshoal.starwake.v1','unrelated test slot')}})
  await p.goto(origin+'sandbox.html?solo')
  await p.locator('#setup #opponents').selectOption('1')
  await p.locator('#setup #era').selectOption('ready')
  await hit(p.locator('#setup [type=submit]'))
  await p.locator('#actionbar [data-do=starwake]').waitFor({timeout:30000})
  await p.locator('#saving').waitFor({state:'detached'})
  await btn('starwake').waitFor()
  const code=new URL(p.url()).hash.slice(1)
  A.match(code,/^[A-Z2-9]{6}$/)
  const slot='crownshoal.starwake.continuation.v1.'+code
  const path=p.url()
  const read=()=>p.evaluate(()=>new Promise((ok,no)=>{
   const req=indexedDB.open('crownshoal-local',1)
   req.onsuccess=()=>{const db=req.result,x=db.transaction('games').objectStore('games').get(location.hash.slice(1))
    x.onsuccess=()=>{ok(JSON.stringify(x.result));db.close()};x.onerror=no}
   req.onerror=no
  }))
  const same=async()=>hash(await read())
  const initial=await read()
  const original=hash(initial),save=JSON.parse(initial),g=save.game
  A.equal(g.settings.roster,true);A.equal(g.settings.era,'ready');A.equal(g.units.filter(u=>u.p===save.host).length,9)
  const check=async()=>{A.equal(p.url(),path);A.equal(await same(),original,'original game changed');A.equal(await p.evaluate(()=>localStorage.getItem('crownshoal.starwake.v1')),'unrelated test slot')}
  await p.evaluate(()=>document.fonts.ready);await wait(190)
  await shot('original')
  const boxes=await p.locator('#actionbar button:visible').evaluateAll(ns=>ns.map(n=>{const r=n.getBoundingClientRect();return [r.left,r.right,n.dataset.do,n.contains(document.elementFromPoint(r.left+r.width/2,r.top+r.height/2))]}))
  A.ok(boxes.every(([x,y,_,visible],i)=>x>=0&&y<=width+.5&&visible&&(!i||x>=boxes[i-1][1]-.5)),JSON.stringify(boxes))
  step='expand'
  await hit(btn('starwake'));await btn('sailAway').waitFor();await shot('choice')
  await hit(btn('sailAway'));await a('end').waitFor();await wait(300)
  A.equal(await p.locator('#wake-view').count(),1)
  A.ok(await p.locator('#shade').evaluate(el=>el.inert))
  await shot('expanded')
  const exported=await f.locator('body').evaluate(()=>window.STARWAKE_MISSION)
  A.equal(exported.units.length,g.units.length)
  A.equal(exported.cities.length,g.cells.filter(x=>x.city).length)
  const store=()=>p.evaluate(k=>JSON.parse(localStorage.getItem(k)),slot)
  const record=async()=>{await hit(a('menu'));await hit(a('save'));await wait(120);return store()}
  step='copy save'
  A.equal(await store(),null)
  const copy=await record()
  A.equal(copy.turn,g.round);A.equal(copy.sourceTurn,g.turn);A.equal(copy.sourcePlayer,save.host);A.equal(copy.seed,g.seed>>>0)
  A.equal(copy.gold,g.players[save.host].gold);A.equal(copy.width*copy.height,g.cells.length)
  A.deepEqual(copy.fog,exported.visible.map((v,i)=>v?2:exported.explored[i]?1:0))
  A.deepEqual(copy.progress.tech,g.players[save.host].tech)
  A.deepEqual(copy.towers.map(c=>[c.id,c.x,c.y,c.name,c.pop,c.owner]),exported.cities.map(c=>[c.id,c.x,c.y,c.name,c.pop,c.owner]))
  const units=new Map(copy.units.map(u=>[u.id,u]))
  for(const u of exported.units){const v=units.get(u.id);A.deepEqual([v.hp,v.x,v.y,v.originalType,copy.houses[v.team].id],[u.hp,u.x,u.y,u.type,u.owner])}
  await check()
  step='advance copy'
  await hit(a('end'));await wait(420)
  const next=await record()
  A.equal(next.turn,copy.turn+1)
  await check()
  step='return'
  await hit(a('menu'));await hit(f.locator('#back-to-harbor'));await hit(f.getByText('Return to my mission',{exact:true}))
  await p.locator('#wake-view').waitFor({state:'detached'});await btn('starwake').waitFor();await wait(240);await check()
  step='reload and resume'
  await p.reload();await btn('starwake').waitFor();await check();await hit(btn('starwake'));await btn('resumeSeas').waitFor()
  await shot('resume')
  await hit(btn('resumeSeas'));await a('end').waitFor()
  A.equal(await f.locator('body').evaluate(()=>window.STARWAKE_RESUMED),true)
  A.equal(hash(JSON.stringify(await record())),hash(JSON.stringify(next)),'resume changed saved copy')
  await check();A.deepEqual(err,[]);A.deepEqual(bad,[]);A.deepEqual(csp,[])
  console.log('PASS',engine.name(),width,g.players.length,'houses,',g.units.length,'units,',copy.towers.length,'cities, original unchanged after expanded turn, return & reload, privacy and resume.')
 }catch(e){
  await shot('failure').catch(()=>{})
  console.error('FAIL',engine.name(),width,step,e.message.slice(0,212),e.stack?.split('\n').find(s=>s.includes('webcheck.mjs')),err,bad.slice(0,4),csp.slice(0,3))
  process.exitCode=1
 }finally{await br.close()}
}
