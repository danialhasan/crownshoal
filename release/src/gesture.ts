// A room update must not remove the button under a held pointer. Wait until
// the browser finishes dispatching its real click; never synthesize a second one.
export function protectGestures(onRelease: () => void) {
  let hold: { id: number; done: Promise<void>; finish: () => void } | undefined
  let timer = 0
  let lastMapTap: { x: number; y: number; time: number } | undefined
  let fromMap = false, guard = false
  const release = () => {
    clearTimeout(timer)
    if (!hold) return
    const current = hold
    hold = undefined
    current.finish()
    onRelease()
  }
  const after = (ms: number) => {
    clearTimeout(timer)
    timer = window.setTimeout(release, ms)
  }
  document.addEventListener('pointerdown', (event) => {
    if (!event.isPrimary || event.button !== 0) return
    const target = event.target as Element
    fromMap = target.id === 'map'
    // A quick second contact on the same spot must not buy a project in the
    // panel that just opened under the finger. Taps elsewhere are immediate.
    guard = !!lastMapTap && !fromMap && (event.pointerType === 'touch' || event.pointerType === 'pen') &&
      performance.now() - lastMapTap.time < 340 &&
      Math.hypot(event.clientX - lastMapTap.x, event.clientY - lastMapTap.y) < 20
    if (!fromMap && !guard) lastMapTap = undefined
    if (!fromMap && !target.closest('button') && target.id !== 'shade') return
    if (!hold) {
      let finish!: () => void
      const done = new Promise<void>((resolve) => { finish = resolve })
      hold = { id: event.pointerId, done, finish }
    } else hold.id = event.pointerId
    after(4000)
  }, true)
  document.addEventListener('pointerup', (event) => {
    if (!event.isPrimary) return
    if (fromMap && (event.pointerType === 'touch' || event.pointerType === 'pen'))
      lastMapTap = { x: event.clientX, y: event.clientY, time: performance.now() }
    if (hold?.id === event.pointerId) after(60)
  }, true)
  document.addEventListener('pointercancel', (event) => {
    if (!event.isPrimary) return
    guard = fromMap = false
    if (hold?.id === event.pointerId) release()
  }, true)
  document.addEventListener('click', (event) => {
    const retargeted = fromMap && event.target !== document.getElementById('map')
    fromMap = false
    if (event.detail !== 0 && (retargeted || guard)) {
      event.preventDefault()
      event.stopImmediatePropagation()
    }
    guard = false
    if (hold) after(0)
  }, true)
  window.addEventListener('blur', release)
  document.addEventListener('visibilitychange', () => { if (document.hidden) release() })
  return () => hold?.done
}
