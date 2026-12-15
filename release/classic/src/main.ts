import './ui.css'
import { icon, wordmark } from './art.ts'
import { houses, studies, modes, defaults, type Settings, type Action } from './rules.ts'
import type { Order, View, Reply } from './protocol.ts'

const element = (id: string) => document.getElementById(id)!
const app = element('app'),
  shade = element('shade'),
  util = element('utilities')
const escape = (name: string) =>
  name
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;')
const button = (action: string, content: string, skin = '', disabled = false, title = '') =>
  `<button type="button" data-do="${action}" class="btn ${skin}" ${disabled ? 'disabled' : ''} ${title ? 'title="' + escape(title) + '"' : ''}>${content}</button>`
const square = (action: string, label: string, image = action) =>
  `<button type="button" class="square" data-do="${action}" title="${label}" aria-label="${label}">${icon(image)}</button>`
const shield = (i: number, size = 36) =>
  `<span class="shield" style="--color:${houses[i].color};--shadow:${houses[i].shadow};font-size:${size}px">${icon(houses[i].symbol)}</span>`
const panel = (title: string, body: string, close = 'close', wide = false) =>
  `<section class="panel ${wide ? 'wide' : ''}" role="dialog" aria-label="${title}"><header class="panel-head"><h1>${title}</h1>${close ? square(close, 'Close', 'close') : ''}</header><div class="panel-scroll">${body}</div></section>`
let sound = localStorage.getItem('th-sound') !== 'off'
function utilities() {
  util.innerHTML =
    square('sound', sound ? 'Mute sound' : 'Enable sound', sound ? 'sound' : 'mute') +
    (document.fullscreenEnabled
      ? square(
          'full',
          document.fullscreenElement ? 'Exit fullscreen' : 'Enter fullscreen',
          document.fullscreenElement ? 'exit' : 'full',
        )
      : '')
}
function home() {
  document.body.className = ''
  app.innerHTML = `<section class="titlemenu">${wordmark()}<nav class="menuitems" aria-label="Main menu">
    ${[
      ['host', 'castle', 'Host game'],
      ['join', 'ship', 'Join game'],
      ['solo', 'helm', 'Play solo'],
    ]
      .map(([action, img, title], i) =>
        button(action, icon(img) + '<span>' + title + '</span>' + icon('next'), i ? '' : 'gold'),
      )
      .join('')}
    <button class="help-link" data-do="help">${icon('book')} How to play</button></nav></section>`
  utilities()
}
element('glints').innerHTML = Array.from(
  { length: 48 },
  (_, i) =>
    `<i style="left:${(i * 71) % 100}%;top:${77 + ((i * 37) % 22)}%;height:${7 + (i % 7)}px;width:${7 + (i % 7)}px;animation-delay:-${i * 0.27}s"></i>`,
).join('')
import { request } from './net.ts'
import {
  army,
  beacons,
  capacity,
  cities,
  damage,
  dist,
  has,
  income,
  level,
  maxHp,
  moves,
  on,
  pact,
  price,
  range,
  resources,
  score,
  stride,
  targets,
  territory,
  trainCost,
  troops,
  yieldGold,
  type Cell,
  type Game,
  type Kind,
  type Tech,
  type Unit,
} from './rules.ts'
import { Board } from './board.ts'
import './game.css'
import '../../src/version.css'
let room: View | undefined,
  board: Board | undefined,
  chosen = -1,
  modal = '',
  busy = false,
  offline = false,
  pending: AbortController | undefined
let name = localStorage.getItem('th-name') || '',
  house = houses[Number(localStorage.getItem('th-house'))] ? Number(localStorage.getItem('th-house')) : 0,
  setup: Settings = { ...defaults },
  opponents = 1
let transfer = '',
  clockDelta = 0,
  screen = '',
  code = '',
  toastTimer = 0,
  interval = 0,
  audio: AudioContext | undefined
const codes = (): string[] => JSON.parse(localStorage.getItem('th-list') || '[]')
const getKey = (c: string) => localStorage.getItem('th-seat-' + c) || ''
function remember(r: View, key: string) {
  localStorage.setItem('th-seat-' + r.code, key)
  localStorage.setItem('th-last-' + r.code, JSON.stringify([Date.now(), r.game?.turn || 0, r.rev]))
  localStorage.setItem(
    'th-list',
    JSON.stringify([r.code, ...codes().filter((c) => c !== r.code)].slice(0, 15)),
  )
  localStorage.setItem(
    'th-info-' + r.code,
    JSON.stringify([
      r.solo ? 'Solo' : 'With friends',
      modes[r.settings.mode][0],
      r.game?.round || 0,
      r.game?.winner != null,
    ]),
  )
}
function forget(c: string) {
  localStorage.removeItem('th-seat-' + c)
  localStorage.removeItem('th-last-' + c)
  localStorage.removeItem('th-info-' + c)
  localStorage.setItem('th-list', JSON.stringify(codes().filter((b) => b !== c)))
}
function ring(kind = 'tap') {
  if (!sound || !window.AudioContext) return
  try {
    const ctx = (audio ??= new AudioContext())
    if (ctx.state === 'suspended') void ctx.resume()
    const tune =
      kind === 'win'
        ? [392, 494, 587, 784, 988, 1175]
        : kind === 'turn'
          ? [392, 587, 784]
          : kind === 'buy'
            ? [659, 988]
            : kind === 'attack'
              ? [185, 110, 82]
              : kind === 'move'
                ? [330, 440]
                : [523]
    for (const [i, n] of tune.entries()) {
      const osc = ctx.createOscillator(),
        gain = ctx.createGain()
      const t = ctx.currentTime + i * (kind === 'win' ? 0.13 : 0.075)
      osc.type = kind === 'attack' ? 'sawtooth' : 'triangle'
      osc.frequency.value = n
      gain.gain.setValueAtTime(0.0001, t)
      gain.gain.exponentialRampToValueAtTime(kind === 'attack' ? 0.045 : 0.13, t + 0.01)
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.19)
      osc.connect(gain)
      gain.connect(ctx.destination)
      osc.start(t)
      osc.stop(t + 0.2)
    }
  } catch {
    /* Sound is optional on mobile browsers. */
  }
}
function toast(msg: string) {
  clearTimeout(toastTimer)
  const t = element('toast')
  t.textContent = msg
  t.classList.add('show')
  toastTimer = window.setTimeout(() => t.classList.remove('show'), 3000)
}
function menu() {
  pending?.abort()
  busy = false
  offline = false
  clearTimeout(interval)
  room = undefined
  board?.destroy()
  board = undefined
  history.replaceState(null, '', location.pathname)
  screen = 'home'
  close()
  home()
  if (codes().length)
    app
      .querySelector('.menuitems')!
      .insertAdjacentHTML(
        'beforeend',
        '<button class="resume-link" data-do="resume">' + icon('play') + ' Resume game</button>',
      )
}
function close() {
  shade.innerHTML = ''
  modal = ''
  app.inert = false
  util.inert = false
}
function overlay(key: string, title: string, content: string, wide = false, dismiss = true) {
  const last = modal === key ? shade.querySelector('.panel-scroll')?.scrollTop || 0 : 0
  modal = key
  shade.innerHTML = panel(title, content, dismiss ? 'close' : '', wide)
  app.inert = true
  util.inert = true
  shade.querySelector('.panel-scroll')!.scrollTop = last
}
function resume() {
  overlay(
    'resume',
    'Saved games',
    '<div class="stack">' +
      codes()
        .map((c) => {
          const [kind, mode, round, ended] = JSON.parse(localStorage.getItem('th-info-' + c) || '[]')
          return `<div class="row subtle"><div><h3>${escape(kind)} · ${escape(c)}</h3><small>${escape(mode)} · ${ended ? 'Finished' : round ? 'Round ' + round : 'Lobby'}</small></div>${button('resume-' + c, 'Open', 'compact gold')}</div>`
        })
        .join('') +
      '<small>Rooms are saved on this server for seven days after their last use. Keep this browser to return to your seat.</small></div>',
  )
}
function choose(i: number, taken: number[] = []) {
  const h = houses[i],
    skill = studies[h.tech]
  return `<div class="stack tight"><div class="choices">${houses.map((h, j) => `<button type="button" class="house ${i === j ? 'chosen' : ''}" aria-label="${h.name}" title="${h.name}" aria-pressed="${i === j}" data-do="house-${j}" ${taken.includes(j) ? 'disabled' : ''}>${shield(j)}${i === j ? icon('check') : ''}</button>`).join('')}</div>
    <div class="houseinfo"><h3>${h.name} <span class="muted">· ${skill[0]}</span></h3><small>${skill[3]}</small></div></div>`
}
function select(
  id: string,
  title: string,
  value: string,
  entries: Record<string, string>,
  disabled = false,
) {
  return `<label class="field">${title}<select id="${id}" ${disabled ? 'disabled' : ''}>${Object.entries(
    entries,
  )
    .map(([k, n]) => `<option value="${k}" ${value === k ? 'selected' : ''}>${n}</option>`)
    .join('')}</select></label>`
}
function settings(s: Settings, solo: boolean, disabled = false, bots = true) {
  return `<div class="stack tight"><div class="row equal">${select('mode', 'Victory', s.mode, { beacon: 'Beacon race', conquest: 'Conquest', score: 'High score' }, disabled)}
  ${select('terrain', 'World', s.terrain, { islands: 'Islands', inland: 'Mainland' }, disabled)}</div>
  <small>${modes[s.mode][1]}</small>
  <div class="row equal">${select('size', 'Map size', s.size, { small: 'Small', normal: 'Medium', large: 'Large' }, disabled)}
  ${solo ? select('opponents', 'Rivals', String(opponents), { 1: '1 bot', 2: '2 bots', 3: '3 bots' }) : ''}
  ${bots ? select('difficulty', 'Bot level', s.difficulty, { easy: 'Easy', normal: 'Normal', hard: 'Hard' }, disabled) : ''}</div>
  ${solo ? '' : select('pace', 'Turn limit', s.pace, { open: 'No limit', live: '2 minutes', daily: '24 hours' }, disabled) + '<small>' + (s.pace === 'open' ? 'Take as long as you need.' : 'An expired turn passes automatically.') + ' Away players can be replaced after ' + (s.pace === 'daily' ? '24 hours.' : '1 minute.') + '</small>'}</div>`
}
function entry(kind: string) {
  screen = kind
  const join = kind === 'join',
    solo = kind === 'solo'
  overlay(
    'entry',
    join ? 'Join game' : solo ? 'Play solo' : 'Host game',
    `<form id="setup" class="stack">
  ${join ? `<label class="field">Room code<input id="roomcode" class="code" autocomplete="off" placeholder="ABC234" value="${escape(code)}" maxlength="6" required></label>` : ''}
  <label class="field">Your name<input id="name" maxlength="18" placeholder="${solo ? 'Captain' : 'Enter your name'}" value="${escape(name)}" ${solo ? '' : 'required'} autocomplete="off"></label>
  ${join ? '' : '<div id="choose">' + choose(house) + '</div>'}
  ${solo ? settings(setup, true) : ''}
  <button class="btn gold" type="submit">${icon(solo ? 'helm' : join ? 'ship' : 'castle')} ${join ? 'Join room' : solo ? 'Start game' : 'Create room'}</button>
  ${kind === 'host' ? '<small class="center">Share a link or room code with up to three friends.</small>' : ''}
  </form>`,
  )
  if (!matchMedia('(pointer: coarse)').matches)
    document.getElementById(join && !code ? 'roomcode' : 'name')?.focus()
}
function lobby(r: View) {
  screen = 'lobby'
  const host = r.host === r.you,
    you = r.seats[r.you]
  const hasBot = r.seats.some((p) => p.bot)
  const members = r.seats
    .map(
      (s) =>
        `<div class="row"><div class="row left grow">${shield(s.house, 27)}<div class="playername"><h3>${escape(s.name)}${s.id === r.you ? ' (you)' : ''}</h3><small>${houses[s.house].name} · ${s.bot ? 'Bot' : s.away ? 'Away' : s.id === r.host ? 'Host' : s.ready ? 'Ready' : 'Choosing'}</small></div></div>${host && s.id !== r.you ? square('remove-' + s.id, 'Remove ' + escape(s.name), 'close') : ''}</div>`,
    )
    .join('')
  const list = `<div class="stack"><div class="subtle"><div class="row"><div><small>Room code</small><div class="code">${r.code}</div></div>${button('copy', icon('copy') + ' Invite', 'gold compact')}</div></div>
    <h3>Players · ${r.seats.length}/4</h3><div class="stack tight">${members}</div>
    ${host && r.seats.length < 4 ? button('bot', icon('plus') + ' Add bot', 'compact') : ''}</div>`
  app.innerHTML =
    '<div class="backdrop">' +
    panel(
      'Game lobby',
      `<div class="stack"><div class="twocol">${list}<div class="stack">${choose(
        you.house,
        r.seats.filter((s) => s.id !== r.you).map((s) => s.house),
      )}${settings(r.settings, false, !host, hasBot)}</div></div>
  <div class="rule"></div>
  ${!host && r.seats[r.host].away ? button('takeover', 'Take over as host', 'compact') : ''}
  ${host && r.seats.some((s) => !s.ready) ? '<small>Waiting for all players to ready up.</small>' : ''}
  <div class="row wrap lobby-actions">${button('leave', 'Leave', 'compact')}${button('transfer', 'Move seat', 'compact')}
  ${host ? button('start', 'Start match ' + icon('next'), 'gold', r.seats.length < 2 || r.seats.some((s) => !s.ready)) : button('ready', you.ready ? icon('check') + ' Ready' : 'Ready up', you.ready ? 'green' : 'gold')}</div></div>`,
      '',
      true,
    ) +
    '</div>'
}
function help() {
  overlay(
    'help',
    'How to play',
    `<div class="stack guide">
  <div class="subtle"><h3>Start at your capital</h3><p>Select your Scout, then choose a glowing tile to move. Head for a village, a beacon or a chest. Select the empty capital to train a second unit. New units act next turn.</p></div>
  <section><h3>Win the match</h3><p><strong>Beacon race</strong> needs 8 light. Step onto a beacon to claim it and earn 1 light at the start of each turn you still own it. You can leave it behind.</p><p><strong>Conquest</strong> requires all original capitals. After 40 rounds, most capitals wins, with score breaking ties.</p><p><strong>High score</strong> lasts 20 rounds. Each city is worth 10, plus 8 per capital, 4 per population, 5 per skill or beacon, 2 per unit and 1 per light. Gold breaks score ties, then turn order.</p><p>In any mode, the last house with cities wins.</p></section>
  <section><h3>Explore and claim</h3><p>You can move in eight directions. Drag to pan and pinch or scroll to zoom. Mist hides unexplored tiles. Towns and beacons are always marked. Enemy crews disappear out of sight. Crews sail automatically at sea. Woods and hills cost 2 moves until you learn Trailcraft. Chests give 3 gold.</p></section>
  <section><h3>Grow your kingdom</h3><p>Stay on a neutral or enemy city until your next turn to claim it. Tap fruit, trees, fish or ore near your cities to develop them. At 2 population, choose extra income or extra sight. Your borders expand to two tiles. At 5 population the city reaches level 3. Each level adds 1 income and 1 unit slot. Capitals yield 2 extra gold.</p></section>
  <section><h3>Plan each fight</h3><p>Each unit may move once and attack once, in that order. Red targets are in range. Surviving enemies strike back if they can reach you. Weakened units hit for less. Forests reduce damage by 1. Units that do nothing heal 2 when you end your turn.</p></section>
  <section><h3>Research and diplomacy</h3><p>Learn skills in order along each research path. Each extra city adds 1 gold to research costs. Open the standings to give gold or offer peace. A truce blocks attacks and entry into each other’s cities and beacons until the listed round.</p></section>
  <small>Use + and − to zoom, arrow keys to pan, Tab to reach controls and Esc to close. Your browser keeps your seat when you return to the same address.</small>
  ${button('close', 'Got it', 'gold fill')}</div>`,
    true,
  )
}
function readSettings() {
  const s = { ...(room?.settings || setup) }
  for (const key of ['mode', 'size', 'difficulty', 'terrain', 'pace'] as const) {
    const select = document.getElementById(key) as HTMLSelectElement | null
    if (select) Object.assign(s, { [key]: select.value })
  }
  return s
}
document.addEventListener('input', (e) => {
  const el = e.target as HTMLInputElement
  if (el.id === 'name') name = el.value
  if (el.id === 'roomcode') {
    el.value = el.value.toUpperCase().replace(/[^A-Z2-9]/g, '')
    code = el.value
  }
})
document.addEventListener('change', (e) => {
  const el = e.target as HTMLSelectElement
  if (el.tagName !== 'SELECT') return
  if (room) void send({ op: 'configure', settings: readSettings() })
  else {
    setup = readSettings()
    if (el.id === 'opponents') opponents = Number(el.value)
    if (el.id === 'mode') el.closest('.row')!.nextElementSibling!.textContent = modes[setup.mode][1]
  }
})
document.addEventListener('submit', (e) => {
  e.preventDefault()
  if ((e.target as HTMLElement).id !== 'setup') return
  const who = name.trim() || (screen === 'solo' ? 'Captain' : '')
  if (!who) {
    toast('Enter your name.')
    return
  }
  localStorage.setItem('th-name', who)
  localStorage.setItem('th-house', String(house))
  if (screen === 'join') {
    if (code.length !== 6) {
      toast('Enter all six characters.')
      return
    }
    if (getKey(code)) void connect(code)
    else void send({ op: 'join', name: who, house }, code)
  } else
    void send({
      op: 'create',
      name: who,
      house,
      settings: { ...setup, pace: 'open' },
      solo: screen === 'solo',
      opponents,
    })
})
function schedule() {
  clearTimeout(interval)
  if (!room) return
  const g = room.game
  if (room.solo && (g?.winner !== null || (g.active === room.you && !g.players[room.you].out)) && !offline)
    return
  interval = window.setTimeout(
    () => void send({ op: 'poll' }),
    document.hidden ? 6000 : offline ? 2600 : g?.players[g.active].bot ? 700 : 1250,
  )
}
async function connect(c: string) {
  code = c
  if (getKey(c)) {
    await send({ op: 'poll' }, c)
    return
  }
  entry('join')
}
async function send(order: Order, c = room?.code || '') {
  const poll = order.op === 'poll',
    restoring = poll && !room
  if (busy) return
  clearTimeout(interval)
  pending?.abort()
  const ac = new AbortController()
  pending = ac
  busy = !poll || restoring
  try {
    const reply = await request({ ...order, key: getKey(c), code: c, rev: room?.rev }, ac.signal)
    if (ac.signal.aborted) return
    if (reply._tag === 'Left') {
      const err = reply.left
      if (poll && !err.network && /no longer|not found|Rejoin/.test(err.message)) {
        forget(c)
        menu()
        code = c
        entry('join')
        toast(err.message)
        return
      }
      if (!poll || !offline) toast(err.message)
      if (err.network && room) {
        offline = true
        document.body.classList.add('offline')
      }
      if (room && !poll && !err.network) window.setTimeout(() => void send({ op: 'poll' }), 50)
      return
    }
    offline = false
    document.body.classList.remove('offline')
    const result = reply.right
    if ('left' in result) {
      forget(c)
      menu()
      return
    }
    const r = result.room,
      old = room
    clockDelta = r.serverTime - Date.now()
    if (result.transfer) {
      const link = location.origin + location.pathname + '#' + r.code + '.' + result.transfer
      overlay(
        'transfer',
        'Move your seat',
        '<div class="stack"><p>Open this private link on your other device within 10 minutes. Using it signs this browser out of the room.</p><input id="transferUrl" readonly aria-label="Private transfer link" value="' +
          escape(link) +
          '"><small>Only share this link with yourself. It works once.</small>' +
          button('copyTransfer', 'Copy private link', 'gold') +
          '</div>',
      )
      return
    }
    const update =
      !old ||
      old.canUpgrade !== r.canUpgrade ||
      r.rev !== old.rev ||
      r.seats.some((s, i) => s.away !== old.seats[i]?.away)
    room = r
    if (!update) return
    const [lastAccess, lastTurn, lastRev] = JSON.parse(
      localStorage.getItem('th-last-' + r.code) || '[0,0,0]',
    )
    remember(r, result.key || getKey(c))
    history.replaceState(null, '', '#' + r.code)
    if (!old || !!old.game !== !!r.game || order.op === 'rematch') close()
    if (!r.game) {
      board?.destroy()
      board = undefined
      document.body.className = ''
      lobby(r)
    } else {
      renderMatch(r, old, result.expired ? { op: 'poll' } : order)
      if (
        !old &&
        r.game.winner === null &&
        lastAccess &&
        Date.now() - lastAccess > 120000 &&
        lastRev < r.rev &&
        lastTurn <= r.game.turn
      )
        historyPanel(lastTurn)
      if (result.expired) {
        close()
        toast('Time ran out. The turn passed.')
      }
    }
  } catch (e) {
    if (!ac.signal.aborted) {
      console.error(e)
      toast('Could not update the game. Reload to reconnect.')
    }
  } finally {
    if (!ac.signal.aborted) {
      busy = false
      schedule()
    }
  }
}
async function invite() {
  const url = location.origin + location.pathname + '#' + room!.code
  try {
    await navigator.clipboard.writeText(url)
    toast('Invite link copied.')
  } catch {
    overlay(
      'invite',
      'Invite friends',
      '<div class="stack"><p>Share this link with your friends.</p><input readonly id="url" value="' +
        escape(url) +
        '"><h2 class="code">' +
        room!.code +
        '</h2></div>',
    )
    ;(element('url') as HTMLInputElement).select()
  }
}
document.addEventListener('visibilitychange', () => {
  if (room && !document.hidden && !busy) void send({ op: 'poll' })
})
document.addEventListener('fullscreenchange', () => {
  if (!room?.game) utilities()
  else if (modal === 'pause') pause()
})
window.addEventListener('hashchange', () => {
  const hash = location.hash.slice(1)
  if (hash !== room?.code) route(hash)
})

const play = (action: Action) => send({ op: 'play', action })
const gold = (n: number) => `<span class="money">${icon('coin')}${n}</span>`
function current() {
  const r = room!,
    g = r.game!,
    p = r.you,
    me = g.players[p],
    c = g.cells[chosen],
    u = on(g, chosen),
    turn = g.active === p && g.winner === null
  return { r, g, p, me, c, u, turn }
}
function renderMatch(r: View, old: View | undefined, order: Order) {
  const g = r.game!,
    start = !board || !old?.game || order.op === 'rematch'
  if (start) {
    screen = 'match'
    document.body.className = 'match'
    util.innerHTML = ''
    app.innerHTML = `<canvas id="map" tabindex="0" aria-label="Kingdom map. Use the arrow keys to choose a tile and Enter to select."></canvas><div id="status"></div><div id="zoom">${square('plus', 'Zoom in')}${square('center', 'Fit map')}${square('minus', 'Zoom out')}</div><div id="actionbar"></div><div id="details"></div>`
    board?.destroy()
    board = new Board(element('map') as HTMLCanvasElement, r, pick)
    chosen = -1
  }
  if (order.op === 'play') {
    const a = order.action
    if (a.type === 'move') {
      chosen = a.at
      ring('move')
    } else if (a.type === 'attack') {
      chosen = g.units.find((u) => u.id === a.id)?.at ?? a.at
      ring('attack')
      close()
    } else if (a.type === 'end' || a.type === 'resign') {
      chosen = -1
      close()
    } else if (a.type === 'research' || a.type === 'build' || a.type === 'upgrade' || a.type === 'train') {
      ring('buy')
      if (a.type !== 'research') close()
    }
    if (a.type === 'build' && g.cells[a.at].built !== undefined) {
      const b = g.cells[g.cells[a.at].built!]
      if (level(b) > 1 && !b.city!.industry && !b.city!.watch) {
        chosen = b.id
        toast(b.city!.name + ' leveled up. Choose a bonus.')
      } else toast(b.city!.name + ' grew to ' + b.city!.pop + ' population.')
    }
    if (a.type === 'peace' || a.type === 'gift' || a.type === 'cancel')
      toast(a.type === 'gift' ? 'Gold sent.' : 'Diplomacy updated.')
  }
  if (!start && g.turn !== old?.game?.turn && g.active === r.you && g.winner === null) {
    ring('turn')
    toast(
      g.round === 1
        ? 'Your first turn'
        : 'Your turn · +' +
            income(g, r.you) +
            ' gold' +
            (beacons(g, r.you) ? ' · +' + beacons(g, r.you) + ' light' : ''),
    )
  }
  board!.update(r, chosen)
  hud()
  details()
  if (g.winner !== null && (old?.game?.winner == null || start)) {
    ring('win')
    finish()
  } else if (modal === 'upgrade') upgradePanel()
  else if (modal === 'pause') pause()
  else if (modal === 'study') study()
  else if (modal === 'standings') standings()
  else if (modal === 'history') historyPanel()
  else if (modal === 'finish') finish()
}
function hud() {
  const { r, g, me, p, turn } = current(),
    active = g.players[g.active],
    mode = g.settings.mode
  const state =
    g.winner !== null
      ? 'Game over'
      : me.out
        ? 'Spectating'
        : turn
          ? 'Your turn'
          : escape(active.name) + '’s turn'
  const goal =
    mode === 'beacon'
      ? icon('beacon') + ' ' + me.light + '/8 light'
      : mode === 'conquest'
        ? icon('castle') +
          ' ' +
          cities(g, p).filter((c) => c.city!.capital !== null).length +
          '/' +
          g.players.length +
          ' capitals'
        : icon('star') + ' ' + score(g, p) + ' pts'
  element('status').innerHTML =
    `<div class="top-left row">${square('pause', 'Game menu', 'menu')}<button class="box identity" data-do="history" title="Turn history">${shield(active.house, 31)}<span class="cut"><span class="display cut">${state}</span><small>Round ${g.round}${mode === 'score' ? ' / 20' : mode === 'conquest' ? ' / 40' : ''}<span id="timer"></span></small></span></button></div>
    <button class="box objective" data-do="standings" title="Standings and diplomacy">${goal}</button>
    <button class="box purse" data-do="economy" title="Treasury and cities">${gold(me.gold)} <span class="increase">+${income(g, p)}</span><span class="sep"></span>${icon('helm')} ${army(g, p).length}/${capacity(g, p)}</button>`
  document.getElementById('voteNotice')?.remove()
  if (r.pending && g.winner === null && !me.out) {
    const vote = document.createElement('button')
    vote.dataset.do = 'upgrade'
    vote.className = 'btn compact gold'
    vote.id = 'voteNotice'
    vote.textContent =
      r.pending.yes.length === r.pending.voters.length
        ? 'Upgrade next round'
        : 'Upgrade vote · ' + r.pending.yes.length + '/' + r.pending.voters.length
    app.append(vote)
  }
  countdown()
  const ready = army(g, p).filter((u) => !u.used && !u.moved).length
  element('actionbar').innerHTML =
    `<div class="row left">${button('study', icon('book') + '<span>Research</span>', '', false, 'Research')}${button('standings', icon('group') + '<span>Players</span>', '', false, 'Players and diplomacy')}</div>
    <div class="row">${turn && ready ? square('nextunit', 'Next ready unit', 'next') : ''}
    ${g.winner !== null ? button('finish', 'Results', 'gold') : turn ? button('end', 'End turn ' + icon('next'), 'gold') : button('history', active.bot ? 'Bot turn…' : 'Waiting…', '', false, 'Turn history')}</div>`
}
function pick(at: number) {
  if (!room?.game || modal || busy) return
  const { u, turn, g, p } = current()
  if (u && turn && u.p === p) {
    if (moves(g, u).has(at)) {
      void play({ type: 'move', id: u.id, at })
      return
    }
    const v = targets(g, u).find((v) => v.at === at)
    if (v) {
      preview(u, v)
      return
    }
  }
  selectTile(chosen === at ? -1 : at)
}
function selectTile(at: number, center = false) {
  chosen = at
  board!.select(at)
  if (at >= 0) board!.focus(at, center)
  details()
}
function details() {
  const { r, g, p, turn, me, c, u } = current()
  const slot = element('details')
  slot.className = ''
  if (!c) {
    const ready = army(g, p).find((v) => !v.used && !v.moved)
    const prompt =
      turn && g.round === 1
        ? ready
          ? 'Select your Scout to move'
          : army(g, p).length === 1
            ? 'Select your empty capital to train a unit'
            : 'End your turn when ready'
        : turn && g.round === 2
          ? 'Hold a city until your next turn to claim it'
          : !turn && g.winner === null && r.seats[g.active].away
            ? 'Player away · Open Players for options'
            : ''
    slot.innerHTML = prompt
      ? `<button class="hint box" data-do="${turn ? (ready ? 'nextunit' : army(g, p).length === 1 ? 'economy' : 'help') : 'standings'}">${prompt}</button>`
      : ''
    return
  }
  let title = '',
    body = '',
    actions = '',
    badge = ''
  const add = (id: string, label: string, enabled = true, cls = 'gold') => {
    actions += button(id, label, 'compact ' + cls, !enabled)
  }
  const known = me.seen.includes(c.id) || g.winner !== null
  if (!known && !c.city && !c.beacon) {
    title = 'Uncharted waters'
    body = 'Move closer to uncover this tile.'
  } else if (u) {
    const own = u.p === p
    title = troops[u.kind].name + (c.terrain === 'sea' ? ' · Ship' : '')
    const state = !own ? escape(g.players[u.p].name) : u.used ? 'Resting' : u.moved ? 'Moved' : 'Ready'
    badge = shield(g.players[u.p].house, 30)
    const enemy = targets(g, u)
    body = `${state} · ${icon('heart')} ${u.hp}/${maxHp(g, u)} · Move ${stride(g, u)} · Range ${range(g, u)}`
    if (own && turn && !u.used) {
      body +=
        '<br>' +
        (u.moved ? '' : moves(g, u).size ? 'Tap a blue tile to move. ' : '') +
        (enemy.length ? 'Tap red to attack.' : u.moved ? 'No enemies in range.' : '')
    }
    if (c.city && c.owner !== u.p) body += '<br>Claim ' + c.city.name + ' next turn if held.'
    if (c.city && c.owner === p) add('city', c.city.name, true, '')
    if (c.resource && c.built === undefined && territory(g, c)?.owner === p)
      add('resource', 'Develop', turn)
    if (c.beacon && c.owner === p) body += '<br>Beacon held · +1 light next turn'
  } else if (c.city) {
    title = c.city.name + ' · Lv ' + level(c)
    badge = c.owner !== null ? shield(g.players[c.owner].house, 30) : icon('castle')
    if (c.owner === p) {
      body = cityInfo(g, c)
      if (level(c) >= 2 && !c.city.watch && !c.city.industry) add('city', 'Choose bonus', turn)
      else add('city', 'Manage city')
      if (!c.city.trained) add('train', 'Train', turn)
    } else
      body =
        (c.owner === null ? 'Independent' : escape(g.players[c.owner].name)) +
        ' · Occupy until your next turn to claim.'
  } else if (c.beacon) {
    title = 'Beacon'
    badge = icon('beacon')
    body =
      (c.owner === null ? 'Unclaimed' : escape(g.players[c.owner].name)) + ' · Hold for +1 light each turn.'
  } else if (c.chest) {
    title = 'Treasure'
    body = 'Move here to collect 3 gold.'
    badge = icon('chest')
  } else if (c.resource) {
    const b = territory(g, c),
      info = resources[c.resource]
    title = { ore: 'Ore', fish: 'Fish', fruit: 'Fruit', timber: 'Timber' }[c.resource]
    if (c.built !== undefined) {
      title = info[0]
      body = 'Developed for ' + b!.city!.name + '.'
    } else if (!b || b.owner !== p) body = 'Outside your borders. Claim or grow a nearby city.'
    else if (b.city!.pop >= 5) body = b.city!.name + ' is at maximum population.'
    else {
      body = '+' + info[2] + ' population for ' + b.city!.name
      if (info[3] && !has(g, p, info[3])) add('study', 'Learn ' + studies[info[3]][0])
      else add('build', info[0] + ' ' + gold(info[1]), turn && me.gold >= info[1])
    }
  } else {
    title = { hill: 'Hills', wood: 'Forest', grass: 'Meadow', sea: 'Sea' }[c.terrain]
    body =
      c.terrain === 'sea'
        ? 'Units sail automatically.'
        : c.terrain === 'hill' || c.terrain === 'wood'
          ? 'Costs ' +
            (has(g, p, 'trails') ? 1 : 2) +
            ' move' +
            (c.terrain === 'wood' ? ' · Reduces damage by 1' : '')
          : 'Costs 1 move.'
  }
  slot.className = 'box selected'
  slot.innerHTML = `<div class="row left grow"><div class="badge">${badge}</div><div class="grow"><h3>${title}</h3><small>${body}</small></div></div>${actions ? '<div class="row">' + actions + '</div>' : ''}${square('deselect', 'Deselect', 'close')}`
}
function cityInfo(g: Game, c: Cell) {
  const b = c.city!
  return `+${yieldGold(g, c)} gold · ${b.pop >= 5 ? 'Full population' : b.pop + '/' + (level(c) === 1 ? 2 : 5) + ' population'}${b.trained ? ' · Trained' : ''}`
}
function manage() {
  const { g, p, c, me, turn } = current()
  if (!c?.city || c.owner !== p) return
  const available = g.cells.filter(
    (b) => b.resource && b.built === undefined && territory(g, b)?.id === c.id,
  )
  const developments = available
    .map((b) => {
      const [name, cost, growth, tech] = resources[b.resource!]
      const lock = tech && !has(g, p, tech)
      return `<div class="row subtle"><div><h3>${name}</h3><small>+${growth} population${lock ? ' · Needs ' + studies[tech][0] : ''}</small></div>${lock ? button('study', 'Research', 'compact') : button('build-' + b.id, 'Build ' + gold(cost), 'compact gold', !turn || me.gold < cost)}</div>`
    })
    .join('')
  const bonus =
    level(c) > 1 && !c.city.industry && !c.city.watch
      ? `<div class="stack tight"><h3>Choose a free bonus</h3><div class="row equal">${button('industry', '+1 income', 'compact gold', !turn)}${button('watch', '+2 sight', 'compact gold', !turn)}</div></div>`
      : ''
  overlay(
    'city',
    c.city.name,
    `<div class="stack"><p>Level ${level(c)} · ${cityInfo(g, c)}</p>${bonus}
    ${button('train', on(g, c.id) ? 'Move your unit to train' : c.city.trained ? 'Already trained' : 'Train a unit', '', !turn || !!on(g, c.id) || c.city.trained)}
    <div class="row"><h3>Development</h3>${gold(me.gold)}</div>
    ${level(c) === 3 ? '<small>Maximum city level reached.</small>' : developments || '<small>No undeveloped resources in range.</small>'}
    <small>At 2 population, borders expand and you choose a bonus. At 5 population, the city reaches level 3.</small></div>`,
  )
}
function training() {
  const { g, c, p, me, turn } = current()
  const full = army(g, p).length >= capacity(g, p)
  const options = (Object.keys(troops) as Kind[])
    .map((k) => {
      const t = troops[k],
        cost = trainCost(g, p, k),
        locked = t.tech && !has(g, p, t.tech)
      return `<div class="row subtle"><div><h3>${t.name}</h3><small>${t.hp + (has(g, p, 'drill') ? 2 : 0)} HP · ${t.power} power · ${t.move} move · ${t.range} range</small></div>${locked ? button('study', studies[t.tech as Tech][0], 'compact') : button('train-' + k, gold(cost) + ' Train', 'compact gold', !turn || me.gold < cost || full)}</div>`
    })
    .join('')
  overlay(
    'train',
    'Train at ' + c.city!.name,
    `<div class="stack tight"><div class="row"><p>${army(g, p).length}/${capacity(g, p)} units</p>${gold(me.gold)}</div><small>${full ? 'Grow or capture a city to support more units.' : 'New units can move next turn.'}</small>${options}</div>`,
  )
}
function resource() {
  const { g, c, turn, me } = current()
  const [title, cost, n, tech] = resources[c.resource!]
  const locked = tech && !has(g, me.id, tech)
  const b = territory(g, c)!
  overlay(
    'resource',
    title,
    `<div class="stack"><p>Add ${n} population to ${b.city!.name}.</p>${locked ? button('study', 'Learn ' + studies[tech][0]) : button('build', 'Build ' + gold(cost), 'gold', !turn || b.city!.pop >= 5 || me.gold < cost)}</div>`,
  )
}
function study() {
  const { g, p, me, turn } = current()
  const paths = ['Commerce', 'Navigation', 'Exploration', 'Command']
    .map((name, i) => {
      const nodes = (Object.keys(studies) as Tech[])
        .slice(i * 3, i * 3 + 3)
        .map((t) => {
          const [title, , prev, desc] = studies[t],
            known = has(g, p, t),
            can = has(g, p, prev),
            cost = price(g, p, t)
          return `<button class="skill ${known ? 'learned' : can ? 'available' : 'locked'}" data-do="tech-${t}" ${!turn || known || !can || cost > me.gold ? 'disabled' : ''}><span class="row fill"><span class="display">${title}</span>${known ? icon('check') : gold(cost)}</span><small>${desc}</small></button>`
        })
        .join('')
      return '<section class="stack tight"><h3>' + name + '</h3>' + nodes + '</section>'
    })
    .join('')
  overlay(
    'study',
    'Research',
    `<div class="stack"><div class="row"><small>Learn each path in order. Each extra city adds 1 to the cost.</small>${gold(me.gold)}</div><div class="paths">${paths}</div></div>`,
    true,
  )
}
function preview(u: Unit, v: Unit) {
  const { g } = current(),
    hit = damage(g, u, v),
    counter =
      hit < v.hp && dist(g.cells[u.at], g.cells[v.at]) <= range(g, v)
        ? damage(g, { ...v, hp: v.hp - hit }, u)
        : 0
  const side = (a: Unit, d: number) =>
    `<div class="stack tight center subtle"><div>${shield(g.players[a.p].house, 36)}</div><h3>${troops[a.kind].name}</h3><span>${icon('heart')} ${a.hp} → ${Math.max(0, a.hp - d)}</span></div>`
  overlay(
    'fight',
    'Combat preview',
    `<div class="stack"><div class="row equal">${side(u, counter)}${side(v, hit)}</div><p>${hit >= v.hp ? 'You will defeat this unit.' : counter ? 'Their counterattack will deal ' + counter + ' damage.' : 'They cannot strike back at this distance.'}</p>${button('attack-' + v.at, 'Attack', 'red')}</div>`,
  )
}
function economy() {
  const { g, p, me } = current()
  const owned = cities(g, p)
    .map(
      (c) =>
        `<button class="row subtle fill" data-do="focus-${c.id}">${icon('castle')}<span class="grow"><span class="display">${c.city!.name} · Lv ${level(c)}</span><br><small>${cityInfo(g, c)}</small></span>${icon('next')}</button>`,
    )
    .join('')
  overlay(
    'economy',
    'Your kingdom',
    `<div class="stack"><div class="row">${shield(me.house)}<h2 class="grow">${houses[me.house].name}</h2>${gold(me.gold)}</div><p>Income +${income(g, p)} gold per turn · ${army(g, p).length}/${capacity(g, p)} units</p>${owned}<small>Grow or claim cities to increase income and support more units.</small></div>`,
  )
}
function standings() {
  const { r, g, p, me, turn } = current()
  const list = g.players
    .map((v) => {
      const t = pact(g, p, v.id),
        self = v.id === p
      const ok = !v.out && !self && !me.out && g.winner === null
      let peaceAction = ''
      if (ok) {
        if (t?.until) peaceAction = '<small>Truce until round ' + t.until + '</small>'
        else if (t?.from === p) peaceAction = button('cancel-' + v.id, 'Withdraw offer', 'compact', !turn)
        else
          peaceAction =
            button('peace-' + v.id, t ? 'Accept truce' : 'Offer truce', 'compact', !turn) +
            (t ? button('cancel-' + v.id, 'Decline', 'compact', !turn) : '')
      }
      const replace =
        !self && r.seats[v.id].away && (r.host === p || v.id === r.host) && !v.out && g.winner === null
      return `<div class="subtle stack tight"><div class="row">${shield(v.house, 28)}<div class="grow playername"><h3>${escape(v.name)}${self ? ' (you)' : ''}</h3><small>${houses[v.house].name} · ${v.out ? 'Eliminated' : v.bot ? 'Bot' : r.seats[v.id].away ? 'Away' : v.id === g.active ? 'Taking turn' : 'Online'}</small></div><strong>${v.light} light</strong></div>
    <small>${cities(g, v.id).length} cities · ${beacons(g, v.id)} beacons · ${v.tech.length} skills · ${v.gold} gold · ${points(v.id)} pts</small>
    ${ok ? '<div class="row left wrap">' + peaceAction + button('gift-' + v.id, 'Give ' + gold(3), 'compact', !turn || me.gold < 3) + '</div>' : ''}
    ${replace ? button('replace-' + v.id, 'Replace with bot', 'compact red') : ''}</div>`
    })
    .join('')
  overlay(
    'standings',
    'Players',
    `<div class="stack tight"><p><strong>${modes[g.settings.mode][0]}</strong> · ${modes[g.settings.mode][1]}</p>${list}<small>Truces prevent attacks for three rounds. You can offer a truce or send a gift on your turn.</small></div>`,
  )
}
function points(p: number) {
  const { g, r } = current()
  return r.scores?.[p] ?? score(g, p)
}
function historyPanel(since = 0) {
  const { g, turn, p } = current()
  const header = since
    ? '<div class="stack tight"><h3>Round ' +
      g.round +
      ' · ' +
      (turn ? 'Your turn' : escape(g.players[g.active].name) + '’s turn') +
      '</h3><p>You have ' +
      g.players[p].gold +
      ' gold and control ' +
      cities(g, p).length +
      ' cities. ' +
      modes[g.settings.mode][1] +
      '</p></div>'
    : ''
  const list = g.log
    .filter((n) => n.turn >= since)
    .map((n) => {
      const where = n.at !== undefined ? square('focus-' + n.at, 'Show on map', 'center') : ''
      return `<div class="row left subtle">${shield(g.players[n.p].house, 23)}<div class="grow"><small>Round ${n.round}</small><p><strong>${escape(g.players[n.p].name)}</strong> ${escape(n.msg)}</p></div>${where}</div>`
    })
    .join('')
  overlay(
    'history',
    since ? 'Since your visit' : 'Turn history',
    '<div class="stack tight">' +
      header +
      (list || '<small>No new events in sight.</small>') +
      (since ? button('close', 'Back to the map', 'gold') : '') +
      '</div>',
  )
}
function upgradePanel() {
  const { r, g, p } = current()
  if (!r.canUpgrade || g.winner !== null || g.players[p].out || (!r.pending && r.leader !== p)) {
    close()
    return
  }
  const signed = r.pending?.yes.includes(p)
  const ready = r.pending && r.pending.yes.length === r.pending.voters.length
  const controls = r.pending
    ? (signed ? '' : button('accept', 'Accept upgrade', 'gold')) +
      button('decline', signed ? 'Withdraw consent' : 'Keep Classic', 'red')
    : button('propose', 'Propose upgrade', 'gold')
  overlay(
    'upgrade',
    'Upgrade this match?',
    `<div class="stack"><p><strong>Frontiers</strong> adds tile placement, markets, watchtowers, six new skills and Corsairs. Mages must stay still to attack. Newly captured cities wait a turn to train. Deep water costs 2 moves without Sailing. Previously visible cities stay on your chart, but future changes require sight.</p><p>Keep the same map, crews, gold, turn order and score. Larger worlds, new starting houses and rogue raids are for new matches.</p><p>Everyone still playing must agree. You can withdraw before the next round. The server saves a checkpoint and reloads everyone into the new rules at the round boundary.</p>${r.pending ? '<strong>' + (ready ? 'Approved for round ' + (g.round + 1) : r.pending.yes.length + ' of ' + r.pending.voters.length + ' in favor') + '</strong>' : ''}${controls}</div>`,
  )
}
function pause() {
  const { r, g, me } = current()
  overlay(
    'pause',
    'Game menu',
    `<div class="stack tight"><div class="row"><h3>${modes[g.settings.mode][0]}</h3><div class="row">${square('sound', sound ? 'Mute sound' : 'Enable sound', sound ? 'sound' : 'mute')}${document.fullscreenEnabled ? square('full', 'Fullscreen', document.fullscreenElement ? 'exit' : 'full') : ''}</div></div>
  <p>${modes[g.settings.mode][1]}</p>${r.solo ? '' : '<small>Room ' + r.code + '</small>'}
  ${button('close', 'Continue', 'gold')}${r.canUpgrade && g.winner === null && !me.out && (r.leader === r.you || r.pending) ? button('upgrade', 'Upgrade this match', 'green') : ''}${button('help', icon('book') + ' How to play')}${button('history', 'Turn history')}${button('transfer', 'Move to another device')}${button('menu', 'Save and exit')}
  ${g.winner === null && !me.out ? button('resign', 'Resign', 'red') : ''}
  <small>Progress is saved after every action. Return with this browser. In a multiplayer match, an absent player can be replaced after ${r.settings.pace === 'daily' ? '24 hours' : '60 seconds'}.</small></div>`,
  )
}
function finish() {
  const { g, p, r } = current()
  const winner = g.players[g.winner!]
  overlay(
    'finish',
    winner.id === p ? 'Victory!' : 'Game over',
    `<div class="stack center"><div>${shield(winner.house, 62)}</div><h2 class="playername">${escape(winner.name)} wins</h2><p>${g.result} · Round ${g.round}</p>
    ${g.players.map((s) => `<div class="row subtle">${shield(s.house, 23)}<h3 class="playername">${escape(s.name)}</h3><span>${s.light} light · ${points(s.id)} pts</span></div>`).join('')}
    ${p === r.host ? button('rematch', r.solo ? 'Play again' : 'Return to lobby', 'gold') : '<small>Waiting for the host to return to the lobby.</small>'}${button('menu', 'Main menu')}</div>`,
  )
}
function confirmAction(title: string, desc: string, action: string, label: string) {
  overlay(
    'confirm',
    title,
    `<div class="stack"><p>${desc}</p><div class="row equal">${button('close', 'Cancel')}${button(action, label, 'red')}</div></div>`,
  )
}
document.addEventListener('click', (event) => {
  const btn = (event.target as HTMLElement).closest<HTMLButtonElement>('button[data-do]')
  if (!btn || btn.disabled || busy) return
  const [action, arg] = btn.dataset.do!.split('-'),
    id = Number(arg)
  if (action !== 'sound') ring()
  switch (action) {
    case 'host':
    case 'solo':
    case 'join':
      if (action === 'join') code = ''
      entry(action)
      break
    case 'resume':
      if (arg) void connect(arg)
      else resume()
      break
    case 'menu':
      menu()
      break
    case 'close':
      close()
      break
    case 'sound':
      sound = !sound
      localStorage.setItem('th-sound', sound ? 'on' : 'off')
      ring()
      if (room?.game) pause()
      else utilities()
      break
    case 'full':
      void (
        document.fullscreenElement
          ? document.exitFullscreen()
          : document.documentElement.requestFullscreen()
      ).catch(() => toast('Fullscreen unavailable.'))
      break
    case 'help':
      help()
      break
    case 'copy':
      void invite()
      break
    case 'house':
      if (room) {
        if (room.seats[room.you].house !== id) void send({ op: 'house', house: id })
      } else {
        house = id
        element('choose').innerHTML = choose(house)
      }
      break
    case 'copyTransfer': {
      const field = element('transferUrl') as HTMLInputElement
      field.select()
      if (navigator.clipboard)
        void navigator.clipboard
          .writeText(field.value)
          .then(() => toast('Private link copied.'))
          .catch(() => toast('Copy the selected link.'))
      break
    }
    case 'claim':
      void send({ op: 'claim', transfer }, code)
      break
    case 'ready':
    case 'takeover':
    case 'transfer':
    case 'bot':
    case 'start':
    case 'leave':
    case 'rematch':
      void send({ op: action })
      break
    case 'remove':
      void send({ op: 'remove', id })
      break
    case 'replace':
      confirmAction(
        'Replace player?',
        'A bot will take over this seat for the rest of the match. The player will lose access.',
        'replaceNow-' + id,
        'Replace',
      )
      break
    case 'replaceNow':
      close()
      void send({ op: 'replace', id })
      break
    case 'upgrade':
      upgradePanel()
      break
    case 'accept':
    case 'decline':
    case 'propose':
      close()
      void send({ op: 'vote', vote: action })
      break
    case 'pause':
      pause()
      break
    case 'study':
      study()
      break
    case 'tech':
      void play({ type: 'research', tech: arg as Tech })
      break
    case 'resource':
      resource()
      break
    case 'build':
      void play({ type: 'build', at: arg ? id : chosen })
      break
    case 'city':
      manage()
      break
    case 'industry':
    case 'watch':
      void play({ type: 'upgrade', at: chosen, bonus: action })
      break
    case 'train':
      if (arg) void play({ type: 'train', at: chosen, kind: arg as Kind })
      else training()
      break
    case 'attack':
      void play({ type: 'attack', id: current().u!.id, at: id })
      break
    case 'history':
      historyPanel()
      break
    case 'standings':
      standings()
      break
    case 'economy':
      economy()
      break
    case 'peace':
    case 'gift':
    case 'cancel':
      void play({ type: action, to: id })
      break
    case 'plus':
      board!.zoom(1.25)
      break
    case 'minus':
      board!.zoom(0.8)
      break
    case 'center':
      board!.fit(true)
      break
    case 'focus':
      close()
      selectTile(id, true)
      break
    case 'deselect':
      selectTile(-1)
      break
    case 'nextunit': {
      const { g, p } = current(),
        available = army(g, p).filter((u) => !u.used && !u.moved)
      const index = available.findIndex((u) => u.at === chosen)
      selectTile(available[(index + 1) % available.length].at, true)
      break
    }
    case 'end':
      void play({ type: 'end' })
      break
    case 'finish':
      finish()
      break
    case 'resign':
      confirmAction(
        'Resign match?',
        'Your cities will become neutral and your units will leave the map. This cannot be undone.',
        'surrender',
        'Resign',
      )
      break
    case 'surrender':
      void play({ type: 'resign' })
      break
  }
})
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    if (modal) close()
    else if (room?.game) {
      if (chosen !== -1) selectTile(-1)
      else pause()
    }
  }
})
function countdown() {
  const timer = document.getElementById('timer')
  if (!timer || !room?.deadline) return
  const left = Math.max(0, Math.ceil((room.deadline - Date.now() - clockDelta) / 1000))
  timer.style.color = left < 20 ? '#ff8974' : '#ffd564'
  timer.textContent =
    ' · ' +
    (left >= 3600
      ? Math.floor(left / 3600) + 'h ' + Math.floor((left % 3600) / 60) + 'm'
      : Math.floor(left / 60) + ':' + String(left % 60).padStart(2, '0'))
}
window.setInterval(countdown, 500)
function route(hash: string) {
  menu()
  const [c, token] = hash.split('.')
  if (!/^[A-Z2-9]{6}$/i.test(c)) return
  code = c.toUpperCase()
  if (token && /^[0-9a-f]{48}$/.test(token)) {
    transfer = token
    overlay(
      'claim',
      'Move your seat',
      '<div class="stack"><p>Move your seat in room ' +
        code +
        ' to this browser? Your other device will be signed out of this room.</p>' +
        button('claim', 'Move to this device', 'gold') +
        '</div>',
    )
  } else void connect(code)
}
route(location.hash.slice(1))
