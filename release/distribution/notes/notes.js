(() => {
  const version = document.documentElement.dataset.revision
  const status = document.getElementById('status')
  let busy = false
  async function update() {
    if (document.hidden || busy) return
    busy = true
    try {
      const response = await fetch('/notes.json', {cache:'no-store',signal:AbortSignal.timeout(8500)})
      if (!response.ok) throw Error('Offline')
      const next = (await response.json()).revision
      if (!/^[a-f0-9]{16}$/.test(next)) throw Error('Unknown revision')
      if (next !== version && (document.querySelector('#player-feedback[open]') || document.querySelector('#pf-message')?.value)) {
        status.textContent='Update available'
        return
      }
      if (next !== version && sessionStorage.getItem('notes:reload') !== next) {
        sessionStorage.setItem('notes:open',JSON.stringify([...document.querySelectorAll('details[open] h3')].map(x=>x.textContent)))
        sessionStorage.setItem('notes:reload', next)
        location.reload()
        return
      }
      if (next !== version) throw Error('Waiting for the latest page')
      status.textContent='Live updates'
      status.parentElement.classList.remove('failed')
    } catch {
      status.textContent='Reconnecting…'
      status.parentElement.classList.add('failed')
    } finally { busy = false }
  }
  try {
    const opened = JSON.parse(sessionStorage.getItem('notes:open')||'[]')
    sessionStorage.removeItem('notes:open')
    if (sessionStorage.getItem('notes:reload') === version) sessionStorage.removeItem('notes:reload')
    document.querySelectorAll('details').forEach(d => { if (opened.includes(d.querySelector('h3').textContent)) d.open = true })
  } catch {}
  document.addEventListener('visibilitychange',update)
  window.addEventListener('online',update)
  setInterval(update,15000)
  update()
})()
