// Exercise two independent seats on an isolated local Worker. No public room operations.
import '../app/tools/silent-test.cjs'
import { chromium, webkit } from '../app/node_modules/playwright/index.mjs'
import assert from 'node:assert/strict'

const base = new URL(process.argv[2])
assert.equal(base.hostname, '127.0.0.1')
assert.equal(base.protocol, 'http:')
const errors = []
const browsers = []
async function open(engine, width, url) {
  const browser = await engine.launch(engine === chromium ? {channel:'chrome'} : {})
  browsers.push(browser)
  const context = await browser.newContext({ viewport: { width, height: 844 }, hasTouch: width < 500, isMobile: width < 500, serviceWorkers: 'block' })
  await context.route('**/*', r => new URL(r.request().url()).origin === base.origin ? r.continue() : r.abort())
  await context.addInitScript(() => {
    let text = ''
    Object.defineProperty(navigator, 'clipboard', { value: { async writeText(s) { text = s }, async readText() { return text } } })
  })
  const p = await context.newPage()
  p.on('pageerror', e => errors.push(e.message))
  p.setDefaultTimeout(10000)
  await p.goto(url)
  assert(await p.evaluate(() => !!window.__silentTrial && !window.AudioContext))
  return p
}
const btn = (p, name) => p.locator('[data-do="' + name + '"]:visible').first()
async function lobby(p, name, choice) {
  await p.locator('#name').fill(name)
  await p.locator('#setup button[type=submit]').click()
  await p.locator('#members').waitFor()
  const applied = p.waitForResponse(r => r.request().method() === 'POST' && r.request().postDataJSON().op === 'eraPreference')
  await p.locator('#eraPreference').selectOption(choice)
  assert((await applied).ok())
  await p.reload()
  await p.locator('#eraPreference').waitFor()
  assert.equal(await p.locator('#eraPreference').inputValue(), choice)
}
async function research(p, pref, project) {
  await btn(p, 'study').click()
  const pane = p.locator('[data-era-panel]')
  await pane.waitFor()
  assert((await pane.textContent()).includes(project))
  await p.locator('#eraPath summary').click()
  assert.equal(await btn(p,'eraPref-' + pref).getAttribute('aria-pressed'), 'true')
  assert(await pane.evaluate(el => el.scrollWidth <= el.clientWidth + 1))
}
try {
  const host = await open(chromium, 1240, base.href)
  await btn(host, 'host').click()
  await lobby(host, 'Wave', 'E')
  await btn(host, 'copy').click()
  await host.waitForFunction(async () => !!(await navigator.clipboard.readText()))
  const invite = await host.evaluate(() => navigator.clipboard.readText())
  assert.equal(new URL(invite).origin, base.origin)
  const guest = await open(webkit, 390, invite)
  await lobby(guest, 'Fern', 'B')
  await host.locator('#members [role=listitem]').nth(1).waitFor()
  assert.equal(await host.locator('#eraPreference').inputValue(), 'E')
  await btn(guest, 'ready').click()
  await host.locator('[data-do=start]:enabled').click()
  for (const p of [host, guest]) await p.locator('#status .identity').waitFor()
  const [a, b] = await host.locator('#actionbar [data-do=end]:visible:enabled').count() ? [host, guest] : [guest, host]
  const start = p => p === host ? ['E', 'Trail markers'] : ['B', 'Seed banks']
  await research(a, ...start(a))
  await btn(a, 'eraPref-A').click()
  await a.locator('[data-do=eraPref-A][aria-pressed=true]').waitFor()
  await a.reload()
  await a.locator('#status .identity').waitFor()
  await research(a, 'A', start(a)[1])
  await a.keyboard.press('Escape')
  await btn(a, 'end').click()
  const confirm = a.locator('[data-do=finish]:visible')
  if (await confirm.count()) await confirm.click()
  await b.locator('#actionbar [data-do=end]:enabled').waitFor()
  await research(b, ...start(b))
  assert.deepEqual(errors, [])
  console.log('PASS independent lobby plans on desktop and mobile, rotation, private Research, plan change, reload and handoff')
} finally {
  await Promise.all(browsers.map(b => b.close()))
}
