import { copyState } from './draft.ts'
import { hasRoster } from './unitRoles.ts'
import { takesLand } from './unitRoles.ts'
import {
  RuleError, berth, apply, army, canField, canHouse, capacity, cities, cityProductionIssue, dist, freeSite, growthCities,
  harvestCost, has, housingCost, level, nearby, on, peace, price, resources, sight, studies, trainCost, troops,
  type Action, type Cell, type Game, type Kind, type Mode, type Tech,
} from './rules.ts'
import { commandPlan, type CommandStep } from './commandPlan.ts'
import { publicGame } from './view.ts'

export type Style = 'division' | 'support'
export type CampaignOptions = { style: Style; cities: boolean; reserves: boolean; launch: boolean }
export type Suggestion = { action: Action; cost: number }
export type Draft = { orders: Suggestion[]; now: CommandStep[]; later: CommandStep[]; warning?: string }

// The opening includes two setup orders. After round six in a beacon
// race, the division needs less city work while it finishes the race.
export const campaignLimit = (round: number, mode: Mode) =>
  round === 1 ? 4 : mode === 'beacon' && round > 6 ? 1 : 2

// Use exactly the chart available in the UI, including when self-play calls
// from the full game. A preview cannot use discoveries from a proposed move.
export function campaignView(g: Game, p: number) {
  return publicGame(g,p,sight(g,p))
}

// A saved Capture, Control, Move or Defend is never converted into a
// Campaign. The player may review city orders for their existing divisions.
export function existingCampaign(g: Game, p: number): Style | undefined {
  const groups = g.players[p].groups ?? []
  if (groups.length === 1 && groups[0].job === 'campaign' && groups[0].division?.mode === 'auto')
    return 'division'
  if (!g.settings.trial && groups.some(m => m.division?.mode === 'auto')) return 'support'
}

export function canReviewCampaign(g: Game, p: number) {
  return !eligible(g,p,existingCampaign(g,p) ?? 'division')
}

// Only advertise a review when it contains a decision. Asking for the first
// candidate needs neither a second army forecast nor a simulated purchase.
export function hasCitySuggestion(chart: Game, p: number) {
  if (!existingCampaign(chart,p) || !canReviewCampaign(chart,p) ||
      chart.players[p].campaignTurn === chart.turn) return false
  let found = false
  suggestCityOrders(chart,p,() => !found,() => { found = true })
  return found
}

function eligible(g: Game, p: number, style: Style) {
  if (!g.settings.strongholds || g.players[p].bot || g.players[p].out || g.settings.trial?.pinehaven ||
      g.active !== p || g.winner !== null || g.settings.sandbox?.watch)
    return 'Review orders on your turn.'
  if (g.players[p].groups?.length ? existingCampaign(g,p) !== style : style !== 'division')
    return 'Your existing group orders stay in place. Manage them under Orders.'
}

// Orders for linked cities never replace a queue or redirect a recruit from
// a paused division. Unlinked cities require the explicit reserves setting.
export function planningCities(g: Game,p: number) {
  const groups = g.players[p].groups ?? [], owned = cities(g,p)
  if (!groups.length) return owned
  const reserves = groups.some(m => m.job === 'campaign' && m.division?.mode === 'auto' && m.division.reserves)
  return owned.filter(c => {
    const linked = groups.find(m => m.division?.cities.includes(c.id))
    return linked ? linked.division!.mode === 'auto' : reserves
  })
}

// All purchases and field orders use the ordinary rules. The caller may
// decline the entire list or disable the city suggestions. Never end a turn.
export function campaignDraft(view: Game, p: number, options: CampaignOptions, already = 0): Draft {
  const draft: Draft = { orders: [], now: [], later: [] }
  const warning = eligible(view,p,options.style)
  if (warning) return { ...draft, warning }
  const g = copyState(view), me = g.players[p], owned = cities(g,p)
  const crew = army(g,p).filter(u => !u.manual && u.skipTurn !== g.turn && u.orderedTurn !== g.turn)
  const started = existingCampaign(g,p)
  // A wiped-out division can be formed again, even late in a match.
  // Never force city spending just to restore a standing order.
  const budget = campaignLimit(g.round,g.settings.mode)
  const limit = started === 'support' ? Math.min(2,budget) :
    !started && crew.length ? Math.max(2,budget) : budget
  const room = () => draft.orders.length + already < limit
  const order = (action: Action) => {
    const before = me.gold
    apply(g,p,action)
    // Only rely on gold already in hand, even if a move finds a chest.
    me.gold = Math.min(before,me.gold)
    draft.orders.push({ action, cost: before - me.gold })
  }
  // The first Send now is part of the group order, exactly as on the map.
  // A fresh division never takes over units assigned to a different group.
  if (!started && crew.length && already + 2 <= limit) {
    const task = { members: crew.map(u => u.id), job: 'campaign' as const,
      fire: 'free' as const, radius: 3 as const, targets: [crew[0].at] }
    if (g.round === 1 && options.launch) {
      const rows = commandPlan(g,p,[{ ...task, id: (me.groupSeq ?? 0) + 1 }])
      if (rows.some(s => s.move !== undefined || s.attack !== undefined)) draft.now = rows
    }
    order({ type: 'groupOrder', order:task, ...(draft.now.length ? { dispatch:true } : {}) })
    order({ type: 'division', id: me.groups![0].id, division: {
      name: 'Pinewatch', mode: 'auto', cities: owned.map(c => c.id),
      ...(options.reserves ? { reserves: true } : {}),
    } })
  }
  if (options.cities && room()) suggestCityOrders(g,p,room,order)
  const auto = me.groups?.filter(m => !m.division || m.division.mode === 'auto')
  draft.later = commandPlan(g,p,auto)
  return draft
}

// Lists are in purchase order. Repeated entries give a second recruit of
// that kind before rotating. A full city queue always takes precedence.
const expansion: Tech[] = ['trade','trails','tactics','drill','steel','sailing']
const follow: Tech[] = [
  'tactics','drill','trails','sailing','steel','masonry','hulls','fleet','riding',
  'guilds','lore','raiding','salvage','farms','stores','planning','blockade',
]
type CityPlan = {
  topics: Tech[]
  roster: Kind[]
  late: Kind[]
  firstRepeat: Kind
  crewGoal: number
  repeats: number
  trainedRepeats: number
  reserve: number
}
const cityPlans: Record<Mode, CityPlan> = {
  conquest: {
    topics: expansion, roster: ['ranger'], late: ['titan'], firstRepeat:'guard',
    crewGoal:3, repeats:2, trainedRepeats:8, reserve:0,
  },
  score: {
    topics: expansion, roster: ['ranger','ranger','guard'], late: ['titan'], firstRepeat:'guard',
    crewGoal:4, repeats:2, trainedRepeats:7, reserve:5,
  },
  beacon: {
    topics: ['trails','trade','tactics','drill','steel','sailing'],
    roster: ['scout','scout','rider'], late: ['guard','ranger','guard'], firstRepeat:'corsair',
    crewGoal:5, repeats:3, trainedRepeats:7, reserve:7,
  },
}

// The caller owns a projected scratch game. Applying each accepted suggestion
// to that copy lets the next one account for the actual remaining resources.
// A manual-play control in self-play uses this identical city policy.
export function suggestCityOrders(
  g: Game, p: number, room: () => boolean, order: (action: Action) => void,
) {
  const mode = g.settings.mode, plan = cityPlans[mode]
  const me = g.players[p], owned = planningCities(g,p)
  const opponents = g.units.filter(u => u.p !== p && !peace(g,p,u.p))
  // Use only visible pieces. Give our own threatened capital first choice
  // of a recruit. Ties go to the same town on the client and the server.
  const threatened = (c: Cell) => opponents.some(u => (hasRoster(g.settings)?takesLand(u.kind):u.kind !== 'plane') && dist(g.cells[u.at],c) <= 3)
  const priority = new Map(owned.map(c => {
    const distance = opponents.length ? Math.min(...opponents.map(u => dist(g.cells[u.at],c))) : dist(c,{q:0,r:0})
    return [c.id,distance - (c.city!.capital === p && threatened(c) ? 8 : 0)]
  }))
  owned.sort((a,b) => priority.get(a.id)! - priority.get(b.id)! || a.id - b.id)

  // A paused queue can still reserve a site across a shared city border.
  // A stopped or customized queue must remain under manual control.
  const reserved = new Set((me.production ?? []).flatMap(q => q.items.map(item => item.at)))
  const queueAt = (c: Cell) => me.production?.find(q => q.at === c.id)
  const eligible = (c: Cell) => {
    const queue = queueAt(c)
    return !cityProductionIssue(g,c) && (!queue || (!queue.paused && !queue.items.length && !!queue.repeat))
  }
  const repeating = () => me.production?.filter(q => q.repeat && !q.paused).length ?? 0
  const strength = () => army(g,p).length
  const canTrain = () => strength() < capacity(g,p)
  function recruit(c: Cell, first?: Kind, repeat = false) {
    if (!room() || !eligible(c)) return false
    if (repeat ? queueAt(c) : c.city!.trained || on(g,c.id) || !canTrain()) return false
    const roster = has(g,p,'steel') ? plan.late : plan.roster
    const preferred = first ?? roster[(repeat ? repeating() : strength()) % roster.length]
    const choices: Kind[] = [preferred,...roster,'guard','scout']
    // In full-roster matches vary one-off suggestions after a house can
    // support a few ground crews. Never buy locked units, fill every slot
    // with support or change a player's existing production queue.
    if (hasRoster(g.settings) && !repeat && !first && c.city!.factory && strength()>=3) {
      const crew=army(g,p)
      const additions:Kind[]=['skyguard','jet','railgun','recovery','drone','awacs']
      if(berth(g,c))additions.unshift('destroyer')
      const available=additions.filter(k=>!crew.some(u=>u.kind===k))
      if(crew.filter(u=>takesLand(u.kind)).length>=Math.ceil(crew.length/3))choices.unshift(...available)
    }
    const kind = choices.find(k => has(g,p,troops[k].tech) && canField(g,k) &&
      (repeat || me.gold >= trainCost(g,p,k)))
    if (!kind) return false
    const action = {type:'train' as const, at:c.id, kind}
    if (repeat) order({type:'enqueue', at:c.id, order:action, repeat:true})
    else order(action)
    return true
  }
  function enlist(count: number, first?: Kind, urgent = false) {
    for (const c of owned) {
      if (!room() || count <= 0 || !canTrain()) break
      if ((!urgent || threatened(c)) && recruit(c,first)) count--
    }
  }
  function queueUntil(count: number) {
    for (const c of owned) {
      if (!room() || repeating() >= count) break
      recruit(c,repeating() === 0 ? plan.firstRepeat : undefined,true)
    }
  }
  function study(topics: readonly Tech[], count = 1) {
    for (const tech of topics) {
      if (!room() || count <= 0) break
      if (!has(g,p,tech) && has(g,p,studies[tech][2]) && me.gold >= price(g,p,tech)) {
        order({type:'research',tech})
        count--
      }
    }
  }
  function industry() {
    for (const c of owned) {
      if (!room()) break
      if (level(c) > 1 && !c.city!.industry && !c.city!.watch && eligible(c))
        order({type:'upgrade',at:c.id,bonus:'industry'})
    }
  }
  // A new city level can extend a border. Stop selecting growth sites
  // until the next public chart tells us which ones the city now owns.
  let bordersChanged = false
  function grow() {
    if (!room() || bordersChanged) return
    const towns = owned.filter(c => eligible(c) && c.city!.pop < 5)
      .sort((a,b) => level(a) - level(b) || b.city!.pop - a.city!.pop)
    for (const c of towns) {
      if (!room() || me.gold < 1) break
      const before = level(c)
      const sites = nearby(g,c).filter(b => !reserved.has(b.id) && b.resource && freeSite(g,b,p) &&
        me.seen.includes(b.id) && has(g,p,resources[b.resource][3]) && growthCities(g,b,p).includes(c))
      sites.sort((a,b) => harvestCost(g,a,c) - harvestCost(g,b,c) || a.id - b.id)
      for (const b of sites) {
        if (!room() || me.gold < harvestCost(g,b,c) || c.city!.pop >= 5) break
        order({type:'build',at:b.id,city:c.id})
        if (before === 1 && level(c) > 1) break
      }
      if (room() && level(c) === before && me.gold >= housingCost && canHouse(g,c,p))
        order({type:'housing',at:c.id})
      if (before === 1 && level(c) > 1) {
        bordersChanged = true
        industry()
        return
      }
    }
  }

  // The first review includes the division and its standing orders. The
  // two remaining choices can recruit, start a queue or develop the city.
  const topics:readonly Tech[]=hasRoster(g.settings) ?
    [...plan.topics,'hulls','fleet','riding','lore','farms','stores','planning'] : plan.topics
  if (g.round === 1) {
    if (mode !== 'beacon') study(topics)
    enlist(1,mode === 'conquest' ? 'ranger' : 'scout')
    queueUntil(1)
    industry()
    grow()
    return
  }

  // In a score game, a cheap discovery can pay off immediately even
  // when there is no time left for another production cycle.
  if (mode === 'score' && g.round > (g.settings.sandbox?.rounds ?? 20) - 3) {
    const cheap = [...new Set<Tech>([...topics,...follow,'trade'])]
    study(cheap.sort((a,b) => price(g,p,a) - price(g,p,b)),2)
  }
  if (owned.some(c => c.city!.capital === p && threatened(c))) {
    if (mode === 'beacon') study(['tactics','drill'])
    enlist(1,mode === 'beacon' ? undefined : 'guard',true)
  }
  if (mode !== 'conquest') {
    if (has(g,p,'tactics')) study(['drill'])
    enlist(2,'guard',true)
  }
  if (!strength()) enlist(1)

  // Conquest builds a longer recruiting queue before researching further.
  // High score and Beacon give existing towns their bonus earlier.
  if (mode !== 'conquest') industry()
  if (mode !== 'beacon') study(topics.slice(0,1))
  enlist(plan.crewGoal - strength())
  if (mode === 'conquest') queueUntil(plan.repeats)
  else study(topics)
  if (!repeating()) queueUntil(1)
  enlist(1)
  study(topics,mode === 'beacon' ? 2 : 1)
  industry()
  queueUntil(has(g,p,'drill') ? plan.trainedRepeats : plan.repeats)
  grow()
  if (me.gold >= plan.reserve) enlist(2)
  study(topics)
  study(follow)
  industry()
}

// One reviewed request carries preferences and a stale-preview check. The
// server generates the actions itself using only the active player's chart.
export type Approval = {
  type: 'approvePlan'
  turn: number
  options: CampaignOptions
  review: string
  finishTurn: boolean
}

// This is a version check, not authorization. Keep it small on large maps.
// Only the live position, authenticated seat and rules authorize each order.
export function reviewKey(draft: Draft) {
  const text = JSON.stringify(draft)
  let a = 2166136261, b = 5381
  for (let i=0; i<text.length; i++) {
    a = Math.imul(a ^ text.charCodeAt(i),16777619)
    b = Math.imul(b,33) ^ text.charCodeAt(i)
  }
  return (a >>> 0).toString(36) + '-' + (b >>> 0).toString(36)
}

export function approvePlan(g: Game, p: number, request: Approval) {
  const me = g.players[p], options = request.options
  if (!g.settings.strongholds || !me || me.out || me.bot || g.active !== p || g.winner !== null ||
      request.turn !== g.turn || me.campaignTurn === g.turn || !options ||
      (options.style !== 'division' && options.style !== 'support') ||
      typeof options.cities !== 'boolean' || typeof options.launch !== 'boolean' ||
      typeof options.reserves !== 'boolean' || typeof request.finishTurn !== 'boolean' ||
      typeof request.review !== 'string' ||
      (request.finishTurn && (g.round <= 1 || !existingCampaign(g,p))))
    throw new RuleError('Review your campaign on your turn.')
  const draft = campaignDraft(campaignView(g,p),p,options)
  if (draft.warning || !draft.orders.length || request.review !== reviewKey(draft))
    throw new RuleError('The plan changed. Review the new orders first.')
  // Both save adapters apply this inside the normal room transaction.
  for (const row of draft.orders) apply(g,p,row.action)
  me.campaignTurn = g.turn
  if (request.finishTurn && g.winner === null) apply(g,p,{type:'end'})
}
