import { trackSupply, type SupplyHistory, assessSupply, type SupplyStatus } from './supplyState.ts'
import { campaignDraft, campaignView, existingCampaign, type CampaignOptions, type Draft } from './campaignOrders.ts'
import { strongStart } from './strongStart.ts'
import { startEras } from './eras.ts'
import { retireOfficers, apply, newGame, houses, RuleError, type Seat, type Game, type Settings } from './rules.ts'
import { nextBot, makeSeats, normalizeWorld, intervene, withRates, bulletin } from './world.ts'
import { refreshWorld, hasWorks, dismissDisabledRaids } from './rules.ts'
import { advanceBots, advanceRivals, type BotSave, type Beat } from './pacing.ts'
import { roomCapacity, type Message, type Reply } from './protocol.ts'
import { assignLineup } from './rivals.ts'
import { project } from './view.ts'

import { recordChoice, type Choices } from './decisions.ts'
// This request stays in the local save adapter. Room clients cannot send
// a list of steps to the server or gain a new network action.
type AcceptCampaign = {
  op: 'approveCampaign'; code: string; rev: number; seat: number; options: CampaignOptions; preview: Draft; finishTurn?: boolean
}
type Save = BotSave & {
  choices?: Choices
  lastBeat?: Beat
  trialOriginal?: string
  supplyOriginal?: string
  supplyBySeat?: SupplyHistory
  supply?: SupplyStatus
  original?: Settings
  code: string
  rev: number
  host: number
  solo: boolean
  seats: (Seat & { seenAt: number })[]
  settings: Settings
  game: Game
  deadline: 0
}
const random = () => crypto.getRandomValues(new Uint32Array(1))[0]
const code = () => Array.from({ length: 6 }, () => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[random() % 32]).join('')
function check(ok: unknown, why: string): asserts ok {
  if (!ok) throw new RuleError(why)
}
const clean = (name: string) =>
  name
    .normalize('NFKC')
    .replace(/[\p{C}<>]/gu, '')
    .trim()
    .replace(/\s+/g, ' ')
    .slice(0, 18)
function start(seats: Seat[], settings: Settings, now: number, first: number): Save {
  const players: Seat[] = seats
    .slice(first)
    .concat(seats.slice(0, first))
    .map(({ name, house, bot }, id) => ({ name, house, bot, id }))
  const solo = players.some((p) => p.bot)
  check(!settings.trial?.pinehaven, 'This exercise is retired. Your saved game is still available.')
  const seed = settings.trainingGround ? 1 : settings.sandbox?.seed ?? random()
  if (!settings.trainingGround) assignLineup(players, settings.rivals ?? (settings.roster && !settings.trial ? 'mixed' : undefined), seed)
  if (solo && players.length === 2 && (settings.trial?.shortOpening || settings.trial?.roundLights))
    for (const seat of players) seat.house = 0
  const game = newGame(players, settings, seed)
  startEras(game, players.map(p => solo && !p.bot ? settings.eraPreference : undefined))
  if (solo && players.length === 2 && settings.trial?.commandDuel)
    for (const player of game.players) player.gold = 9
  if (settings.trainingGround) strongStart(game)
  return {
    code: code(),
    rev: 1,
    host: solo
      ? Math.max(
          0,
          players.findIndex((s) => !s.bot),
        )
      : 0,
    solo,
    seats: players.map((s) => ({ ...s, seenAt: now })),
    settings,
    game,
    deadline: 0,
  }
}
function create(msg: Extract<Message, { op: 'create' }>, now: number) {
  // Only fresh local Strongholds boards adopt the new tie breakers. Do
  // not retrofit old games, their copies, tutorial seeds, or rematches.
  if (msg.settings.strongholds && !msg.settings.trainingGround)
    msg = { ...msg, settings: { ...msg.settings, fairOrders: true } }
  const humans = msg.local ?? [{ name: msg.name, house: msg.house }]
  const seats: Seat[] = humans.map(({ name, house }, id) => ({ name: clean(name), house, bot: false, id }))
  check(
    seats.length >= 1 && seats.length <= 4 && seats.every((s) => s.name && houses[s.house]),
    'Choose a name and house for each player.',
  )
  check(
    new Set(seats.map((s) => s.name.toLowerCase())).size === seats.length,
    'Choose different names for each player.',
  )
  check(new Set(seats.map((s) => s.house)).size === seats.length, 'Choose a different house for each player.')
  if (!msg.local && msg.settings.sandbox) {
    const sandbox = normalizeWorld(msg.settings.sandbox)
    const roster = makeSeats(sandbox, seats[0].name, seats[0].house)
    return start(
      roster,
      { ...msg.settings, sandbox, pace: 'open', raids: sandbox.raidEvery ? 'on' : 'off' },
      now,
      0,
    )
  }
  if (!msg.local) {
    check(Number.isInteger(msg.opponents) && msg.opponents >= 1 && msg.opponents < roomCapacity,
      'Choose 1 to 63 rivals.')
    for (let i = 0; i < msg.opponents; i++) seats.push(nextBot(seats))
  }
  check(seats.length >= 2 && seats.length <= roomCapacity, 'Choose at least two players.')
  return start(seats, { ...msg.settings, pace: 'open' }, now, msg.settings.trainingGround || msg.settings.trial?.pinehaven || msg.settings.trial?.commandDuel ? 0 : random() % seats.length)
}
export function restoreDisabledRaids(s: BotSave & { lastBeat?: Beat }) {
  if (!dismissDisabledRaids(s.game)) return false
  delete s.plan
  delete s.lastBeat
  return true
}
function turn(s: Save, msg: Message | AcceptCampaign, now: number, playback: { beat?: Beat }) {
  const g = s.game
  if (msg.op === 'poll') {
    if (s.solo && g.winner === null && g.players[g.active].bot && msg.rev === s.rev) {
      const count = g.settings.sandbox || g.players.length > 4 ? Math.min(65, Math.max(0, Math.trunc(msg.batch ?? 1))) : 1
      if (!count) return false
      playback.beat =
        msg.paced && !g.settings.sandbox?.watch
          ? advanceRivals(s, s.host, count)
          : advanceBots(s, count, !!(msg.paced && count === 1 && g.settings.sandbox?.watch))
      if (playback.beat) s.lastBeat = playback.beat
      else delete s.lastBeat
      s.rev++
      return true
    }
    return false
  }
  check(msg.rev === s.rev, 'A newer move was saved. Refresh to continue.')
  delete s.lastBeat
  if (msg.op === 'adoptBalance') {
    check(
      hasWorks(g) && g.winner === null && g.artilleryFrom === undefined,
      'This game already has its balance rules.',
    )
    check(
      !s.solo || g.settings.sandbox?.watch || g.active === s.host,
      'Wait for your turn to update this match.',
    )
    g.artilleryFrom = g.round + 1
  } else if (msg.op === 'tune') {
    check(g.settings.sandbox && g.winner === null, 'Only an active Sandbox has event controls.')
    check(g.settings.sandbox.watch || g.active === s.host, 'Wait for your turn to change events.')
    const w = withRates(g.settings.sandbox, msg.rates)
    s.original ??= s.settings
    s.settings = g.settings = { ...g.settings, sandbox: w, raids: w.raidEvery ? 'on' : 'off' }
    restoreDisabledRaids(s)
    bulletin(g, 'Event settings changed for round ' + (g.round + 1) + ' and later.', undefined, 'You')
  } else if (msg.op === 'direct') {
    check(intervene(g, msg.hand), msg.hand.kind === 'cache' ? 'Choose an empty tile or scatter treasure randomly.' : 'Choose an active house or another tile.')
    delete s.plan // A changed world can invalidate the remaining choices.
    refreshWorld(g)
  } else if (msg.op === 'approveCampaign') {
    const actor = s.host
    check(s.solo && g.settings.trial?.campaign && actor === msg.seat && g.active === actor &&
      g.winner === null && s.choices?.campaignTurn !== g.turn, 'Review your current campaign before approving.')
    const options = msg.options
    check(options && options.style === 'division' && typeof options.cities === 'boolean' &&
      typeof options.launch === 'boolean' && typeof options.reserves === 'boolean', 'Review your campaign settings.')
    check(msg.finishTurn === undefined || msg.finishTurn === false ||
      (msg.finishTurn === true && g.round > 1 && existingCampaign(g,actor) === options.style),
      'Approve the initial orders before ending your turn.')
    const draft = campaignDraft(campaignView(g,actor),actor,options,s.choices?.current?.direct)
    check(!draft.warning && draft.orders.length && JSON.stringify(draft) === JSON.stringify(msg.preview),
      'The plan changed. Review the new orders first.')
    // Recompute within the save transaction and run only those actions.
    // Any failure aborts all changes, including the tally and cash balance.
    for (const { action } of draft.orders) {
      const prior = g.players[actor].reports?.[0]
      apply(g,actor,action)
      s.choices = recordChoice(s.choices,g.round,action,g,actor,prior)
    }
    s.choices!.campaignTurn = g.turn
    // This path is an explicit second button. A single transaction protects
    // against double approval, stale plans and a partial end-of-turn save.
    if (msg.finishTurn && g.winner === null) {
      const round = g.round, prior = g.players[actor].reports?.[0]
      apply(g,actor,{type:'end'})
      s.choices = recordChoice(s.choices,round,{type:'end'},g,actor,prior)
    }
  } else if (msg.op === 'play') {
    check(!g.settings.sandbox?.watch, 'Observers cannot take a turn.')
    const actor = s.solo ? s.host : g.active
    const round = g.round, prior = g.players[actor].reports?.[0]
    apply(g, actor, msg.action)
    // An out-of-turn resignation can remove the target of a pending bot move.
    if (msg.action.type === 'resign') delete s.plan
    if (s.solo && g.settings.trial && msg.action.type !== 'doctrine')
      s.choices = recordChoice(s.choices, round, msg.action, g, actor, prior)
  } else if (msg.op === 'rematch') {
    check(!inArchive() && !g.settings.trial?.roster && !g.settings.trial?.pinehaven && !g.settings.trial?.airCover,
      'Start a new game from the main menu. Your older save is preserved.')
    check(g.winner !== null, 'Finish this match first.')
    delete s.plan
    const initial = s.original ?? s.settings
    delete s.original
    delete s.choices
    Object.assign(s, start(s.seats, initial, now, initial.sandbox || initial.trainingGround || initial.trial?.pinehaven ? 0 : 1), { code: s.code, rev: s.rev })
  } else throw new RuleError('Open your group’s server for online rooms.')
  s.rev++
  return true
}
// Older Practice tabs recover orphaned records by enumerating their
// database. A separate store and code length keep their rosters compatible.
const inArchive = () => typeof location!=='undefined' && location.pathname.endsWith('/practice.html')
const databases: (Promise<IDBDatabase> | undefined)[] = []
function saves(roster = false) {
  const slot = Number(roster)
  if (!databases[slot])
    databases[slot] = new Promise<IDBDatabase>((resolve, reject) => {
      const open = indexedDB.open(roster ? 'crownshoal-practice-units-v1' : inArchive() ? 'crownshoal-pinehaven-night-264' : 'crownshoal-local', 1)
      open.onupgradeneeded = () => open.result.createObjectStore('games', { keyPath: 'code' })
      open.onerror = () => {
        databases[slot] = undefined
        reject(new RuleError('Enable storage to save games on this device.'))
      }
      open.onblocked = () => {
        databases[slot] = undefined
        reject(new RuleError('Close other game windows and try again.'))
      }
      open.onsuccess = () => {
        const db = open.result
        db.onversionchange = () => {
          db.close()
          databases[slot] = undefined
        }
        resolve(db)
      }
    })
  return databases[slot]!
}
// Serialize each read, rule check and save in one transaction. A second tab
// cannot commit a different action against an older revision of this game.
export async function localRequest(msg: Message | AcceptCampaign, signal: AbortSignal): Promise<Reply> {
  const db = await saves(msg.op === 'create' ? !!msg.settings.trial?.roster : msg.code?.length === 7)
  if (signal.aborted) throw signal.reason
  return new Promise<Reply>((resolve, reject) => {
    const tx = db.transaction('games', 'readwrite', { durability: 'strict' })
    const store = tx.objectStore('games')
    const abort = () => {
      try {
        tx.abort()
      } catch {
        /* already committed */
      }
    }
    signal.addEventListener('abort', abort, { once: true })
    let reply: Reply, failure: unknown
    tx.onabort = () => {
      signal.removeEventListener('abort', abort)
      reject(failure ?? new RuleError('The move could not be saved. Check free space and try again.'))
    }
    tx.oncomplete = () => {
      signal.removeEventListener('abort', abort)
      resolve(reply)
    }
    const process = (prior?: Save) => {
      try {
        const now = Date.now()
        const save = msg.op === 'create' ? create(msg, now) : prior
        check(save, 'Game not found on this device.')
        const playback: { beat?: Beat } = {}
        if (msg.op === 'create') {
          if (save.solo && save.game.settings.logistics) save.supply = assessSupply(save.game, save.host)
          if (!save.solo) trackSupply(save)
          store.add(save)
        } else {
          // IndexedDB returned a clone. A poll alone must not rewrite a prior save.
          retireOfficers(save.game)
          const repaired = restoreDisabledRaids(save)
          const changed = turn(save, msg, now, playback)
          if (repaired && !changed) save.rev++
          if (repaired || changed) {
            if (save.solo && save.game.settings.logistics)
              save.supply = assessSupply(save.game, save.host, msg.op === 'rematch' ? undefined : save.supply)
            if (!save.solo) {
              if (msg.op==='rematch') delete save.supplyBySeat
              trackSupply(save)
            }
            store.put(save)
          }
        }
        const you = save.solo ? save.host : save.game.active
        const view = project({ ...save, seats: save.seats.map((s) => ({ ...s, seenAt: now })) }, you, now)
        view.local = true
        if (save.choices && save.host === you) view.choices = save.choices
        if (save.trialOriginal) view.trialOriginal = save.trialOriginal
        if (save.solo && save.game.settings.logistics) {
          view.supplyOriginal = save.supplyOriginal
          view.supply = save.supply
        }
        if (save.lastBeat) view.beat = save.lastBeat
        delete view.sync
        reply = { room: view, key: 'device' }
      } catch (e) {
        failure = e
        abort()
      }
    }
    if (msg.op === 'create') process()
    else {
      const get = store.get(msg.code || '')
      get.onsuccess = () => process(get.result)
    }
  })
}
export async function deleteLocal(code: string) {
  const db = await saves(code.length === 7)
  return new Promise<void>((resolve, reject) => {
    const tx = db.transaction('games', 'readwrite', { durability: 'strict' })
    tx.objectStore('games').delete(code)
    tx.oncomplete = () => resolve()
    tx.onabort = () => reject(new RuleError('The saved game could not be deleted.'))
  })
}

// A completed IndexedDB write can outlive the separate menu index if a
// process closes abruptly. Enumerate keys and only read unmatched boards.
// This never advances a bot, changes a turn or opens a player's view.
type SavedLabel = { trial?: Settings['trial']; logistics?: boolean; code: string; solo: boolean; mode: Settings['mode']; round: number; ended: boolean }
export async function unlistedGames(known: Set<string>) {
  if (!inArchive()) return storedGames(known,false)
  const batches = await Promise.allSettled([storedGames(known, false), storedGames(known, true)])
  if (batches.every(b => b.status === 'rejected')) throw new RuleError('Could not read saved games on this device.')
  return batches.flatMap(b => b.status === 'fulfilled' ? b.value : [])
}
async function storedGames(known: Set<string>, roster: boolean) {
  const db = await saves(roster)
  const pattern = roster ? /^U[A-Z2-9]{6}$/ : /^[A-Z2-9]{6}$/
  return new Promise<SavedLabel[]>((resolve, reject) => {
    const tx = db.transaction('games', 'readonly')
    const store = tx.objectStore('games')
    const labels: SavedLabel[] = []
    tx.onabort = () => reject(new RuleError('Could not read this device’s saved games.'))
    tx.oncomplete = () => resolve(labels)
    const keys = store.getAllKeys()
    keys.onsuccess = () => {
      for (const key of keys.result) {
        if (typeof key !== 'string' || !pattern.test(key) || known.has(key)) continue
        const record = store.get(key)
        record.onsuccess = () => {
          const s: Save | undefined = record.result
          if (s?.code === key && s.game && s.settings) {
            labels.push({
              code: key,
              ...(s.game.settings.trial ? { trial: s.game.settings.trial } : {}),
              solo: s.solo,
              ...(s.game.settings.logistics ? { logistics: true } : {}),
              mode: s.settings.mode,
              round: s.game.round,
              ended: s.game.winner !== null,
            })
          }
        }
      }
    }
  })
}

// A separate slot takes a consistent snapshot in one serialized transaction.
// The source is never put back, even when the transaction fails or races.
export function copyWithSupply(source: string, rev: number, seat: number) {
  return copySolo(source, rev, seat, 'supply')
}
export function copyWithScouts(source: string, rev: number, seat: number, campaign = false) {
  return copySolo(source, rev, seat, campaign ? 'campaign' : 'scouts')
}
async function copySolo(source: string, rev: number, seat: number, feature: 'supply' | 'scouts' | 'campaign') {
  const db = await saves()
  return new Promise<string>((resolve, reject) => {
    const tx = db.transaction('games', 'readwrite', { durability: 'strict' })
    const store = tx.objectStore('games')
    const target = code()
    const read = store.get(source)
    let failure: unknown
    tx.oncomplete = () => resolve(target)
    tx.onabort = () => reject(failure ?? new RuleError('Could not save the copy. Your original is unchanged.'))
    read.onsuccess = () => {
      try {
        const s: Save | undefined = read.result
        check(s && s.code === source && s.rev === rev, 'The saved position changed. Reload before making a copy.')
        const g = s.game
        check(s.solo && s.host === seat && g.active === seat && g.winner === null &&
          g.settings.strongholds && !g.settings.sandbox?.watch && !g.players[seat].out &&
          (feature === 'supply' ? !g.settings.logistics && !s.supplyOriginal :
            !s.trialOriginal && !(feature === 'campaign' ? g.settings.trial?.campaign : g.settings.trial?.priority)), 'Choose a live solo Strongholds game on your turn.')
        retireOfficers(g)
        delete s.choices
        s.code = target
        s.rev = 1
        // Never change scoring or the opening allowance on an existing position.
        const options = feature === 'supply' ? { logistics: true } :
          { trial: { ...g.settings.trial, contacts: true, priority: true, ...(feature === 'campaign' ? { campaign: true } : {}) } }
        if (feature === 'supply') s.supplyOriginal = source
        else s.trialOriginal = source
        s.settings = g.settings = { ...g.settings, ...options }
        if (s.original) s.original = { ...s.original, ...options }
        delete s.plan
        delete s.lastBeat
        if (feature === 'supply') s.supply = assessSupply(g, seat)
        store.add(s)
      } catch (e) {
        failure = e
        tx.abort()
      }
    }
  })
}
