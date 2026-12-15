import type { Game, Cell } from './rules.ts'
import type { Hand } from './world.ts'
export const hazards = ['meteors', 'asteroid', 'eruption', 'wave'] as const
export type Hazard = (typeof hazards)[number]
export type Scar = 'crater' | 'shards' | 'ash' | 'surf'
export type Disaster = {
  witnessed?: number[]
  observed?: string
  id: number
  kind: Hazard
  at: number
  tiles: number[]
  amount: number
  round: number
  turn: number
  source: 'World' | 'You'
  detail: string
  local: boolean
  variant: number
}
export const hazardInfo = {
  meteors: [
    'Meteor shower',
    'Several meteors scatter fragments and treasure. Crews on impact tiles lose health.',
  ],
  asteroid: ['Asteroid', 'An impact damages nearby crews. Each house with a city in the impact loses up to Strength gold, once per house. Exposed ground gets a crater and a treasure cache.'],
  eruption: ['Eruption', 'The nearest mountain erupts. Ash covers nearby ground and exposes ore.'],
  wave: ['Tidal wave', 'A coastal surge damages crews along the shore and leaves new fishing grounds.'],
} as const
export const isHazard = (k: string): k is Hazard => hazards.includes(k as Hazard)
const gap = (a: Cell, b: Cell) => Math.max(Math.abs(a.q - b.q), Math.abs(a.r - b.r))
const bare = (c: Cell) => !c.city && !c.quarter && !c.beacon && !c.chest && c.field === undefined && c.built === undefined && !c.district
const dry = (c: Cell) => c.terrain !== 'sea'
const edge = (c: Cell) => c.coast !== undefined && c.coast !== 0
export function disaster(g: Game, kind: Hazard, rng: () => number, hand?: Hand, visible?: Set<number>) {
  const w = g.settings.sandbox!,
    amount = w.intensity
  const draw = <T>(list: T[]) => list[Math.floor(rng() * list.length)]
  const shore = (c: Cell) =>
    c.coast !== undefined ? edge(c) : g.cells.some((b) => gap(b, c) === 1 && dry(b) !== dry(c))
  const home = hand && g.cells.find((c) => c.owner === hand.target && c.city)
  const desired = hand && (g.cells[hand.at] ?? home)
  const candidates = g.cells.filter((c) =>
    kind === 'eruption' ? c.terrain === 'hill' : kind === 'wave' ? shore(c) : !c.deep,
  )
  if (!candidates.length) return
  const center = desired
    ? kind === 'meteors' || kind === 'asteroid'
      ? desired
      : candidates.reduce((best, c) => (gap(c, desired) < gap(best, desired) ? c : best))
    : draw(candidates)
  const radius =
    kind === 'wave'
      ? 2 + amount
      : kind === 'asteroid'
        ? 1 + Math.floor(amount / 2)
        : kind === 'meteors'
          ? 3 + Math.floor(amount / 2)
          : 1 + Math.floor((amount + 1) / 2)
  const near = g.cells.filter((c) => gap(c, center) <= radius)
  let tiles: Cell[] = [center]
  const occupants = new Map(g.units.map((u) => [u.at, u]))
  if (kind === 'meteors') {
    const pool = near.filter((c) => c !== center)
    for (let i = 0; i < amount + 2 && pool.length; i++)
      tiles.push(pool.splice(Math.floor(rng() * pool.length), 1)[0])
  } else if (kind === 'wave') tiles = near.filter((c) => shore(c) || (c.terrain === 'sea' && !c.deep))
  else if (kind === 'eruption') tiles = near.filter((c) => dry(c) && gap(c, center) <= radius)
  else tiles = near
  let local = false
  const full = { hp: 0, units: 0, finds: 0, lost: 0 },
    known = { ...full }
  const record = (at: number, key: keyof typeof full, amount = 1) => {
    full[key] += amount
    if (visible?.has(at)) known[key] += amount
  }
  const touched = new Set<number>()
  for (const c of tiles) {
    const u = occupants.get(c.id)
    const d = gap(c, center)
    const force =
      kind === 'asteroid'
        ? Math.max(1, amount + 2 - d)
        : kind === 'meteors'
          ? Math.ceil((amount + 1) / 2)
          : kind === 'wave'
            ? Math.ceil(amount * 0.65)
            : Math.max(1, amount + 1 - d)
    // A disaster may weaken a crew. It cannot erase a player's last defender,
    // change borders or remove a city's projects without a turn to respond.
    if (u && u.p >= 0) {
      const hit = Math.min(force, u.hp - 1)
      if (hit > 0) {
        record(c.id, 'hp', hit)
        record(c.id, 'units')
        u.hp -= hit
      }
      local ||= u.p === 0
    }
    if (c.city && c.owner !== null) {
      local ||= c.owner === 0
      if (kind === 'asteroid' && !touched.has(c.owner)) {
        const p = g.players[c.owner],
          tax = Math.min(p.gold, amount)
        p.gold -= tax
        record(c.id, 'lost', tax)
        touched.add(c.owner)
      }
    }
    if (!bare(c) || u) continue
    if (kind === 'meteors') {
      if (c.deep) continue
      c.scar = 'shards'
      c.chest = true
      delete c.resource
      record(c.id, 'finds')
    }
    if (kind === 'eruption' && dry(c) && (c.terrain === 'hill' || rng() < 0.28)) {
      c.scar = 'ash'
      c.resource = 'ore'
      record(c.id, 'finds')
    }
    if (kind === 'wave' && c.terrain === 'sea' && !c.resource && !c.deep && rng() < 0.27) {
      c.scar = 'surf'
      c.resource = 'fish'
      record(c.id, 'finds')
    }
  }
  if (kind === 'asteroid') {
    const free = (c: Cell) => bare(c) && !occupants.has(c.id)
    const c = free(center) ? center : tiles.filter(free).sort((a, b) => gap(a, center) - gap(b, center))[0]
    if (c) {
      c.scar = dry(c) ? 'crater' : 'shards'
      delete c.resource
      c.chest = true
      record(c.id, 'finds')
    }
  }
  const summarize = ({ hp, units, finds, lost }: typeof full) => {
    const effects = [
      units ? units + ' ' + (units === 1 ? 'crew' : 'crews') + ' lost ' + hp + ' HP' : '',
      lost ? lost + ' gold lost' : '',
      finds
        ? kind === 'wave'
          ? finds + ' new fishing ' + (finds === 1 ? 'ground' : 'grounds')
          : kind === 'eruption'
            ? finds + ' ore ' + (finds === 1 ? 'deposit' : 'deposits')
            : finds + ' treasure ' + (finds === 1 ? 'cache' : 'caches')
        : '',
    ].filter(Boolean)
    return effects.join(' · ') || 'No damage to crews or cities'
  }
  const detail = summarize(full)
  const witnessed = visible ? tiles.map((c) => c.id).filter((at) => visible.has(at)) : undefined
  const records = (g.disasters ??= [])
  const report: Disaster = {
    ...(witnessed ? { witnessed, observed: witnessed.length ? summarize(known) : 'Beyond your sight' } : {}),
    id: (records[0]?.id ?? 0) + 1,
    kind,
    at: center.id,
    tiles: tiles.map((c) => c.id),
    amount,
    round: g.round,
    turn: g.turn,
    source: hand ? 'You' : 'World',
    detail,
    local,
    variant: Math.floor(rng() * 4294967296),
  }
  records.unshift(report)
  if (records.length > 48) records.length = 48
  return report
}
