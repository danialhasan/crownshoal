// The two ends of the action bar can change without the window resizing,
// for example when a vote starts, the last unit acts, or the fonts load.
let left: Element | null, right: Element | null, current: HTMLElement
let measured = false
const observer = new ResizeObserver(layout)
function layout() {
  if (!left?.isConnected || !right?.isConnected || !current?.isConnected) return
  const a = left.getBoundingClientRect(), b = right.getBoundingClientRect()
  const root = current.offsetParent || left.closest('#app')
  if (!root) return
  const r = root.getBoundingClientRect()
  measured = true
  const room = Math.floor(b.left - a.right - 18)
  const wide = room >= 425 && r.height >= 280
  current.toggleAttribute('data-between',wide)
  current.toggleAttribute('data-wide',wide && room >= 485)
  current.toggleAttribute('data-slim',wide && room < 581)
  if (wide) {
    current.style.setProperty('--dock-center', Math.round((a.right + b.left) / 2 - r.left)+'px')
    current.style.setProperty('--dock-room',Math.min(712,room)+'px')
    current.style.setProperty('--dock-bottom',Math.max(0,Math.round(r.bottom - Math.max(a.bottom,b.bottom)))+'px')
  }
}
export function placeUnitCard(bar: HTMLElement, card: HTMLElement) {
  if (left !== bar.firstElementChild || right !== bar.lastElementChild || current !== card) {
    measured = false
    observer.disconnect()
    current = card
    left = bar.firstElementChild
    right = bar.lastElementChild
    if (left && right) {
      observer.observe(left)
      observer.observe(right)
      observer.observe(bar)
      if (bar.parentElement) observer.observe(bar.parentElement)
    }
  }
  // Replacing the contents of the card cannot move its two anchors.
  // Measure a new bar once. The observer tracks fonts and later resizes.
  if (!measured && card.classList.contains('unit-card')) layout()
}
