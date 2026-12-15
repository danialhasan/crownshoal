// A fresh Strongholds match in Sandbox, including on the hosted copy. No room writes.
import '../app/tools/silent-test.cjs'
import { chromium, webkit } from '../app/node_modules/playwright/index.mjs'
import {mkdirSync} from 'node:fs'
import assert from 'node:assert/strict'
import { newGame, defaults } from '../release/src/rules.ts'
import { defaultAtlas } from '../release/src/atlas.ts'
import { nextBot } from '../release/src/world.ts'
import { strongStart } from '../release/src/strongStart.ts'

// A reproducible historic save in a disposable context. The live menu has
// no separate exercise picker. This keeps the known route coordinates stable.
function routeStart() {
 const settings={...defaults,pace:'open',atlas:defaultAtlas,era:'works',size:'vast',mode:'conquest',strongholds:true,trainingGround:true}
 const seats=[{name:'Captain',id:0,house:0,bot:false}]
 for(let i=0;i<3;i++) seats.push(nextBot(seats))
 const game=newGame(seats,settings,1)
 strongStart(game)
 return {game,settings,code:'ROUTES',rev:1,solo:true,deadline:0,host:0,seats:seats.map(s=>({...s,seenAt:Date.now()}))}
}


const root=new URL(process.argv[2])
const local=root.hostname==='127.0.0.1' && root.protocol==='http:'
assert.equal(root.href,root.origin+'/')
if(!local) assert.match(root.href,/^https:\/\/crownshoal[.][a-z0-9-]+[.]workers[.]dev\/$/)
const dir='proof/routes/'+(local?'local':'published')
mkdirSync(dir,{recursive:true,mode:0o700})
for(const [type,width,height] of [[chromium,1366,768],[webkit,390,844],[chromium,320,568],[webkit,568,320]]){
 const browser=await type.launch(type===chromium?{channel:'chrome',args:['--disable-background-networking']}:{})
 const tag=type.name()+'-'+width, errors=[], touch=width<800
 try{
  const ctx=await browser.newContext({viewport:{width,height},hasTouch:touch,isMobile:touch,reducedMotion:'reduce',serviceWorkers:'block'})
  await ctx.addInitScript(()=>{localStorage.setItem('th-sound','off');localStorage.setItem('cs-local-sound','off')})
  await ctx.route('**/*',r=>{
   const req=r.request()
   if(new URL(req.url()).origin!==root.origin||!['GET','HEAD'].includes(req.method())){
    errors.push('unexpected '+req.method())
    return r.abort()
   }
   return r.continue()
  })
  const p=await ctx.newPage()
  p.on('pageerror',e=>errors.push(e.name+': '+e.message.slice(0,86)))
  p.setDefaultTimeout(8000)
  const btn=key=>p.locator('[data-do="'+key+'"]:visible').first()
  const hit=key=>touch?btn(key).tap():btn(key).click()
  const shot=id=>p.screenshot({path:dir+'/'+tag+'-'+id+'.png'})
  const map=p.locator('#map'),details=p.locator('#details')
  const stops=()=>details.locator('.g-stop span').allTextContents()
  const point=async keys=>{
   await map.focus()
   for(const key of keys)await p.keyboard.press('Arrow'+key)
   await p.keyboard.press('Enter')
  }
  const check=async name=>{
   await p.evaluate(()=>new Promise(ok=>requestAnimationFrame(()=>requestAnimationFrame(ok))))
   await shot(name)
   assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1),false)
   const clipped=await details.locator('.g-stop').evaluateAll(nodes=>nodes.filter(n=>n.clientWidth&&n.scrollWidth>n.clientWidth+2).length)
   assert.equal(clipped,0)
  }
  try{
   await p.goto(root.href+'sandbox.html?prepare')
   assert(await p.evaluate(()=>!!window.__silentTrial&&!window.AudioContext&&!window.webkitAudioContext))
   const save=routeStart()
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
   await hit('group:start')
   await hit('campaign')
   await p.locator('[data-campaign="launch"]').uncheck()
   await p.locator('[data-campaign="cities"]').uncheck()
   await hit('campaignApprove')
   await p.locator('.cp-desk').waitFor({state:'detached'})
   await hit('group:start')
   await hit('group:view:1')
   await hit('group:edit')
   await hit('group:retarget')
   await hit('group:job:move')
   await point(['Left','Left','Left','Left','Down'])
   await p.evaluate(()=>document.fonts.ready)
   await btn('group:more').waitFor()
   await check('division')
   await hit('group:more')
   await point(['Right','Down','Down','Down'])
   await btn('group:stop:1').waitFor()
   const pins=await stops()
   assert.equal(pins.length,2)
   assert.notEqual(pins[0],pins[1])
   await hit('group:stop:1')
   await hit('group:earlier')
   assert.deepEqual(await stops(),pins.slice().reverse())
   await hit('group:save')
   await btn('group:pin:1:0').waitFor()
   await check('orders')
   await hit('group:pin:1:0')
   await hit('group:doneStop')
   await hit('group:cancel')
   await map.focus()
   await p.keyboard.press('r')
   await p.locator('[data-do^="group:route:"]:visible').first().click()
   await point(['Left','Left','Left','Left','Up','Up','Up','Up','Up'])
   await hit('group:more')
   await point(['Right','Right','Down','Down','Down'])
   await btn('group:stop:1').waitFor()
   assert.match(await details.innerText(),/Leaves Pinewatch/)
   await check('route')
   await hit('group:stop:1')
   await hit('group:changeStop')
   await point(['Up'])
   await btn('group:stop:1').waitFor()
   const draft=await stops()
   assert.equal(draft.length,2)
   await hit('group:stop:1')
   await hit('group:earlier')
   assert.deepEqual(await stops(),[draft[1],draft[0]])
   await hit('group:stop:0')
   await hit('group:removeStop')
   assert.deepEqual(await stops(),[draft[0]])
   await hit('group:more')
   await point(['Right','Down'])
   await btn('group:stop:1').waitFor()
   const final=await stops()
   assert.equal(final.length,2)
   await hit('group:save')
   await btn('group:start').waitFor()
   await p.reload()
   await btn('group:start').waitFor()
   await hit('group:start')
   await btn('group:pin:2:1').waitFor()
   await check('saved')
   await hit('group:pin:1:0')
   await hit('group:doneStop')
   assert.deepEqual(await stops(),pins.slice().reverse())
   await hit('group:cancel')
   await hit('group:start')
   await hit('group:view:2')
   await btn('group:dispatch').waitFor()
   assert.deepEqual(await stops(),final)
   assert.match(await details.innerText(),/1 ready/)
   await hit('group:dispatch')
   await p.waitForFunction(()=>document.querySelector('#details')?.innerText.includes('0 ready'))
   assert(await btn('group:dispatch').isDisabled())
   await check('sent')
   assert.deepEqual(errors,[])
   console.log('PASS',tag,'division and unit queues, reload, dispatch')
  }catch(error){
   await shot('failure')
   console.error(tag,errors,(await details.innerText()).slice(0,220),await p.locator('[data-do]:visible').evaluateAll(nodes=>nodes.map(n=>n.dataset.do.split('-')[0]).slice(-18)))
   throw error
  }
 }finally{await browser.close()}
}
