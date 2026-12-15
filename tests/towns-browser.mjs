// Load a disposable synthetic match in the same offline adapter the game uses.
// Requests stay on the requested origin and never submit a room action.
import '../app/tools/silent-test.cjs'
import { chromium, webkit } from '../app/node_modules/playwright/index.mjs'
import {mkdirSync} from 'node:fs'
import assert from 'node:assert/strict'
import {fixture,token} from './unitFixture.mjs'
import {atCoordinate,refreshWorld,apply,settlementIssue,cities} from '../release/src/rules.ts'
const root = new URL(process.argv[2])
const local = root.hostname === '127.0.0.1' && root.protocol === 'http:'
assert.equal(root.href, root.origin + '/')
if (!local) assert.match(root.href, /^https:\/\/crownshoal[.][a-z0-9-]+[.]workers[.]dev\/$/)
const path='proof/towns277/'+(local?'local':'hosted')
mkdirSync(path,{recursive:true})
function prepare() {
 const g=fixture(), u=token(g,'engineer')
 const site=atCoordinate(g,-1,-7)
 site.terrain='wood'
 delete site.resource
 u.at=site.id
 const cap=cities(g,0).find(c=>c.city.capital===0)
 for (const c of cities(g,0)) c.city.pop = c===cap ? 16 : c.city.name==='Northmill' ? 11 : 7
 refreshWorld(g)
 assert.equal(settlementIssue(g,0,site),undefined)
 for(let i=0;i<6;i++)apply(g,g.active,{type:'end'})
 assert.equal(g.active,0)
 const seats=g.players.map(({name,house,id,bot})=>({name,house,id,bot,seenAt:Date.now()}))
 return {game:g,settings:g.settings,code:'HARBRS',rev:1,solo:true,deadline:0,host:0,seats}
}
for(const [type,width,height] of [[chromium,1366,820],[webkit,390,844],[chromium,320,640]]) {
 const browser=await type.launch(type===chromium?{channel:'chrome',args:['--disable-background-networking']}:{}),errors=[]
 const touch=width<800
 const ctx=await browser.newContext({viewport:{width,height},hasTouch:touch,isMobile:touch,reducedMotion:'reduce',serviceWorkers:'block'})
 await ctx.route('**/*',r=>{
  const req=r.request()
  if(new URL(req.url()).origin!==root.origin||!['GET','HEAD'].includes(req.method())){errors.push('unexpected '+req.method());return r.abort()}
  return r.continue()
 })
 const p=await ctx.newPage()
 p.on('pageerror',e=>errors.push(e.name+' '+e.message.slice(0,160)))
 p.setDefaultTimeout(6000)
 const btn=key=>p.locator('[data-do="'+key+'"]:visible').first()
 const hit=key=>touch?btn(key).tap():btn(key).click()
 const shot=async id=>{
  await p.waitForTimeout(170)
  await p.screenshot({path:path+'/'+width+'-'+id+'.png'})
  assert(!await p.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1))
 }
 const ready=()=>p.locator('#actionbar [data-do=end]:enabled').waitFor()
 const waitSave=()=>p.locator('#saving').waitFor({state:'detached'})
 try {
  await p.goto(root.href+'sandbox.html?prepare')
  assert(await p.evaluate(()=>!!window.__silentTrial&&!window.AudioContext&&!window.webkitAudioContext))
  const save=prepare()
  const engineer=token(save.game,'engineer'), cap=cities(save.game,0).find(c=>c.city.capital===0)
  await p.evaluate(s=>new Promise((ok,fail)=>{
   const r=indexedDB.open('crownshoal-local',1)
   r.onupgradeneeded=()=>r.result.createObjectStore('games',{keyPath:'code'})
   r.onerror=()=>fail(r.error)
   r.onsuccess=()=>{
    const db=r.result,t=db.transaction('games','readwrite')
    t.objectStore('games').add(s)
    t.oncomplete=()=>{db.close();ok()}
    t.onabort=()=>fail(t.error)
   }
  }),save)
  await p.goto(root.href+'sandbox.html#'+save.code)
  await ready()
  await p.evaluate(()=>document.fonts.ready)
  await shot('skyline')
  const guard=token(save.game,'skyguard')
  const equip='equipSAM-'+guard.id+'-'+guard.at+'-'+save.game.turn
  const selectGuard=async()=>{
    await hit('unitBook-air')
    await hit('unitBook-land')
    await hit('focus-'+guard.at)
  }
  await selectGuard()
  await hit('samUpgrade')
  await shot('sam')
  await hit('close')
  await hit('samUpgrade')
  await hit(equip)
  await p.locator('#details h3').filter({hasText:'SAM Skyguard'}).waitFor()
  assert.equal(await btn('samUpgrade').count(),0)
  await waitSave()
  await shot('guard')
  await p.reload()
  await ready()
  await selectGuard()
  await p.locator('#details h3').filter({hasText:'SAM Skyguard'}).waitFor()
  await hit('unitBook-air')
  await hit('unitRecruit-plane')
  await hit('branch-air')
  await p.locator('#shade [data-do^="keep:units:"]').first().click()
  const air=async()=>{
    assert.equal(await btn('branch-air').getAttribute('aria-pressed'),'true')
    assert.equal(await p.locator('.keep-training:visible').count(),4)
    assert.equal(await p.locator('[data-do="keep:once:guard"]:visible').count(),0)
  }
  await air()
  const jet=btn('keep:once:jet')
  await jet.scrollIntoViewIfNeeded()
  const scroller=p.locator('#shade .panel-scroll')
  const first=await scroller.evaluate(el=>el.scrollTop)
  for (let i=1;i<=3;i++) {
    await hit('keep:once:jet')
    await p.locator('.keep-training:visible').filter({has:jet}).getByText(i+' queued',{exact:false}).waitFor()
    await waitSave()
    await air()
    const top=await scroller.evaluate(el=>el.scrollTop)
    assert(Math.abs(top-first)<3,'list scrolled from '+first+' to '+top)
  }
  await shot('queue')
  await hit('branch-sea')
  assert.equal(await p.locator('.keep-training:visible').count(),2)
  await hit('branch-all')
  assert.equal(await p.locator('.keep-training:visible').count(),20)
  await hit('close')
  await hit('unitBook-air')
  await hit('unitBook-land')
  await hit('focus-'+engineer.at)
  await hit('foundCity')
  await shot('preview')
  const settle=btn('settle-'+engineer.id+'-'+engineer.at+'-'+save.game.turn)
  assert.match(await settle.innerText(),/4/)
  await hit('close')
  await hit('foundCity')
  await settle.click()
  await p.locator('#details').getByText(/New .*Lv 1/).first().waitFor()
  await waitSave()
  await shot('settled')
  await p.reload()
  await ready()
  await hit('economy')
  assert.equal(await p.locator('.locate-city').count(),4)
  await hit('manage-'+cap.id)
  assert.match(await p.locator('.city-overview').innerText(),/17\/17 population/)
  await shot('city')
  assert.deepEqual(errors,[])
  console.log('PASS',type.name(),width,'SAM upgrade, 3 jet orders, Air filter and scroll, founder cancel, commit, reload, level 6')
 } catch(e) {
   await p.screenshot({path:path+'/'+width+'-failure.png'})
   console.log('failure',width,errors,(await p.locator('body').innerText()).slice(-550))
   throw e
 } finally {await browser.close()}
}
