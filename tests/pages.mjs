// node tests/pages.mjs https://<release-host>/
import '../app/tools/silent-test.cjs'
import { chromium, webkit } from '../app/node_modules/playwright/index.mjs'
import { mkdir, readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import assert from 'node:assert/strict'

const base = new URL(process.argv[2])
const local = ['127.0.0.1', 'localhost', '[::1]'].includes(base.hostname)
assert((local || base.protocol === 'https:') && base.href === base.origin + '/')
const expected = JSON.parse(await readFile(new URL('../app/dist/notes.json', import.meta.url)))
assert.equal(expected.version, '2.8.0')
const art = new URL('../proof/pages/', import.meta.url)
await mkdir(art, { recursive: true })
for (const [engine, width, height] of [[chromium,1366,900], [webkit,390,844], [chromium,320,660]]) {
  const browser = await engine.launch({headless:true, ...(engine === chromium ? {channel:'chrome'} : {})})
  try {
    const context = await browser.newContext({viewport:{width,height},hasTouch:width<500,isMobile:width<500,serviceWorkers:'block'})
    const errors = []
    // Enforce read-only access. No substitution of production responses.
    await context.route('**/*', route => {
      const r = route.request()
      if (r.method() === 'GET' && new URL(r.url()).origin === base.origin) return route.continue()
      if (r.method() === 'HEAD') return route.abort() // Skip the game's background update probe.
      errors.push('unexpected ' + r.method())
      return route.abort()
    })
    const page = await context.newPage()
    const quiet = async () => assert(await page.evaluate(() => !!window.__silentTrial && !window.AudioContext && !window.webkitAudioContext))
    await quiet()
    page.setDefaultTimeout(9000)
    page.on('pageerror', e => errors.push(e.name))
    page.on('response', r => { if(r.status() >= 400) errors.push(r.status() + ' ' + new URL(r.url()).pathname) })
    const press = el => width < 500 ? el.tap() : el.click()
    const capture = async name => {
      await page.evaluate(async () => {
        await document.fonts.ready
        await new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done)))
      })
      assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), name + ' overflow ' + width)
      const file = (local ? 'stage' : 'public') + '-' + width + '-' + name + '.png'
      await page.screenshot({path:fileURLToPath(new URL(file,art))})
    }
    const meta = page.waitForResponse(r => new URL(r.url()).pathname === '/notes.json')
    await page.goto(new URL('Release-Notes.html',base).href)
    await quiet()
    const live = page.getByText('Live updates',{exact:true})
    await live.waitFor()
    const {revision,version} = await (await meta).json()
    assert.equal(revision,expected.revision)
    assert.equal(version,expected.version)
    assert.equal(await page.locator('html').getAttribute('data-revision'),revision)
    assert.equal(await page.locator('h1').innerText(),'Pick a plan for your next era')
    assert.match(await page.locator('.hero .tag').textContent(), /Crownshoal 2\.8\.0 · Live/)
    assert.match(await page.locator('.hero p').innerText(), /My era plan.*Adapt.*Research.*Build.*Explore/)
    assert.match(await page.locator('#eras').innerText(), /30–32.*36–38/)
    assert.match(await page.locator('#eras').innerText(), /Heal.*4 gold.*Heal all/)
    assert.match(await page.locator('#city-growth').innerText(), /Found one city/)
    assert.match(await page.locator('#city-growth').innerText(), /8, 12 and 17 population/)
    assert.match(await page.locator('#city-growth').innerText(), /Air.*Queue/)
    assert.match(await page.locator('#roster').innerText(), /20 units/)
    const guide=await page.locator('.division-release').innerText()
    for(const term of ['Control','Capture','Campaign','Review plan','Approve & end turn','Recruitment','Change objective'])
      assert(guide.includes(term),'Missing division help for '+term)
    const schedule=await page.locator('#schedule').innerText()
    for (const title of ['2.8.0','Era projects','2.7.7','Growing cities','2.7.6','Map music','2.7.5','Anonymous button counts','2.7.4','Order shortcuts','2.7.3','Campaign rivals','2.6.4','Route','air cover','Tank battles','2.7.2','Passing the turn','orders stay private','2.7.1','Planning and map controls','2.7.0','Land, air and sea','Unit doctrine','Space','round 5'])
      assert(schedule.toLowerCase().includes(title.toLowerCase()),'Missing release schedule '+title)
    const orders=await page.locator('.groups').innerText()
    for (const term of ['+ Stop','Route','six destinations']) assert(orders.includes(term))
    assert.match(await page.locator('.friends').innerText(), /Pass host/)
    assert.match(await page.locator('body').textContent(), /This room runs on Cloudflare/)
    assert.equal(await page.locator('.history details').count(),15)
    assert.equal(await page.locator('.voyages details').count(),9)
    assert.equal(await page.locator('.mast .phase').textContent(),'Public Sandbox preview')
    assert.deepEqual(await page.locator('a').evaluateAll(els=>els.map(el=>el.getAttribute('href'))),
      ['/','/','#schedule','/?host','/?solo','/?units','/?units','/doctrine.html','/sandbox.html','/starwake.html#naval','/starwake.html#live','/starwake.html#horizon','/starwake.html'])
    await capture('notes')
    await page.locator('.schedule-link').click()
    await page.locator('#schedule').waitFor()
    assert.equal(new URL(page.url()).hash,'#schedule')
    assert(await page.locator('#schedule').evaluate(n=>Math.abs(n.getBoundingClientRect().top)<80))
    await capture('schedule')
    await page.evaluate(()=>history.replaceState(null,'',location.pathname))
    await page.locator('.friends').evaluate(el => el.scrollIntoView({block:'center'}))
    await capture('friends')
    for (const selector of ['.history summary','.voyages summary']) {
      const first = page.locator(selector).first()
      if (width < 500) await first.tap()
      else await first.press('Enter')
    }
    assert.equal(await page.locator('details[open]').count(),2)
    await page.locator('.mast').evaluate(el=>el.scrollIntoView())
    await capture('detail')
    if (local) {
      await page.route('**/notes.json', route=>route.fulfill({json:{revision:'0123456789abcdef'}}), {times:1})
      await Promise.all([page.waitForEvent('load'), page.evaluate(()=>window.dispatchEvent(new Event('online')))])
      await quiet()
      await live.waitFor()
      assert.equal(await page.locator('details[open]').count(),2)
    }
    await page.locator('details').evaluateAll(els => els.forEach(el=>el.open=true))
    assert(await page.evaluate(()=>document.documentElement.scrollWidth <= innerWidth + 1))
    await Promise.all([page.waitForURL(base.href), press(page.locator('a.play'))])
    await quiet()
    const host = page.locator('[data-do=host]')
    await host.waitFor()
    const notes = page.getByRole('link',{name:'Release notes',exact:true})
    await notes.waitFor()
    assert.equal(await notes.getAttribute('href'),'/Release-Notes.html')
    await capture('home')
    await press(host)
    await page.locator('#setup #name').waitFor()
    await page.getByRole('button',{name:'Create room'}).waitFor()
    await capture('host')
    if (local) {
      await page.goto(base.href + '#ABC234')
      await page.reload()
      await quiet()
      assert.equal(await page.locator('#roomcode').inputValue(),'ABC234')
      await page.getByRole('button',{name:'Join room'}).waitFor()
      await capture('guest')
    }
    await page.goto(base.href+'doctrine.html')
    await quiet()
    await page.locator('canvas').first().waitFor()
    assert.equal(await page.locator('canvas').count(),18)
    await page.evaluate(()=>document.fonts.ready)
    const pixel=()=>page.locator('canvas').first().evaluate(c=>c.toDataURL())
    const jet=await pixel()
    await capture('doctrine')
    await press(page.locator('#rotate'))
    const turned=await pixel()
    assert(turned!==jet)
    await press(page.locator('#colors button').nth(2))
    assert(turned!==await pixel())
    const all=new Set()
    for(const b of await page.locator('nav button').all()){
      await press(b)
      await page.evaluate(()=>{
        if([...document.querySelectorAll('td,th,nav,footer,button,main')].some(e=>e.scrollWidth>e.clientWidth+2))
          throw Error('Cropped doctrine gallery')
      })
      for(const kind of await page.locator('td').evaluateAll(cells=>cells.map(c=>c.dataset.kind))) all.add(kind)
    }
    assert.equal(all.size,20)
    assert.equal(await page.locator('a.play').getAttribute('href'),'/?units')
    assert.equal(await page.locator('a.brand').getAttribute('href'),'/')
    assert.equal(await page.locator('#rotate').isVisible(),false)

    assert.deepEqual(errors,[])
    console.log('PASS',engine.name(),width,version,revision,local?'local reload and guest prefill':'GET-only public pages')
  } finally { await browser.close() }
}
