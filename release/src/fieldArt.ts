// A chart warning, deliberately independent of terrain and unit artwork.
// The striped rim and exclamation remain recognizable without owner color.
const icons = new Map<string, HTMLCanvasElement>()
export function fieldIcon(color = '#c4cbd5', compact = false): HTMLCanvasElement {
  const key = `${color}:${compact}`
  const cached = icons.get(key)
  if (cached) return cached
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = compact ? 13 : 23
  const ctx = canvas.getContext('2d')!
  const center = compact ? 6 : 10, radius = compact ? 6 : 9
  const top = compact ? 0 : 3
  // Integer rows form a crisp stepped diamond, including its dark outer keyline.
  for (let row = -radius; row <= radius; row++) {
    const half = radius - Math.abs(row), y = top + radius + row
    ctx.fillStyle = '#10263b'
    ctx.fillRect(center - half, y, half * 2 + 1, 1)
    if (half < 1) continue
    ctx.fillStyle = row < 0 ? '#fff1a0' : '#ce8f32'
    ctx.fillRect(center - half + 1, y, half * 2 - 1, 1)
    if (half < 2) continue
    ctx.fillStyle = '#ffda55'
    ctx.fillRect(center - half + 2, y, half * 2 - 3, 1)
    if (!compact && half >= 3 && (row + radius) % 4 < 2) {
      ctx.fillStyle = '#293345'
      ctx.fillRect(center - half + 1, y, 2, 1)
      ctx.fillRect(center + half - 2, y, 2, 1)
    }
  }
  ctx.fillStyle = '#10263b'
  ctx.fillRect(center - 1, compact ? 3 : 8, 3, compact ? 4 : 6)
  ctx.fillRect(center - 1, compact ? 8 : 16, 3, 2)
  if (!compact) {
    // Separate ownership pennant; yellow always means warning, never ownership.
    ctx.fillStyle = '#10263b'
    ctx.fillRect(17, 0, 2, 10)
    ctx.fillRect(18, 0, 5, 6)
    ctx.fillStyle = color
    ctx.fillRect(19, 1, 4, 3)
    ctx.fillRect(19, 4, 2, 1)
    ctx.fillStyle = '#fff7cf'
    ctx.fillRect(19, 1, 3, 1)
  }
  icons.set(key, canvas)
  return canvas
}
