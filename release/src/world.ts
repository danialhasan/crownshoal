import { unitNotes } from './unitRoles.ts'
import { disaster, hazardInfo, hazards, isHazard, type Hazard } from './disasters.ts'
import type { Game, Cell, Settings, Seat, Player, Kind } from './rules.ts'

export type Era = 'classic' | 'armor' | 'works' | 'ready'
export type World = {
  seed: number
  bots: number
  watch: boolean
  rounds: number
  lights: number
  gold: number
  raidEvery: number
  intensity: number
  fortune: number
  storm: number
  festival: number
  cache: number
  growth: number
  meteors: number
  asteroid: number
  eruption: number
  wave: number
}
export type EventKind = Hazard | 'fortune' | 'storm' | 'festival' | 'cache' | 'growth'
export type Hand = { kind: EventKind; at: number; target: number }
export type Dispatch = {
  disaster?: number
  turn: number
  round: number
  msg: string
  at?: number
  source: 'World' | 'You' | 'House'
  player?: number
}
export const initialWorld: World = {
  seed: 48261,
  bots: 50,
  watch: true,
  rounds: 40,
  lights: 18,
  gold: 16,
  raidEvery: 4,
  intensity: 2,
  fortune: 45,
  storm: 35,
  festival: 20,
  cache: 55,
  growth: 25,
  meteors: 12,
  asteroid: 3,
  eruption: 5,
  wave: 7,
}
export const eventInfo = {
  fortune: ['Gold rush', 'Give one house extra gold.'],
  storm: ['Squall', 'Slow growth by removing gold from a house.'],
  festival: ['Festival', 'Restore health to a house’s crews.'],
  cache: ['Treasure', 'Scatter gold caches on open ground.'],
  growth: ['Expansion', 'Add population to one city.'],
  ...hazardInfo,
} as const
export const eventKeys = Object.keys(eventInfo) as EventKind[]
export const rateKeys = [...eventKeys, 'intensity', 'raidEvery'] as const
export type Rates = Pick<World, (typeof rateKeys)[number]>
export function withRates(w: World, raw: Partial<Rates>) {
  const result = normalizeWorld(w)
  // Only these knobs can change mid-match. Never take a new roster or seed.
  for (const k of rateKeys)
    result[k] = inRange(
      raw[k],
      k === 'intensity' ? 1 : 0,
      k === 'intensity' ? 5 : k === 'raidEvery' ? 12 : 100,
      result[k],
    )
  return result
}
export const eras: Record<Era, string> = {
  classic: 'Original roster',
  armor: 'Armor only',
  works: 'Build factories',
  ready: 'Fully equipped',
}
export const vehicles: Kind[] = ['tank', 'breaker', 'artillery', 'battleship', 'plane']
export const vehicleTips: Partial<Record<Kind, string>> = {
  ...unitNotes,
  tank: 'Land only. Fast armored city taker.',
  breaker: 'Land only. Gains 4 power against Tanks.',
  artillery: 'Land only. Move or act this turn.',
  battleship: 'Launches on adjacent water. Cannot claim land.',
  plane: 'Scouts over any terrain. Cannot take cities or beacons.',
}
export const inRange = (v: unknown, low: number, high: number, fallback: number) =>
  Number.isFinite(Number(v)) ? Math.max(low, Math.min(high, Math.round(Number(v)))) : fallback
export function normalizeWorld(raw: Partial<World>): World {
  const watch = !!raw.watch
  return {
    watch,
    seed: inRange(raw.seed, 0, 4294967295, 48261),
    bots: inRange(raw.bots, watch ? 2 : 1, 64, 50),
    rounds: inRange(raw.rounds, 5, 150, 40),
    lights: inRange(raw.lights, 3, 100, 18),
    gold: inRange(raw.gold, 0, 100, 16),
    raidEvery: inRange(raw.raidEvery, 0, 12, 4),
    intensity: inRange(raw.intensity, 1, 5, 2),
    ...(Object.fromEntries(eventKeys.map((k) => [k, inRange(raw[k], 0, 100, 0)])) as Record<
      EventKind,
      number
    >),
  }
}
export function worldRandom(seed: number) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
const first = [
  'Azure',
  'Copper',
  'Red',
  'Gold',
  'Moss',
  'Ice',
  'Dusk',
  'Coral',
  'Iron',
  'Sea',
  'West',
  'Storm',
]
const last = ['Fox', 'Quill', 'Hawk', 'Pike', 'Oak', 'Wren', 'Reef', 'Hill', 'Bear', 'Lynx', 'Pine', 'Ray']
const cityRoots = [
  'Alder', 'Amber', 'Ash', 'Birch', 'Brine', 'Cedar', 'Cinder', 'Coral',
  'Dawn', 'Dune', 'Ember', 'Fern', 'Flint', 'Frost', 'Gull', 'Hazel',
  'Iron', 'Lark', 'Mist', 'Moon', 'Moss', 'Oak', 'Pearl', 'Pine',
  'Reed', 'Rose', 'Sand', 'Slate', 'Star', 'Thorn', 'Willow', 'Wren',
]
const cityEndings = [
  'bay', 'cove', 'dale', 'fall', 'ford', 'gate', 'glen', 'haven',
  'holt', 'mere', 'point', 'reef', 'rock', 'stead', 'vale', 'wick',
]
export function cityLabel(n: number, seed: number) {
  // A separate seed hash keeps names independent of terrain and gameplay randomness.
  let hash = Math.imul((seed >>> 0) ^ 0x6c8e9cf5, 0x45d9f3b)
  hash = Math.imul(hash ^ (hash >>> 16), 0x45d9f3b)
  hash = (hash ^ (hash >>> 16)) >>> 0
  const count = cityRoots.length * cityEndings.length
  // 109 is coprime with the 512-name pool, so every pair appears exactly once.
  // Advancing both parts also gives the first few towns different endings.
  const slot = ((n % count) * 109 + hash) % count
  const name = cityRoots[Math.floor(slot / cityEndings.length)] + cityEndings[slot % cityEndings.length]
  const cycle = Math.floor(n / count)
  return cycle ? `${name} ${cycle + 1}` : name
}
// Share the small-game names and use the world name pool for larger rooms.
export function nextBot(seats: Seat[]): Seat {
  const id = seats.length
  const counts = [0, 0, 0, 0, 0, 0]
  for (const s of seats) counts[s.house]++
  const house = counts.indexOf(Math.min(...counts))
  const used = new Set(seats.map((s) => s.name.toLowerCase()))
  let name = ['Robin', 'Marina', 'Rowan', 'Luna', 'Reef', 'Aspen'][house]
  for (let i = id; used.has(name.toLowerCase()); i++)
    name = first[i % first.length] + ' ' + last[Math.floor(i / first.length) % last.length]
  return { id, name, house, bot: true }
}
export function makeSeats(w: World, human: string, house: number): Seat[] {
  const rng = worldRandom(w.seed ^ 0x79ac7c15)
  const choices = first
    .flatMap((a) => last.map((b) => a + ' ' + b))
    .filter((n) => n.toLowerCase() !== human.toLowerCase())
  const seats: Seat[] = w.watch ? [] : [{ id: 0, name: human, house, bot: false }]
  const bias = Math.floor(rng() * 6)
  for (let i = 0; i < w.bots; i++) {
    const id = seats.length,
      name = choices.splice(Math.floor(rng() * choices.length), 1)[0]
    seats.push({ id, house: (bias + i) % 6, bot: true, name })
  }
  return seats
}
export function tint(i: number) {
  const h = (i * 137.508 + 21) % 360,
    s = 75 + 6 * (i % 3),
    l = 52 + (Math.floor(i / 3) % 3) * 7
  return {
    color: 'hsl(' + h.toFixed(1) + ', ' + s + '%, ' + l + '%)',
    shadow: 'hsl(' + h.toFixed(1) + ', 61%, ' + (l - 25) + '%)',
  }
}
export function radiusFor(n: number, size: Settings['size']) {
  const span = Math.ceil(Math.sqrt(n)) - 1
  const pitch = { small: 4, normal: 5, large: 6, vast: 7 }[size]
  return Math.min(
    25,
    Math.max({ small: 5, normal: 6, large: 8, vast: 12 }[size], Math.ceil((span * pitch) / 2) + 2),
  )
}
// A randomized order across a uniformly spaced lattice ensures there are no shared or truncated starts.
export function layout(n: number, r: number, seed: number) {
  const rng = worldRandom(seed ^ 0xda3b9d7d),
    extent = r - 2
  const width = Math.ceil(Math.sqrt(n)),
    height = Math.ceil(n / width)
  const align = (j: number, m: number) => (m === 1 ? 0 : Math.round(-extent + (j * 2 * extent) / (m - 1)))
  const spots: number[][] = []
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) spots.push([align(x, width), align(y, height)])
  function mix<T>(v: T[]) {
    for (let i = v.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1))
      ;[v[i], v[j]] = [v[j], v[i]]
    }
    return v
  }
  const homes = mix(spots).slice(0, n)
  const options: number[][] = []
  const gap = (a: number[], b: number[]) => Math.max(Math.abs(a[0] - b[0]), Math.abs(a[1] - b[1]))
  for (let y = -r + 1; y < r; y++)
    for (let x = -r + 1; x < r; x++) if (homes.every((home) => gap(home, [x, y]) >= 2)) options.push([x, y])
  const lights: number[][] = []
  const count = Math.max(3, Math.ceil(n * 0.48))
  for (const v of mix(options)) {
    if (lights.every((b) => gap(b, v) >= 3)) lights.push(v)
    if (lights.length >= count) break
  }
  return { homes, lights }
}
export function bulletin(
  g: Game,
  msg: string,
  at?: number,
  source: Dispatch['source'] = 'House',
  player?: number,
) {
  if (!g.settings.sandbox) return
  const news = (g.news ??= [])
  news.unshift({ turn: g.turn, round: g.round, msg, at, source, player })
  if (news.length > 220) news.length = 220
}
export function canPlaceTreasure(g: Game, c: Cell | undefined): c is Cell {
  return !!c && !c.city && !c.quarter && !c.chest && !c.beacon && c.field === undefined && c.built === undefined && !g.units.some((u) => u.at === c.id)
}
function actOn(g: Game, kind: EventKind, rng: () => number, hand?: Hand) {
  if (isHazard(kind)) {
    const event = disaster(g, kind, rng, hand, g.settings.sandbox?.watch ? undefined : sight(g, 0))
    if (!event) return false
    bulletin(g, hazardInfo[kind][0] + ' · ' + (event.observed ?? event.detail), event.at, event.source)
    g.news![0].disaster = event.id
    return true
  }
  const w = g.settings.sandbox!,
    amount = w.intensity
  const alive = g.players.filter((v) => !v.out)
  const choose = <T>(items: T[]) => items[Math.floor(rng() * items.length)]
  const p = hand ? g.players[hand.target] : choose(alive)
  const source = hand ? 'You' : 'World'
  if (kind === 'cache') {
    const clear = (c: Cell) => canPlaceTreasure(g, c)
    if (hand && hand.at !== -1 && !canPlaceTreasure(g, g.cells[hand.at])) return false
    const candidates = g.cells.filter((c) => !c.city && !c.quarter && !c.beacon && !c.chest && c.field === undefined && c.built === undefined)
    if (!candidates.length) return false
    const preferred = hand && g.cells[hand.at]
    let count = 0,
      at: number | undefined
    for (let k = 0; k < amount && candidates.length; k++) {
      let i =
        k === 0 && preferred && clear(preferred)
          ? candidates.indexOf(preferred)
          : Math.floor(rng() * candidates.length)
      const c = candidates.splice(i, 1)[0]
      if (!clear(c)) {
        k--
        continue
      }
      at ??= c.id
      c.chest = true
      delete c.resource
      count++
    }
    if (count) {
      bulletin(g, count + ' treasure ' + (count === 1 ? 'cache appeared.' : 'caches appeared.'), at, source)
      return true
    }
    return false
  }
  if (!p || p.out) return false
  const homes = g.cells.filter((c) => c.city && c.owner === p.id)
  const city = homes.find((c) => c.id === hand?.at) ?? choose(homes)
  if (!city) return false
  let msg: string,
    at = city.id
  switch (kind) {
    case 'fortune':
      p.gold += amount * 4
      msg = ' gained ' + amount * 4 + ' gold.'
      break
    case 'storm': {
      const cost = Math.min(p.gold, amount * 3)
      p.gold -= cost
      msg = cost ? ' lost ' + cost + ' gold in a squall.' : ' weathered a squall.'
      break
    }
    case 'festival': {
      let restored = 0
      for (const u of g.units)
        if (u.p === p.id) {
          const max = troops[u.kind].hp + (p.tech.includes('drill') ? 2 : 0)
          const diff = Math.max(0, Math.min(max - u.hp, 2 * amount))
          u.hp += diff
          restored += diff
        }
      msg = ' held a festival. Crews recovered ' + restored + ' HP.'
      break
    }
    case 'growth': {
      const targeted = hand && city.id === hand.at
      const c = city.city!.pop < 5 ? city : targeted ? undefined : homes.find((b) => b.city!.pop < 5)
      if (!c) {
        p.gold += amount * 2
        msg = ' gained ' + amount * 2 + ' gold from a full city.'
        break
      }
      const old = c.city!.pop
      c.city!.pop = Math.min(5, old + amount)
      at = c.id
      msg = ' grew ' + c.city!.name + ' by ' + (c.city!.pop - old) + '.'
      break
    }
    default:
      return false
  }
  bulletin(g, p.name + msg, at, source, p.id)
  return true
}
import { troops, sight } from './rules.ts'

export function worldEvents(g: Game) {
  const w = g.settings.sandbox
  if (!w) return
  for (const [i, k] of eventKeys.entries()) {
    const rng = worldRandom(w.seed ^ Math.imul(g.round, 0xb3adf0b3) ^ Math.imul(i + 1, 0x6c8e9cf5))
    if (rng() * 100 < w[k]) actOn(g, k, rng)
  }
}
export function intervene(g: Game, hand: Hand) {
  const w = g.settings.sandbox
  if (
    !w?.watch ||
    g.winner !== null ||
    !eventKeys.includes(hand.kind) ||
    !Number.isInteger(hand.at) ||
    !Number.isInteger(hand.target)
  )
    return false
  const success = actOn(
    g,
    hand.kind,
    worldRandom(w.seed ^ Math.imul(g.turn, 901481) ^ ((g.interventions ?? 0) + 1)),
    hand,
  )
  if (success) g.interventions = (g.interventions ?? 0) + 1
  return success
}
