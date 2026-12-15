import { eraTitles, isDirection, lastRound, newEraPlan, qualifies, renewalRounds, type Direction, type EraPlan } from './eraPlan.ts'
import { hull, wing } from './unitRoles.ts'
import {
  apply, army, berth, canField, capacity, cities, cityProductionIssue, dist, has, maxHp, moveOptions,
  needsFactory, on, populationGoal, populationLimit, refreshWorld, settlementIssue, settlementSite,
  sight, trainCost, troops, withinRadius, type Cell, type Game, type Kind, type Player, type Unit,
} from './rules.ts'

function preferred(player: Player, choice: unknown): Direction {
  if (!player.bot) return isDirection(choice) ? choice : 'A'
  switch (player.rival) {
    case 'rook': case 'forge': return 'B'
    case 'kestrel': case 'briar': case 'vesper': return 'E'
    default: return 'A'
  }
}

// Called only when starting a new match after seating and bot assignment.
// Older saves have no plan. Loading, polling and transferring a seat never award a project.
export function startEras(g: Game, choices: (Direction | undefined)[] = []) {
  const s = g.settings
  if (!s.roster || !s.strongholds || s.trial || s.sandbox || s.trainingGround ||
    (s.era !== 'works' && s.era !== 'ready') || g.players.some(p => p.eraPlan)) return
  for (const player of g.players)
    player.eraPlan = newEraPlan(s, preferred(player, choices[player.id]))
  beginProjects(g)
}

const ground = (u: Unit) => !hull(u.kind) && !wing(u.kind)
function benefit(plan: EraPlan, index: number, round: number, amount = 1) {
  plan.used[index] += amount
  plan.first[index] ||= round
}

// Count real extensions, including delegated moves. Call after validating a move
// and before arrival. The ordinary range calculation leaves the unit untouched.
export function useExtraMove(g: Game, u: Unit, at: number) {
  const plan = g.players[u.p].eraPlan
  const index = u.eraSource
  if (!plan || index === undefined || !u.eraMove || moveOptions(g, { ...u, eraMove: 0 }).includes(at)) return
  if (index === 5 && g.round > lastRound(plan, index)) {
    const opening = renewalRounds.find(start => g.round >= start && g.round <= start + 2)
    if (!opening) return
    const entry = plan.delivered.find(row => row[3] === opening)
    if (!entry) plan.delivered.push([g.round, 'travel', 1, opening])
    else if (entry[0] === g.round) entry[2]++
  } else benefit(plan, index, g.round)
}

// A new colony must be legal using only what this house can see. Prefer
// the nearest location and use tile order to settle ties deterministically.
function coast(g: Game, p: number, towns: Cell[]) {
  if (!towns.length) return
  const visible = sight(g, p)
  let best: Cell | undefined, distance = Infinity
  for (const id of visible) {
    const c = g.cells[id]
    if (c.terrain === 'sea' || !withinRadius(g, c, 2).every(at => visible.has(at))) continue
    if (on(g, id) || settlementIssue(g, p, c) || !settlementSite(g, c).coastal) continue
    const steps = Math.min(...towns.map(h => dist(h, c)))
    if (!best || steps < distance || (steps === distance && id < best.id)) {
      best = c
      distance = steps
    }
  }
  return best
}

function recruit(g: Game, p: number, towns: Cell[], index: number, kind?: Kind) {
  const plan = g.players[p].eraPlan!
  const wait = (reason: NonNullable<EraPlan['waiting']>['reason']) => {
    plan.waiting = { index, reason }
    return false
  }
  if (!kind) return wait('loss')
  if (!canField(g, kind) || !has(g, p, troops[kind].tech)) return wait('study')
  if (army(g, p).length >= capacity(g, p)) return wait('slots')
  if (!towns.length) return wait('town')
  const capable = towns.filter(c => !needsFactory(kind) || c.city!.factory)
  if (!capable.length) return wait('factory')
  const idle = capable.filter(c => !c.city!.trained)
  if (!idle.length) return wait('training')
  const empty = idle.filter(c => !on(g, c.id))
  if (!empty.length) return wait('occupied')
  const town = empty.find(c => !hull(kind) || berth(g, c))
  if (!town) return wait('berth')
  // Cover exactly the normal price, so slot use, division assignment and all
  // training checks follow the same path as a paid order.
  const player = g.players[p], gold = player.gold
  player.gold += trainCost(g, p, kind)
  try {
    apply(g, p, { type: 'train', kind, at: town.id })
  } finally {
    player.gold = gold
  }
  return true
}

function adapt(g: Game, p: number, index: number, towns: Cell[], crews: Unit[]): 'B' | 'E' {
  switch (index) {
    case 0: return g.settings.mode === 'beacon' ? 'E' : 'B'
    case 1: return towns.length >= 2 || crews.length === capacity(g, p) ? 'B' : 'E'
    case 2: return towns.some(c => !c.city!.factory) ? 'B' : 'E'
    case 3: return crews.some(u => u.hp < maxHp(g, u)) ? 'B' : 'E'
    case 4: return g.players[p].eraLoss && crews.length < capacity(g, p) ? 'E' : 'B'
    default: return g.settings.mode !== 'beacon' && coast(g, p, towns) ? 'B' : 'E'
  }
}

export function beginProjects(g: Game) {
  const p = g.active, r = g.round, me = g.players[p], plan = me.eraPlan
  if (!plan || me.out || g.winner !== null) return
  delete plan.waiting
  const crews = army(g, p)
  let changed = false
  for (const u of crews) {
    if (!u.eraMove && !u.eraSight) continue
    delete u.eraMove
    delete u.eraSight
    delete u.eraSource
    changed = true
  }
  // If several crews were lost between turns, remember the last in recruitment order.
  if (me.eraLoss) me.eraLoss.id = 0
  const homes = cities(g, p)
  const towns = homes.filter(c => !cityProductionIssue(g, c))
    .sort((a, b) => a.city!.pop - b.city!.pop || a.id - b.id)
  if (qualifies(g.settings, plan.next, me.tech.length, r)) {
    const k = plan.next++
    plan.choices[k] = plan.pref === 'A' ? adapt(g, p, k, towns, crews) : plan.pref
    plan.earned[k] = r
  }
  const boost = (u: Unit, index: number, steps: number, opening = plan.earned[index]) => {
    if (u.moved || u.used || u.eraMove) return false
    u.eraMove = steps
    u.eraSource = index
    plan.moveReady ??= {}
    plan.moveReady[opening] ||= r
    changed = true
    return true
  }
  for (let j = 0; j < plan.next; j++) {
    if (!plan.earned[j] || r > lastRound(plan, j)) continue
    const build = plan.choices[j] === 'B', unused = !plan.used[j]
    const grant = (n = 1) => benefit(plan, j, r, n)
    switch (j) {
      case 0: {
        if (build) {
          if (unused && towns.length && towns[0].city!.pop < 5) {
            towns[0].city!.pop++
            grant()
            changed = true
          }
        } else {
          const scout = crews.find(u => u.kind === 'scout' && !u.moved && !u.used)
          if (scout) {
            const old = sight(g, p).size
            boost(scout, j, 1)
            scout.eraSight = 1
            const added = sight(g, p).size - old
            if (added > 0) grant(added)
          }
        }
        break
      }
      case 1:
        if (build) {
          if (towns.length >= 2) { me.gold += 2; grant(2) }
        } else if (unused && recruit(g, p, towns, j, 'scout')) grant()
        break
      case 2:
        if (build) {
          const c = towns.find(t => !t.city!.factory)
          if (unused && c) { c.city!.factory = true; grant(); changed = true }
        } else {
          let left = 2
          for (const u of crews)
            if (ground(u) && towns.some(c => dist(g.cells[u.at], c) <= 1) && boost(u, j, 2) && !--left) break
        }
        break
      case 3: {
        if (build) {
          const missing = (u: Unit) => maxHp(g, u) - u.hp
          const injured = crews.filter(u => missing(u) > 0).sort((a, b) => missing(b) - missing(a) || a.id - b.id)[0]
          if (injured) {
            const hp = Math.min(3, missing(injured))
            injured.hp += hp
            grant(hp)
          }
        } else {
          const far = (u: Unit) => Math.min(...homes.map(c => dist(g.cells[u.at], c)))
          const scout = crews.filter(u => u.kind !== 'awacs').sort((a, b) => far(b) - far(a) || a.id - b.id)[0]
          if (scout) {
            const old = sight(g, p).size
            scout.eraSight = 2
            changed = true
            const added = sight(g, p).size - old
            if (added > 0) grant(added)
          }
        }
        break
      }
      case 4:
        if (build) {
          const c = towns.filter(t => t.city!.pop < 5).at(-1)
          if (unused && c) {
            const residents = Math.min(2, 5 - c.city!.pop)
            c.city!.pop += residents
            grant(residents)
            changed = true
          }
        } else if (unused && recruit(g, p, towns, j, me.eraLoss?.kind)) {
          grant()
          delete me.eraLoss
        }
        break
      case 5:
        if (build) {
          const c = unused && coast(g, p, towns)
          if (c) {
            const site = settlementSite(g, c)
            me.settledTurn = g.turn
            c.owner = p
            c.city = { name: 'Shoal ' + c.id, capital: null, pop: site.pop, trained: true,
              securing: true, ...(site.wall ? { wall: true } : {}) }
            grant()
            changed = true
          }
        } else for (const u of crews) if (ground(u)) boost(u, j, 2)
        break
    }
  }
  if (g.settings.mode === 'conquest' && plan.next === eraTitles.length && r > lastRound(plan, 5)) {
    const day = renewalRounds.find(start => r >= start && r <= start + 2)
    if (day && !plan.delivered.some(row => row[3] === day)) {
      if (plan.choices[5] === 'B') {
        const c = towns.find(t => t.city!.pop < populationLimit(g) && populationGoal(g, t) - t.city!.pop <= 2)
        if (c) {
          const count = populationGoal(g, c) - c.city!.pop
          c.city!.pop += count
          plan.delivered.push([r, 'level', count, day])
          changed = true
        }
      } else {
        const ready = crews.filter(u => ground(u) && !u.used && !u.moved && !u.eraMove)
        for (let i = 0; i < Math.min(2, ready.length); i++)
          boost(ready[(2 * (r - day) + i) % ready.length], 5, 1, day)
      }
    }
  }
  if (changed) refreshWorld(g)
}
