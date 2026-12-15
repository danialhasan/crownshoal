import { beginProjects, useExtraMove } from './eras.ts'
import { isDirection, type Direction, type EraPlan } from './eraPlan.ts'
import { hasContacts, hasRoster, fullStart, additions, special, still, eyes, skipsSites, takesLand, landVehicle, wing, hull, shared, supportOnly, hasCoverRules, coverUnit, careBonus, surveyIssue, surveyCost, sectorOf, type Survey } from './unitRoles.ts'
import { idleRestHP, logisticsEnabled, supplyNetwork } from './supply.ts'
import { recruitDivision, releaseDivisionCity } from './divisions.ts'
import type { Clan, Lineup } from './rivals.ts'
import { approvePlan } from './campaignOrders.ts'
import { autoEngage, detachUnits, directOrder, expirePriorities, progressGroups, runGroups, type GroupAction, type TaskGroup } from './groupOrders.ts'
import { editQueue, runProduction } from './production.ts'
import { baseFor, clinicBonus, fobIssue, forwardKinds, wallCost, wallIssue, workCount, workIncome, workIssue, works } from './works.ts'
import type { Disaster, Scar } from './disasters.ts'
import {
  type World,
  type Era,
  type Dispatch,
  layout,
  radiusFor,
  cityLabel,
  worldEvents,
  worldRandom,
  tint,
  bulletin,
  vehicles,
} from './world.ts'
import { atlasRadius, defaultAtlas, geography, type Formation, type Landform, type Atlas, type Biome } from './atlas.ts'
export const houses = [
  { name: 'Suncrest', color: '#f25240', shadow: '#9e2738', symbol: 'sun', tech: 'trade' },
  { name: 'Seafox', color: '#409cff', shadow: '#184899', symbol: 'wave', tech: 'sailing' },
  { name: 'Greenwood', color: '#36c779', shadow: '#126256', symbol: 'tree', tech: 'trails' },
  { name: 'Moonveil', color: '#b282ff', shadow: '#673cb5', symbol: 'moon', tech: 'tactics' },
  { name: 'Emberfleet', color: '#ff9f22', shadow: '#9a4316', symbol: 'flag', tech: 'raiding' },
  { name: 'Frostbay', color: '#3dd7d6', shadow: '#176585', symbol: 'spark', tech: 'farms' },
] as const
export const troops = {
  scout: { name: 'Scout', cost: 3, hp: 5, move: 3, power: 2, range: 1, tech: '' },
  corsair: { name: 'Corsair', cost: 3, hp: 3, move: 4, power: 3, range: 1, tech: 'raiding' },
  guard: { name: 'Guard', cost: 4, hp: 8, move: 2, power: 3, range: 1, tech: '' },
  ranger: { name: 'Ranger', cost: 5, hp: 5, move: 2, power: 3, range: 2, tech: 'tactics' },
  rider: { name: 'Rider', cost: 6, hp: 6, move: 4, power: 3, range: 1, tech: 'riding' },
  titan: { name: 'Titan', cost: 9, hp: 12, move: 2, power: 5, range: 1, tech: 'steel' },
  tank: { name: 'Tank', cost: 9, hp: 10, move: 3, power: 5, range: 1, tech: 'steel' },
  breaker: { name: 'Tank destroyer', cost: 6, hp: 5, move: 2, power: 2, range: 2, tech: 'drill' },
  artillery: { name: 'Artillery', cost: 9, hp: 4, move: 2, power: 7, range: 4, tech: '' },
  battleship: { name: 'Battleship', cost: 10, hp: 11, move: 3, power: 4, range: 3, tech: 'sailing' },
  plane: { name: 'Plane', cost: 7, hp: 5, move: 5, power: 2, range: 2, tech: '' },
  ...additions,
  mage: { name: 'Mage', cost: 8, hp: 4, move: 1, power: 4, range: 3, tech: 'lore' },
} as const
export type Kind = keyof typeof troops
export const studies = {
  trade: ['Trade', 4, '', 'Earn 1 extra gold per city.'],
  masonry: ['Masonry', 6, 'trade', 'Open mines. Your cities reduce incoming damage by 1. Defensive bonuses do not stack.'],
  guilds: ['Guilds', 9, 'masonry', 'Recruit any unit for 1 less gold.'],
  sailing: ['Sailing', 4, '', 'Build fisheries, cross deep water for 1 move and gain 1 move at sea.'],
  hulls: ['Shipbuilding', 6, 'sailing', 'Your crews take 1 less damage at sea. Defensive bonuses do not stack.'],
  fleet: ['Flagships', 9, 'hulls', 'All ships have at least 2 range and deal 1 extra damage.'],
  trails: ['Trailcraft', 4, '', 'Cross forests and hills for 1 move, and gain 1 extra sight.'],
  riding: ['Riding', 6, 'trails', 'Train fast Riders.'],
  lore: ['Star lore', 9, 'riding', 'Mages hit from 3 tiles if still. Resting restores 2 more health.'],
  tactics: ['Tactics', 4, '', 'Train Rangers who can hit from 2 tiles away.'],
  drill: ['Drill', 6, 'tactics', 'Trained crews receive 2 more health, including existing units.'],
  steel: ['Steel', 9, 'drill', 'Train Titans with 12 base health and 5 power.'],
  raiding: ['Raiding', 3, '', 'Train fast, fragile Corsairs for 3 gold.'],
  salvage: ['Salvage', 5, 'raiding', 'Earn 2 extra gold from wrecks and 1 per defeated crew.'],
  blockade: ['Blockade', 8, 'salvage', 'Your crews also shut down adjacent enemy markets.'],
  farms: ['Cultivation', 4, '', 'Harvests in cities with zero population cost 1 less gold.'],
  stores: ['Granaries', 6, 'farms', 'Resting on or beside a friendly city restores 2 more health.'],
  planning: ['Planning', 9, 'stores', 'A level 3 city can build both a market and a watchtower.'],
} as const
export type Tech = keyof typeof studies
export const modes = {
  beacon: ['Beacon race', 'Hold beacons for 1 light each turn. First to 8 light wins.'],
  conquest: ['Conquest', 'Take every capital. After 40 rounds, most capitals wins.'],
  score: ['High score', 'Grow cities, research and recruit for the highest score in 20 rounds.'],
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
export type Work = 'mill' | 'harbor' | 'library' | 'barracks' | 'infirmary' | 'fob'
export type Project =
  | { type: 'train'; at: number; kind: Kind }
  | { type: 'construct'; at: number; work: Work }
  | { type: 'district'; at: number; district: District }
  | { type: 'factory' | 'wall' | 'housing'; at: number }
  | { type: 'build'; at: number; city: number }
export type Production = {
  lastServed?: number
  at: number
  items: Project[]
  repeat?: Kind
  paused?: boolean
  problem?: string
  last?: string
  round?: number
}
export type Autonomy = 'advise' | 'approve' | 'auto'
export type Directive = {
  mode: 'hold' | 'defend' | 'secure' | 'advance' | 'rally' | 'pause' | 'campaign'
  autonomy: Autonomy
  at: number
  route: number[]
  radius: 2 | 3 | 4
  reserves?: true
}
export type CommandRecord = {
  leader: number
  round: number
  unit: number
  kind: Kind
  from: number
  // Old reports have no objective or automatic advance. Never infer either from today's mission.
  goal?: number
  finish?: number
  move?: number
  attack?: number
  clearField?: number
  reason: string
}
export type Settings = {
  /** A solo setup input. Online rooms store each player's plan separately. */
  eraPreference?: Direction
  rivals?: Lineup
  strongholds?: boolean
  fairOrders?: boolean
  roster?: true
  // Compatibility with local games saved before 2.7.
  trial?: { roster?: boolean; buildUp?: boolean; airCover?: boolean; campaign?: boolean; commandDuel?: boolean; contacts?: boolean; priority?: boolean; roundLights?: boolean; shortOpening?: boolean; pinehaven?: boolean }
  logistics?: boolean
  minefields?: boolean
  trainingGround?: boolean
  sandbox?: World
  era?: Era
  mode: Mode
  size: 'small' | 'normal' | 'large' | 'vast'
  raids: 'off' | 'on'
  terrain: Landform
  atlas?: Atlas
  difficulty: 'easy' | 'normal' | 'hard'
  pace: 'open' | 'live' | 'quick' | 'daily' | 'blitz' | 'long'
}
export const defaults: Settings = {
  mode: 'beacon',
  size: 'normal',
  raids: 'off',
  terrain: 'islands',
  difficulty: 'normal',
  pace: 'open',
}
export type Seat = { id: number; name: string; house: number; bot: boolean; rival?: Clan }
export type Doctrine = 'western' | 'eastern' | 'european'
export type Player = Seat & {
  eraPlan?: EraPlan
  eraLoss?: { id: number; kind: Kind }
  /** A visible art preference. Older matches derive their starting look from the public room. */
  doctrine?: Doctrine
  tint?: { color: string; shadow: string }
  gold: number
  campaignTurn?: number
  settledTurn?: number
  survey?: Survey
  light: number
  tech: Tech[]
  seen: number[]
  chart?: Record<number, Cell>
  reports?: CommandRecord[]
  groups?: TaskGroup[]
  groupSeq?: number
  production?: Production[]
  out: boolean
}
export type City = {
  name: string
  pop: number
  capital: number | null
  factory?: boolean
  wall?: boolean
  industry?: boolean
  watch?: boolean
  securing?: boolean
  trained: boolean
}
export type District = 'market' | 'tower'
export type Cell = {
  quarter?: boolean
  field?: number
  fieldOwner?: number
  scar?: Scar
  control?: number
  height?: number
  depth?: number
  coast?: number
  biome?: Biome
  district?: District
  work?: Work
  deep?: boolean
  remembered?: boolean
  jurisdiction?: number | null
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
  eraMove?: number
  eraSight?: number
  eraSource?: number
  // Read compatibility for pre-2.6 worlds. These fields never grant an action.
  command?: Directive
  manual?: boolean
  leader?: number
  orderedTurn?: number
  skipTurn?: number
  engagement?: 'auto' | 'return'
  recoveredRound?: number
  protectedByTower?: boolean
  airShield?: boolean
  sam?: true
  raid?: number
  id: number
  at: number
  p: number
  kind: Kind
  hp: number
  moved: boolean
  used: boolean
}
export type Pact = { from: number; to: number; until: number }
export type Note = {
  personal?: boolean
  turn: number
  round: number
  p: number
  msg: string
  at?: number
  audience?: number[]
}
export type Clash = {
  seq: number
  from: number
  to: number
  attacker: Kind
  defender: Kind
  hit: number
  back: number
  guard: boolean
  owner: number
  target: number
  unit: number
  other: number
  audience?: number[]
}
export type Game = {
  // Local preview saves lack this marker until a player opts in.
  artilleryFrom?: number
  // A saved turn keeps the same opponent policy, including its pending actions.
  campaignRivals?: true
  disasters?: Disaster[]
  clashes?: Clash[]
  news?: Dispatch[]
  interventions?: number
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
  | { type: 'eraDirection'; turn: number; pref: Direction }
  | { type: 'found'; turn: number; id: number; at: number }
  | { type: 'sam'; turn: number; id: number; at: number }
  | { type: 'doctrine'; turn: number; style: Doctrine }
  | { type:'survey'; sector:number; turn:number }
  | import('./campaignOrders.ts').Approval
  | { type: 'standDown'; id: number; turn: number; skip: boolean }
  | { type: 'field'; at: number }
  | { type: 'clearField'; at: number; id: number }
  | { type: 'move' | 'attack'; id: number; at: number }
  | { type: 'train'; at: number; kind: Kind }
  | { type: 'build'; at: number; city?: number }
  | { type: 'factory' | 'housing'; at: number }
  | { type: 'recover'; at: number; patient?: number }
  | { type: 'district'; at: number; district: District }
  | { type: 'construct'; at: number; work: Work }
  | { type: 'wall'; at: number }
  | { type: 'promote' | 'dispatch' | 'retire'; id: number }
  | GroupAction
  | { type: 'disband'; id: number; members: number[] }
  | { type: 'command'; id: number; directive: Directive }
  | { type: 'assign'; id: number; leader: number | null; manual?: boolean }
  | { type: 'muster' }
  | { type: 'enqueue'; at: number; order: Project; repeat?: boolean }
  | { type: 'queue'; at: number; op: 'pause' | 'resume' | 'drop' | 'up' | 'stop' | 'clear'; index?: number }
  | { type: 'upgrade'; at: number; bonus: 'industry' | 'watch' }
  | { type: 'research'; tech: Tech }
  | { type: 'peace' | 'cancel' | 'gift'; to: number }
  | { type: 'end' | 'resign' }
export const dist = (a: Pick<Cell, 'q' | 'r'>, b: Pick<Cell, 'q' | 'r'>) =>
  Math.max(Math.abs(a.q - b.q), Math.abs(a.r - b.r))
// Ownership and levels stay live through tile references. Founding a city
// invalidates the index before calculating any sight, production or score.
type Places = {
  towns: Cell[]
  lights: Cell[]
  sites: Cell[]
  goals: Cell[]
  districts: Cell[]
  works: Cell[]
  charted: Cell[]
  observable: Uint8Array
}
const places = new WeakMap<Cell[], Places>()
export function landmarks(g: Game) {
  let result = places.get(g.cells)
  if (!result) {
    const towns: Cell[] = [],
      lights: Cell[] = [],
      sites: Cell[] = [],
      goals: Cell[] = []
    const districts: Cell[] = [],
      works: Cell[] = [],
      charted: Cell[] = [],
      observable = new Uint8Array(g.cells.length)
    for (const c of g.cells) {
      if (c.district || c.work === 'fob') districts.push(c)
      if (c.work) works.push(c)
      if (c.city || c.quarter || c.built !== undefined || c.field !== undefined) {
        charted.push(c)
        observable[c.id] = 1
      }
      if (c.city) towns.push(c)
      if (c.beacon) lights.push(c)
      if (c.city || c.beacon) sites.push(c)
      if (c.city || c.beacon || c.chest) goals.push(c)
    }
    if (g.settings.minefields) for (const p of g.players) for (const known of Object.values(p.chart ?? {}))
      if (known.field !== undefined && !observable[known.id] && g.cells[known.id]) {
        charted.push(g.cells[known.id])
        observable[known.id] = 1
      }
    result = { towns, lights, sites, goals, districts, works, charted, observable }
    places.set(g.cells, result)
  }
  return result
}
// Saves rebuild the index in map order. Keep the same tie-break during play,
// especially when several forward bases compete for the last recruit.
function recordProject(list: Cell[], c: Cell) {
  let lo = 0, hi = list.length
  while (lo < hi) {
    const mid = (lo + hi) >>> 1
    if (list[mid].id < c.id) lo = mid + 1
    else hi = mid
  }
  if (list[lo]?.id !== c.id) list.splice(lo, 0, c)
}
function registerProject(g: Game, c: Cell) {
  const index = places.get(g.cells)
  if (!index) return
  if (!index.observable[c.id]) {
    index.observable[c.id] = 1
    index.charted.push(c)
  }
  if (c.work) recordProject(index.works, c)
  if (c.district || c.work === 'fob') recordProject(index.districts, c)
}
export const cities = (g: Game, p: number) => landmarks(g).towns.filter((c) => c.owner === p)
const populationSteps = [0, 2, 5, 8, 12, 17] as const
export const level = (c: Cell) => {
  const pop = c.city!.pop
  for (let i = populationSteps.length - 1; i > 0; i--) if (pop >= populationSteps[i]) return i + 1
  return 1
}
export const growingCities = (g: Game) => !!g.settings.strongholds && hasRoster(g.settings) && hasWorks(g)
export const populationLimit = (g: Game) => growingCities(g) ? populationSteps[populationSteps.length - 1] : 5
export const populationGoal = (g: Game, c: Cell) => Math.min(populationLimit(g), populationSteps[level(c)] ?? populationLimit(g))
export const populationFloor = (c: Cell) => populationSteps[level(c) - 1]
export const has = (g: Game, p: number, t: string) => !t || !!g.players[p]?.tech.includes(t as Tech)
export const maxHp = (g: Game, u: Unit) => troops[u.kind].hp + (has(g, u.p, 'drill') ? 2 : 0)
export const capacity = (g: Game, p: number) => (fullStart(g.settings) ? 9 : 2) + cities(g, p).reduce((s, c) => s + level(c), 0) + 2 * workCount(g, p, 'barracks')
export const army = (g: Game, p: number) => g.units.filter((u) => u.p === p)
export const beacons = (g: Game, p: number) => landmarks(g).lights.filter((c) => c.owner === p).length
export const yieldGold = (g: Game, c: Cell) =>
  (c.city!.capital !== null ? 2 : 0) +
  level(c) +
  (c.city!.industry ? 1 : 0) +
  (c.city!.factory ? 1 : 0) +
  (has(g, c.owner!, 'trade') ? 1 : 0) +
  marketIncome(g, c) + workIncome(g, c)
export const income = (g: Game, p: number) => cities(g, p).reduce((s, c) => s + yieldGold(g, c), 0)
export const hasWorks = (g: Game) => g.settings.era === 'works' || g.settings.era === 'ready'
export const modern = (g: Game) => !!g.settings.era && g.settings.era !== 'classic'
export const needsFactory = (k: Kind) => k === 'artillery' || k === 'plane' || k === 'battleship' || (special(k) && k!=='engineer')
export function canField(g: Game, k: Kind) {
  if (special(k)) return !!hasRoster(g.settings) && !!g.settings.strongholds && hasWorks(g)
  return !vehicles.includes(k) || (needsFactory(k) ? hasWorks(g) : modern(g))
}
const waterAreas = new WeakMap<Cell[], Uint16Array>()
export function seaArea(g: Game, start: Cell) {
  if (start.terrain !== 'sea') return 0
  let sizes = waterAreas.get(g.cells)
  if (!sizes) {
    sizes = new Uint16Array(g.cells.length)
    waterAreas.set(g.cells, sizes)
  }
  if (sizes[start.id]) return sizes[start.id]
  const known = new Set<Cell>([start])
  for (const cell of known) for (const b of around(g, cell)) if (b.terrain === 'sea') known.add(b)
  for (const b of known) sizes[b.id] = known.size
  return known.size
}
function berths(g: Game, c: Cell) {
  const best: Cell[] = []
  let width = 1
  for (const site of around(g, c)) {
    if (site.terrain !== 'sea' || on(g, site.id)) continue
    const size = seaArea(g, site)
    if (size > width) {
      width = size
      best.length = 0
    }
    if (size === width && width > 1) best.push(site)
  }
  return best
}
export function berth(g: Game, c: Cell): Cell | undefined {
  return berths(g, c)[0]
}
export function traversable(k: Kind, b: Cell) {
  if (hull(k)) return b.terrain === 'sea'
  if (landVehicle(k)) return b.terrain !== 'sea'
  return true
}
export const currentArtillery = (g: Game) => g.artilleryFrom !== undefined && g.round >= g.artilleryFrom
export const basePower = (g: Game, k: Kind) =>
  k === 'artillery' && !currentArtillery(g) ? 4 : troops[k].power
export const trainCost = (g: Game, p: number, k: Kind) =>
  (k === 'artillery' && !currentArtillery(g) ? 8 : troops[k].cost) - (has(g, p, 'guilds') ? 1 : 0)
export const price = (g: Game, p: number, t: Tech) => Math.max(2, studies[t][1] + Math.max(0, cities(g, p).length - 1) - workCount(g, p, 'library'))
export const researchDiscount = (g: Game, p: number, t: Tech) =>
  Math.max(2, studies[t][1] + Math.max(0, cities(g, p).length - 1)) - price(g, p, t)
function cityPoints(c: Cell) {
  return 10 + 4 * c.city!.pop + (c.city!.capital !== null ? 8 : 0)
}
function totalPoints(player: Player, towns: number, units: number, lights: number) {
  return towns + player.tech.length * 5 + units * 2 + lights * 5 + player.light
}
export const score = (g: Game, p: number) => totalPoints(g.players[p],
  cities(g, p).reduce((sum, c) => sum + cityPoints(c), 0), army(g, p).length, beacons(g, p))

// A projection needs every total. Tally each piece and site once, without
// retaining mutable game data between revisions or counting wandering crews.
export function publicTotals(g: Game) {
  const index = landmarks(g)
  const counts = g.players.map(() => 0)
  const towns = counts.slice(), units = counts.slice(), lights = counts.slice()
  for (const c of index.towns) if (c.owner !== null && g.players[c.owner]) {
    counts[c.owner]++
    towns[c.owner] += cityPoints(c)
  }
  for (const c of index.lights) if (c.owner !== null && g.players[c.owner]) lights[c.owner]++
  for (const u of g.units) if (u.p >= 0 && g.players[u.p]) units[u.p]++
  return { counts, scores: g.players.map(p => totalPoints(p, towns[p.id], units[p.id], lights[p.id])) }
}
export const on = (g: Game, at: number) => g.units.find((u) => u.at === at)
export const pact = (g: Game, p: number, to: number) =>
  g.pacts.find((t) => (t.from === p && t.to === to) || (t.from === to && t.to === p))
export const peace = (g: Game, p: number, to: number) => !!pact(g, p, to)?.until
export function territory(g: Game, c: Cell) {
  if (c.jurisdiction !== undefined) return c.jurisdiction === null ? undefined : g.cells[c.jurisdiction]
  if (c.built !== undefined) return g.cells[c.built]
  if (c.city || c.beacon) return undefined
  for (let d = 1; d <= 2; d++) {
    let first: Cell | undefined
    for (const id of disk(g, c, d, true)) {
      const b = g.cells[id]
      if (!b.city || b.owner === null || (d === 2 && level(b) < 2)) continue
      if (b.city.capital !== null) return b
      first ??= b
    }
    if (first) return first
  }
  return undefined
}
export const harvestCost = (g: Game, c: Cell, city: Cell) =>
  resources[c.resource!][1] - (city.city!.pop === 0 && has(g, city.owner!, 'farms') ? 1 : 0)
export function districtChoice(g: Game, city: Cell, kind: District) {
  const existing = nearby(g, city).filter((c) => c.built === city.id && c.district)
  return (
    !existing.some((c) => c.district === kind) &&
    (existing.length === 0 || (level(city) >= 3 && has(g, city.owner!, 'planning')))
  )
}
export function freeSite(g: Game, c: Cell, p: number) {
  const occupant = on(g, c.id)
  return (
    !c.city &&
    !c.beacon &&
    !c.chest &&
    c.built === undefined &&
    (!fieldsEnabled(g) || c.field === undefined) &&
    (!occupant || occupant.p === p) &&
    territory(g, c)?.owner === p
  )
}
export const fieldCost = 4
const fieldsEnabled = (g: Game) => g.settings.minefields === true && !!g.settings.strongholds && modern(g)
function activeField(g: Game, c: Cell) {
  if (!fieldsEnabled(g) || c.field === undefined || c.fieldOwner === undefined ||
      !g.players[c.fieldOwner] || g.players[c.fieldOwner].out) return false
  const home = g.cells[c.field]
  // Projected visible tiles carry jurisdiction, but their sponsor can be outside
  // sight. The public owner stamp keeps movement independent of hidden cities.
  if (c.jurisdiction !== undefined || c.remembered) return true
  return !!home?.city && home.owner === c.fieldOwner
}
export function fieldSite(g: Game, c: Cell, p: number): Cell | undefined {
  if (!fieldsEnabled(g) || !c || !g.players[p] || !canSee(g, p, c) ||
      c.terrain === 'sea' || c.city || c.beacon || c.chest || c.built !== undefined ||
      c.work || c.district || c.field !== undefined || on(g, c.id) ||
      (c.owner !== null && c.owner !== p) || (c.control !== undefined && c.control !== p)) return
  const home = territory(g, c)
  if (!home?.city || home.owner !== p || home.city.securing ||
      (on(g, home.id) && on(g, home.id)!.p !== p) ||
      g.cells.some(tile => tile.field === home.id && activeField(g, tile))) return
  return home
}
export function fieldStops(g: Game, c: Cell, u: Unit): boolean {
  return activeField(g, c) && c.fieldOwner !== u.p && !peace(g, u.p, c.fieldOwner!) &&
    landVehicle(u.kind)
}
export function fieldClearers(g: Game, c: Cell, p: number): Unit[] {
  if (!c || !activeField(g, c) || !canSee(g, p, c) ||
      (c.fieldOwner !== p && peace(g, p, c.fieldOwner!))) return []
  const occupant = on(g, c.id)
  if (occupant && occupant.p !== p) return []
  return g.units.filter(u => u.p === p && !u.moved && !u.used && u.skipTurn !== g.turn &&
    takesLand(u.kind) && g.cells[u.at].terrain !== 'sea' &&
    dist(g.cells[u.at], c) <= 1)
}
function pruneFields(g: Game) {
  if (g.settings.minefields !== true) return
  for (const c of g.cells) if (c.field !== undefined && !activeField(g, c)) {
    delete c.field
    delete c.fieldOwner
    // Retain an observable entry so witnesses can replace an old field memory.
    registerProject(g, c)
  }
}
// Shared resources may grow another own city, but never bypass the tile's
// authoritative borders, discovery, occupation or two-ring reach.
export function growthCities(g: Game, c: Cell, p: number): Cell[] {
  if (!c?.resource || !freeSite(g, c, p) || !g.players[p]?.seen.includes(c.id)) return []
  const natural = territory(g, c)
  const eligible = nearby(g, c).filter(
    (b) =>
      b.city &&
      b.owner === p &&
      b.city.pop < 5 &&
      (dist(c, b) === 1 || (dist(c, b) === 2 && level(b) >= 2)),
  )
  return natural && eligible.includes(natural)
    ? [natural, ...eligible.filter((b) => b !== natural)]
    : eligible
}
// Strongholds purchases and queues share the same home-city readiness rule.
// Keep Frontiers' existing economy behavior for saved and new original-rule games.
export function cityProductionIssue(g: Game, c: Cell): string | undefined {
  if (!g.settings.strongholds) return
  if (c.city?.securing) return 'Secure this city first.'
  const occupant = on(g, c.id)
  if (occupant && occupant.p !== c.owner) return 'Clear the occupier before producing here.'
}
// Housing is the fallback for towns which cannot grow via any resource.
// Research-gated resources remain development options in the city panel.
export const housingCost = 3
export function canHouse(g: Game, c: Cell, p: number) {
  if (!c?.city || c.owner !== p || c.city.pop >= 5) return false
  return !nearby(g, c).some((tile) => growthCities(g, tile, p).some((city) => city.id === c.id))
}
// Each injured crew can receive city care once a round, even if it moves
// into a second city's reach. No action points or free rest are consumed.
export const recoveryCost = 4
export const recoveryHP = (g: Game, u: Unit) => Math.min(2, maxHp(g, u) - u.hp)
export function recoveryTargets(g: Game, c: Cell, p: number, patient?: number) {
  if (!c?.city || c.owner !== p || c.city.securing) return []
  return g.units.filter(
    (u) => u.p === p && (patient === undefined || u.id === patient) &&
      u.recoveredRound !== g.round && dist(c, g.cells[u.at]) <= 1 && recoveryHP(g, u) > 0,
  )
}
export function marketValue(g: Game, c: Cell, city: Cell) {
  return 1 + Math.min(2, around(g, c).filter((b) => b.built === city.id && !b.district && !b.work).length)
}
export function marketIncome(g: Game, city: Cell) {
  const site = nearby(g, city).find((c) => c.district === 'market' && c.built === city.id)
  if (!site || city.owner === null) return 0
  const closed = g.units.some(
    (u) =>
      u.p !== city.owner &&
      u.p >= 0 &&
      !peace(g, u.p, city.owner!) &&
      (u.at === site.id || (has(g, u.p, 'blockade') && dist(g.cells[u.at], site) === 1)),
  )
  return closed ? 0 : marketValue(g, site, city)
}
export function sheltered(g: Game, c: Cell, p: number) {
  for (const i of disk(g, c, 1)) {
    const t = g.cells[i]
    if (t.district === 'tower' && g.cells[t.built!]?.owner === p) return true
  }
  return false
}
export const travel = (g: Game, c: Cell, p: number) =>
  (!c.quarter && (c.terrain === 'wood' || c.terrain === 'hill') && !has(g, p, 'trails')) ||
  (c.deep && !has(g, p, 'sailing'))
    ? 2
    : 1
// All maps of a given radius use the same isometric draw order. Only the
// coordinate lookup and lists of numeric offsets are shared between games.
type Layout = { index: Int16Array; disks: number[][][]; rings: number[][][] }
const byRadius = new Map<number, Layout>()
function geometry(g: Game) {
  let layout = byRadius.get(g.radius)
  if (!layout) {
    const w = g.radius * 2 + 1,
      index = new Int16Array(w * w)
    for (const c of g.cells) index[(c.r + g.radius) * w + c.q + g.radius] = c.id
    layout = { index, disks: [], rings: [] }
    byRadius.set(g.radius, layout)
  }
  return layout
}
// Used by the planner only. A row contains integer movement distances, no map data.
const distances = new Map<number, Uint8Array[]>()
export function distanceRow(g: Game, c: Cell) {
  let rows = distances.get(g.radius)
  if (!rows) distances.set(g.radius, (rows = []))
  let row = rows[c.id]
  if (!row) {
    row = rows[c.id] = new Uint8Array(g.cells.length)
    for (const b of g.cells) row[b.id] = dist(c, b)
  }
  return row
}
export function atCoordinate(g: Game, q: number, r: number) {
  const n = g.radius
  if (Math.abs(q) > n || Math.abs(r) > n) return undefined
  return g.cells[geometry(g).index[(r + n) * (2 * n + 1) + q + n]]
}
function disk(g: Game, c: Cell, d: number, edge = false): number[] {
  const layout = geometry(g)
  const cache = ((edge ? layout.rings : layout.disks)[d] ??= [])
  if (cache[c.id]) return cache[c.id]
  const n = g.radius,
    w = n * 2 + 1
  const minX = Math.max(-n, c.q - d),
    maxX = Math.min(n, c.q + d)
  const minY = Math.max(-n, c.r - d),
    maxY = Math.min(n, c.r + d)
  const ids: number[] = []
  // Diagonals preserve the original neighbor ordering and seeded tie breaks.
  for (let h = minX + minY; h <= maxX + maxY; h++) {
    const left = Math.max(minX, h - maxY),
      right = Math.min(maxX, h - minY)
    for (let q = left; q <= right; q++) {
      const r = h - q
      if (!edge || Math.abs(c.q - q) === d || Math.abs(c.r - r) === d)
        ids.push(layout.index[(r + n) * w + q + n])
    }
  }
  cache[c.id] = ids
  return ids
}
const neighbors = new WeakMap<Cell[], Cell[][][]>()
function ring(g: Game, c: Cell, d: number): Cell[] {
  let rings = neighbors.get(g.cells)
  if (!rings) neighbors.set(g.cells, (rings = []))
  const table = (rings[d] ??= [])
  return (table[c.id] ??= disk(g, c, d, true).map((i) => g.cells[i]))
}
export const around = (g: Game, c: Cell) => ring(g, c, 1)
// Shared numeric neighbors, independent of a player's chart or a transient planning copy.
// Read-only map geometry for comparing prospective views. This does
// not reveal tile contents or change the player's saved chart.
export const withinRadius = (g: Game, c: Cell, radius: number): readonly number[] => disk(g, c, radius)
export const adjacentIds = (g: Game, c: Cell): readonly number[] => disk(g, c, 1, true)
const localAreas = new WeakMap<Cell[], Cell[][]>()
export function nearby(g: Game, c: Cell) {
  let areas = localAreas.get(g.cells)
  if (!areas) localAreas.set(g.cells, (areas = []))
  return (areas[c.id] ??= disk(g, c, 2).map((id) => g.cells[id]))
}
function visitSight(g: Game, p: number, reveal: (c: Cell, radius: number) => void) {
  const districts = landmarks(g).districts
  for (const u of g.units) if (u.p === p) reveal(g.cells[u.at], eyes(u,stride(g,u)))
  for (const c of landmarks(g).sites) if (c.owner === p) reveal(c, c.city?.watch ? 4 : c.city ? 2 : 1)
  for (const c of districts)
    if ((c.district || c.work === 'fob') && g.cells[c.built!]?.owner === p) reveal(c, c.district === 'tower' ? 3 : 1)
}
// Set iteration is part of discovery order and the wire format. For callers
// that only ask about membership, combine immutable footprints into a fresh
// mask instead. A union of several seats is only for shared playback timing.
export function sightMask(g: Game, ...seats: number[]) {
  const area = new Uint32Array(Math.ceil(g.cells.length / 32))
  for (const p of seats) {
    const plus = has(g, p, 'trails') ? 1 : 0
    visitSight(g, p, (c, r) => cover(area, footprint(g, c, r + plus)))
  }
  return { has: (id: number) => covered(area, id) }
}
function orderedSight(g: Game, p: number) {
  const mask = new Uint8Array(g.cells.length)
  const vision: number[] = []
  const plus = has(g, p, 'trails') ? 1 : 0
  function reveal(c: Cell, r: number) {
    for (const id of disk(g, c, r + plus))
      if (!mask[id]) {
        mask[id] = 1
        vision.push(id)
      }
  }
  visitSight(g, p, reveal)
  return vision
}
export function sight(g: Game, p: number) {
  return new Set(orderedSight(g, p))
}
// Return tile numbers only. This is a separate overlay, never a sight source,
// a chart entry, a selectable unit, or an input to the route or combat rules.
export function scoutContacts(g: Game, p: number, visible: ReadonlySet<number>): number[] {
  if (!g.settings.strongholds || !hasContacts(g.settings) || g.winner !== null ||
      g.settings.sandbox?.watch || !g.players[p] || g.players[p].out) return []
  const band = new Set<number>()
  if (hasRoster(g.settings)) {
    const snapshot=g.players[p].survey
    const marks=new Set(snapshot?.turn===g.turn && p===g.active ? snapshot.echoes.filter(at=>!visible.has(at)) : [])
    for (const city of landmarks(g).towns) if (city.owner===p && city.city?.watch)
      for (const at of disk(g,city,5)) if (!visible.has(at)) band.add(at)
    for (const u of g.units) if(u.p===p && u.kind==='drone')
      for (const at of disk(g,g.cells[u.at],5)) if(!visible.has(at)) band.add(at)
    for(const u of g.units) if(u.p>=0 && u.p!==p && band.has(u.at)) marks.add(u.at)
    return Array.from(marks).sort((a,b)=>a-b)
  }
  if (g.settings.trial?.airCover) {
    for (const city of landmarks(g).towns) if (city.owner===p && city.city?.watch)
      for (const at of disk(g,city,5)) if (!visible.has(at)) band.add(at)
    return g.units.filter(u=>u.p>=0 && u.p!==p && band.has(u.at)).map(u=>u.at).sort((a,b)=>a-b)
  }
  const extra = has(g, p, 'trails') ? 2 : 1
  for (const u of g.units) if (u.p === p && u.kind === 'scout') {
    const far = eyes(u,stride(g,u)) + extra
    for (const at of disk(g, g.cells[u.at], far))
      if (!visible.has(at)) band.add(at)
  }
  return g.units.filter(u => u.p >= 0 && u.p !== p && band.has(u.at)).map(u => u.at).sort((a,b) => a - b)
}
// Compact precomputed footprints let us combine up to 32 map tiles at a time.
// They are indexed by the constant geometry lists, never by a mutable game.
type Footprint = { words: Uint16Array; bits: Uint32Array }
const footprints = new WeakMap<number[], Footprint>()
function footprint(g: Game, c: Cell, r: number) {
  const ids = disk(g, c, r)
  let mask = footprints.get(ids)
  if (!mask) {
    // Sight disks occupy few words even on Vast maps. Keep only those words;
    // the footprint is immutable geometry and contains no player information.
    const values = new Map<number, number>()
    for (const id of ids) {
      const word = id >>> 5
      values.set(word, (values.get(word) ?? 0) | (1 << (id & 31)))
    }
    mask = { words: Uint16Array.from(values.keys()), bits: Uint32Array.from(values.values()) }
    footprints.set(ids, mask)
  }
  return mask
}
function cover(area: Uint32Array, mask: Footprint) {
  for (let i = 0; i < mask.words.length; i++) area[mask.words[i]] |= mask.bits[i]
}
const covered = (area: Uint32Array, id: number) => !!(area[id >>> 5] & (1 << (id & 31)))
// The planner checks visibility many times, without needing discovery order.
export function tacticalSight(g: Game, p: number) {
  const plus = has(g, p, 'trails') ? 1 : 0
  const fixed = new Uint32Array(Math.ceil(g.cells.length / 32))
  const area = new Uint32Array(fixed.length)
  const sites = landmarks(g)
  for (const c of sites.towns)
    if (c.owner === p) cover(fixed, footprint(g, c, (c.city?.watch ? 4 : 2) + plus))
  for (const c of sites.districts)
    if (g.cells[c.built!]?.owner === p) cover(fixed, footprint(g, c, (c.district === 'tower' ? 3 : 1) + plus))
  const mask = { has: (id: number) => covered(area, id) }
  // These crews act in stable order. Vision from each as-yet-unmoved crew
  // is identical until its own move, since attacks cannot displace allies.
  const crew = army(g, p)
  const suffix = new Uint32Array(crew.length * area.length)
  for (let i = crew.length - 1; i >= 0; i--) {
    const u = crew[i]
    cover(area, footprint(g, g.cells[u.at], eyes(u,stride(g,u)) + plus))
    suffix.set(area, i * area.length)
  }
  let visited = 0
  return (current: Unit) => {
    while (visited < crew.length && crew[visited] !== current) {
      const u = crew[visited++]
      if (u.hp > 0) cover(fixed, footprint(g, g.cells[u.at], eyes(u,stride(g,u)) + plus))
    }
    const offset = visited * area.length
    for (let i = 0; i < area.length; i++) area[i] = fixed[i] | suffix[offset + i]
    for (const c of sites.lights) if (c.owner === p) cover(area, footprint(g, c, 1 + plus))
    return mask
  }
}
export function canSee(g: Game, p: number, target: Cell, projected?: Unit) {
  const plus = has(g, p, 'trails') ? 1 : 0
  for (const member of g.units) {
    if (member.p !== p) continue
    // A forecast moves one observer. Its old tile no longer supplies sight.
    const u = projected?.id === member.id ? projected : member
    if (dist(g.cells[u.at], target) <= eyes(u,stride(g,u)) + plus) return true
  }
  const index = landmarks(g)
  for (const c of index.sites)
    if (c.owner === p && dist(c, target) <= (c.city?.watch ? 4 : c.city ? 2 : 1) + plus) return true
  for (const c of index.districts)
    if (g.cells[c.built!]?.owner === p && dist(c, target) <= (c.district === 'tower' ? 3 : 1) + plus)
      return true
  return false
}
// Maps are append-only for each player's discoveries. The weak cache is local
// to that exact saved array, and is rebuilt after a database or UI round trip.
const marked = new WeakMap<number[], { n: number; known: Uint32Array }>()
function discoveries(g: Game, p: Player) {
  let memory = marked.get(p.seen)
  if (!memory || memory.n !== p.seen.length) {
    const known = new Uint32Array(Math.ceil(g.cells.length / 32))
    for (const i of p.seen) known[i >>> 5] |= 1 << (i & 31)
    memory = { n: p.seen.length, known }
    marked.set(p.seen, memory)
  }
  return memory
}
export function discoveryMap(g: Game, p: Player) {
  const known = discoveries(g, p).known
  return { has: (id: number) => covered(known, id) }
}
function rememberTile(p: Player, c: Cell) {
  const chart = (p.chart ??= {})
  const old = chart[c.id]
  if (c.city) {
    if (
      !old?.city ||
      old.city.wall !== c.city.wall ||
      old.city.factory !== c.city.factory ||
      old.owner !== c.owner ||
      old.city.pop !== c.city.pop ||
      old.city.industry !== c.city.industry ||
      old.city.watch !== c.city.watch
    )
      chart[c.id] = { ...c, city: { ...c.city, trained: false, securing: undefined } }
  } else if (c.field !== undefined || old?.field !== undefined || old?.quarter !== c.quarter || (c.built !== undefined && !old))
    chart[c.id] = { ...c }
}
function observe(g: Game, p: Player, ids: number[]) {
  const memory = discoveries(g, p)
  const known = memory.known,
    observable = landmarks(g).observable
  for (const i of ids) {
    const word = i >>> 5,
      flag = 1 << (i & 31)
    if (!(known[word] & flag)) {
      known[word] |= flag
      p.seen.push(i)
    }
    if (observable[i]) rememberTile(p, g.cells[i])
  }
  memory.n = p.seen.length
}
export function refreshWorld(g: Game) {
  pruneFields(g)
  places.delete(g.cells)
  explore(g)
}
function explore(g: Game, mover?: number) {
  const { districts, charted: changed } = landmarks(g)
  // Preserve discovery order while grouping sources once on a full refresh.
  // This avoids walking every army once per player on large maps.
  const groups = mover === undefined && g.players.length > 8 ? g.players.map(() => [] as number[]) : undefined
  if (groups) {
    for (const u of g.units) if (u.p >= 0) groups[u.p].push(u.at, eyes(u,stride(g,u)))
    for (const c of landmarks(g).sites)
      if (c.owner !== null) groups[c.owner].push(c.id, c.city?.watch ? 4 : c.city ? 2 : 1)
    for (const c of districts) {
      const owner = g.cells[c.built!]?.owner
      if (owner != null) groups[owner].push(c.id, c.district === 'tower' ? 3 : 1)
    }
  }
  const area = new Uint32Array(Math.ceil(g.cells.length / 32))
  for (const p of g.players)
    if (!p.out && (mover === undefined || p.id === mover || p.id === g.active || !p.chart)) {
      area.fill(0)
      p.chart ??= {}
      const memory = discoveries(g, p)
      const known = memory.known
      const plus = has(g, p.id, 'trails') ? 1 : 0
      function add(c: Cell, r: number) {
        const mask = footprint(g, c, r + plus)
        let fresh = false
        for (let i = 0; i < mask.words.length; i++) {
          const word = mask.words[i], bits = mask.bits[i]
          if (bits & ~known[word]) fresh = true
          area[word] |= bits
        }
        if (fresh)
          for (const id of disk(g, c, r + plus)) {
            const word = id >>> 5,
              flag = 1 << (id & 31)
            if (!(known[word] & flag)) {
              known[word] |= flag
              p.seen.push(id)
            }
          }
      }
      if (groups) {
        const src = groups[p.id]
        for (let i = 0; i < src.length; i += 2) add(g.cells[src[i]], src[i + 1])
      } else {
        for (const u of g.units) if (u.p === p.id) add(g.cells[u.at], eyes(u,stride(g,u)))
        for (const c of landmarks(g).sites) if (c.owner === p.id) add(c, c.city?.watch ? 4 : c.city ? 2 : 1)
        for (const c of districts)
          if (g.cells[c.built!]?.owner === p.id) add(c, c.district === 'tower' ? 3 : 1)
      }
      for (const c of changed) if (covered(area, c.id)) rememberTile(p, c)
      memory.n = p.seen.length
    }
}
// An ordinary move adds vision only around the arriving crew. Opponents cannot
// learn about a project unless they witnessed it. Turn boundaries reconcile all houses.
function recordAction(g: Game, p: number, a: Action, reconcileAll = true) {
  const me = g.players[p]
  const plus = has(g, p, 'trails') ? 1 : 0
  switch (a.type) {
    case 'move':
    case 'train':
    case 'attack': {
      const crew = a.type === 'train' && hull(a.kind) ? g.units.at(-1) : on(g, a.at)
      if (crew && crew.p === p) observe(g, me, disk(g, g.cells[crew.at], eyes(crew,stride(g,crew)) + plus))
      return
    }
    case 'research':
      if (a.tech === 'sailing' || a.tech === 'trails') observe(g, me, orderedSight(g, p))
      return
    case 'field':
    case 'clearField':
    case 'wall':
    case 'construct':
    case 'housing':
    case 'factory':
    case 'build':
    case 'district':
    case 'upgrade': {
      const site = g.cells[a.at]
      if (a.type === 'construct' && a.work === 'fob') observe(g, me, disk(g, site, 1 + plus))
      if (a.type === 'district') observe(g, me, disk(g, site, (site.district === 'tower' ? 3 : 1) + plus))
      if (a.type === 'upgrade' && a.bonus === 'watch') observe(g, me, disk(g, site, 4 + plus))
      const affected = a.type === 'build' || (a.type === 'construct' && a.work === 'mill') ? [site, g.cells[site.built!]] : [site]
      for (const tile of affected) {
        for (const id of witnesses(g, p, tile.id))
          if (!g.players[id].out) observe(g, g.players[id], [tile.id])
      }
      return
    }
    case 'found':
      explore(g)
      return
    case 'end':
    case 'resign':
      // Projects are recorded for their witnesses as they happen. Without a transfer
      // of ownership or world event only the departing and arriving seats can
      // gain static vision. Reconcile everyone at boundaries that change the map.
      explore(g, reconcileAll ? undefined : p)
      return
  }
}
export function charted(
  g: Game,
  p: number,
  c: Cell,
  visible: Pick<Set<number>, 'has'>,
  seen: Pick<Set<number>, 'has'>,
): Cell {
  if (c.beacon || visible.has(c.id)) return c
  const { id, q, r } = c
  if (!seen.has(id)) return { id, q, r, terrain: 'sea', owner: null }
  const known = g.players[p].chart?.[id]
  // Older charts can show a settlement that has already left this house.
  if (known) return { ...known, owner: known.owner === p ? null : known.owner, remembered: true }
  return {
    id,
    q,
    r,
    terrain: c.terrain,
    deep: c.deep,
    resource: c.resource,
    owner: null,
    ...(g.settings.atlas
      ? { scar: c.scar, height: c.height, depth: c.depth, coast: c.coast, biome: c.biome }
      : {}),
  }
}
export function shortOpening(g: Game) {
  return g.settings.trial?.shortOpening === true && g.settings.strongholds && g.settings.mode !== 'beacon' &&
    g.players.length === 2 && g.turn === 1 && g.round === 1
}
export function stride(g: Game, u: Unit) {
  if (shortOpening(g) && u.p === g.active && u.kind === 'scout') return 1
  return (u.eraMove ?? 0) + troops[u.kind].move + (g.cells[u.at].terrain === 'sea' && has(g, u.p, 'sailing') ? 1 : 0)
}
// A one-move crew can always enter an adjacent traversable tile. Share this
// exception with division routing so its preview matches manual movement.
export function movementCost(g: Game, u: Unit, c: Cell, speed = stride(g, u)) {
  return speed === 1 || wing(u.kind) ? 1 : travel(g, c, u.p)
}
// This scratch space lives only for the synchronous path search. The public
// result takes a copy, while the synchronous planner consumes the buffer in place.
type Search = { remaining: Int8Array; ids: number[]; stack: number[] }
const searches = new WeakMap<Cell[], Search>()
function pathSearch(g: Game, u: Unit, target?: number, chart?: ReadonlySet<number>) {
  let bufs = searches.get(g.cells)
  if (!bufs) searches.set(g.cells, (bufs = { remaining: new Int8Array(g.cells.length), ids: [], stack: [] }))
  const { remaining, ids, stack } = bufs
  ids.length = stack.length = 0
  remaining.fill(-1)
  if (u.moved || u.used || u.p < 0 || u.skipTurn === g.turn) return bufs
  // 127 marks occupied cells. No playable unit can have this much movement.
  for (const v of g.units) remaining[v.at] = 127
  const speed = stride(g, u)
  // A fast piece can outrun its own sight. Resolve every step against
  // the same visible tiles as the player, including intermediate steps.
  const visible = speed > eyes(u, speed) + Number(has(g,u.p,'trails')) ? sightMask(g,u.p) : undefined
  const pacts = g.pacts.length > 0
  const paths = (geometry(g).rings[1] ??= [])
  stack.push(u.at, speed)
  while (stack.length) {
    const left = stack.pop()!,
      at = stack.pop()!
    const edges = paths[at] ?? disk(g, g.cells[at], 1, true)
    for (const id of edges) {
      const old = remaining[id]
      if (old >= left - 1 || (visible && !visible.has(id)) || (chart && !chart.has(id))) continue
      const b = g.cells[id]
      if (!traversable(u.kind, b)) continue
      if (skipsSites(u.kind) && (b.city || b.beacon)) continue
      if (pacts && b.owner !== null && peace(g, u.p, b.owner)) continue
      const cost = movementCost(g, u, b, speed)
      const rem = fieldStops(g, b, u) ? (left >= cost ? 0 : -1) : left - cost
      if (rem <= old) continue
      if (old < 0) ids.push(b.id)
      remaining[b.id] = rem
      if (b.id === target) return bufs
      if (rem && (!(b.city || b.beacon) || b.owner === u.p)) stack.push(b.id, rem)
    }
  }
  return bufs
}
export function moves(g: Game, u: Unit) {
  const { ids, remaining } = pathSearch(g, u),
    result = new Map<number, number>()
  for (const id of ids) result.set(id, remaining[id])
  return result
}
// Plan in the same order as interactive play, with standing still last.
// Do not retain the scratch array across another search or a game command.
export function moveOptions(g: Game, u: Unit): readonly number[] {
  const ids = pathSearch(g, u).ids
  ids.push(u.at)
  return ids
}
// Shared vision extends deliberate orders only. A combat response retains
// the ordinary range, so a preview never needs the opposing house's chart.
export const replyRange = (g: Game, u: Unit) =>
  supportOnly(u.kind) ? 0 : shared(u.kind) ? (hull(u.kind) ? 2 : 1) :
  Math.max(troops[u.kind].range, g.cells[u.at].terrain === 'sea' && has(g, u.p, 'fleet') ? 2 : 1)
export const samCost = 4
export const samRange = 6
export const samBonus = 2
export const samAgainst = (u: Unit, v: Unit) => u.kind === 'skyguard' && u.sam === true && wing(v.kind)
export function samIssue(g: Game, p: number, u: Unit) {
  if (!hasRoster(g.settings) || u.p !== p || u.kind !== 'skyguard') return 'Choose your Skyguard.'
  if (u.sam) return 'This Skyguard already has SAM.'
  if (u.used || u.skipTurn === g.turn) return 'Choose a ready Skyguard.'
  if (g.players[p].gold < samCost) return 'Need ' + (samCost - g.players[p].gold) + ' more gold.'
}
// An upgraded piece keeps its ordinary reach for ground and sea, and for
// automatic replies. Only a deliberate order against visible aircraft extends it.
export const range = (g: Game, u: Unit, opponent?: Unit) =>
  opponent && samAgainst(u,opponent) ? samRange : shared(u.kind) ? troops[u.kind].range :
  g.settings.trial?.airCover && (u.kind === 'plane' || u.kind === 'battleship') ? 6 : replyRange(g,u)
export function airShield(g:Game, v:Unit) {
  return hasCoverRules(g) && v.p>=0 && (v.airShield ??
    g.units.some(u=>u.p===v.p && coverUnit(g,u.kind) && dist(g.cells[u.at],g.cells[v.at])<=1))
}
export function damage(g: Game, u: Unit, v: Unit) {
  if (supportOnly(u.kind)) return 0
  const c = g.cells[v.at]
  const defense =
    (wing(u.kind) && airShield(g,v)) ||
    (v.protectedByTower ?? sheltered(g, c, v.p)) ||
    c.terrain === 'wood' ||
    (c.city && c.owner === v.p && has(g, v.p, 'masonry')) ||
    (c.terrain === 'sea' && has(g, v.p, 'hulls'))
      ? 1
      : 0
  const power =
    basePower(g, u.kind) +
    (samAgainst(u,v) ? samBonus : 0) +
    (u.kind === 'breaker' && v.kind === 'tank' ? 4 : 0) +
    (g.cells[u.at].terrain === 'sea' && has(g, u.p, 'fleet') ? 1 : 0)
  return Math.max(1, Math.ceil(power * (0.5 + (u.hp / maxHp(g, u)) * 0.5)) - defense)
}
export function targets(g: Game, u: Unit) {
  if (supportOnly(u.kind) || u.used || u.p < 0 || u.skipTurn === g.turn || (u.moved && (still(u.kind)))) return []
  const base = range(g, u),
    source = g.cells[u.at]
  return g.units.filter(v => {
    if (v.p === u.p) return false
    const reach = u.sam ? range(g,u,v) : base
    return dist(source, g.cells[v.at]) <= reach &&
      (reach <= 3 || canSee(g, u.p, g.cells[v.at], u)) &&
      (!g.pacts.length || !peace(g, u.p, v.p))
  })
}
function witnesses(g: Game, p: number, at: number, also?: number) {
  const atCell = g.cells[at]
  if (g.players.length > 30) {
    // A single pass over vision sources handles seats above the 32-bit mask limit.
    const present = new Uint8Array(g.players.length)
    present[p] = 1
    if (also !== undefined && also >= 0) present[also] = 1
    const check = (id: number, d: number, r: number) => {
      if (id < 0 || present[id] || g.players[id].out) return
      if (d <= r || (d === r + 1 && has(g, id, 'trails'))) present[id] = 1
    }
    for (const u of g.units)
      if (u.p >= 0 && !present[u.p]) {
        const c = g.cells[u.at]
        if (Math.abs(c.q - atCell.q) > 7) continue
        const d = dist(c, atCell)
        if (d <= 7) check(u.p, d, eyes(u,stride(g,u)))
      }
    const places = landmarks(g)
    for (const c of places.sites)
      if (c.owner !== null && !present[c.owner] && Math.abs(c.q - atCell.q) <= 5)
        check(c.owner, dist(c, atCell), c.city?.watch ? 4 : c.city ? 2 : 1)
    for (const c of places.districts) {
      // In a local order preview a visible district can have an uncharted sponsor.
      const owner = g.cells[c.built!]?.owner
      if (owner != null && !present[owner]) check(owner, dist(c, atCell), c.district === 'tower' ? 3 : 1)
    }
    const ids: number[] = []
    for (let i = 0; i < present.length; i++) if (present[i]) ids.push(i)
    return ids
  }
  let present = 1 << p
  if (also !== undefined) present |= 1 << also
  const check = (id: number, distance: number, radius: number) => {
    if (distance <= radius || (distance === radius + 1 && has(g, id, 'trails'))) present |= 1 << id
  }
  for (const u of g.units)
    if (u.p >= 0 && !(present & (1 << u.p))) {
      const distance = dist(g.cells[u.at], atCell)
      // Even the widest view and Trails together reach at most seven tiles.
      if (distance <= 7) check(u.p, distance, eyes(u, stride(g, u)))
    }
  const index = landmarks(g)
  for (const c of index.sites)
    if (c.owner !== null && !(present & (1 << c.owner)))
      check(c.owner, dist(c, atCell), c.city?.watch ? 4 : c.city ? 2 : 1)
  for (const c of index.districts) {
    const owner = g.cells[c.built!]?.owner
    if (owner != null && !(present & (1 << owner)))
      check(owner, dist(c, atCell), c.district === 'tower' ? 3 : 1)
  }
  const ids: number[] = []
  for (const v of g.players) if (present & (1 << v.id)) ids.push(v.id)
  return ids
}
export function note(g: Game, p: number, msg: string, at?: number, also?: number) {
  if (
    g.settings.sandbox &&
    (msg.startsWith('claimed ') ||
      msg.startsWith('left ') ||
      msg.startsWith('lit ') ||
      msg.startsWith('won ') ||
      msg.startsWith('opened '))
  )
    bulletin(g, g.players[p].name + ' ' + msg, at, 'House', p)
  // Capture witnesses now, never grant retroactive sight to returning players.
  const publicEvent = at === undefined || g.cells[at].beacon
  const audience = publicEvent ? undefined : witnesses(g, p, at!, also)
  const personalLog = g.settings.sandbox && !g.settings.sandbox.watch && g.players.length > 8
  const personal = p === 0 || also === 0
  if (personalLog && !personal && !audience?.includes(0)) return
  g.log.unshift({ turn: g.turn, round: g.round, p, msg, at, audience, ...(personalLog ? { personal } : {}) })
  if (g.log.length > 70) {
    if (personalLog) {
      const index = g.log.findLastIndex((n) => !n.personal)
      g.log.splice(index >= 0 ? index : g.log.length - 1, 1)
    } else g.log.length = 70
  }
}
export function random(seed: number) {
  return () => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0
    return seed / 4294967296
  }
}
export function openingTech(settings: Settings, house: number): Tech[] {
  if (fullStart(settings)) {
    // Include all prerequisites, with room for economic research afterwards.
    return [...new Set<Tech>([houses[house].tech, 'sailing','hulls','fleet','trails','riding','lore',
      'tactics','drill','steel','farms','stores','planning','raiding'])]
  }
  if (settings.era === 'ready') return [...new Set<Tech>([houses[house].tech, 'sailing','tactics','drill','steel'])]
  return [houses[house].tech]
}

export function deployOpening(g: Game, p: number, home: Cell, formation?: Formation) {
  const ring = around(g,home)
  const shore = ring.filter(c=>c.terrain!=='sea').sort((a,b)=>Number(!!a.resource)-Number(!!b.resource))
  if (!fullStart(g.settings)) {
    addUnit(g,p,home,'scout',false)
    addUnit(g,p,shore[0],'engineer',false)
    return
  }
  if (!formation) throw new RuleError('Starting harbor unavailable.')
  const { gap, wings, dock } = formation
  dock.built = home.id
  dock.work = 'harbor'
  delete dock.resource
  // Leave the capital free for recruitment and the gap free for the truck
  // and all three aircraft, including on coasts surrounded by water.
  const truck = shore.find(c => c !== gap && dist(c,gap) === 1)!
  const land = shore.filter(c => c !== truck && c !== gap).slice(0,4)
  // The first wing position and the inner parking tile both touch the
  // open gap. Swap the truck and jet on the most crowded boards.
  const positions = formation.compact ? [...land,wings[0],truck,...wings.slice(1)] : [...land,truck,...wings]
  const roles: Kind[]=['scout','engineer','skyguard','railgun','recovery','jet','drone','awacs']
  roles.forEach((k,i) => addUnit(g,p,positions[i],k,false))
  addUnit(g,p,dock,'destroyer',false)
}

function settleAtlas(g: Game, rng: () => number) {
  const { settings, players } = g
  const { cells, starts, towns, lights, formations } = geography(
    g.radius,
    players.length,
    settings.terrain,
    settings.atlas!,
    g.seed,
    fullStart(settings),
  )
  g.cells = cells
  const ownerCount = starts.length
  const settle = (c: Cell, i: number, capital: number | null) => {
    c.city = {
      name: cityLabel(i, g.seed),
      pop: capital !== null ? 2 : 0,
      capital,
      trained: false,
      ...(capital !== null && settings.era === 'ready' ? { factory: true } : {}),
    }
    c.owner = capital
  }
  starts.forEach((c, i) => settle(c, i, i))
  towns.forEach((c, i) => settle(c, ownerCount + i, null))
  for (const c of lights) c.beacon = true
  const give = (c: Cell) => {
    c.resource = ({ grass: 'fruit', wood: 'timber', hill: 'ore', sea: 'fish' } as const)[c.terrain]
  }
  const distanceFromShore = (c: Cell) => c.depth ?? 0
  for (const c of cells) {
    if (c.city || c.beacon || c.deep) continue
    const chance =
      c.terrain === 'sea'
        ? distanceFromShore(c) === 0
          ? 0.16
          : 0.05
        : c.terrain === 'hill'
          ? 0.27
          : c.terrain === 'wood'
            ? 0.23
            : 0.14
    if (rng() < chance) give(c)
  }
  for (const home of [...starts, ...towns]) {
    const ns = nearby(g, home).filter((b) => territory(g, b)?.id === home.id)
    const neighbors = ns.filter((b) => dist(b, home) === 1)
    const first = neighbors
      .filter((b) => b.terrain !== 'sea')
      .sort(
        (a, b) =>
          Number(a.terrain === 'hill') - Number(b.terrain === 'hill') ||
          Number(!!b.resource) - Number(!!a.resource),
      )
    const minimum = home.owner === null ? 1 : 2
    for (let i = 0; i < Math.min(minimum, first.length); i++) {
      const b = first[i]
      if (b.terrain === 'hill') {
        b.terrain = 'grass'
        b.height = 9
      }
      give(b)
    }
    const goal = home.owner === null ? 2 : 5
    let pop = ns.reduce((a, b) => a + (b.resource ? resources[b.resource][2] : 0), 0)
    const pool = ns.filter((b) => !b.resource && !b.deep)
    while (pop < goal && pool.length) {
      const b = pool.splice(Math.floor(rng() * pool.length), 1)[0]
      give(b)
      pop += resources[b.resource!][2]
    }
  }
  for (const c of starts) c.city!.pop = 0
  const clear = cells.filter(
    (c) => !c.city && !c.beacon && !c.deep && !c.resource && !around(g, c).some((b) => b.city),
  )
  let treasure = Math.min(clear.length, Math.ceil(ownerCount * 0.72) + 2)
  while (treasure > 0 && clear.length) {
    const c = clear.splice(Math.floor(rng() * clear.length), 1)[0]
    if (around(g, c).some((b) => b.chest) || starts.some((a) => dist(a, c) <= 2)) continue
    c.chest = true
    treasure--
  }
  for (const p of players) {
    const home = starts[p.id]
    if (settings.roster) deployOpening(g, p.id, home, formations?.[p.id])
    else addUnit(g,p.id,home,'scout',false)
  }
  explore(g)
  note(g, 0, 'took the first turn.')
  return g
}
export function newGame(seats: Seat[], settings: Settings, seed: number): Game {
  // Larger competitive rosters need distinct interior starts, just as large worlds do.
  // Keep the original two-to-four-seat recipes and all Sandbox settings intact.
  if ((settings.roster || (!settings.sandbox && seats.length > 4)) && !settings.atlas)
    settings = { ...settings, atlas: { ...defaultAtlas } }
  const rng = random(seed)
  const w = settings.sandbox
  // Large lobbies can shrink after a house has been chosen twice.
  const distinctColors = w || seats.length > 4 || new Set(seats.map(s => s.house)).size !== seats.length
  const n = seats.length,
    radius = settings.atlas
      ? atlasRadius(n, settings.size, !!w, fullStart(settings))
      : w
        ? radiusFor(n, settings.size)
        : settings.size === 'vast'
          ? n > 2
            ? 12
            : 10
          : (n > 2 ? 6 : 5) + (settings.size === 'large' ? 1 : settings.size === 'small' ? -1 : 0)
  const g: Game = {
    cells: [],
    units: [],
    players: seats.map((s, id) => ({
      ...s,
      id,
      ...(distinctColors ? { tint: tint(id) } : {}),
      gold: w?.gold ?? (fullStart(settings) ? 16 : 6),
      light: 0,
      tech: openingTech(settings,s.house),
      seen: [],
      out: false,
    })),
    settings,
    radius,
    active: 0,
    round: 1,
    ...(settings.era === 'works' || settings.era === 'ready' ? { artilleryFrom: 1 } : {}),
    ...(settings.roster && settings.strongholds && !settings.trainingGround && !settings.trial
      ? { campaignRivals: true } : {}),
    turn: 1,
    nextId: 1,
    winner: null,
    result: '',
    pacts: [],
    log: [],
    seed,
  }
  if (settings.atlas) return settleAtlas(g, rng)
  const R = radius - 1,
    B = R - 1
  // Project an odd square grid, with equally spaced homes and a central beacon.
  const placement = w ? layout(n, radius, seed) : undefined
  const homes =
    placement?.homes ??
    (n === 2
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
          ])
  const offsetToLight = Math.max(3, Math.round(R * 0.75))
  const lights =
    placement?.lights ??
    (n === 2
      ? [
          [0, 0],
          [-B, -B],
          [B, B],
        ]
      : n === 3
        ? [
            [0, 0],
            [-R + offsetToLight, R],
            [-R + offsetToLight, -R],
            [R, offsetToLight],
          ]
        : [
            [0, 0],
            [0, -R],
            [R, 0],
            [0, R],
            [-R, 0],
          ])
  for (let r = -radius; r <= radius; r++)
    for (let q = -radius; q <= radius; q++) {
      g.cells.push({ q, r, id: g.cells.length, terrain: 'sea', owner: null })
    }
  g.cells.sort((a, b) => a.r + a.q - b.r - b.q || a.q - b.q)
  g.cells.forEach((c, id) => (c.id = id))
  const at = ([q, r]: number[]) => atCoordinate(g, q, r)!
  const names = [
    'Dawnspire',
    'Bluehaven',
    'Pineholt',
    'Moonrise',
    'Cinder Key',
    'Icehaven',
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
    'Pearlstrand',
    'Northstar',
    'Saltwick',
    'Brinewatch',
    'Tern Bay',
    'Cloudrest',
    'Honeyreef',
    'Reedhall',
    'Silver Shoal',
    'Lakeside',
    'Eastgate',
    'Ebbstone',
    'Sundown',
    'Windrock',
    'Fenn',
    'Blackwater',
    'Violet Bay',
    'Gale Rock',
  ]
  const city = (c: Cell, i: number, p: number | null) => {
    c.city = {
      name: w ? cityLabel(i, g.seed) : names[i],
      pop: 0,
      capital: p,
      trained: false,
      ...(p !== null && settings.era === 'ready' ? { factory: true } : {}),
    }
    c.owner = p
  }
  homes.forEach((h, i) => city(at(h), w ? i : seats[i].house, i))
  lights.forEach((l) => (at(l).beacon = true))
  const near = (c: Cell, d: number) => ring(g, c, d)
  const pick = (cs: Cell[]) => cs[Math.floor(rng() * cs.length)]
  let named = w ? n : houses.length
  const available = (c: Cell) => !c.beacon && !c.city && !around(g, c).some((b) => b.city || b.beacon)
  for (const h of homes) {
    const opts = near(at(h), 2).filter(available)
    if (opts.length) city(pick(opts), named++, null)
  }
  const blocked = new Uint8Array(g.cells.length)
  function reserve(c: Cell, area: number) {
    for (const id of disk(g, c, area)) blocked[id] = 1
  }
  for (const c of g.cells) if (c.city || c.beacon) reserve(c, c.city ? 2 : 1)
  for (
    let i = 0;
    i < n + (settings.size === 'vast' ? (n > 2 ? 12 : 8) : settings.size === 'large' ? 2 : 0);
    i++
  ) {
    const opts = g.cells.filter((c) => !blocked[c.id])
    if (opts.length) {
      const selected = pick(opts)
      city(selected, named++, null)
      reserve(selected, 2)
    }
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
  for (const c of g.cells)
    if (c.terrain === 'sea' && !c.resource && !c.chest && !near(c, 1).some((b) => b.terrain !== 'sea'))
      c.deep = true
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
  if (still(u.kind) || fieldStops(g, c, u)) u.used = true
  if (c.chest) {
    delete c.chest
    const goals = places.get(g.cells)?.goals
    if (goals && !c.beacon && !c.city) {
      const i = goals.indexOf(c)
      if (i >= 0) goals.splice(i, 1)
    }
    if (c.scar === 'shards') delete c.scar
    const bonus = has(g, u.p, 'salvage') ? 5 : 3
    g.players[u.p].gold += bonus
    note(g, u.p, 'found ' + bonus + ' gold in a wreck.', c.id)
  }
  if (c.beacon && takesLand(u.kind) && c.owner !== u.p) {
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
function removeCasualty(g: Game, u: Unit) {
  const player = g.players[u.p]
  if (player?.eraPlan && player.eraPlan.next <= 5 && u.kind !== 'engineer' && u.id > (player.eraLoss?.id ?? -1))
    player.eraLoss = { id: u.id, kind: u.kind }
  if (g.players[u.p]?.groups?.length) detachUnits(g, u.p, [u.id])
  g.units = g.units.filter((other) => other !== u)
}
// Site quality comes entirely from the existing map. No dice rolls or new
// terrain are needed when a saved match gains the founding action.
export function settlementSite(g: Game, c: Cell) {
  const wood = c.terrain === 'wood', hill = c.terrain === 'hill'
  return {
    cost: wood ? 4 : 6, pop: c.terrain === 'grass' ? 1 : 0, wall: hill,
    benefit: wood ? 'Woodland timber saves 2 gold.' : hill ? 'Hill towns start with a palisade.' :
      'Grassland starts with 1 population.',
    coastal: around(g,c).some(t => t.terrain === 'sea'),
  }
}
export function settlementIssue(g: Game, p: number, c: Cell) {
  if (!growingCities(g)) return 'This match uses the original city rules.'
  if (c.terrain === 'sea') return 'Choose dry land.'
  if (c.city || c.beacon || c.chest || c.resource || c.scar || c.built !== undefined ||
      c.field !== undefined || c.work || c.district || c.quarter)
    return 'Choose clear land without a resource, structure or hazard.'
  if (nearby(g,c).some(tile => tile.city)) return 'Move at least 3 tiles from every city, including villages.'
  if (c.owner !== null || c.control !== undefined || territory(g,c)) return 'Choose unclaimed land.'
  if (g.players[p].settledTurn === g.turn) return 'You can found one city per turn.'
}
export function settlementReady(g: Game, p: number, u: Unit) {
  if (u.kind !== 'engineer' || u.p !== p || u.used || u.skipTurn === g.turn)
    return 'Choose a ready Engineer.'
  const c = g.cells[u.at]
  const issue = settlementIssue(g,p,c)
  if (issue) return issue
  const cost = settlementSite(g,c).cost
  if (g.players[p].gold < cost) return 'Need ' + (cost - g.players[p].gold) + ' more gold.'
}
// The first five people come from the normal economy. Once a town reaches
// level three, its residents grow the city without spending the player's gold.
export function cityGrowth(g: Game, c: Cell) {
  if (!growingCities(g) || !c.city || c.city.pop < 5 || c.city.pop >= populationLimit(g) ||
      c.owner === null || cityProductionIssue(g,c)) return 0
  let food = false, mill = false
  for (const b of nearby(g,c)) if (b.built === c.id) {
    if (b.work === 'mill') mill = true
    if (b.resource === 'fruit' || b.resource === 'fish') food = true
  }
  return Math.min(populationLimit(g) - c.city.pop, food && mill ? 2 : 1)
}
function growTown(g: Game, home: Cell) {
  const city = home.city!, p = home.owner!
  if (!growingCities(g) || city.pop < 5 || cityProductionIssue(g,home)) return false
  const was = level(home), gain = cityGrowth(g,home)
  city.pop += gain
  const tier = level(home)
  if (tier > was) note(g,p,'grew ' + city.name + ' to level ' + tier + '.',home.id)
  if (tier <= 3) return !!gain
  // A neighborhood follows the local border. It leaves existing orders alone
  // and can be replaced by a deliberate building project later.
  const local = nearby(g,home)
  const count = local.filter(b => b.quarter && territory(g,b)?.id === home.id).length
  if (count >= tier - 3) return !!gain
  const available = (b: Cell) => b.terrain !== 'sea' && !b.city && !b.resource && !b.chest && !b.beacon &&
    !b.quarter && !b.district && !b.work && !b.scar && b.field === undefined && b.built === undefined &&
    b.owner === null && territory(g,b)?.id === home.id && !on(g,b.id) &&
    !g.players[p].production?.some(q => q.items.some(item => item.at === b.id))
  const site = around(g,home).find(available) ?? ring(g,home,2).find(available)
  if (!site) return !!gain
  site.quarter = true
  registerProject(g,site)
  return true
}
function eliminate(g: Game, p: number) {
  g.players[p].out = true
  delete g.players[p].production
  delete g.players[p].groups
  g.units = g.units.filter((u) => u.p !== p)
  for (const c of g.cells) if (c.owner === p) c.owner = null
  pruneFields(g)
  g.pacts = g.pacts.filter((t) => t.from !== p && t.to !== p)
  note(g, p, 'left the contest.')
}
export const roundLights = (s: Settings) =>
  s.mode === 'beacon' && s.strongholds === true && s.trial?.roundLights === true

function finishLights(g: Game) {
  const alive = g.players.filter(p => !p.out)
  for (const p of alive) p.light += beacons(g, p.id)
  const limit = g.settings.sandbox?.lights ?? 8
  if (alive.every(p => p.light < limit)) return false
  // Keep the final tie deterministic, without always favoring the first seat.
  const start = worldRandom(g.seed ^ 0x59a3)()
  const rank = (p: Player) => (p.id + Math.floor(start * g.players.length)) % g.players.length
  const [best] = alive.sort((a,b) => b.light - a.light || score(g,b.id) - score(g,a.id) ||
    b.gold - a.gold || rank(a) - rank(b))
  win(g, best.id, best.light + ' light at round end')
  return true
}
function victory(g: Game) {
  const alive = g.players.filter((p) => !p.out)
  const a = g.active
  if (alive.length === 1) win(g, alive[0].id, 'Last house standing')
  else if (
    g.settings.mode === 'conquest' &&
    landmarks(g).towns.every((c) => c.city!.capital === null || c.owner === a)
  )
    win(g, a, 'All capitals united')
  else if (!roundLights(g.settings) && g.settings.mode === 'beacon' && g.players[a].light >= (g.settings.sandbox?.lights ?? 8))
    win(g, a, g.settings.sandbox ? g.settings.sandbox.lights + ' lights collected' : 'Eight lights collected')
}
// Disabling raids also releases their occupied tiles, including in older saves.
export function dismissDisabledRaids(g: Game) {
  if (g.settings.raids === 'on' || !g.units.some((u) => u.raid !== undefined)) return false
  g.units = g.units.filter((u) => u.raid === undefined)
  refreshWorld(g)
  return true
}
// A neutral Corsair gives each exposed house one turn to bring a crew home.
export function resolveRaids(g: Game) {
  if (g.settings.raids !== 'on') {
    dismissDisabledRaids(g)
    return
  }
  for (const rogue of g.units.filter((u) => u.raid !== undefined)) {
    const city = g.cells[rogue.raid!],
      p = city.owner
    g.units = g.units.filter((u) => u !== rogue)
    if (p === null) continue
    const defended = army(g, p).some((u) => dist(city, g.cells[u.at]) <= 1) || sheltered(g, city, p)
    const loss = defended ? 0 : Math.min(3 * (g.settings.sandbox?.intensity ?? 1), g.players[p].gold)
    g.players[p].gold -= loss
    note(
      g,
      p,
      defended
        ? 'repelled a raid at ' + city.city!.name + '.'
        : 'lost ' + loss + ' gold to a raid at ' + city.city!.name + '.',
      city.id,
    )
  }
  const interval = g.settings.sandbox?.raidEvery ?? 4
  if (!interval || g.round % interval !== 0) return
  const wave = g.round / interval - 1
  for (const p of g.players) {
    if (p.out) continue
    const exposed = cities(g, p.id).filter(
      (c) => level(c) > 1 && !sheltered(g, c, p.id) && !g.units.some((u) => dist(c, g.cells[u.at]) <= 1),
    )
    if (!exposed.length) continue
    exposed.sort((a, b) => level(b) - level(a) || a.id - b.id)
    const open = (b: Cell) => !b.city && !b.quarter && !b.beacon && b.built === undefined && !b.chest && !on(g, b.id)
    let city = exposed[0], tile: Cell | undefined
    if (g.settings.fairOrders === true) {
      // Rotate towns each wave, sites after a full town cycle. Advancing both
      // each wave would repeat the same site whenever eight towns tie.
      const tied = exposed.filter(c => level(c) === level(city))
      const townPhase = worldRandom(g.seed ^ p.id)()
      city = tied[(wave + Math.floor(townPhase * tied.length)) % tied.length]
      const sites = around(g, city).filter(open)
      if (!sites.length) continue
      const sitePhase = worldRandom(g.seed ^ ~city.id)()
      tile = sites[(Math.floor(wave / tied.length) + Math.floor(sitePhase * sites.length)) % sites.length]
    } else {
      tile = g.cells.find(b => dist(city, b) === 1 && open(b))
    }
    if (!tile) continue
    const unit: Unit = {
      id: g.nextId++,
      p: -1,
      at: tile.id,
      hp: 3,
      kind: 'corsair',
      moved: true,
      used: true,
      raid: city.id,
    }
    g.units.push(unit)
    note(
      g,
      p.id,
      'faces a raid at ' + city.city!.name + '. Bring a crew within one tile before the next round.',
      city.id,
    )
  }
}
function next(g: Game) {
  let reconcileAll = !g.settings.sandbox && g.players.length <= 8
  let supply: ReturnType<typeof supplyNetwork> | undefined
  const resting = has(g, g.active, 'stores') ? cities(g, g.active) : undefined
  for (const u of army(g, g.active)) {
    if (g.settings.strongholds && u.hp < maxHp(g, u))
      u.hp = Math.min(maxHp(g, u), u.hp + clinicBonus(g, g.cells[u.at], u.p))
    if (!u.used && !u.moved) {
      if (logisticsEnabled(g) && u.hp < maxHp(g, u)) supply ??= supplyNetwork(g, g.active)
      const nearCity = !!resting?.some((c) => dist(c, g.cells[u.at]) <= 1)
      const tile = g.cells[u.at]
      const rest = tile.quarter && territory(g,tile)?.owner === u.p ? 1 : 0
      u.hp = Math.min(maxHp(g, u), u.hp + idleRestHP(g, u, nearCity, supply) + careBonus(g,u) + rest)
    }
  }
  if (g.players[g.active].survey) delete g.players[g.active].survey
  do {
    g.active = (g.active + 1) % g.players.length
    if (g.active === 0) {
      if (roundLights(g.settings) && finishLights(g)) return
      reconcileAll = true
      const conquest = g.settings.mode === 'conquest'
      const spec = g.settings.sandbox
      if (
        spec
          ? g.round >= spec.rounds
          : (g.settings.mode === 'score' && g.round >= 20) || (conquest && g.round >= 40)
      ) {
        const count = (p: Player) =>
          conquest
            ? cities(g, p.id).filter((c) => c.city!.capital !== null).length
            : g.settings.mode === 'beacon'
              ? p.light
              : 0
        const best = g.players
          .filter((p) => !p.out)
          .sort(
            (a, b) =>
              count(b) - count(a) || score(g, b.id) - score(g, a.id) || b.gold - a.gold || a.id - b.id,
          )[0]
        win(
          g,
          best.id,
          spec
            ? (conquest
                ? 'Capital standings'
                : g.settings.mode === 'beacon'
                  ? 'Light standings'
                  : 'Highest score') +
                ' after ' +
                spec.rounds +
                ' rounds'
            : conquest
              ? 'Capital standings after 40 rounds'
              : 'Highest score after 20 rounds',
        )
        return
      }
      g.round++
      resolveRaids(g)
      if (spec) {
        worldEvents(g)
        places.delete(g.cells)
      }
    }
  } while (g.players[g.active].out)
  g.turn++
  const a = g.active,
    p = g.players[a]
  g.pacts = g.pacts.filter((t) => !t.until || t.until > g.round)
  for (const c of cities(g, a)) {
    if (growTown(g,c)) reconcileAll = true
    c.city!.trained = false
    delete c.city!.securing
  }
  for (const u of army(g, a)) {
    delete u.skipTurn
    u.moved = u.used = false
    const c = g.cells[u.at]
    if (c.city && c.owner !== a && takesLand(u.kind)) {
      reconcileAll = true
      const previous = c.owner
      if (c.city.wall && previous !== null && g.settings.strongholds) {
        delete c.city.wall
        u.used = u.moved = true
        note(g, a, 'breached ' + c.city.name + '. Hold one more turn to claim it.', c.id, previous)
        continue
      }
      delete c.city.wall
      if (previous !== null && g.players[previous].production)
        g.players[previous].production = g.players[previous].production!.filter(q => q.at !== c.id)
      releaseDivisionCity(g, c.id)
      c.owner = a
      pruneFields(g)
      c.city.trained = false
      c.city.securing = true
      // Capturing removes the previous owner's vision immediately. Keep that
      // final sighting without granting visibility into later events.
      if (previous !== null) {
        const chart = (g.players[previous].chart ??= {})
        chart[c.id] = { ...c, city: { ...c.city, trained: false, securing: undefined } }
      }
      note(g, a, 'claimed ' + c.city.name + '.', c.id, previous ?? undefined)
    }
  }
  if (g.settings.sandbox || g.players.length > 8) {
    const occupied = new Uint8Array(g.players.length)
    for (const c of landmarks(g).towns) if (c.owner !== null) occupied[c.owner] = 1
    for (const s of g.players)
      if (!s.out && !occupied[s.id]) {
        eliminate(g, s.id)
        reconcileAll = true
      }
  } else for (const s of g.players) if (!s.out && !cities(g, s.id).length) eliminate(g, s.id)

  if (g.settings.strongholds && !p.bot) progressGroups(g,a)
  if (g.round > 1) p.gold += income(g, a)
  if (!roundLights(g.settings)) p.light += beacons(g, a)
  victory(g)
  if (g.settings.strongholds && !p.bot && g.winner === null && p.production?.length)
    runProduction(g, a)
  return reconcileAll
}
export class RuleError extends Error {}
function check(value: unknown, what: string): asserts value {
  if (!value) throw new RuleError(what)
}
function queuedSite(g: Game, p: number, c: Cell, sites: Cell[]): Cell | undefined {
  if (g.settings.fairOrders !== true || sites.length < 2) return sites[0]
  const me = g.players[p]
  const group = me.groups?.find(m => m.division?.cities.includes(c.id) && m.division.mode !== 'paused' &&
    m.members.some(id => g.units.some(u => u.p === p && u.id === id)))
  const at = group?.targets[0]
  // A charted destination contributes only its coordinates, never live tile data.
  const target = at !== undefined && me.seen.includes(at) ? g.cells[at] : undefined
  if (target) {
    const nearest = Math.min(...sites.map(b => dist(b, target)))
    sites = sites.filter(b => dist(b, target) === nearest)
  }
  // Starts often reuse the same town coordinates. Mix in the legal sites
  // so different coastlines need not start at the same compass direction.
  const phase = sites.reduce((n, b) => Math.imul(n ^ b.id, 16777619), c.id) >>> 0
  return sites[(g.round - 1 + phase) % sites.length]
}

// Queued recruits can assemble on an open tile beside their own city. A blocked
// deployment never moves another unit, spends gold or uses the training slot.
export function trainQueued(g: Game, p: number, c: Cell, kind: Kind) {
  check(g.settings.strongholds && g.active === p && g.winner === null && c?.city && c.owner === p &&
    !c.city.securing && !c.city.trained, 'Waiting for the city to be ready.')
  const occupant = on(g, c.id)
  check(!occupant || occupant.p === p, 'Clear the city first.')
  check(Object.hasOwn(troops, kind) && has(g, p, troops[kind].tech), 'Research this unit first.')
  check(canField(g, kind), 'This unit is unavailable.')
  check(!needsFactory(kind) || c.city.factory, 'Build a factory here first.')
  check(army(g, p).length < capacity(g, p), 'No unit slots. Grow a city or build barracks.')
  const cost = trainCost(g, p, kind)
  check(g.players[p].gold >= cost, 'Waiting for ' + cost + ' gold.')
  const site = !hull(kind) && !occupant ? c : queuedSite(g, p, c,
    hull(kind) ? berths(g, c) :
      around(g, c).filter(b => b.terrain !== 'sea' && !b.city && !b.beacon && !b.chest && !on(g, b.id)
        && territory(g, b)?.id === c.id))
  check(site, hull(kind) ? 'Clear a coastal berth.' : 'Clear space in or beside this city.')
  g.players[p].gold -= cost
  addUnit(g, p, site, kind)
  recruitDivision(g, p, c.id, g.units.at(-1)!)
  c.city.trained = true
  observe(g, g.players[p], disk(g, site, eyes(g.units.at(-1)!,stride(g,g.units.at(-1)!)) + (has(g, p, 'trails') ? 1 : 0)))
}
// Only strip obsolete assignments. A previous purchase stays spent and no
// new group, personal order or fresh action is inferred from the old data.
export function retireOfficers(g: Game) {
  let changed = false
  for (const u of g.units) {
    if (u.command === undefined && u.leader === undefined) continue
    delete u.command
    delete u.leader
    changed = true
  }
  return changed
}

// Planning is a local transaction on a detached projection. Only this
// call site supplies the original chart. Live commands always observe.
export function applyPreview(g: Game, p: number, a: Action, chart: ReadonlySet<number>) {
  resolveAction(g, p, a, chart)
}
export function apply(g: Game, p: number, a: Action) {
  const prior = g.turn
  resolveAction(g, p, a)
  // An approved Campaign may itself issue an end order. Only the command
  // that advanced the turn grants projects, never the outer approval.
  if ((a.type === 'end' || a.type === 'resign') && prior !== g.turn) beginProjects(g)
}
function resolveAction(g: Game, p: number, a: Action, chart?: ReadonlySet<number>) {
  let reconcileAll = true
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
  if (a.type === 'eraDirection') {
    check(!chart && !me.bot && me.eraPlan && me.eraPlan.next < me.eraPlan.choices.length &&
      a.turn === g.turn && isDirection(a.pref), 'Choose a plan for your next era on your turn.')
    me.eraPlan.pref = a.pref
    return
  }
  if (a.type === 'doctrine') {
    // Each seat has one turn per round. Return before any order, economy,
    // scouting or turn reconciliation so artwork is the only change.
    check(!me.bot && !g.settings.sandbox?.watch && g.round >= 1 && g.round <= 5 && a.turn === g.turn,
      'You can change doctrine on your turn through round 5.')
    check(a.style === 'western' || a.style === 'eastern' || a.style === 'european', 'Choose a unit style.')
    me.doctrine = a.style
    return
  }
  function spend(cost: number) {
    check(me.gold >= cost, 'You need more gold.')
    me.gold -= cost
  }
  if ('at' in a) check(Number.isInteger(a.at) && g.cells[a.at], 'Choose a tile on this map.')
  if ('to' in a) check(Number.isInteger(a.to), 'Choose another active house.')
  if ('tech' in a) check(typeof a.tech === 'string', 'Choose a skill.')
  if ('kind' in a) check(typeof a.kind === 'string', 'Choose a unit.')
  switch (a.type) {
    case 'sam': {
      const u = g.units.find(v => v.id === a.id && v.p === p)
      check(u && a.turn === g.turn && u.at === a.at && on(g,a.at) === u, 'Choose your Skyguard on this tile this turn.')
      const issue = samIssue(g,p,u)
      check(!issue,issue!)
      spend(samCost)
      u.sam = true
      note(g,p,'upgraded a Skyguard to SAM.',u.at)
      break
    }
    case 'found': {
      const u = g.units.find(v => v.id === a.id && v.p === p)
      check(u && a.turn === g.turn && u.at === a.at && on(g,a.at) === u, 'Choose your Engineer on this tile this turn.')
      const issue = settlementReady(g,p,u)
      check(!issue,issue!)
      const c = g.cells[u.at], site = settlementSite(g,c)
      spend(site.cost)
      removeCasualty(g,u)
      me.settledTurn = g.turn
      c.owner = p
      c.city = { name: 'New ' + cityLabel(c.id,0), capital:null, pop:site.pop, trained:true,
        securing:true, ...(site.wall ? {wall:true} : {}) }
      places.delete(g.cells)
      note(g,p,'founded ' + c.city.name + '.',c.id)
      break
    }
    case 'survey': {
      const issue=surveyIssue(g,p)
      check(!issue,issue)
      check(a.turn===g.turn && Number.isInteger(a.sector) && a.sector>=0 && a.sector<4, 'Choose a region this turn.')
      const seen=sightMask(g,p)
      const echoes=g.units.filter(u=>u.p>=0 && u.p!==p && !seen.has(u.at) && sectorOf(g.cells[u.at])===a.sector)
        .map(u=>u.at).sort((a,b)=>a-b)
      spend(surveyCost)
      me.survey={ turn:g.turn, sector:a.sector, echoes }
      break
    }
    case 'approvePlan':
      // Each generated order has its own validation, observations and history.
      // The outer request adds no extra action or automatic end of turn.
      approvePlan(g,p,a)
      return
    case 'standDown': {
      const u = g.units.find(v => v.id === a.id && v.p === p)
      check(u && !u.used && typeof a.skip === 'boolean' && a.turn === g.turn, 'Choose one of your available units this turn.')
      // Preserve earlier orders, group membership and idle recovery. Only a
      // deliberate revisit restores manual and delegated orders this turn.
      if (a.skip) u.skipTurn = g.turn
      else delete u.skipTurn
      break
    }
    case 'move':
    case 'attack': {
      const u = g.units.find((b) => b.id === a.id)
      check(u && u.p === p && !u.used, 'Choose a ready unit.')
      const c = g.cells[a.at]
      if (a.type === 'move') {
        check(pathSearch(g, u, a.at, chart).ids.includes(a.at), 'That tile is out of reach.')
        if (!chart && u.eraMove) useExtraMove(g, u, c.id)
        arrive(g, u, c)
      } else {
        const v = targets(g, u).find((b) => b.at === a.at)
        check(v, 'That target is out of reach.')
        const d = damage(g, u, v)
        const log = (g.clashes ??= []),
          strike: Clash = {
            seq: (log.at(-1)?.seq ?? 0) + 1,
            from: u.at,
            to: c.id,
            attacker: u.kind,
            defender: v.kind,
            hit: Math.min(v.hp, d),
            back: 0,
            guard: !!(
              (wing(u.kind) && airShield(g,v)) ||
              sheltered(g, c, v.p) ||
              c.terrain === 'wood' ||
              (c.city && c.owner === v.p && has(g, v.p, 'masonry')) ||
              (c.terrain === 'sea' && has(g, v.p, 'hulls'))
            ),
            owner: p,
            target: v.p,
            unit: u.id,
            other: v.id,
            audience: g.settings.sandbox?.watch ? undefined : witnesses(g, p, c.id, v.p),
          }
        log.push(strike)
        if (log.length > 20) log.shift()
        v.hp -= d
        const distance = dist(g.cells[u.at], c)
        if (v.hp <= 0) {
          removeCasualty(g, v)
          if (has(g, p, 'salvage')) me.gold++
          note(
            g,
            p,
            'defeated ' +
              (g.settings.sandbox && !g.settings.sandbox.watch && v.p === 0 ? 'your ' : 'a ') +
              troops[v.kind].name +
              '.',
            v.at,
            v.p,
          )
          if (range(g, u) === 1 && traversable(u.kind, c)) arrive(g, u, c)
        } else {
          if (distance <= replyRange(g, v)) {
            const rebound = damage(g, v, u)
            strike.back = Math.min(u.hp, rebound)
            u.hp -= rebound
          }
          if (u.hp <= 0) {
            removeCasualty(g, u)
          }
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
    case 'field': {
      const c = g.cells[a.at], home = fieldSite(g, c, p)
      check(home, 'Choose visible open ground beside a secure city without a minefield.')
      spend(fieldCost)
      c.field = home.id
      delete c.quarter
      c.fieldOwner = p
      registerProject(g, c)
      note(g, p, 'placed a minefield.', c.id)
      break
    }
    case 'clearField': {
      const c = g.cells[a.at], u = fieldClearers(g, c, p).find(u => u.id === a.id)
      check(u, 'Choose a ready ground unit on or beside this visible minefield.')
      delete c.field
      delete c.fieldOwner
      u.moved = u.used = true
      note(g, p, 'cleared a minefield.', c.id)
      break
    }
    case 'factory': {
      const c = g.cells[a.at]
      check(
        hasWorks(g) && c.city && c.owner === p && !c.city.securing && !c.city.factory,
        'Choose an established city without a factory.',
      )
      const issue = cityProductionIssue(g, c)
      check(!issue, issue!)
      spend(6)
      c.city.factory = true
      note(g, p, 'opened a factory at ' + c.city.name + '.', c.id)
      break
    }
    case 'division':
    case 'reinforce':
    case 'engagement':
    case 'groupOrder':
    case 'priority':
    case 'dispatchGroup':
    case 'releaseGroup':
      directOrder(g,p,a)
      break
    case 'muster':
    case 'command':
    case 'promote':
    case 'dispatch':
    case 'retire':
    case 'disband':
    case 'assign':
      throw new RuleError('This order has been retired. Refresh the game and use Orders or select units.')
    case 'enqueue':
    case 'queue':
      editQueue(g, p, a)
      break
    case 'construct': {
      check(typeof a.work === 'string' && Object.hasOwn(works, a.work), 'Choose a building.')
      const c = g.cells[a.at]
      check(!fieldsEnabled(g) || c.field === undefined, 'Clear the minefield before building here.')
      const problem = workIssue(g, c, p, a.work)
      if (problem) throw new RuleError(problem)
      const city = a.work === 'fob' ? baseFor(g, c, p)! : territory(g, c)!
      spend(works[a.work].cost)
      c.work = a.work
      delete c.quarter
      c.built = city.id
      registerProject(g, c)
      delete c.resource
      if (a.work === 'mill' && city.city!.pop < 5) city.city!.pop++
      note(g, p, 'built ' + works[a.work].name + ' for ' + city.city!.name + '.', c.id)
      break
    }
    case 'wall': {
      const c = g.cells[a.at], problem = wallIssue(g, c, p)
      if (problem) throw new RuleError(problem)
      spend(wallCost)
      c.city!.wall = true
      note(g, p, 'raised a palisade at ' + c.city!.name + '.', c.id)
      break
    }
    case 'train': {
      const c = g.cells[a.at]
      if (c.work === 'fob') {
        const problem = fobIssue(g, c, p)
        if (problem) throw new RuleError(problem)
        check(forwardKinds.includes(a.kind) && has(g, p, troops[a.kind].tech), 'Choose an unlocked field unit.')
        check(army(g, p).length < capacity(g, p), 'Develop a city or build barracks for more unit slots.')
        spend(trainCost(g, p, a.kind))
        addUnit(g, p, c, a.kind)
        recruitDivision(g, p, c.built!, g.units.at(-1)!)
        g.cells[c.built!].city!.trained = true
        break
      }
      check(
        c?.city && c.owner === p && !c.city.securing && !c.city.trained && !on(g, c.id),
        'Choose a free city that has not trained this turn.',
      )
      check(Object.hasOwn(troops, a.kind) && has(g, p, troops[a.kind].tech), 'Research this unit first.')
      check(canField(g, a.kind), 'That roster is not available in this game.')
      check(!needsFactory(a.kind) || c.city.factory, 'Build a factory here first.')
      const site = hull(a.kind) ? berth(g, c) : c
      check(site, 'Choose a coastal city with an open harbor.')
      check(army(g, p).length < capacity(g, p), 'Develop or capture a city to support more units.')
      spend(trainCost(g, p, a.kind))
      addUnit(g, p, site, a.kind)
      recruitDivision(g, p, c.id, g.units.at(-1)!)
      c.city.trained = true
      break
    }
    case 'recover': {
      const c = g.cells[a.at]
      check(a.patient === undefined || (me.eraPlan && Number.isSafeInteger(a.patient)),
        'Select an injured crew in a new match.')
      const crew = recoveryTargets(g, c, p, a.patient)
      check(crew.length, 'Choose a secured city with injured crews that have not recovered this round.')
      spend(recoveryCost * crew.length)
      let amount = 0
      for (const u of crew) {
        const gain = recoveryHP(g, u)
        u.hp += gain
        amount += gain
        u.recoveredRound = g.round
      }
      note(g, p, 'restored ' + amount + ' HP at ' + c.city!.name + '.', c.id)
      break
    }
    case 'housing': {
      const c = g.cells[a.at]
      check(
        c?.city && canHouse(g, c, p),
        'Housing is available when this city has no growth sites and fewer than 5 people.',
      )
      const issue = cityProductionIssue(g, c)
      check(!issue, issue!)
      spend(housingCost)
      c.city.pop++
      note(g, p, 'built housing at ' + c.city.name + ' · ' + c.city.pop + ' population.', c.id)
      break
    }
    case 'district': {
      const c = g.cells[a.at]
      check(c, 'Choose a valid tile.')
      check(a.district === 'market' || a.district === 'tower', 'Choose a district.')
      check(me.seen.includes(c.id) && freeSite(g, c, p), 'Choose an open tile in your borders.')
      const b = territory(g, c)!
      const issue = cityProductionIssue(g, b)
      check(!issue, issue!)
      check(districtChoice(g, b, a.district), 'This city has no slot for that district.')
      spend(4)
      c.built = b.id
      c.district = a.district
      delete c.quarter
      registerProject(g, c)
      delete c.resource
      note(
        g,
        p,
        'built a ' + (a.district === 'market' ? 'market' : 'watchtower') + ' at ' + b.city!.name + '.',
        c.id,
      )
      break
    }
    case 'build': {
      const c = g.cells[a.at]
      check(c?.resource && freeSite(g, c, p) && me.seen.includes(c.id), 'Choose an undeveloped resource.')
      const b = a.city === undefined
          ? territory(g, c)
          : growthCities(g, c, p).find((city) => city.id === a.city),
        r = resources[c.resource]
      check(
        b?.city && b.owner === p && has(g, p, r[3]) && b.city.pop < 5,
        'You cannot develop this resource yet.',
      )
      const issue = cityProductionIssue(g, b)
      check(!issue, issue!)
      spend(harvestCost(g, c, b))
      c.built = b.id
      registerProject(g, c)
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
      if (g.settings.strongholds && !me.bot) { runGroups(g,p); autoEngage(g,p) }
      reconcileAll = next(g) ?? true
      break
    default:
      throw new RuleError('Unknown action.')
  }
  expirePriorities(g,p)
  if (!chart) recordAction(g, p, a, reconcileAll)
}
