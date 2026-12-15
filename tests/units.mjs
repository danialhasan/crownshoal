import '../app/tools/silent-test.cjs'
import { chromium, webkit } from '../app/node_modules/playwright/index.mjs'
import { mkdirSync } from 'node:fs'
import assert from 'node:assert/strict'
const root=new URL(process.argv[2])
const local=root.hostname==='127.0.0.1' && root.protocol==='http:'
assert.equal(root.href,root.origin+'/')
if(!local)assert.match(root.href,/^https:\/\/crownshoal[.][a-z0-9-]+[.]workers[.]dev\/$/)
const url=root.href+'sandbox.html'
const out='proof/units/'+(local?'local':'published')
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
 p.on('pageerror',e=>{console.log(e.message.slice(0,150));errors.push(e.name)})
 p.setDefaultTimeout(11500)
 const btn=(key)=>p.locator('[data-do="'+key+'"]:visible').first()
 const hit=key=>width<800?btn(key).tap():btn(key).click()
 const shot=id=>p.screenshot({path:out+'/'+width+'-'+id+'.png'})
 const capture=async key=>{await p.waitForTimeout(210);await shot(key)}
 const full=async key=>{const b=await btn(key).boundingBox(); assert(b&&b.x>=-1&&b.x+b.width<=width+1&&b.y>=-1&&b.y+b.height<=height+1,key+' outside screen')}
 const fit=async()=>assert.equal(await p.evaluate(()=>[document.documentElement,...document.querySelectorAll('.panel-scroll,.unit-book,.unit-book article')].some(e=>e.scrollWidth>e.clientWidth+1)),false)
 const info=()=>p.evaluate(()=>[...document.querySelectorAll('[data-do]')].filter(n=>n.getClientRects().length>0).map(n=>n.dataset.do.replace(/-[a-z0-9]{5,}$/,'-…')).slice(-25))
 try {
  await p.goto(url+'?units')
  assert(await p.evaluate(()=>window.__silentTrial&&!window.AudioContext))
  await p.locator('#shade [data-do=solo]').waitFor()
  await p.evaluate(()=>document.fonts.ready)
  for(const [tab,n] of [['air',4],['land',14],['sea',2],['space',0]]){
    await p.locator('#shade [data-do="unitBook-'+tab+'"]').click()
    assert.equal(await p.locator('[data-sample] canvas').count(),n)
    await capture(tab)
    await fit()
  }
  await p.locator('#shade [data-do=solo]').click()
  await p.locator('#setup #opponents').selectOption('1')
  assert.equal(await p.locator('#era').inputValue(),'ready')
  await p.locator('#setup #mode').selectOption('conquest')
  await p.locator('#setup #logistics').selectOption('on')
  await p.locator('#setup [type=submit]').click()
  const ready=async()=>{
    await p.locator('#actionbar [data-do=end]:enabled').waitFor({timeout:30000})
    await p.locator('#saving').waitFor({state:'detached'})
    await p.locator('#status [data-do="unitBook-space"]').waitFor()
    assert(/^#[A-Z2-9]{6}$/.test(new URL(p.url()).hash))
  }
  await ready()
  assert.match(await p.locator('#status').innerText(),/9\s*\/\s*10/)
  await capture('open')
  await full('unitBook-space')
  await hit('pause')
  await hit('doctrine')
  await capture('looks')
  await fit()
  assert.equal(await p.locator('.uniform-art canvas').count(),9)
  const selected=()=>p.locator('.uniform-row.selected').getAttribute('data-do')
  const original=await selected()
  assert(original)
  const alternate=original==='chooseLook-western'?'chooseLook-eastern':'chooseLook-western'
  const scheme=async key=>p.locator('[data-do="'+key+'"] canvas').first().evaluate(c=>c.toDataURL())
  const chosenPlane=await scheme(alternate)
  assert.notEqual(await scheme(original),chosenPlane)
  await hit(alternate)
  await btn('chooseLook-western').waitFor({state:'hidden'})
  await hit('unitBook-air')
  await btn('doctrine').waitFor()
  const plane=()=>p.locator('[data-sample="jet"] canvas').evaluate(c=>c.toDataURL())
  assert((await plane())===chosenPlane)
  await capture('dressed')
  await hit('doctrine')
  assert.equal(await selected(),alternate)
  await p.reload()
  await hit('pause')
  await hit('doctrine')
  assert.equal(await selected(),alternate)
  await hit('close')
  await hit('unitBook-space')
  await capture('survey')
  await hit('unitZone-1')
  await hit('unitZone-2')
  const beforeSurvey=await p.locator('#status .purse').innerText()
  await hit('unitSector-2')
  await p.waitForFunction(old=>document.querySelector('#status .purse')?.innerText!==old,beforeSurvey)
  await ready()
  await p.reload()
  await ready()
  await hit('unitBook-space')
  assert.match(await p.locator('.survey-action').innerText(),/at survey time/)
  await capture('after-survey')
  for (const [tab,n] of [['land',5],['sea',1],['air',3]]) {
    await p.locator('#shade [data-do="unitBook-'+tab+'"]').click()
    assert.equal(await p.locator('.specimen [data-do^=focus-]').count(),n)
    await fit()
  }
  await hit('unitRecruit-plane')
  await btn('train-plane').waitFor()
  for(const [branch,n] of [['air',4],['sea',2],['land',14],['all',20]]){
    await hit('branch-'+branch)
    assert.equal(await p.locator('.recruit:visible').count(),n)
    await fit()
    if(branch==='air') await capture('recruit')
  }
  await hit('branch-air')
  await hit('train-plane')
  await p.waitForFunction(()=>/10\s*\/\s*10/.test(document.querySelector('#status').innerText))
  // Compact screens replace the tools with details while a unit is selected.
  await p.locator('#saving').waitFor({state:'detached'})
  await p.reload()
  await ready()
  await hit('unitBook-air')
  assert.equal(await p.locator('.specimen [data-do^=focus-]').count(),4)
  await capture('crew')
  assert.deepEqual(errors,[])
  assert.deepEqual(requests,[])
  console.log('PASS 20-unit guide, all eight starters, doctrine, survey, train, reload',width)
 }catch(e){console.log(await info());await shot('debug');throw e}
}finally{await browser.close()}
}

