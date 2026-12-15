// A shot is presentation only. Its inputs come from the already redacted player view.
// All coordinates are in the board's native projection, including terrain elevation.
import type { Disaster, Hazard } from './disasters.ts'
type Point = { x: number; y: number }
export type Site = Point & { id: number; sea: boolean; before?: HTMLCanvasElement; loss?: number }
type Pose = Point & { z: number }
type Pen = CanvasRenderingContext2D
type Beat = 'approach' | Hazard
const tau = Math.PI * 2
const sat = (v: number) => Math.min(1, Math.max(0, v))
const ease = (v: number) => sat(v) ** 2 * (3 - 2 * sat(v))
const ramp = (t: number, a: number, b: number) => ease((t - a) / (b - a))
const pulse = (v: number) => Math.sin(sat(v) * Math.PI)
const lerp = (a: number, b: number, v: number) => a + (b - a) * v
const iso = (p: Point, q: Point) => Math.abs(p.x - q.x) / 80 + Math.abs(p.y - q.y) / 48
const frame = (n: number) => Math.round(n / 2) * 2

export function impactSites(d: Disaster, visible: Set<number>, tile: (id: number) => Site | undefined) {
  const sites: Site[] = []
  for (const id of new Set(d.tiles)) {
    if (!visible.has(id)) continue
    const p = tile(id)
    if (p) sites.push(p)
  }
  return sites
}

// Use the same seed for every replay without touching the match's random sequence.
function scatter(seed: number) {
  const values = new Float32Array(1024)
  for (let i = 0; i < values.length; i++) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    values[i] = seed / 4294967296
  }
  return values
}
function dot(c: Pen, x: number, y: number, r: number, color: string, aspect = 1) {
  if (r < 0.4) return
  const px = frame(x),
    py = frame(y)
  const s = Math.max(1, Math.round(r)),
    h = Math.max(1, Math.round(s * aspect))
  c.fillStyle = color
  if (s < 4) {
    c.fillRect(px - s, py - h, s * 2, h * 2)
    return
  }
  // Stepped silhouettes keep the smoke and fire consistent with the map sprites.
  const a = Math.round(0.48 * s),
    b = Math.round(0.78 * s)
  const v = Math.round(0.78 * h),
    u = Math.round(0.47 * h)
  c.fillRect(px - a, py - h, 2 * a, 2 * h)
  c.fillRect(px - b, py - v, 2 * b, 2 * v)
  c.fillRect(px - s, py - u, 2 * s, 2 * u)
}
function glow(c: Pen, x: number, y: number, r: number, color: string) {
  if (r < 1) return
  const g = c.createRadialGradient(x, y, 0, x, y, r)
  g.addColorStop(0, color + 'cc')
  g.addColorStop(0.42, color + '66')
  g.addColorStop(1, color + '00')
  c.fillStyle = g
  c.fillRect(x - r, y - r, 2 * r, 2 * r)
}
function ring(c: Pen, x: number, y: number, r: number, color: string, width: number) {
  c.beginPath()
  c.ellipse(x, y, r, r * 0.56, 0, 0, tau)
  c.strokeStyle = color
  c.lineWidth = width
  c.stroke()
}
function diamond(c: Pen, p: Point, stroke: string, fill: string, line: number) {
  c.beginPath()
  c.moveTo(p.x, p.y - 23)
  c.lineTo(p.x + 38, p.y)
  c.lineTo(p.x, p.y + 23)
  c.lineTo(p.x - 38, p.y)
  c.closePath()
  c.fillStyle = fill
  c.fill()
  c.strokeStyle = stroke
  c.lineWidth = line
  c.stroke()
}
function glint(c: Pen, x: number, y: number, r: number, ink: string) {
  c.fillStyle = ink
  c.fillRect(frame(x) - 1, frame(y - r), 2, r * 2)
  c.fillRect(frame(x - r), frame(y) - 1, r * 2, 2)
  dot(c, x, y, r * 0.39, ink)
}

type WaveFront = { nx: number; ny: number; speed: number; arrival: number }
// A peninsula can have two shores in the same event. Partition the affected
// diamonds, then run one incoming front per shore so it never crosses dry inland tiles.
function shores(sites: Site[], fallback: number): WaveFront[] {
  const result: WaveFront[] = []
  const remaining = new Set(sites.keys())
  const centroid = (list: Site[], fallback: Point) =>
    list.length
      ? {
          x: list.reduce((n, p) => n + p.x, 0) / list.length,
          y: list.reduce((n, p) => n + p.y, 0) / list.length,
        }
      : fallback
  while (remaining.size) {
    const first = remaining.values().next().value!
    const chain = [first]
    remaining.delete(first)
    for (const i of chain) {
      for (const j of remaining) {
        if (Math.abs(sites[i].x - sites[j].x) > 41 || Math.abs(sites[i].y - sites[j].y) > 39) continue
        chain.push(j)
        remaining.delete(j)
      }
    }
    const group = chain.map((i) => sites[i])
    const center = centroid(group, group[0])
    const sea = centroid(
      group.filter((p) => p.sea),
      center,
    )
    const land = centroid(
      group.filter((p) => !p.sea),
      center,
    )
    let ax = land.x - sea.x,
      ay = (land.y - sea.y) / 0.6
    if (Math.hypot(ax, ay) < 6) {
      ax = fallback > 0.5 ? 1 : -1
      ay = 1
    }
    const len = Math.hypot(ax, ay),
      nx = ax / len,
      ny = ay / len
    const positions = group.map((p) => p.x * nx + (p.y * ny) / 0.6)
    const low = Math.min(...positions),
      span = Math.max(...positions) - low
    const speed = Math.max(290, (span + 60) / 0.397)
    for (const [k, i] of chain.entries())
      result[i] = { nx, ny, speed, arrival: 0.468 + (positions[k] - low - span / 2) / speed }
  }
  return result
}

export class ImpactShot {
  private readonly stars: Float32Array
  private readonly focus: Site
  private readonly bounds: { left: number; right: number; top: number; bottom: number }
  private readonly arrivals: number[]
  private readonly when: number
  private readonly length: number
  private last?: number
  private played = 0
  private t = 0
  private cueIndex = 0
  private ended = false
  private alpha = 0
  readonly pending = new Map<number, HTMLCanvasElement>()
  readonly injuries = new Map<number, number>()
  private fronts: WaveFront[]
  constructor(
    private d: Disaster,
    private sites: Site[],
    private from: Pose & { w: number; h: number },
    readonly still: boolean,
    private progress: HTMLElement,
    private sound: (beat: Beat) => void,
    private done: () => void,
  ) {
    this.stars = scatter(d.variant ^ (d.id * 31))
    this.focus = sites.find((s) => s.id === d.at) ?? sites[0]
    const xs = sites.map((s) => s.x),
      ys = sites.map((s) => s.y)
    this.bounds = {
      left: Math.min(...xs) - 47,
      right: Math.max(...xs) + 47,
      top: Math.min(...ys) - 60,
      bottom: Math.max(...ys) + 35,
    }
    this.when =
      d.kind === 'asteroid' ? 0.438 : d.kind === 'meteors' ? 0.348 : d.kind === 'wave' ? 0.385 : 0.36
    this.length = d.kind === 'meteors' ? 4950 : d.kind === 'wave' ? 4720 : 4450
    this.fronts = d.kind === 'wave' ? shores(sites, this.stars[3]) : []
    for (const site of sites) {
      if (site.before) this.pending.set(site.id, site.before)
      if (site.loss) this.injuries.set(site.id, site.loss)
    }
    const largest = Math.max(1, ...sites.map((p) => iso(p, this.focus)))
    this.arrivals = sites.map((p, i) => {
      if (d.kind === 'wave') return this.fronts[i].arrival
      if (d.kind === 'meteors') return this.when + (0.265 * i) / Math.max(1, sites.length - 1)
      return this.when + ((d.kind === 'asteroid' ? 0.129 : 0.202) * iso(p, this.focus)) / largest
    })
  }
  previous(w: number, h: number): Pose {
    return { x: this.from.x + (w - this.from.w) / 2, y: this.from.y + (h - this.from.h) / 2, z: this.from.z }
  }
  get inFrame() {
    return this.t >= 0.185 && this.t < 0.862
  }
  get live() {
    return !this.ended && !this.still
  }
  camera(now: number, w: number, h: number): Pose {
    // Suspend the clock with the tab. A throttled or cold frame cannot skip the landing.
    if (this.last !== undefined) this.played += Math.max(0, Math.min(now - this.last, 90))
    this.last = now
    const t = (this.t = this.still ? 0.674 : sat(this.played / this.length))
    if (this.pending.size || this.injuries.size)
      for (let i = 0; i < this.sites.length; i++) {
        if (t < this.arrivals[i]) continue
        this.pending.delete(this.sites[i].id)
        this.injuries.delete(this.sites[i].id)
      }
    this.alpha = ramp(t, 0.025, 0.18) * (1 - ramp(t, 0.815, 0.965))
    this.progress.style.transform = 'scaleX(' + t + ')'
    if (!this.still) {
      if (this.cueIndex === 0 && t > 0.208) {
        this.sound('approach')
        this.cueIndex++
      }
      if (this.cueIndex === 1 && t >= this.when) {
        this.sound(this.d.kind)
        this.cueIndex++
      }
      if (t >= 1 && !this.ended) {
        this.ended = true
        queueMicrotask(this.done)
      }
    }
    const { left, right, top, bottom } = this.bounds,
      old = this.previous(w, h)
    const header = h < 440 ? 51 : 78,
      footer = h < 440 ? 80 : w < 585 ? 154 : 105
    const space = Math.max(110, h - header - footer)
    const zoom = Math.min(2.68, (w - 24) / (right - left), space / (bottom - top))
    const centerX = (left + right) / 2,
      centerY = (top + bottom) / 2
    // For small events bias the framing to the origin, leaving room overhead.
    const tx = lerp(centerX, this.focus.x, sat(((w - 24) / zoom - (right - left)) / (right - left)) * 0.7)
    const ty = lerp(centerY, this.focus.y - 26, sat((space / zoom - (bottom - top)) / (bottom - top)) * 0.65)
    const f = ramp(t, 0, 0.194) * (1 - ramp(t, 0.839, 1))
    const scale = zoom * (1 - 0.043 * pulse((t - this.when) / 0.178))
    const z = Math.exp(lerp(Math.log(old.z), Math.log(scale), f))
    // Blend in screen space to avoid a curved detour or overshoot on a far-away site.
    const kick =
      (this.d.kind === 'asteroid' ? 4 : this.d.kind === 'eruption' ? 2 : 0) * pulse((t - this.when) / 0.07)
    return {
      z,
      x: lerp(old.x, w * 0.5 - tx * scale, f) + Math.sin(t * 487) * kick,
      y: lerp(old.y, header + space * 0.5 - ty * scale, f) + Math.cos(t * 280) * kick,
    }
  }
  paint(c: Pen, w: number, h: number, view: Pose) {
    if (this.alpha <= 0) return
    const { x, y, z } = view
    const t = this.t,
      center = this.focus,
      wet = this.d.kind === 'wave',
      alpha = this.alpha
    const sx = x + center.x * z,
      sy = y + center.y * z
    c.save()
    // Keep the live tiles readable, with a pool of light around the impact.
    const outer = Math.max(w, h) * 0.75
    const g = c.createRadialGradient(sx, sy, 0, sx, sy, outer)
    g.addColorStop(0, '#0a0b3000')
    g.addColorStop(0.38, wet ? '#07185139' : '#25104140')
    g.addColorStop(1, '#050b29c7')
    c.globalAlpha = alpha
    c.fillStyle = g
    c.fillRect(0, 0, w, h)
    c.translate(Math.round(x), Math.round(y))
    c.scale(z, z)
    c.lineJoin = 'round'
    for (const [i, p] of this.sites.entries()) {
      const age = t - this.arrivals[i]
      const high = p === center
      const weight = pulse(age / 0.195)
      const end = ramp(age, 0.125, 0.32)
      c.globalAlpha = alpha * (high ? 1 : 0.45 + 0.48 * weight)
      const edge = wet ? '#87ffff' : age < 0 ? '#ffcf67' : '#ffe493'
      diamond(
        c,
        p,
        edge,
        wet ? '#0b8cdf4a' : age < 0 ? '#ff914024' : '#ff7d213b',
        (high ? 2.4 : 1.05) / Math.min(1, z),
      )
      if (weight > 0.01) {
        c.globalAlpha = alpha * weight
        diamond(c, p, '#ffffdc', wet ? '#8af9ff90' : '#ffdd6590', 2 / Math.min(1, z))
        if (this.d.kind !== 'wave' && this.d.kind !== 'meteors')
          for (let j = 0; j < 3; j++) {
            const u = this.stars[(i * 8 + j) % 1024],
              v = this.stars[(i * 8 + j + 3) % 1024]
            dot(
              c,
              p.x + (u - 0.5) * 58,
              p.y - 6 + v * 12 - (45 * age) / 0.195,
              1 + v * 2,
              j === 1 ? '#fff9b6' : '#ff8638',
            )
          }
      }
      if (high && end > 0.01) {
        c.globalAlpha = alpha * end
        diamond(c, p, '#0d2145', '#00000000', 4.6 / Math.min(1, z))
        diamond(c, p, '#fffadc', '#00000000', 2 / Math.min(1, z))
      }
    }
    c.globalAlpha = alpha
    if (!this.still) {
      const rel = t - this.when
      if (this.d.kind === 'asteroid') {
        this.rock(c, center, rel, 1, 0, Math.max(285, (h * 0.78) / z))
        this.burst(c, center, rel, 1, 0)
      } else if (this.d.kind === 'meteors') {
        for (const [i, p] of this.sites.entries()) {
          this.rock(c, p, t - this.arrivals[i], 0.45, i, Math.max(200, (h * 0.58) / z))
          this.burst(c, p, t - this.arrivals[i], 0.38, i)
        }
      } else if (this.d.kind === 'eruption') this.volcano(c, center, rel)
      else this.surge(c)
    } else {
      const color = wet ? '#64edff' : '#ffb73f'
      glow(c, center.x, center.y, 52, color)
      ring(c, center.x, center.y, 26, '#091e4a', 5)
      ring(c, center.x, center.y, 26, '#fffad4', 2.5)
      glint(c, center.x, center.y - 23, 9, '#ffffd5')
    }
    for (const [i, p] of this.sites.entries()) {
      const f = (t - this.arrivals[i] - 0.117) / 0.227
      if (!p.loss || f <= 0 || f >= 1) continue
      const fs = Math.min(27, Math.max(12, 22 / z))
      c.globalAlpha = alpha * pulse(f) ** 0.45
      c.textAlign = 'center'
      c.font = fs + 'px "Jersey 10",monospace'
      c.strokeStyle = '#321a39'
      c.lineWidth = fs * 0.2
      const text = '−' + p.loss + ' HP',
        y = p.y - (25 + 32 * f)
      c.strokeText(text, p.x, y)
      c.fillStyle = '#ffb97d'
      c.fillText(text, p.x, y)
    }
    c.restore()
  }
  private rock(c: Pen, p: Site, age: number, k: number, id: number, height: number) {
    const u = 1 + age / (k < 1 ? 0.178 : 0.243)
    if (u < 0 || u >= 1) return
    const dir = this.stars[0] > 0.5 ? 1 : -1
    const rem = (1 - u) * (0.86 + 0.34 * u),
      dist = height * rem
    const angle = (0.61 + 0.31 * this.stars[id + 4]) * dir
    const x = p.x - dist * angle,
      y = p.y - dist
    const size = k * (13 + 12 * u)
    c.save()
    c.globalAlpha = this.alpha * u * 0.64
    dot(c, p.x, p.y, 5 + size, '#301533', 0.49)
    c.globalAlpha = this.alpha
    glow(c, x, y, 4.2 * size, '#ff7621')
    // A tapered, turbulent incandescent wake, then a tumbling charcoal core.
    for (let i = 31; i >= 0; i--) {
      const v = i / 31,
        fall = v * 170 * k,
        phase = Math.floor(this.t * 45)
      const side = (this.stars[(i + phase + id * 7) % 1024] - 0.5) * v * 42 * k
      const dx = x - angle * fall + side,
        dy = y - fall
      const r = size * (1 - v * 0.91) * (1.16 + this.stars[i + 48] * 0.28)
      dot(c, dx, dy, r, i % 5 === 0 ? '#d5422d' : '#f6631c')
      dot(c, dx, dy, r * 0.74, i % 4 === 1 ? '#ffbd38' : '#ff9c21')
      if (i < 22) dot(c, dx + side * 0.18, dy, r * 0.48, i % 3 === 0 ? '#ffed78' : '#ffdb4e')
      if (i % 2 === 0) dot(c, dx + Math.cos(i * 11) * size * 1.8, dy - 8, k * 2.6, '#fff7a3')
    }
    dot(c, x, y, size * 1.12, '#fffbac')
    dot(c, x, y, size * 0.93, '#ff9d2b')
    dot(c, x, y, size * 0.78, '#5b223a')
    dot(c, x - 2 * k, y - 2 * k, size * 0.64, '#322540')
    for (let i = 0; i < 9; i++) {
      const a = i * 2.4 + this.t * 8,
        r = size * (0.43 + 0.3 * this.stars[i * 11])
      dot(
        c,
        x + r * Math.cos(a),
        y + r * Math.sin(a),
        (0.09 + this.stars[17 + i] * 0.13) * size,
        ['#ee5834', '#912f38', '#fba22a'][i % 3],
      )
    }
    c.restore()
  }
  private burst(c: Pen, p: Site, age: number, k: number, id: number) {
    const v = age / (k === 1 ? 0.369 : 0.22)
    if (v < 0 || v >= 1) return
    c.save()
    c.translate(p.x, p.y)
    c.scale(k, k)
    const size = 80 * (1 - (1 - sat(v * 2.9)) ** 3)
    const fade = this.alpha * (1 - ramp(v, 0.45, 1))
    c.globalAlpha = fade
    glow(c, 0, -13, 156 * (0.36 + 0.64 * pulse(v)), '#ff9128')
    const shock = (1 - (1 - v) ** 3) * 176
    c.globalAlpha = fade * (1 - ramp(v, 0.24, 0.7))
    ring(c, 0, 0, shock, '#ff8031', 8 * (1 - v))
    ring(c, 0, 0, Math.max(0, shock - 0.5), '#fffcab', 3 * (1 - v))
    if (v < 0.42) {
      const shine = pulse(v / 0.42)
      c.globalAlpha = shine * 0.86
      for (let i = 0; i < 13; i++) {
        const angle = (i * tau) / 13
        c.save()
        c.rotate(angle)
        c.beginPath()
        c.moveTo(0, -9)
        c.lineTo(shine * (68 + 63 * this.stars[i + 201]), 0)
        c.lineTo(0, 9)
        c.closePath()
        c.fillStyle = '#fff8a8'
        c.fill()
        c.restore()
      }
    }
    for (let i = 0; i < 22; i++) {
      const a = i * 2.4,
        r = size * (0.52 + 0.53 * this.stars[i + 64]),
        fuzz = 10 + this.stars[i + 121] * 15
      const x = Math.cos(a) * r,
        y = Math.sin(a) * r * 0.5 - 20 * v
      c.globalAlpha = fade * sat(v * 6) * 0.79
      dot(c, x, y, fuzz * (0.5 + v * 0.67), v < 0.37 ? '#c04d26' : '#71434b')
      dot(c, x - 2, y - 4, fuzz * (0.43 + 0.53 * v), v < 0.34 ? '#ff9e30' : '#c5896a')
    }
    const fire = pulse(Math.min(1, v * 1.72)) ** 0.64
    c.globalAlpha = fade
    for (let i = 0; i < 9; i++) {
      const x = (this.stars[i * 13 + 47] - 0.5) * size,
        y = -v * 70 - (i === 8 ? 10 : this.stars[i + 185] * 30)
      const r = (i === 8 ? 46 : 26 + this.stars[i + 53] * 13) * fire
      dot(c, x, y, r, '#eb4928')
      dot(c, x, y - 2, r * 0.85, '#ff9c27')
      dot(c, x, y + 1, r * 0.59, '#ffe55c')
      dot(c, x, y + 5, r * 0.35, '#ffffca')
    }
    const scorch = 1 - ramp(v, 0.07, 0.33)
    if (scorch > 0) dot(c, 0, -6, scorch * 51, '#fffed7', 0.84)
    for (let i = 0; i < (k < 1 ? 18 : 58); i++) {
      const a = this.stars[i + id * 64] * tau,
        f = this.stars[202 + i],
        s = this.stars[300 + i]
      const u = sat(v * (1.1 + 0.56 * f)),
        r = u * (45 + s * 126)
      if (u >= 1) continue
      const x = Math.cos(a) * r,
        y = Math.sin(a) * r * 0.53 - 4 * u * (1 - u) * (32 + 89 * f)
      const radius = 1 + 3 * s
      dot(c, x, y, radius + 1, i % 3 === 0 ? '#64293a' : '#ec5123')
      dot(c, x, y - 1, radius * 0.72, '#ffea78')
      if (i % 9 === 0) glint(c, x, y, 5, '#fff9c9')
    }
    c.restore()
  }
  private volcano(c: Pen, p: Site, age: number) {
    const u = (age + 0.105) / 0.54
    if (u < 0 || u >= 1) return
    c.save()
    c.translate(p.x, p.y - 18)
    const erupt = ramp(u, 0, 0.24) * (1 - ramp(u, 0.47, 0.96)),
      steam = ramp(u, 0.14, 0.49) * (1 - ramp(u, 0.73, 1))
    c.globalAlpha = this.alpha
    glow(c, 0, -10, 110 * erupt, '#fd4e21')
    // Ash drifts above the terrain, with the center of the vent locked to the hill.
    for (let i = 0; i < 32; i++) {
      const phase = (u * 1.29 + this.stars[i + 51]) % 1,
        drift = phase ** 1.5
      const x = drift * 30 + (this.stars[i + 410] - 0.5) * (28 + 128 * phase)
      const y = -21 - 158 * phase
      const r = (7 + 24 * phase) * (0.68 + 0.45 * this.stars[i])
      c.globalAlpha = 0.83 * steam * this.alpha * (1 - ramp(phase, 0.69, 1))
      dot(c, x, y, r, '#432b45')
      dot(c, x - r * 0.14, y - r * 0.19, r * 0.79, phase < 0.35 ? '#a44435' : '#65536a')
      dot(c, x - r * 0.28, y - r * 0.59, r * 0.43, phase < 0.28 ? '#ee7237' : '#937380')
    }
    c.globalAlpha = this.alpha * erupt
    for (let i = 0; i < 13; i++) {
      const f = i / 13
      const y = -f * (73 + Math.cos(this.t * 54) * 8) * erupt
      const x = Math.sin(this.t * 91 + i * 2) * i * 0.39,
        r = (18 - 10 * f) * (1 + 0.15 * Math.sin(i * 2 + u * 72))
      dot(c, x, y, r, '#ec4225')
      dot(c, x, y, r * 0.69, '#ff9b1c')
      dot(c, x, y, r * 0.35, '#fff99a')
    }
    for (let i = 0; i < 56; i++) {
      const v = (u * 1.43 + this.stars[i + 160]) % 1
      const x = (this.stars[i * 3] - 0.5) * 215 * v
      const y = -4 * v * (1 - v) * (51 + 95 * this.stars[i + 311]) + v * 26
      const r = this.stars[i + 94] * 3 + 1.5
      dot(c, x, y, r + 1.5, '#ce3b23')
      dot(c, x, y - 1, r, '#ffb732')
      dot(c, x, y - 2, r * 0.55, '#fffbc1')
    }
    c.restore()
  }
  private surge(c: Pen) {
    c.save()
    // Adjacent crests meet along the diamond edges. Each sheet breaks into
    // spray on its own tile, then leaves a clear view of the new resources.
    for (const [i, p] of this.sites.entries()) {
      const v = (this.t - this.arrivals[i] + 0.062) / 0.241
      if (v <= 0 || v >= 1) continue
      c.globalAlpha = this.alpha * ramp(v, 0, 0.18) * (1 - ramp(v, 0.67, 1))
      diamond(c, p, '#a9ffff', '#25d6eeba', 1.8)
      if (v > 0.46) ring(c, p.x, p.y, v * 36, '#dcffff', 1.5)
      const froth = 0.7 * pulse(v)
      for (let j = 0; j < 6; j++) {
        const dir = tau * this.stars[(i * 13 + j) % 1024],
          x = p.x + Math.cos(dir) * 38 * v,
          y = p.y + Math.sin(dir) * 21 * v
        dot(c, x, y, 2 + 4 * froth, '#b8fffd', 0.54)
        dot(c, x + 1, y - 1, 1 + 2 * froth, '#fbfffa', 0.48)
      }
    }
    const H = 0.6
    // Project the same moving wavefront through the footprint of each diamond.
    // Even an irregular shore has one connected white crest instead of a row of fountains.
    const ridge: { x: number; y: number; h: number; phase: number; nx: number; ny: number }[] = []
    for (const [i, p] of this.sites.entries()) {
      const { nx, ny, speed, arrival } = this.fronts[i]
      const travel = (this.t - arrival) * speed
      if (travel < -44 || travel > 94) continue
      const phase = p.x * -ny + (p.y / H) * nx
      for (let a = -41; a <= 41; a += 4) {
        const d = travel + 2.5 * Math.cos((phase + a) / 19 + this.t * 44)
        const dx = d * nx - a * ny,
          dy = d * ny + a * nx
        if (Math.abs(dx) + Math.abs(dy) > 44) continue
        const k = (phase + a) * 0.047
        const h = (p.sea ? 43 : 34) + 4 * Math.sin(k + this.t * 41) + 2 * Math.cos(k * 3 - this.t * 26)
        ridge.push({ x: p.x + dx, y: p.y + dy * H, h, phase: k, nx, ny })
      }
    }
    ridge.sort((a, b) => a.y - b.y)
    c.globalAlpha = this.alpha * ramp(this.t, 0.226, 0.303) * (1 - ramp(this.t, 0.646, 0.736))
    for (const { x, y, h, nx, ny } of ridge) {
      for (let i = 0; i < 6; i++) {
        const dx = frame(x + nx * (i - 4) * 4),
          dy = frame(y + ny * H * (i - 4) * 4)
        const height = h * (0.17 + 0.83 * (i / 5) ** 1.55)
        c.fillStyle = ['#1974b5', '#125cb1', '#114da4', '#166dc2', '#1489d8', '#21bcea'][i]
        c.fillRect(dx - 4, frame(dy - height), 8, Math.ceil(height) + 3)
      }
    }
    for (const { x, y, h, phase, nx, ny } of ridge) {
      const capX = x + nx * 7,
        capY = y + ny * H * 7 - h,
        ripple = Math.cos(phase * 9 + this.t * 72)
      dot(c, capX, capY, 9 + ripple, '#71e9fe')
      dot(c, capX + nx * 2, capY - 3, 6 + 1.8 * ripple, '#fcfff5')
      dot(c, capX + nx * 6, capY + 5, 3 + ripple, '#c1ffff')
      const spray = Math.sin(phase * 14 + this.t * 35)
      if (spray > 0) dot(c, capX + spray * 11 * nx, capY - 8 - 13 * spray, 1.5 + spray, '#f6ffff')
    }
    c.restore()
  }
}
