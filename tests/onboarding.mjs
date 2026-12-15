// Use fresh, silent browser contexts. Only a loopback server can receive play
// commands. On the public site, exercise the same UI in an offline Sandbox save.
import '../app/tools/silent-test.cjs'
import { chromium, webkit } from '../app/node_modules/playwright/index.mjs'
import assert from 'node:assert/strict'
import { mkdirSync } from 'node:fs'

const origin = new URL(process.argv[2])
const local = origin.hostname === '127.0.0.1' && origin.protocol === 'http:'
assert.equal(origin.href, origin.origin + '/')
if (!local) assert.match(origin.href, /^https:\/\/crownshoal[.][a-z0-9-]+[.]workers[.]dev\/$/)
const path = 'proof/onboarding/' + (local ? 'local' : 'published')
mkdirSync(path, {recursive: true, mode: 0o700})
const widths = [320, 360, 375, 390, 428, 568, 640, 655, 656, 667, 720, 740, 756, 757, 768, 812, 844, 850, 851, 900, 901, 960, 1024, 1059, 1060, 1280, 1512]
const cases = [
  [chromium, 1366, 768, 'beacon'], [webkit, 390, 844, 'conquest'],
  [chromium, 320, 568, 'score'], [webkit, 568, 320, 'beacon'],
  [webkit, 667, 375, 'score'], [chromium, 844, 390, 'conquest']
]
async function exercise(engine, width, height, mode) {
  const tag = engine.name() + '-' + width + '-' + mode
  const mobile = width < 1000
  const browser = await engine.launch(engine === chromium ? {channel:'chrome', args:['--disable-background-networking']} : {})
  const errors = [], plays = []
  let phase = 'home'
  try {
    const ctx = await browser.newContext({ viewport: {width,height}, isMobile:mobile, hasTouch:mobile, reducedMotion:'reduce', serviceWorkers:'block' })
    await ctx.addInitScript(() => {
      localStorage.setItem('th-sound','off')
      localStorage.setItem('cs-local-sound','off')
    })
    await ctx.route('**/*', route => {
      const r = route.request()
      if (new URL(r.url()).origin !== origin.origin || (!local && !['GET','HEAD'].includes(r.method()))) {
        errors.push('unexpected request ' + r.method())
        return route.abort()
      }
      if (r.method() === 'POST' && new URL(r.url()).pathname === '/api') {
        const data = r.postDataJSON()
        if (data.op === 'play') plays.push(data.action.type)
      }
      return route.continue()
    })
    const p = await ctx.newPage()
    p.on('pageerror', e => errors.push(e.name))
    p.setDefaultTimeout(local ? 9000 : 16000)
    const btn = id => p.locator('[data-do="' + id + '"]:visible').first()
    const press = el => mobile ? el.tap() : el.click()
    const hit = id => press(btn(id))
    const shot = name => p.screenshot({path:path + '/' + tag + '-' + name + '.png'})
    const guide = p.locator('#turn-guide')
    const layout = async (state, snap=true) => {
      phase = state
      await p.evaluate(() => document.fonts.ready)
      await p.evaluate(() => new Promise(ok => requestAnimationFrame(() => requestAnimationFrame(ok))))
      if (snap) await shot(state)
      const issues = await p.evaluate(() => {
        const problems = []
        const el = sel => document.querySelector(sel)
        const rect = sel => el(sel).getBoundingClientRect()
        for (const q of ['.identity .display','.identity small','.tip-title','.tip-text','#turn-guide','.tip-action']) {
          if (!el(q)) continue
          const e=el(q)
          if (e.clientWidth && e.scrollWidth > e.clientWidth + 1) problems.push(q + ' clipped by ' + (e.scrollWidth-e.clientWidth))
        }
        if (document.documentElement.scrollWidth > innerWidth) problems.push('horizontal scroll')
        const guide=rect('#turn-guide')
        if (guide.left<0 || guide.right>innerWidth+1) problems.push('guide outside viewport')
        for (const q of ['.top-left','.purse','#zoom','#details','#actionbar']) {
          const r=rect(q)
          if (r.width && r.height && r.right>guide.left && r.left<guide.right && r.bottom>guide.top && r.top<guide.bottom)
            problems.push('overlaps ' + q + ' by ' + Math.round(Math.min(guide.bottom,r.bottom)-Math.max(guide.top,r.top)))
        }
        for (const e of document.querySelectorAll('#status button,#actionbar button,[data-do="move"],[data-do="cancelMove"],[data-do="train"]')) {
          const b=e.getBoundingClientRect()
          if (!b.width || !b.height) continue
          if (!e.contains(document.elementFromPoint(b.left+b.width/2,b.top+b.height/2))) problems.push(e.dataset.do + ' cannot be clicked')
        }
        if (document.elementFromPoint(innerWidth/2,innerHeight*.43)!==el('#map')) problems.push('unit center covered')
        return problems
      })
      if (issues.length && !snap) await shot(state)
      assert.deepEqual(issues, [], tag+' '+state+' '+issues.join(', '))
    }
    await p.goto(origin.href + (local ? '' : 'sandbox.html'))
    assert(await p.evaluate(() => !!window.__silentTrial && !window.AudioContext && !window.webkitAudioContext))
    assert.equal(await btn('drillGame').count(),0)
    await hit('solo')
    await p.locator('#name').fill('Casey')
    await p.locator('#setup #mode').selectOption(mode)
    await press(p.locator('#setup button[type=submit]'))
    phase = 'first turn'
    await btn('tipFocus').waitFor({timeout:18000})
    assert.match(await guide.innerText(), {beacon:/First to 8 wins/,conquest:/Take them all/,score:/Lead at round 20/}[mode])
    assert.match(await btn('tipFocus').innerText(), /Select Scout/i)
    await layout('start')
    if (local && width===390) {
      for (const w of widths) {
        await p.setViewportSize({width:w,height:w<530 ? 710 : w<900 ? 360 : 768})
        await layout('width-'+w,false)
      }
      await p.setViewportSize({width,height})
    }
    // Chromium touch may classify two consecutive controls as a double tap.
    // Neither this sequence nor the keyboard path should send an order.
    if (mobile) {
      await hit('tipFocus')
      await hit('tipPreview')
      await btn('move').waitFor()
      await hit('cancelMove')
    } else {
      await btn('tipFocus').press('Enter')
      assert(await p.locator('[data-do=tipPreview]:focus').isVisible())
      await p.keyboard.press('Enter')
      assert(await p.locator('[data-do=cancelMove]:focus').isVisible())
      await p.keyboard.press('Enter')
      assert(await p.locator('[data-do=tipPreview]:focus').isVisible())
    }
    await btn('tipPreview').waitFor()
    await layout('selected')
    // Tap an actual visible cyan move marker, without injecting a game command.
    phase = 'blue dot'
    const dot = await p.locator('#map').evaluate(canvas => {
      const w=canvas.width,h=canvas.height
      const data=canvas.getContext('2d').getImageData(0,0,w,h).data
      const r=canvas.getBoundingClientRect()
      for (let y=Math.ceil(h*.21);y<h*.66;y++) for (let x=Math.ceil(w*.15);x<w*.85;x++) {
        const i=4*(y*w+x)
        if (data[i]!==200 || data[i+1]!==255 || data[i+2]!==247) continue
        const a=r.left+r.width*x/w,b=r.top+r.height*y/h
        if (document.elementFromPoint(a,b)===canvas) return [a,b]
      }
    })
    assert(dot, 'No reachable move marker')
    if (mobile) await p.touchscreen.tap(...dot)
    else await p.mouse.click(...dot)
    await btn('move').waitFor()
    assert.equal(await p.locator('#app').getAttribute('data-tip'), 'move')
    await hit('cancelMove')
    await btn('tipPreview').waitFor()
    await hit('tipPreview')
    await btn('move').waitFor()
    await layout('preview')
    await hit('cancelMove')
    await btn('tipPreview').waitFor()
    assert.deepEqual(plays, [], 'select, preview and cancel must never issue an order')
    await hit('tipPreview')
    await hit('move')
    await btn('move').waitFor({state:'hidden'})
    await p.locator('#saving').waitFor({state:'detached'})
    await layout('confirmed')
    if(local) assert.deepEqual(plays,['move'])
    assert.match(await guide.innerText(),/End turn|end your turn|Select (Scout|unit)|Find city|Choose Train|[Rr]ed/)
    if (await btn('tipFocus').isVisible() && (await btn('tipFocus').innerText()).includes('Find city')) {
      await hit('tipFocus')
      await btn('train').waitFor()
      await layout('city')
      assert.equal(await p.locator('#app').getAttribute('data-tip'), 'train')
    }
    phase = 'preference'
    const setTip = async value => {
      await hit('pause')
      await p.locator('#turn-tips').selectOption(value)
      await press(p.locator('#shade [data-do=close]').filter({hasText:'Continue'}))
    }
    await setTip('off')
    await p.locator('#status .objective').waitFor()
    const before=p.url()
    await p.reload()
    await p.locator('#status .objective').waitFor()
    assert(before===p.url(),'reload must return to the same match')
    assert(!await guide.isVisible())
    await setTip('always')
    await guide.waitFor()
    await setTip('opening')
    await guide.waitFor()
    if(local) assert.deepEqual(plays,['move'])
    phase = 'end turn'
    await hit('end')
    await p.locator('#status .identity small').filter({hasText:/Round 2\b/}).waitFor({timeout:18000})
    if(local) assert.deepEqual(plays,['move','end'])
    if (local && width===1366) {
      phase = 'end of opening tips'
      for (const round of [3,4]) {
        await btn('end').waitFor({timeout:18000})
        assert(await guide.isVisible())
        await hit('end')
        await p.locator('#status .identity small').filter({hasText:'Round '+round}).waitFor({timeout:18000})
      }
      await btn('end').waitFor({timeout:18000})
      assert(!await guide.isVisible())
      await setTip('always')
      assert(await guide.isVisible())
      await setTip('opening')
      assert(!await guide.isVisible())
      assert.deepEqual(plays,['move','end','end','end'])
      console.log('Verified automatic expiry at round four and opt-in tips after expiry')
    }
    assert.deepEqual(errors,[])
    console.log('PASS',tag,'goal, map tap, cancel, preview, one move, restore preferences, end turn')
  } catch (e) {
    console.error('FAIL',tag,phase,e.message.split('\n').slice(0,3).join(' '))
    throw e
  } finally { await browser.close() }
}
for (const test of cases) {
  if (process.argv[3] && !process.argv.slice(3).includes(String(test[1]))) continue
  await exercise(...test)
}

// Stress the live clock beside the longest victory count and an opponent
// whose name takes the full label width. All matches here are disposable.
async function roomLayout() {
  const b = await chromium.launch({channel:'chrome',args:['--disable-background-networking']})
  const sizes = [[320,568],[390,844],[568,320],[667,375],[740,320],[844,390],[656,900],[768,1024],
    [820,1024],[850,900],[851,900],[901,740],[1060,760],[1150,900],[1239,768],[1240,768],[1366,768]]
  try {
    const seats = []
    for (let i=0;i<2;i++) {
      const c = await b.newContext({isMobile:true,hasTouch:true,serviceWorkers:'block',viewport:{width:390,height:844}})
      await c.route('**/*', r => new URL(r.request().url()).origin===origin.origin ? r.continue() : r.abort())
      const p = await c.newPage()
      seats.push(p)
      p.setDefaultTimeout(9000)
      await p.goto(i ? seats[0].url() : origin.href)
      if (!i) await p.locator('[data-do=host]').tap()
      await p.locator('#name').fill('W'.repeat(17)+i)
      await p.locator('#setup button[type=submit]').tap()
      await p.locator('#members').waitFor()
      if (!i) await p.locator('#room-options #mode').selectOption('conquest')
      else await p.locator('[data-do=ready]').tap()
    }
    await seats[0].locator('[data-do=start]').tap()
    for (const p of seats) {
      await p.locator('#turn-guide').filter({hasText:'capitals'}).waitFor()
      await p.locator('#timer').filter({hasText:/:/}).waitFor()
      for (const [width,height] of sizes) {
        await p.setViewportSize({width,height})
        const clear = await p.evaluate(async () => {
          await document.fonts.ready
          await new Promise(ok => requestAnimationFrame(() => requestAnimationFrame(ok)))
          const box = s => document.querySelector(s).getBoundingClientRect()
          const guide = box('#turn-guide')
          return ['.top-left','.purse','#zoom'].every(s => {
            const r = box(s)
            return r.right <= guide.left || r.left >= guide.right || r.bottom <= guide.top || r.top >= guide.bottom
          }) && ['.identity small','.tip-title','#turn-guide'].every(s => {
            const e = document.querySelector(s)
            return e.scrollWidth <= e.clientWidth + 1
          })
        })
        assert(clear,'Clock or guide clipped at '+width+'×'+height)
      }
    }
    console.log('PASS live timer and long player names on both seats at',sizes.length,'sizes')
  } finally { await b.close() }
}
if (local && !process.argv[3]) await roomLayout()
