import type { View } from './protocol.ts'
import {
  applyPreview, cities, landmarks, fieldCost, harvestCost, housingCost, income, price, recoveryCost, recoveryTargets,
  resources, RuleError, studies, territory, trainCost, troops, type Action, type Game,
} from './rules.ts'

import { wallCost, works } from './works.ts'

import { copyDraft, copyState } from './draft.ts'

const supported = new Set(['move', 'research', 'train', 'build', 'factory', 'housing', 'recover', 'district', 'upgrade', 'construct', 'wall', 'field', 'clearField'])
export function canPlan(action: Action): boolean {
  return supported.has(action.type)
}

function place(g: Game | undefined, at: number): string {
  const c = g?.cells[at]
  return c?.city?.name ?? (c ? `(${c.q}, ${c.r})` : `tile ${at}`)
}
function label(g: Game | undefined, a: Action): string {
  switch (a.type) {
    case 'move': {
      const u = g?.units.find((u) => u.id === a.id)
      return `Move ${u ? troops[u.kind].name : 'unit'} to ${place(g, a.at)}`
    }
    case 'research': return `Research ${studies[a.tech]?.[0] ?? a.tech}`
    case 'train': return `Train ${troops[a.kind]?.name ?? a.kind} at ${place(g, a.at)}`
    case 'build': {
      const c = g?.cells[a.at]
      const city = g && c ? (a.city === undefined ? territory(g, c) : g.cells[a.city]) : undefined
      return `Build ${c?.resource ? resources[c.resource][0] : 'resource'} at ${place(g, a.at)}${city?.city ? ` for ${city.city.name}` : ''}`
    }
    case 'construct': return 'Build ' + (works[a.work]?.name ?? a.work) + ' at ' + place(g,a.at)
    case 'field': return 'Build minefield at ' + place(g, a.at)
    case 'clearField': return 'Clear minefield at ' + place(g, a.at) + ' with unit #' + a.id
    case 'wall': return 'Raise a palisade at ' + place(g,a.at)
    case 'factory': return `Build factory at ${place(g, a.at)}`
    case 'housing': return `Build housing at ${place(g, a.at)}`
    case 'recover': return `Recover ${a.patient === undefined ? 'crews' : 'crew #' + a.patient} at ${place(g, a.at)}`
    case 'district': return `Build ${a.district === 'tower' ? 'watchtower' : a.district} at ${place(g, a.at)}`
    case 'upgrade': return `Choose ${a.bonus === 'watch' ? 'watch' : 'industry'} at ${place(g, a.at)}`
    default: return `${a.type[0]?.toUpperCase() ?? ''}${a.type.slice(1)}`
  }
}
// Show the requested price even when an order cannot afford it. Successful rows
// replace this quote with the actual debit from the rules engine.
function quote(g: Game, p: number, a: Action): number {
  switch (a.type) {
    case 'research': return Object.hasOwn(studies, a.tech) ? price(g, p, a.tech) : 0
    case 'train': return Object.hasOwn(troops, a.kind) ? trainCost(g, p, a.kind) : 0
    case 'construct': return works[a.work]?.cost ?? 0
    case 'field': return fieldCost
    case 'wall': return wallCost
    case 'factory': return 6
    case 'housing': return housingCost
    case 'district': return 4
    case 'recover': return g.cells[a.at] ? recoveryCost * recoveryTargets(g, g.cells[a.at], p, a.patient).length : 0
    case 'build': {
      const c = g.cells[a.at]
      const city = c && (a.city === undefined ? territory(g, c) : g.cells[a.city])
      return c?.resource && city?.city ? harvestCost(g, c, city) : 0
    }
    default: return 0
  }
}

type Plan = {
  view: View
  rows: { action: Action; label: string; problem?: string; cost: number }[]
}

// Moving can change the crew, its house, a chest or beacon, and the log.
// Preserve the last displayed frame while keeping unchanged tiles shared
// within the private draft. Other orders can edit multiple sites or units.
function trialFor(g: Game, p: number, action: Action): Game {
  if (action.type !== 'move') {
    // Site orders can change the selected tile and a sponsoring city.
    // Research and recovery only affect the crew and house data.
    let cells = g.cells
    if ('at' in action) {
      cells = cells.slice()
      const at = action.at, target = cells[at]
      if (target && !target.city) cells[at] = { ...target }
      for (const c of landmarks(g).towns) cells[c.id] = { ...c, city: { ...c.city! } }
    }
    return copyDraft(g, new WeakMap<object, unknown>([[g.cells, cells]]))
  }
  const trial = { ...g, units: g.units.slice(), players: g.players.slice(), log: g.log.slice() }
  if (g.news) trial.news = g.news.slice()
  const i = g.units.findIndex(u => u.id === action.id)
  if (i >= 0) trial.units[i] = { ...g.units[i] }
  const me = trial.players[p] = { ...g.players[p] }
  if (me.groups?.some(m => m.priority)) me.groups = copyDraft(me.groups)
  const c = g.cells[action.at]
  if (c?.chest || c?.beacon) {
    trial.cells = g.cells.slice()
    trial.cells[action.at] = { ...c }
  }
  return trial
}

/** Private, speculative orders using only the caller's already projected view. */
export function planOrders(r: View, actions: Action[], known?: ReadonlySet<number>): Plan {
  const view = copyState(r)
  const g = view.game
  const p = view.you
  if (g && g.players[p] && !g.players[p].out && g.winner === null && g.active !== p) {
    // The next personal turn may cross a round boundary. Do not run next(),
    // which would simulate other houses, captures, raids, and world events.
    if (p < g.active) g.round++
    g.active = p
    // Projects reassign their temporary benefits at personal turn start.
    // A different crew may receive a step, so plan with guaranteed range.
    for (const u of g.units) if (u.p === p) {
      u.moved = u.used = false
      delete u.eraMove
      delete u.eraSource
      delete u.eraSight
    }
    for (const c of cities(g, p)) {
      c.city!.trained = false
      delete c.city!.securing
    }
    if (g.round > 1) g.players[p].gold += income(g, p)
  }
  return extendPlan(r, { view, rows: [] }, actions, known)
}

// The tab may extend a plan only while it still holds the exact same live
// snapshot. Revalidation, removal, reconnect and commit rebuild from live.
export function planChart(r: View) {
  const known = new Set(r.game?.players[r.you]?.seen)
  for (const at of r.visible) known.add(at)
  return known
}
export function extendPlan(r: View, prior: Plan, actions: Action[], known: ReadonlySet<number> = planChart(r)): Plan {
  const view = { ...prior.view }, rows = prior.rows.slice()
  let g = view.game
  const p = view.you
  const original = r.game
  for (const source of actions) {
    const action = copyDraft(source)
    const row: (typeof rows)[number] = { action, label: label(g, action), cost: g && g.players[p] ? quote(g, p, action) : 0 }
    rows.push(row)
    try {
      if (!canPlan(action)) throw new RuleError('This action cannot be planned.')
      if (!g || !original || !g.players[p]) throw new RuleError('Join an active game to plan orders.')
      if ('at' in action && g.cells[action.at] && !known.has(action.at))
        throw new RuleError('This tile is not charted. Plan within your known map.')
      const trial = trialFor(g, p, action)
      const before = trial.players[p].gold
      // Block unknown steps during search, including intermediate tiles.
      // A draft neither adds temporary pieces nor records discoveries.
      applyPreview(trial, p, action, known)
      if (trial.units.some((u) => u.p === p && !known.has(u.at)))
        throw new RuleError('This order needs an uncharted tile. Plan within your known map.')
      // A site order can reference a second tile, for example its sponsor.
      if (action.type !== 'move' && trial.cells !== g.cells) {
        for (const c of trial.cells) if (c !== g.cells[c.id] && !known.has(c.id)) trial.cells[c.id] = g.cells[c.id]
      }
      row.cost = Math.max(0, before - trial.players[p].gold)
      g = trial
      view.game = g
    } catch (error) {
      row.problem = error instanceof Error ? error.message : 'This order is not available.'
    }
  }
  return { view, rows }
}
