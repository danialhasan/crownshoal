// A fresh browser bundle is optional until the player asks for it. Never reload
// the page in a notification callback or while a move is awaiting confirmation.
export function watchClientVersion() {
  const badge = document.querySelector<HTMLElement>('#game-version')!
  const current = badge.querySelector('strong')!.textContent!.trim().replace(/^v/, '')
  let available = '', pending = false, previous = 0
  const check = async () => {
    if (document.hidden || pending || Date.now() - previous < 15_000) return
    pending = true
    previous = Date.now()
    try {
      const response = await fetch('/index.html', {
        method: 'HEAD', cache: 'no-store', signal: AbortSignal.timeout(6000),
      })
      const version = response.headers.get('X-Crownshoal-Version')
      if (!response.ok || !version || !/^\d{1,4}\.\d{1,4}\.\d{1,4}$/.test(version)) return
      available = current === version ? '' : version
      badge.toggleAttribute('data-update', !!available)
      badge.setAttribute('aria-label', 'Frontiers rules, game version ' + current +
        (available ? '. Version ' + available + ' available. Refresh to update.' : ''))
    } catch {
      // A failed update check has no bearing on the authenticated game connection.
    } finally { pending = false }
  }
  document.addEventListener('visibilitychange', check)
  window.addEventListener('pageshow', check)
  window.setInterval(check, 60_000)
  void check()
  return () => available
}
