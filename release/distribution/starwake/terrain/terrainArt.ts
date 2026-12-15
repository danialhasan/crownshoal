// Crownshoal terrainArt.ts, with only the local drawing contract retained.
type Biome = 'tundra'|'pine'|'meadow'|'golden'|'ochre'|'basalt'
type Cell = {
  terrain: 'grass'|'hill'|'wood'|'sea'
  biome?: Biome
  depth?: number
  height?: number
  coast?: number
  deep?: boolean
  city?: boolean
  resource?: boolean
  beacon?: boolean
}
// Light, shadow and top colors are kept distinct at the scale of a whole region.
type C = CanvasRenderingContext2D
const palette: Record<Biome, string[]> = {
  tundra: ['#d4f0ef', '#b5dbed', '#91bed3', '#6999bb', '#f4fcfa', '#a1c9df', '#466686', '#83becd'],
  pine: ['#75bd85', '#4d9a7b', '#77a391', '#478977', '#b3dfa1', '#599c7d', '#1d6060', '#4ba577'],
  meadow: ['#a1d765', '#77ba58', '#91b966', '#589850', '#cde984', '#84be54', '#226353', '#4baf58'],
  golden: ['#e4cf60', '#c4b449', '#c5ad5f', '#b5934d', '#f8eb93', '#c9ad44', '#9a4c34', '#eb8a36'],
  ochre: ['#eab970', '#d69b53', '#cf8858', '#b47444', '#ffdb8b', '#d19c54', '#874336', '#e26a38'],
  basalt: ['#9188a0', '#667481', '#7e6d87', '#53496c', '#c4a9ac', '#675f7a', '#285269', '#4a9983'],
}
const sea = ['#43c9c4', '#27b0c9', '#197fbb', '#145aa2']
const waterRim = ['#28b5b0', '#1698b9', '#146fac', '#104f96']
const shore = [
  [0, -24],
  [40, 0],
  [0, 24],
  [-40, 0],
]
export const mapColor = (c: Cell) => {
  if (c.terrain === 'sea') return c.depth === undefined ? (c.deep ? '#145590' : '#238ca9') : sea[c.depth]
  if (!c.biome) return c.terrain === 'wood' ? '#487f62' : c.terrain === 'hill' ? '#a49872' : '#92b974'
  const pal = palette[c.biome]
  return c.terrain === 'wood'
    ? pal[7]
    : c.terrain === 'hill'
      ? c.biome === 'tundra'
        ? '#e4f2fe'
        : c.biome === 'ochre'
          ? '#b6794b'
          : c.biome === 'basalt'
            ? '#635675'
            : '#92959a'
      : pal[0]
}
function rect(ctx: C, x: number, y: number, w: number, h: number, col: string) {
  ctx.fillStyle = col
  ctx.fillRect(x, y, w, h)
}
function hatch(ctx: C, x: number, y: number, dx: number, dy: number, k: number, color: string) {
  ctx.fillStyle = color
  for (let j = 0; j <= k; j++) ctx.fillRect(Math.round(x + (j * dx) / k), Math.round(y + (j * dy) / k), 2, 1)
}
function bank(ctx: C, mask: number, water: boolean, y: number, frost: boolean) {
  for (let i = 0; i < 4; i++)
    if (mask & (1 << i)) {
      const [x1, y1] = shore[i],
        [x2, y2] = shore[(i + 1) % 4]
      for (let j = 0; j < 40; j++) {
        const px = x1 + ((x2 - x1) * j) / 40,
          py = y1 + ((y2 - y1) * j) / 40
        if (water) {
          rect(ctx, Math.round(px * 0.91), Math.round(py * 0.91) + y, 2, 2, '#79e5d4')
          if ((j + 3 * i) % 14 < 10)
            rect(ctx, Math.round(px * 0.85), Math.round(py * 0.85) + y, 2, 1, '#e3fff0')
        } else {
          rect(ctx, Math.round(px * 0.952), Math.round(py * 0.952) + y, 2, 2, frost ? '#f2fbff' : '#f7cf79')
          if (j % 9 < 7)
            rect(ctx, Math.round(px * 0.91), Math.round(py * 0.91) + y, 2, 1, frost ? '#d9f4f9' : '#ffe799')
        }
      }
    }
}
// Ground geometry is shared; seeded texture and all overlays remain per cell.
// Retain at most 128 * 82 * 80 * 4 = 3,358,720 pixel bytes, excluding browser overhead.
const earthBases = new Map<string, HTMLCanvasElement>()
function paintBase(ctx: C, c: Cell) {
  const h = c.height ?? 0,
    water = c.terrain === 'sea',
    depth = c.depth ?? 0
  const pal = palette[c.biome ?? 'meadow'],
    high = c.terrain === 'hill',
    ice = c.biome === 'tundra'
  const ground = water ? sea[depth] : pal[high ? 2 : c.terrain === 'wood' ? 1 : 0]
  const edge = water ? waterRim[depth] : pal[3]
  if (!water) {
    const sides = high
      ? c.biome === 'ochre'
        ? ['#b8744a', '#895139', '#dc9859']
        : ['#8d8996', '#505978', '#bbb0a4']
      : ice
        ? ['#91b9d0', '#5b7fa1', '#bddade']
        : ['#cb9055', '#945942', '#e2aa5e']
    for (let x = -40; x <= 40; x++) {
      const py = Math.floor(24.5 - Math.abs(x) * 0.6)
      const face = x <= 0 ? 0 : 1
      const k = Math.floor(Math.abs(x) / 6)
      rect(ctx, x, py - h, 1, h + 4, '#1f6471')
      rect(ctx, x, py - h, 1, h + 2, sides[face])
      if (h > 7 && k % 3 !== 0)
        rect(ctx, x, py - h + 3, 1, Math.floor((h - 4) * 0.6), x <= 0 ? sides[2] : sides[0])
      rect(ctx, x, py - h, 1, 3, pal[3])
    }
  }
  // Paint each face once, with a soft internal grid and a solid coastline.
  for (let y = -24; y <= 24; y++) {
    const w = Math.min(40, Math.floor(((24.5 - Math.abs(y)) * 5) / 3))
    rect(ctx, -w, y - h, 2 * w + 1, 1, edge)
    if (w > 1) rect(ctx, -w + 1, y - h, 2 * w - 1, 1, ground)
  }
  if (!water) hatch(ctx, -37, -1 - h, 35, -21, 35, pal[4])
}
function earthBase(ctx: C, c: Cell) {
  const h = c.height ?? 0
  // Keep unusual imported heights on the direct drawing path.
  if (!Number.isInteger(h) || h < 0 || h > 20) {
    paintBase(ctx, c)
    return
  }
  const key = c.terrain === 'sea'
    ? `sea:${c.depth ?? 0}:${h}`
    : `${c.terrain}:${c.biome ?? 'meadow'}:${h}`
  let canvas = earthBases.get(key)
  if (!canvas) {
    canvas = document.createElement('canvas')
    canvas.width = 82
    canvas.height = 80
    const base = canvas.getContext('2d')!
    base.translate(41, 48)
    paintBase(base, c)
    if (earthBases.size >= 128) earthBases.delete(earthBases.keys().next().value!)
    earthBases.set(key, canvas)
  }
  ctx.drawImage(canvas, -41, -48)
}
export function paintEarth(ctx: C, c: Cell, rng: () => number) {
  const h = c.height ?? 0,
    water = c.terrain === 'sea',
    depth = c.depth ?? 0
  const pal = palette[c.biome ?? 'meadow'],
    ice = c.biome === 'tundra'
  earthBase(ctx, c)
  if (water) {
    for (let i = 0; i < 7; i++) {
      const x = Math.floor(rng() * 42) - 21,
        y = Math.floor(rng() * 23) - 11
      if (Math.abs(x) * 0.6 + Math.abs(y) > 15) continue
      rect(ctx, x, y, 2 + Math.floor(rng() * 7), 1, i % 2 ? waterRim[depth] : '#adffeb57')
    }
    if (depth >= 2 && rng() < 0.32) {
      const x = Math.floor(rng() * 13) - 6
      hatch(ctx, x - 11, 2, 6, -3, 6, '#80cbee')
      hatch(ctx, x - 5, -1, 7, 3, 7, '#80cbee')
      rect(ctx, x + 4, 2, 7, 1, '#69b7ed')
      rect(ctx, x - 3, 6, 6, 1, '#4d99cf')
    }
  } else {
    for (let i = 0; i < 18; i++) {
      const x = Math.floor(rng() * 58) - 29,
        y = Math.floor(rng() * 36) - 18
      if (Math.abs(x) * 0.6 + Math.abs(y) > 20) continue
      const color = i % 3 === 0 ? pal[4] : pal[5]
      rect(ctx, x, y - h, rng() > 0.55 ? 3 : 1, 1, color)
      if (i % 5 === 0) rect(ctx, x + 2, y - h - 2, 1, 2, color)
    }
    if (!c.city && !c.resource && !c.beacon && c.terrain === 'grass' && rng() < 0.26) {
      const x = Math.floor(rng() * 20) - 9,
        y = Math.floor(rng() * 12) - 6
      for (const [dx, dy] of [
        [0, 0],
        [4, -3],
        [-4, -1],
      ]) {
        rect(ctx, x + dx, y + dy - h, 1, 3, pal[3])
        rect(
          ctx,
          x + dx - 1,
          y + dy - h - 1,
          3,
          2,
          ice ? '#fffdf8' : c.biome === 'meadow' ? '#fff7ad' : '#fff1b4',
        )
      }
    }
  }
  if (c.coast) bank(ctx, c.coast, water, -h, ice)
}
function fir(ctx: C, x: number, y: number, h: number, pal: string[], snow: boolean) {
  rect(ctx, x - 4, y, 10, 2, pal[3])
  rect(ctx, x - 1, y - 7, 3, 8, '#764736')
  const dark = pal[6],
    mid = pal[7]
  for (let i = 0; i < h; i++) {
    const w = Math.max(0, Math.round(i * 0.32) - ((i + 1) % 6 === 0 ? 2 : 0))
    const top = y - h - 3 + i
    rect(ctx, x - w, top, 2 * w + 1, 1, dark)
    rect(ctx, x - w, top, w + 1, 1, i % 6 === 5 ? dark : mid)
    if (i % 6 < 3) rect(ctx, x - w, top, Math.max(1, Math.floor(w * 0.65)), 1, snow ? '#f7ffff' : pal[4])
    if (snow && i % 6 === 0) rect(ctx, x, top, w, 1, '#b5dbe6')
  }
  rect(ctx, x, y - h - 4, 1, 3, snow ? '#ffffff' : pal[4])
}
function broadleaf(ctx: C, x: number, y: number, h: number, pal: string[], bright: boolean) {
  const radius = Math.round(h * 0.47)
  rect(ctx, x - radius + 1, y - 1, radius * 2 - 2, 3, pal[3])
  rect(ctx, x - 1, y - 8, 3, 9, '#723c33')
  for (let dy = -radius; dy <= radius; dy++) {
    const w = Math.round(Math.sqrt(Math.max(1, radius * radius - dy * dy)) * 0.89)
    const cy = y - radius - 4 + dy
    rect(ctx, x - w, cy, w * 2 + 1, 1, pal[6])
    if (dy <= radius * 0.65) {
      rect(ctx, x - w, cy, w + Math.ceil(w * 0.49), 1, pal[7])
      if (dy < -1) rect(ctx, x - w + 1, cy, Math.max(1, w), 1, bright ? '#ffcf4f' : pal[4])
    }
  }
  rect(ctx, x - 5, y - radius - 3, 3, 1, pal[4])
  rect(ctx, x, y - radius - 7, 2, 2, pal[4])
}
function ridge(ctx: C, x: number, y: number, h: number, zone: Biome, seed: number) {
  const copper = zone === 'ochre',
    ice = zone === 'tundra',
    ash = zone === 'basalt'
  const shadow = ash ? '#372e52' : copper ? '#944839' : ice ? '#527aaa' : '#45567c'
  const face = ash ? '#706382' : copper ? '#d48649' : ice ? '#a3c3d6' : '#9b9ba0'
  const lit = ash ? '#9a8aa2' : copper ? '#efb06a' : ice ? '#ddedf2' : '#d4bf9c'
  const snow = ice ? 0.58 : ash || copper ? 0 : h > 26 ? 0.31 : 0.16
  const side = seed > 0.5 ? 1 : -1,
    aspect = 0.47 + seed * 0.24
  for (let i = 0; i <= h; i++) {
    const w = Math.max(0, Math.round(i * aspect + Math.sin(i * 0.48 + seed * 7) * 1.13))
    const p = x + side * Math.round(2 * Math.sin(i * 0.18 + seed * 6) + 2 * (1 - i / h)),
      py = y - h + i
    const crown = i < h * snow
    rect(ctx, p - w, py, 2 * w + 1, 1, crown ? '#99bddc' : shadow)
    rect(ctx, p - w, py, w + 1, 1, crown ? '#eaf9ff' : face)
    rect(ctx, p - w, py, Math.max(1, Math.round(w * 0.34)), 1, crown ? '#ffffff' : lit)
    if (!crown) {
      if (snow && i < h * snow + 5)
        rect(ctx, p - Math.round(w * 0.53), py, Math.ceil((h * snow + 5 - i) * 0.64), 1, '#eaf9ff')
      rect(ctx, p + Math.floor(w * 0.55), py, Math.max(1, Math.ceil(w * 0.16)), 1, face)
      if (copper && i % 7 < 2) rect(ctx, p - w, py, w, 1, '#eeab64')
    }
  }
}
export function paintWild(ctx: C, c: Cell, rng: () => number) {
  const zone = c.biome ?? 'meadow',
    pal = palette[zone]
  if (c.terrain === 'wood') {
    const firs =
      zone === 'pine' || zone === 'tundra' || zone === 'basalt' || (zone === 'meadow' && rng() > 0.51)
    const trunks = [
      [-5, -8],
      [9, -6],
      [-16, 1],
      [1, 2],
      [15, 5],
      [-6, 9],
    ]
    const count = rng() > 0.55 ? 6 : 5
    for (const [dx, dy] of trunks.slice(0, count)) {
      const x = dx + Math.floor(rng() * 6) - 3,
        y = dy + Math.floor(rng() * 4) - 2,
        h = 13 + Math.floor(rng() * 10)
      if (firs) fir(ctx, x, y, h, pal, zone === 'tundra')
      else broadleaf(ctx, x, y, Math.floor(h * 0.8), pal, zone === 'golden' || zone === 'ochre')
    }
  } else if (c.terrain === 'hill') {
    const tall = (c.height ?? 10) > 15
    const skew = rng() < 0.5 ? 1 : -1
    const mass = rng(),
      peakHeight = (tall ? 30 : 20) + Math.floor(rng() * 10)
    if (mass > 0.13) ridge(ctx, -12 * skew, 1, Math.floor(peakHeight * (0.52 + rng() * 0.34)), zone, rng())
    ridge(ctx, (3 + Math.round(rng() * 5)) * skew, 5, peakHeight, zone, rng())
    if (mass > 0.5) ridge(ctx, 15 * skew, 9, 11 + Math.floor(rng() * 8), zone, rng())
    else if (zone !== 'basalt') fir(ctx, -16 * skew, 6, 8 + Math.floor(6 * rng()), pal, zone === 'tundra')
  }
}
