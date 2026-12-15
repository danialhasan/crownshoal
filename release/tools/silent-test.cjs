// Use only in isolated Playwright clients. WebKit can produce sound in headless mode.
if (process.argv.length < 2 || /(?:^|\/)tests\/|friend|rehears|silent-smoke|proof/.test(process.argv[1]) && !process.argv[1].endsWith('.test.ts')) {
  const { chromium, webkit, firefox } = require('playwright')
  for (const type of [chromium, webkit, firefox]) {
    const launch = type.launch.bind(type)
    type.launch = async (options = {}) => {
      const browser = await launch(type === chromium ? { ...options, args: [...(options.args ?? []), '--mute-audio'] } : options)
      const createContext = browser.newContext.bind(browser)
      browser.newContext = async (...args) => {
        const context = await createContext(...args)
        // Read-only playtests opt out before the game loads. Privacy tests run with
        // a fresh preference on loopback or intercept writes in an isolated context.
        if (process.env.CROWNSHOAL_TEST_PATHS !== '1') await context.addInitScript(() => {
          if (/^https?:$/.test(location.protocol)) {
            try { localStorage.setItem('crown-share-paths-v1','off') } catch {}
          }
        })
        await context.addInitScript(() => {
          let localText = ''
          Object.defineProperty(navigator, 'clipboard', {
            configurable: true, value: { writeText: async text => { localText = text }, readText: async () => localText }
          })
          for (const name of ['AudioContext', 'webkitAudioContext']) {
            Object.defineProperty(window, name, { value: undefined, configurable: false, writable: false })
          }
          Object.defineProperty(HTMLMediaElement.prototype, 'play', { value: async function () { this.muted = true }, configurable: false })
          Object.defineProperty(window, '__silentTrial', { value: true })
        })
        return context
      }
      return browser
    }
  }
}
