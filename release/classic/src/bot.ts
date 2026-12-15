import {
  apply,
  army,
  capacity,
  cities,
  damage,
  dist,
  has,
  level,
  moves,
  on,
  peace,
  price,
  random,
  range,
  resources,
  sight,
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

export function botTurn(g: Game) {
  if (g.winner !== null) return
  const p = g.active,
    me = g.players[p],
    rng = random(g.seed + g.turn * 713)
  const act = (a: Action) => apply(g, p, a)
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
  function fight(u: Unit) {
    const vs = targets(g, u)
    const value = (v: Unit) => {
      const c = g.cells[v.at]
      return (
        (v.hp <= damage(g, u, v) ? 10 : 0) +
        (c.owner === p ? 20 : c.beacon && race ? 8 : c.city ? 6 : 0) -
        v.hp +
        (dist(g.cells[u.at], c) > range(g, v) ? 5 : 0)
      )
    }
    vs.sort((a, b) => value(b) - value(a))
    if (vs.length) act({ type: 'attack', id: u.id, at: vs[0].at })
  }
  // Keep a vanguard on contested objectives, sending the rest to different targets.
  const claimed = new Set<number>()
  for (const u of army(g, p)) {
    if (u.used || (easy && rng() < 0.22)) continue
    const start = g.cells[u.at]
    const options = [...moves(g, u).keys()].map((i) => g.cells[i]).concat(start)
    const visible = sight(g, p)
    const foes = g.units.filter((v) => v.p !== p && visible.has(v.at) && !peace(g, p, v.p))
    const goals = g.cells.filter(
      (c) =>
        (c.owner !== p && (c.owner === null || !peace(g, p, c.owner)) && (c.city || c.beacon)) ||
        (c.chest && visible.has(c.id)),
    )
    function value(c: Cell) {
      const rr = range(g, { ...u, at: c.id })
      let best = -20
      for (const b of goals) {
        const d = dist(c, b),
          original = dist(start, b)
        let priority = b.city
          ? b.city.capital !== null && conquest
            ? 15
            : 10
          : b.beacon
            ? race
              ? 17
              : 5
            : 4
        if (b.city && !race && b.owner === null) priority += 2
        if (b.beacon && b.owner !== null && race) priority += 3
        const score = priority - 2.6 * d - 0.6 * original - (claimed.has(b.id) ? 4 : 0) + (d === 0 ? 7 : 0)
        if (best < score) best = score
      }
      let attack = 0
      for (const v of foes) {
        const b = g.cells[v.at],
          d = dist(c, b)
        if (d <= rr)
          attack = Math.max(
            attack,
            (b.owner === p ? 24 : 6) + (v.hp <= damage(g, u, v) ? 6 : 0) + (d > range(g, v) ? 3 : 0),
          )
        if (hard && d <= range(g, v) && u.hp <= damage(g, v, u)) best -= 3
      }
      if (c.beacon && c.owner === p && race && foes.some((v) => dist(c, g.cells[v.at]) < 4)) best += 10
      if (c === start && start.city) best -= 3
      return best + attack + rng() * (easy ? 7 : 1)
    }
    const choices = options.map((c) => ({ c, n: value(c) })).sort((a, b) => b.n - a.n)
    const dest = choices[0].c
    if (dest !== start) act({ type: 'move', id: u.id, at: dest.id })
    const nearest = goals.sort((a, b) => dist(a, dest) - dist(b, dest))[0]
    if (nearest) claimed.add(nearest.id)
    fight(u)
  }
  const train = () => {
    for (const c of cities(g, p).sort((a, b) => dist(a, { q: 0, r: 0 }) - dist(b, { q: 0, r: 0 }))) {
      if (on(g, c.id) || c.city!.trained || army(g, p).length >= capacity(g, p)) continue
      const choices: Kind[] = race
        ? ['rider', 'ranger', 'scout', 'guard']
        : ['titan', 'ranger', 'guard', 'rider', 'scout']
      if (rng() < 0.38) choices.unshift('guard')
      if (rng() < 0.22) choices.unshift('mage')
      const k = choices.find((k) => has(g, p, troops[k].tech) && trainCost(g, p, k) <= me.gold)
      if (k) act({ type: 'train', kind: k, at: c.id })
    }
  }
  if (army(g, p).length < 2 || (hard && army(g, p).length < 3)) train()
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
  const study = plan.find(canStudy)
  if (study && (!easy || rng() < 0.55)) act({ type: 'research', tech: study })
  if (hard || race) train()
  for (const c of g.cells) {
    if (c.resource && c.built === undefined) {
      const entry = resources[c.resource],
        b = territory(g, c)
      if (b?.owner === p && b.city!.pop < 5 && has(g, p, entry[3]) && me.gold >= entry[1])
        act({ type: 'build', at: c.id })
    }
  }
  for (const c of cities(g, p))
    if (level(c) > 1 && !c.city!.watch && !c.city!.industry)
      act({ type: 'upgrade', at: c.id, bonus: 'industry' })
  train()
  act({ type: 'end' })
}
