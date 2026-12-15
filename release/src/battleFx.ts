import { wing, hull } from './unitRoles.ts'
/** Visual-only combat. The authoritative board state never waits for these effects. */
export type Clash = {
  seq: number
  from: number
  to: number
  attacker: string
  defender: string
  hit: number
  back: number
  guard: boolean
  owner: number
  target: number
  unit: number
  other: number
}
type Point = { x: number; y: number }
export type Battle = Clash & {
  start: number
  duration: number
  a: Point
  b: Point
  color: string
  reply: string
}
const ranged = (kind: string) =>
  ['ranger', 'mage', 'artillery', 'battleship', 'plane', 'breaker', 'destroyer','jet','railgun','skyguard'].includes(kind)
const wave = (t: number) => Math.sin(Math.PI * Math.max(0, Math.min(1, t)))
export function battleOffset(b: Battle, id: number, now: number, reduced: boolean): Point {
  if (reduced) return { x: 0, y: 0 }
  const t = (now - b.start) / b.duration
  const counter = t > 0.53 && b.back > 0
  const phase = counter ? (t - 0.53) / 0.47 : t / 0.53
  const striker = counter ? b.other : b.unit
  const receiver = counter ? b.unit : b.other
  const a = counter ? b.b : b.a,
    z = counter ? b.a : b.b
  const length = Math.max(1, Math.hypot(z.x - a.x, z.y - a.y))
  const reach = ranged(counter ? b.defender : b.attacker) ? -4 : Math.min(22, length * 0.24)
  if (id === striker)
    return {
      x: ((z.x - a.x) / length) * reach * wave(phase * 1.3),
      y: ((z.y - a.y) / length) * reach * wave(phase * 1.3) - wave(phase * 1.3) * 3,
    }
  if (id === receiver && phase > 0.44 && phase < 0.9)
    return { x: Math.sin(phase * 48) * (1 - phase) * 5, y: -wave((phase - 0.44) / 0.46) * 2 }
  return { x: 0, y: 0 }
}
export function paintBattle(ctx: CanvasRenderingContext2D, b: Battle, now: number, reduced: boolean) {
  const elapsed = Math.max(0, Math.min(1, (now - b.start) / b.duration))
  const counter = !reduced && elapsed >= 0.53 && b.back > 0
  const t = counter ? (elapsed - 0.53) / 0.47 : elapsed / 0.53
  const from = counter ? b.b : b.a,
    to = counter ? b.a : b.b
  const color = counter ? b.reply : b.color
  const kind = counter ? b.defender : b.attacker
  const rect = (x: number, y: number, w: number, h: number, c: string) => {
    ctx.fillStyle = c
    ctx.fillRect(Math.round(x), Math.round(y), w, h)
  }
  ctx.save()
  ctx.lineCap = 'square'
  if (!reduced && t < 0.35) {
    const radius = 7 + t * 20
    const x = from.x,
      y = from.y - 16
    for (let i = 0; i < 4; i++) {
      const angle = (i * Math.PI) / 2
      rect(x + Math.cos(angle) * radius, y + Math.sin(angle) * radius * 0.65, 3, 3, color)
    }
  }
  if (!reduced && t < 0.65) {
    const comet = kind==='jet' || kind==='destroyer'
    const pulse = kind==='railgun'
    const progress = Math.min(1, t / (pulse ? .39 : .52))
    const arc = ['artillery', 'mage'].includes(kind) ? 26 : comet ? 32 : wing(kind) ? 15 : 4
    // A stepped light ribbon makes direction legible, including a return counter.
    const ticks=pulse?24:comet?12:6
    for (let i = ticks; i >= 0; i--) {
      const p = Math.max(0, progress - i * (pulse ? .032 : comet ? .022 : .045))
      const x = from.x + (to.x - from.x) * p
      const y = from.y + (to.y - from.y) * p - 17 - wave(p) * arc
      ctx.globalAlpha = 1 - .72*i/ticks
      if (pulse) {
        rect(x-2,y-4,4,8,i%3===0?'#86f9ff':'#4991e3')
        rect(x-2,y-1,5,3,'#fffde8')
        if(i===0) { rect(x-7,y-1,15,2,'#b0fafa');rect(x-1,y-8,2,17,'#eaffff') }
        continue
      }
      if (comet) {
        const s=i===0?7:i<4?5:3
        rect(x-s/2,y-s/2,s,s,i===0?'#ffffdb':i<4?'#ffb53b':i<8?color:'#b3e8ed')
        if(i===0){rect(x-5,y-1,11,2,'#fff3cc');rect(x-1,y-5,2,11,'#fff3cc')}
        continue
      }
      const size = i ? 3 : kind === 'mage' ? 7 : 5
      rect(x - size / 2, y - size / 2, size, size, i ? color : '#fff8d4')
      if (!i && hull(kind)) {
        rect(x - 3, y - 5, 4, 2, '#fff8d4')
        rect(x + 2, y + 4, 4, 2, '#fff8d4')
      }
      if (!i && wing(kind)) {
        rect(x - 6, y, 13, 2, color)
        rect(x - 2, y - 3, 5, 7, '#fff8d4')
      }
      if (!i && kind === 'breaker') {
        rect(x + 2, y - 3, 3, 2, color)
        rect(x + 2, y + 3, 3, 2, color)
      }
      if (!i && kind === 'mage') {
        rect(x - 6, y, 13, 1, '#fff8d4')
        rect(x, y - 6, 1, 13, '#fff8d4')
      }
    }
    ctx.globalAlpha = 1
  }
  if ((t > 0.35 && t < 1.15) || reduced) {
    const impact = Math.min(1, Math.max(0, (t - 0.35) / 0.65))
    const x = to.x,
      y = to.y - 17
    if (b.guard && !counter) {
      ctx.strokeStyle = '#c6ffff'
      ctx.lineWidth = 2
      ctx.fillStyle = '#62dbef55'
      ctx.beginPath()
      ctx.moveTo(x - 14, y - 17)
      ctx.lineTo(x + 14, y - 17)
      ctx.lineTo(x + 12, y + 1)
      ctx.lineTo(x, y + 11)
      ctx.lineTo(x - 12, y + 1)
      ctx.closePath()
      ctx.fill()
      ctx.stroke()
      rect(x - 7, y - 6, 14, 3, '#eaffff')
      rect(x - 1, y - 12, 3, 15, '#eaffff')
    }
    if (!reduced)
      for (let i = 0; i < 8; i++) {
        const angle = (i * Math.PI) / 4 + (b.seq % 3) * 0.2
        const radius = 7 + impact * 20
        ctx.globalAlpha = 1 - impact * 0.7
        rect(
          x + Math.cos(angle) * radius,
          y + Math.sin(angle) * radius * 0.7,
          i % 2 ? 3 : 4,
          3,
          i % 2 ? color : '#fff8c2',
        )
      }
    ctx.globalAlpha = 1
    const label = (counter ? 'COUNTER ' : b.guard ? 'GUARD ' : '') + '−' + (counter ? b.back : b.hit)
    ctx.font = '16px "Jersey 10", monospace'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    const labelY = y - 29 - (reduced ? 0 : impact * 10)
    const width = ctx.measureText(label).width
    rect(x - width / 2 - 5, labelY - 9, width + 10, 18, '#10213ded')
    rect(x - width / 2 - 5, labelY + 9, width + 10, 2, counter ? '#ffbf75' : b.guard ? '#89edff' : color)
    ctx.fillStyle = counter ? '#ffcf91' : b.guard ? '#c9ffff' : '#fff3ce'
    ctx.fillText(label, x, labelY)
  }
  if (reduced && b.back > 0) {
    const label = 'COUNTER −' + b.back
    ctx.font = '16px "Jersey 10", monospace'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    const width = ctx.measureText(label).width,
      x = b.a.x,
      y = b.a.y - 46
    rect(x - width / 2 - 5, y - 9, width + 10, 18, '#10213ded')
    rect(x - width / 2 - 5, y + 9, width + 10, 2, '#ffbf75')
    ctx.fillStyle = '#ffcf91'
    ctx.fillText(label, x, y)
  }
  ctx.restore()
}
