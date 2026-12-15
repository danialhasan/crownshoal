// Generation is independent of the turn RNG. A saved match contains the finished
// tiles, so new map recipes never redraw a match that is already in progress.
import { fullStart } from './unitRoles.ts'
import type { Cell, Settings } from './rules.ts'
export const landscapes = {
  islands: 'Archipelago',
  inland: 'Mainland',
  fjords: 'Fjords',
  caldera: 'Caldera',
  delta: 'River delta',
  divide: 'Great Divide',
}
export type Landform = keyof typeof landscapes
export type Atlas = { version: 1; water: number; relief: number }
export type Biome = 'tundra' | 'pine' | 'meadow' | 'golden' | 'ochre' | 'basalt'
export const defaultAtlas: Atlas = { version: 1, water: 0, relief: 0 }
export const atlasNotes: Record<Landform, string> = {
  islands: 'Island chains, sheltered bays and open sea.',
  inland: 'A broad landmass with deep bays and interior valleys.',
  fjords: 'Steep headlands separated by long sea inlets.',
  caldera: 'A broken volcanic rim around an inland sea.',
  delta: 'Branching rivers split the lowland forests.',
  divide: 'High ridges divide the plains. Look for the passes.',
}
export const waterShare: Record<Landform, number> = {
  islands: 0.46,
  inland: 0.23,
  fjords: 0.39,
  caldera: 0.46,
  delta: 0.3,
  divide: 0.19,
}
export const regionNames: Record<Biome, string> = {
  tundra: 'Snowfields',
  pine: 'Northwoods',
  meadow: 'Greenlands',
  golden: 'Golden vale',
  ochre: 'Redlands',
  basalt: 'Ash coast',
}
// The three-tile-wide formation fits more than six starting regions per
// side when its units share the same orientation.
const compactStart = (n: number) => n > 36
const deploymentGap = (n: number) => compactStart(n) ? 9 : 11
export function atlasRadius(n: number, size: Settings['size'], sandbox: boolean, equipped = false) {
  if (equipped) {
    // Leave enough room for the first deployment and a scouting phase.
    // Dense starts need a nine-tile interval and a two-tile margin.
    const margin = 2 + Math.ceil((Math.ceil(Math.sqrt(n))-1) * deploymentGap(n) / 2)
    const scale = { small: 4.7, normal: 5.25, large: 5.8, vast: 6.5 }[size]
    const base = (n>4 ? {small:13, normal:14, large:15, vast:17} : {small:10, normal:11, large:12, vast:14})[size]
    return Math.max(margin, base, Math.min(32, Math.ceil(Math.sqrt(n)*scale)+1))
  }
  if (!sandbox && n <= 4) return { small: 5, normal: 6, large: 8, vast: 12 }[size] + (n > 2 ? 1 : 0)
  const spacing = { small: 5.1, normal: 6.1, large: 7.1, vast: 8.25 }[size]
  return Math.min(
    32,
    Math.max({ small: 6, normal: 7, large: 9, vast: 12 }[size], Math.ceil(Math.sqrt(n) * spacing * 0.5) + 1),
  )
}
// Fully equipped guests need two clear rings for their starting harbor and crews.
export function frontierRadius(settings: Settings, n: number, radius: number) {
  if (settings.sandbox || settings.atlas?.version !== 1 || settings.size === 'vast' ||
      n < 2 || n > 5 || radius > (fullStart(settings) ? 16 : 9)) return 0
  return fullStart(settings) ? Math.max(radius + 6, atlasRadius(n+1,'vast',false,true)) : 13
}

export function atlasSettings(water = 0, relief = 0): Atlas {
  return {
    version: 1,
    water: Math.max(-12, Math.min(12, Math.round(Number(water) || 0))),
    relief: Math.max(-1, Math.min(1, Math.round(Number(relief) || 0))),
  }
}
function prng(seed: number) {
  return () => {
    let v = (seed = (seed + 0x9e3779b9) | 0)
    v = Math.imul(v ^ (v >>> 16), 0x21f0aaad)
    v = Math.imul(v ^ (v >>> 15), 0x735a2d97)
    return ((v ^ (v >>> 15)) >>> 0) / 4294967296
  }
}
const blend = (a: number, b: number, t: number) => a + t * (b - a)
const smooth = (x: number) => x * x * (3 - 2 * x)
function sample(x: number, y: number, seed: number) {
  let h = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(seed, 1442695041)
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  return ((h ^ (h >>> 16)) >>> 0) / 2147483648 - 1
}
function noise(x: number, y: number, seed: number) {
  const a = Math.floor(x),
    b = Math.floor(y),
    u = smooth(x - a),
    v = smooth(y - b)
  return blend(
    blend(sample(a, b, seed), sample(a + 1, b, seed), u),
    blend(sample(a, b + 1, seed), sample(a + 1, b + 1, seed), u),
    v,
  )
}
const clamp = (x: number) => Math.max(0, Math.min(1, x))
const gap = (a: Cell, b: Cell) => Math.max(Math.abs(a.q - b.q), Math.abs(a.r - b.r))
export type Formation = { gap: Cell; wings: Cell[]; dock: Cell; compact?: boolean }
export type Geography = { formations?: Formation[]; cells: Cell[]; starts: Cell[]; towns: Cell[]; lights: Cell[] }
export function geography(
  radius: number,
  n: number,
  shape: Landform,
  config: Atlas,
  seed: number,
  equipped = false,
): Geography {
  const rng = prng(seed ^ 0x9efdf),
    w = 2 * radius + 1,
    total = w * w
  const cells: Cell[] = [],
    grid = new Array<Cell>(total)
  for (let d = -2 * radius; d <= 2 * radius; d++) {
    for (let q = Math.max(-radius, d - radius); q <= Math.min(radius, d + radius); q++) {
      const r = d - q
      const cell: Cell = { id: cells.length, q, r, owner: null, terrain: 'sea' }
      grid[(r + radius) * w + q + radius] = cell
      cells.push(cell)
    }
  }
  const cellAt = (q: number, r: number) =>
    Math.abs(q) > radius || Math.abs(r) > radius ? undefined : grid[(r + radius) * w + q + radius]
  const nei = cells.map((c) => {
    const v: Cell[] = []
    for (let i = -1; i <= 1; i++)
      for (let j = -1; j <= 1; j++) {
        if (!(i || j)) continue
        const next = cellAt(c.q + i, c.r + j)
        if (next) v.push(next)
      }
    return v
  })
  const coast = new Float64Array(total),
    moist = new Float64Array(total),
    ridge = new Float64Array(total),
    climate = new Float64Array(total)
  const phase = 6.283185 * rng(),
    phase2 = 6.283185 * rng(),
    rotation = rng() * 1.38 - 0.69 + (Math.floor(rng() * 4) * Math.PI) / 2
  const cs = Math.cos(rotation),
    sn = Math.sin(rotation)
  const freq = Math.max(1.35, Math.min(3.8, radius / 7))
  const rough = clamp((radius - 5) / 17)
  const plateCount = shape === 'islands' ? Math.max(4, Math.min(14, Math.ceil(radius * 0.45) + 2)) : 5
  const plates: { x: number; y: number; a: number; b: number }[] = []
  for (let i = 0; i < plateCount; i++) {
    let x = 0,
      y = 0,
      score = -1
    for (let j = 0; j < 18; j++) {
      const px = rng() * 1.65 - 0.825,
        py = rng() * 1.65 - 0.825
      const value =
        plates.reduce((l, c) => Math.min(l, Math.hypot(c.x - px, c.y - py)), 2) - 0.12 * Math.hypot(px, py)
      if (value > score) {
        x = px
        y = py
        score = value
      }
    }
    const s = ((0.76 + 0.42 * rng()) * 1.04) / Math.sqrt(plateCount)
    plates.push({ x, y, a: s * (0.85 + 0.35 * rng()), b: s * (0.85 + 0.5 * rng()) })
  }
  for (const c of cells) {
    const a = c.q / radius,
      b = c.r / radius,
      id = c.id
    const u = cs * a - sn * b,
      v = sn * a + cs * b
    const x =
      u + 0.146 * noise(u * 2 + 0.4, v * 2, seed + 233) + 0.06 * noise(u * freq * 2, v * freq * 2, seed + 655)
    const y =
      v +
      0.146 * noise(u * 2, v * 2 - 0.34, seed + 643) +
      0.06 * noise(u * freq * 2, v * freq * 2, seed + 123)
    const xx = x * cs + y * sn,
      yy = -x * sn + y * cs
    const radial = Math.hypot(x, y)
    const low = noise(x * 1.9, y * 1.9, seed + 6)
    const detail = noise(x * freq * 1.6, y * freq * 1.6, seed + 598)
    const rock = noise(x * freq * 3.4, y * freq * 3.4, seed + 651)
    const wave = low * 0.12 + detail * 0.076 + rock * 0.028 * rough
    const edge = clamp((Math.max(Math.abs(a), Math.abs(b)) - 0.85) / 0.15)
    let height = 0,
      mountains = 0
    switch (shape) {
      case 'islands': {
        let d = 100,
          second = 100
        for (const p of plates) {
          const dx = (xx - p.x) / p.a,
            dy = (yy - p.y) / p.b
          const k = Math.sqrt(dx * dx + dy * dy)
          if (k < d) {
            second = d
            d = k
          } else if (k < second) second = k
        }
        // Saddles between neighboring landmasses remain navigable straits.
        height = 1 - d + 0.53 * wave - 0.36 * clamp(1 - (second - d) * 3) - edge * 0.43
        mountains = 0.4 * (1 - d)
        break
      }
      case 'inland': {
        height = 0.97 - Math.hypot(0.93 * x, 1.04 * y) + wave * 1.9 - edge * 0.05
        height -=
          0.52 * clamp(1 - Math.abs(y - 0.38 - 0.15 * Math.sin(4 * x + phase)) * 4.2) * clamp(0.02 - x)
        mountains = 0.34 * height
        break
      }
      case 'fjords': {
        const band = Math.sin((3.6 + rough * 2.4) * Math.PI * y + phase + 0.72 * Math.sin(3 * x))
        const coastLine = -0.15 + 0.65 * band + 0.2 * Math.cos(4.5 * y + phase2)
        height = x - coastLine + wave * 0.9 - 0.23 * edge
        mountains = 0.68 * clamp(-band * 0.72 + 0.22) + 0.24 * Math.cos(x * 4.7)
        break
      }
      case 'caldera': {
        const angle = Math.atan2(y, x),
          ring = 0.665 + 0.055 * Math.sin(4 * angle + phase)
        const gap = Math.abs(Math.sin(1.5 * (angle + phase)))
        const channel = 0.56 * clamp(1 - gap / (0.13 + 0.035 * detail))
        height = 0.27 - Math.abs(radial - ring) + wave * 0.7 - channel - 0.2 * edge
        height = Math.max(height, 0.06 - radial + wave * 0.35)
        mountains = 0.58 * clamp(1 - 5 * Math.abs(radial - 0.51))
        break
      }
      case 'delta': {
        const bend = 0.18 * Math.sin(x * 4.5 + phase) + 0.09 * Math.sin(7 * x + phase2)
        const fork = clamp((x + 0.65) * 0.84)
        const mid = Math.abs(y - bend) * 0.86
        const left = Math.abs(y - bend - fork * (0.69 + 0.12 * Math.cos(5 * x + phase)))
        const right = Math.abs(y - bend + fork * (0.68 + 0.18 * Math.sin(3 * x + phase2)))
        height = Math.min(mid - 0.07, left - 0.047, right - 0.035, 0.76 - x + 0.11 * low)
        height += 0.032 * detail + 0.012 * rock - 0.04 * edge
        mountains = 0.36 * clamp(-x) + 0.28 * Math.abs(y)
        break
      }
      case 'divide': {
        const spine = y - 0.19 * Math.sin(3.8 * x + phase)
        const passes = clamp((Math.abs(Math.sin(4.65 * x + phase2)) - 0.13) * 3)
        height = 1.05 - Math.hypot(x * 0.98, y * 0.94) + wave * 1.45 - 0.12 * edge
        mountains = 1.3 * clamp(1 - Math.abs(spine) * 3.2) * passes + 0.3 * height
        break
      }
    }
    coast[id] = height
    const folded =
      1 - Math.abs(noise(x * freq * 0.88 + 0.3, y * freq * 0.88 - 0.8, seed + 17) + detail * 0.23)
    ridge[id] = mountains + 0.57 * folded + 0.25 * noise(x * 2.82, y * 2.82, seed + 43) + rock * 0.047
    moist[id] =
      0.74 * noise(x * freq * 0.97, y * freq * 0.97, seed + 317) +
      0.34 * noise(x * freq * 1.95, y * freq * 1.95, seed + 751) +
      rock * 0.095
    climate[id] =
      0.7 * (a * 0.24 + b * 0.76) + 0.36 * noise(x * 1.73, y * 1.73, seed + 1251) + 0.12 * low + 0.07 * detail
  }
  const sorted = (v: Float64Array, list: Cell[]) => list.map((c) => v[c.id]).sort((a, b) => a - b)
  const water = clamp(waterShare[shape] + config.water / 100)
  const seaLine = sorted(coast, cells)[Math.floor(water * total)]
  for (const c of cells) c.terrain = coast[c.id] < seaLine ? 'sea' : 'grass'
  // Clear isolated specks, retaining the narrow channels of deltas and fjords.
  const flips = cells.filter((c) => {
    const list = nei[c.id],
      matches = list.reduce((n, b) => n + Number(b.terrain === c.terrain), 0)
    return (
      matches === 0 || (matches === 1 && list.length === 8 && (shape === 'islands' || shape === 'inland'))
    )
  })
  for (const c of flips) c.terrain = c.terrain === 'sea' ? 'grass' : 'sea'
  const land = cells.filter((c) => c.terrain !== 'sea')
  const ridgeLine = sorted(ridge, land)[
    Math.floor(land.length * (0.8 - config.relief * 0.115 - (shape === 'divide' ? 0.1 : 0)))
  ]
  const woodLine = sorted(moist, land)[Math.floor(land.length * 0.64)]
  for (const c of land) {
    const id = c.id,
      hot = climate[id],
      high = ridge[id] - ridgeLine
    if (high >= 0) c.terrain = 'hill'
    else if (moist[id] > woodLine) c.terrain = 'wood'
    c.biome =
      shape === 'caldera' && Math.hypot(c.q, c.r) < radius * 0.63
        ? 'basalt'
        : hot < -0.37 || (high > 0.35 && hot < 0.08)
          ? 'tundra'
          : hot < -0.12
            ? 'pine'
            : hot < 0.19
              ? 'meadow'
              : hot < 0.36
                ? 'golden'
                : 'ochre'
    c.height = high >= 0 ? (high > 0.18 ? 20 : 14) : high > -0.16 ? 10 : 6
  }
  const starts: Cell[] = [],
    towns: Cell[] = [],
    lights: Cell[] = []
  const occupied = new Uint8Array(total),
    distances = new Uint8Array(total).fill(255)
  const fresh = land.filter((c) => Math.max(Math.abs(c.q), Math.abs(c.r)) < radius - Number(equipped))
  const landNeighbors = (c: Cell) => nei[c.id].reduce((v, b) => v + Number(b.terrain !== 'sea'), 0)
  const target = Math.max(3, Math.sqrt(land.length / n) * 1.36)
  const merit = new Float64Array(total)
  for (const c of fresh) {
    const dry = landNeighbors(c)
    merit[c.id] =
      (dry >= 3 ? 0.25 : -1) +
      (dry < 8 && dry >= 3 ? 0.52 : 0) +
      (equipped && dry >= 4 && dry < 8 ? 1.7 : 0) +
      (c.terrain === 'hill' ? -0.22 : 0.1) +
      rng() * 0.5
  }
  const mark = (chosen: Cell) => {
    occupied[chosen.id] = 1
    for (const other of cells) distances[other.id] = Math.min(distances[other.id], gap(chosen, other))
  }
  // Keep opposing opening formations out of one another's reach. Pick
  // from disjoint regions with a seeded rotation of the first corner.
  const party = equipped && n <= 8
  const slots: Cell[][] = []
  if (party) {
    const span = n<=4 ? 2 : 3
    const outer=radius-2
    for (let x=0;x<span;x++) for (let y=0;y<span;y++) {
      if (x===1 && y===1 && span===3) continue
      const band=(v:number,k:number) => span===2
        ? (k===0 ? v<=-6 : v>=6)
        : k===0 ? v<=-11 : k===1 ? v===0 : v>=11
      slots.push(cells.filter(c=>Math.max(Math.abs(c.q),Math.abs(c.r))<=outer && band(c.q,x)&&band(c.r,y)))
    }
  } else if (equipped) {
    // Split the remaining width between equally spaced starting regions.
    // A single pass over the tiles keeps the 64-player setup inexpensive.
    const span = Math.ceil(Math.sqrt(n)), outer = radius-2
    const width = Math.floor((2*outer - (span-1)*deploymentGap(n)) / span)
    const band = new Int16Array(2*radius+1).fill(-1)
    for (let i=0; i<span; i++) {
      const from = 2 + Math.round(i*(2*outer-width)/(span-1))
      band.fill(i,from,from+width+1)
    }
    for (let i=0; i<span*span; i++) slots.push([])
    for (const c of cells) {
      const x=band[c.q+radius], y=band[c.r+radius]
      if (x>=0 && y>=0) slots[x*span+y].push(c)
    }
  }
  for (let i = 0; i < n; i++) {
    let best: Cell | undefined, bestValue = -Infinity
    const available = equipped ? slots.flat() : fresh
    for (const c of available) {
      if (distances[c.id] < (equipped ? 5 : 3)) continue
      const value = Math.min(target, distances[c.id]) + (c.terrain==='sea' ? -1+landNeighbors(c)*.1 : merit[c.id])
      if (value > bestValue) {
        bestValue = value
        best = c
      }
    }
    if (best && equipped) slots.splice(slots.findIndex(s=>s.includes(best!)),1)
    if (!best) {
      for (const c of cells) {
        if (Math.max(Math.abs(c.q), Math.abs(c.r)) >= radius-Number(equipped) || distances[c.id] < (equipped ? 5 : 3)) continue
        const value = coast[c.id] + landNeighbors(c) * 0.23 + (equipped ? Math.min(11, distances[c.id])*3 : 0)
        if (value > bestValue) {
          bestValue = value
          best = c
        }
      }
    }
    if (!best) throw Error('Map too small for the selected houses.')
    if (best.terrain === 'sea') {
      best.biome = 'meadow'
      best.height = 6
    }
    best.terrain = 'grass'
    best.height = Math.min(best.height!, 10)
    let dry = landNeighbors(best)
    if (dry < (equipped ? 5 : 3))
      for (const c of nei[best.id]
        .filter((o) => o.terrain === 'sea')
        .sort((a, b) => coast[b.id] - coast[a.id])) {
        c.terrain = 'grass'
        c.biome = best.biome
        c.height = 6
        dry++
        if (dry >= (equipped ? 5 : 3)) break
      }
    starts.push(best)
    mark(best)
  }
  for (let i = starts.length - 1; i >= 1; i--) {
    const j = Math.floor(rng() * (i + 1))
    ;[starts[i], starts[j]] = [starts[j], starts[i]]
  }
  const formations = equipped ? openHarbors(cells, starts, nei, occupied) : undefined
  const candidates = cells.filter((c) => c.terrain !== 'sea' && !occupied[c.id])
  function place(list: Cell[], count: number, light = false) {
    for (let i = 0; i < count; i++) {
      let winner: Cell | undefined,
        score = -Infinity
      for (const c of candidates) {
        const d = distances[c.id]
        if (d < 2) continue
        const onCoast = nei[c.id].some((b) => b.terrain === 'sea')
        const value =
          Math.min(d, light ? target * 1.14 : 4) +
          (onCoast ? 0.38 : 0) +
          (c.terrain === 'hill' && !light ? -0.35 : 0) +
          rng() * 0.65
        if (value > score) {
          winner = c
          score = value
        }
      }
      if (!winner) break
      winner.terrain = 'grass'
      winner.height = Math.min(winner.height ?? 6, 10)
      list.push(winner)
      mark(winner)
    }
  }
  place(lights, Math.max(3, Math.ceil(n * 0.45)), true)
  // Independent villages sit in gaps between kingdoms rather than on a grid.
  const expansion = starts.slice().sort((a, b) => a.id - b.id)
  for (const home of expansion) {
    let best: Cell | undefined,
      score = -Infinity
    for (const c of candidates) {
      if (distances[c.id] < 2) continue
      const d = gap(home, c)
      if (d > Math.max(3, Math.floor(target * 0.75))) continue
      const value =
        1 + Math.min(4, distances[c.id]) * 0.28 - 0.37 * d + (c.terrain === 'hill' ? -0.33 : 0) + rng() * 0.6
      if (value > score) {
        score = value
        best = c
      }
    }
    if (best) {
      best.terrain = 'grass'
      best.height = Math.min(best.height ?? 6, 10)
      towns.push(best)
      mark(best)
    }
  }
  place(towns, Math.max(0, Math.max(n + 2, Math.min(land.length / 14, n * 1.6 + 7)) - towns.length))
  const dirs = [
    [0, -1],
    [1, 0],
    [0, 1],
    [-1, 0],
  ]
  for (const c of cells) {
    let coastMask = 0
    dirs.forEach(([dq, dr], i) => {
      const neighbor = cellAt(c.q + dq, c.r + dr)
      if (neighbor && (neighbor.terrain === 'sea') !== (c.terrain === 'sea')) coastMask |= 1 << i
    })
    c.coast = coastMask
    if (c.terrain === 'sea') {
      c.height = 0
      const offshore = nei[c.id].every((b) => b.terrain === 'sea')
      c.depth = coastMask
        ? 0
        : !offshore
          ? 1
          : nei[c.id].some((b) => nei[b.id].some((d) => d.terrain !== 'sea'))
            ? 2
            : 3
      if (offshore) c.deep = true
    } else if (coastMask && c.terrain !== 'hill') c.height = 5
  }
  return { cells, starts, towns, lights, formations }
}


/** Cut the shortest channel to open water before placing villages or resources.
 * Reserve a dry gap with three adjacent outer starts and an open sea exit.
 * No identity, team or bot information participates in terrain generation.
 */
export function openHarbors(cells: Cell[], starts: Cell[], neighbors: Cell[][], occupied: Uint8Array) {
  const rings = new Set(starts.flatMap(home=>[home,...neighbors[home.id]]))
  // The capitals are at least five tiles apart, so these patches never
  // intersect. Reserve the most natural dry side before cutting any channel.
  function dry(c: Cell, home: Cell) {
    if (c.terrain !== 'sea') return
    c.terrain = 'grass'
    c.height = 6
    c.biome = home.biome
    if (c.resource === 'fish') delete c.resource
    if (c.depth !== undefined) c.depth = 0
    delete c.deep
  }
  // At nine-tile spacing, align the aprons so the two long-reach
  // pieces can start on the inner ring, away from adjacent formations.
  const compact = compactStart(starts.length)
  const fields = starts.map(home => {
    const side = neighbors[home.id].filter(c => compact ? c.q===home.q && c.r===home.r+1 : c.q === home.q || c.r === home.r).map(tile => {
      const wings = neighbors[tile.id].filter(c => gap(home, c) === 2)
      return { tile, wings, dryCount: [tile, ...wings].filter(c => c.terrain !== 'sea').length }
    }).sort((a,b) => b.dryCount - a.dryCount)[0]
    for (const c of [side.tile, ...side.wings]) {
      dry(c, home)
      occupied[c.id] = 1
      rings.add(c)
    }
    return side
  })
  const open = new Set<Cell>(), seen = new Set<Cell>()
  for (const tile of cells) {
    if (tile.terrain !== 'sea' || seen.has(tile) || rings.has(tile)) continue
    const lake = [tile]
    seen.add(tile)
    for (const c of lake) for (const v of neighbors[c.id])
      if (v.terrain === 'sea' && !rings.has(v) && !seen.has(v)) {
        seen.add(v)
        lake.push(v)
      }
    if (lake.length >= 6) for (const c of lake) open.add(c)
  }
  return starts.map((home, index): Formation => {
    const { tile, wings } = fields[index]
    const ring = neighbors[home.id].slice().sort((a,b) => Number(a.terrain!=='sea')-Number(b.terrain!=='sea'))
    const water = (c: Cell) => {
      c.terrain='sea'
      delete c.biome
      delete c.resource
      open.add(c)
    }
    const prior = new Map<Cell, Cell>(), wave: Cell[] = []
    for (const c of ring) if (c !== tile && (!compact || gap(c,tile)===1)) for (const v of neighbors[c.id])
      if (!rings.has(v) && !prior.has(v)) { prior.set(v,c); wave.push(v) }
    let exit: Cell | undefined
    for (const c of wave) {
      if (open.has(c)) { exit=c; break }
      for (const v of neighbors[c.id]) {
        if (rings.has(v) || prior.has(v)) continue
        wave.push(v)
        prior.set(v,c)
      }
    }
    // A very dry map may have no connected sea at all.
    if (!exit) {
      exit=wave[0]
      const bay=[exit]
      for (const c of bay) {
        if (bay.length>=6) break
        for (const v of neighbors[c.id]) if (!rings.has(v) && !bay.includes(v)) bay.push(v)
      }
      for (const c of bay) water(c)
    }
    let dock=exit
    while (!rings.has(dock)) { water(dock); dock=prior.get(dock)! }
    water(dock)
    // Leave natural coastlines where possible. Reserve a dry path for the
    // ground crews and a clear approach to the port for the opening ship.
    const shore=ring.filter(c=>c!==dock).sort((a,b)=>
      Number(a.terrain==='sea')-Number(b.terrain==='sea') || gap(b,dock)-gap(a,dock))
    for (const c of shore.slice(0,6)) dry(c, home)
    return { gap: tile, wings, dock, compact }
  })
}
