import { hasPriority } from './unitRoles.ts'
// A field order temporarily overrides the exact units the player selected.
// A unit keeps its personal rules and action flags when it leaves a group.
import {
  apply,
  canSee,
  damage,
  dist,
  on,
  range, replyRange,
  targets,
  traversable,
  RuleError,
  type Game,
  type Unit,
} from './rules.ts'
import { validateDivision, type Division } from './divisions.ts'
import { commandPlan } from './commandPlan.ts'
import { canLand } from './travelPlan.ts'
import { executeOrders } from './groupExecution.ts'

export const jobs = { move: 'Move', capture: 'Capture', defend: 'Defend', control: 'Control', campaign: 'Campaign' } as const
export const policies = { free: 'At will', objective: 'Near target', return: 'Return only' } as const
export type GroupJob = keyof typeof jobs
export type Policy = keyof typeof policies
export type Task = { members: number[]; targets: number[]; job: GroupJob; fire: Policy; radius: 2 | 3 | 4 }
export type TaskGroup = Task & { id: number; division?: Division; priority?: { turn: number; target: number } }
export type GroupAction =
  | { type: 'groupOrder'; order: Task; dispatch?: boolean }
  | { type: 'releaseGroup'; id: number; members?: number[] }
  | { type: 'dispatchGroup'; id: number }
  | { type: 'priority'; id: number; turn: number; target: number | null }
  | { type: 'division'; id: number; division: Division | null }
  | { type: 'reinforce'; id: number; members: number[] }
  | { type: 'engagement'; members: number[]; policy: 'normal' | 'auto' | 'return' }
export const maxStops = 6
const empty: ReadonlySet<number> = new Set()
export function coveredUnits(g: Game, p: number): ReadonlySet<number> {
  const groups = g.players[p]?.groups
  return groups?.length ? new Set(groups.flatMap((m) => m.members)) : empty
}
export function groupFor(g: Game, p: number, id: number) {
  return g.players[p]?.groups?.find((m) => m.members.includes(id))
}
export function detachUnits(g: Game, p: number, ids: readonly number[]) {
  const me = g.players[p]
  if (!me.groups?.length) return
  const chosen = new Set(ids)
  me.groups = me.groups
    .map((m) => ({ ...m, members: m.members.filter((id) => !chosen.has(id)) }))
    .filter((m) => m.members.length)
  if (!me.groups.length) delete me.groups
}
function require(ok: unknown, message: string): asserts ok {
  if (!ok) throw new RuleError(message)
}
function own(g: Game, p: number) {
  return new Set(g.units.filter((u) => u.p === p).map((u) => u.id))
}
function validIds(ids: number[], allowed: Set<number>) {
  return (
    Array.isArray(ids) &&
    ids.length > 0 &&
    ids.length <= allowed.size &&
    new Set(ids).size === ids.length &&
    ids.every((id) => Number.isSafeInteger(id) && allowed.has(id))
  )
}
// Copy only the accepted fields. The client supplies no proposed steps, costs or identities for other houses.
export function validateGroup(g: Game, p: number, task: Task): TaskGroup {
  const me = g.players[p]
  require(g.settings.strongholds === true &&
    me &&
    !me.bot &&
    !me.out &&
    g.active === p &&
    g.winner === null, 'Choose a group on your turn.')
  require(task && validIds(task.members, own(g, p)), 'Choose different units from your own house.')
  require(typeof task.job === 'string' &&
    Object.hasOwn(jobs, task.job) &&
    typeof task.fire === 'string' &&
    Object.hasOwn(policies, task.fire) &&
    [2, 3, 4].includes(task.radius), 'Choose a mission, range and engagement rule.')
  require(Array.isArray(task.targets) &&
    task.targets.length > 0 && task.targets.length <= (task.job === 'capture' || task.job === 'move' ? maxStops : 1) &&
    new Set(task.targets).size === task.targets.length &&
    task.targets.every(at => Number.isSafeInteger(at) && !!g.cells[at] &&
      (task.job === 'move' || me.seen.includes(at))),
    'Choose distinct stops. Only Move can enter uncharted territory.')
  const members = [...task.members].sort((a, b) => a - b)
  // Replacing a mission for the same roster keeps the group's number and history.
  const alive = own(g, p)
  const existing = me.groups?.find((m) => {
    // A casualty during this turn must not rename a standing division when its
    // surviving members receive their next mission.
    const roster = m.division ? m.members.filter(id => alive.has(id)) : m.members
    return roster.length === members.length && roster.every((id, i) => id === members[i])
  })
  // Division-wide control follows subsequent mission edits for this exact roster.
  const division = existing?.division && structuredClone(existing.division)
  if (division?.roe) division.roe = task.fire
  if (division && task.job !== 'campaign') delete division.reserves
  return {
    id: existing?.id ?? (me.groupSeq ?? 0) + 1,
    members,
    ...(division ? { division } : {}),
    targets: task.targets.slice(),
    job: task.job,
    fire: task.fire,
    radius: task.radius,
  }
}
export function previewGroup(g: Game, p: number, task: Task) {
  return commandPlan(g, p, [validateGroup(g, p, task)])
}
// Use the real planner for the chooser, including its frozen visibility,
// pending claims, retreats, personal limits, positions and forecast.
export function priorityOptions(g: Game, p: number, group: TaskGroup) {
  const targets = new Set<number>()
  if (!hasPriority(g.settings) || !group.division) return { targets, reason: 'Choose a division.' }
  if (group.division.mode === 'paused') return { targets, reason: 'Resume this division first.' }
  if (group.fire === 'return') return { targets, reason: 'Return only permits counterattacks.' }
  const normal = { ...group, priority: undefined }
  const steps = commandPlan(g, p, [normal], targets)
  const reason = targets.size ? '' : !steps.length ? 'No members are ready this turn.' :
    group.fire === 'objective' ? 'No safe attack within the mission radius. The division will keep its route.' :
    'No safe attack on this route. The division will keep its mission.'
  return { targets, reason }
}
export function expirePriorities(g: Game, p: number) {
  if (!hasPriority(g.settings)) return
  for (const m of g.players[p]?.groups ?? []) {
    if (!m.priority) continue
    const target = g.units.find(u => u.id === m.priority!.target)
    if (!target || !m.division || g.active !== p || g.turn !== m.priority.turn ||
        g.winner !== null || !canSee(g, p, g.cells[target.at])) delete m.priority
  }
}
export function directOrder(g: Game, p: number, action: GroupAction) {
  const me = g.players[p]
  require(g.settings.strongholds === true &&
    me &&
    !me.bot &&
    !me.out &&
    g.active === p &&
    g.winner === null, 'Choose a group on your turn.')
  if (action.type === 'engagement') {
    require(validIds(action.members, own(g, p)) &&
      ['normal', 'auto', 'return'].includes(action.policy), 'Choose your units and a valid rule.')
    const picked = new Set(action.members)
    for (const u of g.units)
      if (u.p === p && picked.has(u.id)) {
        if (action.policy === 'normal') delete u.engagement
        else u.engagement = action.policy
      }
    return
  }
  if (action.type === 'groupOrder') {
    require(action.dispatch === undefined ||
      typeof action.dispatch === 'boolean', 'Choose when to send this group.')
    const group = validateGroup(g, p, action.order)
    require(!action.dispatch || group.division?.mode !== 'paused', 'Resume this division before dispatch.')
    // Compute first, before changing anything, so a stale instant dispatch is atomic.
    const steps = action.dispatch ? commandPlan(g, p, [group]) : undefined
    if (steps) require(steps.length, 'No ready units. Save the order for a later turn.')
    const index = me.groups?.findIndex((m) => m.id === group.id) ?? -1
    if (index >= 0) me.groups = me.groups!.map((m, i) => (i === index ? group : m))
    else {
      detachUnits(g, p, group.members)
      me.groupSeq = group.id
      me.groups = [...(me.groups ?? []), group]
    }
    if (steps) executeOrders(g, p, steps)
    return
  }
  const current = me.groups?.find((m) => m.id === action.id)
  require(current, 'This group is no longer active.')
  if (action.type === 'priority') {
    require(hasPriority(g.settings) && current.division && action.turn === g.turn, 'Choose a division this turn.')
    if (action.target === null) { delete current.priority; return }
    const options = priorityOptions(g, p, current)
    require(Number.isSafeInteger(action.target) && options.targets.has(action.target),
      options.reason || 'Choose an identified rival on this route.')
    current.priority = { target: action.target, turn: g.turn }
    return
  }
  if (action.type === 'division') {
    require(current.members.some(id => g.units.some(u => u.p === p && u.id === id)), 'This group is no longer active.')
    if (action.division === null) delete current.division
    else {
      current.division = validateDivision(g, p, current, action.division)
      if (current.division.roe) current.fire = current.division.roe
    }
    delete current.priority
    return
  }
  if (action.type === 'reinforce') {
    require(current.division && current.members.some(id => g.units.some(u => u.p === p && u.id === id)), 'Choose an active division.')
    require(validIds(action.members, own(g, p)), 'Choose different units from your own house.')
    const elsewhere = new Set((me.groups ?? []).filter(m => m.id !== current.id).flatMap(m => m.members))
    require(action.members.every(id => {
      const u = g.units.find(u => u.p === p && u.id === id)!
      return !elsewhere.has(id) && (current.members.includes(id) || !u.manual)
    }), 'Choose unassigned units or select them on the map.')
    current.members = [...new Set([...current.members, ...action.members])].sort((a, b) => a - b)
    return
  }
  if (action.type === 'releaseGroup') {
    const ids = action.members === undefined ? current.members : action.members
    require(validIds(ids, new Set(current.members)), 'The group has changed. Choose its members again.')
    return detachUnits(g, p, ids)
  }
  runGroups(g, p, current)
}
export function runGroups(g: Game, p: number, only?: TaskGroup) {
  if (only?.division?.mode === 'paused') throw new RuleError('Resume this division before dispatch.')
  const groups = only ? [only] : g.players[p].groups?.filter(m => !m.division || m.division.mode === 'auto')
  if (!groups?.length) return
  const rows = commandPlan(g, p, groups)
  if (only && !rows.length) throw new RuleError('No ready units in this group.')
  executeOrders(g, p, rows)
  for (const group of groups) delete group.priority
}

// Campaign progress is observed after the normal beginning-of-turn city
// resolution. No decision depends on the current state of an unseen site.
export function progressGroups(g: Game, p: number) {
  const me = g.players[p]
  if (!me.groups?.length) return
  const alive = own(g, p)
  me.groups = me.groups
    .map((m) => {
      const members = m.members.filter((id) => alive.has(id))
      if (m.division) m = { ...m, division: { ...m.division, cities: m.division.cities.filter(at => !!g.cells[at]?.city && g.cells[at].owner === p) } }
      // A Move waypoint belongs to the assigned group. An unrelated
      // occupant, a marker in the fog, or a plan alone cannot clear it.
      if (m.job === 'move' && members.length && m.targets.length > 1) {
        const stop = g.cells[m.targets[0]]
        const assigned = g.units.filter(u => u.p === p && members.includes(u.id))
        if (stop && canSee(g,p,stop) && (assigned.some(u => u.at === stop.id) ||
          (assigned.every(u => !canLand(u.kind,stop)) &&
            assigned.some(u => dist(g.cells[u.at],stop) === 1))))
          return { ...m, members, targets: m.targets.slice(1) }
      }
      if (m.job !== 'capture' || !members.length) return { ...m, members }
      const targets = m.targets.slice()
      while (targets.length) {
        const c = g.cells[targets[0]]
        if (!c || !canSee(g, p, c)) break
        // Ownership can lag occupation until the rival's next turn.
        const occupant = on(g, c.id)
        if (occupant && occupant.p !== p) break
        if (c.city || c.beacon ? c.owner !== p : !occupant) break
        if (targets.length === 1) return { ...m, members, targets, job: 'defend' as const }
        targets.shift()
      }
      return { ...m, members, targets }
    })
    .filter((m) => m.members.length)
  if (!me.groups.length) delete me.groups
}
export function taskMembers(source: Game, p: number, orders: readonly TaskGroup[]) {
  const units = new Map(source.units.filter((u) => u.p === p).map((u) => [u.id, u]))
  const planned = new Set<number>()
  return orders.flatMap((order) => {
    if (order.division?.mode === 'paused') return []
    const team: Unit[] = []
    for (const id of order.members) {
      const u = units.get(id)
      if (u && !planned.has(id)) {
        team.push(u)
        planned.add(id)
      }
    }
    if (!team.length) return []
    const at = order.targets[0]
    // Start with the nearest member so a distant unit cannot hold up the group.
    team.sort(
      (a, b) =>
        dist(source.cells[a.at], source.cells[at]) - dist(source.cells[b.at], source.cells[at]) ||
        a.id - b.id,
    )
    return [{ team, order }]
  })
}

// Auto-engage is a standing order, not an extra move. Direct group orders
// and any earlier action take priority. Ordinary defensive counters stay in
// apply(), where the attacker, range and surviving defender are known.
export function automaticTarget(g: Game, u: Unit): Unit | undefined {
  if (u.used || u.moved || u.orderedTurn === g.turn || u.skipTurn === g.turn || u.engagement !== 'auto') return
  const origin = g.cells[u.at]
  let best: Unit | undefined,
    score = 0
  for (const v of targets(g, u)) {
    const cell = g.cells[v.at]
    if (!canSee(g, u.p, cell)) continue
    const hit = damage(g, u, v),
      killed = hit >= v.hp
    // Never walk off a site, or onto an enemy field, on an automatic finish.
    if (
      killed &&
      range(g, u) === 1 &&
      traversable(u.kind, cell) &&
      (origin.beacon || origin.city || cell.field)
    )
      continue
    const back = !killed && dist(origin, cell) <= replyRange(g, v) ? damage(g, { ...v, hp: v.hp - hit }, u) : 0
    if (back >= u.hp) continue
    const value = 2 * Math.min(hit, v.hp) + (killed ? 6 : 0) - back
    if (value > score || (best && value === score && v.id < best.id)) {
      best = v
      score = value
    }
  }
  return best
}
export function autoEngage(g: Game, p: number) {
  const me = g.players[p]
  if (!g.settings.strongholds || me.bot || g.active !== p || g.winner !== null) return
  const chosen = g.units.filter(
    (u) => u.p === p && u.engagement === 'auto' && !u.used && !u.moved && u.orderedTurn !== g.turn && u.skipTurn !== g.turn,
  )
  if (!chosen.length) return
  const reserved = coveredUnits(g, p)
  for (const u of chosen.sort((a, b) => a.id - b.id)) {
    if (reserved.has(u.id) || !g.units.includes(u)) continue
    const v = automaticTarget(g, u)
    if (!v) continue
    const from = u.at,
      attack = v.at
    apply(g, p, { type: 'attack', id: u.id, at: attack })
    const entry = {
      unit: u.id,
      kind: u.kind,
      leader: 0,
      round: g.round,
      from,
      attack,
      ...(u.at !== from ? { finish: u.at } : {}),
      reason: 'Auto-engage at end turn.',
    }
    me.reports = [entry, ...(me.reports ?? [])].slice(0, 96)
  }
}
