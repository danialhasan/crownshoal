import { supportPlan } from './supportPlan.ts'
import { still, eyes, skipsSites, hull } from './unitRoles.ts'
import {
  adjacentIds, damage, dist, withinRadius, has, movementCost, fieldStops, maxHp, peace, range, replyRange, sheltered, stride, targets, traversable,
  type Cell, type Game, type Unit,
} from './rules.ts'
import type { Clan } from './rivals.ts'
import type { TaskGroup } from './groupOrders.ts'
import type { CommandStep } from './commandPlan.ts'

// Only an explicit Campaign can share out objectives. The caller supplies a
// frozen view and updates its simulated positions in the same order as dispatch.
export type Campaign = {
  g: Game
  p: number
  visible: Set<number>
  chart: Uint8Array
  rival?: Clan
  ready: Set<Unit>
  approaches: (foe: Unit, leaving: Unit) => number[]
  objectives: Cell[]
  reserved: Map<number, number>
}

type Option = {
  at: number
  finish: number
  enemy?: Unit
  score: number
  reason: string
  goal?: number
}

// The same deterministic model runs in previews, dispatch and self-play.
// These are preferences between legal moves. They grant no game bonuses.
const shared = {
  focus: 4,
}

const priorities = {
  conquest: {
    ...shared,
    site: 6, beacon: 12, capital: 3, occupied: 8, reserved: 0, enemy: 0, progress: 2.7,
    explore: -0.1, hold: 0, defend: 8, contest: 6, capture: 2, hit: 3.2, finish: 8, counter: 1.9,
    risk: 0.35, approaching: 0.3, lethal: 0, backline: 8, home: 14, together: 14, chest: 20,
    central: -0.25, rest: 2.5, nearby: 1, advance: 1.5, frontier: 0.65, shareSight: false, alongRoute: 0.08,
    civic: 7, spare: 4, selective: false, coast: 1, neutralTown: 14, proximity: 0, cover: 10, free: 0,
  },
  score: {
    ...shared,
    site: 18, beacon: 14, capital: 7, occupied: 8, reserved: 6, enemy: 14, progress: 2.5,
    explore: 1.2, hold: 0.25, defend: 10, contest: 9, capture: 5, hit: 2.5, finish: 14,
    counter: 2.4, risk: 0.05, approaching: 0.25, lethal: 6, backline: 6, home: 21, together: 22,
    chest: 1, central: 0.8, rest: 4, nearby: 1, advance: 1, frontier: 0.39, shareSight: true, alongRoute: 0.14,
    civic: 8, spare: 6, selective: true, coast: 0, neutralTown: 23, proximity: 2, cover: 10, free: -4,
  },
  beacon: {
    ...shared,
    site: 14, beacon: 29, capital: 13, occupied: 10, reserved: 1, enemy: 9, progress: 2.2,
    explore: 0.9, hold: -1, defend: 6, contest: 8, capture: 0, hit: 1.7, finish: 7, counter: 2.7,
    risk: 0.25, approaching: 0.3, lethal: 2, backline: 2, home: 18, together: 16, chest: 5,
    central: 1.4, rest: 2.75, nearby: 2.5, advance: 1.25, frontier: 0.14, shareSight: true, alongRoute: 0.14,
    civic: 8, spare: 8, selective: true, coast: -2, neutralTown: 8, proximity: 0, cover: 4, free: 4,
  },
}

export function campaignStep(
  ctx: Campaign, u: Unit, task: TaskGroup, leader: number, center: Cell, candidates: number[],
  returnOnly: boolean, preferred?: number, choices?: Set<number>,
): CommandStep {
  const { g, p, visible, objectives, reserved } = ctx
  const base = priorities[g.settings.mode]
  const value = ctx.rival ? { ...base } : base
  // Human Campaigns and the balanced lineup keep the original priorities.
  switch (ctx.rival) {
    case 'kestrel': value.neutralTown += 6; value.progress += 0.5; value.site += 3; break
    case 'forge': value.chest += 6; value.civic += 2; break
    case 'briar': value.coast -= 3; break
    case 'rook': value.home += 6; value.cover += 5; value.defend += 4; break
    case 'vesper': value.frontier += 0.3; value.shareSight = true; break
    case 'crown': value.finish += 3; value.contest += 3; break
  }
  const origin = g.cells[u.at]
  const chart = ctx.chart
  const vision = eyes(u,stride(g,u)) + (has(g,p,'trails') ? 1 : 0)
  const pending = origin.city && origin.owner !== p
  const rivals = g.units.filter(v => v.p !== p && !peace(g,p,v.p))
  const enemies = new Set(rivals.map(v => v.at))
  const occupied = new Set(g.units.filter(v => v.p === p && v !== u).map(v => v.at))
  const lights = g.settings.mode === 'beacon'
  const priority = (c: Cell) => c.beacon ? (lights ? value.beacon : -6) :
    g.settings.mode === 'conquest' && c.city?.capital != null ? value.capital : c.owner !== null ? value.enemy : 0
  const focus = (c: Cell) => c.id === center.id ? value.focus : 0
  const claim = (c: Cell) => !skipsSites(u.kind) && (!!c.city || c.beacon) && c.owner !== p

  // Check only sites this member could cover. Test rival paths with this
  // member removed, since even a successful melee strike can vacate a town.
  const watch = new Map<number, Unit[]>()
  const sites = candidates.map(id => g.cells[id]).filter(c => c.owner === p && (c.city || (lights && c.beacon)))
  for (const v of rivals) {
    if (v.p < 0 || skipsSites(v.kind)) continue
    const nearby = sites.filter(c => dist(g.cells[v.at],c) <= stride(g,v) && traversable(v.kind,c))
    if (!nearby.length) continue
    const paths = ctx.approaches(v,u)
    for (const c of nearby) if (paths.includes(c.id)) {
      const threats = watch.get(c.id) ?? []
      threats.push(v)
      watch.set(c.id, threats)
    }
  }
  // A nearby prize cannot justify walking the last guard out of our
  // capital. The watch checks real paths after removing this exact unit.
  const guardingCapital = origin.city?.capital === p && origin.owner === p && watch.has(origin.id)
  const relief = (c: Cell) => c.city?.capital === p ? value.home : c.beacon ? 13 : value.backline

  // Prefer concentrating fire on one defender over trading with several.
  const strikes = new Map<Unit,number>()
  const assists = new Map<Unit, number[]>()
  function support(v: Unit) {
    if (strikes.has(v)) return strikes.get(v)!
    let power = 0
    for (const ally of ctx.ready) {
      if (ally.manual || (ally.engagement === 'return' && !task.division?.roe)) continue
      const from = g.cells[ally.at], immobile = still(ally.kind) || (from.city && from.owner !== p)
      if (dist(from,g.cells[v.at]) > range(g,ally,v) + (immobile ? 0 : stride(g,ally))) continue
      if (value.selective && dist(from,g.cells[v.at]) > range(g,ally,v)) {
        // The board stays fixed until this member's choice is complete.
        let paths = assists.get(ally)
        if (!paths) assists.set(ally, paths = ctx.approaches(ally,u))
        const canHelp = paths.some(id => {
          const near = g.cells[id]
          return !fieldStops(g,near,ally) && dist(near,g.cells[v.at]) <= range(g,ally,v)
        })
        if (!canHelp) continue
      }
      power += damage(g,ally,v)
    }
    strikes.set(v,power)
    return power
  }

  // Share objectives softly. Additional members may still converge on a
  // valuable or contested site when there is no better alternative.
  let goal: Cell | undefined, best = -Infinity
  for (const c of objectives) {
    if ((c.owner === p && !enemies.has(c.id)) || occupied.has(c.id) ||
        (c.owner !== null && peace(g,p,c.owner))) continue
    if (!traversable(u.kind,c) && !hull(u.kind)) continue
    const score = priority(c) + (c.owner === p ? value.occupied : 0) + focus(c) -
      value.progress * dist(origin,c) - value.reserved * (reserved.get(c.id) ?? 0)
    const coastal = ctx.rival === 'briar' && c.city &&
      adjacentIds(g, c).some(id => chart[id] && g.cells[id].terrain === 'sea')
    const total = score + (enemies.has(c.id) ? -value.free : 0) + (coastal ? 5 : 0)
    if (total > best) { best = total; goal = c }
  }
  const startDistance = goal ? dist(origin,goal) : 0
  const line = (c: Cell) => goal ? Math.hypot(c.q - goal.q, c.r - goal.r) : 0
  const startLine = line(origin)
  const options: Option[] = []
  // The division can share projected discoveries to reduce overlap.
  // No terrain or units behind the fog enter the score.
  const fresh = new Map<number,number>()
  const survey = (c: Cell) => {
    if (!fresh.has(c.id)) {
      let newTiles = 0
      for (const id of withinRadius(g,c,vision)) if (!chart[id]) newTiles++
      fresh.set(c.id,newTiles)
    }
    return fresh.get(c.id)!
  }
  const crew = g.units.filter(ally => ally.p === p && ally !== u)
  const together = (c: Cell) => crew.some(ally => dist(c,g.cells[ally.at]) <= 2)
  const benefit = supportPlan(g,u)
  const initial = together(origin)
  const obstructed = (c: Cell) => c.terrain === 'sea' && !has(g,p,'sailing') && movementCost(g,u,c) > 1
  const startCost = obstructed(origin)

  // A candidate may finish one tile beyond its chosen destination. Rule
  // out only rivals that cannot reach any such tile. Keep the original
  // iteration and arithmetic order, including the wounded rival adjustment.
  let radius = 0
  for (const at of candidates) radius = Math.max(radius, dist(origin, g.cells[at]))
  const nearbyRivals: { unit: Unit; cell: Cell; reach: number; approach: number }[] = []
  for (const v of rivals) {
    const cell = g.cells[v.at], reach = range(g,v,u)
    const approach = still(v.kind) ? reach : reach + stride(g,v)
    if (dist(origin,cell) <= approach + radius + 1) nearbyRivals.push({ unit: v, cell, reach, approach })
  }

  for (const at of candidates) {
    if (guardingCapital && at !== u.at) continue
    const cell = g.cells[at], moving = at !== u.at
    const piece = { ...u, at, moved: moving, protectedByTower: sheltered(g,cell,p) }

    // Evaluate the tile the unit will actually finish on. After a fight,
    // remove a defeated rival or use its reduced HP for the next reply.
    function forecast(finish: number, opponent?: Unit, hit = 0, back = 0) {
      const dest = g.cells[finish]
      let score = goal ? (startDistance - dist(dest,goal)) * value.progress : 0
      if (claim(dest)) score += value.site + priority(dest) + focus(dest)
      if (watch.has(finish)) score += relief(dest)
      else if (dest.owner === p && dest.city && !pending) score -= 1
      if (opponent && hit >= opponent.hp) for (const [id, attackers] of watch) {
        if (id !== finish && attackers.includes(opponent)) score += relief(g.cells[id]) / attackers.length
      }
      if (dest.chest) score += value.chest
      if (finish !== u.at && !goal) score += dist(origin,dest)
      if (goal) score += value.advance * (startLine - line(dest))
      if (!goal || !lights) {
        let unknown = 0
        for (const id of adjacentIds(g,dest)) if (chart[id] !== 1) unknown++
        score += unknown * (goal ? value.explore : value.nearby)
        if (!goal) score -= value.central * Math.hypot(dest.q,dest.r)
      }
      if (finish !== u.at) {
        if (startCost !== obstructed(dest)) score += startCost ? value.coast : -value.coast
        score += (goal ? value.alongRoute : value.frontier) * survey(dest)
        if (rivals.length && value.proximity) score += (Number(together(dest)) - Number(initial)) * value.proximity
        if (dest.city && dest.owner === null) score += value.neutralTown
      }
      if (finish === u.at) score += value.hold
      const after = finish === at ? piece : { ...piece, at: finish, protectedByTower: sheltered(g,dest,p) }
      let danger = 0
      for (const { unit: v, cell: from, reach, approach } of nearbyRivals) {
        const d = dist(dest,from)
        if (d > approach || (v === opponent && hit >= v.hp)) continue
        const foe = v === opponent ? { ...v, hp: v.hp - hit } : v
        if (d <= reach) danger += damage(g,foe,after)
        else danger += value.approaching * damage(g,foe,after)
      }
      if (benefit) score += benefit.value(dest,danger,survey(dest))
      score -= value.risk * danger
      if (!danger && !opponent && dest.city && dest.owner === p && crew.length < 3) score -= value.civic
      if (value.cover && watch.has(u.at) && finish !== u.at && watch.get(u.at)!.some(v => v !== opponent || hit < v.hp)) score -= value.cover
      if (!moving && !opponent) score += value.rest * Math.min(2, maxHp(g,u) - u.hp)
      if (opponent && hit < opponent.hp && danger + back >= u.hp && !claim(dest)) score -= value.spare
      if (danger >= u.hp - back) {
        score -= value.lethal
        if (dest.city && claim(dest)) score -= value.site * 0.6
      }
      return score
    }
    const reason = pending ? 'Hold the pending town claim.' :
      claim(cell) ? (cell.beacon ? 'Claim a beacon.' : 'Claim an open town.') :
      watch.has(at) ? 'Block a visible approach to ' + (cell.city?.name ?? 'the beacon') + '.' :
      guardingCapital ? 'Guard the threatened capital.' :
      benefit?.reason(cell) || (!moving ? 'Hold position.' : goal ? 'Advance toward an open objective.' : 'Explore the edge of the chart.')
    options.push({ at, finish: at, score: forecast(at), reason, goal: claim(cell) || watch.has(at) ? at : goal?.id })
    if (returnOnly || (moving && (still(u.kind) || fieldStops(g,cell,u)))) continue
    for (const enemy of targets(g,piece)) {
      if (!visible.has(enemy.at)) continue
      const target = g.cells[enemy.at]
      if (task.fire === 'objective' && dist(target,center) > task.radius) continue
      const hit = damage(g,piece,enemy), killed = hit >= enemy.hp
      const finish = killed && range(g,piece) === 1 && traversable(u.kind,target) ? enemy.at : at
      if (finish !== at && (pending || claim(cell) || (guardingCapital && rivals.length > 1))) continue
      const back = !killed && dist(cell,target) <= replyRange(g,enemy)
        ? damage(g,{ ...enemy, hp: enemy.hp - hit },piece) : 0
      if (back >= u.hp) continue
      const guard = target.owner === p && target.city
      const combined = !killed && support(enemy) + hit >= enemy.hp
      const points = (target.city && target.owner !== p ? value.capture : 0) +
        (combined ? value.together + (target.city?.capital != null ? 8 : 0) : 0) +
        value.hit * Math.min(hit,enemy.hp) + (killed ? value.finish : 0) +
        (guard ? value.defend + (killed ? relief(target) : 0) : target.city || target.beacon ? value.contest : 0) - value.counter * back
      if (points <= 0) continue
      options.push({
        at, finish, enemy, score: forecast(finish,enemy,hit,back) + points,
        reason: guard ? (killed ? 'Recover a threatened town.' : 'Weaken the occupying unit.') : killed ? 'Finish an exposed rival.' : 'Support the campaign.',
        goal: claim(g.cells[finish]) ? finish : goal?.id,
      })
    }
  }

  // A designated rival can only replace an existing attack with
  // identical staging and arrival tiles. It cannot redirect the campaign.
  let pick = options.reduce((a,b) => b.score > a.score ? b : a)
  if (pick.enemy && (preferred !== undefined || choices)) for (const alt of options) {
    if (!alt.enemy || alt.enemy.p < 0 || alt.at !== pick.at || alt.finish !== pick.finish) continue
    choices?.add(alt.enemy.id)
    if (preferred === alt.enemy.id) pick = { ...alt, reason: 'Act on the division priority.' }
  }
  const row: CommandStep = { leader, id: u.id, from: u.at, reason: pick.reason }
  if (pick.at !== u.at) row.move = pick.at
  if (pick.enemy) row.attack = pick.enemy.at
  if (pick.finish !== pick.at) row.finish = pick.finish
  if (pick.goal !== undefined) {
    row.goal = pick.goal
    reserved.set(pick.goal, (reserved.get(pick.goal) ?? 0) + 1)
  }
  if (pick.finish !== u.at && value.shareSight) {
    for (const id of withinRadius(g,g.cells[pick.finish],vision)) if (!chart[id]) chart[id] = 2
  }
  return row
}
