import { botCampaignPlan } from './commandPlan.ts'
import { executeBotOrders } from './groupExecution.ts'
import { recruit, rivalStrategy } from './rivalStrategy.ts'
import { hasRoster, coverUnit, wing } from './unitRoles.ts'
import { supportPlan } from './supportPlan.ts'
import { still, supportOnly, takesLand, hasCoverRules } from './unitRoles.ts'
import {
  apply,
  samIssue, samAgainst, samRange,
  modern,
  hasWorks,
  berth,
  seaArea,
  army,
  atCoordinate,
  canSee,
  charted,
  districtChoice,
  freeSite,
  fieldStops,
  growthCities,
  canHouse,
  housingCost,
  recoveryCost,
  recoveryTargets,
  harvestCost,
  marketValue,
  maxHp,
  adjacentIds,
  around,
  capacity,
  cities,
  cityProductionIssue,
  damage,
  dist,
  has,
  level,
  moveOptions,
  on,
  peace,
  price,
  random,
  range,
  resources,
  tacticalSight,
  nearby,
  landmarks,
  distanceRow,
  stride,
  discoveryMap,
  studies,
  targets,
  territory,
  trainCost,
  troops,
  type Action,
  type Cell,
  type Game,
  type Kind,
  type Tech,
  type Unit,
} from './rules.ts'

import { fieldSpending, usefulFieldClear, townSpending } from './townBot.ts'
import { defendCities, trainDefenders } from './cityDefense.ts'
import { fobIssue } from './works.ts'
import { champions } from './champions.ts'
import { posture, preferCrew, prioritizeStudies, type Genes } from './rivals.ts'

export function botTurn(g: Game, report?: (action: Action) => void, candidate?: Genes) {
  if (g.winner !== null) return
  const p = g.active,
    me = g.players[p],
    rng = random(g.seed + g.turn * 713)
  const strategy = g.campaignRivals && me.bot ? rivalStrategy(g) : undefined
  const genes = posture(g, candidate ?? (me.rival && Object.hasOwn(champions, me.rival) ? champions[me.rival] : undefined))
  const w = strategy && !candidate ? { ...champions.crown, ...strategy } : genes
  const act = (a: Action) => {
    apply(g, p, a)
    report?.(a)
  }
  const easy = g.settings.difficulty === 'easy',
    hard = g.settings.difficulty === 'hard'
  const race = g.settings.mode === 'beacon',
    conquest = g.settings.mode === 'conquest'
  for (const t of [...g.pacts]) {
    if (t.to !== p || t.until) continue
    const siege = g.units.some(
      (u) => (u.p === p && g.cells[u.at].owner === t.from) || (u.p === t.from && g.cells[u.at].owner === p),
    )
    act({
      type: !siege && (!conquest || g.players.length > 2) && rng() < 0.75 ? 'peace' : 'cancel',
      to: t.from,
    })
  }
  const canStudy = (tech: Tech) =>
    !has(g, p, tech) && has(g, p, studies[tech][2]) && me.gold >= price(g, p, tech)
  function fight(u: Unit, vs = targets(g, u)) {
    if (!vs.length) return
    const value = (v: Unit) => {
      const c = g.cells[v.at]
      return (
        (v.hp <= damage(g, u, v) ? 10 : 0) +
        (c.owner === p ? (w ? 6 + w.defend * 0.25 : 20) : c.beacon && race ? 8 : c.city ? 6 : 0) -
        v.hp +
        (dist(g.cells[u.at], c) > range(g, v) ? (w ? w.reach / 8 : 5) : 0)
      )
    }
    // The first equal score wins, as in the original stable sort.
    let best = vs[0]
    if (vs.length > 1) {
      let score = value(best)
      for (let i = 1; i < vs.length; i++) {
        const next = value(vs[i])
        if (next > score) { score = next; best = vs[i] }
      }
    }
    act({ type: 'attack', id: u.id, at: best.at })
  }
  // Resolve immediate danger before the ordinary plan can spend the last slot
  // or send the only defender away. Build tactical sight after these actions.
  const { holding, recruits } = defendCities(g, act)
  const enemies = g.units.filter((unit) => unit.p !== p)
  // Spend on at most one upgrade per turn, only for a visible, legal air target.
  if (hasRoster(g.settings)) {
    const guard = army(g,p).find(u => u.kind === 'skyguard' && !samIssue(g,p,u) &&
      targets(g,{...u,sam:true}).some(v => v.kind === 'jet' || v.kind === 'plane'))
    if (guard) act({type:'sam', id:guard.id, at:guard.at, turn:g.turn})
  }
  if (strategy) {
    const team: Unit[] = []
    for (const u of army(g, p)) {
      if (u.used || u.moved || holding.has(u.id) || u.skipTurn === g.turn || (easy && rng() < 0.22)) continue
      const start = g.cells[u.at]
      if (g.settings.minefields && !start.city && !start.beacon && !targets(g, u).length) {
        const field = usefulFieldClear(g, u)
        if (field) { act({ type: 'clearField', at: field.id, id: u.id }); continue }
      }
      team.push(u)
    }
    executeBotOrders(g, p, botCampaignPlan(g, p, team, strategy.style), act)
  } else {
    // Keep a vanguard on contested objectives, sending the rest to different targets.
    const potential = landmarks(g).goals
    const claimed = new Set<number>()
    const visibility = tacticalSight(g, p)
    const seen = discoveryMap(g, me)
    const fleet = has(g, p, 'fleet')
    const truce = g.pacts.length > 0
    const goals: {
      id: number
      city: boolean
      steps: Uint8Array
      priority: number
      cost: number
      penalty: number
    }[] = []
    const threats: { unit: Unit; steps: Uint8Array; reach: number; threat: boolean; score: number }[] = []
    for (const u of army(g, p)) {
      if (u.used || holding.has(u.id) || (easy && rng() < 0.22)) continue
      const immediate = still(u.kind) ? targets(g, u) : undefined
      if (immediate?.length) {
        fight(u, immediate)
        continue
      }
      const start = g.cells[u.at]
      if (g.settings.minefields && !start.city && !start.beacon && !(immediate ?? targets(g, u)).length) {
        const field = usefulFieldClear(g, u)
        if (field) { act({ type: 'clearField', at: field.id, id: u.id }); continue }
      }
      const options = moveOptions(g, u)
      const visible = visibility(u)
      goals.length = threats.length = 0
      for (const c of potential) {
        let b: Cell
        if (c.beacon || visible.has(c.id)) b = c
        else if (c.city && me.chart?.[c.id]) b = charted(g, p, c, visible, seen)
        else continue
        if (
          b.owner === p ||
          (!b.city && !b.beacon && !b.chest) ||
          (b.owner !== null && truce && peace(g, p, b.owner))
        )
          continue
        let priority = b.city ? (b.city.capital !== null && conquest ? 15 : 10) : b.beacon ? (race ? 17 : 5) : 4
        if (b.city && !race && b.owner === null) priority += 2
        if (b.beacon && b.owner !== null && race) priority += 3
        if (w) {
          if (b.city) priority += ((b.city.capital === null ? w.town : w.capital) - 50) / 6
          else if (b.beacon) priority += (w.beacon - 50) / 6
        }
        const steps = distanceRow(g, b)
        goals.push({
          id: b.id,
          city: !!b.city,
          steps,
          priority,
          cost: 0.6 * steps[start.id],
          penalty: claimed.has(b.id) ? (w ? w.spread / 10 : 4) : 0,
        })
      }
      const benefit=supportPlan(g,u)
      const speed = stride(g, u)
      // A goal can be dropped from scoring only if its best possible value is
      // below another goal's worst value over this unit's whole movement range.
      // Retain nearby towns, and keep the original list for tie-breaking.
      let candidates = goals
      if (goals.length > 12 && options.length > 7) {
        let floor = -60
        for (const goal of goals) {
          const far = goal.steps[start.id] + speed
          floor = Math.max(floor, goal.priority - 2.6 * far - goal.cost - goal.penalty)
        }
        candidates = goals.filter((goal) => {
          const near = Math.max(0, goal.steps[start.id] - speed)
          return (
            (goal.city && near < 6) ||
            goal.priority - 2.6 * near - goal.cost - goal.penalty + (near === 0 ? 7 : 0) >= floor
          )
        })
      }
      const base = troops[u.kind].range
      // No crew can interact beyond its stride plus the longest attack or beacon radius.
      const radius = speed + (hasCoverRules(g) ? 6 : hasWorks(g) ? 4 : 3)
      let raid: Uint8Array | undefined
      for (const v of enemies) {
        if (v.hp <= 0) continue
        if (!raid && v.raid !== undefined && g.cells[v.raid].owner === p) raid = distanceRow(g, g.cells[v.raid])
        if (!visible.has(v.at)) continue
        const b = g.cells[v.at]
        if (dist(start, b) > radius || (truce && peace(g, p, v.p))) continue
        threats.push({
          unit: v,
          steps: distanceRow(g, b),
          reach: range(g, v, u),
          threat: (hard || (!!w && !easy)) && u.hp <= damage(g, v, u),
          score: (w ? (b.owner === p ? 8 + w.defend / 4 : w.attack / 5) : b.owner === p ? 24 : 6) + (v.hp <= damage(g, u, v) ? 6 : 0),
        })
      }
      // The board is fixed while the options for one member are compared.
      // Keep only this house's possible providers for the repeated forecasts.
      const providers = benefit && threats.some(v => wing(v.unit.kind))
        ? g.units.filter(v => v.p === p && coverUnit(g, v.kind)) : undefined
      let dest = start,
        max = -Infinity
      // Keep the stochastic choice of objective. Outside combat, record plain
      // alternatives with a unique winning goal for a possible line correction.
      const lanes = g.settings.fairOrders === true && !easy && !raid && !threats.length && candidates.length
        ? new Map<number, { goal: (typeof goals)[number]; score: number }>() : undefined
      // Preserve the original tie order and the exact sequence of random draws.
      for (const id of options) {
        const c = g.cells[id]
        const rr = supportOnly(u.kind) ? 0 : fleet && c.terrain === 'sea' ? Math.max(base, 2) : base
        let best = raid ? 19 - 5 * raid[id] : -60
        let objective: (typeof goals)[number] | undefined
        let nearTown = race
        for (const goal of candidates) {
          const d = goal.steps[id]
          if (d < 6 && goal.city) nearTown = true
          const value = goal.priority - 2.6 * d - goal.cost - goal.penalty + (d === 0 ? 7 : 0)
          if (value > best) {
            best = value
            objective = goal
          } else if (value === best) objective = undefined
        }
        if (!nearTown) {
          const frontier = atCoordinate(
            g,
            c.q + Math.sign(c.q - start.q) * 3,
            c.r + Math.sign(c.r - start.r) * 3,
          )
          if (frontier && !seen.has(frontier.id)) {
            let edge = 0
            for (const at of adjacentIds(g,c)) if (!seen.has(at)) edge++
            const exploration = (w ? w.frontier / 10 : 3) + dist(c, start) + edge
            if (exploration >= best) objective = undefined
            best = Math.max(best, exploration)
          }
        }
        let predicted: Unit | undefined
        let attack = 0, risk = 0,
          close = false
        for (const v of threats) {
          const d = v.steps[id]
          if (d < 4) close = true
          if (d <= (samAgainst(u,v.unit) ? samRange : rr))
            attack = Math.max(attack, v.score + (d > v.reach ? (w ? w.reach / 12 : 3) : 0))
          if (v.threat && d <= v.reach) best -= w ? w.caution / (hard ? 8 : 14) : 3
          // The same ordered list covers every enemy that could reach any
          // candidate tile. Reuse its distance and range for support scoring.
          if (benefit && d <= v.reach) {
            predicted ??= { ...u, at: id }
            if (providers && wing(v.unit.kind)) predicted.airShield ??= providers.some(b => dist(g.cells[b.at], c) <= 1)
            risk += damage(g, v.unit, predicted)
          }
        }
        if (benefit) {
          let edge = 0
          for (const tile of adjacentIds(g,c)) if (!seen.has(tile)) edge++
          best += benefit.value(c, risk, edge)
        }
        if (c !== start && fieldStops(g, c, u)) attack = 0
        if (c.beacon && c.owner === p && race && close) best += 10
        if (c === start && start.city) best -= 3
        if (w && c === start && u.hp < maxHp(g, u) && !attack && close) best += w.heal / 10
        const score = best + attack + rng() * (easy ? 7 : 1)
        if (
          lanes && objective && c !== start && c.owner === null && c.control === undefined &&
          !c.city && !c.beacon && !c.chest && !c.work && !c.district && c.field === undefined &&
          objective.steps[id] < objective.steps[start.id]
        ) lanes.set(id, { goal: objective, score })
        if (score > max) {
          dest = c
          max = score
        }
      }
      const chosen = lanes?.get(dest.id)?.goal
      if (lanes && chosen) {
        const goal = g.cells[chosen.id], total = chosen.steps[start.id], left = chosen.steps[dest.id]
        // Integer residuals compare equal-progress endpoints against the ideal
        // straight line. Keep the seeded choice if it is already equally good.
        const offset = (c: Cell) =>
          ((c.q - start.q) * total - (goal.q - start.q) * (total - left)) ** 2 +
          ((c.r - start.r) * total - (goal.r - start.r) * (total - left)) ** 2
        const remaining = (c: Cell) => (goal.q - c.q) ** 2 + (goal.r - c.r) ** 2
        let drift = offset(dest)
        for (const [id, { goal: objective, score }] of lanes) {
          const c = g.cells[id]
          if (objective !== chosen || chosen.steps[id] !== left || c.terrain !== dest.terrain ||
              c.deep !== dest.deep || c.resource !== dest.resource) continue
          const error = offset(c)
          if (error < drift || (error === drift && (remaining(c) < remaining(dest) ||
              (remaining(c) === remaining(dest) && score > max)))) {
            max = score
            drift = error
            dest = c
          }
        }
      }
      if (dest !== start) act({ type: 'move', id: u.id, at: dest.id })
      let nearest = -1,
        shortest = Infinity
      for (const goal of goals)
        if (goal.steps[dest.id] < shortest) {
          nearest = goal.id
          shortest = goal.steps[dest.id]
        }
      if (nearest !== -1 && (!hasRoster(g.settings) || takesLand(u.kind))) claimed.add(nearest)
      fight(u)
    }
  }
  trainDefenders(g, recruits, act)
  const owned = cities(g, p)
  const training = owned.slice().sort((a, b) => dist(a, { q: 0, r: 0 }) - dist(b, { q: 0, r: 0 }))
  if (strategy?.style === 'briar') {
    const coastal = new Set(training.filter(c => berth(g, c)))
    training.sort((a, b) => Number(coastal.has(b)) - Number(coastal.has(a)))
  }
  const train = () => {
    let free = capacity(g, p) - army(g, p).length
    if (g.settings.strongholds === true) {
      const posts = landmarks(g).works.filter((c) => c.work === 'fob' && !fobIssue(g, c, p))
      for (const c of posts) {
        if (free <= 0) return
        if (fobIssue(g, c, p)) continue
        const choices: Kind[] = race ? ['scout', 'ranger', 'guard'] : ['ranger', 'guard', 'scout']
        const kind = choices.find((k) => has(g, p, troops[k].tech) && trainCost(g, p, k) <= me.gold)
        if (kind) {
          act({ type: 'train', kind, at: c.id })
          free--
        }
      }
    }
    for (const c of training) {
      if (free <= 0) return
      if (on(g, c.id) || c.city!.securing || c.city!.trained) continue
      if (strategy) {
        const kind = recruit(g, c, strategy, rng())
        if (kind) {
          act({ type: 'train', kind, at: c.id })
          free--
        }
        continue
      }
      const choices: Kind[] = race
        ? ['rider', 'ranger', 'scout', 'guard']
        : ['titan', 'ranger', 'guard', 'rider', 'scout']
      if (rng() < 0.38) choices.unshift('guard')
      if (g.round < 6 && has(g, p, 'raiding')) choices.unshift('corsair')
      if (rng() < 0.22) choices.unshift('mage')
      if (modern(g)) {
        const roll = rng()
        const danger = enemies.some(
          (v) => v.kind === 'tank' && dist(g.cells[v.at], c) <= 5 && canSee(g, p, g.cells[v.at]),
        )
        const port = c.city!.factory && roll < 0.19 ? berth(g, c) : undefined
        const reachable = around(g, c).some(
          (b) =>
            b.terrain !== 'sea' && around(g, b).some((site) => site.terrain !== 'sea' && dist(site, c) >= 2),
        )
        if (hasRoster(g.settings) && port && seaArea(g,port)>=6) choices.unshift('destroyer')
        else if (hasRoster(g.settings) && c.city!.factory && roll<.29)
          choices.unshift(roll<.08?'drone':roll<.16?'awacs':roll<.20?'recovery':roll<.24?'skyguard':'jet')
        else if (hasRoster(g.settings) && reachable && c.city!.factory && roll<.41) choices.unshift('railgun')
        else if (hasRoster(g.settings) && reachable && roll>.92) choices.unshift('engineer')
        else if (danger && roll < 0.53 && reachable) choices.unshift('breaker')
        else if (port && seaArea(g, port) >= 6) choices.unshift('battleship')
        else if (c.city!.factory && roll < 0.36)
          choices.unshift(!reachable || rng() < 0.48 ? 'plane' : 'artillery')
        else if (reachable && roll < 0.57) choices.unshift('tank')
        else if (reachable && roll < 0.67) choices.unshift('breaker')
      }
      if (w) preferCrew(choices, w, rng())
      const k = choices.find((k) => has(g, p, troops[k].tech) && trainCost(g, p, k) <= me.gold)
      if (k) {
        act({ type: 'train', kind: k, at: c.id })
        free--
      }
    }
  }
  // Avoid spending the opening income on a factory before the economy
  // can replace it. Urgent city defense always has first claim.
  const campaignEconomy = strategy && !race && !easy
  const closing = campaignEconomy && !conquest && g.round > (g.settings.sandbox?.rounds ?? 20) - 3
  if (campaignEconomy && g.round <= 3 && army(g, p).length >= 2 && canStudy('trade'))
    act({ type: 'research', tech: 'trade' })
  if (closing) {
    // Use the same late research opportunity as a player's Score Campaign.
    const topics = (Object.keys(studies) as Tech[]).sort((a, b) => price(g, p, a) - price(g, p, b))
    for (let i = 0; i < 2; i++) {
      const tech = topics.find(canStudy)
      if (!tech) break
      act({ type: 'research', tech })
    }
  }
  const minimum = w ? 1 + Math.floor(w.recruit / 30) : 2
  const thin = campaignEconomy && army(g, p).length < Math.min(capacity(g, p), owned.length * 2)
  if (thin || army(g, p).length < minimum + Number(hard)) train()
  if (!closing) townSpending(g, act, 'economy')
  const factoryBudget = campaignEconomy ? 6 + trainCost(g, p, 'guard') : 6
  if (!closing && hasWorks(g) && g.round >= 2 && me.gold >= factoryBudget && (w ? rng() * 100 < w.factory : (g.round + p) % 3 !== 0)) {
    const target = training.find((c) => !c.city!.factory && !c.city!.securing && !cityProductionIssue(g, c))
    if (target) act({ type: 'factory', at: target.id })
  }
  const plan: Tech[] = race
    ? [
        'trails',
        'trade',
        'riding',
        'tactics',
        'drill',
        'sailing',
        'hulls',
        'fleet',
        'masonry',
        'guilds',
        'lore',
        'steel',
      ]
    : [
        'trade',
        'tactics',
        'trails',
        'drill',
        'sailing',
        'steel',
        'masonry',
        'hulls',
        'fleet',
        'guilds',
        'riding',
        'lore',
      ]
  if (me.tech.length === 1 && rng() < 0.45) plan.unshift('raiding', 'farms')
  plan.push('raiding', 'salvage', 'blockade', 'farms', 'stores', 'planning')
  if (strategy && !candidate) plan.unshift(...strategy.research)
  else if (w) prioritizeStudies(plan, w)
  const study = () => {
    const tech = plan.find(canStudy)
    if (tech && (!easy || rng() < 0.55)) act({ type: 'research', tech })
  }
  const growthFirst = w && rng() * 100 < w.develop
  if (!growthFirst) study()
  if (!growthFirst && (hard || race || (w && w.recruit > 70))) train()
  // The only harvests a house can claim are within two steps of a town.
  // Visit in map order because a harvest can grow the border during this loop.
  const available = new Set<number>()
  if (me.gold > 0)
    for (const city of owned) {
      if (city.city!.pop >= 5) continue
      for (const c of nearby(g, city)) if (c.resource && c.built === undefined) available.add(c.id)
    }
  for (const id of [...available].sort((a, b) => a - b)) {
    if (!me.gold) break
    const c = g.cells[id]
    if (c.resource && c.built === undefined) {
      const entry = resources[c.resource],
        b = growthCities(g, c, p).find(city => !cityProductionIssue(g, city))
      if (
        b?.owner === p &&
        freeSite(g, c, p) &&
        b.city!.pop < 5 &&
        has(g, p, entry[3]) &&
        me.gold >= harvestCost(g, c, b)
      )
        act({ type: 'build', at: c.id, city: b.id })
    }
  }
  // Housing purchases follow resource development and reserve enough for a basic crew.
  for (const c of owned) {
    if (me.gold < housingCost + (w ? Math.floor((100 - w.develop) / 16) : 3)) break
    if (!cityProductionIssue(g, c) && canHouse(g, c, p)) act({ type: 'housing', at: c.id })
  }
  for (const c of owned)
    if (level(c) > 1 && !c.city!.watch && !c.city!.industry)
      act({ type: 'upgrade', at: c.id, bonus: 'industry' })
  for (const city of owned) {
    if (me.gold < 4 || level(city) < 2 || cityProductionIssue(g, city)) continue
    const risk = g.units.some(
      (u) => u.p !== p && dist(g.cells[u.at], city) <= 3 && canSee(g, p, g.cells[u.at]),
    )
    const protect = w ? rng() * 100 < w.tower + (risk ? 32 : -25) : risk
    const kind = protect ? 'tower' : 'market'
    if (!districtChoice(g, city, kind)) continue
    const options = nearby(g, city).filter((c) => freeSite(g, c, p) && territory(g, c) === city)
    const value = (c: Cell) => (protect ? -dist(c, city) : marketValue(g, c, city))
    const site = options.sort((a, b) => value(b) - value(a))[0]
    if (site) act({ type: 'district', at: site.id, district: kind })
  }
  townSpending(g, act, 'defense')
  if (growthFirst) study()
  train()
  // City recovery purchases reserve gold for another basic crew and favor units that cannot rest.
  for (const city of owned) {
    if (me.gold < recoveryCost + 3) break
    const patients = recoveryTargets(g, city, p)
    if (patients.some((u) => u.moved || u.used) && me.gold >= patients.length * recoveryCost + 3)
      act({ type: 'recover', at: city.id })
  }
  // End city recovery
  fieldSpending(g, act)
  act({ type: 'end' })
}
