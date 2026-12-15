import {
  army, around, capacity, cities, discoveryMap, dist, fieldClearers, fieldCost, fieldSite, fieldStops, has, landmarks, maxHp, peace, price, sightMask, studies,
  type Action, type Cell, type Game, type Tech, type Unit, type Work,
} from './rules.ts'
import { workIssue, workSites, workValue, works, wallCost, wallIssue } from './works.ts'

// Town spending is deliberately bounded: keep a basic crew's wages and buy only
// one investment per pass, so expansion and research still compete for gold.
export function townSpending(g: Game, act: (action: Action) => void, phase: 'economy' | 'defense') {
  if (g.settings.strongholds !== true) return
  if (g.players[g.active].gold < (phase === 'economy' ? 6 : 5)) return
  const p = g.active, me = g.players[p], crew = army(g, p)
  const owned = cities(g, p).filter((c) => !c.city!.securing)
  const visible = sightMask(g, p)
  const survey = { seen: discoveryMap(g, me), visible }
  const foes = g.units.filter((u) => u.p !== p && visible.has(u.at) && (!g.pacts.length || !peace(g, p, u.p)))
  const danger = (c: Cell) => foes.some((u) => dist(c, g.cells[u.at]) <= 4)
  const reserve = 3
  let best: { site: Cell; kind: Work; value: number } | undefined
  const consider = (site: Cell, kind: Work, value: number) => {
    if (value > 0 && me.gold >= works[kind].cost + reserve && (!best || value > best.value))
      best = { site, kind, value }
  }
  if (phase === 'economy') {
    // An imminent beacon finish makes long-payback projects a poor purchase.
    const horizon = g.settings.mode === 'beacon'
      ? Math.max(0, (g.settings.sandbox?.lights ?? 8) - Math.max(...g.players.map((s) => s.light)))
      : (g.settings.sandbox?.rounds ?? (g.settings.mode === 'score' ? 20 : 40)) - g.round
    if (horizon < 3 || crew.length < 2) return
    const remaining = (Object.keys(studies) as Tech[]).filter((t) => !has(g, p, t) && price(g, p, t) > 2).length
    for (const city of owned) {
      if (danger(city)) continue
      for (const kind of ['mill', 'harbor', 'library'] as const) {
        if (me.gold < works[kind].cost + reserve) continue
        if (kind === 'library' && (remaining < 8 || horizon < 8)) continue
        for (const site of workSites(g, city, kind, survey)) {
          // Do not destroy a harvest even after population reaches its limit.
          if (site.resource && site.built === undefined) continue
          const growth = kind === 'mill' && city.city!.pop < 5 ? 2 : 0
          const value = kind === 'library' ? 1.3 : workValue(g, site, kind) + growth
          if (kind !== 'library' && value * Math.min(horizon, 5) < works[kind].cost + 1) continue
          consider(site, kind, value / works[kind].cost)
        }
      }
    }
  } else {
    const clinics = me.gold >= works.infirmary.cost + reserve
      ? landmarks(g).works.filter((c) => c.work === 'infirmary' && c.built !== undefined && g.cells[c.built]?.owner === p)
      : []
    for (const city of owned) {
      if (danger(city) && !wallIssue(g, city, p) && me.gold >= wallCost + reserve) {
        act({ type: 'wall', at: city.id })
        return
      }
      if (crew.length >= capacity(g, p) && me.gold >= works.barracks.cost + 4)
        for (const site of workSites(g, city, 'barracks', survey)) {
          if (!site.resource) consider(site, 'barracks', 1)
        }
      for (const site of me.gold >= works.infirmary.cost + reserve ? workSites(g, city, 'infirmary', survey) : []) {
        if (site.resource) continue
        const healing = crew.reduce((sum, u) => sum + (dist(site, g.cells[u.at]) <= 1 && !clinics.some((c) => dist(c, g.cells[u.at]) <= 1) ? Math.min(2, maxHp(g, u) - u.hp) : 0), 0)
        if (healing >= 4) consider(site, 'infirmary', healing)
      }
    }
    // A forward post must bring recruitment closer to a known objective, and
    // never consume the last money needed to recruit from it.
    if (me.gold >= works.fob.cost + 5 && crew.length < capacity(g, p)) {
      const objectives = landmarks(g).goals.filter((c) => (c.city || c.beacon) && c.owner !== p && visible.has(c.id) && (c.owner === null || !peace(g, p, c.owner)))
      for (const u of crew) {
        const site = g.cells[u.at]
        if (workIssue(g, site, p, 'fob', survey)) continue
        if (site.resource) continue
        const helpful = objectives.some((goal) => dist(site, goal) <= 4 && owned.every((city) => dist(city, goal) >= dist(site, goal) + 2))
        if (helpful) consider(site, 'fob', 0.8)
      }
    }
  }
  if (best) act({ type: 'construct', at: best.site.id, work: best.kind })
}

// Clear only a visible obstruction that a nearby friendly vehicle can use.
// A goal, when supplied by a group, keeps clearing within the mission.
export function usefulFieldClear(g: Game, u: Unit, goal?: Cell): Cell | undefined {
  if (!g.settings.minefields || u.moved || u.used) return
  const home = g.cells[u.at]
  for (const c of [home, ...around(g, home)]) {
    if (c.field === undefined || !fieldClearers(g, c, u.p).some(v => v.id === u.id)) continue
    if (g.units.some(v => v.p === u.p && !v.moved && !v.used && v.at !== c.id && fieldStops(g, c, v) && dist(g.cells[v.at], c) <= 1 &&
      (!goal || dist(c, goal) < dist(g.cells[v.at], goal)))) return c
  }
}

// This optional purchase follows recruitment, growth and recovery. Buy at most
// one tile per turn, retain a full vehicle budget, and never cover a resource.
export function fieldSpending(g: Game, act: (action: Action) => void) {
  const p = g.active, me = g.players[p]
  if (!g.settings.minefields || me.gold < fieldCost + 9 || army(g, p).length < 3) return
  const visible = sightMask(g, p)
  const vehicles = g.units.filter(u => u.p !== p && visible.has(u.at) && (!g.pacts.length || !peace(g, p, u.p)) &&
    (u.kind === 'tank' || u.kind === 'breaker' || u.kind === 'artillery'))
  if (!vehicles.length) return
  for (const city of cities(g, p)) {
    if (city.city!.securing) continue
    for (const c of around(g, city)) {
      if (c.resource || !vehicles.some(u => dist(g.cells[u.at], c) <= 2 && dist(g.cells[u.at], city) > dist(g.cells[u.at], c))) continue
      if (fieldSite(g, c, p)?.id !== city.id) continue
      act({ type: 'field', at: c.id })
      return
    }
  }
}
