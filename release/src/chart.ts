import { geography, atlasRadius, atlasNotes, type Atlas, type Landform } from './atlas.ts'
import { mapColor } from './terrainArt.ts'
import type { Settings } from './rules.ts'

export function previewMap(
  canvas: HTMLCanvasElement,
  n: number,
  shape: Landform,
  size: Settings['size'],
  seed: number,
  config: Atlas,
  watch: boolean,
  equipped = false,
) {
  const radius = atlasRadius(n, size, true, equipped)
  const { cells, starts, lights } = geography(radius, n, shape, config, seed, equipped)
  const ctx = canvas.getContext('2d')!,
    w = canvas.width,
    h = canvas.height
  ctx.clearRect(0, 0, w, h)
  const s = (w - 24) / (2 * (2 * radius + 1)),
    v = s * 0.57
  ctx.save()
  ctx.translate(w / 2, h / 2)
  let wet = 0
  function face(x: number, y: number, c: string, stroke: string) {
    ctx.beginPath()
    ctx.moveTo(x - s, y)
    ctx.lineTo(x, y - v)
    ctx.lineTo(x + s, y)
    ctx.lineTo(x, y + v)
    ctx.closePath()
    ctx.fillStyle = c
    ctx.lineWidth = 1.3
    ctx.strokeStyle = stroke
    ctx.stroke()
    ctx.fill()
  }
  face(0, 0, '#124f8d', '#0d365d')
  for (const c of cells) {
    const x = (c.q - c.r) * s,
      y = (c.q + c.r) * v - (c.height ?? 0) * s * 0.012
    const color = mapColor(c)
    if (c.terrain === 'sea') wet++
    face(x, y, color, color)
    if (c.terrain === 'hill') {
      ctx.fillStyle = '#616484'
      ctx.beginPath()
      ctx.moveTo(x - s * 0.65, y + v * 0.5)
      ctx.lineTo(x, y - v)
      ctx.lineTo(x + s * 0.57, y + v * 0.5)
      ctx.fill()
      ctx.fillStyle = '#eff5f3'
      ctx.beginPath()
      ctx.moveTo(x - s * 0.42, y)
      ctx.lineTo(x, y - v)
      ctx.lineTo(x + s * 0.22, y - v * 0.37)
      ctx.fill()
    } else if (c.terrain === 'wood') {
      ctx.fillStyle = '#2356419a'
      ctx.fillRect(x - s * 0.24, y - v * 0.46, s * 0.49, v * 0.9)
    } else if (c.terrain !== 'sea' && c.coast) {
      ctx.fillStyle = '#fff2bb80'
      ctx.fillRect(x - s * 0.35, y - v * 0.2, s * 0.7, v * 0.4)
    }
  }
  for (const c of lights) {
    const x = (c.q - c.r) * s,
      y = (c.q + c.r) * v
    ctx.fillStyle = '#09507b'
    ctx.fillRect(x - 3, y - 5, 6, 9)
    ctx.fillStyle = '#edfffe'
    ctx.fillRect(x - 2, y - 4, 4, 6)
  }
  const dot = Math.max(3, Math.min(6, s * 0.5))
  starts.forEach((c, i) => {
    const x = (c.q - c.r) * s,
      y = (c.q + c.r) * v
    ctx.fillStyle = '#092443'
    ctx.fillRect(x - dot - 1, y - dot - 1, 2 * dot + 2, 2 * dot + 2)
    ctx.fillStyle = '#ffda54'
    ctx.fillRect(x - dot + 1, y - dot + 1, 2 * dot - 2, 2 * dot - 2)
    if (i === 0 && !watch) {
      ctx.beginPath()
      ctx.arc(x, y, 12, 0, Math.PI * 2)
      ctx.strokeStyle = '#0e2341'
      ctx.lineWidth = 6
      ctx.stroke()
      ctx.strokeStyle = '#fff'
      ctx.lineWidth = 3
      ctx.stroke()
    }
  })
  ctx.restore()
  const ratio = Math.round((100 * wet) / cells.length)
  canvas.setAttribute(
    'aria-label',
    atlasNotes[shape] + ' ' + ratio + '% water, ' + n + ' capitals and ' + lights.length + ' beacons.',
  )
  return { wet: ratio, lights: lights.length }
}
