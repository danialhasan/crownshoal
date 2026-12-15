import '../app/tools/silent-test.cjs'
import { chromium, webkit } from '../app/node_modules/playwright/index.mjs'
import { mkdirSync } from 'node:fs'
import assert from 'node:assert/strict'
const root=new URL(process.argv[2])
const local=root.hostname==='127.0.0.1' && root.protocol==='http:'
assert.equal(root.href,root.origin+'/')
if(!local)assert.match(root.href,/^https:\/\/crownshoal[.][a-z0-9-]+[.]workers[.]dev\/$/)
import {fixture,token} from './unitFixture.mjs'
import {targets,dist} from '../release/src/rules.ts'
import {ownSight} from '../release/src/airCover.ts'
const url=root.href+'sandbox.html'
const out='proof/shared-play/'+(local?'local':'published')
mkdirSync(out,{recursive:true,mode:0o700})
for(const [type,width,height] of [[chromium,1366,900],[webkit,390,844],[chromium,320,568],[webkit,568,320]]){
const reduced=width<800
const browser=await type.launch(type===chromium?{channel:'chrome',args:['--disable-background-networking']}:{}),errors=[],requests=[]
try{
 const ctx=await browser.newContext({viewport:{width,height},hasTouch:width<800,isMobile:width<800,offline:url.startsWith('file:'),reducedMotion:reduced?'reduce':'no-preference'})
 await ctx.route('**/*',r=>{
  if(new URL(r.request().url()).origin!==root.origin||!['GET','HEAD'].includes(r.request().method())){
    requests.push('unexpected '+r.request().method())
    return r.abort()
  }
  return r.continue()
 })
 const p=await ctx.newPage()
 p.on('pageerror',e=>errors.push(e.message.slice(0,135)))
 p.setDefaultTimeout(9500)
 const press=el=>reduced?el.tap():el.click()
 const btn=key=>p.locator('[data-do="'+key+'"]:visible').first()
 const hit=key=>press(btn(key))
 const shot=key=>p.screenshot({path:out+'/'+width+'-'+key+'.png'})
 const status=()=>p.locator('#status').innerText()
 await p.addInitScript(()=>localStorage.setItem('cs-local-sound','off'))
 try {
  await p.goto(url+'?local')
  assert(await p.evaluate(()=>!!window.__silentTrial&&!window.AudioContext&&!window.webkitAudioContext))
  await p.locator('#name0').fill('Cedar')
  await p.locator('#name1').fill('Azure')
  await p.locator('#era').selectOption('ready')
  await p.locator('#logistics').selectOption('on')
  await press(p.locator('#setup [type=submit]'))
  for(let i=0;i<2;i++){
    await btn('reveal').waitFor()
    assert.equal(await p.locator('#map').count(),0)
    await hit('reveal')
    await btn('unitBook-air').waitFor()
    assert.match(await status(),/9\s*\/\s*10/)
    await hit('unitBook-air')
    assert.equal(await p.locator('.specimen [data-do^=focus-]').count(),3)
    await hit('close')
    await hit('unitBook-space')
    await p.locator('[data-do^=unitSector-]:enabled').waitFor()
    if(i===0){
     await press(p.locator('[data-do^=unitSector-]:enabled'))
     await p.locator('.orbital').waitFor({state:'detached'})
     await p.waitForFunction(()=>document.querySelector('#status .purse')?.innerText.includes('13'))
    }else{
     assert.doesNotMatch(await p.locator('.survey-action').innerText(),/at survey time/)
     await hit('close')
    }
    await hit('end')
  }
  await btn('reveal').waitFor()
  await p.reload()
  await btn('reveal').waitFor()
  assert.equal(await p.locator('#map').count(),0)
  // A repeatable late-game board inside the normal browser save store, never a shipped start.
  await p.goto(url+'?prepare')
  const g=fixture(),u=token(g,'jet'),v=targets(g,u).find(v=>dist(g.cells[v.at],g.cells[u.at])>ownSight(g,u))
  assert(v)
  const save={code:'CEDARS',game:g,settings:g.settings,rev:1,solo:true,host:0,deadline:0,
   seats:g.players.map(({id,name,house,bot})=>({id,name,house,bot,seenAt:Date.now()}))}
  await p.evaluate(s=>new Promise((ok,no)=>{
    const req=indexedDB.open('crownshoal-local',1)
    req.onerror=no
    req.onsuccess=()=>{const db=req.result,t=db.transaction('games','readwrite')
     t.objectStore('games').add(s);t.oncomplete=()=>{db.close();ok()};t.onabort=no}
  }),save)
  await p.goto(url+'#CEDARS')
  await hit('unitBook-air')
  await hit('focus-'+u.at)
  await p.locator('#map').focus()
  await p.keyboard.press('t')
  for(const [axis,neg,pos] of [['q','Left','Right'],['r','Up','Down']]){
    const d=g.cells[v.at][axis]-g.cells[u.at][axis]
    for(let i=0;i<Math.abs(d);i++)await p.keyboard.press('Arrow'+(d<0?neg:pos))
  }
  await p.keyboard.press('Enter')
  const attacks=p.locator('[data-do^="attack-"]:visible')
  await attacks.first().waitFor()
  assert.match(await p.locator('.sky-report').innerText(),/BVR · Seen by AWACS/)
  await shot('preview')
  await press(attacks.first())
  const result=()=>p.evaluate(()=>new Promise((ok,no)=>{
    const req=indexedDB.open('crownshoal-local',1)
    req.onerror=no
    req.onsuccess=()=>{const db=req.result,x=db.transaction('games').objectStore('games').get('CEDARS')
     x.onsuccess=()=>{db.close();ok(x.result.game.clashes?.at(-1))};x.onerror=no}
  }))
  for(let i=0;!await result()&&i<25;i++)await p.waitForTimeout(120)
  assert.equal((await result()).to,v.at)
  await p.reload()
  await btn('end').waitFor()
  assert.equal((await result()).to,v.at)
  assert.deepEqual(errors,[]);assert.deepEqual(requests,[])
  console.log('PASS shared roster',width,'pass-and-play privacy, survey, shared sight and reload')
 }catch(e){
   console.log(errors,await p.locator('[data-do]:visible').evaluateAll(nodes=>nodes.map(n=>n.dataset.do).slice(-16)))
   await shot('debug');throw e
 }
}finally{await browser.close()}
}
