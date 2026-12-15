import { mapColor } from './terrainArt.ts'
import { atCoordinate, territory, type Cell, type Game } from './rules.ts'
import { style, numberOf, colorFor, overview } from './mapStyle.ts'
type Context = CanvasRenderingContext2D
type Label = { id: number; at: number; count: number; weight: number }
const edges = [
  [0, -1],
  [1, 0],
  [0, 1],
  [-1, 0],
]
const corners = [
  [0, -24],
  [40, 0],
  [0, 24],
  [-40, 0],
]
const xOf = (c: Cell) => (c.q - c.r) * 40
const yOf = (c: Cell) => (c.q + c.r) * 24
const ownerOf = (g: Game, c: Cell, visible: Set<number>) => {
  if (!visible.has(c.id)) return -1
  if (c.owner !== null) return c.owner
  const source = territory(g, c)
  if (source && visible.has(source.id)) return source.owner ?? -1
  return c.control ?? -1
}
export function houseMark(
  ctx: Context,
  x: number,
  y: number,
  label: string,
  color: string,
  z: number,
  selected = false,
  small = false,
) {
  ctx.save()
  ctx.translate(x, y)
  ctx.scale(1 / z, 1 / z)
  const fs = small ? 16 : 18
  ctx.font = fs + 'px "Jersey 10",monospace'
  const w = Math.ceil(ctx.measureText(label).width / 2) + (small ? 4 : 6),
    h = small ? 8 : 10
  if (selected) {
    ctx.fillStyle = '#fff7c9'
    ctx.fillRect(-w - 2, -h - 2, w * 2 + 4, 2 * h + 4)
  }
  ctx.fillStyle = '#061a35'
  ctx.fillRect(-w, -h, 2 * w, 2 * h)
  ctx.fillStyle = color
  ctx.fillRect(-w, -h, w * 2, 2)
  ctx.fillRect(-w, h - 2, w * 2, 2)
  ctx.fillStyle = '#fffce6'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(label, 0, 0)
  ctx.restore()
  return w
}
export function cartography(c: Cell) {
  if (c.height !== undefined) return mapColor(c)
  if (c.terrain === 'sea') return c.deep ? '#145590' : '#238ca9'
  if (c.terrain === 'wood') return '#487f62'
  if (c.terrain === 'hill') return '#a49872'
  return '#92b974'
}
// The overlay only uses cells in this player's projected view. Neutral land
// remains unclaimed, and fog never gains a border from an unseen city.
export class PoliticalMap {
  private chart = document.createElement('canvas')
  private lines = document.createElement('canvas')
  private dirty = true
  private labels: Label[] = []
  private owners = new Int16Array()
  private ownOutline?: { player: number; path: Path2D }
  invalidate() {
    this.dirty = true
    this.ownOutline = undefined
  }
  // The normal terrain view needs a readable home boundary too. Keep the
  // path cached and use screen-sized strokes so it remains thin while zooming.
  ownBorder(ctx: Context, g: Game, z: number, visible: Set<number>, player: number) {
    if (player < 0 || !g.players[player]) return
    if (this.ownOutline?.player !== player) {
      const path = new Path2D(), owners = new Map<number, number>()
      type Boundary = { start: string; end: string; direction: number; a: number[]; b: number[] }
      const boundary: Boundary[] = [], outgoing = new Map<string, Boundary[]>()
      // Grid vertices identify neighbors independently of their projected height.
      // Keeping each cell's inset points preserves the thin rim on the top face.
      const vertex = (c: Cell, i: number) => {
        const [q, r] = [[-1, -1], [1, -1], [1, 1], [-1, 1]][i]
        return `${2 * c.q + q},${2 * c.r + r}`
      }
      for (const id of visible) owners.set(id, ownerOf(g, g.cells[id], visible))
      for (const id of visible) {
        if (owners.get(id) !== player) continue
        const c = g.cells[id], x = xOf(c),
          y = yOf(c) - (c.height ?? (c.terrain === 'hill' ? 11 : c.terrain === 'sea' ? 0 : 7))
        for (let i = 0; i < 4; i++) {
          const d = edges[i], adj = atCoordinate(g, c.q + d[0], c.r + d[1])
          if (adj && owners.get(adj.id) === player) continue
          const a = corners[i], b = corners[(i + 1) % 4]
          const edge: Boundary = {
            start: vertex(c, i), end: vertex(c, (i + 1) % 4), direction: i,
            a: [x + a[0] * 0.97, y + a[1] * 0.97],
            b: [x + b[0] * 0.97, y + b[1] * 0.97],
          }
          boundary.push(edge)
          const next = outgoing.get(edge.start) ?? []
          next.push(edge)
          outgoing.set(edge.start, next)
        }
      }
      const visited = new Set<Boundary>()
      for (const first of boundary) {
        if (visited.has(first)) continue
        path.moveTo(first.a[0], first.a[1])
        let edge = first
        while (!visited.has(edge)) {
          visited.add(edge)
          path.lineTo(edge.b[0], edge.b[1])
          // Turn toward the owned face first at a diagonal contact. Otherwise
          // two separate islands would get stitched together at that vertex.
          const candidates = outgoing.get(edge.end) ?? []
          const next = [1, 0, 3, 2]
            .map((turn) => candidates.find((candidate) => candidate.direction === (edge.direction + turn) % 4))
            .find((candidate) => candidate !== undefined)
          if (!next || next === first) {
            path.closePath()
            break
          }
          // Connect the rim down/up the cliff instead of leaving a height gap.
          path.lineTo(next.a[0], next.a[1])
          edge = next
        }
      }
      this.ownOutline = { player, path }
    }
    ctx.save()
    ctx.lineJoin = ctx.lineCap = 'round'
    for (const [color, width] of [['#071d35', 4.5], ['#fff6d6', 3.2], [colorFor(g, player).color, 1.7]] as const) {
      ctx.strokeStyle = color
      ctx.lineWidth = width / z
      ctx.stroke(this.ownOutline.path)
    }
    ctx.restore()
  }
  private build(g: Game, visible: Set<number>, seen: Set<number>, focus: number) {
    const side = g.radius * 2 + 1,
      w = side * 40 + 8,
      h = side * 24 + 12
    for (const c of [this.chart, this.lines]) {
      c.width = w
      c.height = h
    }
    const ctx = this.chart.getContext('2d')!,
      lines = this.lines.getContext('2d')!
    for (const c of [ctx, lines]) {
      c.translate(w / 2, h / 2)
      c.scale(0.5, 0.5)
      c.lineJoin = 'round'
      c.lineCap = 'round'
    }
    const colors = g.players.map((p) => colorFor(g, p.id))
    const owners = (this.owners = new Int16Array(g.cells.length))
    const grouping = g.players.map((p) => ({ id: p.id, at: -1, count: 0, weight: 0 }))
    const fade = style.fade === 'yes' && focus >= 0
    for (const c of g.cells) {
      const owner = (owners[c.id] = ownerOf(g, c, visible))
      const x = xOf(c),
        y = yOf(c),
        known = seen.has(c.id) || c.beacon
      const muted = fade && owner !== focus
      const base = !known ? '#528abe' : !visible.has(c.id) ? '#527d92' : cartography(c)
      ctx.beginPath()
      ctx.moveTo(x, y - 24)
      ctx.lineTo(x + 40, y)
      ctx.lineTo(x, y + 24)
      ctx.lineTo(x - 40, y)
      ctx.closePath()
      ctx.fillStyle = ctx.strokeStyle = base
      ctx.lineWidth = 2
      ctx.stroke()
      ctx.fill()
      if (owner >= 0) {
        const group = grouping[owner]
        group.count++
        const weight =
          c.city?.capital === owner
            ? 7
            : c.city?.capital != null
              ? 6
              : c.city
                ? 3 + c.city.pop * 0.4
                : c.beacon
                  ? 2
                  : 1
        if (weight > group.weight) {
          group.weight = weight
          group.at = c.id
        }
        ctx.globalAlpha = muted ? 0.25 : c.terrain === 'sea' ? 0.57 : 0.88
        ctx.fillStyle = ctx.strokeStyle = colors[owner].color
        ctx.stroke()
        ctx.fill()
        ctx.globalAlpha = 1
      }
      if (known) {
        ctx.fillStyle = c.terrain === 'sea' ? '#91e3ee3d' : '#102d3a2a'
        if (c.terrain === 'hill') {
          ctx.beginPath()
          ctx.moveTo(x - 19, y + 8)
          ctx.lineTo(x + 1, y - 14)
          ctx.lineTo(x + 15, y + 8)
          ctx.fill()
          ctx.fillStyle = '#ffffff80'
          ctx.beginPath()
          ctx.moveTo(x - 7, y - 5)
          ctx.lineTo(x + 1, y - 14)
          ctx.lineTo(x + 7, y - 5)
          ctx.fill()
        } else if (c.terrain === 'wood') {
          for (const d of [-12, 0, 12]) {
            ctx.beginPath()
            ctx.moveTo(x + d - 7, y + 5)
            ctx.lineTo(x + d, y - 8 + (d ? 4 : 0))
            ctx.lineTo(x + d + 7, y + 5)
            ctx.fill()
          }
        } else if (c.terrain === 'sea' && c.id % 3 === 0) {
          ctx.fillRect(x - 11, y, 13, 2)
          ctx.fillRect(x + 3, y - 4, 5, 2)
        }
      }
    }
    for (const c of g.cells) {
      const owner = owners[c.id],
        x = xOf(c),
        y = yOf(c)
      for (let i = 0; i < 4; i++) {
        const d = edges[i],
          adj = atCoordinate(g, c.q + d[0], c.r + d[1])
        const other = adj ? owners[adj.id] : -1
        const a = corners[i],
          b = corners[(i + 1) % 4]
        const stroke = (dest: Context, col: string, width: number, inset = 1) => {
          dest.beginPath()
          dest.moveTo(x + a[0] * inset, y + a[1] * inset)
          dest.lineTo(x + b[0] * inset, y + b[1] * inset)
          dest.strokeStyle = col
          dest.lineWidth = width
          dest.stroke()
        }
        if (visible.has(c.id) && c.terrain !== 'sea' && adj && visible.has(adj.id) && adj.terrain === 'sea')
          stroke(ctx, '#b7f3deae', 3)
        if (!adj) stroke(ctx, '#0a3255', 4)
        if (owner < 0 || owner === other) continue
        const bright = focus === owner
        stroke(ctx, '#081e3d', bright ? 8 : 5)
        stroke(ctx, bright ? '#fff8ac' : '#ffffedc9', bright ? 4 : 1.6)
        stroke(lines, '#0a1e3edf', bright ? 6 : 5, 0.96)
        stroke(lines, bright ? '#ffffb4' : colors[owner].color, bright ? 4 : 3, 0.96)
      }
      if (c.city && visible.has(c.id)) {
        const n = c.city.capital !== null ? 9 : 6
        ctx.fillStyle = '#0b2242'
        ctx.fillRect(x - n, y - n, n * 2, n * 2)
        ctx.fillStyle = c.city.capital !== null ? '#fff4ad' : '#f4eed9'
        ctx.fillRect(x - n + 3, y - n + 3, 2 * n - 6, 2 * n - 6)
      } else if (c.beacon) {
        ctx.fillStyle = '#09234a'
        ctx.fillRect(x - 4, y - 9, 8, 18)
        ctx.fillStyle = '#ffe170'
        ctx.fillRect(x - 4, y - 8, 8, 7)
      }
    }
    this.labels = grouping
      .filter((l) => l.at >= 0)
      .sort((a, b) => Number(b.id === focus) - Number(a.id === focus) || b.count - a.count || a.id - b.id)
    this.dirty = false
  }
  paint(ctx: Context, g: Game, z: number, visible: Set<number>, seen: Set<number>, focus: number) {
    const weight = overview(z)
    if (weight === 0 && style.layers !== 'borders') return
    if (this.dirty) this.build(g, visible, seen, focus)
    const layer = weight ? this.chart : this.lines
    ctx.save()
    ctx.imageSmoothingEnabled = z < 0.5
    ctx.globalAlpha = weight || 1
    ctx.drawImage(layer, -layer.width, -layer.height, 2 * layer.width, 2 * layer.height)
    ctx.restore()
  }
  labelsOn(ctx: Context, g: Game, z: number, focus: number,
    tokens: readonly { x: number; y: number; radius?: number }[] = []) {
    if (style.names === 'off' || overview(z) < 0.5) return
    const used: number[][] = []
    // Reserve only visible compact dots, never positions from behind fog.
    const dots = tokens.filter(t => t.radius)
    ctx.save()
    for (const label of this.labels) {
      const { id } = label,
        c = g.cells[label.at],
        x = xOf(c),
        y = yOf(c) - 12
      if (focus >= 0 && style.fade === 'yes' && focus !== id) continue
      const named =
        style.names === 'name' ||
        (style.names === 'auto' &&
          (z > 0.55 || label.count * z >= 7 || id === focus || g.players.length <= 10))
      const text = named ? numberOf(id) + ' ' + g.players[id].name : numberOf(id)
      const size = named ? 18 : 16
      ctx.font = size + 'px "Jersey 10",monospace'
      const w = ctx.measureText(text).width / 2 + 9
      const overlapsLabel = (dy: number) => used.some(([u, v, l]) =>
        Math.abs(x * z - u) < l + w && Math.abs(y * z + dy - v) < (named ? 24 : 20))
      const free = (dy: number) => !overlapsLabel(dy) &&
        !dots.some(t => Math.abs((x - t.x) * z) < w && Math.abs((y - t.y) * z + dy) < (named ? 16 : 14))
      const shift = (dots.length ? [0, -20, 20, -32, 32] : [0]).find(free)
      if (shift === undefined && ((style.names === 'auto' && id !== focus) || overlapsLabel(0))) continue
      const dy = shift ?? 0
      used.push([x * z, y * z + dy, w])
      houseMark(ctx, x, y + dy / z, text, colorFor(g, id).color, z, id === focus, !named)
    }
    ctx.restore()
  }
}
