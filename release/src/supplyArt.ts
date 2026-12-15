import type { Cell, Game } from './rules.ts'
import { supplyPath, type SupplyNetwork } from './supply.ts'

type Point = { x: number; y: number }

// Only draw the viewer's chart. Keep the hit map, walk targets, unit badges
// and map selection independent of the optional supply overlay.
export function paintSupply(ctx: CanvasRenderingContext2D, g: Game, p: number, net: SupplyNetwork,
    selected: number, zoom: number, flat: boolean, point: (c: Cell) => Point,
    lift: (c: Cell) => number, onScreen: (c: Cell) => boolean) {
  const pos = (c: Cell) => {
    const {x, y} = point(c)
    return { x, y: y - (flat ? 0 : lift(c)) }
  }
  const outline = (at: number, size: number, foreground = false) => {
    const {x,y} = pos(g.cells[at])
    if (foreground) ctx.moveTo(x + 40 * size, y)
    else {
      ctx.moveTo(x, y - 24 * size)
      ctx.lineTo(x + 40 * size, y)
    }
    ctx.lineTo(x, y + 24 * size)
    ctx.lineTo(x - 40 * size, y)
    if (!foreground) ctx.closePath()
  }
  const stroke = (color: string, width: number) => {
    ctx.strokeStyle = color
    ctx.lineWidth = width / Math.max(.48, zoom)
    ctx.stroke()
  }
  ctx.save()
  ctx.lineJoin = 'round'
  ctx.beginPath()
  for (const c of g.cells) if (net.remaining[c.id] >= 0 && onScreen(c)) outline(c.id, 1)
  ctx.fillStyle = flat ? '#31edc565' : '#1cd5b634'
  ctx.fill()
  if (!flat) {
    ctx.beginPath()
    for (const c of g.cells) if (net.remaining[c.id] >= 0 && onScreen(c)) outline(c.id, .10)
    ctx.fillStyle = '#affff0'
    ctx.fill()
    stroke('#0e505e', 1.2)
  }
  ctx.beginPath()
  for (const c of g.cells) if ((net.source[c.id] === c.id || net.relays.has(c.id)) && onScreen(c))
    outline(c.id, .86, !flat && (c.city?.pop ?? 0) >= 8)
  stroke('#082c45', 5)
  stroke('#83ffeb', 2.6)

  const path = supplyPath(net, selected, g)
  if (path.length > 1) {
    ctx.beginPath()
    for (const id of path) {
      const {x,y} = pos(g.cells[id])
      ctx.lineTo(x,y)
    }
    stroke('#0d3448', 5)
    ctx.setLineDash([7 / zoom, 4 / zoom])
    stroke('#fff3a4', 3)
    ctx.setLineDash([])
  }
  ctx.beginPath()
  for (const u of g.units) if (u.p === p && net.remaining[u.at] < 0 && onScreen(g.cells[u.at]))
    outline(u.at, .84)
  stroke('#602c2d', 5)
  stroke('#ffb95a', 2.8)
  ctx.restore()
}
