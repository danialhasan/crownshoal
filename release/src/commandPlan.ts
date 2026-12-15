import { hasPriority } from './unitRoles.ts'
import { hasRoster } from './unitRoles.ts'
import { hasCoverRules, wing, takesLand, skipsSites, still } from './unitRoles.ts'
import type { Clan } from './rivals.ts'
import { campaignStep, type Campaign } from './campaign.ts'
import { travelPlan, canLand } from './travelPlan.ts'
import { blankBoard } from './blankBoard.ts'
import {
  airShield, around, adjacentIds, canSee, charted, damage, dist, fieldStops, maxHp, movementCost, peace, range, replyRange, sheltered, sight, stride, targets,
  traversable, type Cell, type Game, type Unit,
} from './rules.ts'

import { taskMembers, type TaskGroup } from './groupOrders.ts'
import { usefulFieldClear } from './townBot.ts'

export type CommandStep = {
  leader: number; id: number; from: number; goal?: number; finish?: number; move?: number; attack?: number; ifPresent?: number; clearField?: number; reason: string
}


// Limit every path, threat and combat forecast to the original visible position.
// A move may reveal more on the server, but it must not change an approved preview.
function position(g: Game, p: number, visible: Set<number>, uncertain: Set<number>, blank: readonly Cell[]): Game {
  const cells = blank.slice()
  for (const id of visible) {
    const c = g.cells[id]
    const tile = cells[id] = { ...c }
    if (c.city) tile.city = { ...c.city }
    if (fieldStops(g, c, { p, kind: 'tank' } as Unit)) tile.jurisdiction = c.field
  }
  const board = {
    ...g, cells,
    units: g.units.filter(u => u.p === p || visible.has(u.at)).map(u => ({ ...u,
      protectedByTower: u.protectedByTower ?? sheltered(g, g.cells[u.at], u.p) })),
  }
  // Use the displayed bonus only. On an open edge we cannot know whether
  // it would persist after a visible provider leaves. Forecast the lower
  // damage there, with a conditional follow-up if the rival survives.
  if (hasCoverRules(g)) {
    for (const v of board.units) {
      if (v.p === p || v.p < 0) continue
      const protectedNow = airShield(g, v)
      delete v.airShield
      if (!protectedNow) continue
      if (!airShield(board, v)) v.airShield = true
      else if (adjacentIds(g, g.cells[v.at]).some(at => !visible.has(at))) {
        uncertain.add(v.id)
        v.airShield = true
      }
    }
  }
  return board
}

/** The same weighted movement rules as interactive play, with a frozen sight boundary. */
export function reachable(g: Game, u: Unit, visible: Pick<ReadonlySet<number>, 'has'>) {
  // Zero is unreached, positive entries store spare movement plus one.
  // As in pathSearch, occupied tiles sort above every legal movement budget.
  const best = new Uint8Array(g.cells.length)
  for (const v of g.units) best[v.at] = 255
  const speed = stride(g, u), reached = [u.at], queue = [u.at]
  best[u.at] = speed + 1
  for (let i = 0; i < queue.length; i++) {
    const at = queue[i], left = best[at] - 1
    for (const id of adjacentIds(g, g.cells[at])) {
      if (best[id] >= left || !visible.has(id)) continue
      const c = g.cells[id]
      if (!traversable(u.kind, c) || (skipsSites(u.kind) && (c.city || c.beacon)) ||
          (c.owner !== null && g.pacts.length && peace(g, u.p, c.owner))) continue
      const remaining = left - movementCost(g, u, c, speed)
      if (remaining + 1 <= best[id]) continue
      if (!best[id]) reached.push(id)
      best[id] = remaining + 1
      if (remaining && !fieldStops(g, c, u) && (!(c.city || c.beacon) || c.owner === u.p)) queue.push(id)
    }
  }
  return reached.sort((a, b) => a - b)
}

// Reverse weighted routing uses only charted terrain. Unknown cells are barriers;
// distant goals therefore cannot turn placeholder sea into an invented shortcut.
function routeField(g: Game, u: Unit, goal: Cell, known: Set<number>) {
  // Store cost plus one so zero means unvisited. Even a winding path over
  // every tile of a Vast map, with a stop on every step, fits in 16 bits.
  const costs = new Uint16Array(g.cells.length), queue = [goal.id], speed = stride(g,u)
  costs[goal.id] = 1
  for (let i = 0; i < queue.length; i++) {
    const at = queue[i], cell = g.cells[at]
    if (!traversable(u.kind, cell) || (cell.owner !== null && peace(g, u.p, cell.owner))) continue
    if (skipsSites(u.kind) && (cell.city || cell.beacon) && at !== goal.id) continue
    const nextCost = costs[at] + movementCost(g, u, cell, speed) +
      (fieldStops(g, cell, u) ? Math.max(0, speed - 1) : 0)
    for (const next of adjacentIds(g, cell)) {
      if ((costs[next] && nextCost >= costs[next]) || !known.has(next) || !traversable(u.kind, g.cells[next])) continue
      costs[next] = nextCost; queue.push(next)
    }
  }
  return costs
}

// Evaluate only approaches that can actually reach a legal tile on this
// chart. Reuse the same paths until this member commits to its destination.
function nextApproach(g: Game, u: Unit, visible: Set<number>, control: boolean) {
  // A group ordered to stay inside its area has fewer ways to get away
  // next turn. Give a reachable reply full weight when holding that area.
  const weight = control ? 1 : 0.6
  const paths = new Map<Unit, number[]>()
  return (enemy: Unit, at: number, reach: number) => {
    if (enemy.p < 0) return 0.35
    let cells = paths.get(enemy)
    if (!cells) {
      const cleared = { ...g, units: g.units.filter(other => other !== u) }
      cells = reachable(cleared, enemy, visible).filter(id => !fieldStops(g, g.cells[id], enemy))
      paths.set(enemy, cells)
    }
    return cells.some(id => id !== at && dist(g.cells[id], g.cells[at]) <= reach) ? weight : 0
  }
}

function threats(g: Game, u: Unit, at: number, excluded?: number, approach?: ReturnType<typeof nextApproach>) {
  const defender = { ...u, at, protectedByTower: sheltered(g, g.cells[at], u.p) }
  let immediate = 0, approaching = 0
  for (const enemy of g.units) {
    if (enemy.p === u.p || enemy.id === excluded || peace(g, u.p, enemy.p)) continue
    const distance = dist(g.cells[at], g.cells[enemy.at]), reach = range(g, enemy, u)
    if (distance <= reach) immediate += damage(g, enemy, defender)
    else if (!still(enemy.kind) && distance <= reach + stride(g, enemy))
      approaching += damage(g, enemy, defender) * (approach?.(enemy, at, reach) ?? 0.35)
  }
  return immediate + approaching
}

function simulateMove(g: Game, u: Unit, at: number) {
  u.at = at; u.moved = true
  u.protectedByTower = sheltered(g, g.cells[at], u.p)
  if (still(u.kind) || fieldStops(g, g.cells[at], u)) u.used = true
  if (g.cells[at].beacon && takesLand(u.kind)) g.cells[at].owner = u.p
}
function simulateAttack(g: Game, u: Unit, v: Unit) {
  v.hp -= damage(g, u, v)
  if (v.hp <= 0) {
    g.units = g.units.filter(b => b.id !== v.id)
    if (range(g, u) === 1 && traversable(u.kind, g.cells[v.at])) simulateMove(g, u, v.at)
  } else if (dist(g.cells[u.at], g.cells[v.at]) <= replyRange(g, v)) u.hp -= damage(g, v, u)
  u.used = u.moved = true
}

// Diagonal and straight steps have equal cost. Many destinations can be
// equally close to the objective, including a full sideways drift. Prefer
// the one on this member's line toward the shared goal. The tie-break costs
// less than a single step, so a real detour can still beat a slower road.
function drift(from: Cell, end: Cell, goal: Cell) {
  const start = dist(from, goal)
  if (!start) return 0
  const fraction = Math.max(0, start - dist(end, goal)) / start
  const dx = end.q - from.q - fraction * (goal.q - from.q)
  const dy = end.r - from.r - fraction * (goal.r - from.r)
  const across = dx * dx + dy * dy
  // At a half-tile tie, favor the lane nearer the objective.
  const side = Math.min(Math.abs(end.q - goal.q), Math.abs(end.r - goal.r))
  return 0.96 * across / (across + 1) + 0.04 * side / (side + 1)
}

// Take or recover known sites in the marked area, then guard its center.
// Only the frozen chart and this plan's own simulated positions are available.
function controlPoint(g: Game, sites: Cell[], p: number, member: Unit, center: Cell, assigned: Set<number>) {
  const origin = g.cells[member.at]
  let chosen = center, best = Infinity
  for (const c of sites) {
    const occupant = g.units.find(u => u.at === c.id)
    if (occupant?.p === p || (occupant && peace(g, p, occupant.p))) continue
    if (c.owner === p && !occupant) continue
    if (c.owner !== null && peace(g, p, c.owner)) continue
    // A route to an empty site should not draw this member past a safer claim.
    if (!occupant && threats(g, member, c.id) >= member.hp) continue
    // One member can secure an empty site. Prefer a second open site over
    // sending the whole column after that member. Occupations need support.
    const priority = c.owner === p ? -50 : c.id === center.id && !assigned.has(c.id) ? -20 :
      c.beacon && g.settings.mode === 'beacon' ? -12 : 0
    const score = priority + dist(origin, c) * 2 + (occupant ? 1 : assigned.has(c.id) ? 9 : 0)
    if (score < best || score === best && c.id < chosen.id) { best = score; chosen = c }
  }
  return chosen
}

// An opponent can walk into an empty town before our next turn. Check only
// visible approaches and allow for guards that might leave their posts.
function exposedTowns(g: Game, p: number, sites: Cell[], visible: Set<number>) {
  const towns = sites.filter(c => c.city && c.owner === p)
  const exposed = new Set<number>()
  if (!towns.length) return exposed
  const rivals = g.units.filter(v => v.p !== p)
  const forecast = { ...g, units: rivals }
  for (const v of rivals) {
    if (v.p < 0 || !takesLand(v.kind) || peace(g, p, v.p) ||
        !towns.some(c => dist(c, g.cells[v.at]) <= stride(g, v))) continue
    for (const at of reachable(forecast, v, visible)) {
      if (at !== v.at && towns.some(c => c.id === at)) exposed.add(at)
    }
  }
  return exposed
}

/** One row per ready member, in the exact order in which the rows must be applied. */
export function commandPlan(source: Game, p: number, orders: readonly TaskGroup[] = [], choices?: Set<number>): CommandStep[] {
  if (source.players[p]?.bot) return []
  return planOrders(source, p, orders, choices)
}

// Use the same forecast and reservations for a single turn without adding
// a persistent division, changing seat ownership or granting a client action.
export function botCampaignPlan(source: Game, p: number, team: readonly Unit[], rival?: Clan): CommandStep[] {
  if (!source.campaignRivals || !source.players[p]?.bot || !team.length) return []
  return planOrders(source, p, [{
    id: 1, job: 'campaign', members: team.map(u => u.id), targets: [team[0].at], radius: 3, fire: 'free',
  }], undefined, rival)
}

function planOrders(source: Game, p: number, orders: readonly TaskGroup[], choices?: Set<number>, rival?: Clan): CommandStep[] {
  if (!source.settings.strongholds || !source.players[p] || source.players[p].out ||
      source.winner !== null || source.active !== p) return []
  const ready = (u: Unit) => !u.used && !u.moved && u.orderedTurn !== source.turn && u.skipTurn !== source.turn
  const groups = taskMembers(source, p, orders)
  // A spent group still has a standing order. Avoid copying its world just to
  // discover there are no actions to plan.
  const pending = groups.filter(group => group.team.some(ready))
  if (!pending.length) return []
  const visible = sight(source, p), known = new Set(source.players[p].seen)
  for (const at of visible) known.add(at)
  const uncertain = new Set<number>(), conditional = new Set<number>()
  const blank = blankBoard(source)
  const g = position(source, p, visible, uncertain, blank), rows: CommandStep[] = []
  function forecast(row: CommandStep, u: Unit, v: Unit) {
    if (conditional.has(v.id)) {
      row.ifPresent = v.id
      row.reason = 'Only if the rival is still there. Otherwise hold position.'
    }
    if (uncertain.has(v.id) && wing(u.kind) && !airShield(g, { ...v, airShield: undefined }) &&
        damage(g,u,{ ...v, airShield: false }) >= v.hp) conditional.add(v.id)
    simulateAttack(g,u,v)
  }
  // Only the chart will be used for distant routing. It has no unit data.
  const navCells = blank.slice()
  for (const at of known) {
    const c = source.cells[at]
    if (!c) continue
    // Reuse the visible status of the field without exposing its distant city.
    // Keep this navigation copy independent from simulated occupations.
    navCells[at] = c.field !== undefined && visible.has(at)
      ? { ...g.cells[at] }
      : c.remembered ? c : charted(source, p, c, visible, known)
  }
  const navigation = { ...g, cells: navCells }
  const routes = new Map<string, Uint16Array>()
  let campaign: Campaign | undefined
  for (const group of pending) {
    const task: TaskGroup = group.order
    // A preference only breaks the choice between safe attacks from the same
    // position. It is never a new destination or a reason to open fire.
    const choosing = hasPriority(source.settings) && task.division && task.fire !== 'return'
    let preferred = choosing && task.priority?.turn === source.turn ? task.priority.target : undefined
    const first = g.units.find(u => u.id === group.team[0].id)!
    const goal = navigation.cells[task.targets[0]]
    const validGoal = goal && (known.has(goal.id) || task.job === 'move')
    const controlling = task.job === 'control'
    const defending = task.job === 'defend' || controlling
    const radius = task.radius
    const sites = defending && validGoal ? navigation.cells
      .filter(c => (c.city || c.beacon) && known.has(c.id) && dist(c, goal) <= radius)
      .map(c => visible.has(c.id) ? g.cells[c.id] : c) : []
    if (task.job === 'campaign') {
      if (!campaign) {
        // Beacons are public even when the terrain between us is uncharted.
        // Keep the same map order for ties. Store the initial chart separately
        // from discoveries projected for crews later in the division.
        const objectives: Cell[] = [], chart = new Uint8Array(source.cells.length)
        for (const id of known) chart[id] = 1
        for (const tile of source.cells) {
          const c = visible.has(tile.id) ? g.cells[tile.id] : tile.beacon ? tile : navCells[tile.id]
          if (c.city || c.beacon) objectives.push(c)
        }
        campaign = {
          g, p, visible, chart, objectives, rival, reserved: new Map(), ready: new Set(),
          approaches: (foe, leaving) => reachable({ ...g, units: g.units.filter(v => v !== leaving) }, foe, visible),
        }
      }
      // Prioritize ranged support for campaigns. Fixed routes use the sort below.
      const rankCampaign = (u: Unit) => range(g,u) > 1 ? 2 : 0
      const roster = group.team.slice().sort((a,b) => rankCampaign(b) - rankCampaign(a) || a.id - b.id)
      const byId = new Map(g.units.map(v => [v.id, v]))
      for (const original of roster) {
        const member = byId.get(original.id)
        if (member && ready(member)) campaign.ready.add(member)
      }
      // Set iteration preserves the roster order. Only later members count
      // as possible support, including after a previous member chose to rest.
      for (const u of campaign.ready) {
        campaign.ready.delete(u)
        const home = g.cells[u.at]
        const candidates = home.city && home.owner !== p ? [u.at] : reachable(g, u, visible)
        const restricted = task.fire === 'return' || (!task.division?.roe && u.engagement === 'return')
        if (preferred !== undefined) {
          const target = g.units.find(v => v.id === preferred)
          if (!target || !canSee(g,p,g.cells[target.at])) preferred = undefined
        }
        const step = campaignStep(campaign, u, task, -task.id, validGoal ? goal : home,
          candidates, restricted, preferred, choosing ? choices : undefined)
        if (step.move !== undefined) simulateMove(g, u, step.move)
        if (step.attack !== undefined) forecast(step, u, g.units.find(v => v.at === step.attack)!)
        rows.push(step)
      }
      continue
    }
    // Clear the front row before the next one chooses its destination.
    // The id is only a stable fallback within the same rank.
    const march = validGoal && (task.job === 'capture' || task.job === 'move')
    const rank = (u: Unit) => validGoal ? dist(g.cells[u.at], goal) : 0
    // Resolve ranged units first, then the member closest to the objective.
    const assigned = new Set<number>()
    const exposed = exposedTowns(g, p, sites, visible)
    const support = (u: Unit) => controlling || task.job === 'capture' ? range(g, u) > 1 :
      still(u.kind)
    const members = group.team.slice().sort((a, b) =>
      Number(support(b)) - Number(support(a)) ||
      Number(b.id === first.id) - Number(a.id === first.id) || rank(a) - rank(b) || a.id - b.id)
    const remaining = new Set(members.map(m => m.id))
    for (const original of members) {
      remaining.delete(original.id)
      const u: Unit | undefined = g.units.find(b => b.id === original.id)
      if (!u || !ready(u)) continue
      const from = u.at, home = g.cells[from], row: CommandStep = { leader: -task.id, id: u.id, from, reason: 'Hold formation.' }
      rows.push(row)
      // A pending claim needs this exact occupant until its next turn. A secured
      // town may release its guard for a campaign unless a visible enemy threatens it.
      const pendingClaim = !!home.city && home.owner !== p
      // Personal limits stay on the unit, ready for release. Only an explicit
      // division rule supersedes them, including for newly joined members.
      const returnOnly = task.fire === 'return' || (!task.division?.roe && u.engagement === 'return')
      const fixedRoute: boolean = task.job === 'move'
      const approach = fixedRoute ? undefined : nextApproach(g, u, visible, controlling)
      const currentRisk = threats(g, u, from, undefined, approach)
      const holdingTown: boolean = exposed.has(from) && (task.job === 'defend' ||
        (controlling && home.city?.capital === p && home.owner === p))
      const anchored: boolean = pendingClaim || holdingTown
      const wounded = u.hp <= maxHp(g, u) * 0.5
      const center = validGoal ? goal : g.cells[first.at]
      const anchor = controlling ? controlPoint(g, sites, p, u, center, assigned) : center
      const capturing = validGoal && (task.job === 'capture' || task.job === 'move' ||
        (controlling && !!(anchor.city || anchor.beacon) && anchor.owner !== p))
      // An objective can change between turns. Keep the actual focus for the
      // preview and private report, even when Control area selects a subgoal.
      if (validGoal) row.goal = anchor.id
      const guarding = defending && dist(home, center) <= radius
      const outsideOrder = (c: Cell) => defending && dist(c, center) > radius
      // Plan over this house's frozen chart. Every step is checked again
      // against the original visible footprint and actual movement rules.
      const queue: boolean = (fixedRoute || (task.job === 'capture' && !visible.has(anchor.id))) &&
        !anchored && validGoal
      const occupied = g.units.some(v => v.at === anchor.id && v.id !== u.id)
      const rally = occupied || (known.has(anchor.id) && !canLand(u.kind,anchor))
      const itinerary: ReturnType<typeof travelPlan> | undefined = queue ? travelPlan(navigation,u,anchor.id,1,{ known,visible },rally ? 1 : 0) : undefined
      const step: number | undefined = itinerary?.next
      const candidates: number[] = anchored || !validGoal ? [from] : itinerary ?
        (step !== undefined && visible.has(step) && reachable(g,u,visible).includes(step) ? [from,step] : [from]) :
        reachable(g, u, visible)
      const routeKey = u.kind + ':' + stride(navigation, u) + ':' + anchor.id
      let route = routes.get(routeKey)
      if (!route) { route = routeField(navigation, u, anchor, known); routes.set(routeKey, route) }
      const distanceToGoal = (c: Cell) => route![c.id] ? route![c.id] - 1 : dist(c, anchor) + source.cells.length
      const startCost = distanceToGoal(home)
      // Measure progress in travel cost. A necessary detour around water may
      // temporarily increase the straight-line distance to the destination.
      const progressTo = (cell: Cell) => cell.id === step ? Math.max(1,startCost-distanceToGoal(cell)) :
        startCost - distanceToGoal(cell)
      // Score the actual endpoint once, including a forced advance. A
      // staging tile is not where the enemy will get its next turn.
      const nearbyRival = defending && g.units.some(v => v.p !== p && !peace(g, p, v.p) && dist(g.cells[v.at], center) <= 3)
      const post = (c: Cell) => {
        if (!defending || c.id !== center.id) return 0
        if (c.owner !== p) return c.city || c.beacon ? 18 : 0
        return exposed.has(c.id) || nearbyRival ? 15 : 0
      }
      const controlScore = (cell: Cell, exposure: number, back = 0) => {
        const moving = cell.id !== from
        let value = progressTo(cell) * 2.5
        if (moving) value -= drift(home, cell, anchor) + (wounded ? 2 : 0.25)
        if ((cell.city || cell.beacon) && cell.owner !== p && moving)
          value += 21 + (cell.id === anchor.id ? 5 : 0) + (cell.beacon && g.settings.mode === 'beacon' ? 18 : 0)
        if (exposed.has(cell.id)) value += cell.city?.capital === p ? 26 : 11
        else if (!moving && home.city && home.owner === p && !currentRisk) value -= 2
        if (exposure + back >= u.hp) value -= 14
        return value + post(cell) - exposure * 1.85
      }
      let danger = false, beyond = false, offRoute = false
      let best = { at: from, enemy: undefined as Unit | undefined, score: controlling ? controlScore(home, currentRisk) : post(home), reason: '' }
      const alternatives: { at: number; enemy: Unit; finish: number }[] | undefined =
        choosing && (choices || preferred !== undefined) ? [] : undefined
      if (preferred !== undefined) {
        const target = g.units.find(v => v.id === preferred)
        if (!target || !canSee(g, p, g.cells[target.at])) preferred = undefined
      }
      for (const at of candidates) {
        const cell = g.cells[at], moving = at !== from
        if (guarding && outsideOrder(cell)) continue
        if (moving && defending && outsideOrder(cell) && (cell.city || cell.beacon) && cell.owner !== p) continue
        const risk = moving ? threats(g, u, at, undefined, approach) : currentRisk
        // Reject an unsafe move on its own. A move paired with the removal
        // of the threat can still leave a safe final position.
        const unsafe = !controlling && moving && (risk >= u.hp || (wounded && risk >= currentRisk && risk > 0))
        if (unsafe) {
          if (distanceToGoal(cell) < distanceToGoal(home)) danger = true
          if (fixedRoute) continue
        }
        const progress = progressTo(cell)
        // Only make a backward step to reduce a serious threat. Avoid a
        // second action on that step that would undo the retreat.
        const retreat = progress < 0 && (controlling ? outsideOrder(cell) : capturing)
        // A short sidestep usually suffices. When remaining here could
        // eliminate the unit, let it use its full move to reach safety.
        const inPeril = currentRisk >= u.hp
        const safeRetreat = retreat && currentRisk >= u.hp * 0.65 && risk < currentRisk &&
          (progress >= -1 || inPeril)
        if (retreat && !safeRetreat) { offRoute = true; continue }
        const unclaimed = (cell.city || cell.beacon) && cell.owner !== p
        let score = post(cell)
        if (controlling) score = controlScore(cell, risk)
        else if (moving) {
          const offMission = march && unclaimed && at !== anchor.id
          const objective = march && at === anchor.id ? (fixedRoute ? 1 : 23) : 0
          score += progress * 2 + objective - risk * (fixedRoute ? 1.5 : 1.2) - 0.25
          // An unrelated settlement would force a stop on a fixed route.
          if (!inPeril) score -= drift(home, cell, anchor) + (offMission ? 2 : 0)
          if (wounded) score -= 3
          if (currentRisk > risk) score += (currentRisk - risk) * 2
          // Neither a long detour nor a difficult last step should strand a
          // healthy crew when the planned destination is clear.
          // In a full-roster match a longer sight line can span several steps.
          // Holding gives no protection when the next tile has the same
          // exposure. Keep the original rule for wounded and unsafe moves.
          if (at === step && (!risk || (hasRoster(source.settings) && fixedRoute && !wounded && risk<=currentRisk)))
            score = Math.max(score, 2)
        }
        if (moving && !unsafe && risk < u.hp && score > best.score) best = { at, enemy: undefined, score,
          reason: retreat ? (inPeril ? 'Fall back to survive.' : 'Fall back from danger.') :
            controlling && exposed.has(at) ? 'Cover the threatened town.' :
            controlling && unclaimed ? 'Claim a site in the marked area.' :
            controlling && progress < 0 ? 'Move to safer ground.' :
            capturing && at === anchor.id ? 'Reach the marked objective.' :
            capturing && progress === 0 ? 'Step aside to reduce danger.' :
            capturing && dist(cell, anchor) > dist(home, anchor) ? 'Take a faster route around terrain.' :
            at === step && itinerary?.uncertain ? 'Follow the route and recheck the fog next turn.' :
            task.job === 'move' ? 'Move toward the marked tile.' :
            capturing && unclaimed ? 'Secure a site en route.' :
            currentRisk > risk && wounded ? 'Move to safer ground.' :
            controlling && (anchor.city || anchor.beacon) && anchor.owner !== p
              ? 'Secure ' + (anchor.city?.name ?? 'the beacon') + '.' : defending ? 'Guard the marked area.' : 'Advance with the group.' }
        if (returnOnly || retreat || (moving && (still(u.kind) || fieldStops(g, cell, u)))) continue
        const attacker: Unit = { ...u, at, moved: moving, protectedByTower: sheltered(g, cell, p) }
        for (const enemy of targets(g, attacker)) {
          if (!visible.has(enemy.at)) continue
          if (task.fire === 'objective' && dist(g.cells[enemy.at], center) > radius) { beyond = true; continue }
          if (outsideOrder(g.cells[enemy.at])) { beyond = true; continue }
          const hit = damage(g, attacker, enemy), killed = hit >= enemy.hp
          if (unsafe && !killed) continue
          // Melee victories advance automatically; an anchored guard must not leave.
          if (anchored && killed && range(g, attacker) === 1 && traversable(u.kind, g.cells[enemy.at])) continue
          const retaliation = !killed && dist(cell, g.cells[enemy.at]) <= replyRange(g, enemy)
            ? damage(g, { ...enemy, hp: enemy.hp - hit }, attacker) : 0
          const finish = killed && range(g, attacker) === 1 && traversable(u.kind, g.cells[enemy.at]) ? enemy.at : at
          if (finish !== from && outsideOrder(g.cells[finish])) continue
          // A melee capture advances the piece automatically. Check the actual
          // destination as well as the staging tile before committing a step.
          if (((controlling && unclaimed) || (capturing && at === anchor.id)) && finish !== at) { offRoute = true; continue }
          const stepsBack = retreat || (!controlling && capturing && finish !== from && progressTo(g.cells[finish]) < 0)
          if (stepsBack) { offRoute = true; continue }
          const townThreat = g.cells[enemy.at].city?.capital === p ||
            (!!g.cells[enemy.at].city && g.cells[enemy.at].owner === p) ||
            around(g, g.cells[enemy.at]).some(c => c.city && c.owner === p)
          // Forecast the surviving enemy at its reduced health. In an urgent town
          // defense, a supported, survivable strike can be safer than giving a
          // stronger enemy an uncontested turn; never waive lethal retaliation.
          enemy.hp -= hit
          const exposure = threats(g, { ...attacker, hp: u.hp - retaliation }, finish, killed ? enemy.id : undefined, approach)
          enemy.hp += hit
          // Count only a later member of this dispatch who can finish the
          // same threat without moving first. A paused neighbor cannot help.
          const supported = !killed &&
            members.some(ally => {
              if (!remaining.has(ally.id) || !ready(ally) || ally.manual ||
                  (!task.division?.roe && ally.engagement === 'return')) return false
              if (!targets(g, ally).includes(enemy) || damage(g, ally, enemy) < enemy.hp - hit) return false
              const post = g.cells[ally.at]
              return range(g, ally) > 1 || !traversable(ally.kind, g.cells[enemy.at]) ||
                (!(post.city && post.owner !== p) && !(task.job === 'defend' && exposed.has(post.id)))
            })
          const defense = !controlling && !moving && townThreat && exposure <= currentRisk && supported
          const nearGoal = !fixedRoute && dist(g.cells[enemy.at], center) <= 1
          const urgent = nearGoal && (killed ? exposure <= currentRisk : !moving && exposure + retaliation <= currentRisk)
          const vulnerable = exposure + retaliation >= u.hp
          if (retaliation >= u.hp || (!controlling && !defense && (vulnerable ||
            (wounded && retaliation > 0 && !urgent && !(supported && nearGoal))))) {
            danger = true
            continue
          }
          const onGoal = enemy.at === anchor.id
          const tactical = Math.min(hit, enemy.hp) * 2 + (killed ? 5 : 0) + (townThreat ? 5 : 0)
          const mission = capturing ? (onGoal ? 2 : 0) + (distanceToGoal(cell) - distanceToGoal(g.cells[finish])) * 2 : 0
          // Free engagement permits actions along this route. It must not
          // turn an unrelated encounter into a new waypoint for the division.
          if (march && !onGoal && finish !== from && !inPeril &&
            (progressTo(g.cells[finish]) <= 0 || (at !== from && drift(home, g.cells[finish], anchor) > 0.8))) {
            offRoute = true
            continue
          }
          const occupation = g.cells[enemy.at].city && g.cells[enemy.at].owner === p
          // Prefer relief of the exact marked town over unrelated contacts.
          // A priority choice still cannot change the route or final tile.
          const priority = fixedRoute ? 0 :
            (nearGoal ? 6 : 0) + (urgent ? 8 : 0) + (supported ? 12 : 0) + (killed ? 7 : 0) -
            (vulnerable ? 16 : 0) + (enemy.at === center.id ? (occupation ? 20 : 16) : 0)
          const safer = !fixedRoute && killed && moving ? Math.max(0, risk - exposure) * 1.2 : 0
          const attackScore = priority + (controlling ? controlScore(g.cells[finish], exposure, retaliation) +
            Math.min(hit, enemy.hp) * 2.5 + (killed ? 12 : 0) - retaliation * 1.25 +
            (occupation ? 42 : townThreat ? 6 : 0) :
            score + post(g.cells[finish]) - post(cell) + safer + mission + tactical - retaliation * 2 - exposure +
            (defense ? currentRisk + Math.min(hit, enemy.hp) : 0))
          if (alternatives && attackScore > 0 && enemy.p >= 0) alternatives.push({ at, enemy, finish })
          if (attackScore > best.score) best = { at, enemy, score: attackScore,
            reason:
              controlling && occupation ? 'Break the occupation of our town.' :
              capturing && onGoal ? 'Clear the marked objective.' :
              capturing && finish !== from && progressTo(g.cells[finish]) === 0 ? 'Support the group without giving up ground.' :
              capturing && finish !== from && dist(g.cells[finish], anchor) > dist(home, anchor) ? 'Follow the route around terrain.' :
              townThreat ? 'Clear the threat to our town.' : killed ? 'Finish the exposed enemy.' : 'Support the group with fire.' }
        }
      }
      if (alternatives && best.enemy) {
        const attacker = { ...u, at: best.at }
        const hit = damage(g, attacker, best.enemy)
        const finish = hit >= best.enemy.hp && range(g, attacker) === 1 &&
          traversable(u.kind, g.cells[best.enemy.at]) ? best.enemy.at : best.at
        for (const option of alternatives) {
          if (option.at !== best.at || option.finish !== finish) continue
          choices?.add(option.enemy.id)
          if (option.enemy.id === preferred) {
            best.enemy = option.enemy
            best.reason = 'Act on the division priority.'
          }
        }
      }
      const securing = controlling && best.at !== from && (g.cells[best.at].city || g.cells[best.at].beacon)
      const field = !itinerary && !anchored && !best.enemy && !securing
        ? usefulFieldClear(g, u, anchor) : undefined
      if (field && !outsideOrder(field) && currentRisk === 0) {
        row.clearField = field.id
        row.reason = 'Clear the marked tile for nearby vehicles.'
        delete field.field; delete field.fieldOwner
        u.moved = u.used = true
        // The navigation copy and its cached routes must reflect this approved step.
        navigation.cells[field.id] = { ...navigation.cells[field.id] }
        delete navigation.cells[field.id].field; delete navigation.cells[field.id].fieldOwner
        routes.clear()
        continue
      }
      row.reason = best.reason || (pendingClaim ? 'Hold the pending town claim.' :
        holdingTown ? 'Guard the threatened town.' :
        itinerary?.blocked ? itinerary.blocked :
        itinerary && rally && !itinerary.path.length ? 'Hold beside the stop.' :
        wounded ? 'Rest and recover.' :
        hasRoster(source.settings) && fixedRoute && step!==undefined && step!==from && !danger ?
          'The next step would increase exposure. Review the route.' :
        beyond ? 'The enemy is outside the guard radius.' : danger ? 'Avoid an unsafe advance or counterattack.' :
        returnOnly && targets(g,u).length ? 'Return fire only. Wait for a clear route.' :
        from === anchor.id ? 'Guard the objective.' : candidates.length === 1 ? 'No open route this turn.' :
        capturing && offRoute ? 'Wait for a route toward the objective.' : 'Hold formation.')
      if (best.at !== from) { row.move = best.at; simulateMove(g, u, best.at) }
      if (best.enemy) { row.attack = best.enemy.at; forecast(row, u, best.enemy) }
      if (u.at !== (row.move ?? row.from)) row.finish = u.at
      if (controlling && u.at !== from) {
        const end = g.cells[u.at]
        if (!outsideOrder(end) && ((end.city || end.beacon) && end.owner !== p || exposed.has(u.at) || end.beacon)) row.goal = u.at
        else if (progressTo(end) > 0 && takesLand(u.kind)) assigned.add(anchor.id)
      }
    }
  }
  return rows
}
