import {
  army, berth, canField, cities, dist, has, needsFactory, peace, sightMask, trainCost, troops,
  type Cell, type Game, type Kind, type Tech,
} from './rules.ts'
import { hull, supportOnly, takesLand, wing } from './unitRoles.ts'
import { clans, type Clan } from './rivals.ts'

type Strategy = {
  develop: number; recruit: number; factory: number; tower: number
  research: Tech[]
  preference: Partial<Record<Kind, number>>
}

// Spending preferences are percentages, unit preferences are relative weights.
// These never change what a house can see, how much it earns or what a unit costs.
const balanced: Strategy = {
  develop: 42, recruit: 72, factory: 42, tower: 40,
  research: ['trade', 'trails', 'tactics', 'drill'], preference: {},
}
const strategies: Record<Clan, Strategy> = {
  kestrel: {
    develop: 22, recruit: 87, factory: 25, tower: 20,
    research: ['trails', 'riding', 'trade', 'raiding', 'tactics'],
    preference: { rider: 5, scout: 3, corsair: 3, tank: 2 },
  },
  forge: {
    develop: 78, recruit: 50, factory: 76, tower: 18,
    research: ['trade', 'masonry', 'guilds', 'farms', 'tactics'],
    preference: { engineer: 4, tank: 3, artillery: 3, recovery: 2 },
  },
  briar: {
    develop: 38, recruit: 74, factory: 72, tower: 30,
    research: ['sailing', 'trade', 'hulls', 'fleet', 'trails'],
    preference: { battleship: 10, destroyer: 10, corsair: 3, plane: 2 },
  },
  vesper: {
    develop: 24, recruit: 57, factory: 84, tower: 30,
    research: ['trails', 'tactics', 'drill', 'steel', 'riding', 'lore'],
    preference: { drone: 5, awacs: 7, railgun: 5, jet: 5, plane: 3 },
  },
  rook: {
    develop: 40, recruit: 75, factory: 38, tower: 95,
    research: ['tactics', 'drill', 'trade', 'masonry', 'farms', 'stores'],
    preference: { guard: 4, ranger: 3, skyguard: 4, breaker: 2, artillery: 2 },
  },
  crown: { ...balanced, preference: { ranger: 2, rider: 2 } },
}

export function rivalStrategy(g: Game) {
  const p = g.active, seat = g.players[p], choice = g.settings.rivals
  const selected = choice && choice !== 'classic' && choice !== 'mixed' ? choice : undefined
  // Replacements have no starting rival badge. Their style must be stable on reload.
  const style = seat.rival ?? selected ?? (choice === 'mixed' ? clans[(g.seed + p) % clans.length] : undefined)
  const base = style ? strategies[style] : balanced
  if (style !== 'crown') return { ...base, style }
  const visible = sightMask(g, p), towns = cities(g, p)
  const foes = g.units.filter(u => u.p >= 0 && u.p !== p && visible.has(u.at) && !peace(g, p, u.p))
  const danger = foes.some(u => towns.some(c => dist(g.cells[u.at], c) <= 3))
  const air = foes.some(u => wing(u.kind)), armor = foes.some(u => u.kind === 'tank')
  return {
    ...base, style, develop: danger ? 12 : 58, tower: danger ? 94 : 24,
    research: air || armor ? ['tactics', 'drill', 'trade'] as Tech[] : base.research,
    preference: { ...base.preference, guard: danger ? 4 : 1, skyguard: air ? 8 : 1, breaker: armor ? 8 : 1 },
  }
}

const weights: Record<Kind, number> = {
  scout: 3, corsair: 2, guard: 7, ranger: 8, rider: 8, titan: 11, tank: 11, breaker: 5,
  artillery: 7, battleship: 7, plane: 6, engineer: 5, recovery: 2, skyguard: 4, railgun: 5,
  drone: 2, awacs: 2, jet: 6, destroyer: 6, mage: 4,
}
const kinds = Object.keys(weights) as Kind[]

// Draw once from the legal, affordable choices. No earlier branch can shadow
// a whole class, and support purchases cannot crowd out the last town taker.
export function recruit(g: Game, city: Cell, strategy: Strategy, roll: number): Kind | undefined {
  const p = g.active, units = army(g, p), gold = g.players[p].gold
  const ground = units.filter(u => takesLand(u.kind)).length
  const support = units.filter(u => supportOnly(u.kind)).length
  const needGround = ground < 2 || ground * 2 <= units.length
  const port = !needGround && city.city?.factory && berth(g, city)
  const options: { kind: Kind; total: number }[] = []
  let total = 0
  for (const kind of kinds) {
    if (!canField(g, kind) || !has(g, p, troops[kind].tech) || trainCost(g, p, kind) > gold ||
        (needsFactory(kind) && !city.city?.factory) || (hull(kind) && !port)) continue
    if (needGround && !takesLand(kind)) continue
    if (supportOnly(kind) && support * 5 >= units.length) continue
    const copies = units.filter(u => u.kind === kind).length
    total += weights[kind] * (strategy.preference[kind] ?? 1) / (1 + copies * 0.5)
    options.push({ kind, total })
  }
  return options.find(option => roll * total < option.total)?.kind
}
