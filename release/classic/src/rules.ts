export const houses = [
  { name: 'Suncrest', color: '#f25240', shadow: '#9e2738', symbol: 'sun', tech: 'trade' },
  { name: 'Seafox', color: '#409cff', shadow: '#184899', symbol: 'wave', tech: 'sailing' },
  { name: 'Greenwood', color: '#36c779', shadow: '#126256', symbol: 'tree', tech: 'trails' },
  { name: 'Moonveil', color: '#b282ff', shadow: '#673cb5', symbol: 'moon', tech: 'tactics' },
] as const
export const troops = {
  scout: { name: 'Scout', cost: 3, hp: 5, move: 3, power: 2, range: 1, tech: '' },
  guard: { name: 'Guard', cost: 4, hp: 8, move: 2, power: 3, range: 1, tech: '' },
  ranger: { name: 'Ranger', cost: 5, hp: 5, move: 2, power: 3, range: 2, tech: 'tactics' },
  rider: { name: 'Rider', cost: 6, hp: 6, move: 4, power: 3, range: 1, tech: 'riding' },
  titan: { name: 'Titan', cost: 9, hp: 12, move: 2, power: 5, range: 1, tech: 'steel' },
  mage: { name: 'Mage', cost: 8, hp: 4, move: 1, power: 4, range: 3, tech: 'lore' },
} as const
export type Kind = keyof typeof troops
export const studies = {
  trade: ['Trade', 4, '', 'Earn 1 extra gold per city.'],
  masonry: ['Masonry', 6, 'trade', 'Open mines and reduce incoming damage in your cities by 1.'],
  guilds: ['Guilds', 9, 'masonry', 'Recruit any unit for 1 less gold.'],
  sailing: ['Sailing', 4, '', 'Build fisheries and travel 1 extra tile when starting at sea.'],
  hulls: ['Shipbuilding', 6, 'sailing', 'Your crews take 1 less damage at sea.'],
  fleet: ['Flagships', 9, 'hulls', 'All ships have at least 2 range and deal 1 extra damage.'],
  trails: ['Trailcraft', 4, '', 'Cross forests and hills for 1 move, and gain 1 extra sight.'],
  riding: ['Riding', 6, 'trails', 'Train fast Riders.'],
  lore: ['Star lore', 9, 'riding', 'Train Mages with 3 range. Resting restores 2 more health.'],
  tactics: ['Tactics', 4, '', 'Train Rangers who can hit from 2 tiles away.'],
  drill: ['Drill', 6, 'tactics', 'Trained crews receive 2 more health, including existing units.'],
  steel: ['Steel', 9, 'drill', 'Train Titans with 12 base health and 5 power.'],
} as const
export type Tech = keyof typeof studies
export const modes = {
  beacon: ['Beacon race', 'Earn 8 light by holding beacons until your next turn.'],
  conquest: ['Conquest', 'Take every capital. After 40 rounds, most capitals wins.'],
  score: ['High score', 'Build the highest scoring kingdom in 20 rounds.'],
} as const
export const resources = {
  fruit: ['Orchard', 2, 1, ''],
  timber: ['Sawmill', 2, 1, ''],
  fish: ['Fishery', 2, 1, 'sailing'],
  ore: ['Mine', 3, 2, 'masonry'],
} as const
export type Resource = keyof typeof resources
export type Mode = keyof typeof modes
export type Terrain = 'sea' | 'grass' | 'wood' | 'hill'
export type Settings = {
  mode: Mode
  size: 'small' | 'normal' | 'large'
  terrain: 'islands' | 'inland'
  difficulty: 'easy' | 'normal' | 'hard'
  pace: 'open' | 'live' | 'daily'
}
export const defaults: Settings = {
  mode: 'beacon',
  size: 'normal',
  terrain: 'islands',
  difficulty: 'normal',
  pace: 'open',
}
export type Seat = { id: number; name: string; house: number; bot: boolean }
export type Player = Seat & { gold: number; light: number; tech: Tech[]; seen: number[]; out: boolean }
export type City = {
  name: string
  pop: number
  capital: number | null
  industry?: boolean
  watch?: boolean
  trained: boolean
}
export type Cell = {
  id: number
  q: number
  r: number
  terrain: Terrain
  city?: City
  beacon?: boolean
  owner: number | null
  resource?: Resource
  built?: number
  chest?: boolean
}
export type Unit = {
  id: number
  at: number
  p: number
  kind: Kind
  hp: number
  moved: boolean
  used: boolean
}
export type Pact = { from: number; to: number; until: number }
export type Note = { turn: number; round: number; p: number; msg: string; at?: number; audience?: number[] }
export type Game = {
  cells: Cell[]
  units: Unit[]
  players: Player[]
  settings: Settings
  radius: number
  active: number
  round: number
  turn: number
  nextId: number
  winner: number | null
  result: string
  log: Note[]
  pacts: Pact[]
  seed: number
}
export type Action =
  | { type: 'move' | 'attack'; id: number; at: number }
  | { type: 'train'; at: number; kind: Kind }
  | { type: 'build'; at: number }
  | { type: 'upgrade'; at: number; bonus: 'industry' | 'watch' }
  | { type: 'research'; tech: Tech }
  | { type: 'peace' | 'cancel' | 'gift'; to: number }
  | { type: 'end' | 'resign' }
export const dist = (a: Pick<Cell, 'q' | 'r'>, b: Pick<Cell, 'q' | 'r'>) =>
  Math.max(Math.abs(a.q - b.q), Math.abs(a.r - b.r))
export const cities = (g: Game, p: number) => g.cells.filter((c) => c.city && c.owner === p)
export const level = (c: Cell) => (c.city!.pop >= 5 ? 3 : c.city!.pop >= 2 ? 2 : 1)
export const has = (g: Game, p: number, t: string) => !t || g.players[p].tech.includes(t as Tech)
export const maxHp = (g: Game, u: Unit) => troops[u.kind].hp + (has(g, u.p, 'drill') ? 2 : 0)
export const capacity = (g: Game, p: number) => 2 + cities(g, p).reduce((s, c) => s + level(c), 0)
export const army = (g: Game, p: number) => g.units.filter((u) => u.p === p)
export const beacons = (g: Game, p: number) => g.cells.filter((c) => c.beacon && c.owner === p).length
export const yieldGold = (g: Game, c: Cell) =>
  (c.city!.capital !== null ? 2 : 0) +
  level(c) +
  (c.city!.industry ? 1 : 0) +
  (has(g, c.owner!, 'trade') ? 1 : 0)
export const income = (g: Game, p: number) => cities(g, p).reduce((s, c) => s + yieldGold(g, c), 0)
export const trainCost = (g: Game, p: number, k: Kind) => troops[k].cost - (has(g, p, 'guilds') ? 1 : 0)
export const price = (g: Game, p: number, t: Tech) => studies[t][1] + Math.max(0, cities(g, p).length - 1)
export const score = (g: Game, p: number) =>
  cities(g, p).reduce((s, c) => s + 10 + 4 * c.city!.pop + (c.city!.capital !== null ? 8 : 0), 0) +
  g.players[p].tech.length * 5 +
  army(g, p).length * 2 +
  beacons(g, p) * 5 +
  g.players[p].light
export const on = (g: Game, at: number) => g.units.find((u) => u.at === at)
export const pact = (g: Game, p: number, to: number) =>
  g.pacts.find((t) => (t.from === p && t.to === to) || (t.from === to && t.to === p))
export const peace = (g: Game, p: number, to: number) => !!pact(g, p, to)?.until
export function territory(g: Game, c: Cell) {
  if (c.built !== undefined) return g.cells[c.built]
  if (c.city || c.beacon) return undefined
  return g.cells
    .filter((b) => b.city && b.owner !== null && dist(b, c) <= (level(b) > 1 ? 2 : 1))
    .sort(
      (a, b) =>
        dist(a, c) - dist(b, c) ||
        Number(a.city!.capital === null) - Number(b.city!.capital === null) ||
        a.id - b.id,
    )[0]
}
export function sight(g: Game, p: number) {
  const vision = new Set<number>()
  const plus = has(g, p, 'trails') ? 1 : 0
  function reveal(c: Cell, r: number) {
    for (const b of g.cells) if (dist(b, c) <= r + plus) vision.add(b.id)
  }
  for (const u of army(g, p)) reveal(g.cells[u.at], Math.max(3, stride(g, u)))
  for (const c of g.cells) if (c.owner === p) reveal(c, c.city?.watch ? 4 : c.city ? 2 : 1)
  return vision
}
function explore(g: Game) {
  for (const p of g.players) if (!p.out) p.seen = [...new Set([...p.seen, ...sight(g, p.id)])]
}
export function stride(g: Game, u: Unit) {
  return troops[u.kind].move + (g.cells[u.at].terrain === 'sea' && has(g, u.p, 'sailing') ? 1 : 0)
}
export function moves(g: Game, u: Unit) {
  const result = new Map<number, number>()
  if (u.moved || u.used) return result
  const stack = [[u.at, stride(g, u)]]
  while (stack.length) {
    const [at, left] = stack.pop()!
    for (const b of g.cells) {
      if (dist(g.cells[at], b) !== 1 || b.id === u.at || on(g, b.id)) continue
      if (b.owner !== null && peace(g, u.p, b.owner)) continue
      const cost = (b.terrain === 'hill' || b.terrain === 'wood') && !has(g, u.p, 'trails') ? 2 : 1
      const rem = left - cost
      if (rem < 0 || (result.get(b.id) ?? -1) >= rem) continue
      result.set(b.id, rem)
      if (rem && (!(b.city || b.beacon) || b.owner === u.p)) stack.push([b.id, rem])
    }
  }
  return result
}
export const range = (g: Game, u: Unit) =>
  Math.max(troops[u.kind].range, g.cells[u.at].terrain === 'sea' && has(g, u.p, 'fleet') ? 2 : 1)
export function damage(g: Game, u: Unit, v: Unit) {
  const c = g.cells[v.at]
  const defense =
    c.terrain === 'wood' ||
    (c.city && c.owner === v.p && has(g, v.p, 'masonry')) ||
    (c.terrain === 'sea' && has(g, v.p, 'hulls'))
      ? 1
      : 0
  const power = troops[u.kind].power + (g.cells[u.at].terrain === 'sea' && has(g, u.p, 'fleet') ? 1 : 0)
  return Math.max(1, Math.ceil(power * (0.5 + (u.hp / maxHp(g, u)) * 0.5)) - defense)
}
export const targets = (g: Game, u: Unit) =>
  u.used
    ? []
    : g.units.filter(
        (v) => v.p !== u.p && !peace(g, u.p, v.p) && dist(g.cells[u.at], g.cells[v.at]) <= range(g, u),
      )
export function note(g: Game, p: number, msg: string, at?: number, also?: number) {
  // Capture witnesses now, never grant retroactive sight to returning players.
  const publicEvent = at === undefined || g.cells[at].city || g.cells[at].beacon
  const audience = publicEvent
    ? undefined
    : g.players.filter((v) => v.id === p || v.id === also || sight(g, v.id).has(at!)).map((v) => v.id)
  g.log = [{ turn: g.turn, round: g.round, p, msg, at, audience }, ...g.log].slice(0, 70)
}
export function random(seed: number) {
  return () => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0
    return seed / 4294967296
  }
}
export function newGame(seats: Seat[], settings: Settings, seed: number): Game {
  const rng = random(seed)
  const n = seats.length,
    radius = (n > 2 ? 6 : 5) + (settings.size === 'large' ? 1 : settings.size === 'small' ? -1 : 0)
  const g: Game = {
    cells: [],
    units: [],
    players: seats.map((s, id) => ({
      ...s,
      id,
      gold: 6,
      light: 0,
      tech: [houses[s.house].tech],
      seen: [],
      out: false,
    })),
    settings,
    radius,
    active: 0,
    round: 1,
    turn: 1,
    nextId: 1,
    winner: null,
    result: '',
    pacts: [],
    log: [],
    seed,
  }
  const R = radius - 1,
    B = R - 1
  // Project an odd square grid, with equally spaced homes and a central beacon.
  const homes =
    n === 2
      ? [
          [-R, R],
          [R, -R],
        ]
      : n === 3
        ? [
            [-R, R],
            [-R, -R],
            [R, 0],
          ]
        : [
            [-R, R],
            [-R, -R],
            [R, -R],
            [R, R],
          ]
  const lights =
    n === 2
      ? [
          [0, 0],
          [-B, -B],
          [B, B],
        ]
      : n === 3
        ? [
            [0, 0],
            [-R + 3, R],
            [-R + 3, -R],
            [R, 3],
          ]
        : [
            [0, 0],
            [0, -R],
            [R, 0],
            [0, R],
            [-R, 0],
          ]
  for (let r = -radius; r <= radius; r++)
    for (let q = -radius; q <= radius; q++) {
      g.cells.push({ q, r, id: g.cells.length, terrain: 'sea', owner: null })
    }
  g.cells.sort((a, b) => a.r + a.q - b.r - b.q || a.q - b.q)
  g.cells.forEach((c, id) => (c.id = id))
  const at = ([q, r]: number[]) => g.cells.find((c) => c.q === q && c.r === r)!
  const names = [
    'Dawnspire',
    'Bluehaven',
    'Pineholt',
    'Moonrise',
    'Port Ember',
    'Oakhaven',
    'Coral Bay',
    'Mistral',
    'Highbank',
    'Redcliff',
    'Gullport',
    'Brighton',
    'Starfall',
    'Shell Cove',
    'Driftwood',
    'Fairwind',
  ]
  const city = (c: Cell, i: number, p: number | null) => {
    c.city = { name: names[i], pop: 0, capital: p, trained: false }
    c.owner = p
  }
  homes.forEach((h, i) => city(at(h), seats[i].house, i))
  lights.forEach((l) => (at(l).beacon = true))
  const near = (c: Cell, d: number) => g.cells.filter((b) => dist(b, c) === d)
  const pick = (cs: Cell[]) => cs[Math.floor(rng() * cs.length)]
  let named = 4
  const available = (c: Cell) => !c.beacon && !c.city && !near(c, 1).some((b) => b.city || b.beacon)
  for (const h of homes) {
    const opts = near(at(h), 2).filter(available)
    if (opts.length) city(pick(opts), named++, null)
  }
  for (let i = 0; i < n + (settings.size === 'large' ? 2 : 0); i++) {
    const opts = g.cells.filter(available).filter((c) => !near(c, 2).some((b) => b.city))
    if (opts.length) city(pick(opts), named++, null)
  }
  for (const c of g.cells) {
    const by = near(c, 1)
    if (c.city || c.beacon) c.terrain = 'grass'
    else if (
      rng() <
      (by.some((b) => b.city)
        ? 0.78
        : by.some((b) => b.beacon)
          ? 0.48
          : settings.terrain === 'inland'
            ? 0.64
            : 0.16)
    ) {
      c.terrain = rng() < 0.36 ? 'wood' : rng() < 0.27 ? 'hill' : 'grass'
    }
    if (!c.city && !c.beacon && rng() < 0.53)
      c.resource = ({ grass: 'fruit', wood: 'timber', sea: 'fish', hill: 'ore' } as const)[c.terrain]
  }
  for (const c of g.cells
    .filter((c) => c.city)
    .sort((a, b) => Number(a.owner !== null) - Number(b.owner !== null))) {
    const ns = near(c, 1).filter((b) => !b.city && !b.beacon && territory(g, b)?.id === c.id)
    const offset = Math.floor(rng() * ns.length)
    for (let i = 0; i < Math.min(ns.length, 3); i++) {
      const b = ns[(offset + i) % ns.length]
      b.terrain = i === 0 ? 'grass' : i === 1 ? 'wood' : 'sea'
      b.resource = i === 0 ? 'fruit' : i === 1 ? 'timber' : 'fish'
    }
  }
  // A capital must be able to reach level three without relying on a conquest.
  const capitals = homes.map(at)
  for (const c of capitals) c.city!.pop = 2
  for (const c of capitals) {
    const territoryCells = g.cells.filter((b) => dist(c, b) <= 2 && territory(g, b)?.id === c.id)
    const harvest = territoryCells.filter((b) => b.resource === 'fruit' || b.resource === 'timber')
    const first = harvest.filter((b) => dist(c, b) === 1)
    for (const b of territoryCells.filter((b) => dist(c, b) === 1 && !first.includes(b))) {
      if (first.length >= 2) break
      b.terrain = 'grass'
      b.resource = 'fruit'
      first.push(b)
      harvest.push(b)
    }
    let count = territoryCells.reduce((n, b) => n + (b.resource ? resources[b.resource][2] : 0), 0)
    for (const b of territoryCells.filter((b) => !b.resource)) {
      if (count >= 5) break
      b.resource = ({ grass: 'fruit', wood: 'timber', sea: 'fish', hill: 'ore' } as const)[b.terrain]
      count += resources[b.resource][2]
    }
  }
  for (const c of capitals) c.city!.pop = 0
  for (let i = 0; i < n * 2; i++) {
    const opts = g.cells.filter(
      (b) =>
        !b.city &&
        !b.beacon &&
        !b.chest &&
        !near(b, 1).some((c) => c.chest || c.city) &&
        !capitals.some((a) => dist(a, b) <= 2),
    )
    if (opts.length) {
      const c = pick(opts)
      c.chest = true
      delete c.resource
    }
  }
  for (const p of g.players) addUnit(g, p.id, at(homes[p.id]), 'scout', false)
  explore(g)
  note(g, 0, 'took the first turn.')
  return g
}
function addUnit(g: Game, p: number, c: Cell, kind: Kind, used = true) {
  const u: Unit = { id: g.nextId++, at: c.id, p, kind, hp: 0, moved: used, used }
  u.hp = maxHp(g, u)
  g.units.push(u)
}
function arrive(g: Game, u: Unit, c: Cell) {
  u.at = c.id
  u.moved = true
  if (c.chest) {
    delete c.chest
    g.players[u.p].gold += 3
    note(g, u.p, 'found 3 gold in a wreck.', c.id)
  }
  if (c.beacon && c.owner !== u.p) {
    c.owner = u.p
    note(g, u.p, 'lit a beacon.', c.id)
  }
  if (c.city && c.owner !== u.p)
    note(g, u.p, 'entered ' + c.city.name + '. Hold until next turn to claim it.', c.id)
}
function win(g: Game, p: number, why: string) {
  g.winner = p
  g.result = why
  note(g, p, 'won the match.')
}
function eliminate(g: Game, p: number) {
  g.players[p].out = true
  g.units = g.units.filter((u) => u.p !== p)
  for (const c of g.cells) if (c.owner === p) c.owner = null
  g.pacts = g.pacts.filter((t) => t.from !== p && t.to !== p)
  note(g, p, 'left the contest.')
}
function victory(g: Game) {
  const alive = g.players.filter((p) => !p.out)
  const a = g.active
  if (alive.length === 1) win(g, alive[0].id, 'Last house standing')
  else if (
    g.settings.mode === 'conquest' &&
    g.cells.every((c) => !c.city || c.city.capital === null || c.owner === a)
  )
    win(g, a, 'All capitals united')
  else if (g.settings.mode === 'beacon' && g.players[a].light >= 8) win(g, a, 'Eight lights collected')
}
function next(g: Game) {
  for (const u of army(g, g.active))
    if (!u.used && !u.moved) u.hp = Math.min(maxHp(g, u), u.hp + (has(g, u.p, 'lore') ? 4 : 2))
  do {
    g.active = (g.active + 1) % g.players.length
    if (g.active === 0) {
      const conquest = g.settings.mode === 'conquest'
      if ((g.settings.mode === 'score' && g.round >= 20) || (conquest && g.round >= 40)) {
        const count = (p: Player) =>
          conquest ? cities(g, p.id).filter((c) => c.city!.capital !== null).length : 0
        const best = g.players
          .filter((p) => !p.out)
          .sort(
            (a, b) =>
              count(b) - count(a) || score(g, b.id) - score(g, a.id) || b.gold - a.gold || a.id - b.id,
          )[0]
        win(g, best.id, conquest ? 'Capital standings after 40 rounds' : 'Highest score after 20 rounds')
        return
      }
      g.round++
    }
  } while (g.players[g.active].out)
  g.turn++
  const a = g.active,
    p = g.players[a]
  g.pacts = g.pacts.filter((t) => !t.until || t.until > g.round)
  for (const u of army(g, a)) {
    u.moved = u.used = false
    const c = g.cells[u.at]
    if (c.city && c.owner !== a) {
      c.owner = a
      note(g, a, 'claimed ' + c.city.name + '.', c.id)
    }
  }
  for (const s of g.players) if (!s.out && !cities(g, s.id).length) eliminate(g, s.id)
  for (const c of cities(g, a)) c.city!.trained = false
  if (g.round > 1) p.gold += income(g, a)
  p.light += beacons(g, a)
  victory(g)
}
export class RuleError extends Error {}
function check(value: unknown, what: string): asserts value {
  if (!value) throw new RuleError(what)
}
export function apply(g: Game, p: number, a: Action) {
  const me = g.players[p]
  check(me && !me.out && g.winner === null, 'This game has ended for you.')
  if (a.type === 'resign') {
    eliminate(g, p)
    victory(g)
    if (g.winner === null && p === g.active) next(g)
    explore(g)
    return
  }
  check(p === g.active, 'Wait for your turn.')
  function spend(cost: number) {
    check(me.gold >= cost, 'You need more gold.')
    me.gold -= cost
  }
  if ('at' in a) check(Number.isInteger(a.at) && g.cells[a.at], 'Choose a tile on this map.')
  if ('to' in a) check(Number.isInteger(a.to), 'Choose another active house.')
  if ('tech' in a) check(typeof a.tech === 'string', 'Choose a skill.')
  if ('kind' in a) check(typeof a.kind === 'string', 'Choose a unit.')
  switch (a.type) {
    case 'move':
    case 'attack': {
      const u = g.units.find((b) => b.id === a.id)
      check(u && u.p === p && !u.used, 'Choose a ready unit.')
      const c = g.cells[a.at]
      if (a.type === 'move') {
        check(moves(g, u).has(a.at), 'That tile is out of reach.')
        arrive(g, u, c)
      } else {
        const v = targets(g, u).find((b) => b.at === a.at)
        check(v, 'That target is out of reach.')
        const d = damage(g, u, v)
        v.hp -= d
        const distance = dist(g.cells[u.at], c)
        if (v.hp <= 0) {
          g.units = g.units.filter((b) => b !== v)
          note(g, p, 'defeated a ' + troops[v.kind].name + '.', v.at, v.p)
          if (range(g, u) === 1) arrive(g, u, c)
        } else {
          if (distance <= range(g, v)) u.hp -= damage(g, v, u)
          if (u.hp <= 0) g.units = g.units.filter((b) => b !== u)
          note(
            g,
            p,
            'dealt ' + d + ' damage' + (u.hp <= 0 ? ' and fell in the counterattack.' : '.'),
            c.id,
            v.p,
          )
        }
        u.used = u.moved = true
      }
      break
    }
    case 'train': {
      const c = g.cells[a.at]
      check(
        c?.city && c.owner === p && !c.city.trained && !on(g, c.id),
        'Choose a free city that has not trained this turn.',
      )
      check(Object.hasOwn(troops, a.kind) && has(g, p, troops[a.kind].tech), 'Research this unit first.')
      check(army(g, p).length < capacity(g, p), 'Develop or capture a city to support more units.')
      spend(trainCost(g, p, a.kind))
      addUnit(g, p, c, a.kind)
      c.city.trained = true
      break
    }
    case 'build': {
      const c = g.cells[a.at]
      check(
        c?.resource && c.built === undefined && me.seen.includes(c.id),
        'Choose an undeveloped resource.',
      )
      const b = territory(g, c),
        r = resources[c.resource]
      check(
        b?.city && b.owner === p && has(g, p, r[3]) && b.city.pop < 5,
        'You cannot develop this resource yet.',
      )
      spend(r[1])
      c.built = b.id
      const old = level(b)
      b.city.pop = Math.min(5, b.city.pop + r[2])
      if (old !== level(b)) note(g, p, 'grew ' + b.city.name + ' to level ' + level(b) + '.', b.id)
      break
    }
    case 'upgrade': {
      const c = g.cells[a.at]
      check(
        c?.city && c.owner === p && level(c) >= 2 && !c.city.industry && !c.city.watch,
        'This city has no bonus to choose.',
      )
      check(a.bonus === 'industry' || a.bonus === 'watch', 'Choose a city bonus.')
      c.city[a.bonus] = true
      break
    }
    case 'research': {
      check(
        Object.hasOwn(studies, a.tech) && !has(g, p, a.tech) && has(g, p, studies[a.tech][2]),
        'Research the previous skill first.',
      )
      spend(price(g, p, a.tech))
      me.tech.push(a.tech)
      if (a.tech === 'drill') for (const u of army(g, p)) u.hp += 2
      note(g, p, 'learned ' + studies[a.tech][0] + '.')
      break
    }
    case 'peace':
    case 'cancel':
    case 'gift': {
      const t = g.players[a.to]
      check(t && t.id !== p && !t.out, 'Choose another active house.')
      const prior = pact(g, p, t.id)
      if (a.type === 'gift') {
        spend(3)
        t.gold += 3
        note(g, p, 'gave 3 gold to ' + t.name + '.')
        break
      }
      if (a.type === 'cancel') {
        check(prior && !prior.until, 'Active truces last until their expiry.')
        g.pacts = g.pacts.filter((v) => v !== prior)
        break
      }
      check(!prior || (prior.from === t.id && !prior.until), 'A truce already exists or was offered.')
      check(
        !g.units.some(
          (u) => (u.p === p && g.cells[u.at].owner === t.id) || (u.p === t.id && g.cells[u.at].owner === p),
        ),
        'Resolve the siege before seeking peace.',
      )
      if (prior) {
        prior.until = g.round + 3
        note(g, p, 'agreed to a truce with ' + t.name + '.')
      } else {
        g.pacts.push({ from: p, to: t.id, until: 0 })
        note(g, p, 'offered a truce to ' + t.name + '.')
      }
      break
    }
    case 'end':
      next(g)
      break
    default:
      throw new RuleError('Unknown action.')
  }
  explore(g)
}
