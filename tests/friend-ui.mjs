// From edge: NODE_OPTIONS="--require=$PWD/app/tools/silent-test.cjs" node tests/friend-ui.mjs
import '../app/tools/silent-test.cjs'
import { chromium } from '../app/node_modules/playwright/index.mjs'
import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import { mkdirSync } from 'node:fs'
import { setTimeout as wait } from 'node:timers/promises'

const live = process.argv.includes('--live')
if (live) assert.match(process.env.CROWNSHOAL_DOMAIN ?? '', /^crownshoal[.][a-z0-9-]+[.]workers[.]dev$/)
const base = live ? 'https://'+process.env.CROWNSHOAL_DOMAIN : 'http://127.0.0.1:47971'
const proof = fileURLToPath(new URL(live?'../proof/cloud-ui/':'../proof/friend-ui/', import.meta.url))
mkdirSync(proof, {recursive:true})
let phase = 'launch'
const report = (...args) => console.log(...args)
const browser = await chromium.launch({channel:'chrome', headless:true, args:[
  '--mute-audio', '--disable-background-networking', '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE '+new URL(base).hostname
]})
async function rehearse(size) {
  const contexts = [], pages = [], errors = []
  const frames = Array(size).fill(0)
  let posts = 0
  const phone = i => i % 2 === size % 2
  const name = i => 'Skipper ' + (i + 1)
  const press = (i, el) => phone(i) ? el.tap() : el.click()
  const act = (i, id) => press(i, pages[i].locator('[data-do="' + id + '"]:visible').first())
  const text = (i, value) => pages[i].getByText(value, {exact:true}).waitFor()
  const checkWidth = async i => assert(await pages[i].evaluate(() => document.documentElement.scrollWidth <= innerWidth))
  const shot = (i, label) => pages[i].screenshot({path:proof + size + '-' + label + '.png', mask:[pages[i].locator('.code,#roomcode')]})
  async function open(i, url) {
    let context = contexts[i]
    if (!context) {
      context = contexts[i] = await browser.newContext({
        viewport: phone(i) ? {width:390,height:844} : {width:1366,height:900},
        isMobile:phone(i), hasTouch:phone(i), serviceWorkers:'block'
      })
      await context.route('**/*', route => new URL(route.request().url()).origin === base ? route.continue() : route.abort())
      if (!live) await context.routeWebSocket('**/*', socket => {
        if (new URL(socket.url()).origin !== base.replace('http:', 'ws:')) return socket.close()
        const upstream = socket.connectToServer()
        upstream.onMessage(message => {
          frames[i]++
          socket.send(message)
        })
      })
      await context.addInitScript(() => {
        localStorage.setItem('th-sound','off')
        let written=''
        Object.defineProperty(navigator,'clipboard',{value:{
          async writeText(s){written=s},async readText(){return written}
        }})
      })
    }
    const page = pages[i] = await context.newPage()
    if (live) page.on('websocket', socket=>{
      if (new URL(socket.url()).origin!==base.replace('https:','wss:')) errors.push('unexpected endpoint')
      socket.on('framereceived', ()=>{frames[i]++})
    })
    page.setDefaultTimeout(15000)
    page.on('request', r => { if(r.method()==='POST') posts++ })
    page.on('pageerror', error => errors.push(error.name))
    const silent = () => page.evaluate(() => !!window.__silentTrial && !window.AudioContext && !window.webkitAudioContext)
    assert(await silent())
    await page.goto(url)
    assert(await silent())
    assert(await page.evaluate(() => localStorage.getItem('th-sound') === 'off'))
    return page
  }
  async function submit(i) {
    await pages[i].locator('#name').fill(name(i))
    await press(i, pages[i].locator('#setup button[type=submit]'))
    await pages[i].locator('#members').waitFor()
    assert(await pages[i].locator('#pace').inputValue() === 'live')
    await checkWidth(i)
  }
  async function players(i) {
    await press(i, pages[i].locator('#actionbar [data-do=standings]'))
    await pages[i].getByRole('heading',{name:'Players',exact:true}).waitFor()
    await checkWidth(i)
  }
  const current = i => text(i,'Turn limit · 2 minutes')
  const queued = i => text(i,'Next round · 3 minutes')
  async function clock(i) {
    const timer = pages[i].locator('#timer')
    await timer.waitFor()
    const m = (await timer.textContent()).match(/(\d+):(\d+)/)
    assert(m)
    return +m[1] * 60 + +m[2]
  }
  const end = i => pages[i].locator('#actionbar [data-do=end]:enabled')
  async function active() {
    for(let n=0;n<150;n++) {
      const states = await Promise.all(pages.map((p,i) => !p.isClosed() && end(i).isVisible()))
      if(states.filter(Boolean).length === 1) return states.indexOf(true)
      await wait(100)
    }
    throw Error('Expected exactly one active human')
  }
  const round = async (i,n) => pages[i].locator('#status .identity small').filter({hasText:new RegExp('Round '+n+'\\b')}).waitFor()
  async function endTurn(i) {
    await press(i,end(i))
    await end(i).waitFor({state:'hidden'})
  }
  try {
    phase = 'host'
    const host = await open(0,base)
    assert((await host.locator('#game-version').textContent()).includes('v2.7.6'))
    await act(0,'host')
    const opening = size%2===0 ? 'ready' : 'works'
    await host.locator('#setup #era').selectOption(opening)
    await submit(0)
    assert.match(await host.locator('#readiness').innerText(), /Invite/)
    assert.equal(await host.locator('#room-options #era').inputValue(),opening)
    phase = 'copy invite'
    await act(0,'copy')
    await host.waitForFunction(async () => !!(await navigator.clipboard.readText()))
    const invite = await host.evaluate(() => navigator.clipboard.readText())
    assert(new URL(invite).origin === base && /^#[A-Z2-9]{6}$/.test(new URL(invite).hash))
    for (let i=1;i<size;i++) {
      phase = 'join and ready ' + i
      const guest = await open(i,invite)
      assert(await guest.locator('#roomcode').inputValue() === new URL(invite).hash.slice(1))
      await submit(i)
      await host.locator('#members [role=listitem]').nth(i).waitFor()
      assert(await host.locator('[data-do=start]').isDisabled())
      assert.match(await guest.locator('#readiness').innerText(), /Ready up/)
      await guest.locator('#room-options #era').waitFor({state:'attached'})
      assert.equal(await guest.locator('#room-options #era').inputValue(),opening)
      assert(await guest.locator('#room-options #era').isDisabled())
      await act(i,'ready')
      await guest.locator('[data-do=ready][aria-pressed=true]').waitFor()
      assert.match(await guest.locator('#readiness').innerText(), /You’re ready/)
    }
    phase = 'start and countdown'
    await host.locator('[data-do=start]:enabled').waitFor()
    assert.match(await host.locator('#readiness').innerText(), /Start match/)
    const start = Date.now()
    await act(0,'start')
    await Promise.all(pages.map((p,i) => round(i,1)))
    const initial = await clock(0)
    assert(initial >= 120 - Math.ceil((Date.now()-start)/1000)-1 && initial <= 120)
    // Rendering is every 500 ms with round-up, so wait for a visible change.
    const observedAt = Date.now()
    while (await clock(0) === initial && Date.now()-observedAt < 3500) await wait(100)
    assert(await clock(0) < initial)
    report(size,'human seats joined and readied through the UI, starting clock', initial)
    phase = 'guide on active and waiting screens'
    const first = await active()
    await Promise.all(pages.map(async (p,i) => {
      assert.match(await p.locator('.purse').innerText(),opening==='ready'?/9\/10/:/2\/3/)
      assert(await p.locator('#status [data-do=unitBook-air]').isVisible())
      const help=p.locator('#turn-guide')
      await help.waitFor()
      assert.match(await help.innerText(), i===first ? /Select Scout/ : /Plan ahead/)
      assert.equal(await help.locator('.tip-action').count(), i===first ? 1 : 0)
      assert.equal(await p.locator('#actionbar [data-do=planAhead]').count(), i===first ? 0 : 1)
      assert(await p.evaluate(() => {
        const q=s=>document.querySelector(s)
        const timer=q('.identity small'), goal=q('#turn-guide').getBoundingClientRect()
        const t=timer.getBoundingClientRect(), z=q('#zoom').getBoundingClientRect()
        return timer.scrollWidth<=timer.clientWidth+1 && (t.right<=goal.left || t.bottom<=goal.top) &&
          (z.top>=goal.bottom || z.left>=goal.right) && document.elementFromPoint(innerWidth/2,innerHeight*.43)===q('#map')
      }))
    }))
    const orders=posts
    await act(first,'tipFocus')
    await act(first,'tipPreview')
    await pages[first].locator('#details [data-do=move]').waitFor()
    await shot(first,'preview')
    await act(first,'cancelMove')
    await act(first,'deselect')
    assert(await pages[first].locator('#turn-guide [data-do=tipFocus]').isVisible())
    assert.equal(posts,orders,'A local preview or cancel should not issue an order')
    report(size,'lobby prompts, active guide, preview and cancel, waiting seats and clock passed')
    phase = 'pass host'
    await players(0)
    assert.equal(await host.locator('.playername').count(),size)
    await press(0, host.locator('.subtle.stack.tight').filter({has:host.getByRole('heading',{name:name(1),exact:true})}).getByRole('button',{name:'Pass host',exact:true}))
    await host.getByRole('heading',{name:'Pass host to '+name(1)+'?'}).waitFor()
    await press(0,host.locator('[data-do^="passHostNow-"]'))
    const successor = pages[1]
    await players(1)
    await successor.locator('[data-do=proposeTimer]').waitFor()
    await players(0)
    await host.locator('.playername').filter({hasText:name(1)}).filter({hasText:'Host'}).waitFor()
    assert.equal(await host.locator('[data-do=proposeTimer]').count(),0)
    const propose = async pace => {
      await act(1,'proposeTimer')
      await successor.locator('#nextPace').selectOption(pace)
      await act(1,'offerTimer')
      await successor.locator('.timer-vote').waitFor()
    }
    phase = 'veto'
    await propose('blitz')
    await Promise.all(pages.slice(2).map(async (p,k) => {
      const i = k+2
      const cue = p.locator('#actionbar [data-do=standings].vote-alert')
      await cue.waitFor()
      if(phone(i)) assert.equal(await cue.evaluate(el=>getComputedStyle(el,'::after').content),'"!"')
      else assert.match(await cue.innerText(),/Vote/i)
      await players(i)
    }))
    await Promise.all(pages.map((_,i)=>text(i,'Proposed · 1 minute')))
    await press(size-1,pages.at(-1).locator('[data-do^="rejectTimer-"]'))
    await Promise.all(pages.map(p=>p.locator('.timer-vote').waitFor({state:'detached'})))
    await Promise.all(pages.map((_,i)=>current(i)))
    phase = 'unanimous consent'
    await propose('long')
    let approvals = 1
    for(let i=0;i<size;i++) {
      if(i===1) continue
      await text(i,'Proposed · 3 minutes')
      await press(i,pages[i].locator('[data-do^="approveTimer-"]'))
      await successor.locator('.timer-vote small').filter({hasText:++approvals+' of '+size+' agreed.'}).waitFor()
    }
    await Promise.all(pages.map((_,i)=>Promise.all([queued(i),current(i)])))
    await shot(1,'agreed')
    await Promise.all(pages.map((_,i)=>act(i,'close')))
    const remaining = await clock(0)
    assert(remaining <= initial-1 && Math.abs(remaining - (120 - (Date.now()-start)/1000)) < 4)
    report(size,'transferred host, vetoed 1 minute and unanimously queued 3 minutes')
    phase = 'host tab closed'
    const done = new Set()
    if(await active()===0) {
      await endTurn(0)
      done.add(0)
    }
    await host.close()
    const other = await active()
    assert(other!==0)
    await pages[other].locator('#turn-guide [data-do=tipFocus]').waitFor()
    await endTurn(other)
    done.add(other)
    assert(host.isClosed())
    phase = 'reopen original seat'
    await open(0,invite)
    await round(0,1)
    await players(0)
    await text(0,name(0)+' (you)')
    await queued(0)
    await pages[0].locator('.playername').filter({hasText:name(1)}).filter({hasText:'Host'}).waitFor()
    await act(0,'close')
    report(size,'another player ended turn with original host tab closed, returning host resumed correct seat')
    while(done.size<size) {
      phase = 'round 1 turn '+(done.size+1)
      const i = await active()
      assert(!done.has(i))
      await round(i,1)
      assert(await clock(i)<=120)
      await endTurn(i)
      done.add(i)
    }
    phase = 'round 2'
    await Promise.all(pages.map((_,i)=>round(i,2)))
    const seconds = await clock(0)
    assert(seconds>165 && seconds<=180)
    await shot(0,'round-two')
    await Promise.all(pages.map(async (p,i) => {
      await players(i)
      await text(i,'Turn limit · 3 minutes')
      assert.equal(await p.locator('.timer-vote').count(),0)
    }))
    assert.deepEqual(errors,[])
    assert(frames.every(n=>n>0))
    report('PASS',size,'seats all see round 2 at 3 minutes, measured',seconds,'seconds')
  } finally {
    report(size,'POST count',posts,'received WebSocket frames by seat',frames.join(','))
    await Promise.all(contexts.map(c=>c.close()))
  }
}
try {
  for(const size of live?[5,8]:[5,8,6,7]) await rehearse(size)
} catch (error) {
  console.error('FAIL',phase, error.name, error.stack?.split('\n').filter(line=>line.includes('friend-ui.mjs:')).join(' '))
  process.exitCode = 1
} finally {
  await browser.close()
}
