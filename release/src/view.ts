import { hasContacts } from './unitRoles.ts'
import { hasCoverRules } from './unitRoles.ts'
import { equal, equalTile } from './changes.ts'
import { blankBoard } from './blankBoard.ts'
import {
  charted,
  territory,
  publicTotals,
  sheltered,
  scoutContacts,
  airShield,
  sight,
  type Cell,
  type Game,
  type Player,
  type Seat,
  type Settings,
} from './rules.ts'
import type { View } from './protocol.ts'

type State = {
  code: string
  rev: number
  host: number
  solo: boolean
  settings: Settings
  game?: Game
  supplyBySeat?: import('./supplyState.ts').SupplyHistory
  deadline: number
  paceVote?: View['paceVote']
  expansion?: View['expansion']
  seats: (Seat & { seenAt: number; ready?: boolean; eraPreference?: Settings['eraPreference'] })[]
}
export const awayLimit = (r: State) => (r.game && r.settings.pace === 'daily' ? 86400000 : 60000)
// Preserve every seat when recovering room management. A live, non-eliminated
// host still uses the existing replacement flow; connected hosts keep control.
export function canTakeHost(r: State, you: number, now: number): boolean {
  const host = r.seats[r.host], player = r.seats[you], g = r.game
  return !!(!r.solo && host && player && !player.bot && you !== r.host &&
    now - host.seenAt > awayLimit(r) &&
    (!g || g.winner !== null || (g.players[r.host]?.out && !g.players[you]?.out)))
}

export function signature(r: State, you: number, now: number) {
  let low = 0, high = 0
  const ttl = awayLimit(r)
  for (const s of r.seats) if (!s.bot && now - s.seenAt > ttl) {
    if (s.id < 32) low |= 1 << s.id
    else high |= 1 << (s.id - 32)
  }
  return [r.rev, you, (low >>> 0).toString(36), (high >>> 0).toString(36)].join('-')
}
// A committed room is read-only until a writer publishes a different draft.
// Share only the blank board geometry and public totals between readers.
// Chart, vision, ownership, activity and every non-blank cell remain per-seat.
type Common = { blank: readonly Cell[]; beacons: number[]; counts: number[]; scores: number[] }
// A board edit can affect nearby territory as well as the edited tile.
// Rebuild all seats if the map, ownership, or any town's influence changed.
// Otherwise re-check the changed tiles through each seat's normal fog rules.
function tileEdits(before: Game | undefined, g: Game, identical: boolean): number[] | undefined {
  if (!before || before.winner !== null || before.settings.sandbox?.watch ||
      before.radius !== g.radius || before.cells.length !== g.cells.length ||
      before.players.length !== g.players.length || before.turn > g.turn ||
      !!before.settings.atlas !== !!g.settings.atlas) return
  const edits: number[] = []
  if (!identical) for (let i = 0; i < g.cells.length; i++) {
    const a = before.cells[i], b = g.cells[i]
    if (equalTile(a,b)) continue
    if (a.id !== b.id || a.q !== b.q || a.r !== b.r || a.owner !== b.owner ||
        a.city?.capital !== b.city?.capital || a.city?.pop !== b.city?.pop) return
    edits.push(i)
  }
  return edits
}
type Prior = { source: Game; view: View; edits: number[] }

// A remembered tile only contributes to fog when it is out of sight.
// These two charts are server state, never the client's filtered data.
function sameChart(a: Player['chart'], b: typeof a, visible: Set<number>) {
  if (a === b) return true
  if (!a || !b) return false
  const left = Object.keys(a)
  if (left.length !== Object.keys(b).length) return false
  for (const key of left) {
    const id = Number(key)
    if (!b[id] || !a[id] || (!visible.has(id) && !equalTile(a[id], b[id]))) return false
  }
  return true
}

export function committedProjector(r: State, before?: Game, identical = false) {
  const g = r.game
  if (!g || g.winner !== null || g.settings.sandbox?.watch)
    return (you: number, now: number) => project(r, you, now)
  const beacons: number[] = []
  const blank = blankBoard(g)
  for (const c of g.cells) if (c.beacon) beacons.push(c.id)
  const common = { blank, beacons, ...publicTotals(g) }
  const edits = tileEdits(before, g, identical)
  return (you: number, now: number, previous?: View) => {
    const prior = edits && before && previous?.game && previous.you === you && previous.code === r.code
      ? { source: before, view: previous, edits } : undefined
    return project(r, you, now, common, prior)
  }
}

// Make a fresh, detached view of only the data an individual player can see.
// Never copy the hidden chart, seed, audience or unseen units into this response.
export function publicGame(g: Game, id: number, visible: Set<number>, common?: Common, previous?: Prior): Game {
  const ended = g.winner !== null || !!g.settings.sandbox?.watch
  const discovered = g.players[id].seen
  const known = new Uint8Array(g.cells.length)
  for (const at of discovered) known[at] = 1
  const seen = { has: (at: number) => !!known[at] }
  const reveal = (c: Cell) => {
    const tile = { ...(ended ? c : charted(g, id, c, visible, seen)) }
    if (tile.city) tile.city = { ...tile.city }
    if (!ended) {
      if (visible.has(c.id)) {
        const source = territory(g, c)
        tile.jurisdiction = source?.owner === id ? source.id : null
        if (source && source.owner !== null && visible.has(source.id)) tile.control = source.owner
      }
      // Outside the owning house the sign is visible, its sponsoring city is private.
      if (tile.field !== undefined && tile.fieldOwner !== id) tile.field = -1
      if (tile.built !== undefined && !seen.has(tile.built)) delete tile.built
      if (tile.city && tile.owner !== id) {
        tile.city.trained = false
        delete tile.city.securing
      }
    }
    return tile
  }
  let cells: Cell[]
  // A change in sight, exploration, or remembered details makes the old
  // projection unusable, even if no physical tile changed in the meantime.
  if (previous && !ended && previous.view.game &&
      previous.view.visible.length === visible.size && previous.view.visible.every(i => visible.has(i)) &&
      equal(previous.source.players[id].seen, g.players[id].seen) &&
      sameChart(previous.source.players[id].chart, g.players[id].chart, visible)) {
    cells = previous.view.game.cells
    for (const i of previous.edits) {
      const tile = reveal(g.cells[i])
      if (equalTile(tile,cells[i])) continue
      if (cells === previous.view.game.cells) cells = cells.slice()
      cells[i] = tile
    }
  } else if (ended || discovered.length * 2 > g.cells.length) cells = g.cells.map(reveal)
  else {
    // Common projections have immutable blank geometry. A stand-alone
    // response still owns its blank cells and can safely be edited locally.
    cells = common ? common.blank.slice() : g.cells.map(c => c.beacon ? reveal(c) :
      { id:c.id, q:c.q, r:c.r, terrain:'sea', owner:null })
    for (const at of discovered) if (g.cells[at]) cells[at] = reveal(g.cells[at])
    for (const at of visible) if (!seen.has(at)) cells[at] = reveal(g.cells[at])
    if (common) for (const at of common.beacons)
      if (!seen.has(at) && !visible.has(at)) cells[at] = reveal(g.cells[at])
  }
  const reports = g.disasters?.map(({ witnessed, observed, ...d }) => {
    if (ended) return { ...d, tiles: d.tiles.slice() }
    const tiles = (witnessed ?? []).filter((at) => visible.has(at))
    return {
      ...d,
      detail: observed ?? 'Beyond your sight',
      at: tiles.includes(d.at) ? d.at : (tiles[0] ?? -1),
      tiles,
    }
  })
  const impacts = new Map(reports?.map((d) => [d.id, d.at]))
  return {
    ...g,
    seed: 0,
    ...(g.clashes
      ? {
          clashes: g.clashes
            .filter(
              (x) =>
                ended ||
                ((!x.audience || x.audience.includes(id)) && visible.has(x.from) && visible.has(x.to)),
            )
            .map(({ audience, ...x }) => x),
        }
      : {}),
    ...(reports ? { disasters: reports } : {}),
    ...(g.news
      ? {
          news: g.news
            .filter(
              (x) =>
                ended ||
                x.disaster !== undefined ||
                x.at === undefined ||
                x.player === id ||
                visible.has(x.at),
            )
            .map((x) => {
              if (!ended && x.disaster !== undefined) {
                const at = impacts.get(x.disaster) ?? -1
                return { ...x, at: at < 0 ? undefined : at }
              }
              return { ...x, at: ended || x.at === undefined || visible.has(x.at) ? x.at : undefined }
            }),
        }
      : {}),
    settings: { ...g.settings },
    pacts: g.pacts.map((p) => ({ ...p })),
    players: g.players.map(({ chart, eraPlan, eraLoss, production, reports, groups, groupSeq, campaignTurn, settledTurn, survey, ...p }) => ({
      ...p,
      ...(p.id === id && eraPlan ? { eraPlan: structuredClone(eraPlan) } : {}),
      ...(p.id === id && settledTurn === g.turn ? { settledTurn } : {}),
      ...(p.id===id && survey?.turn===g.turn ? {survey: structuredClone(survey)} : {}),
      ...(p.id === id && campaignTurn === g.turn ? { campaignTurn } : {}),
      ...(p.id === id && groups?.length ? { groups: structuredClone(groups) } : {}),
      ...(p.id === id && groupSeq !== undefined ? { groupSeq } : {}),
      ...(p.id === id && production ? { production: structuredClone(production) } : {}),
      ...(p.id === id && reports ? { reports: reports.map(entry => ({ ...entry })) } : {}),
      tech: p.tech.slice(),
      seen: g.settings.sandbox?.watch
        ? p.id === id
          ? [...visible]
          : []
        : ended || p.id === id
          ? p.seen.slice()
          : [],
    })),
    units: g.units
      .filter((u) => ended || visible.has(u.at))
      .map((u) => {
        const unit = { ...u }
        delete unit.command
        delete unit.leader
        if (unit.p !== id) {
          delete unit.eraSource
          delete unit.eraMove
          delete unit.eraSight
          delete unit.manual
          delete unit.engagement
          delete unit.orderedTurn
          delete unit.skipTurn
        }
        if (!ended) {
          unit.protectedByTower = sheltered(g, g.cells[u.at], u.p)
          if (hasCoverRules(g) && u.p !== id) unit.airShield = airShield(g,u)
          if (unit.raid !== undefined && !seen.has(unit.raid)) delete unit.raid
        }
        return unit
      }),
    cells,
    log: g.log.filter((e) => ended || !e.audience || e.audience.includes(id)).map(({ audience, ...e }) => e),
  }
}
export function project(r: State, you: number, now: number, common?: Common, previous?: Prior): View {
  const visible = r.game
    ? r.game.winner !== null || r.game.settings.sandbox?.watch
      ? new Set(r.game.cells.map((c) => c.id))
      : sight(r.game, you)
    : new Set<number>()
  const totals = common ?? (r.game && publicTotals(r.game))
  return {
    code: r.code,
    sync: signature(r, you, now),
    rev: r.rev,
    you,
    host: r.host,
    ...(canTakeHost(r, you, now) ? { canTakeHost: true } : {}),
    solo: r.solo,
    settings: { ...r.settings },
    ...(!r.game && r.seats[you]?.eraPreference ? { eraPreference: r.seats[you].eraPreference } : {}),
    seats: r.seats.map(({ id, name, house, bot, seenAt, ready }) => ({
      id,
      name,
      house,
      bot,
      ready: bot || id === r.host || !!ready,
      away: !bot && now - seenAt > awayLimit(r),
      ...(you === r.host && !r.solo && bot && seenAt > 0 &&
        r.game?.winner === null && !r.game.players[id].out ? { canReturn: true } : {}),
    })),
    deadline: r.deadline,
    ...(r.paceVote ? { paceVote: { id: r.paceVote.id, pace: r.paceVote.pace,
      voters: [...r.paceVote.voters], yes: [...r.paceVote.yes] } } : {}),
    ...(r.expansion ? { expansion: { id: r.expansion.id, name: r.expansion.name,
      ...(r.expansion.botSeat !== undefined ? { botSeat: r.expansion.botSeat } : {}),
      voters: [...r.expansion.voters], yes: [...r.expansion.yes], joined: r.expansion.joined,
      expires: r.expansion.expires } } : {}),
    counts: common ? common.counts.slice() : totals?.counts,
    scores: common ? common.scores.slice() : totals?.scores,
    game: r.game && publicGame(r.game, you, visible, common, previous),
    ...(r.game?.settings.logistics && r.supplyBySeat?.[you] ? {supply: structuredClone(r.supplyBySeat[you])} : {}),
    ...(r.game && hasContacts(r.game.settings) ? { contacts: scoutContacts(r.game, you, visible) } : {}),
    visible: [...visible],
    serverTime: now,
  }
}
