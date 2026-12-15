// Play through the online handoff with three isolated browsers on a disposable Worker.
import '../app/tools/silent-test.cjs'
import { chromium } from '../app/node_modules/playwright/index.mjs'
import assert from 'node:assert/strict'
import {setTimeout as sleep} from 'node:timers/promises'
const url = new URL(process.argv[2])
assert.equal(url.hostname,'127.0.0.1')
assert.equal(url.protocol,'http:')
const browser = await chromium.launch({channel:'chrome',headless:true,args:['--mute-audio','--disable-background-networking']})
const errors = []
async function open(link, mobile=false) {
  const context = await browser.newContext({viewport: mobile?{width:390,height:844}:{width:1366,height:850},hasTouch:mobile,isMobile:mobile,serviceWorkers:'block'})
  await context.route('**/*', route => new URL(route.request().url()).origin===url.origin ? route.continue():route.abort())
  await context.addInitScript(() => {
    localStorage.setItem('th-sound','off')
    let text=''
    Object.defineProperty(navigator,'clipboard',{value:{async writeText(s){text=s},async readText(){return text}}})
  })
  const page = await context.newPage()
  page.on('pageerror', error=>errors.push(error.name))
  page.setDefaultTimeout(12500)
  await page.goto(link)
  assert(await page.evaluate(()=>!!window.__silentTrial))
  return page
}
const press = (page,action) => page.locator('[data-do="'+action+'"]:visible').first().click()
async function enter(p,name) {
  await p.locator('#name').fill(name)
  await p.locator('#setup button[type=submit]').click()
  await p.locator('#members').waitFor()
}
const end = p=>p.locator('#actionbar [data-do=end]:enabled')
const players = p=>p.locator('#actionbar [data-do=standings]').click()
const close = p=>p.keyboard.press('Escape')
let phase='opening'
try {
  const host = await open(url.href)
  await press(host,'host')
  await enter(host,'Wave')
  await press(host,'copy')
  await host.waitForFunction(async()=>!!(await navigator.clipboard.readText()))
  const invite = await host.evaluate(()=>navigator.clipboard.readText())
  assert.equal(new URL(invite).origin,url.origin)
  const second = await open(invite,true)
  await enter(second,'Fern')
  await host.locator('#members [role=listitem]').nth(1).waitFor()
  await press(host,'bot')
  await second.locator('#members [role=listitem]').nth(2).waitFor()
  await press(second,'ready')
  await host.locator('[data-do=start]:enabled').click()
  await second.locator('#status .identity').waitFor()
  phase='proposal'
  await players(host)
  await press(host,'inviteBot')
  await host.locator('#guestName').fill('Rain')
  const bot = Number(await host.locator('#botSeat').inputValue())
  assert.equal(await host.locator('#botSeat option').count(),1)
  await host.locator('#frontier-form [type=submit]').click()
  const link=await host.locator('#transferUrl').inputValue()
  assert(new URL(link).origin===url.origin && link.endsWith('.bot-'+bot))
  await host.getByRole('button',{name:'View vote',exact:true}).click()
  assert.match(await host.locator('.expansion-vote').innerText(),/Take over House/)
  await close(host)
  phase='private check-in'
  const guest=await open(link,true)
  await press(guest,'joinBot-'+bot)
  const waiting=guest.locator('[data-waiting-expansion]')
  await waiting.waitFor()
  assert.match(await waiting.innerText(),/1 of 2 players approved/)
  assert(!guest.url().includes('.bot-'))
  assert.equal(await guest.locator('#status .identity').count(),0)
  await guest.reload()
  await waiting.waitFor()
  phase='consent'
  await players(second)
  const vote=second.locator('.expansion-vote')
  await vote.getByText(/Guest ready/).waitFor()
  assert.match(await vote.innerText(),/Rain · Take over House/)
  assert(!await vote.locator('[data-do=inviteBot], #transferUrl').count())
  await vote.locator('[data-do^=approveExpansion]').tap()
  await vote.getByText('The guest takes over next round.').waitFor()
  await waiting.getByText(/Everyone agreed/).waitFor()
  await close(second)
  phase='round boundary'
  const until=Date.now()+50000
  while(await waiting.isVisible() && Date.now()<until){
    for(const page of [host,second]){
      if(await end(page).isVisible() && await page.locator('#status .identity small').filter({hasText:/Round 1\b/}).count()){
        await end(page).click()
        await end(page).waitFor({state:'hidden'})
      }
    }
    await sleep(180)
  }
  await guest.locator('#status .identity').waitFor()
  assert.match(await guest.locator('#status .identity small').innerText(),/Round 2\b/)
  await guest.reload()
  await guest.locator('#status .identity').waitFor()
  for(const page of [host,second,guest]){
    await players(page)
    await page.locator('.playername h3').filter({hasText:page===guest?'Rain (you)':'Rain'}).waitFor()
    assert.equal(await page.locator('.playername h3').count(),3)
    assert.equal(await page.locator('.expansion-vote,[data-do=inviteBot]').count(),0)
    assert(await page.evaluate(()=> document.documentElement.scrollWidth <= innerWidth))
  }
  assert.deepEqual(errors,[])
  console.log('PASS three browsers, consent, pending reload, same house at next round, guest reconnect and roster')
} catch(e){
  // Never print private room URLs or one-use links to test output.
  throw new Error('Guest browser test at '+phase+': '+String(e.message).replace(/https?:\/\/[^\s]+/g,'[local]').replace(/[0-9a-f]{30,}/g,'[private]').slice(0,600))
} finally {await browser.close()}
