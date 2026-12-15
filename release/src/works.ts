import { takesLand } from './unitRoles.ts'
import {
  around, canSee, cities, dist, freeSite, landmarks, nearby, on, territory,
  type Cell, type Game, type Kind, type Work,
} from './rules.ts'

export const works = {
  mill: { name: 'Windmill', cost: 3, tip: '+1 population up to 5. Earn 1 gold each turn beside a local orchard or sawmill.' },
  harbor: { name: 'Harbor', cost: 4, tip: '+1 gold each turn on shallow water, or +2 beside a local fishery.' },
  library: { name: 'Library', cost: 6, tip: 'All research costs 1 less gold. Libraries stack down to 2 gold per discovery.' },
  barracks: { name: 'Barracks', cost: 5, tip: 'Support 2 more units anywhere in your kingdom.' },
  infirmary: { name: 'Infirmary', cost: 5, tip: 'Restore 2 HP within 1 tile as your turn ends, even after action. One treatment per unit.' },
  fob: { name: 'Forward base', cost: 5, tip: 'Train Scouts, Guards or Rangers here using the home city’s training slot. Reveals adjacent tiles.' },
} as const satisfies Record<Work, { name: string; cost: number; tip: string }>
export const workKinds = Object.keys(works) as Work[]
export const wallCost = 2
export const wallTip = 'The next occupier spends a turn breaking the gate before they can take this city. Rebuild once the city is clear.'
export const forwardKinds: Kind[] = ['scout', 'guard', 'ranger']

export function wallIssue(g: Game, city: Cell, p: number): string | undefined {
  if (!g.settings.strongholds || !city?.city || city.owner !== p) return 'Choose one of your cities.'
  if (city.city.wall) return 'This city already has a palisade.'
  if (city.city.securing) return 'Secure the city first.'
  const u = on(g, city.id)
  if (u && u.p !== p) return 'Clear the occupier before raising a gate.'
}

export function baseFor(g: Game, c: Cell, p: number) {
  const home = territory(g, c)
  if (home) return home.owner === p && dist(home, c) >= 2 && !home.city?.securing ? home : undefined
  if (c.control !== undefined && c.control !== p) return undefined
  const candidates = cities(g, p).filter(city => !city.city!.securing && dist(city, c) >= 2 && dist(city, c) <= 4)
    .sort((a, b) => dist(a, c) - dist(b, c) || a.id - b.id)
  const nearest = candidates[0]
  if (g.settings.fairOrders !== true || candidates.length < 2) return nearest
  // A neutral site may choose among tied homes only. Keep the original
  // rejection reason if none is available, never bypass a nearer home.
  const free = candidates.filter(city => {
    if (dist(city, c) !== dist(nearest, c)) return false
    const guard = on(g, city.id)
    return (!guard || guard.p === p) && !landmarks(g).works.some(b => b.built === city.id && b.work === 'fob')
  })
  return free.length ? free[(g.round - 1 + c.id) % free.length] : nearest
}

// A town considers several projects on a single position. Its temporary
// lookup expires before the selected order goes through normal validation.
type Survey = { seen: Pick<Set<number>, 'has'>; visible: Pick<Set<number>, 'has'> }
export function workIssue(g: Game, c: Cell, p: number, kind: Work, survey?: Survey): string | undefined {
  if (!g.settings.strongholds || !Object.hasOwn(works, kind) || !c || !g.players[p]) return 'Choose a building.'
  if (survey ? !survey.seen.has(c.id) || !survey.visible.has(c.id) :
      !g.players[p].seen.includes(c.id) || !canSee(g, p, c)) return 'Move closer to see this site.'
  if (g.settings.minefields && c.field !== undefined) return 'Clear this minefield first.'
  if (c.city || c.beacon || c.chest || c.built !== undefined) return 'Use an open tile.'
  const base = kind === 'fob'
  if (base) {
    const u = on(g, c.id)
    if (u?.p !== p || !takesLand(u.kind) || c.terrain === 'sea')
      return 'Move a ground unit onto open land.'
    if (c.resource) return 'Choose a tile without a resource.'
  } else if (!freeSite(g, c, p)) return 'Choose unoccupied ground inside your borders.'
  const city = base ? baseFor(g, c, p) : territory(g, c)
  if (!city?.city || city.owner !== p) return base ? 'Stand on friendly or neutral land 2–4 tiles from a secured city.' : 'Choose a tile in your borders.'
  if (city.city.securing) return 'Secure the city first.'
  const occupier = on(g, city.id)
  if (occupier && occupier.p !== p) return 'Clear the occupier at home first.'
  if (c.resource && city.city.pop < 5) return 'Keep this resource for population growth.'
  if (kind === 'harbor') {
    if (c.terrain !== 'sea' || c.deep) return 'Harbors need shallow water.'
  } else if (c.terrain === 'sea') return 'Choose a land tile.'
  if (landmarks(g).works.some(b => b.built === city.id && b.work === kind))
    return city.city.name + ' already has this building.'
}

export function workSites(g: Game, city: Cell, kind: Work, survey?: Survey): Cell[] {
  if (!city?.city || city.owner === null || !g.settings.strongholds || kind === 'fob') return []
  const p = city.owner
  // Reject an unavailable project once per town, before asking the full
  // visibility and occupancy rules about its individual building sites.
  if (city.city.securing || landmarks(g).works.some(b => b.built === city.id && b.work === kind)) return []
  return nearby(g, city).filter(site => site.built === undefined && !site.city && !site.beacon && !site.chest &&
    (site.terrain === 'sea') === (kind === 'harbor') && territory(g, site)?.id === city.id && !workIssue(g, site, p, kind, survey))
}

export function workCount(g: Game, p: number, kind: Work) {
  if (!g.settings.strongholds) return 0
  let count = 0
  for (const c of landmarks(g).works)
    if (c.work === kind && g.cells[c.built!]?.owner === p) count++
  return count
}
export function workValue(g: Game, c: Cell, kind: Work) {
  if (kind !== 'harbor' && kind !== 'mill') return 0
  const parent = c.built ?? territory(g, c)?.id
  if (parent === undefined) return 0
  const bonus = around(g, c).some(b => b.built === parent && !b.district && !b.work &&
    (kind === 'harbor' ? b.resource === 'fish' : b.resource === 'fruit' || b.resource === 'timber'))
  return Number(bonus) + Number(kind === 'harbor')
}
export function workIncome(g: Game, city: Cell) {
  let total = 0
  if (g.settings.strongholds)
    for (const c of nearby(g, city))
      if (c.work && c.built === city.id) total += workValue(g, c, c.work)
  return total
}
export function clinicBonus(g: Game, c: Cell, p: number) {
  return g.settings.strongholds && [c, ...around(g, c)].some(
    b => b.work === 'infirmary' && g.cells[b.built!]?.owner === p,
  ) ? 2 : 0
}

export function fobIssue(g: Game, c: Cell, p: number): string | undefined {
  if (!g.settings.strongholds || c?.work !== 'fob') return 'Choose a forward base.'
  const home = g.cells[c.built!]
  if (!home?.city || home.owner !== p) return 'This base belongs to another house.'
  if (home.city.securing) return 'Secure the home city first.'
  if (home.city.trained) return 'The home city has trained this turn.'
  const guard = on(g, home.id)
  if (guard && guard.p !== p) return 'Clear the occupier at home first.'
  if (on(g, c.id)) return 'Clear the base to recruit here.'
}
