// Drive the existing board paint loop. Keys move the camera, so the world moves oppositely.
export function keyboardPan(
  signal: AbortSignal,
  available: () => boolean,
  move: (dx: number, dy: number) => void,
  invalidate: () => void,
) {
  const held = new Set<string>()
  const stop = () => held.clear()
  const blocked = () => {
    const focus = document.activeElement
    return document.hidden || !available() || document.getElementById('shade')?.childElementCount ||
      document.getElementById('wake-view') || document.querySelector('dialog[open]') ||
      (focus instanceof HTMLElement && (focus.isContentEditable ||
        focus.closest('input,textarea,select,[role="textbox"],[role="menu"],[role="dialog"]')))
  }
  const step = (pixels: number) => {
    const x = Number(held.has('a')) - Number(held.has('d'))
    const y = Number(held.has('w')) - Number(held.has('s'))
    if (!x && !y) return
    const scale = pixels / Math.hypot(x, y)
    move(x * scale, y * scale)
  }

  const speed = 640 // CSS pixels per second
  let last = 0
  let first = false
  const advance = (now: number) => {
    // Combine keys pressed within one frame. A quick tap still gets 32 ms of travel.
    if (first) now = Math.max(now, last + 32)
    first = false
    if (now > last) {
      step(speed * Math.min(now - last, 80) / 1000)
      last = now
    }
  }
  window.addEventListener('keydown', e => {
    const key = e.key.toLowerCase()
    if (e.isComposing || e.metaKey || e.ctrlKey || e.altKey || e.shiftKey || !/^[wasd]$/.test(key)) {
      stop()
      return
    }
    if (e.defaultPrevented || blocked()) return stop()
    if (e.repeat || held.has(key)) return
    e.preventDefault()
    held.add(key)
    if (held.size === 1) {
      first = true
      last = performance.now()
      invalidate()
    }
  }, { signal })
  window.addEventListener('keyup', e => {
    const key = e.key.toLowerCase()
    if (!held.has(key)) return
    if (blocked()) return stop()
    advance(performance.now())
    held.delete(key)
  }, { signal })
  window.addEventListener('blur', stop, { signal })
  window.addEventListener('focusin', () => { if (held.size && blocked()) stop() }, { signal })
  window.addEventListener('pointerdown', stop, { signal, capture: true })
  // Unit browsing handles arrows on document and stops propagation before window.
  window.addEventListener('keydown', e => { if (e.key.startsWith('Arrow')) stop() }, { signal, capture: true })
  document.addEventListener('visibilitychange', stop, { signal })
  signal.addEventListener('abort', stop, { once: true })
  return (now: number) => {
    if (!held.size) return false
    if (blocked()) { stop(); return false }
    advance(now)
    return true
  }
}
