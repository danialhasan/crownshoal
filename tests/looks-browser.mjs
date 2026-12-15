// Exercise a real local room, with separate browser identities and phone layout.
import '../app/tools/silent-test.cjs'
import { chromium } from '../app/node_modules/playwright/index.mjs'
import assert from 'node:assert/strict'
const base=new URL(process.argv[2] || 'http://127.0.0.1:47995/')
assert.equal(base.hostname,'127.0.0.1')
assert.equal(base.protocol,'http:')
const browser=await chromium.launch({channel:'chrome',headless:true,args:[
  '--mute-audio','--disable-background-networking','--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1'
]})
const errors=[]
const pages=[]
const btn=(p,key)=>p.locator('[data-do="'+key+'"]:visible').first()
const tap=async(p,key)=>btn(p,key).click()
const waitBoard=async p=>p.locator('#actionbar [data-do=standings]').waitFor()
async function open(url,mobile) {
  assert.equal(new URL(url).origin,base.origin)
  const context=await browser.newContext({
    viewport:mobile?{width:375,height:750}:{width:1280,height:800},
    isMobile:mobile,hasTouch:mobile,serviceWorkers:'block'
  })
  await context.route('**/*',r=>new URL(r.request().url()).origin===base.origin?r.continue():r.abort())
  await context.routeWebSocket('**/*',ws=>new URL(ws.url()).origin===base.origin.replace('http:','ws:')?ws.connectToServer():ws.close())
  await context.addInitScript(()=>localStorage.setItem('th-sound','off'))
  const p=await context.newPage()
  pages.push(p)
  p.setDefaultTimeout(10000)
  p.on('pageerror',e=>errors.push(e.name))
  await p.goto(url)
  assert(await p.evaluate(()=>!!window.__silentTrial&&!window.AudioContext&&!window.webkitAudioContext))
  if(!mobile) await tap(p,'host')
  await p.locator('#name').fill(mobile?'Plover':'Osprey')
  await p.locator('#setup button[type=submit]').click()
  await p.locator('#members').waitFor()
  return p
}
const current=async(p,on=true)=>{
  await p.locator('#actionbar [data-do=end]:enabled').waitFor({state:on?'visible':'hidden'})
}
async function menu(p,allowed) {
  await tap(p,'pause')
  await tap(p,'doctrine')
  await p.locator('.uniform-row.selected').waitFor()
  assert.equal(await p.locator('.uniform-row:enabled').count(),allowed?2:0)
  assert.equal(await p.locator('.uniform-art canvas').count(),9)
  assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
  return p.locator('.uniform-row.selected strong').innerText()
}
const people=async p=>{
  await p.locator('#actionbar [data-do=standings]').click()
  await p.locator('[data-uniform="1"]').waitFor()
  assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
}
const shown=async(p,s)=>{
  await p.locator('[data-uniform]').filter({hasText:new RegExp('^'+s+'$')}).first().waitFor()
}
const choose=async(p,s)=>{
  await tap(p,'chooseLook-'+s.toLowerCase())
  await p.locator('.uniform-row').first().waitFor({state:'hidden'})
}
try {
  const host=await open(base.href,false)
  assert(/^#[A-Z2-9]{6}$/.test(new URL(host.url()).hash))
  const guest=await open(host.url(),true)
  await tap(guest,'ready')
  await tap(host,'start')
  await Promise.all(pages.map(waitBoard))
  await host.locator('#status .identity small').filter({hasText:/Round 1\b/}).waitFor()
  const lead=await host.locator('#actionbar [data-do=end]:enabled').isVisible()?host:guest
  const peer=lead===host?guest:host
  await Promise.all([current(lead),current(peer,false)])
  const [first,second]=await Promise.all([menu(lead,true),menu(peer,false)])
  assert.notEqual(first,second)
  const next=['Western','Eastern','European'].find(s=>s!==first && s!==second)
  assert(next)
  await tap(peer,'close')
  await people(peer)
  await shown(peer,first)
  await shown(peer,second)
  await choose(lead,next)
  await shown(peer,next)
  await shown(peer,second)
  assert.equal((await peer.locator('[data-uniform]').allInnerTexts()).includes(first),false)
  await peer.reload()
  await waitBoard(peer)
  await people(peer)
  await shown(peer,next)
  await tap(peer,'close')
  await lead.reload()
  await waitBoard(lead)
  assert.equal(await menu(lead,true),next)
  await tap(lead,'close')
  console.log('PASS appearance arrived on the waiting screen and survived two reconnects')
  for(let r=1;r<=5;r++){
    await lead.locator('#status .identity small').filter({hasText:new RegExp('Round '+r+'\\b')}).waitFor()
    await current(lead)
    if(r===5){
      assert.equal(await menu(lead,true),next)
      await choose(lead,first)
    }
    await tap(lead,'end')
    await current(peer)
    if(r===5){
      assert.equal(await menu(lead,false),first)
      assert.match(await lead.locator('.uniform-time').innerText(),/locked/)
      await tap(lead,'close')
      assert.equal(await menu(peer,true),second)
      await choose(peer,first) // both seats can share a look without changing house colors
    }
    await tap(peer,'end')
    await current(lead)
  }
  for(const p of pages) {
    await p.reload()
    await p.locator('#status .identity small').filter({hasText:/Round 6\b/}).waitFor()
    assert.equal(await menu(p,false),first)
    assert.match(await p.locator('.uniform-time').innerText(),/locked/)
    await tap(p,'close')
    await people(p)
    assert.deepEqual(await p.locator('[data-uniform]').allInnerTexts(),[first,first])
  }
  assert.deepEqual(errors,[])
  console.log('PASS each player locked only after finishing their own fifth turn')
} finally {await browser.close()}
