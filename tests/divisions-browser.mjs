// A fresh synthetic game per run. Only loopback receives game commands.
import '../app/tools/silent-test.cjs'
import { chromium, webkit } from '../app/node_modules/playwright/index.mjs'
import {mkdirSync} from 'node:fs'
import assert from 'node:assert/strict'
const root=new URL(process.argv[2]),local=root.hostname==='127.0.0.1' && root.protocol==='http:'
assert.equal(root.href,root.origin+'/')
if(!local) assert.match(root.href,/^https:\/\/crownshoal[.][a-z0-9-]+[.]workers[.]dev\/$/)
const dir='proof/divisions/'+(local?'local':'published')
mkdirSync(dir,{recursive:true,mode:0o700})
const games=[
 [chromium,1366,768,'conquest'],[webkit,390,844,'score'],
 [chromium,320,568,'beacon'],[webkit,568,320,'conquest'],
]
async function test([engine,width,height,mode]){
 const tag=engine.name()+'-'+width+'-'+mode
 const browser=await engine.launch(engine===chromium?{channel:'chrome',args:['--disable-background-networking']}:{}),touch=width<1000
 const errors=[],posted=[]
 let phase='create',p,failed=false
 try{
  const ctx=await browser.newContext({viewport:{width,height},hasTouch:touch,isMobile:touch,reducedMotion:'reduce',serviceWorkers:'block'})
  await ctx.addInitScript(()=>{localStorage.setItem('th-sound','off');localStorage.setItem('cs-local-sound','off')})
  await ctx.route('**/*',route=>{
   const req=route.request(),url=new URL(req.url())
   if(url.origin!==root.origin||(!local&&!['GET','HEAD'].includes(req.method()))) {
    errors.push('unexpected '+req.method())
    return route.abort()
   }
   if(url.pathname==='/api'&&req.method()==='POST'){
    const data=req.postDataJSON()
    if(data.op==='play'){
     posted.push(data.action.type)
     if(failed&&data.action.type==='approvePlan')return route.abort('failed')
    }
   }
   return route.continue()
  })
  p=await ctx.newPage()
  p.on('pageerror',e=>errors.push(e.name+': '+e.message.slice(0,86)))
  p.setDefaultTimeout(14000)
  const btn=id=>p.locator('[data-do="'+id+'"]:visible').first()
  const tap=el=>touch?el.tap():el.click()
  const hit=id=>tap(btn(id))
  const option=id=>p.locator('[data-campaign="'+id+'"]')
  const shot=id=>p.screenshot({path:dir+'/'+tag+'-'+id+'.png'})
  const bill=p.locator('.cp-ledger li')
  const ready=async()=>{
   await btn('campaignApprove').waitFor()
   assert(await p.locator('#toast').evaluate(el=>el.classList.contains('show') ||
    getComputedStyle(el).visibility==='hidden' || Number(getComputedStyle(el).opacity)===0), 'dismissed map notice overlaps review')
   await p.evaluate(()=>document.fonts.ready)
   await p.evaluate(()=>new Promise(ok=>requestAnimationFrame(()=>requestAnimationFrame(ok))))
   const overflow=await p.locator('.cp-desk').evaluate(el=>{
    const checks=[el,el.closest('.panel-scroll'),...el.querySelectorAll('.btn,.cp-ledger,.cp-options,.cp-footer,.cp-step,.cp-check,.cp-row')]
    return checks.filter(e=>e&&e.clientWidth>0&&e.scrollWidth>e.clientWidth+2).map(e=>[e.className,e.clientWidth,e.scrollWidth])
   })
   assert.deepEqual(overflow,[],tag+' horizontal clipping '+JSON.stringify(overflow))
  }
  await p.goto(root.href+(local?'':'sandbox.html'))
  assert(await p.evaluate(()=>!!window.__silentTrial&&!window.AudioContext&&!window.webkitAudioContext))
  assert.equal(await btn('drillGame').count(),0)
  await hit('solo')
  await p.locator('#name').fill('Rae')
  await p.locator('#setup #mode').selectOption(mode)
  await tap(p.locator('#setup button[type=submit]'))
  await btn('tipFocus').waitFor({timeout:24000})
  phase='discover'
  await hit('group:start')
  await btn('campaign').waitFor()
  await shot('select')
  await hit('campaign')
  await ready()
  await shot('plan')
  const before=await bill.count()
  assert(before>=2&&before<=4)
  phase='choices'
  assert(await option('cities').isChecked())
  await tap(option('cities'))
  await ready()
  assert.equal(await bill.count(),2)
  assert.equal(await option('cities').isChecked(),false)
  await tap(option('launch'))
  await ready()
  assert(!/and send now/i.test(await bill.first().innerText()))
  await hit('close')
  assert.equal(posted.length,0)
  if(width>1000)await p.keyboard.press('c')
  else{await hit('keep:hq');await hit('campaign')}
  await ready()
  if(local&&width===1366){
   phase='failed approval'
   failed=true
   await hit('campaignApprove')
   await p.locator('.cp-desk').waitFor({state:'detached'})
   assert.deepEqual(posted,['approvePlan'])
   failed=false
   await p.waitForFunction(()=>!document.body.innerText.includes('Reconnecting'))
   await p.keyboard.press('c')
   await ready()
  }
  phase='approve opening'
  const manual=mode==='beacon'
  if(manual)await tap(option('cities'))
  await hit('campaignApprove')
  await p.locator('.cp-desk').waitFor({state:'detached'})
  await hit('group:start')
  await p.locator('.group-panel').waitFor()
  assert.match(await p.locator('.group-panel').innerText(),/Pinewatch/)
  await shot('groups')
  await hit('campaign')
  await p.locator('.cp-desk').waitFor()
  assert.match(await p.locator('.cp-desk').innerText(),/Plan approved/)
  assert.equal(await btn('campaignApprove').count(),0)
  await hit('close')
  phase='second turn'
  await hit('end')
  await p.waitForFunction(()=>/Round 2\b/i.test(document.body.innerText)&&!!document.querySelector('[data-do="group:start"]:enabled'),null,{timeout:35000})
  if(manual){
   assert.equal(await btn('tipCampaign').count(),0,'manual city spending should not ask for another review')
   await hit('group:start')
   await hit('campaign')
  }else if(await btn('tipCampaign').isVisible()){
   assert(/acts at turn end/i.test(await p.locator('#turn-guide').innerText()))
   await shot('shortcut')
   await hit('tipCampaign')
  }else{
   // Occupied cities take priority, and an empty review never gets a shortcut.
   assert(/rival is taking|acts at turn end/i.test(await p.locator('#turn-guide').innerText()))
   await hit('group:start')
   await hit('campaign')
  }
  await option('cities').waitFor()
  assert.equal(await option('cities').isChecked(),!manual)
  if(manual){
   assert.equal(await bill.count(),0)
   await tap(option('cities'))
  }
  await ready()
  await shot('next')
  assert((await bill.count())<=2)
  await hit('campaignFinish')
  await p.waitForFunction(()=>/Round 3\b/i.test(document.body.innerText)&&!!document.querySelector('[data-do="group:start"]:enabled'),null,{timeout:35000})
  phase='restore'
  if(local){
   await p.reload()
   await btn('group:start').waitFor()
   await hit('group:start')
   await p.locator('.group-panel').waitFor()
   assert.match(await p.locator('.group-panel').innerText(),/Pinewatch/)
   assert.deepEqual(posted.slice(width===1366?1:0),['approvePlan','end','approvePlan'])
  }
  if(mode==='score'||width===1366){
   phase='late review'
   if(local)await hit('close')
   await hit('end')
   await p.waitForFunction(()=>/Round 4\b/i.test(document.body.innerText)&&!!document.querySelector('[data-do="group:start"]:enabled'),null,{timeout:35000})
   await btn('tipCampaign').waitFor()
   const slot=p.locator('#turn-guide')
   assert.match(await slot.innerText(),/automatic division/i)
   assert(await slot.evaluate(el=>el.scrollWidth<=el.clientWidth+1))
   await shot('fourth')
   await hit('tipCampaign')
   await option('cities').waitFor()
   assert(await option('cities').isChecked())
   await tap(option('cities'))
   await hit('campaignPreference')
   await p.locator('.cp-desk').waitFor({state:'detached'})
   assert.equal(await btn('tipCampaign').count(),0)
   await hit('group:start')
   await hit('campaign')
   assert.equal(await option('cities').isChecked(),false)
   assert.equal(await bill.count(),0)
   await hit('close')
   if(local)assert.deepEqual(posted.slice(width===1366?1:0),['approvePlan','end','approvePlan','end'])
  }
  assert.deepEqual(errors,[])
  console.log(JSON.stringify({tag,opening:before,manual,verified:true,posts:posted.length}))
 }catch(e){
  if(p)await p.screenshot({path:dir+'/'+tag+'-failure.png'}).catch(()=>{})
  console.error(JSON.stringify({tag,phase,posted,errors}))
  throw e
 }finally{await browser.close()}
}
for(const row of games)if(!process.env.ONLY||+process.env.ONLY===row[1])await test(row)
