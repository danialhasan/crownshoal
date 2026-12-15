import { houses, level, maxHp, moves, on, targets, type Cell, type Game, type Unit } from './rules.ts'
import type { View } from './protocol.ts'
import { tileSprite, unitSprite } from './sprites.ts'

type Point = { x: number; y: number }
const point = (c: Cell) => ({ x: (c.q - c.r) * 40, y: (c.q + c.r) * 24 })
const lift = (c: Cell) => (c.terrain === 'hill' ? 11 : c.terrain === 'sea' ? 0 : 7)
const polygon = [
  [-40, 0],
  [0, -24],
  [40, 0],
  [0, 24],
]
const gap = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y)
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches
export class Board {
  private ctx: CanvasRenderingContext2D
  private w = 0
  private h = 0
  private z = 1
  private fitScale = 1
  private x = 0
  private y = 0
  private r: View
  private g: Game
  private sel = -1
  private hover = -1
  private cursor = -1
  private visible = new Set<number>()
  private seen = new Set<number>()
  private walk = new Map<number, number>()
  private hits = new Set<number>()
  private tiles = new Map<number, HTMLCanvasElement>()
  private sprites = new Map<string, HTMLCanvasElement>()
  private pointers = new Map<number, Point>()
  private start?: Point
  private dragged = false
  private last = 0
  private anim = 0
  private events = new AbortController()
  private motion = new Map<number, { start: number; from: Point }>()
  private effects: { pos: Point; label: string; color: string; start: number }[] = []
  constructor(
    private canvas: HTMLCanvasElement,
    r: View,
    private pick: (at: number) => void,
  ) {
    this.r = r
    this.g = r.game!
    this.ctx = canvas.getContext('2d', { alpha: false })!
    this.resize()
    this.update(r, -1)
    this.fit()
    const signal = this.events.signal
    window.addEventListener(
      'resize',
      () => {
        this.resize()
        this.fit()
      },
      { signal },
    )
    canvas.addEventListener(
      'pointerdown',
      (e) => {
        if (e.button !== 0) return
        canvas.setPointerCapture(e.pointerId)
        const p = { x: e.clientX, y: e.clientY }
        this.pointers.set(e.pointerId, p)
        this.start = p
        this.dragged = this.pointers.size > 1
      },
      { signal },
    )
    canvas.addEventListener(
      'pointermove',
      (e) => {
        const p = { x: e.clientX, y: e.clientY }
        const prev = this.pointers.get(e.pointerId)
        if (!prev) {
          this.hover = this.hit(p)
          return
        }
        if (this.start && gap(p, this.start) > 6) this.dragged = true
        if (this.pointers.size === 2) {
          const other = [...this.pointers].find(([id]) => id !== e.pointerId)![1]
          const old = gap(prev, other)
          if (old > 3) this.zoom(gap(p, other) / old, { x: (other.x + p.x) / 2, y: (other.y + p.y) / 2 })
        } else if (this.dragged) {
          this.x += p.x - prev.x
          this.y += p.y - prev.y
          this.clamp()
        }
        this.pointers.set(e.pointerId, p)
        this.hover = -1
      },
      { signal },
    )
    canvas.addEventListener(
      'pointerup',
      (e) => {
        if (this.pointers.has(e.pointerId) && !this.dragged) {
          this.cursor = this.hit({ x: e.clientX, y: e.clientY })
          this.pick(this.cursor)
        }
        this.pointers.delete(e.pointerId)
        this.start = undefined
      },
      { signal },
    )
    canvas.addEventListener(
      'pointercancel',
      (e) => {
        this.pointers.delete(e.pointerId)
        this.dragged = true
      },
      { signal },
    )
    canvas.addEventListener('pointerleave', () => (this.hover = -1), { signal })
    canvas.addEventListener(
      'wheel',
      (e) => {
        e.preventDefault()
        this.zoom(Math.exp(Math.max(-0.3, Math.min(0.3, -e.deltaY * 0.002))), {
          x: e.clientX,
          y: e.clientY,
        })
      },
      { passive: false, signal },
    )
    window.addEventListener(
      'keydown',
      (e) => {
        if (document.getElementById('shade')?.childElementCount) return
        if (e.key === '+' || e.key === '=') this.zoom(1.25)
        if (e.key === '-') this.zoom(0.8)
        if (e.key.startsWith('Arrow')) {
          e.preventDefault()
          const c =
            this.g.cells[this.cursor] ||
            this.g.cells[this.sel] ||
            this.g.cells.find((c) => c.owner === this.r.you && c.city)!
          if (!c) return
          const dx = e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0
          const dy = e.key === 'ArrowUp' ? -1 : e.key === 'ArrowDown' ? 1 : 0
          const next = this.g.cells.find((b) => b.r === c.r + dy && b.q === c.q + dx)
          this.hover = this.cursor = next?.id ?? c.id
          this.focus(this.cursor, false)
          this.canvas.focus({ preventScroll: true })
        }
        if (e.key === 'Enter' && document.activeElement === canvas && this.cursor >= 0)
          this.pick(this.cursor)
      },
      { signal },
    )
    const loop = (now: number) => {
      if (!document.hidden && now - this.last > (this.motion.size ? 15 : 50)) {
        this.last = now
        this.draw(now)
      }
      this.anim = requestAnimationFrame(loop)
    }
    this.anim = requestAnimationFrame(loop)
  }
  destroy() {
    cancelAnimationFrame(this.anim)
    this.events.abort()
  }
  private resize() {
    this.w = this.canvas.clientWidth
    this.h = this.canvas.clientHeight
    const dpr = Math.min(2, devicePixelRatio || 1)
    this.canvas.width = Math.round(this.w * dpr)
    this.canvas.height = Math.round(this.h * dpr)
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    this.ctx.imageSmoothingEnabled = false
    const n = this.g.radius
    this.fitScale = Math.max(
      0.32,
      Math.min(2.6, (this.w - 30) / (80 * (2 * n + 1)), (this.h - 155) / (96 * n + 85)),
    )
  }
  fit(full = false) {
    this.z = full ? this.fitScale : Math.max(this.w < 700 ? 1.06 : 0.93, this.fitScale)
    this.x = this.w / 2
    this.y = this.h / 2 - 2
    const home = this.g.cells.find((c) => c.owner === this.r.you && c.city)
    if (home && !full && this.z > this.fitScale * 1.08) {
      const p = point(home)
      this.x -= p.x * this.z * 0.72
      this.y -= p.y * this.z * 0.72
    }
    this.clamp()
  }
  private clamp() {
    const bx = this.z * 80 * this.g.radius,
      by = this.z * 48 * this.g.radius
    this.x = Math.max(this.w / 2 - bx, Math.min(this.w / 2 + bx, this.x))
    this.y = Math.max(this.h / 2 - by - 60, Math.min(this.h / 2 + by, this.y))
  }
  focus(id: number, force = true) {
    const c = this.g.cells[id]
    if (!c) return
    const p = point(c),
      x = this.x + p.x * this.z,
      y = this.y + p.y * this.z
    if (force || x < 65 || x > this.w - 65 || y < 135 || y > this.h - 218) {
      this.x = this.w / 2 - p.x * this.z
      this.y = this.h * 0.43 - p.y * this.z
      this.clamp()
    }
  }
  zoom(factor: number, p: Point = { x: this.w / 2, y: this.h / 2 }) {
    const z = Math.max(this.fitScale * 0.9, Math.min(3.8, this.z * factor))
    this.x = p.x + ((this.x - p.x) * z) / this.z
    this.y = p.y + ((this.y - p.y) * z) / this.z
    this.z = z
    this.clamp()
  }
  private hit(p: Point) {
    const x = (p.x - this.x) / this.z,
      y = (p.y - this.y) / this.z
    const c = this.g.cells.findLast((b) => {
      const center = point(b),
        dx = Math.abs(center.x - x),
        dy = Math.abs(center.y - lift(b) - y)
      return dx * 0.6 + dy <= 24.6
    })
    return c?.id ?? -1
  }
  update(next: View, sel: number) {
    const g = next.game!,
      now = performance.now()
    const shown = new Set(next.visible)
    const seen = new Set(g.winner === null ? g.players[next.you].seen : next.visible)
    for (const c of g.cells) {
      const prev = this.g.cells[c.id]
      if (
        !this.tiles.has(c.id) ||
        this.seen.has(c.id) !== seen.has(c.id) ||
        JSON.stringify(prev) !== JSON.stringify(c)
      ) {
        this.tiles.set(c.id, tileSprite(g, c, !seen.has(c.id) && !c.city && !c.beacon))
      }
      if (prev?.owner !== c.owner && c.owner === next.you)
        this.effects.push({
          pos: point(c),
          label: c.city ? 'Claimed!' : 'Beacon lit!',
          start: now,
          color: '#ffe36a',
        })
      if (prev?.chest && !c.chest && shown.has(c.id))
        this.effects.push({ pos: point(c), label: '+3 gold', start: now, color: '#ffe36a' })
    }
    for (const id of this.motion.keys()) if (!g.units.some((u) => u.id === id)) this.motion.delete(id)
    if (!reduce)
      for (const u of this.g.units) {
        const nextUnit = g.units.find((v) => v.id === u.id)
        if (nextUnit && u.at !== nextUnit.at)
          this.motion.set(u.id, { start: now, from: point(this.g.cells[u.at]) })
        const delta = (nextUnit?.hp || 0) - u.hp
        if (delta && shown.has(u.at))
          this.effects.push({
            pos: point(this.g.cells[u.at]),
            label: delta > 0 ? '+' + delta : String(delta),
            start: now,
            color: delta > 0 ? '#90ff7e' : '#ff8870',
          })
      }
    this.r = next
    this.g = g
    this.visible = shown
    this.seen = seen
    this.select(sel)
  }
  select(id: number) {
    this.sel = id
    const u = on(this.g, id),
      ready = u && u.p === this.r.you && u.p === this.g.active && this.g.winner === null
    this.walk = ready ? moves(this.g, u) : new Map()
    this.hits = new Set(ready ? targets(this.g, u).map((v) => v.at) : [])
  }
  private diamond(x: number, y: number, scale: number, stroke: string, width: number, fill?: string) {
    const ctx = this.ctx
    ctx.beginPath()
    for (const [dx, dy] of polygon) ctx.lineTo(x + dx * scale, y + dy * scale)
    ctx.closePath()
    if (fill) {
      ctx.fillStyle = fill
      ctx.fill()
    }
    ctx.strokeStyle = stroke
    ctx.lineWidth = width
    ctx.stroke()
  }
  private text(label: string, x: number, y: number, size: number, color: string, background = false) {
    const ctx = this.ctx
    ctx.font = size + 'px "Jersey 10", monospace'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    const w = ctx.measureText(label).width
    if (background) {
      ctx.fillStyle = '#071e42e6'
      ctx.fillRect(x - w / 2 - 4, y - size * 0.41, w + 8, size * 0.87)
    } else {
      ctx.lineWidth = 3
      ctx.strokeStyle = '#092746'
      ctx.lineJoin = 'round'
      ctx.strokeText(label, x, y)
    }
    ctx.fillStyle = color
    ctx.fillText(label, x, y)
  }
  private paintUnit(u: Unit, time: number) {
    const ctx = this.ctx,
      c = this.g.cells[u.at],
      h = this.g.players[u.p].house,
      sea = c.terrain === 'sea'
    const key = h + u.kind + c.terrain
    if (!this.sprites.has(key)) this.sprites.set(key, unitSprite(h, u.kind, sea))
    const pt = point(c),
      anim = this.motion.get(u.id)
    if (anim) {
      const t = Math.min(1, (time - anim.start) / 260)
      pt.x = anim.from.x + (pt.x - anim.from.x) * t
      pt.y = anim.from.y + (pt.y - anim.from.y) * t - Math.sin(Math.PI * t) * 11
      if (t === 1) this.motion.delete(u.id)
    }
    const x = pt.x + (c.city || c.beacon ? 12 : 0),
      y = pt.y + (c.city ? -9 : c.beacon ? 0 : -lift(c))
    const idle = u.p === this.r.you && this.g.active === u.p && !u.used && this.g.winner === null
    const bob = reduce ? 0 : Math.round(Math.sin(time * 0.003 + u.id) * (sea || idle ? 1.3 : 0))
    if (u.used && u.p === this.g.active) ctx.globalAlpha = 0.82
    ctx.drawImage(this.sprites.get(key)!, x - 23, y - 32 + bob)
    ctx.globalAlpha = 1
    ctx.fillStyle = '#081d3f'
    ctx.fillRect(x - 14, y + 11, 28, 6)
    ctx.fillStyle = houses[h].color
    ctx.fillRect(x - 13, y + 12, Math.ceil((26 * u.hp) / maxHp(this.g, u)), 4)
    ctx.fillStyle = houses[h].shadow
    ctx.fillRect(x - 13, y + 15, Math.ceil((26 * u.hp) / maxHp(this.g, u)), 1)
    if (idle) {
      ctx.fillStyle = '#071c3e'
      ctx.fillRect(x - 18, y + 10, 7, 7)
      ctx.fillStyle = '#fffbd0'
      ctx.fillRect(x - 17, y + 11, 5, 5)
    }
  }
  private draw(now: number) {
    const ctx = this.ctx,
      w = this.w,
      h = this.h,
      t = reduce ? 0 : now / 1000
    const grad = ctx.createRadialGradient(
      w * 0.5,
      h * 0.44,
      0,
      w * 0.5,
      h * 0.5,
      Math.max(w * 0.66, h * 0.8),
    )
    grad.addColorStop(0, '#168dc1')
    grad.addColorStop(0.63, '#0a6bb0')
    grad.addColorStop(1, '#073c80')
    ctx.fillStyle = grad
    ctx.fillRect(0, 0, w, h)
    for (let i = 0; i < (w * h) / 2000; i++) {
      const x = (((i * 137.7 + Math.sin(i * 57.43) * 200 + this.x * 0.35) % w) + w) % w,
        y = (((i * 79.5 + Math.cos(i * 120.3) * 160 + this.y * 0.35) % h) + h) % h
      ctx.fillStyle = i % 5 === 0 ? '#91eaff44' : '#408fcd55'
      ctx.fillRect(Math.round(x + Math.sin(t + i) * 2), Math.round(y), 4 + ((i * 47) % 18), 2)
      if (i % 4 === 0) ctx.fillRect(Math.round(x + 7), Math.round(y + 3), 6, 1)
    }
    ctx.save()
    ctx.translate(Math.round(this.x), Math.round(this.y))
    ctx.scale(this.z, this.z)
    const shown = this.g.cells.filter((c) => {
      const p = point(c)
      return (
        Math.abs(this.x + p.x * this.z - w / 2) < w / 2 + 65 * this.z &&
        Math.abs(this.y + p.y * this.z - h / 2) < h / 2 + 65 * this.z
      )
    })
    for (const c of shown) {
      const { x, y } = point(c)
      this.diamond(x, y + 5, 1, '#0a3a79', 3, '#0a4989')
    }
    for (const c of shown) {
      const { x, y } = point(c)
      ctx.drawImage(this.tiles.get(c.id)!, x - 41, y - 50)
      if (!this.visible.has(c.id) && this.seen.has(c.id))
        this.diamond(x, y - lift(c), 1, '#0d438535', 0.4, '#133c8052')
      if (c.terrain === 'sea' && this.seen.has(c.id) && Math.sin(t * 2 + c.id * 4) > 0.65) {
        ctx.fillStyle = '#aafff0'
        ctx.fillRect(x - 12, y - 10, 6, 1)
        ctx.fillRect(x - 7, y - 12, 4, 1)
      }
    }
    for (const c of shown) {
      const { x, y: cy } = point(c),
        y = cy - lift(c)
      if (c.owner !== null) this.diamond(x, y, 0.93, houses[this.g.players[c.owner].house].color, 1.8)
      if (this.walk.has(c.id)) {
        this.diamond(x, y, 0.9, '#a9ffff', 1.3, '#75fcfc39')
        ctx.beginPath()
        ctx.arc(x, y, 4.5, 0, Math.PI * 2)
        ctx.fillStyle = '#0f5971'
        ctx.fill()
        ctx.beginPath()
        ctx.arc(x, y, 3, 0, Math.PI * 2)
        ctx.fillStyle = '#c8fff7'
        ctx.fill()
      }
      if (this.hits.has(c.id)) this.diamond(x, y, 0.92, '#ff553f', 3, '#ff3c3949')
      if (this.sel === c.id) {
        this.diamond(x, y, 0.95, '#824930', 5)
        this.diamond(x, y, 0.95, '#ffe65e', 3)
      } else if (this.hover === c.id) this.diamond(x, y, 0.94, '#fffcdf', 2, '#ffffee33')
      if (c.city) {
        const name = (c.city.capital !== null ? '★ ' : '') + c.city.name + ' ' + level(c)
        this.text(
          name,
          x,
          cy + 14,
          Math.min(15, Math.max(11, 16 / this.z)),
          c.owner === null ? '#fff3d3' : '#ffe269',
          true,
        )
      }
      if (c.beacon && !on(this.g, c.id) && Math.sin(t * 3 + c.id) > 0) {
        ctx.fillStyle = '#fffbb2'
        ctx.fillRect(x - 1, y - 23, 3, 4)
      }
    }
    for (const u of this.g.units) this.paintUnit(u, now)
    this.effects = this.effects.filter((f) => now - f.start < 1200)
    for (const f of this.effects)
      this.text(f.label, f.pos.x, f.pos.y - 28 - (now - f.start) / 50, 19, f.color)
    ctx.restore()
  }
}
