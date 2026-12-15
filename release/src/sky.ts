import type { Disaster } from './disasters.ts'
import { worldRandom } from './world.ts'
export const sceneOptions = {
  auto: 'Auto · map',
  full: 'Always on map',
  art: 'Illustrated',
  brief: 'Alerts only',
  off: 'Off',
}
export function scenePreference(): keyof typeof sceneOptions {
  try {
    const v = localStorage.getItem('crown-cinema')
    if (v && Object.hasOwn(sceneOptions, v)) return v as keyof typeof sceneOptions
  } catch {}
  return 'auto'
}
export function setScenes(v: string) {
  if (Object.hasOwn(sceneOptions, v))
    try {
      localStorage.setItem('crown-cinema', v)
    } catch {}
}
const limit = (x: number) => Math.min(1, Math.max(0, x))
const arc = (t: number) => Math.sin(Math.PI * limit(t))
const ease = (x: number) => limit(x) ** 2 * (3 - 2 * limit(x))
const mix = (a: number, b: number, x: number) => a + (b - a) * x
const tau = Math.PI * 2
const W = 416,
  H = 178,
  sea = 123

// Original pixel scenery. All cosmetic variation comes from this event's
// private seed. Replaying a scene never touches the board or the game RNG.
export function scenePainter(canvas: HTMLCanvasElement, d: Disaster) {
  const ctx = canvas.getContext('2d', { alpha: false })!
  ctx.imageSmoothingEnabled = false
  const rng = worldRandom(d.variant ^ 697134)
  const roll = (min: number, max: number) => Math.floor(mix(min, max + 1, rng()))
  const set = (n: number, fn: (i: number) => number[]) => Array.from({ length: n }, (_, i) => fn(i))
  const stars = set(195, () => [roll(-4, W + 4), roll(1, 99), roll(1, 22), rng() * tau])
  const clouds = set(14, () => [roll(-50, 456), roll(35, 108), roll(8, 32), rng() * tau])
  const spray = set(127, () => [rng(), rng(), rng(), rng()])
  const lights = set(275, () => [roll(0, W), rng(), roll(2, 18), rng() * tau])
  const streaks = set(13, (i) => [
    i === 0 ? 248 : roll(43, 374),
    i === 0 ? 107 : roll(75, 127),
    i === 0 ? 0.54 : 0.04 + rng() * 0.98,
    roll(17, 33) * 0.01,
    roll(22, 56),
  ])
  const town = set(27, () => [roll(7, 113), roll(2, 18), roll(3, 9), roll(6, 14)])
  const trees = set(76, () => [roll(0, 2) ? roll(-8, 81) : roll(325, 436), roll(8, 24), roll(0, 2)])
  const pine = set(18, () => [rng() < 0.5 ? roll(-3, 41) : roll(384, 423), roll(17, 57), roll(0, 8)])
  const volcano = d.kind === 'eruption',
    water = d.kind === 'wave',
    single = d.kind === 'asteroid'
  const horizon = water ? '#ffb881' : volcano ? '#ff8444' : single ? '#ffb46c' : '#ffb2a6'
  const backdrop = document.createElement('canvas')
  backdrop.width = W
  backdrop.height = H
  const back = backdrop.getContext('2d')!
  const sky = back.createLinearGradient(0, 0, 0, sea)
  sky.addColorStop(0, water ? '#172857' : '#0d1644')
  sky.addColorStop(0.29, water ? '#315b8f' : '#33377e')
  sky.addColorStop(0.65, water ? '#5f94b5' : volcano ? '#a84c76' : '#825eaf')
  sky.addColorStop(0.88, horizon)
  sky.addColorStop(1, '#ffcf88')
  back.fillStyle = sky
  back.fillRect(0, 0, W, sea)
  const ocean = back.createLinearGradient(0, sea, 0, H)
  ocean.addColorStop(0, '#4d88b1')
  ocean.addColorStop(0.5, '#195383')
  ocean.addColorStop(1, '#102f5a')
  back.fillStyle = ocean
  back.fillRect(0, sea, W, H - sea)
  function box(x: number, y: number, w: number, h: number, c: string) {
    ctx.fillStyle = c
    ctx.fillRect(Math.floor(x), Math.floor(y), Math.ceil(w), Math.ceil(h))
  }
  function disk(x: number, y: number, r: number, c: string, tall = 1) {
    if (r < 0.5) return
    const steps = Math.round(r * tall)
    for (let a = -steps; a <= steps; a++) {
      const width = Math.round(Math.sqrt(Math.max(0.1, 1 - (a / (steps + 0.4)) ** 2)) * r)
      box(x - width, y + a, 2 * width + 1, 1, c)
    }
  }
  function beam(x: number, y: number, r: number, color: string) {
    const grad = ctx.createRadialGradient(x, y, 0, x, y, r)
    grad.addColorStop(0, color + 'cc')
    grad.addColorStop(0.46, color + '42')
    grad.addColorStop(1, color + '00')
    ctx.fillStyle = grad
    ctx.fillRect(x - r, y - r, 2 * r, 2 * r)
  }
  function line(x: number, y: number, toX: number, toY: number, c: string, w = 1) {
    const n = Math.ceil(Math.max(Math.abs(x - toX), Math.abs(y - toY)))
    for (let i = 0; i <= n; i++) box(mix(x, toX, i / (n || 1)), mix(y, toY, i / (n || 1)), w, w, c)
  }
  function fir(x: number, y: number, h: number, dark: string, tip: string) {
    const size = Math.round(h)
    box(x - 1, y - size, 2, size, dark)
    for (let j = 2; j < size - 2; j++) {
      const half = Math.max(1, Math.floor(j * 0.25 - (j % Math.ceil(size / 4)) * 0.19))
      box(x - half, y - size + j, 2 * half + 1, 1, dark)
      if (j % 3 < 2) box(x + half - 1, y - size + j, Math.max(1, Math.round(half * 0.48)), 1, tip)
    }
  }
  function stoneTower(x: number, y: number, h: number, s: number, t: number, beacon = false) {
    box(x - s - 1, y - h, s * 2 + 3, h, '#081831')
    box(x - s, y - h, s * 2, h, '#30406a')
    box(x - s, y - h, s - 1, h, '#172948')
    box(x + s - 2, y - h, 2, h, '#b06f74')
    for (let i = 4; i < h - 1; i += 6) {
      box(x - 2, y - i, 1, 2, '#ffa34a')
      box(x + 1, y - i - 1, 2, 3, i % 3 === 1 ? '#ffc45f' : '#ffec9b')
    }
    box(x - s - 2, y - h - 2, s * 2 + 5, 3, '#0a1c3e')
    if (beacon) {
      box(x - s, y - h - 9, s * 2 + 1, 7, '#162653')
      box(x - s + 1, y - h - 8, s * 2 - 1, 5, '#ffb136')
      box(x - 2, y - h - 8, 4, 5, '#fffbc5')
      beam(x, y - h - 6, 17, '#ffbd3d')
      h += 8
    }
    for (let i = 0; i <= s + 3; i++) {
      const half = s + 3 - i
      box(x - half, y - h - i - 2, 2 * half + 1, 1, '#4c2242')
      box(x, y - h - i - 2, half, 1, '#c64b43')
      box(x + half, y - h - i - 2, 1, 1, '#ff9270')
    }
    const top = y - h - s - 5
    box(x, top - 9, 1, 10, '#ffcd76')
    for (let i = 1; i < 11; i++)
      box(x + i, top - 9 + Math.sin(i * 0.6 + t * 12), 1, i <= 8 ? 4 : 2, '#ffb03e')
  }
  function foreground(t: number) {
    const drift = Math.round(4 * Math.cos(t * 2.5))
    for (let x = -5; x < 131; x++) {
      const y = 133 + Math.cos(x * 0.1) * 1.3 + Math.max(0, x - 104) * 0.34
      box(x + drift, y, 1, Math.max(1, 151 - y), '#102849')
      box(x + drift, y, 1, 1, '#93555a')
      if (x % 6 < 2) box(x + drift, 148, 1, Math.max(1, 3 + 2 * Math.sin(x)), '#182e56')
    }
    for (const [xx, b, w, h] of town) {
      const x = xx + drift,
        y = 138 - b
      box(x - w, y - h, w * 2, h + 8, '#152647')
      box(x, y - h, w, h + 7, '#3d3659')
      for (let j = 0; j < w; j++) box(x - w + j, y - h - j, w * 2 - j * 2, 1, j % 2 ? '#6d3248' : '#a54a4d')
      if (b % 3) box(x + 1, y - h + 3, 2, 3, '#ffd770')
      if (b % 2) box(x - 3, y - h + 2, 1, 2, '#ff9955')
    }
    stoneTower(57 + drift, 128, 33, 6, t)
    stoneTower(42 + drift, 130, 22, 4, t + 0.5)
    stoneTower(74 + drift, 128, 17, 4, t + 0.75)
    stoneTower(106 + drift, 134, 15, 3, t)
    for (let x = 315; x < 430; x++) {
      const y = 145 - Math.max(0, x - 320) * 0.22 - Math.sin(x * 0.11) * 2
      box(x + drift, y, 1, 13, '#102446')
      box(x + drift, y, 1, 2, '#544560')
    }
    for (const [x, h] of trees) if (x >= 341) fir(x + drift, 143 - (x - 320) * 0.19, h, '#102443', '#334a6e')
    stoneTower(337 + drift, 142, 27, 4, t, true)
    for (const [x, h] of trees) if (x < 86) fir(x + drift, 147, h, '#0b1c38', '#273d5d')
    for (let x = 0; x < W; x++) {
      const y = H - 30 + Math.min(x, 416 - x) * 0.41 + Math.sin(x * 0.14) * 2
      if (y < H) box(x, y, 1, H - y, '#07152d')
    }
    for (const [x, h, b] of pine)
      fir(x + drift * 2, 161 + b + Math.min(x, 416 - x) * 0.38, h, '#06152e', '#17294c')
  }
  function meteor(x: number, y: number, r: number, length: number, t: number, big = false) {
    const vx = big ? 0.98 : 1.42
    beam(x, y, big ? 40 : 13, big ? '#ff7c36' : '#ffa859')
    for (let layer = 0; layer < 4; layer++) {
      const top = length * [1, 0.87, 0.6, 0.41][layer]
      const trail = ['#f66d3644', '#fa6841', '#ffc05b', '#fffac3'][layer]
      for (let i = top; i >= 0; i--) {
        const l = i / top,
          th = Math.max(0.4, r * (1 - l) * (1.35 - layer * 0.34))
        const wiggle = Math.sin(i * 0.58 + t * 43) * l * r * 0.22
        const px = x + i * vx + wiggle,
          py = y - i
        box(px - th, py, th * 2 + 1, 1, trail)
      }
    }
    if (big) {
      disk(x, y, r, '#fff1a2')
      disk(x + 1, y - 1, r - 2, '#ff7332')
      disk(x + 2, y - 2, r - 3, '#822d47')
      disk(x + 4, y - 3, r - 5, '#4b2242')
      disk(x - 1, y - 4, 1.6, '#ff8441')
      disk(x + 5, y, 1, '#ffe183')
      for (const [u, v, a] of spray.slice(0, 46)) {
        const dist = (u + t * 2.6) % 1,
          xx = x + length * dist * vx + (v - 0.5) * (15 + dist * 19),
          yy = y - length * dist
        line(xx, yy, xx + a * 4, yy - a * 4, u > 0.7 ? '#ffb642' : '#ffe091')
      }
    } else disk(x, y, r, '#fffde3')
  }
  function explosion(x: number, y: number, q: number, r: number) {
    if (q < 0 || q > 1) return
    const a = arc(q) ** 0.62
    beam(x, y - 9, 6 + r * 2.4 * a, '#ff9737')
    for (let i = -1; i <= 1; i += 2) {
      for (let n = 0; n < r * 2.5; n++) {
        const dx = n * ease(q * 1.8),
          y1 = y - (1 - n / (r * 2.5)) * a * r * 0.22
        if (n % 4 < 2 || n < r) box(x + dx * i, y1, 2, 1, '#ffdfa2')
      }
    }
    for (const [u, v, w, k] of spray) {
      const flight = limit(q * 1.27 - k * 0.18),
        px = x + (w - 0.5) * 2 * r * (v + 0.78) * flight
      const py = y - 4 * flight * (1 - flight) * r * (0.3 + u)
      if (py > y - 1) continue
      box(px, py, 1 + Number(v > 0.55), 1 + Number(w > 0.7), k < 0.5 ? '#ff8841' : '#fffeba')
      if (w > 0.72) box(px, py + 2, 1, 1, '#ff5347')
    }
    for (let j = 5; j >= 0; j--) {
      const b = (j - 2.5) / 3,
        dx = r * b * 0.58,
        dy = r * (1 - Math.abs(b)) * 0.5
      disk(x + dx * a, y - dy * a, r * a * (0.28 + (j % 2) * 0.13), '#e45b39')
      disk(x + dx * a, y - dy * a + 2, r * a * 0.24, '#ffac41')
    }
    disk(x, y, r * 0.54 * a, '#ffdf70')
    disk(x, y, r * 0.33 * a, '#fff7c7')
  }
  function eruption(t: number) {
    const peak = 228,
      top = 76,
      heat = ease(t * 3.4)
    for (let x = 130; x <= 345; x++) {
      const dx = x - peak,
        b = Math.max(0, Math.abs(dx) - 9)
      const y = Math.min(
        122,
        top + Math.pow(b, 0.84) * 1.19 + Math.sin(x * 0.33) * 1.25 + Math.cos(x * 0.15) * 1.1,
      )
      box(x, y, 1, 124 - y, dx < 0 ? '#383059' : '#242549')
      box(x, y, 1, 1 + Math.max(0, 4 - b * 0.07), Math.abs(dx) < 15 ? '#ee6437' : '#814263')
    }
    for (let i = 0; i < 6; i++) {
      let last = peak
      for (let j = 1; j < 45 * ease((t - i * 0.035) * 1.8); j++) {
        const x =
          peak + (i - 2.5) * (0.38 * j + 1) + Math.sin(j * 0.19 + i * 5) * 2 + (Math.floor(j / 12) % 2) * 1.7
        line(last, top + j - 1, x, top + j, '#da3c34', 3)
        line(last, top + j - 1, x, top + j, j % 8 < 3 ? '#ffbc47' : '#ff7937', 1)
        last = x
      }
    }
    for (let j = 32; j >= 0; j--) {
      const a = (j / 32) * ease(t * 2.8)
      const x = peak + 34 * a * a + Math.sin(t * 5 + j) * 10 * a,
        y = top - 7 - 58 * a
      const r = heat * (7 + 22 * a) * (0.8 + Math.cos(j) * 0.16)
      disk(x, y, r, '#592d56', 0.83)
      disk(x - 2, y - 3, r * 0.81, '#302750', 0.87)
    }
    beam(peak, top, 43 * heat + 2, '#ff6332')
    for (const [a, b, k, v] of spray) {
      const f = (v + t * 2.6) % 1,
        xx = peak + (b - 0.5) * 119 * f,
        yy = top - 4 * f * (1 - f) * heat * (7 + 39 * k) + f * f * 12
      if (heat > 0.05)
        line(xx, yy, xx - 1, yy + 4 * (1 - f), a > 0.5 ? '#ff883b' : '#ffe260', b > 0.7 ? 1 : 2)
    }
    disk(peak, top, 10, '#ffcf42', 0.3)
  }
  function wave(t: number) {
    const flow = ease((t - 0.03) * 0.98),
      peak = 334 - flow * 232,
      height = 12 + 77 * arc(t * 0.94)
    const surface = (x: number) => {
      const z = x - peak
      return 139 - Math.exp(-((z < 0 ? z / 30 : z / 85) ** 2)) * height + 2 * Math.cos(z * 0.09 + t * 8)
    }
    for (let x = 0; x < W; x++) {
      const y = surface(x)
      if (y > 135) continue
      box(x, y, 1, 148 - y, '#165189')
      box(x, y, 1, (146 - y) * 0.7, '#147fad')
      box(x, y, 1, (146 - y) * 0.38, '#2cbacf')
      box(x, y, 1, 3 + Math.sin(x * 0.16 + t * 7) * 1.4, '#a0edee')
      box(x, y, 1, 1, '#fffde8')
      if (x % 8 < 2) box(x, y + 7, 1, Math.max(1, (146 - y) * 0.41), '#86e0ed77')
    }
    const crestY = surface(peak),
      r = height * 0.37
    for (let i = 0; i < 85; i++) {
      const angle = (-i / 84) * 4.8 + 1.4
      const radius = r * (1 - (0.46 * i) / 85)
      const x = peak - 9 - Math.sin(angle) * radius,
        y = crestY + r * 0.57 - Math.cos(angle) * radius
      disk(x, y, Math.max(1, r * 0.34 * (1 - i / 90)), i < 32 ? '#72e1e2' : '#d5fffb')
    }
    for (const [a, b, c, k] of spray) {
      const xx = peak + (a - 0.53) * 93
      const phase = (t * 2 + k) % 1
      const y = surface(xx) - Math.sin(phase * Math.PI) * c * 24
      disk(xx - 12 * phase, y, 1 + b * 1.6, k > 0.4 ? '#eafff2' : '#62d2e8')
      if (a > 0.15) box((a * W + t * 215) % W, 19 + b * 136, 2, 1, '#aff5ff99')
    }
  }
  return (t: number) => {
    ctx.drawImage(backdrop, 0, 0)
    for (const [x, y, kind, phase] of stars) {
      const glow = Math.sin(t * 10 + phase)
      if (kind < 3 && glow > 0.32) {
        box(x - 1, y, 3, 1, '#97cfff')
        box(x, y - 1, 1, 3, '#97cfff')
      }
      box(x, y, 1, 1, glow < -0.3 ? '#738dd7' : kind === 2 ? '#ffeca4' : '#e2f1ff')
    }
    const moonX = 85 + (d.variant % 15)
    beam(moonX, 41, 38, '#8ee8ff')
    disk(moonX, 41, 14, '#ffe291')
    disk(moonX - 1, 39, 13, '#fff7cd')
    disk(moonX + 4, 37, 10, '#343e80')
    for (const [x, y, l, n] of clouds) {
      const delta = t * (4 + n * 2)
      const color = y < 70 ? '#4a5099' : '#9967a2'
      box(x - delta, y, l * 1.5, 2, color)
      box(x + 3 - delta, y - 2, l * 0.72, 2, color)
      box(x + l * 0.36 - delta, y - 4, l * 0.42, 2, color)
      box(x + l * 0.54 - delta, y + 2, l * 0.89, 1, y < 70 ? '#7d77bc' : '#eb919b')
    }
    for (let j = 0; j < 3; j++)
      for (let x = 0; x < W; x++) {
        const u = x + Math.round(t * 3) * j
        const ridge =
          15 * Math.abs(Math.cos(u * 0.024 + j * 12)) +
          6 * Math.sin(u * 0.052 + j * 4) +
          2 * Math.sin(u * 0.17 + j) +
          0.94 * Math.sin(u * 0.59)
        const y = 100 + j * 9 + ridge * 0.67 - 8 * Math.cos(u * 0.01 + j)
        if (y < sea) box(x, y, 1, sea - y, ['#965f91', '#5b5088', '#383c72'][j])
      }
    if (volcano) eruption(t)
    if (single) {
      const f = limit(t / 0.61)
      if (t < 0.62) meteor(371 - 168 * f, 119 * f * f * 0.28 + 102 * f - 21, 10, 88, t, true)
      explosion(203, 118, (t - 0.6) / 0.53, 56)
    } else if (!volcano && !water) {
      for (const [x, y, impact, period, len] of streaks) {
        const f = (t - impact) / period
        if (f >= -1.2 && f < 0) meteor(x - f * 130, y + f * 95, period > 0.23 ? 2 : 1, len, t)
        if (f >= 0 && f < 1) explosion(x, y, f, 6 + period * 22)
      }
    }
    const flare = single ? arc((t - 0.58) / 0.54) : volcano ? ease(t * 3) * 0.8 : 0
    for (const [x, s, w, b] of lights) {
      const y = sea + Math.floor(s ** 1.6 * 55),
        u = x + Math.cos(t * 12 + b) * 3
      const reflection = Math.abs(u - 211) < (12 + s * 72) * flare && b < 4
      box(
        u,
        y,
        w * (0.3 + s),
        1,
        reflection ? (b < 2 ? '#ffcc6c' : '#e8785e') : b < 1.2 ? '#79a9d5' : b < 2 ? '#a17fb0' : '#50a4d350',
      )
    }
    if (water) wave(t)
    foreground(t)
  }
}
export function animateScene(
  canvas: HTMLCanvasElement,
  d: Disaster,
  still: boolean,
  progress: HTMLElement,
  done: () => void,
) {
  const paint = scenePainter(canvas, d),
    duration = still ? 3000 : 4100
  const start = performance.now()
  let handle = 0,
    timeout = 0,
    prior = -1
  if (still) {
    paint(d.kind === 'asteroid' ? 0.44 : d.kind === 'meteors' ? 0.42 : 0.66)
    progress.hidden = true
    timeout = window.setTimeout(done, duration)
  } else {
    const frame = (now: number) => {
      const t = limit((now - start) / duration)
      const tick = Math.floor(t * duration * 0.03)
      if (tick !== prior || t === 1) {
        paint(t)
        prior = tick
        progress.style.transform = 'scaleX(' + t + ')'
      }
      if (t < 1) handle = requestAnimationFrame(frame)
      else done()
    }
    frame(start)
  }
  return () => {
    cancelAnimationFrame(handle)
    clearTimeout(timeout)
  }
}
