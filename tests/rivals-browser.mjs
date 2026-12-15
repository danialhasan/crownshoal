import '../app/tools/silent-test.cjs'
import { chromium } from '../app/node_modules/playwright/index.mjs'
import assert from 'node:assert/strict'
import { pathToFileURL } from 'node:url'
const path=pathToFileURL(process.argv[2]).href
const labels={crown:'Opportunist',forge:'Industrialist',kestrel:'Expansionist',briar:'Naval specialist',rook:'Defensive',vesper:'Technologist'}
const browser=await chromium.launch({channel:'chrome',args:['--disable-background-networking']})
try {
  for(const width of [375,1280]) {
    const context=await browser.newContext({viewport:{width,height:820},reducedMotion:'reduce',serviceWorkers:'block'})
    const errors=[]
    await context.route('**/*',route=>{
      if (!route.request().url().startsWith('file:')) {errors.push('external request');return route.abort()}
      return route.continue()
    })
    const p=await context.newPage()
    p.setDefaultTimeout(15000)
    p.on('pageerror',e=>errors.push(e.message))
    const hit=id=>p.locator('[data-do="'+id+'"]:visible').first().click()
    await p.goto(path)
    await hit('sandbox')
    assert.equal(await p.locator('#laboratory [name=lineup]:checked').inputValue(),'mixed')
    await p.goto(path)
    await p.reload()
    await hit('solo')
    assert.equal(await p.locator('#setup [name=lineup]:checked').inputValue(),'mixed')
    for(const [key,label] of Object.entries(labels)){
      await p.locator('input[name=lineup][value='+key+']').check()
      assert((await p.locator('#rival-detail').innerText()).includes(label))
    }
    await p.evaluate(()=>document.fonts.ready)
    const clipped=await p.locator('.rival-options span').evaluateAll(els=>els.filter(e=>e.scrollWidth>e.clientWidth+1).map(e=>e.innerText))
    assert.deepEqual(clipped,[])
    if(width>400) await p.locator('input[name=lineup][value=mixed]').check()
    await p.locator('#setup #opponents').selectOption(width>400?'6':'1')
    await p.locator('#setup button[type=submit]').click()
    const getStyles=async()=>{
      await p.locator('#map').waitFor()
      await hit('standings')
      await p.locator('.rival-label').first().waitFor()
      return (await p.locator('.rival-label').allInnerTexts()).sort()
    }
    const styles=await getStyles()
    assert.equal(styles.length,width>400?6:1)
    for (const label of width>400?Object.values(labels):['Technologist']) assert(styles.some(s=>s.includes(label)))
    await p.reload()
    assert.deepEqual(await getStyles(),styles)
    assert.deepEqual(errors,[])
    console.log('PASS',width,'Sandbox, six solo choices, start, standings and reload')
    await context.close()
  }
} finally {await browser.close()}
