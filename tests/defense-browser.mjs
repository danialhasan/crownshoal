// Only the test context holds the synthetic game. Block all remote writes.
import '../app/tools/silent-test.cjs'
import { chromium, webkit } from '../app/node_modules/playwright/index.mjs'
import assert from 'node:assert/strict'
import { example } from './city-defense.mjs'
import { apply, on, refreshWorld } from '../release/src/rules.ts'
import { botTurn } from '../release/src/bot.ts'
import { mkdirSync } from 'node:fs'

const base = new URL(process.argv[2])
const local = base.hostname === '127.0.0.1' && base.protocol === 'http:'
assert(base.href===base.origin+'/')
if(!local) assert.match(base.href,/^https:\/\/crownshoal[.][a-z0-9-]+[.]workers[.]dev\/$/)
const dir='proof/city-defense/'+(local?'stage':'published')
mkdirSync(dir,{recursive:true,mode:0o700})

function fixture() {
  const {g,front,home,piece,settings,seats}=example({town:true,funds:0,strongholds:true})
  g.active=1;g.round=5;g.turn=10
  piece(1,'scout',2)
  piece(0,'guard',6,1)
  piece(0,'guard',4,5)
  piece(0,'guard',5,5)
  refreshWorld(g)
  const expected=structuredClone(g)
  apply(expected,1,{type:'end'})
  const actions=[]
  botTurn(expected,a=>actions.push(a))
  assert.equal(on(expected,home.id)?.kind,'guard')
  assert.equal(on(expected,front.id)?.kind,'guard')
  assert(actions.some(a=>a.type==='move'&&a.at===home.id))
  assert(actions.some(a=>a.type==='train'&&a.at===front.id))
  const save={code:'DEFEND',rev:1,host:1,solo:true,game:g,settings,deadline:0,
    seats:seats.map(v=>({...v,seenAt:Date.now()}))}
  return {save,expected}
}

for(const [browserType,width,height] of [[chromium,1366,768],[webkit,390,844]]) {
  const browser=await browserType.launch(browserType===chromium?{channel:'chrome',args:['--mute-audio','--disable-background-networking']}:{})
  const phone=width<500
  const tag=browserType.name()+'-'+width
  const {save,expected}=fixture()
  let phase='start'
  try {
    const ctx=await browser.newContext({viewport:{width,height},isMobile:phone,hasTouch:phone,reducedMotion:'reduce',serviceWorkers:'block'})
    const bad=[]
    await ctx.route('**/*',r=>{
      const req=r.request()
      if(new URL(req.url()).origin!==base.origin || !['GET','HEAD'].includes(req.method()) || req.postData()) {
        bad.push(req.method());return r.abort()
      }
      return r.continue()
    })
    const p=await ctx.newPage()
    p.on('pageerror',e=>bad.push(e.name))
    await p.addInitScript(()=>{localStorage.setItem('cs-local-sound','off');localStorage.setItem('th-sound','off')})
    p.setDefaultTimeout(16000)
    // Use a different document for setup. A hash-only jump followed by an
    // immediate reload can race the asynchronous local save lookup in WebKit.
    await p.goto(base.href+'sandbox.html?prepare')
    assert(await p.evaluate(()=>!!window.__silentTrial && !window.AudioContext && !window.webkitAudioContext))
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
    const read=()=>p.evaluate(k=>new Promise((ok,fail)=>{
      const r=indexedDB.open('crownshoal-local',1)
      r.onsuccess=()=>{
        const db=r.result,x=db.transaction('games').objectStore('games').get(k)
        x.onsuccess=()=>{db.close();ok(x.result)}
        x.onerror=()=>fail(x.error)
      }
    }),save.code)
    phase='open isolated position'
    await p.goto(base.href+'sandbox.html#'+save.code)
    const end=p.locator('[data-do=end]:visible').first()
    await end.waitFor()
    assert.equal(new URL(p.url()).hash,'#'+save.code)
    await p.screenshot({path:dir+'/'+tag+'-start.png'})
    phase='end human turn'
    if(phone) await end.tap()
    else await end.click()
    // Force a refresh after a visible bot action while it still has a plan.
    let resumed=false,done=false
    const deadline=Date.now()+30000
    while(Date.now()<deadline) {
      const current=await read()
      if(current.plan?.actions.length && !resumed) {
        phase='mid-turn reload'
        await p.reload()
        resumed=true
      }
      if(current.game.turn===expected.turn) {
        assert.equal(current.game.active,1)
        assert.deepEqual(current.game.units,JSON.parse(JSON.stringify(expected.units)))
        assert.equal(current.game.players[0].gold,expected.players[0].gold)
        assert(!current.plan)
        done=true
        break
      }
      await p.waitForTimeout(100)
    }
    assert(done,'Bot did not finish')
    assert(resumed,'Did not see a bot action in progress')
    await end.waitFor()
    await p.screenshot({path:dir+'/'+tag+'-defended.png'})
    await p.reload()
    await end.waitFor()
    assert.deepEqual((await read()).game.units,JSON.parse(JSON.stringify(expected.units)))
    assert.deepEqual(bad,[])
    console.log('PASS',tag,'Guard moved home, second Guard trained, mid-turn and final reload, no network writes')
  } catch(e) {
    console.error('FAIL',tag,phase,e.name,e.message.slice(0,175))
    process.exitCode=1
  } finally { await browser.close() }
}
