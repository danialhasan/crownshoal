import {
  apply, canField, canSee, cityProductionIssue, dist, harvestCost, housingCost, resources, RuleError, territory, trainCost, trainQueued, troops,
  type Action, type Game, type Kind, type Production, type Project,
} from './rules.ts'
import { special } from './unitRoles.ts'
import { works, wallCost } from './works.ts'

export const queueLimit = 12

function require(value: unknown, message: string): asserts value {
  if (!value) throw new RuleError(message)
}

function uniqueBuilt(g: Game, p: number, city: number, o: Project): boolean {
  return (o.type === 'construct' || o.type === 'district') && g.cells.some(c =>
    c.built === city && g.players[p].seen.includes(c.id) && canSee(g, p, c) &&
    (o.type === 'construct' ? c.work === o.work : c.district === o.district))
}

// Retire only observable completion or permanent site replacement. Ordinary
// blockers (occupation, borders, funds, research and district slots) can recover.
function retired(g: Game, p: number, city: number, o: Project): boolean {
  const home = g.cells[city]
  // Growth is already fulfilled at the population cap, even when its site is
  // temporarily out of sight. Never discard a Windmill: it can still earn gold.
  if ((o.type === 'housing' || o.type === 'build') && home?.owner === p &&
      home.city && home.city.pop >= 5 && canSee(g, p, home)) return true
  const c = g.cells[o.at]
  if (!c || !g.players[p].seen.includes(c.id) || !canSee(g, p, c)) return false
  switch (o.type) {
    case 'wall': return !!c.city?.wall
    case 'factory': return !!c.city?.factory
    case 'construct': case 'district':
      return c.built !== undefined || !!c.city || !!c.beacon || uniqueBuilt(g, p, city, o)
    case 'build': return c.built !== undefined || !!c.city || !!c.beacon
    default: return false
  }
}

// Rebuild every order from an allowlist; client fields never become executable state.
function project(g: Game, p: number, at: number, value: unknown): Project {
  require(value !== null && typeof value === 'object', 'Choose a production order.')
  const o = value as Record<string, unknown>
  require(Number.isInteger(o.at) && g.cells[o.at as number], 'Choose a tile on this map.')
  const target = g.cells[o.at as number]
  require(g.players[p].seen.includes(target.id) && canSee(g, p, target), 'Move closer to see this site.')
  if (o.type === 'construct' || o.type === 'district' || o.type === 'build')
    require(!target.city && !target.beacon && !target.chest && target.built === undefined, 'Choose an undeveloped project site.')
  switch (o.type) {
    case 'train':
      require(o.at === at && typeof o.kind === 'string' && Object.hasOwn(troops, o.kind) && (!special(o.kind) || canField(g,o.kind as Kind)), 'Choose a unit for this city.')
      return { type: 'train', at, kind: o.kind as Kind }
    case 'factory': case 'wall': case 'housing':
      require(o.at === at, 'This order must belong to this city.')
      require(o.type !== 'factory' || !target.city!.factory, 'This city already has a factory.')
      require(o.type !== 'wall' || !target.city!.wall, 'This city already has a palisade.')
      return { type: o.type, at }
    case 'construct':
      require(typeof o.work === 'string' && o.work !== 'fob' && Object.hasOwn(works, o.work), 'Choose a city building. Forward bases are built immediately.')
      require(!target.city && territory(g, target)?.id === at && territory(g, target)?.owner === p, 'Choose a site belonging to this city.')
      return { type: 'construct', at: target.id, work: o.work as Extract<Project, { type: 'construct' }>['work'] }
    case 'district':
      require(o.district === 'market' || o.district === 'tower', 'Choose a district.')
      require(!target.city && territory(g, target)?.id === at && territory(g, target)?.owner === p, 'Choose a site belonging to this city.')
      return { type: 'district', at: target.id, district: o.district }
    case 'build':
      require(o.city === at && !!target.resource && !target.city && dist(target, g.cells[at]) <= 2 && territory(g, target)?.owner === p, 'Choose a resource for this city.')
      return { type: 'build', at: target.id, city: at }
    default:
      throw new RuleError('That action cannot be queued.')
  }
}

export function editQueue(g: Game, p: number, a: Extract<Action, { type: 'enqueue' | 'queue' }>): void {
  const me = g.players[p]
  require(g.settings.strongholds === true, 'Production queues require Strongholds.')
  require(me && !me.bot && !me.out && g.winner === null && g.active === p, 'Only the active human player can edit production.')
  const c = g.cells[a.at]
  require(Number.isInteger(a.at) && c?.city && c.owner === p, 'Choose your city.')
  const existing = me.production?.find(q => q.at === a.at)
  // Validate a detached copy first, including indices, so a rejected request changes nothing.
  const q: Production = existing
    ? { ...existing, items: [...existing.items] }
    : { at: a.at, items: [], round: g.round }
  if (a.type === 'enqueue') {
    const order = project(g, p, a.at, a.order)
    require(!uniqueBuilt(g, p, a.at, order), 'This city already has this project.')
    require(a.repeat === undefined || typeof a.repeat === 'boolean', 'Choose a valid repeat setting.')
    if (a.repeat) {
      require(order.type === 'train', 'Only units can repeat.')
      q.repeat = order.kind
    } else {
      const fixed = (o: Project) => o.type !== 'train' && o.type !== 'housing'
      if (fixed(order)) {
        require(!q.items.some(item =>
          (order.type === 'construct' && item.type === 'construct' && order.work === item.work) ||
          (order.type === 'district' && item.type === 'district' && order.district === item.district)),
        'This city already has this project queued.')
        require(!(me.production ?? []).some(queue => queue.items.some(item => fixed(item) && item.at === order.at &&
          (item.type === order.type || !g.cells[order.at].city))), 'This project site is already queued.')
      }
      require(q.items.length < queueLimit, `A city can queue up to ${queueLimit} orders.`)
      q.items.push(order)
    }
  } else {
    switch (a.op) {
      case 'pause': q.paused = true; break
      case 'resume': q.paused = false; break
      case 'stop': delete q.repeat; break
      case 'clear': q.items = []; delete q.repeat; break
      case 'drop': case 'up': {
        require(Number.isInteger(a.index) && a.index! >= 0 && a.index! < q.items.length, 'Choose an order in this queue.')
        const i = a.index!
        if (a.op === 'drop') q.items.splice(i, 1)
        else {
          require(i > 0, 'This order is already first.')
          ;[q.items[i - 1], q.items[i]] = [q.items[i], q.items[i - 1]]
        }
        break
      }
      default: throw new RuleError('Choose a queue operation.')
    }
  }
  delete q.problem
  if (existing) Object.assign(existing, q)
  else (me.production ??= []).push(q)
  // Object.assign does not remove optional fields removed from the detached copy.
  if (existing && q.repeat === undefined) delete existing.repeat
  if (existing) delete existing.problem
}

export function projectLabel(_g: Game, o: Project): string {
  switch (o.type) {
    case 'train': return troops[o.kind]?.name ?? 'Unit'
    case 'construct': return works[o.work].name
    case 'district': return o.district === 'market' ? 'Market' : 'Watchtower'
    case 'factory': return 'Factory'
    case 'wall': return 'Palisade'
    case 'housing': return 'Housing'
    case 'build': return _g.cells[o.at]?.resource ? resources[_g.cells[o.at].resource!][0] : 'Resource development'
  }
}

export function projectCost(g: Game, p: number, o: Project): number {
  switch (o.type) {
    case 'train': return trainCost(g, p, o.kind)
    case 'construct': return works[o.work].cost
    case 'wall': return wallCost
    case 'factory': return 6
    case 'district': return 4
    case 'housing': return housingCost
    case 'build': {
      const c = g.cells[o.at], town = g.cells[o.city]
      return c?.resource && town?.city ? harvestCost(g, c, town) : 0
    }
  }
}

export function runProduction(g: Game, p: number): void {
  const me = g.players[p]
  if (g.settings.strongholds !== true || !me || me.bot || me.out || g.winner !== null || g.active !== p) return
  const queues = (me.production ?? []).filter(q => g.cells[q.at]?.city && g.cells[q.at].owner === p)
  const ordered = [...queues].sort((a, b) => a.at - b.at)
  const fair = g.settings.fairOrders === true
  function rotate(list: Production[]) {
    const offset = list.length ? Math.max(0, g.round - 1) % list.length : 0
    return [...list.slice(offset), ...list.slice(0, offset)]
  }
  const eligible = (fair ? ordered : rotate(ordered)).filter(q => q.round !== g.round)
  // Mark even paused/empty towns, so resuming or editing never produces twice this round.
  for (const q of eligible) q.round = g.round
  // Clean before ranking: a repeat behind a fulfilled order is still a repeat.
  for (const q of eligible) {
    if (q.paused) continue
    while (q.items.length && retired(g, p, q.at, q.items[0])) {
      q.items.shift()
      delete q.problem
    }
  }
  // Rotate ties within each priority. Only successes move to the back, so
  // a blocked order cannot donate its place to the next town every round.
  function rank(list: Production[]) {
    if (!fair) return list
    return rotate(list.filter(q => !q.paused && (q.items.length || q.repeat)))
      .sort((a, b) => (a.lastServed ?? 0) - (b.lastServed ?? 0))
  }
  let sequence = fair ? queues.reduce((n, q) => Math.max(n, q.lastServed ?? 0), 0) : 0
  const priority = [...rank(eligible.filter(q => q.items.length)), ...rank(eligible.filter(q => !q.items.length))]
  for (const q of priority) {
    if (g.winner !== null || me.out) break
    if (q.paused || (!q.items.length && !q.repeat)) continue
    const c = g.cells[q.at]
    try {
      const issue = cityProductionIssue(g, c)
      require(!issue, issue!)
      const order = project(g, p, q.at, q.items[0] ?? { type: 'train', at: q.at, kind: q.repeat })
      if (order.type === 'train') trainQueued(g, p, c, order.kind)
      else apply(g, p, order)
      if (q.items.length) q.items.shift()
      if (fair) q.lastServed = ++sequence
      q.last = projectLabel(g, order)
      delete q.problem
    } catch (error) {
      if (!(error instanceof RuleError)) throw error
      q.problem = error.message
    }
  }
}
