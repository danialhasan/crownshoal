// Use an isolated local build only. All feedback posts terminate at Playwright.
import '../app/tools/silent-test.cjs'
import { chromium, webkit } from '../app/node_modules/playwright/index.mjs'
import { mkdirSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import assert from 'node:assert/strict'
const base = new URL(process.argv[2])
assert(base.hostname === '127.0.0.1' && base.protocol === 'http:' && base.pathname === '/')
const proof = fileURLToPath(new URL('../proof/feedback-ui/', import.meta.url))
mkdirSync(proof,{recursive:true})
async function exercise(engine,width,height) {
  const phone = width < 500
  const tag = engine.name() + '-' + width
  const browser = await engine.launch({headless:true,...(engine === chromium ? {channel:'chrome',args:['--disable-background-networking']} : {})})
  let phase = 'launch'
  try {
    const context = await browser.newContext({viewport:{width,height},hasTouch:phone,isMobile:phone,serviceWorkers:'block',reducedMotion:'reduce'})
    const errors = [], posts = []
    let reply = 'success', gamePosts = 0
    await context.addInitScript(() => {
        localStorage.setItem('th-sound','off')
        let written=''
        Object.defineProperty(navigator,'clipboard',{value:{
          async writeText(s){written=s},async readText(){return written}
        }})
      })
    await context.route('**/*',async route=>{
      const req = route.request(), url = new URL(req.url())
      if (url.origin !== base.origin) return route.abort()
      if (url.pathname !== '/feedback') {
        if (req.method()==='POST') gamePosts++
        return route.continue()
      }
      assert.equal(req.method(),'POST')
      assert.equal(req.url(),base.origin+'/feedback')
      assert.equal(req.headers()['content-type'],'application/json')
      assert(!req.headers()['referer'] && !req.headers()['cookie'])
      const data = req.postDataJSON()
      assert.deepEqual(Object.keys(data).sort(),['category','id','message','screen','version'])
      assert.match(data.id,/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/)
      assert.equal(data.version,'2.8.0')
      posts.push(data)
      if (reply==='abort') return route.abort()
      if (reply==='private') return route.fulfill({status:422,json:{ok:false}})
      if (reply==='busy') return route.fulfill({status:429,json:{ok:false}})
      if (reply==='invalid') return route.fulfill({status:200,json:{ok:true,receipt:data.id.startsWith('afffffff')?'00000000':'afffffff'}})
      if (reply==='delayed') await new Promise(resolve=>setTimeout(resolve,350))
      return route.fulfill({status:reply==='duplicate'?200:201,json:{ok:true,receipt:data.id.slice(0,8)}})
    })
    const p=await context.newPage()
    p.on('pageerror',e=>errors.push(e.name))
    p.setDefaultTimeout(7500)
    const visit=async path=>{
      await p.goto(new URL(path,base).href,{waitUntil:'domcontentloaded'})
      assert(await p.evaluate(()=>window.__silentTrial&&!window.AudioContext&&!window.webkitAudioContext))
    }
    const press=el=>phone?el.tap():el.click()
    const action=name=>press(p.locator('[data-do="'+name+'"]:visible').first())
    const shot=async name=>p.screenshot({path:proof+tag+'-'+name+'.png', mask:[p.locator('.code,#roomcode')]})
    const dialog=frame=>frame.locator('#player-feedback[open]')
    const open=async(frame,selector,label,shortcut=false)=>{
      if (shortcut) await p.keyboard.press('F2')
      else await press(frame.locator(selector+' [data-feedback]').first())
      const d=dialog(frame)
      await d.waitFor()
      assert.equal(await d.locator('#pf-context').textContent(),label+' · v2.8.0')
      await d.locator('textarea:focus').waitFor({timeout:1200}).catch(async err=>{
        console.log('focus',await d.evaluate(el=>el.ownerDocument.activeElement.id),label)
        await shot('focus')
        throw err
      })
      assert(await d.evaluate(el=>el.scrollWidth<=el.clientWidth+1))
      return d
    }
    const cancel=async(frame=p)=>{
      await press(dialog(frame).locator('#pf-close'))
      await dialog(frame).waitFor({state:'hidden'})
    }
    const send=async (frame=p)=>{
      const d=dialog(frame)
      await press(d.locator('#pf-send'))
      await d.getByText(/Feedback sent.*[a-f0-9]{8}/).waitFor()
      await cancel(frame)
    }
    phase='home and retry'
    await visit('/')
    await p.locator('.menu-guides [data-feedback]').waitFor()
    await shot('home')
    let d=await open(p,'.menu-guides','Home')
    for (const key of ['Tab','Tab','Shift+Tab','Tab','Tab']) {
      await p.keyboard.press(key)
      assert(await d.evaluate(el=>el.contains(document.activeElement)))
    }
    await d.locator('textarea').fill('   ')
    assert(await d.locator('#pf-send').isDisabled())
    await d.locator('#pf-topic').selectOption('balance')
    await d.locator('textarea').fill('  Test')
    await p.keyboard.press('Enter')
    await p.keyboard.type('wasd rtx ')
    await p.keyboard.press('Escape')
    await d.waitFor({state:'hidden'})
    assert(await p.locator('.menu-guides [data-feedback]').evaluate(el=>el===document.activeElement))
    assert.equal(posts.length,0)
    d=await open(p,'.menu-guides','Home')
    assert.equal(await d.locator('textarea').inputValue(),'  Test\nwasd rtx ')
    assert.equal(await d.locator('#pf-topic').inputValue(),'balance')
    reply='abort'
    await press(d.locator('#pf-send'))
    await d.getByText(/Delivery unconfirmed/).waitFor()
    assert.equal(posts[0].message,'Test\nwasd rtx')
    assert.equal(posts[0].category,'balance')
    assert.equal(posts[0].screen,'home')
    await shot('retry')
    await press(d.locator('#pf-copy'))
    await d.getByText(/Text copied/).waitFor()
    await cancel()
    d=await open(p,'.menu-guides','Home')
    reply='busy'
    await press(d.locator('#pf-send'))
    await d.getByText(/Busy right now/).waitFor()
    assert.deepEqual(posts[0],posts[1])
    await d.locator('#pf-topic').selectOption('idea')
    reply='invalid'
    await press(d.locator('#pf-send'))
    await d.getByText(/Delivery unconfirmed/).waitFor()
    assert.notEqual(posts[1].id,posts[2].id)
    reply='private'
    await press(d.locator('#pf-send'))
    await d.getByText(/Remove private details/).waitFor()
    assert.deepEqual(posts[2],posts[3])
    assert(await d.locator('textarea').isEditable())
    assert.equal(await d.locator('textarea').inputValue(),'  Test\nwasd rtx ')
    await d.locator('textarea').fill('x'.repeat(1200))
    reply='delayed'
    await press(d.locator('#pf-send'))
    assert(await d.locator('#pf-send').isDisabled())
    await d.getByText(/Feedback sent.*[a-f0-9]{8}/).waitFor()
    assert.equal(posts.length,5)
    assert.equal(posts[4].message.length,1200)
    assert.notEqual(posts[3].id,posts[4].id)
    await cancel()
    phase='setup'
    await action('join')
    await p.locator('#name').fill('Test')
    await open(p,'#shade','Setup')
    await p.keyboard.press('Escape')
    await p.locator('#name').waitFor()
    assert.equal(await p.locator('#name').inputValue(),'Test')
    assert.equal(gamePosts,0)
    await action('close')
    await action('host')
    await p.locator('#name').fill('Test')
    await shot('setup')
    d=await open(p,'#shade','Setup')
    assert.equal(await d.locator('textarea').inputValue(),'')
    await d.locator('textarea').fill('Draft in setup')
    reply='duplicate'
    await send()
    assert.equal(posts.at(-1).screen,'setup')
    assert.equal(gamePosts,0)
    await press(p.locator('#setup [type=submit]'))
    phase='lobby'
    await open(p,'.lobby','Lobby')
    await cancel()
    await action('bot')
    await p.locator('[data-do=start]:enabled').waitFor()
    await action('start')
    phase='multiplayer'
    await p.locator('#timer').waitFor()
    await action('pause')
    d=await open(p,'#shade','Match')
    await d.locator('#pf-clock').waitFor()
    await shot('match')
    const clock=await p.locator('#timer').textContent()
    await p.waitForFunction(previous=>document.querySelector('#timer')?.textContent!==previous,clock,{timeout:3500})
    await cancel()
    await action('close')
    await p.locator('#map').focus()
    await p.keyboard.down('d')
    await p.waitForTimeout(100)
    d=await open(p,'','Match',true)
    await p.keyboard.up('d')
    await p.waitForTimeout(200)
    const sameMap=()=>p.locator('#map').evaluate(el=>{
      const pixels=el.toDataURL()
      const result=el.prior===pixels
      el.prior=pixels
      return result
    })
    await sameMap()
    const before=await p.locator('#actionbar').innerText()
    const count=gamePosts
    await p.keyboard.type('wasdrxt')
    for (const key of ['ArrowRight','ArrowLeft','Enter','Space','Escape']) await p.keyboard.press(key)
    await d.waitFor({state:'hidden'})
    assert.equal(await p.locator('#actionbar').innerText(),before)
    assert.equal(gamePosts,count)
    await p.waitForTimeout(180)
    assert(await sameMap(),'camera drift while editing or after dismissal')
    phase='results'
    await action('pause')
    await action('resign')
    await action('surrender')
    await p.locator('#shade [data-feedback=results]').waitFor()
    await open(p,'#shade','Results')
    assert.equal(await dialog(p).locator('textarea').inputValue(), 'wasdrx\n t')
    await cancel()
    phase='sandbox'
    await visit('/sandbox.html?setup')
    await open(p,'#shade','Sandbox')
    await cancel()
    await press(p.locator('label:has([name=role][value=watch])'))
    await press(p.locator('#lab-launch'))
    await p.locator('.god-header').waitFor()
    await action('pause')
    await open(p,'#shade','Sandbox')
    await cancel()
    phase='starwake chooser'
    await visit('/starwake.html')
    await p.locator('.voyage-files').waitFor()
    await shot('chooser')
    await open(p,'#inside','Starwake')
    await p.keyboard.press('Escape')
    await p.locator('.voyage-files').waitFor()
    await press(p.locator('[data-a=naval]'))
    await p.locator('#sheet').waitFor({state:'hidden'})
    await p.locator('#sea').focus()
    const coords=()=>p.locator('#coords').textContent()
    const start=await coords()
    await p.keyboard.down('d')
    await p.waitForTimeout(200)
    await open(p,'','Starwake',true)
    await p.keyboard.up('d')
    // dragBy changes the camera immediately, but #coords updates in the next scheduled paint.
    // Let that pre-dialog movement render before checking for any subsequent drift.
    await p.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))))
    const stopped=await coords()
    assert.notEqual(start,stopped)
    await p.keyboard.press('Tab')
    await p.waitForTimeout(180)
    await cancel()
    await p.waitForTimeout(200)
    assert.equal(await coords(),stopped)
    await press(p.locator('[data-a=menu]').first())
    d=await open(p,'#inside','Starwake')
    await d.locator('textarea').fill('Voyage')
    await shot('starwake')
    await send()
    assert.equal(posts.at(-1).screen,'starwake')
    phase='voyage results'
    await press(p.locator('#inside [data-a=save]'))
    const save=()=>p.evaluate(()=>localStorage.getItem('crownshoal.starwake.v1'))
    const frozen=await save()
    assert(frozen)
    for (let n=0;n<50 && await p.locator('[data-a=end]').isVisible();n++) {
      await press(p.locator('[data-a=end]'))
    }
    await p.locator('#inside h2').filter({hasText:/wins|Victory/}).waitFor()
    await open(p,'#inside','Starwake')
    await p.keyboard.type('warxt')
    await cancel()
    assert((await save())===frozen)
    phase='sandbox iframe and mission expansion'
    await visit('/sandbox.html')
    await action('solo')
    await p.locator('#setup #opponents').selectOption('1')
    const frame=p.frameLocator('#wake-view')
    await press(p.locator('#setup [type=submit]'))
    await press(p.locator('#actionbar [data-do=starwake]'))
    await action('sailAway')
    await press(frame.locator('header [data-a=menu]'))
    d=await open(frame,'#inside','Starwake')
    await d.locator('textarea').fill('Inside voyage')
    await send(frame)
    assert.equal(posts.at(-1).message,'Inside voyage')
    await open(frame,'#inside','Starwake')
    await p.keyboard.type('wasdrxt')
    await cancel(frame)
    await frame.locator('#back-to-harbor').waitFor()
    assert.deepEqual(errors,[])
    console.log('PASS',tag,'main, lobby, clock, results, sandbox watch, voyage chooser/menu/results and the expansion iframe,',posts.length,'mock posts')
  } catch(e) {console.error('FAIL',tag,phase);throw e}
  finally {await browser.close()}
}
for(const [engine,w,h] of [[chromium,1366,900],[webkit,390,844],[chromium,320,660],[webkit,1280,800]]) {
  if(!process.argv[3]||Number(process.argv[3])===w) await exercise(engine,w,h)
}
