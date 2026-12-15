// Run with node --experimental-strip-types tests/route-confirmation.mjs after building the client.
// Serve the compiled UI entirely through Playwright. Capture the label drawn on the map
// and the actual order sent through the client, without adding hooks to the game.
import '../app/tools/silent-test.cjs'
import { chromium } from '../app/node_modules/playwright/index.mjs'
import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { resolve } from 'node:path'
import { make } from './routeFixture.mts'
import { project } from '../release/src/view.ts'
import { apply } from '../release/src/rules.ts'

const origin = 'https://route.invalid'
const dist = fileURLToPath(new URL('../app/dist/', import.meta.url))
const browser = await chromium.launch({channel:'chrome', args:['--disable-background-networking']})

async function check(scenario) {
  const { g, u, at, city, reveal } = make()
  const old = at(-5,-5)
  old.owner = null
  delete old.city
  city(0,0,0)
  u.at = at(-1,0).id
  if (scenario === 'skipped') u.skipTurn = g.turn
  if (scenario === 'claim') city(-1,0,1)
  reveal()
  const seats = g.players.map(({id, name, house, bot}) => ({id, name, house, bot, seenAt:Date.now()}))
  const state = {game:g, seats, settings:g.settings, solo:true, code:'ROUTES', host:0, rev:1, deadline:0}
  const actions = [], errors = []
  const ctx = await browser.newContext({viewport:{width:1240,height:840}, reducedMotion:'reduce', serviceWorkers:'block'})
  try {
    await ctx.addInitScript(button => {
      localStorage.setItem('th-sound','off')
      localStorage.setItem('crown-turn-tips','off')
      if (button) localStorage.setItem('crown-move-confirm','button')
      const draw = CanvasRenderingContext2D.prototype.fillText
      CanvasRenderingContext2D.prototype.fillText = function(text, ...args) {
        if (this.canvas.id === 'map' && / · (Review|Click sends · Shift reviews)$/.test(text)) window.routeLabel = text
        return draw.call(this, text, ...args)
      }
    }, scenario === 'enable')
    await ctx.route('**/*', route => {
      const request = route.request(), url = new URL(request.url())
      assert.equal(url.origin, origin)
      if (url.pathname === '/api' && request.method() === 'POST') {
        const message = request.postDataJSON()
        if (message.op === 'poll') return route.fulfill({status:204})
        if (message.op === 'play') {
          actions.push(message.action)
          apply(g, 0, message.action)
          state.rev++
        } else assert.equal(message.op, 'create')
        return route.fulfill({json:{room:project(state, 0, Date.now())}})
      }
      const path = resolve(dist, '.' + (url.pathname === '/' ? '/index.html' : url.pathname))
      if (!['GET','HEAD'].includes(request.method()) || !path.startsWith(dist) || !existsSync(path)) return route.fulfill({status:404})
      return route.fulfill({path})
    })
    const page = await ctx.newPage()
    page.on('pageerror', error => errors.push(error.message))
    page.setDefaultTimeout(4000)
    const button = name => page.locator('[data-do="'+name+'"]:visible').first()
    await page.goto(origin + '/')
    await button('solo').click()
    assert(await page.evaluate(() => window.__silentTrial && !window.AudioContext && !window.webkitAudioContext))
    await page.locator('#setup [type=submit]').click()
    await page.locator('#map').waitFor()
    // Home is centered. Scout at (-1,0), destination at (3,1).
    await page.mouse.click(scenario === 'claim' ? 579 : 561, 365)
    const route = button('group:route:' + u.id)
    await route.waitFor()
    if (scenario !== 'passive') await route.click()
    const hover = async send => {
      await page.evaluate(() => { window.routeLabel = '' })
      await page.mouse.move(738,560)
      await page.waitForFunction(() => !!window.routeLabel)
      const label = await page.evaluate(() => window.routeLabel)
      assert.equal(label.endsWith('Click sends · Shift reviews'), send, scenario + ' displayed ' + label)
    }
    if (scenario === 'enable' || scenario === 'disable') {
      await hover(scenario === 'disable')
      await page.keyboard.press('l')
      await page.locator('#display-confirm').selectOption(scenario === 'enable' ? 'tile' : 'button')
      await button('close').click()
    }
    const send = scenario === 'normal' || scenario === 'enable'
    await hover(send || scenario === 'shift')
    if (scenario === 'shift') await page.keyboard.down('Shift')
    const response = send && page.waitForResponse(res => res.url() === origin + '/api' && res.request().postDataJSON()?.op === 'play')
    await page.mouse.click(738,560)
    if (send) {
      await response
      assert.equal(actions.length, 1)
      assert.equal(actions[0].type, 'groupOrder')
      assert.equal(actions[0].dispatch, true)
      assert.deepEqual(actions[0].order.targets, [at(3,1).id])
    } else {
      await button('group:save').waitFor()
      if (scenario === 'passive') {
        await button('group:cancel').click()
        await route.waitFor()
      }
      assert.deepEqual(actions, [])
    }
    assert.deepEqual(errors, [])
    console.log('Route confirmation passed', scenario)
  } finally { await ctx.close() }
}
try {
  for (const scenario of ['normal','disable','enable','skipped','claim','shift','passive']) await check(scenario)
} finally { await browser.close() }
