import { RuleError, type Game, type Unit } from './rules.ts'
import { policies, type Policy, type TaskGroup } from './groupOrders.ts'

export type Division = { name: string; mode: 'auto' | 'review' | 'paused'; cities: number[]; roe?: Policy; reserves?: true }

export function validateDivision(g: Game, p: number, group: TaskGroup, input: Division): Division {
  const name = typeof input?.name === 'string' ? input.name.trim() : ''
  if (!name || [...name].length > 24 || !/^[\p{L}\p{N}\p{P} ]+$/u.test(name) || /[<>]/.test(name))
    throw new RuleError('Use a name of up to 24 letters, numbers, spaces or punctuation.')
  if (!['auto', 'review', 'paused'].includes(input.mode)) throw new RuleError('Choose a division mode.')
  if (input.roe !== undefined && (typeof input.roe !== 'string' || !Object.hasOwn(policies, input.roe)))
    throw new RuleError('Choose a division rule of engagement.')
  const others = (g.players[p].groups ?? []).filter(m => m.id !== group.id && m.division)
  if (others.some(m => m.division!.name.toLowerCase() === name.toLowerCase()))
    throw new RuleError('Choose a different division name.')
  if (input.reserves !== undefined) {
    if (input.reserves !== true || group.job !== 'campaign')
      throw new RuleError('Only a Campaign division can accept recruits from unlinked cities.')
    if (others.some(m => m.division?.reserves))
      throw new RuleError('Another division already accepts recruits from unlinked cities.')
  }
  const linked = new Set(others.flatMap(m => m.division!.cities))
  if (!Array.isArray(input.cities) || new Set(input.cities).size !== input.cities.length ||
      input.cities.some(at => !Number.isSafeInteger(at) || !g.cells[at]?.city || g.cells[at].owner !== p || linked.has(at)))
    throw new RuleError('Choose your own cities, each linked to one division.')
  return { name, mode: input.mode, cities: input.cities.slice(), ...(input.reserves ? { reserves: true } : {}), ...(input.roe ? { roe: input.roe } : {}) }
}

// Remove the link at the moment of loss, so recapture never silently reenables it.
export function releaseDivisionCity(g: Game, at: number) {
  for (const p of g.players) for (const group of p.groups ?? [])
    if (group.division?.cities.includes(at))
      group.division.cities = group.division.cities.filter(city => city !== at)
}

// Training is the only automatic membership source. Existing troops never move
// between groups, and recruitment preserves all readiness and action flags.
export function recruitDivision(g: Game, p: number, city: number, unit: Unit) {
  if (!g.settings.strongholds || g.players[p].bot || g.players[p].out ||
      !g.cells[city]?.city || g.cells[city].owner !== p || unit.p !== p ||
      unit.manual) return
  const groups = g.players[p].groups ?? []
  if (groups.some(group => group.members.includes(unit.id))) return
  // Explicit links always win. A standing Campaign may accept newly produced
  // units from other cities only when the player opted in to reinforcements.
  const active = (m: TaskGroup) => m.members.some(id => g.units.some(u => u.p === p && u.id === id))
  const linked = groups.find(m => m.division?.cities.includes(city))
  if (linked && !active(linked)) return
  const group = linked ?? groups.find(m => m.job === 'campaign' && m.division?.reserves &&
    m.division.mode !== 'paused' && active(m))
  if (group) {
    group.members = [...group.members, unit.id].sort((a, b) => a - b)
    return
  }
}
