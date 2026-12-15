// Always use forged reports in a disposable local Worker. Never send a player's game data.
import '../app/tools/silent-test.cjs'
import { chromium, webkit } from '../app/node_modules/playwright/index.mjs'
import assert from 'node:assert/strict'
import { mkdirSync } from 'node:fs'
const base=new URL(process.argv[2])
assert(base.hostname==='127.0.0.1'&&base.protocol==='http:'&&base.href===base.origin+'/')
mkdirSync('proof/feedback-browser',{recursive:true})
const failures=[]
for (const [engine,width,height] of [[chromium,1366,900],[webkit,390,844],[chromium,320,670]]) {
 const browser=await engine.launch({headless:true,...(engine===chromium?{channel:'chrome',args:['--mute-audio','--disable-background-networking']}:{})})
 try {
   const context=await browser.newContext({viewport:{width,height},isMobile:width<500,hasTouch:width<500,serviceWorkers:'block'})
   const errors=[],requests=[]
   await context.route('**/*',r=>{
     if(new URL(r.request().url()).origin!==base.origin){errors.push('Unexpected request');return r.abort()}
     return r.continue()
   })
   const page=await context.newPage()
   page.setDefaultTimeout(8000)
   page.on('pageerror',e=>errors.push(e.name))
   const press=e=>width<500?e.tap():e.click()
   for(const [url,screen] of [['Release-Notes.html','notes'],['','home']]){
     await page.goto(base.href+url)
     const open=page.locator('[data-feedback="'+screen+'"]:visible').first()
     await press(open)
     await page.locator('#pf-topic').selectOption('idea')
     const field=page.locator('#pf-message')
     await field.fill('Could the lobby explain how to change the timer?')
     if(screen==='notes'){
       await page.screenshot({path:'proof/feedback-browser/notes-'+width+'.png'})
       await page.keyboard.press('Escape')
       await press(open)
       assert.match(await field.inputValue(),/timer/)
     }
     const [response]=await Promise.all([page.waitForResponse(r=>r.url()===base.origin+'/feedback'),press(page.locator('#pf-send'))])
     const headers=await response.request().allHeaders()
     const payload=response.request().postDataJSON()
     console.log(engine.name(),width,screen,response.status(),'verified origin',headers.origin===base.origin,'referrer',!!headers.referer)
     assert.equal(response.status(),201)
     assert.equal(headers.origin,base.origin)
     assert(!headers.referer&&!headers.cookie&&!headers.authorization)
     assert.deepEqual(Object.keys(payload).sort(),['category','id','message','screen','version'])
     assert.equal(payload.screen,screen);assert.equal(payload.version,'2.8.0')
     const receipt=payload.id.slice(0,8)
     assert.deepEqual(await response.json(),{ok:true,receipt})
     if(screen==='notes'){
       const duplicate=await page.evaluate(async data=>{
         const r=await fetch('/feedback',{method:'POST',mode:'cors',credentials:'omit',redirect:'error',referrerPolicy:'no-referrer',
           headers:{'Content-Type':'application/json'},body:JSON.stringify(data)})
         return {status:r.status,body:await r.json()}
       },payload)
       assert.deepEqual(duplicate,{status:200,body:{ok:true,receipt}})
     }
     await page.getByText('Feedback sent. Thank you! Receipt '+receipt,{exact:true}).waitFor()
     assert(!requests.includes(payload.id));requests.push(payload.id)
     await press(page.locator('#pf-close'))
     await press(open);assert.equal(await field.inputValue(),'')
     await press(page.locator('#pf-close'))
   }
   await page.goto(base.href+'sandbox.html')
   await press(page.locator('[data-do="solo"]:visible').first())
   await page.locator('#setup #opponents').selectOption('1')
   await press(page.locator('#setup [type=submit]'))
   await press(page.locator('#actionbar [data-do=starwake]'))
   await press(page.locator('[data-do=sailAway]'))
   const frame=page.frameLocator('#wake-view')
   await press(frame.locator('header [data-a=menu]'))
   await press(frame.locator('#inside [data-feedback]').first())
   await frame.locator('#pf-message').fill('The voyage chooser could show the pace of each voyage.')
   const [iframeResponse]=await Promise.all([page.waitForResponse(r=>r.url()===base.origin+'/feedback'),press(frame.locator('#pf-send'))])
   const inner=iframeResponse.request()
   assert.equal(inner.postDataJSON().screen,'starwake')
   assert.equal(iframeResponse.status(),201)
   const h=await inner.allHeaders()
   assert.equal(h.origin,base.origin)
   assert(!h.cookie&&!h.referer)
   await frame.getByText(/Feedback sent/).waitFor()
   console.log(engine.name(),width,'embedded Starwake',iframeResponse.status())
   assert.deepEqual(errors,[])
 } catch(err) { failures.push(engine.name()+' '+width+' '+err.message.slice(0,180)) } finally {await browser.close()}
}
assert.deepEqual(failures,[])
