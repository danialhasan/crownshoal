import { directions, isDirection, type Direction } from './eraPlan.ts'
import { eraProjects, movementProject, planHint } from './eraUI.ts'
import { clickPaths } from './clickPaths.ts'
import { cityGrowth, growingCities, populationFloor, populationGoal, populationLimit, settlementIssue, settlementReady, settlementSite } from './rules.ts'
import { feedbackButton, installPlayerFeedback } from './playerFeedback.ts'
import { trainingList, trainingFilters, filterTraining, rememberTraining, unitGuide, drawUnitSamples, recruitingTown } from './unitGuide.ts'
import { hasRoster, fullStart, startingArmies, surveyIssue, sectors, special, unitResearch, supportOnly, still, takesLand, hull, wing, hasCoverRules, unitNotes, shared, coverUnit } from './unitRoles.ts'
import './playerFeedback.css'
import { version as feedbackVersion } from '../package.json'
import { eligibleSupply, playerSupply, supplyBadge, supplyReport, supplyGuide, supplyLine } from './supplyUI.ts'
import { ownSight, spottedBy } from './airCover.ts'
import { guide, goalText, eraInfo } from './guide.ts'
import { lineupValue, rivalLabel, rivalPicker, rivalTip, rivalOptions } from './rivalPicker.ts'
import { chatterOptions, type Chatter } from './crewTalk.ts'
import { musicLevels, type MusicLevel } from './music.ts'
import { Soundtrack, mixes, type Mix, type ActionSound } from './sound.ts'
import { protectGestures } from './gesture.ts'
import { showPending } from './feedback.ts'
import { RoomTimings } from './performance.ts'
import { occupiedTown, occupying, waitingOutSiege } from './siege.ts'
import { watchClientVersion } from './refresh.ts'
import { TurnPlan, mayPlan, type PlannedOrder } from './turnPlan.ts'
import { sites } from './projects.ts'
import { injuryOptions } from './care.ts'
import { tileSprite, unitSprite, playerTint } from './sprites.ts'
import { available as canChangeLook, matchLooks, styles as unitLooks, labels as lookLabels, look as playerLook } from './doctrine.ts'
import { paletteLabel, stylePanel, illustratePanel } from './doctrinePanel.ts'
import { hazards, hazardInfo, isHazard, type Disaster } from './disasters.ts'
import { animateScene, sceneOptions, scenePreference, setScenes } from './sky.ts'
import { rivalGroup, rivalDelay, beatDelay, tempoOptions, type Beat, type Tempo } from './pacing.ts'
import { landscapes, defaultAtlas, regionNames, atlasRadius, frontierRadius } from './atlas.ts'
import { unpack } from './changes.ts'
import './ui.css'
import { UnitNavigation, readyUnits } from './unitNavigation.ts'
import './unitNavigation.css'
import { icon, wordmark } from './art.ts'
import './trial.css'
import { canReviewCampaign, campaignDraft, existingCampaign, hasCitySuggestion, reviewKey, type CampaignOptions, type Draft } from './campaignOrders.ts'
import { campaignPanel } from './campaignPanel.ts'
import { roundLights, shortOpening, houses, studies, modes, defaults, type Settings, type Action } from './rules.ts'
import { roomCapacity, type Order, type View, type Reply } from './protocol.ts'

const portable = import.meta.env.MODE === 'portable'
const hosted = import.meta.env.VITE_HOSTED === '1'
const feedbackLink = (screen: Parameters<typeof feedbackButton>[0], style = 'btn compact', shortcut = false) =>
  hosted ? feedbackButton(portable && screen !== 'results' ? 'sandbox' : screen, style, shortcut) : ''
if (hosted) installPlayerFeedback(feedbackVersion, () => {
  if (modal || !room?.game || !board || busy || document.getElementById('wake-view')) return
  return portable ? 'sandbox' : 'match'
}, () => !!room?.game && room.game.winner === null && !room.solo && !room.local)
// Old exercise links can still resume their IndexedDB saves. New games
// always use the same rules and menus as the main client.
const archive = portable && location.pathname.endsWith('/practice.html')
function trialName(t: Settings['trial']) {
  if (t?.roster) return t.buildUp ? 'Build up' : 'New units'
  if (t?.airCover) return 'Air cover'
  if (t?.commandDuel) return 'Campaign duel'
  if (t?.campaign && !t.pinehaven) return 'Campaign'
  return t?.pinehaven ? (t.priority ? 'Pinehaven' : t.contacts ? 'Scouts' : 'Control') :
    t?.shortOpening || t?.roundLights ? 'Duel' : 'Playtest'
}
const newClient = hosted && !portable ? watchClientVersion() : () => ''
// Keep browser-only Sandbox saves separate from authenticated room seats.
const savePrefix = archive ? 'cs-pinehaven-night-264-' : hosted && portable ? 'cs-local-' : 'th-'
// Embedded browsers can deny storage even when the game files load. Keep
// the menu and help available, and avoid creating a seat that cannot be saved.
const preferences = (() => {
  try {
    const prefs = window.localStorage
    const probe = 'crownshoal-probe'
    if (prefs.getItem(probe) === null) {
      prefs.setItem(probe, '1')
      prefs.removeItem(probe)
    }
    return prefs
  } catch {
    return undefined
  }
})()
function storageHelp() {
  overlay(
    'storage',
    'Allow game saves',
    `<div class="stack">
   <p>Allow site data to save your progress and return to your seat. Then reload the game.</p>
   ${window.self !== window.top ? button('separate', 'Open in a new tab', 'gold') : button('close', 'Back to menu', 'gold')}</div>`,
  )
}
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
let sound = preferences?.getItem('th-sound') !== 'off'
let armyOverview = preferences?.getItem('crown-army-overview') === 'counts'
const storedChat = preferences?.getItem('crown-crew-chatter')
let chatter: Chatter = storedChat && Object.hasOwn(chatterOptions, storedChat) ? storedChat as Chatter : 'quiet'
const storedMix = preferences?.getItem('crown-unit-sound')
let mix: Mix = storedMix && Object.hasOwn(mixes, storedMix) ? (storedMix as Mix) : 'full'
const soundtrack = new Soundtrack()
const savedMusic = preferences?.getItem('crown-music')
let music: MusicLevel = savedMusic && Object.hasOwn(musicLevels,savedMusic) ? savedMusic as MusicLevel : 'soft'
let listening = false
function syncMusic() {
  const g = room?.game
  const onMap = listening && screen === 'match' && g?.winner === null && !g.settings.sandbox?.watch &&
    !g.players[room!.you]?.out && modal !== 'handover' && !document.getElementById('wake-view')
  soundtrack.music(onMap ? music : 'off')
}
function quietMap() {
  listening = false
  soundtrack.music('off')
}
window.addEventListener('blur', quietMap)
window.addEventListener('pagehide', quietMap)
document.addEventListener('visibilitychange', () => { if (document.hidden) quietMap() })
const ring = soundtrack.ring.bind(soundtrack)
soundtrack.configure(sound, mix)
for (const e of ['pointerdown', 'keydown', 'touchend'])
  document.addEventListener(e, () => {
    soundtrack.unlock()
    if (!listening) { listening = true; syncMusic() }
  }, { capture: true, passive: true })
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
    ${(portable
      ? [
          ['solo', 'helm', 'Play solo'],
          ['sandbox', 'star', 'Sandbox'],
          ['local', 'castle', 'Pass & play'],
          ['online', 'ship', hosted ? 'Online rooms' : 'Play online'],
        ]
      : [
          ['host', 'castle', 'Host game'],
          ['join', 'ship', 'Join game'],
          ['solo', 'helm', 'Play solo'],
        ]
    )
      .map(([action, img, title], i) =>
        button(action, icon(img) + '<span>' + title + '</span>' + icon('next'), i ? '' : 'gold'),
      )
      .join('')}
    <div class="quick-links">
      <button class="help-link" data-do="unitBook-air">${icon('book')} Unit guide</button>
      ${hosted && !portable ? '<button class="help-link" data-do="sandbox">'+icon('star')+' Sandbox</button><a class="help-link" href="/sandbox.html?local">'+icon('castle')+' Pass &amp; play</a>' : ''}
      ${archive ? '<a class="help-link" href="/">Main game</a>' :
        (readList('cs-practice-unit-list').length || readList('cs-pinehaven-night-264-list').length) ? '<a class="help-link" href="/practice.html">Older saves</a>' : ''}
    </div>
    <div class="menu-guides"><button class="help-link" data-do="help">${icon('book')} How to play</button>
    ${hosted ? '<a class="help-link" target="_blank" rel="noopener" href="/Release-Notes.html">Release notes</a>' : ''}${feedbackLink('home','help-link')}</div>${paths.control()}</nav></section>`
  utilities()
}
element('glints').innerHTML = Array.from(
  { length: 48 },
  (_, i) =>
    `<i style="left:${(i * 71) % 100}%;top:${77 + ((i * 37) % 22)}%;height:${7 + (i % 7)}px;width:${7 + (i % 7)}px;animation-delay:-${i * 0.27}s"></i>`,
).join('')
import { request, confirmPlay } from './net.ts'
import {
  army,
  districtChoice,
  freeSite,
  fieldCost, fieldSite, fieldStops, fieldClearers,
  harvestCost,
  growthCities,
  marketIncome,
  marketValue,
  travel,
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
  nearby,
  on,
  pact,
  price,
  researchDiscount,
  cityProductionIssue,
  range, replyRange, airShield, samIssue, samCost, samBonus, samRange, samAgainst,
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
import './unitCard.css'
import { placeUnitCard } from './unitDock.ts'
import './unitDock.css'
import { nextTip, objective, showTips, type TipsPreference } from './turnTips.ts'
import './turnTips.css'
import './version.css'
import './lobby.css'
import { GroupUI } from './groupUI.ts'
import { groupName, modeLabel } from './divisionUI.ts'
import { groupFor, jobs, policies } from './groupOrders.ts'
import { StrongUI, queueSummary, workSummary, paintInsignia } from './strongUI.ts'
import { mapTools } from './mapTools.ts'
import './mapTools.css'
import { workKinds, works, workIssue, workValue } from './works.ts'
import { projectLabel } from './production.ts'
import { style, mapOptions, readStyle, numberOf, colorFor, type Style } from './mapStyle.ts'
readStyle(preferences)
let skipToPlayer = false
const savedRivals = preferences?.getItem('crown-rivals')
let rivalTempo: Tempo =
  savedRivals && Object.hasOwn(tempoOptions, savedRivals) ? (savedRivals as Tempo) : 'steady'
const savedTempo = preferences?.getItem('crown-tempo')
let tempo: Tempo = savedTempo && Object.hasOwn(tempoOptions, savedTempo) ? (savedTempo as Tempo) : 'steady'
import {
  recoveryCost,
  recoveryTargets,
  recoveryHP,
  housingCost,
  canHouse,
  basePower,
  currentArtillery,
  canField,
  needsFactory,
  hasWorks,
  modern,
  berth,
} from './rules.ts'
import {
  initialWorld,
  normalizeWorld,
  canPlaceTreasure,
  eras,
  vehicleTips,
  eventInfo,
  eventKeys,
  type EventKind,
} from './world.ts'
import {
  rateForm,
  bindRateForm,
  sandboxDefaults,
  sandboxForm,
  bindSandbox,
  standing,
  standingsUnit,
} from './sandbox.ts'
let timings = new RoomTimings()
let room: View | undefined,
  board: Board | undefined,
  chosen = -1,
  planning = -1,
  destination = -1,
  modal = '',
  busy = false,
  offline = false,
  pending: AbortController | undefined
const paths = clickPaths(hosted, () => portable ? 'sandbox' : room ? (room.solo ? 'solo' : 'multiplayer') :
  screen === 'solo' ? 'solo' : screen === 'host' || screen === 'join' || screen === 'lobby' ? 'multiplayer' : 'menu')
let name = preferences?.getItem('th-name') || '',
  house = houses[Number(preferences?.getItem('th-house'))] ? Number(preferences?.getItem('th-house')) : 0,
  setup: Settings = { ...defaults, atlas: defaultAtlas, era: 'works', strongholds: true, roster:true },
  opponents = 1
let transfer = '',
  clockDelta = 0,
  screen = '',
  code = '',
  toastTimer = 0,
  interval = 0
function readList(key: string): unknown[] {
  try {
    const saved = JSON.parse(preferences?.getItem(key) || '[]')
    if (Array.isArray(saved)) return saved
  } catch {
    /* A damaged menu entry must not prevent starting or loading a game. */
  }
  return []
}
const codes = (): string[] => [
  ...(archive ? readList('cs-practice-unit-list').filter((v): v is string => typeof v === 'string' && /^U[A-Z2-9]{6}$/.test(v)) : []),
  ...readList(savePrefix+'list').filter((v): v is string => typeof v === 'string' && /^[A-Z2-9]{6}$/.test(v)),
]
function saveMenu(list: string[],length?: number) {
  if (archive && length !== 6) preferences?.setItem('cs-practice-unit-list',JSON.stringify(list.filter(c=>c.length===7)))
  if (length !== 7) preferences?.setItem(savePrefix+'list',JSON.stringify(list.filter(c=>c.length===6)))
}
const getKey = (c: string) => preferences?.getItem((savePrefix + 'seat-') + c) || ''
function remember(r: View, key: string) {
  if (getKey(r.code) !== key) preferences?.setItem((savePrefix + 'seat-') + r.code, key)
  preferences?.setItem((savePrefix + 'last-') + r.code, JSON.stringify([Date.now(), r.game?.turn || 0, r.rev]))
  saveMenu([r.code,...codes().filter(c=>c!==r.code)].slice(0,portable ? undefined : 15),r.code.length)
  preferences?.setItem(
    (savePrefix + 'info-') + r.code,
    JSON.stringify([
      r.settings.trial ? trialName(r.settings.trial) : r.settings.logistics && !r.settings.roster ? 'Logistics' : r.settings.sandbox
        ? r.settings.sandbox.watch
          ? 'God mode'
          : 'Sandbox'
        : r.solo
          ? 'Solo'
          : r.local
            ? 'Pass & play'
            : 'With friends',
      modes[r.settings.mode][0],
      r.game?.round || 0,
      r.game?.winner != null,
    ]),
  )
}
function forget(c: string) {
  preferences?.removeItem((savePrefix + 'seat-') + c)
  preferences?.removeItem((savePrefix + 'last-') + c)
  preferences?.removeItem((savePrefix + 'info-') + c)
  saveMenu(codes().filter(b=>b!==c),c.length)
}
function unitCue(event: ActionSound) {
  if (!sound || skipToPlayer || modal === 'handover') return
  const fast =
    !!room?.settings.sandbox?.watch &&
    (speed === 65 || (speed === 5 && !!room?.game && room.game.players.length >= 12))
  soundtrack.action(event, fast)
}
function toast(msg: string) {
  clearTimeout(toastTimer)
  const t = element('toast')
  t.textContent = msg
  t.classList.add('show')
  toastTimer = window.setTimeout(() => t.classList.remove('show'), 3000)
}
function menu(preserveInvite = false) {
  soundtrack.hush()
  disconnect()
  pending?.abort()
  busy = false
  inFlight = undefined
  offline = false
  refreshAfterCommand = false
  timings = new RoomTimings()
  backoff = 0
  failures = 0
  clearTimeout(interval)
  fieldGroups.reset()
  strong.reset()
  versionLabel(true)
  paths.boundary()
  quietMap()
  room = undefined
  turnPlan.reset()
  reviewed = []
  skipToPlayer = false
  planning = destination = -1
  board?.destroy()
  board = undefined
  if (!preserveInvite && location.hash) history.replaceState(null, '', location.href.split('#')[0])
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
let stopScene: (() => void) | undefined
function clearScene() {
  stopScene?.()
  stopScene = undefined
}
// A child panel can return to the live parent, rebuilding it from the latest
// state. Never restore detached DOM or carry a parent across turns.
let panelParent: { label: string; render: () => void } | undefined
let projectTile = -1, projectCity = -1
// This preference only affects direct taps on marked enemies. Keyboard, buffered
// input and review actions continue to open a preview.
let quickAttack = preferences?.getItem('crown-quick-attack') === 'on'
function attackHint() {
  if (matchMedia('(pointer: coarse)').matches)
    return quickAttack ? 'Next time, tap a red target once to attack.' : 'Turn on to attack red targets with one tap.'
  return quickAttack ? 'Click a red target to attack. Shift-click to preview.' : 'Skip future previews, or Shift-click for one attack.'
}
function chooseQuickAttack(value: boolean) {
  quickAttack = value
  try { preferences?.setItem('crown-quick-attack', value ? 'on' : 'off') }
  catch { toast('Attack preference changed for this session.') }
  const hint = document.getElementById('attack-hint')
  if (hint) hint.textContent = attackHint()
  if (room?.game) details()
}
let buttonOnly = preferences?.getItem('crown-move-confirm') === 'button'
const storedTips = preferences?.getItem('crown-turn-tips')
let tipMode: TipsPreference = storedTips === 'off' || storedTips === 'always' ? storedTips : 'opening'
function openChild(label: string, parent: () => void, child: () => void) {
  const above = panelParent
  const scroll = shade.querySelector('.panel-scroll')?.scrollTop ?? 0
  const restore = () => {
    panelParent = above
    parent()
    const body = shade.querySelector('.panel-scroll')
    if (body) body.scrollTop = scroll
  }
  panelParent = { label, render: restore }
  child()
}
function back() {
  if (panelParent) panelParent.render()
  else close()
}
function close() {
  if (modal === 'campaign') draftSession = undefined
  if (modal === 'orders') { turnPlan.cancel(); reviewed = [] }
  panelParent = undefined
  if (modal === 'fight') board?.previewBattle()
  const resumeScene = modal === 'sky' || modal === 'tune'
  clearScene()
  shade.innerHTML = ''
  shade.classList.remove('projects')
  if (modal === 'resource' || modal === 'city') board?.preview(-1)
  modal = ''
  app.inert = false
  util.inert = false
  if ((resumeScene || (portable && room?.solo)) && !busy) schedule()
}
function overlay(key: string, title: string, content: string, wide = false, dismiss = true) {
  clearScene()
  const restoreTraining = (key === 'keep-units' || key === 'train') && rememberTraining(shade)
  const last = modal === key ? shade.querySelector('.panel-scroll')?.scrollTop || 0 : 0
  if (modal === 'fight' && key !== 'fight') board?.previewBattle()
  if (!['city', 'train', 'resource', 'study'].includes(key)) panelParent = undefined
  if ((modal === 'resource' || modal === 'city') && key !== modal) board?.preview(-1)
  element('toast').classList.remove('show')
  shade.classList.toggle('projects', key === 'resource' || key === 'city' || key === 'fight')
  if (portable && room?.solo) clearTimeout(interval)
  modal = key
  const privateHint = turnPlan.preview && ['city','train','resource','study','economy'].includes(key)
    ? '<div class="private-hint">Private plan · Estimated gold · No purchase yet</div>' : ''
  const parent = panelParent
    ? '<div class="back-row">' + button('backPanel', '‹ Back to ' + panelParent.label, 'compact') + '</div>'
    : ''
  shade.innerHTML = panel(title, privateHint + parent + content, dismiss ? 'close' : '', wide)
  if (restoreTraining) restoreTraining()
  if (['entry', 'sandbox', 'trials'].includes(key))
    shade.querySelector('.panel-head .square')?.insertAdjacentHTML('beforebegin', feedbackLink('setup', 'help-link'))
  app.inert = true
  util.inert = true
  shade.querySelector('.panel-scroll')!.scrollTop = last
}
const gesture = protectGestures(flushNotices)
// Only dismiss when the tap both starts and finishes on the backdrop.
let outsidePanel: Element | null = null
shade.addEventListener('pointerdown', (event) => {
  outsidePanel = event.target === shade && event.button === 0 ? shade.firstElementChild : null
})
shade.addEventListener('pointercancel', () => {
  outsidePanel = null
})
shade.addEventListener('click', (event) => {
  const same = outsidePanel === shade.firstElementChild
  outsidePanel = null
  if (event.target !== shade || (!same && event.detail !== 0) || modal === 'handover') return
  if (shade.querySelector('.panel-head [data-do="close"]')) close()
})
function resume() {
  overlay(
    'resume',
    'Saved games',
    '<div class="stack">' +
      codes()
        .map((c) => {
          const [label, variant, number, ended] = readList((savePrefix + 'info-') + c)
          const kind = String(label || 'Game'),
            mode = String(variant || 'Saved'),
            round = Number(number) || 0
          return `<div class="row subtle"><div><h3>${escape(kind)} · ${escape(c)}</h3><small>${escape(mode)} · ${ended ? 'Finished' : round ? 'Round ' + round : 'Lobby'}</small></div><div class="row">${portable ? button('forget-' + c, 'Delete', 'compact') : ''}${button('resume-' + c, 'Open', 'compact gold')}</div></div>`
        })
        .join('') +
      (portable
        ? '<small>Games are saved in this app or browser on this device.</small></div>'
        : '<small>Rooms are saved on this server for seven days after their last use. Keep this browser to return to your seat.</small></div>'),
  )
}
function choose(i: number, taken: number[] = []) {
  const h = houses[i],
    skill = studies[h.tech]
  return `<div class="stack tight"><div class="choices">${houses.map((h, j) => `<button type="button" class="house ${taken.includes(j) ? 'taken' : ''} ${i === j ? 'chosen' : ''}" aria-label="${h.name}" title="${h.name}" aria-pressed="${i === j}" data-do="${taken.includes(j) ? 'inspect' : 'house'}-${j}">${shield(j)}${i === j ? icon('check') : ''}</button>`).join('')}</div>
    <div class="houseinfo"><h3>${h.name} <span class="muted">· ${skill[0]}</span></h3><small>${skill[3]}</small></div></div>`
}
function select(id: string, title: string, value: string, entries: Record<string, string>, disabled = false) {
  return `<label class="field">${title}<select id="${id}" ${disabled ? 'disabled' : ''}>${Object.entries(
    entries,
  )
    .map(([k, n]) => `<option value="${k}" ${value === k ? 'selected' : ''}>${n}</option>`)
    .join('')}</select></label>`
}
function mapHint(size: Settings['size'], count: number, equipped = false) {
  if (count < 2) return 'Map dimensions adjust as players join.'
  const side = 2 * atlasRadius(count, size, false, equipped) + 1
  return side + ' × ' + side + ' tiles for ' + count + ' players · ' + (side * side).toLocaleString('en') + ' tiles total'
}
function opening(s: Settings, disabled = false) {
  return `<div class="opening-row">
    ${select('era','Starting units',s.era || 'works',startingArmies,disabled)}
    <small id="era-guide">${eraInfo(s.era,true)}</small>
  </div>`
}
function planPicker(s: Settings, pref: Direction = 'A') {
  return `<div class="era-setup">${select('eraPreference', 'My era plan', pref, directions)}
    <small id="era-hint">${planHint(s, pref)}</small></div>`
}
function settings(s: Settings, solo: boolean, disabled = false, bots = true) {
  return `<div class="stack tight">${s.roster && !solo ? opening(s,disabled) : ''}<div class="row equal">${select('mode', 'Victory', s.mode, { beacon: 'Beacon race', conquest: 'Conquest', score: 'High score' }, disabled)}
  ${select('terrain', 'World', s.terrain, landscapes, disabled)}</div>
  <small>${modes[s.mode][1]}</small>
  <div class="row equal">${select('size', 'Map size', s.size, { small: 'Small', normal: 'Medium', large: 'Large', vast: 'Vast' }, disabled)}
  ${solo && screen !== 'local' ? select('opponents', 'Rivals', String(opponents), Object.fromEntries(Array.from({ length: roomCapacity - 1 }, (_, i) => [i + 1, i === 0 ? '1 bot' : (i + 1) + ' bots']))) : ''}
  ${bots ? select('difficulty', 'Bot level', s.difficulty, { easy: 'Easy', normal: 'Normal', hard: 'Hard' }, disabled) : ''}</div>
  ${!solo && bots ? select('rivals', 'Rival style', s.rivals ?? (s.roster ? 'mixed' : 'classic'), rivalOptions, disabled) : ''}
  ${solo ? '' : '<small id="map-size-guide" aria-live="polite">' + mapHint(s.size, room?.seats.length ?? 1, fullStart(s)) + '</small>'}
  <div class="row equal">${select('raids', 'Rogue raids', s.raids, { off: 'Off', on: 'Every 4 rounds' }, disabled)}${s.roster ?
    select('logistics','Supply lines',s.logistics?'on':'off',{off:'Off',on:'Automatic'},disabled) :
    select('era', 'Industry', s.era || 'classic', eras, disabled)}</div>
  ${s.roster ? '' : select('strongholds','Kingdom rules',s.strongholds?'on':'off',{on:'Strongholds',off:'Frontiers'},disabled)}
  <div id="field-choice"${s.strongholds && s.era && s.era !== 'classic' ? '' : ' hidden'}>${select('minefields','Minefields',s.minefields ? 'on' : 'off',{ off:'Off', on:'On · Stop enemy vehicles' },disabled)}</div>
  ${solo ? '' : select('pace', 'Turn limit', s.pace, paceLabels, disabled) + '<small>' + (s.pace === 'open' ? 'Take as long as you need.' : s.pace === 'quick' ? '30 seconds per turn for rounds 1–3, then 2 minutes. Expired turns pass automatically.' : 'Expired turns pass automatically. During play, a timer change needs unanimous approval and starts next round.') + ' Away players can be replaced after ' + (s.pace === 'daily' ? '24 hours.' : '1 minute.') + '</small>'}</div>`
}
function localEntry() {
  screen = 'local'
  const options = Object.fromEntries(houses.map((h, i) => [String(i), h.name]))
  const seats = Array.from(
    { length: 4 },
    (_, i) => `<div id="seat${i}" class="row equal" ${i > 1 ? 'hidden' : ''}>
     <label class="field">Player ${i + 1}<input id="name${i}" maxlength="18" autocomplete="off" placeholder="Captain ${i + 1}"></label>
     ${select('house' + i, 'House', String(i), options)}
  </div>`,
  ).join('')
  overlay(
    'entry',
    'Pass & play',
    `<form id="setup" class="stack">
    <p>Share one screen. Pass it to the next player between turns.</p>
    ${select('people', 'Players', '2', { 2: '2 players', 3: '3 players', 4: '4 players' })}
    ${seats}
    ${opening(setup)}${settings(setup, true, false, false)}
    <button class="btn gold" type="submit">${icon('castle')} Start game</button>
    </form>`,
  )
}
function passTo(r: View) {
  quietMap()
  fieldGroups.reset()
  strong.reset()
  board?.destroy()
  board = undefined
  app.innerHTML = ''
  util.innerHTML = ''
  document.body.className = ''
  chosen = destination = planning = -1
  const player = r.game!.players[r.you]
  overlay(
    'handover',
    'Pass the device',
    `<div class="stack center">
    <div>${shield(player.house, 58)}</div>
    <h2>${escape(player.name)}</h2>
    <p>${houses[player.house].name} · Round ${r.game!.round}</p>
    ${button('reveal', 'Show my map', 'gold')}${button('menu', 'Save and exit')}</div>`,
    false,
    false,
  )
}
function onlineEntry() {
  overlay(
    'online',
    'Play online',
    `<form id="connect" class="stack">
    <p>Use your group’s server to host or join a room. It opens separately and keeps its own saves.</p>
    <label class="field">Server or invite link<input type="url" id="server" required placeholder="https://…" autocomplete="off"></label>
    <small>Only open an address you trust. Local saves stay on this device.</small>
    <button class="btn gold" type="submit">Open server ${icon('next')}</button></form>`,
  )
}
function openServer() {
  try {
    const url = new URL((element('server') as HTMLInputElement).value)
    const loopback = url.protocol === 'http:' && ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)
    if (
      (url.protocol !== 'https:' && !loopback) ||
      url.username ||
      url.password ||
      url.pathname !== '/' ||
      url.search ||
      (url.hash && !/^#[A-Z2-9]{6}$/i.test(url.hash))
    )
      throw Error()
    window.open(url.href, '_blank', 'noopener,noreferrer')
  } catch {
    toast('Enter a secure game address or a link with a six-character room code.')
  }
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
  ${solo ? paths.control() : ''}
  ${join ? '' : opening(setup) + '<div id="choose">' + choose(house) + '</div>'}
  ${solo && setup.roster ? planPicker(setup, setup.eraPreference) : ''}
  ${solo ? rivalPicker(setup.rivals ?? (setup.roster ? 'mixed' : 'classic')) + settings(setup, true) : ''}
  ${solo ? '<footer class="rival-start">' : ''}<button class="btn gold" type="submit">${icon(solo ? 'helm' : join ? 'ship' : 'castle')} ${join ? 'Join room' : solo ? 'Start game' : 'Create room'}</button>${solo ? '</footer>' : paths.control()}
  ${kind === 'host' ? '<small class="center">Turns start at 2 minutes. Share the room link from the lobby. During play, everyone must agree to a new timer.</small>' : ''}
  </form>`,
  )
  if (!matchMedia('(pointer: coarse)').matches)
    document.getElementById(join && !code ? 'roomcode' : 'name')?.focus()
}
function filterRoster() {
  const input = document.querySelector<HTMLInputElement>('#roster-search')
  const query = input?.value.trim().toLowerCase() || ''
  let matches = 0
  for (const row of app.querySelectorAll<HTMLElement>('#members [data-player]')) {
    row.hidden = !row.dataset.player!.includes(query)
    if (!row.hidden) matches++
  }
  element('roster-empty').hidden = matches > 0
}
// Keep the lobby shell and its actions mounted when another player joins or
// readies up. Preserve the search, scroll position and settings across updates.
function lobby(r: View) {
  screen = 'lobby'
  const host = r.host === r.you, you = r.seats[r.you]
  const n = r.seats.length, open = roomCapacity - n
  const people = r.seats.filter((s) => !s.bot)
  const waiting = people.filter((s) => !s.ready).length
  const role = host ? 'host' : 'guest'
  const lobbyKey = r.code + '-' + role
  if (app.querySelector<HTMLElement>('.lobby')?.dataset.room !== lobbyKey) {
    app.innerHTML = `<div class="backdrop lobby" data-room="${lobbyKey}">
      <section class="panel wide" role="dialog" aria-label="Game lobby">
        <header class="panel-head"><div><small>Room code</small><div class="code">${r.code}</div></div>
        ${button('copy', icon('copy') + ' Invite', 'gold compact')}</header>
        <div class="panel-scroll"><div class="twocol">
          <div class="stack tight">
            <div class="row"><h3 id="seats-total"></h3><small id="seats-kind"></small></div>
            <input type="search" id="roster-search" placeholder="Find a player" aria-label="Find a player" autocomplete="off" hidden>
            <div id="members" role="list" aria-label="Players"></div>
            <small id="roster-empty" role="status" hidden>No players match this search.</small>
            ${host ? `<div class="row bot-actions">${button('bot',icon('plus') + ' Add bot','compact')}${button('fillbots','Fill bots','compact')}</div>` : button('takeover', 'Take over as host', 'compact')}
          </div>
          <div class="stack"><div id="lobby-choices"></div><div id="lobby-plan"></div><div id="room-options"></div>${feedbackLink('lobby')}${paths.control()}</div>
        </div></div>
        <footer><small id="readiness" aria-live="polite"></small>
          <div class="row lobby-actions">${button('leave', 'Leave', 'compact')}${button('transfer', 'Move seat', 'compact')}
          ${host ? button('start', 'Start match', 'gold', true) : button('ready', 'Ready up', 'gold')}</div>
        </footer>
      </section></div>`
  }
  element('seats-total').textContent = `Players · ${n}/${roomCapacity}`
  element('seats-kind').textContent = n > people.length ? `${people.length} human${people.length === 1 ? '' : 's'} · ${n - people.length} bots` : ''
  const search = element('roster-search') as HTMLInputElement
  search.hidden = n <= 6
  if (search.hidden) search.value = ''
  const members = element('members')
  while (members.childElementCount > n) members.lastElementChild!.remove()
  for (const s of r.seats) {
    let row = members.children[s.id] as HTMLElement | undefined
    if (!row) {
      row = document.createElement('div')
      row.className = 'row'
      row.setAttribute('role', 'listitem')
      members.append(row)
    }
    const label = s.bot ? 'Bot' : s.away ? 'Away' : s.id === r.host ? 'Host' : s.ready ? 'Ready' : 'Choosing'
    const fingerprint = JSON.stringify([s.name, s.house, label, s.id === r.you])
    if (row.dataset.key === fingerprint) continue
    row.dataset.key = fingerprint
    row.dataset.player = (s.name + ' ' + houses[s.house].name + ' ' + label).toLowerCase()
    row.innerHTML = `<div class="row left grow">${shield(s.house, 27)}<div class="playername"><h3>${escape(s.name)}${s.id === r.you ? ' (you)' : ''}</h3><small>${houses[s.house].name} · <span class="${!s.bot && s.ready ? 'is-ready' : ''}">${label}</span></small></div></div>${host && s.id !== r.you ? square('remove-' + s.id, 'Remove ' + escape(s.name), 'close') : ''}`
  }
  filterRoster()
  const state = element('readiness')
  state.textContent = !host
    ? !you.ready ? 'Pick a house, then choose Ready up.'
      : waiting ? 'You’re ready. Waiting for ' + waiting + ' more.' : 'You’re ready. The host starts the match.'
    : n < 2 ? 'Use Invite to share the link or add a bot.'
      : waiting ? `Waiting for ${waiting} player${waiting === 1 ? '' : 's'} to choose Ready up.`
      : 'Everyone is ready. Choose Start match.'
  if (host) {
    const fill = app.querySelector<HTMLButtonElement>('[data-do=fillbots]')!
    fill.textContent = open ? `Fill ${open} seat${open === 1 ? '' : 's'}` : 'Room full'
    fill.title = 'Fill all open seats with bots'
    fill.disabled = !open
    app.querySelector<HTMLButtonElement>('[data-do=bot]')!.disabled = !open
    app.querySelector<HTMLButtonElement>('[data-do=start]')!.disabled = n < 2 || waiting > 0
  } else {
    app.querySelector<HTMLButtonElement>('[data-do=takeover]')!.hidden = !r.seats[r.host].away
    const ready = app.querySelector<HTMLButtonElement>('[data-do=ready]')!
    ready.setAttribute('aria-pressed', String(you.ready))
    ready.textContent = you.ready ? 'Ready ✓' : 'Ready up'
    ready.className = 'btn ' + (you.ready ? 'green' : 'gold')
  }
  const taken = n < houses.length ? r.seats.filter((s) => s.id !== r.you).map((s) => s.house) : []
  const update = (id: string, key: unknown, html: () => string) => {
    const field = element(id), sig = JSON.stringify(key)
    if (field.dataset.key !== sig) {
      field.dataset.key = sig
      field.innerHTML = html()
    }
  }
  update('lobby-choices', [you.house, taken], () => choose(you.house, taken))
  update('lobby-plan', [r.settings.roster, r.settings.era, r.eraPreference], () => r.settings.roster ? planPicker(r.settings, r.eraPreference) : '')
  update('room-options', [r.settings, n > people.length], () => settings(r.settings, false, !host, n > people.length))
  element('map-size-guide').textContent = mapHint(r.settings.size, n, fullStart(r.settings))
}
function help() {
  overlay(
    'help',
    'How to play',
    `<div class="stack guide">${guide(room?.game?.settings ?? room?.settings,portable,room?.solo)}
  ${button('close', 'Got it', 'gold fill')}</div>`,
    true,
  )
}
function readSettings() {
  const s = { ...(room?.settings || setup), atlas: defaultAtlas }
  const pref = document.querySelector<HTMLSelectElement>('#eraPreference')?.value
  if (!room && screen === 'solo' && isDirection(pref)) s.eraPreference = pref
  else delete s.eraPreference
  const logistics = document.querySelector<HTMLSelectElement>('#logistics')
  if (logistics?.value === 'on') s.logistics = true
  else if (logistics) delete s.logistics
  const ruleSet = document.querySelector<HTMLSelectElement>('#strongholds')
  if (ruleSet) s.strongholds = ruleSet.value === 'on'
  for (const key of ['mode', 'size', 'difficulty', 'terrain', 'pace', 'raids', 'era', 'rivals'] as const) {
    const select = document.getElementById(key) as HTMLSelectElement | null
    if (select) Object.assign(s, { [key]: select.value })
  }
  const option = document.querySelector<HTMLSelectElement>('#minefields')
  if (option) {
    const enabled = s.strongholds && !!s.era && s.era !== 'classic'
    element('field-choice').hidden = !enabled
    if (enabled && option.value === 'on') s.minefields = true
    else delete s.minefields
  }
  return s
}
document.addEventListener('input', (e) => {
  const el = e.target as HTMLInputElement
  if (el.id === 'roster-search') return filterRoster()
  if (el.id === 'god-search') {
    const text = el.value.trim().toLowerCase().replace(/^#/, '')
    for (const row of shade.querySelectorAll<HTMLElement>('[data-search]'))
      row.hidden = !row.dataset.search!.includes(text)
    return
  }
  if (el.id === 'name') name = el.value
  if (el.id === 'roomcode') {
    el.value = el.value.toUpperCase().replace(/[^A-Z2-9]/g, '')
    code = el.value
  }
})
document.addEventListener('change', (e) => {
  if (e.target instanceof HTMLInputElement && e.target.hasAttribute('data-share-paths')) return
  if (e.target instanceof HTMLSelectElement && e.target.id === 'turn-tips' && modal === 'pause') {
    const mode = e.target.value
    if (mode === 'opening' || mode === 'always' || mode === 'off') {
      tipMode = mode
      try { preferences?.setItem('crown-turn-tips', mode) } catch { /* Still applies to this session. */ }
      details()
    }
    return
  }
  const el = e.target as HTMLSelectElement
  if (el.name === 'lineup' && el.form) {
    const lineup = lineupValue(el.form)
    element('rival-detail').innerHTML = rivalTip(lineup)
    if (el.form.id === 'setup') setup.rivals = lineup
    return
  }
  if (el.id === 'project-city') {
    resource(projectTile, Number(el.value))
    return
  }
  if (el.id === 'display-overview') {
    armyOverview = el.value === 'counts'
    board?.setOverview(armyOverview)
    preferences?.setItem('crown-army-overview', armyOverview ? 'counts' : 'units')
    return
  }
  if (el.id === 'quick-attack' && el instanceof HTMLInputElement) {
    chooseQuickAttack(el.checked)
    return
  }
  if (el.id === 'display-attack') {
    chooseQuickAttack(el.value === 'quick')
    return
  }
  if (el.id === 'display-confirm') {
    buttonOnly = el.value === 'button'
    preferences?.setItem('crown-move-confirm', el.value)
    if (fieldGroups.open) fieldGroups.confirmationChanged()
    else if (room?.game) details()
    return
  }
  if (el.id === 'display-scenes' || el.id === 'lab-scenes') {
    setScenes(el.value)
    return
  }
  if (el.id === 'display-chatter' && Object.hasOwn(chatterOptions, el.value)) {
    chatter = el.value as Chatter
    preferences?.setItem('crown-crew-chatter',chatter)
    board?.silence()
    const test = document.querySelector<HTMLButtonElement>('[data-do="chattertest"]')
    if (test) test.disabled = chatter === 'off'
    return
  }
  if (el.id === 'display-music' && Object.hasOwn(musicLevels,el.value)) {
    music = el.value as MusicLevel
    preferences?.setItem('crown-music',music)
    listening = true
    soundtrack.unlock()
    syncMusic()
    return
  }
  if (el.id === 'display-sound' && Object.hasOwn(mixes, el.value)) {
    mix = el.value as Mix
    preferences?.setItem('crown-unit-sound', mix)
    soundtrack.configure(sound, mix)
    const test = document.querySelector<HTMLButtonElement>('[data-do="soundtest"]')
    if (test) test.disabled = !sound || mix === 'off'
    return
  }
  if (el.id === 'display-rivals' && Object.hasOwn(tempoOptions, el.value)) {
    rivalTempo = el.value as Tempo
    preferences?.setItem('crown-rivals', rivalTempo)
    return
  }
  if (el.id === 'display-tempo' && Object.hasOwn(tempoOptions, el.value)) {
    tempo = el.value as Tempo
    preferences?.setItem('crown-tempo', tempo)
    return
  }
  if (el.id.startsWith('display-')) {
    const key = el.id.slice(8) as keyof Style
    if (mapOptions[key] && Object.hasOwn(mapOptions[key], el.value)) {
      Object.assign(style, { [key]: el.value })
      preferences?.setItem('crown-map', JSON.stringify(style))
      board?.refreshStyle(key === 'colors')
      if (room?.game)
        element('palette-example').innerHTML = room.game.players
          .slice(0, 8)
          .map((q) => houseBadge(room!.game!, q.id))
          .join('')
      if (room?.settings.sandbox?.watch) showSelection()
      else if (room?.game) {
        hud(true)
      }
    }
    return
  }
  if (el.tagName !== 'SELECT' || el.closest('#laboratory') || el.id === 'god-target') return
  if (portable && el.id === 'people') {
    for (let i = 2; i <= 3; i++) element('seat' + i).hidden = i >= Number(el.value)
    return
  }
  if (room) {
    if (!room.game && el.id === 'eraPreference' && isDirection(el.value)) {
      void send({ op: 'eraPreference', pref: el.value }).then(() => {
        // A concurrent lobby change can reject the order. Reconcile the
        // select even when the last authoritative preference is unchanged.
        const picker = document.querySelector<HTMLSelectElement>('#lobby-plan #eraPreference')
        if (room && picker) picker.value = room.eraPreference ?? 'A'
      })
      return
    }
    // Match dialogs handle their own selects. Looking at a proposed timer
    // must not submit lobby settings or block the following Start vote tap.
    if (!room.game && el.closest('#room-options')) void send({ op: 'configure', settings: readSettings() })
  } else {
    setup = readSettings()
    const hint = document.getElementById('era-hint')
    if (hint) hint.textContent = planHint(setup, setup.eraPreference ?? 'A')
    if (el.id === 'era') element('era-guide').textContent = eraInfo(setup.era,true)
    if (el.id === 'opponents') opponents = Number(el.value)
    if (el.id === 'mode') el.closest('.row')!.nextElementSibling!.textContent = modes[setup.mode][1]
  }
})
document.addEventListener('submit', (e) => {
  e.preventDefault()
  if (portable && (e.target as HTMLElement).id === 'connect') {
    openServer()
    return
  }
  if ((e.target as HTMLElement).id === 'frontier-form') {
    const guest = (element('guestName') as HTMLInputElement).value.trim()
    if (!guest) return toast('Enter the new player’s name.')
    const picker = document.getElementById('botSeat') as HTMLSelectElement | null
    const botSeat = picker ? Number(picker.value) : undefined
    if (busy || !room || room.expansion) return
    if (botSeat === undefined ? !canExpand(room) : !guestBots(room).some(s => s.id === botSeat)) {
      standings()
      return toast('That invitation is no longer available.')
    }
    void send({ op: 'proposeExpansion', name: guest, botSeat })
    return
  }
  if ((e.target as HTMLElement).id !== 'setup') return
  if (portable && screen === 'local') {
    const value = (key: string) => (element(key) as HTMLInputElement).value
    const local = Array.from({ length: Number(value('people')) }, (_, i) => ({
      name: value('name' + i).trim() || 'Captain ' + (i + 1),
      house: Number(value('house' + i)),
    }))
    void send({
      op: 'create',
      local,
      name: local[0].name,
      house: local[0].house,
      settings: { ...setup, pace: 'open' },
      solo: false,
      opponents: 0,
    })
    return
  }
  if (screen === 'solo') setup.rivals = lineupValue(e.target as HTMLFormElement)
  const who = name.trim() || (screen === 'solo' ? 'Captain' : '')
  if (!who) {
    toast('Enter your name.')
    return
  }
  preferences?.setItem('th-name', who)
  preferences?.setItem('th-house', String(house))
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
      settings: { ...setup, rivals: screen === 'solo' ? setup.rivals : setup.roster ? 'mixed' : undefined, pace: screen === 'solo' ? 'open' : 'live' },
      solo: screen === 'solo',
      opponents,
    })
})
function schedule() {
  clearTimeout(interval)
  if (!room) return
  const g = room.game
  if (portable) {
    if (document.hidden || !room.solo || !g || g.winner !== null || !g.players[g.active].bot || modal) return
    if (g.settings.sandbox?.watch) {
      if (paused) return
      const paced = speed === 1,
        small = g.players.length <= 8
      const count = speed === 5 && small ? 1 : speed
      const delay = paced ? beatDelay(room.beat, tempo) : speed === 65 ? (small ? 95 : 4) : small ? 740 : 340
      interval = window.setTimeout(() => void advance(count, paced), delay)
    } else {
      const count = skipToPlayer ? 65 : rivalGroup(g.players.length)
      // Start an explicit Skip immediately. If this is the tail of a
      // previous poll, give it one task boundary to release the turn.
      if (skipToPlayer && !ticking && !busy) {
        void advance(count)
        return
      }
      const delay = skipToPlayer ? 0 : rivalDelay(room.beat, g.players.length, rivalTempo)
      interval = window.setTimeout(() => void advance(count, !skipToPlayer), delay)
    }
    return
  }
  if (room.solo && (g?.winner !== null || (g.active === room.you && !g.players[room.you].out)) && !offline)
    return
  if (room.waitingForExpansion) {
    interval = window.setTimeout(() => void send({ op: 'poll' }), document.hidden ? 6000 : offline ? 2600 : 1500)
    return
  }
  if (!room.solo && subscribe(room)) return
  interval = window.setTimeout(
    () => void send({ op: 'poll' }),
    document.hidden ? 6000 : offline ? 2600 : room.sync ? 24 : g?.players[g.active].bot ? 700 : 1250,
  )
}
async function connect(c: string) {
  code = c
  if (portable || getKey(c)) {
    await send({ op: 'poll' }, c)
    return
  }
  entry('join')
}
// A second explicit order can wait for its prerequisite. Never replay the
// original request or reinterpret a screen coordinate after a network trip.
type InFlight = {
  order: Order
  next?: Order
  tap?: { at: number; pointerType?: string; planning: number; selected: number }
}
let inFlight: InFlight | undefined
let pressed: HTMLButtonElement | undefined
let refreshAfterCommand = false
function followUp(order: Order) {
  const first = inFlight?.order
  if (order.op === 'poll' || !inFlight || !first) return
  if ((first.op === 'play' && first.action.type === 'approvePlan') ||
      (order.op === 'play' && order.action.type === 'approvePlan'))
    return toast('Wait for the current order to finish.')
  if (JSON.stringify(order) === JSON.stringify(first) || JSON.stringify(order) === JSON.stringify(inFlight.next)) return
  // Indexed edits must be based on the queue the player actually saw.
  // A dispatch also needs a fresh preview after another action.
  if (first.op === 'play' && order.op === 'play' &&
      (['queue','groupOrder','division','reinforce','dispatchGroup','releaseGroup','priority'].includes(order.action.type) ||
        (first.action.type === 'queue' && order.action.type === 'enqueue'))) {
    toast('Wait for the current order to finish.')
    return
  }
  if (first.op === 'play' && order.op === 'play' && !inFlight.next &&
      !['end', 'resign'].includes(first.action.type) && order.action.type !== 'resign' &&
      room?.game && room.game.active === room.you && room.game.winner === null) {
    inFlight.next = order
    inFlight.tap = undefined
    if (order.action.type === 'end') toast('Ending turn after this action…')
    return
  }
  if (first.op === 'configure' && order.op === 'configure') {
    inFlight.next = order
    return
  }
  toast('Still saving your last action. Try again when it finishes.')
}
async function send(order: Order, c = room?.code || '', immediate = false) {
  const poll = order.op === 'poll',
    restoring = poll && !room
  if (busy) return followUp(order)
  if (!portable && order.op === 'play' && offline) {
    toast('Reconnecting. Check the board before trying again.')
    if (navigator.onLine) void send({ op: 'poll' }, c, true)
    return
  }
  clearTimeout(interval)
  pending?.abort()
  const ac = new AbortController()
  pending = ac
  busy = !poll || restoring
  const before = room, panelAtStart = shade.firstElementChild, tileAtStart = chosen
  const flight: InFlight = { order }
  let committed = false
  if (busy) inFlight = flight
  const action = !portable && order.op === 'play' ? order.action : undefined
  const clearStatus = action && showPending(action, pressed)
  const finishTravel = action?.type === 'move' ? board?.anticipateMove(action.id, action.at) : undefined
  try {
    const sync = poll && c === room?.code && !offline ? room.sync : undefined
    const started = performance.now()
    const reply = await request(
      {
        ...order,
        key: getKey(c),
        code: c,
        rev: room?.rev,
        ...(sync ? { sync, wait: !immediate && !document.hidden } : {}),
      },
      ac.signal,
      before,
      !portable && stream?.readyState === 1,
    )
    if (action && !ac.signal.aborted && reply._tag === 'Right')
      timings.replies.add(performance.now() - started)
    const held = gesture()
    if (held) await held
    if (ac.signal.aborted) return
    if (reply._tag === 'Left') {
      const err = reply.left
      if (poll && !err.network && /no longer|not found|Rejoin/.test(err.message)) {
        if (room?.waitingForExpansion || /invitation is no longer/i.test(err.message)) {
          forget(c)
          menu()
          overlay('expired', 'Invitation closed', '<div class="stack"><p>The vote ended or the invitation was cancelled. Ask the host for a new private link.</p>' + button('close', 'Main menu', 'gold') + '</div>')
          return
        }
        forget(c)
        menu()
        code = c
        if (!portable) entry('join')
        toast(err.message)
        return
      }
      if (order.op === 'joinExpansion' && !err.network) {
        overlay('expired', 'Guest invitation', '<div class="stack"><p>' + escape(err.message) + '</p>' + button('close', 'Main menu', 'gold') + '</div>')
      } else if (order.op === 'join' && /already started/.test(err.message)) {
        overlay('started', 'Match in progress', `<div class="stack">
          <p><strong>Joining as a new player?</strong> Ask the host for a private link from <strong>Players → Invite guest</strong> to take over a bot. Smaller maps may also offer <strong>Invite player</strong> to expand to Vast.</p>
          <small>If the vote has started, the host can choose Replace private link. If there’s no invite option, join the next game in the lobby.</small>
          <p>If a bot took your place, ask the host to open <strong>Players → Invite back</strong> and send you a private return link.</p>
          <p>Already playing on another device? Open the game menu there and choose <strong>Move to another device</strong>. Open the private link here to keep your seat.</p>
          ${button('join', 'Try another room', 'gold')}${button('menu', 'Main menu', 'compact')}</div>`)
      } else if (order.op === 'claim' && /expired/.test(err.message)) {
        overlay('expired', 'Seat link expired', `<div class="stack">
          <p>This link was used or expired. For a bot-held seat, ask the host for a new Invite back link. To move devices, make a new link on your original device.</p>
          ${button('menu', 'Main menu', 'gold')}</div>`)
      } else if (!poll || !offline) toast(err.message)
      if (!portable && (err.network || poll) && room) {
        offline = true
        document.body.classList.add('offline')
        // A failed POST might already have committed. Refresh before allowing
        // the next command and never replay a purchase or a move automatically.
        if (!poll && err.network) refreshAfterCommand = true
      }
      if (room && !poll && !err.network) window.setTimeout(() => void send({ op: 'poll' }), 50)
      return
    }
    offline = false
    document.body.classList.remove('offline')
    const result = reply.right
    if (!('unchanged' in result)) {
      const navigated = panelAtStart !== shade.firstElementChild || tileAtStart !== chosen
      // A late acknowledgement must not reopen a dismissed panel or close
      // another city, research sheet or planner the user has since opened.
      accept(result, order.op === 'play' && (navigated || turnPlan.sending) ? { op: 'poll' } : order, c, !navigated)
      committed = 'room' in result && !result.expired && result.room.rev > (before?.rev ?? 0)
    }
  } catch (e) {
    if (!ac.signal.aborted) {
      console.error(e)
      toast('Could not update the game. Reload to reconnect.')
    }
  } finally {
    finishTravel?.()
    clearStatus?.()
    if (!ac.signal.aborted) {
      busy = false
      inFlight = undefined
      flushNotices()
      const sameState = committed && room && before && room.code === c && room.you === before.you &&
        room.rev >= before.rev + 1 && room.game?.turn === before.game?.turn &&
        (!room.game || (room.game.active === room.you && room.game.winner === null))
      if (refreshAfterCommand && room && !document.hidden) {
        refreshAfterCommand = false
        if (flight.next) toast('Connection changed. Check the board before your next action.')
        void send({ op: 'poll' }, room.code, true)
      } else if (sameState && flight.next) void send(flight.next, c)
      else {
        if (committed && !sameState && flight.next) toast('The turn changed. Your next action was cancelled.')
        if (sameState && flight.tap && !modal && !document.hidden &&
            flight.tap.planning === planning && flight.tap.selected === tileAtStart) {
          // Selecting a destination again while its move is pending is a repeat.
          // Only a distinct tile gets a new preview on the acknowledged board.
          const repeated = order.op === 'play' && order.action.type === 'move' && order.action.at === flight.tap.at
          if (!repeated) {
            destination = -1
            pick(flight.tap.at, flight.tap.pointerType)
          }
        }
        schedule()
      }
    }
  }
  return committed
}
function accept(result: Reply, order: Order, c: string, allowLinkPanel = true) {
  if ('left' in result) {
    forget(c)
    menu()
    return
  }
  const r = result.room,
    old = room
  // An in-flight visibility refresh can finish after a newer live update.
  // Presence-only changes share a revision, so use server time to break ties.
  if (
    order.op === 'poll' &&
    old?.code === r.code &&
    (r.rev < old.rev || (r.rev === old.rev && r.serverTime < old.serverTime))
  )
    return
  clockDelta = r.serverTime - Date.now()
  const expansionToken = order.op === 'proposeExpansion' || order.op === 'renewExpansion' ? result.transfer : undefined
  if (result.transfer && !expansionToken) {
    // A private-link reply belongs to the panel that requested it. Dismissing
    // that panel or opening another one must not reveal the late link there.
    if (!allowLinkPanel) return
    const link = location.origin + location.pathname + '#' + r.code + '.' + result.transfer
    if (order.op === 'inviteBack') {
      const player = escape(r.seats[order.id].name)
      overlay('transfer', 'Invite back', `<div class="stack"><p>Send this link privately to <strong>${player}</strong>. They’ll take over from the bot with their current cities and units.</p>
        <input id="transferUrl" readonly aria-label="Private return link" value="${escape(link)}.return">
        <small>Anyone with this link can take this seat. It works once and expires in 10 minutes. A new link cancels this one.</small>
        ${button('copyTransfer', 'Copy private link', 'gold')}</div>`)
      return
    }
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
    !old || old.code !== r.code || r.rev !== old.rev || r.seats.some((s, i) => s.away !== old.seats[i]?.away)
  matchLooks(r.trialOriginal ?? r.supplyOriginal ?? r.code)
  if (!old || old.code!==r.code || old.game?.turn!==r.game?.turn) paths.boundary()
  room = r
  if (!r.game || r.waitingForExpansion) soundtrack.music('off')
  if (!update) {
    if (expansionToken) showExpansionLink(r, expansionToken)
    return
  }
  const expanded = !!old?.game && !!r.game && old.code === r.code && old.game.radius !== r.game.radius
  if (expanded) {
    // Cell IDs are assigned in isometric draw order. Clear selection, cached
    // targets and touches before a new radius can reinterpret any of them.
    close()
    chosen = planning = destination = projectTile = projectCity = -1
    board?.destroy()
    board = undefined
  }
  const priorPreview = turnPlan.preview
  turnPlan.receive(r, old)
  if (priorPreview && !turnPlan.preview) {
    fieldGroups.reset()
    strong.reset()
    close()
    chosen = destination = planning = -1
  }
  if (!turnPlan.size) reviewed = []
  const [lastAccess, lastTurn, lastRev] = readList((savePrefix + 'last-') + r.code).map((n) => Number(n) || 0)
  remember(r, result.key || getKey(c))
  if (location.hash !== '#' + r.code) history.replaceState(null, '', '#' + r.code)
  if (!old || old.code !== r.code || !!old.game !== !!r.game || order.op === 'rematch') close()
  if (
    r.local &&
    !r.solo &&
    r.game?.winner === null &&
    (!old || old.game?.turn !== r.game.turn || order.op === 'rematch' || (portable && modal === 'handover'))
  ) {
    passTo(r)
    return
  }
  if (r.waitingForExpansion && r.expansion) {
    waitingRoom(r)
    return
  }
  if (!r.game) {
    board?.destroy()
    board = undefined
    document.body.className = ''
    lobby(r)
  } else {
    renderMatch(turnPlan.preview ?? r, expanded ? undefined : priorPreview ?? old,
      result.expired || expanded ? { op: 'poll' } : order)
    const taken = old?.code === r.code ? old.expansion?.botSeat : undefined
    if (taken !== undefined && old?.expansion?.id !== r.expansion?.id &&
        r.seats[taken] && !r.seats[taken].bot && r.seats[taken].name === old?.expansion?.name) {
      if (modal === 'expansionLink') close()
      if (r.you === taken) {
        const home = cities(r.game, r.you)[0]
        if (home) { selectTile(home.id, true); board?.flyTo(home.id) }
      }
      toast(r.seats[taken].name + ' took over House ' + numberOf(taken) + '.')
    } else if (expanded || (old?.waitingForExpansion && taken === undefined)) {
      const guest = r.game.players.at(-1)!
      if (r.you === guest.id) {
        const home = cities(r.game, r.you)[0]
        if (home) { selectTile(home.id, true); board?.flyTo(home.id) }
      }
      toast('Vast · ' + guest.name + ' joined · ' + r.seats.length + ' players')
    } else if (old?.game && old.code === r.code && old.host !== r.host && r.game.winner === null) {
      if (modal === 'transfer' && old.host === r.you) close()
      toast(r.host === r.you ? 'You’re now the host. Manage the room in Players.' : r.seats[r.host].name + ' is now the host.')
    } else if (expansionToken) showExpansionLink(r, expansionToken)
    else if (r.expansion?.id !== old?.expansion?.id && r.expansion && r.expansion.voters.includes(r.you) &&
             !r.expansion.yes.includes(r.you) && modal !== 'standings')
      toast('Open Players to vote on inviting ' + r.expansion.name + (r.expansion.botSeat !== undefined
        ? ' to take over House ' + numberOf(r.expansion.botSeat) + '.' : ' and expanding to Vast.'))
    else if (old?.expansion && !r.expansion && r.game.winner === null) {
      if (modal === 'expansionLink') close()
      toast('Guest invite closed. The map stays the same.')
    } else if (r.expansion?.joined && !old?.expansion?.joined && r.host === r.you) {
      if (modal === 'expansionLink') standings()
      toast(r.expansion.name + ' checked in. Follow the vote in Players.')
    }
    if (order.op === 'proposePace' && modal === 'timerVote') standings()
    if (r.paceVote && r.paceVote.id !== old?.paceVote?.id && r.paceVote.voters.includes(r.you) &&
        !r.paceVote.yes.includes(r.you) && modal !== 'standings')
      toast('Timer vote · Open Players to vote on ' + paceLabels[r.paceVote.pace] + '.')
    if (old?.paceVote && !r.paceVote && r.game.winner === null) {
      if (r.settings.pace !== old.settings.pace) toast('New turn limit · ' + paceLabels[r.settings.pace])
      else toast('Timer vote closed. The current time limit stays.')
    }
    if (order.op === 'adoptBalance') {
      close()
      toast('Artillery changes start in round ' + r.game.artilleryFrom + '.')
    }
    if (order.op === 'tune') {
      close()
      toast('Event settings saved. New odds start next round.')
    }
    if (r.settings.sandbox && old?.code === r.code && old.game && order.op !== 'rematch')
      considerScene(r.game, old, order)
    if (
      !portable &&
      !old &&
      r.game.winner === null &&
      lastAccess &&
      Date.now() - lastAccess > 120000 &&
      lastRev < r.rev &&
      lastTurn <= r.game.turn
    )
      historyPanel(lastTurn)
    if (result.expired && !expanded && !old?.waitingForExpansion) {
      close()
      toast('Time ran out. The turn passed.')
    }
  }
}
type Notice = Extract<Reply, { room: View }>
let stream: WebSocket | undefined,
  quiet = 0,
  backoff = 0,
  failures = 0,
  latest: Notice | undefined
function disconnect() {
  const prior = stream
  stream = undefined
  latest = undefined
  clearTimeout(quiet)
  prior?.close()
}
function flushNotices() {
  if (busy || gesture()) return
  const buffered = latest
  latest = undefined
  if (buffered) notification(buffered)
}
function notification(result: Notice) {
  if (!room || result.room.code !== room.code || result.room.rev < room.rev) return
  if (busy || gesture()) {
    if (!latest || latest.room.rev <= result.room.rev) latest = result
    return
  }
  if (result.room.sync === room.sync) return
  accept(result, { op: 'poll' }, room.code)
}
function subscribe(r: View) {
  if (!r.sync || !window.WebSocket || document.hidden || Date.now() < backoff || offline) return false
  if (stream) return true
  try {
    const url = new URL('/updates', location.href)
    url.protocol = location.protocol === 'https:' ? 'wss:' : 'ws:'
    let previous: View | undefined
    const ws = (stream = new WebSocket(url))
    const opened = Date.now()
    const fallback = () => {
      if (stream !== ws) return
      disconnect()
      timings.reconnects++
      backoff = Date.now() + Math.min(30000, 2000 * 2 ** Math.min(failures++, 4))
      // Ask right away. A changed board is returned immediately. If the
      // board is current, leave the read open so a move made during
      // a failed socket retry does not have to wait another round trip.
      if (room && !busy) void send({ op: 'poll' }, room.code)
    }
    quiet = window.setTimeout(fallback, 4000)
    ws.onopen = () => {
      if (stream === ws) ws.send(JSON.stringify({ code: r.code, key: getKey(r.code), sync: r.sync, compact: 1, unitRules: 1 }))
    }
    ws.onclose = fallback
    ws.onmessage = (event) => {
      if (stream !== ws) return
      clearTimeout(quiet)
      // Healthy streams emit a message at least every 5.1 s. Allow 2.4 s
      // for jitter, then start a fallback read if a socket went silent.
      quiet = window.setTimeout(fallback, 7500)
      if (Date.now() - opened > 10000) failures = 0
      try {
        const data = JSON.parse(event.data)
        if (data.room) {
          previous = unpack(previous, data)
          if (data.ack && data.compact === 1 && !data.expired) confirmPlay(data.ack, previous, data.from)
          notification({ room: previous, expired: data.expired })
        }
      } catch {
        fallback()
      }
    }
    return true
  } catch {
    backoff = Date.now() + 30000
    return false
  }
}
async function invite() {
  const url = location.origin + location.pathname + '#' + room!.code
  try {
    await navigator.clipboard.writeText(url)
    const control = app.querySelector<HTMLButtonElement>('[data-do=copy]')
    if (control && !control.dataset.copied) {
      const original = control.innerHTML
      control.dataset.copied = 'true'
      control.textContent = 'Copied ✓'
      window.setTimeout(() => {
        control.innerHTML = original
        delete control.dataset.copied
      }, 2200)
    }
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
// Never leave a pass-and-play map on a background tab. Advancing a
// different tab changes the local save's revision and conceals this one too.
function guardPass(refresh: boolean) {
  if (!room?.local || room.solo || room.game?.winner !== null) return false
  if (modal !== 'handover') passTo(room)
  if (refresh && !document.hidden && !busy) void send({ op: 'poll' })
  return true
}
if (portable && preferences) {
  // The board is authoritative. Restore missing labels even when the menu
  // metadata was interrupted, without blocking first paint or opening a room.
  const known = new Set(codes().filter((c) => readList((savePrefix + 'info-') + c).length === 4))
  void import('./local.ts')
    .then((m) => m.unlistedGames(known))
    .then((found) => {
      const current = codes()
      const merged = new Set(current)
      for (const item of found) {
        if (!modes[item.mode]) continue
        const c = item.code
        if (!getKey(c)) preferences.setItem((savePrefix + 'seat-') + c, 'device')
        if (readList((savePrefix + 'info-') + c).length !== 4)
          preferences.setItem(
            (savePrefix + 'info-') + c,
            JSON.stringify([item.trial ? trialName(item.trial) : item.solo ? 'Solo' : 'Pass & play', modes[item.mode][0], item.round, item.ended]),
          )
        merged.add(c)
      }
      if (!found.length && merged.size === current.length) return
      saveMenu([...merged])
      if (room || busy || screen !== 'home') return
      if (merged.size && !app.querySelector('[data-do=resume]')) {
        app
          .querySelector('.menuitems')
          ?.insertAdjacentHTML(
            'beforeend',
            '<button class="resume-link" data-do="resume">' + icon('play') + ' Resume game</button>',
          )
      }
      if (modal === 'resume' || (archive && !modal && merged.size)) resume()
    })
    .catch(() => {
      // The menu still works if storage is unavailable. Starting or opening a
      // game shows the existing storage help without discarding prior records.
    })
}
if (portable) {
  window.addEventListener('pagehide', () => guardPass(false))
  window.addEventListener('pageshow', (e) => {
    if (e.persisted) guardPass(true)
  })
  window.addEventListener('storage', (e) => {
    if (!room?.local) return
    if (!e.key || (e.key === (savePrefix + 'seat-') + room.code && e.newValue === null)) {
      menu()
      toast('This save was removed in another window.')
      return
    }
    if (e.key !== (savePrefix + 'last-') + room.code) return
    const saved = Number(readList(e.key)[2])
    if (saved > room.rev) guardPass(true)
  })
}
function resumeNetwork() {
  if (portable || !room || document.hidden) return
  backoff = failures = 0
  if (busy) refreshAfterCommand = true
  else {
    refreshAfterCommand = false
    void send({ op: 'poll' }, room.code, true)
  }
}
if (!portable) {
  window.addEventListener('offline', () => {
    if (!room) return
    offline = true
    document.body.classList.add('offline')
    disconnect()
    if (!busy) schedule()
  })
  window.addEventListener('online', resumeNetwork)
  window.addEventListener('pageshow', e => { if (e.persisted) resumeNetwork() })
}
window.addEventListener('pagehide', () => soundtrack.hush())
let backgrounded = false
document.addEventListener('visibilitychange', () => {
  if (document.hidden) soundtrack.hush()
  if (portable) {
    if (!guardPass(!document.hidden) && !busy) schedule()
    return
  }
  if (document.hidden) {
    backgrounded = true
    disconnect()
    if (!busy) schedule()
  } else if (backgrounded || offline) {
    backgrounded = false
    resumeNetwork()
  } else if (room && !busy) void send({ op: 'poll' })
})
document.addEventListener('fullscreenchange', () => {
  if (!room?.game) utilities()
  else if (modal === 'pause') pause()
})
window.addEventListener('hashchange', () => {
  const hash = location.hash.slice(1)
  if (hash !== room?.code) route(hash)
})

const turnPlan = new TurnPlan()
const unitNav = new UnitNavigation({
  select: at => { selectTile(at,true,true,true); board?.preview(at) },
  focus: () => board?.focusSelection(),
  preview: at => {
    board?.preview(at)
    board?.focus(at < 0 ? chosen : at, at < 0)
    details()
  },
  redraw: details, play, toast, tile: c => escape(tileName(c)),
})
function useUnitKey(key: string) {
  if (!room?.game || modal || screen !== 'match' || room.settings.sandbox?.watch ||
      fieldGroups.open || strong.mapping || turnPlan.preview || planning >= 0 || destination >= 0) return false
  const {g,p,u,turn,me} = current()
  if (g.winner !== null || me.out || !turn) return false
  if (busy || turnPlan.sending) return true
  return unitNav.handle(key,g,p,u,turn)
}
const strong = new StrongUI({
  state: () => ({...current(), draft: !!turnPlan.preview}),
  board: () => board!, modal: () => modal,
  play: action => { void play(action) },
  overlay, close, toast, details,
  select: (at,focus) => selectTile(at,!!focus,!!focus),
  city: at => { close(); selectTile(at,true); manage() },
  plan: at => { close(); selectTile(at,false,false); plan() },
})
const fieldGroups = new GroupUI({
  confirmRoute: () => buttonOnly,
  restore: at => selectTile(at, false, false),
  state: () => current(), board: () => board,
  ready: () => !!room?.game && screen==='match' && !busy && !turnPlan.preview && !turnPlan.sending && !strong.mapping && planning<0,
  clear: () => { strong.reset(); selectTile(-1,false,false) },
  modal: () => modal, overlay, close, details, toast,
  play: action => { void play(action) },
})
function versionLabel(strongholds: boolean) {
  const label = document.getElementById('game-version')
  if (!label || !label.firstChild) return
  const rules = strongholds ? 'Strongholds' : 'Frontiers'
  label.firstChild.textContent = rules + ' '
  label.setAttribute('aria-label',rules + ' rules, game version ' + label.querySelector('strong')?.textContent)
}
let reviewed: PlannedOrder[] = []

function play(action: Action) {
  if (turnPlan.sending) return
  if (!turnPlan.preview) return send({ op: 'play', action })
  const prior = turnPlan.preview
  const problem = turnPlan.add(room!, action)
  if (problem) return toast(problem)
  renderMatch(turnPlan.preview!, prior, { op: 'play', action })
  toast('Planned · ' + turnPlan.size + (turnPlan.size === 1 ? ' order' : ' orders') + ' · No gold spent')
}
function switchPlan(enter: boolean) {
  if (!mayPlan(room) || turnPlan.sending) return
  if (enter && room.game.active === room.you) return
  const before = turnPlan.preview ?? room
  fieldGroups.reset()
  strong.reset()
  close()
  destination = planning = -1
  turnPlan.show(room, enter)
  renderMatch(turnPlan.preview ?? room, before, { op: 'poll' })
  if (enter) toast('Private preview · Review orders on your turn to play them.')
}
function reviewOrders() {
  if (!mayPlan(room)) return
  const live = room, active = live.game.active === live.you
  const sending = turnPlan.sending
  reviewed = turnPlan.review(live)
  const valid = reviewed.filter(row => !row.problem)
  const cost = valid.reduce((n, row) => n + row.cost, 0)
  const rows = reviewed.map((row, i) => `<li class="subtle row plan-order">
    <div class="grow"><strong>${i + 1}. ${escape(row.label)}</strong>
      ${row.problem ? '<small class="plan-skip">Skip · ' + escape(row.problem) + '</small>' : ''}
    </div>${row.cost ? gold(row.cost) : ''}
    ${button('removeOrder-' + i, icon('close'), 'compact remove-order', sending, 'Remove order ' + (i + 1))}
    </li>`).join('')
  const hint = active
    ? 'Only valid orders will play, in this order. You can keep playing afterward.'
    : 'This is a private estimate. On your turn, review the map and costs before you apply anything.'
  overlay('orders', 'Your orders', `<div class="stack tight order-list">
    <p>${sending ? 'Applying your orders. Closing this panel stops the remaining orders.' : hint}</p>
    ${rows ? '<ol class="stack tight">' + rows + '</ol>' : '<p>Plan a move, research a skill or develop a city on the preview map.</p>'}
    ${reviewed.length ? '<div class="row"><strong>' + valid.length + ' ready' + (reviewed.length !== valid.length ? ' · ' + (reviewed.length - valid.length) + ' skipped' : '') + '</strong><span>' + (active ? 'Cost' : 'Est. cost') + ' ' + gold(cost) + '</span></div>' : ''}
    ${active ? button('applyOrders', sending ? 'Applying…' : 'Apply ' + valid.length + (valid.length === 1 ? ' order' : ' orders'), 'gold', sending || !valid.length)
      : button('planAhead', turnPlan.preview ? 'Continue planning' : 'Plan ahead', 'gold')}
    <div class="row equal">
      ${button('liveMap', sending ? 'Stop after this' : 'Back to live map', 'compact')}
      ${reviewed.length ? button('clearOrders', 'Clear all', 'compact', sending) : ''}
    </div>
    <small>Drafts stay in this tab until your turn ends. Reloading or leaving clears them.</small>
    </div>`)
}
function removeOrder(index?: number) {
  if (modal !== 'orders' || turnPlan.sending || !mayPlan(room)) return
  const before = turnPlan.preview
  turnPlan.remove(room, index)
  if (before) {
    planning = destination = chosen = -1
    renderMatch(turnPlan.preview!, before, { op: 'poll' })
  } else {
    hud()
    if (!turnPlan.size) close()
    else reviewOrders()
  }
}
async function applyOrders() {
  if (modal !== 'orders' || busy || offline || document.hidden) {
    if (offline) toast('Reconnect before applying orders.')
    return
  }
  const result = await turnPlan.commit(
    () => modal === 'orders' && !document.hidden && !offline ? room : undefined, reviewed,
    async action => !!await send({ op: 'play', action }),
    () => { hud(); reviewOrders() },
  )
  if (!result || modal !== 'orders' || !mayPlan(room)) return
  hud()
  if (!turnPlan.size) close()
  else reviewOrders()
  toast(result.stopped ? 'Orders paused. Check the live map before trying again.' :
    result.applied + (result.applied === 1 ? ' order' : ' orders') + ' applied' +
    (result.skipped ? ' · ' + result.skipped + ' skipped' : ' · Still your turn'))
}

const gold = (n: number) => `<span class="money">${icon('coin')}${n}</span>`
function current(r = turnPlan.preview ?? room!) {
  const g = r.game!,
    p = r.you,
    me = g.players[p],
    c = g.cells[chosen],
    u = on(g, chosen),
    turn = g.active === p && g.winner === null
  return { r, g, p, me, c, u, turn }
}
let paused = false,
  speed = 5,
  follow = -1,
  subject = -1,
  ticking = false
function newSandbox() {
  if (!preferences) {
    storageHelp()
    return
  }
  let config = sandboxDefaults()
  // Fill new controls for a new world only. Earlier saves keep their original event rates.
  const forSetup = (s: Settings) => {
    const w = s.sandbox!,
      on = [w.fortune, w.storm, w.festival, w.cache, w.growth].some((n) => n > 0)
    return normalizeWorld({ ...(on ? initialWorld : {}), ...w })
  }
  try {
    const prior = JSON.parse(preferences.getItem('th-lab') || 'null') as Settings | null
    if (prior?.sandbox) config = { ...config, ...prior, sandbox: forSetup(prior) }
  } catch {
    /* Use the fresh defaults for a damaged preference. */
  }
  if (room?.settings.sandbox) config = { ...room.settings, sandbox: forSetup(room.settings) }
  overlay('sandbox', 'Sandbox', sandboxForm(config, house, portable), true)
  bindSandbox(element('laboratory') as HTMLFormElement, name, (cmd) => {
    if (busy) return
    if (!cmd.settings.sandbox!.watch) {
      name = cmd.name
      house = cmd.house
      preferences?.setItem('th-name', name)
      preferences?.setItem('th-house', String(house))
    }
    preferences?.setItem('th-lab', JSON.stringify(cmd.settings))
    const submit = element('lab-launch') as HTMLButtonElement
    submit.textContent = 'Building world…'
    submit.disabled = true
    void send(cmd, '').finally(() => {
      submit.disabled = false
      submit.textContent = 'Start sandbox'
    })
  })
}
function tuneEvents() {
  const { g, r } = current()
  if (!r.local || !g.settings.sandbox || g.winner !== null) return
  if (!g.settings.sandbox.watch && g.active !== r.you) {
    toast('Wait for your turn to change events.')
    return
  }
  clearTimeout(interval)
  overlay('tune', 'Event settings', rateForm(g.settings.sandbox))
  bindRateForm(element('rate-editor') as HTMLFormElement, (rates) => {
    if (!busy) void send({ op: 'tune', rates })
  })
}
function balanceControl() {
  const { r, g, p } = current()
  if (!portable || !hasWorks(g) || g.winner !== null || currentArtillery(g)) return ''
  if (g.artilleryFrom !== undefined)
    return '<small>Artillery changes start in round ' + g.artilleryFrom + '.</small>'
  const waiting = r.solo && !g.settings.sandbox?.watch && g.active !== p
  return (
    button('balance', 'Update Artillery', '', waiting) +
    (waiting ? '<small>Available on your turn.</small>' : '')
  )
}
function watchMenu() {
  const { g } = current(),
    w = g.settings.sandbox!
  overlay(
    'pause',
    'God mode',
    `<div class="stack">
 <div class="row"><h3>${modes[g.settings.mode][0]} · ${w.bots} houses</h3>${square('sound', sound ? 'Mute sound' : 'Enable sound', sound ? 'sound' : 'mute')}</div>
 <p>${goalText(g.settings)}</p><small>Seed ${w.seed} · ${eras[g.settings.era ?? 'classic']} · ${g.interventions || 0} interventions</small>
 ${button('close', 'Return to map', 'gold')}${feedbackLink('sandbox', 'btn compact', true)}${paths.control()}${balanceControl()}
 ${button('display', 'Map display') + button('ranking', 'House standings') + button('journal', 'World events')}
 ${g.winner === null ? button('tune', 'Event settings') : ''}
 ${button('sandbox', 'Change settings and start new') + button('menu', 'Save and exit')}
 <small>At 1×, each decision plays separately. Change the pace under Map display. Each update is saved on this device. Opening a saved world pauses time.</small></div>`,
  )
}
function journal(onlyDisasters = false) {
  const { g } = current()
  const records = new Set((g.disasters ?? []).map((v) => v.id))
  const items = onlyDisasters
    ? (g.disasters ?? []).map((d) => ({
        round: d.round,
        source: d.source,
        at: d.at < 0 ? undefined : d.at,
        player: undefined,
        disaster: d.id,
        msg: hazardInfo[d.kind][0] + ' · ' + d.detail,
      }))
    : (g.news ?? [])
  const rows = items.map(
    (
      x,
    ) => `<div class="row left subtle dispatch">${x.player == null ? '' : houseBadge(g, x.player)}<div class="grow"><small>Round ${x.round} · ${x.source}</small><p>${escape(x.msg)}</p>
 ${x.disaster && records.has(x.disaster) ? button('replayScene-' + x.disaster, 'Replay', 'compact') : ''}</div>${x.at === undefined ? '' : square((g.settings.sandbox!.watch ? 'visit' : 'focus') + '-' + x.at, 'Show on map', 'center')}</div>`,
  )
  const bar = button(
    onlyDisasters ? 'journal' : 'disasters',
    onlyDisasters ? 'All events' : 'Disaster history · ' + records.size,
    'compact',
  )
  overlay(
    onlyDisasters ? 'disasters' : 'journal',
    onlyDisasters ? 'Disaster history' : 'World events',
    '<div class="stack tight">' +
      bar +
      (rows.join('') ||
        (onlyDisasters
          ? '<p>Disaster scenes will appear here after the first impact.</p>'
          : '<p>Events will appear here as the world changes.</p>')) +
      '</div>',
  )
}
function playScene(d: Disaster, replay = false, previous?: View) {
  const { g } = current()
  const title = hazardInfo[d.kind][0],
    still = matchMedia('(prefers-reduced-motion: reduce)').matches
  if (scenePreference() !== 'art' && board) {
    if (d.at < 0 || !d.tiles.length) {
      toast('This impact is outside your current view.')
      return
    }
    const count =
      d.tiles.length +
      (g.settings.sandbox?.watch ? '' : ' visible') +
      (d.tiles.length === 1 ? ' tile' : ' tiles')
    const backAction = replay ? 'disasters' : 'close'
    const backText = replay ? 'Back to history' : still ? 'Continue' : 'Skip'
    const origin = g.cells[d.at]
    const name =
      origin?.city?.name ??
      (origin?.terrain === 'sea'
        ? 'Open water'
        : origin?.terrain === 'hill'
          ? 'Highlands'
          : origin?.terrain === 'wood'
            ? 'Woodlands'
            : 'Open ground')
    const banner = `<div id="impact-caption" class="impact-caption" data-kind="${d.kind}">
      <div class="impact-tag">${icon(d.kind === 'wave' ? 'wave' : 'spark')}<div><strong>${escape(title)}</strong><small>${replay ? 'Replay · ' : ''}Round ${d.round} · ${count}</small></div></div>
      <div class="impact-bar">
        <div class="impact-report" role="status"><span>${escape(name)} · Strength ${d.amount}×</span><span>${escape(d.detail)}</span></div>
        <div class="impact-actions">${button('impact-' + d.id, 'Stay here', 'compact')}${button(backAction, backText, 'gold compact')}</div>
        ${still ? '' : '<div class="impact-track"><i id="impact-progress"></i></div>'}
      </div></div>`
    overlay('sky', title, banner)
    const view = element('impact-caption')
    const progress = still ? document.createElement('i') : element('impact-progress')
    const finish = () => {
      if (modal !== 'sky' || !view.isConnected) return
      if (replay) journal(true)
      else close()
    }
    const restore = board.showImpact(
      d,
      still,
      progress,
      (cue) => {
        if (cue !== 'approach') view.classList.add('landed')
        soundtrack.weather(cue)
      },
      finish,
      previous,
    )
    if (still) view.classList.add('landed')
    if (!restore) {
      finish()
      toast('This impact is outside your current view.')
      return
    }
    shade.classList.add('impact-camera')
    app.classList.add('impact-playing')
    shade.querySelector('.panel')?.setAttribute('aria-modal', 'true')
    view.querySelector<HTMLButtonElement>('.gold')?.focus({ preventScroll: true })
    stopScene = () => {
      restore()
      soundtrack.hush()
      shade.classList.remove('impact-camera')
      app.classList.remove('impact-playing')
    }
    return
  }
  const focus = d.at >= 0 ? button('impact-' + d.id, 'Show on map', 'compact') : ''
  clearTimeout(interval)
  overlay(
    'sky',
    title,
    `<div class="scene">
 <div class="scene-art"><canvas id="sky-view" width="416" height="178" role="img" aria-label="${title} above the Crownshoal coast"></canvas><i id="scene-progress"></i></div>
 <div class="scene-readout"><small>Round ${d.round} · ${d.source} · Strength ${d.amount}× · ${d.tiles.length}${g.settings.sandbox?.watch ? '' : ' visible'} ${d.tiles.length === 1 ? 'tile' : 'tiles'}</small>
 <p>${escape(d.detail)}</p></div>
 <div class="row equal">${focus}${button(replay ? 'disasters' : 'close', replay ? 'Back to history' : still ? 'Continue' : 'Skip', 'gold compact')}</div></div>`,
    true,
  )
  const canvas = element('sky-view') as HTMLCanvasElement
  const progress = element('scene-progress')
  stopScene = animateScene(canvas, d, still, progress, () => {
    if (modal !== 'sky' || !canvas.isConnected) return
    if (!replay && !still && d.source !== 'You') close()
    else {
      progress.hidden = true
      const finish = shade.querySelector('.scene [data-do=close]')
      if (finish) finish.textContent = 'Continue'
    }
  })
}
function considerScene(g: Game, previous: View, order: Order) {
  const old = previous.game!
  const mode = scenePreference()
  if (mode === 'off' || modal || g.winner !== null || !g.disasters?.length) return
  const watch = g.settings.sandbox!.watch,
    last = old.disasters?.[0]?.id ?? 0
  if (g.disasters[0].id <= last) return
  const fresh = g.disasters.filter((x) => x.id > last && (watch || x.local || x.tiles.length > 0))
  const local = watch ? fresh : fresh.filter((d) => d.local)
  const choices = local.length ? local : fresh
  const d =
    choices.find((d) => d.kind === 'asteroid') ?? choices.find((d) => d.kind === 'meteors') ?? choices[0]
  if (!d) return
  const manual = order.op === 'direct'
  if (mode === 'brief' || (!manual && mode === 'auto' && watch && speed === 65)) {
    toast(hazardInfo[d.kind][0] + ' · ' + d.detail)
    if (d.at >= 0) board?.spotlight(d.at, 1250, d.tiles)
    return
  }
  playScene(d, false, previous)
}
function ranking() {
  const { r, g } = current()
  overlay(
    'ranking',
    'House standings',
    `<div class="stack"><p>${goalText(g.settings)}</p><small>Badges show house numbers. Select a house to follow its crews. Fit the map to stop following.</small>
 <label class="field">Find a house<input id="god-search" type="search" placeholder="Name, style or number"></label><div class="god-rows">${standing(
   r,
 )
   .map(
     ({ p, points, value, cities }, i) =>
       `<button type="button" data-do="follow-${p.id}" data-search="${numberOf(p.id)} ${escape(p.name.toLowerCase())} ${escape(p.rival || '')}" ${p.out ? 'disabled' : ''}>${houseBadge(g, p.id)}<span>${i + 1}. ${escape(p.name)}${p.rival ? '<br>'+rivalLabel(p.rival, g.campaignRivals) : ''}<br><small>${p.out ? 'Eliminated' : cities + ' cities · ' + points + ' pts · ' + p.gold + ' gold'}</small></span><b>${value} ${standingsUnit(g)}</b></button>`,
   )
   .join('')}</div></div>`,
  )
}
function powers() {
  const { g } = current(),
    w = g.settings.sandbox!
  if (g.winner !== null) return watchResult()
  const options = standing(room!).filter(({ p }) => !p.out)
  const target = options.find(({ p }) => p.id === subject)?.p ?? options[0].p
  const possible = (kind: string) =>
    kind === 'eruption'
      ? g.cells.some((c) => c.terrain === 'hill')
      : kind === 'wave'
        ? g.cells.some((c) => (c.coast === undefined ? c.terrain === 'sea' : !!c.coast))
        : true
  const descriptions = {
    fortune: 'Give ' + 4 * w.intensity + ' gold',
    storm: 'Take up to ' + 3 * w.intensity + ' gold',
    growth: 'Add ' + w.intensity + ' population',
    festival: 'Heal crews by ' + 2 * w.intensity + ' HP',
    cache: (chosen < 0 ? 'Scatter ' : 'Place ') + w.intensity + ' treasure ' + (w.intensity === 1 ? 'cache' : 'caches') + (chosen < 0 ? ' randomly' : ''),
  }
  overlay(
    'power',
    'Intervene',
    `<div class="stack">
 <label class="field">House<select id="god-target">${options.map(({ p }) => `<option value="${p.id}" ${p.id === target.id ? 'selected' : ''}>${numberOf(p.id)} ${escape(p.name)} · ${p.gold} gold</option>`).join('')}</select></label>
 <small>Strength ${w.intensity}× · ${chosen < 0 ? 'Pick a tile on the map to target a city or place treasure.' : 'Selected tile · ' + escape(tileName(g.cells[chosen]))}</small>
 <div class="god-controls">${eventKeys
   .filter((k) => !isHazard(k))
   .map((k) =>
     button(
       'give-' + k,
       descriptions[k as keyof typeof descriptions],
       k === 'fortune' ? 'gold' : '',
       k === 'cache' && chosen >= 0 && !canPlaceTreasure(g, g.cells[chosen]),
       eventInfo[k][1],
     ),
   )
   .join('')}</div>
 ${chosen >= 0 ? button('giveRandom-cache', 'Scatter treasure randomly') : ''}
 <small>Treasure needs a tile without a city, beacon, crew, cache or project. The first cache uses your selected tile; extra caches are scattered randomly. With no tile selected, all caches are random. Treasure replaces any undeveloped resource. Growth at a selected full city gives gold; untargeted growth seeks a city with room.</small>
 <h3>Natural disasters</h3><small>${chosen < 0 ? 'The chosen house is the target.' : 'The selected map tile is the target.'} Eruptions and waves seek the nearest mountain or shore.</small>
 <div class="god-controls god-hazards">${hazards.map((k) => button('give-' + k, possible(k) ? hazardInfo[k][0] : k === 'wave' ? 'No coast' : 'No hills', '', !possible(k), hazardInfo[k][1])).join('')}</div></div>`,
  )
}
function watchResult() {
  const { r, g } = current()
  if (g.winner === null) return
  const winner = g.players[g.winner]
  overlay(
    'watchResult',
    'World complete',
    `<div class="stack center">
 <div>${shield(winner.house, 58)}</div><h2>${escape(winner.name)} wins</h2><p>${g.result} · Round ${g.round}</p>
 <small>Seed ${g.settings.sandbox!.seed} · ${g.turn} turns · ${g.interventions || 0} interventions</small>
 ${feedbackLink('results')}${button('rematch', 'Replay original seed', 'gold')}
 ${button('sandbox', 'Change settings') + button('ranking', 'Final standings') + button('close', 'Inspect map') + button('menu', 'Main menu')}
 <small>Replay starts from the original world. You choose whether to intervene again.</small></div>`,
  )
}
let tracked = -1,
  trackingName = ''
function houseBadge(g: Game, id: number) {
  if (id < 0) return icon('flag')
  const color = colorFor(g, id).color
  return `<span class="house-id" style="--team:${color}" aria-label="House ${id + 1}">${numberOf(id)}</span>`
}
function displayOptions() {
  const { g, p } = current()
  const labels: Record<keyof Style, string> = {
    layers: 'Map view',
    colors: 'Palette',
    badges: 'House numbers',
    names: 'Map labels',
    fade: 'When following',
  }
  const rows = (Object.keys(mapOptions) as (keyof Style)[]).map((k) =>
    select('display-' + k, labels[k], style[k], mapOptions[k]),
  )
  rows.splice(1, 0, select('display-overview', 'Zoomed-out units', armyOverview ? 'counts' : 'units',
    { units: 'Individual units', counts: 'Army counts' }))
  if (g.settings.sandbox)
    rows.push(select('display-scenes', 'Disaster cutscenes', scenePreference(), sceneOptions))
  if (g.settings.sandbox?.watch) rows.push(select('display-tempo', '1× playback', tempo, tempoOptions))
  else if (portable && room?.solo)
    rows.push(select('display-rivals', 'Enemy turns', rivalTempo, tempoOptions))
  if (!g.settings.sandbox?.watch)
    rows.push(select('display-confirm', 'Confirm movement', buttonOnly ? 'button' : 'tile',
      { tile: 'Tap again or Move', button: 'Move button only' }))
  const liveCrew = !g.settings.sandbox?.watch && !g.players[p].out && g.winner === null
  if (liveCrew) rows.push(select('display-attack', 'Quick attack', quickAttack ? 'quick' : 'preview',
    { preview: 'Off · Show preview', quick: 'On · One tap' }))
  if (liveCrew) rows.push(select('display-chatter', 'Crew chatter', chatter, chatterOptions))
  if (!g.settings.sandbox?.watch) rows.push(select('display-music','Music',music,musicLevels,!sound))
  rows.push(select('display-sound', 'Unit sounds', mix, mixes))
  const testKind = on(g, chosen)?.kind ?? 'tank'
  const samples = g.players
    .slice(0, 8)
    .map((q) => houseBadge(g, q.id))
    .join('')
  overlay(
    'display',
    'Map display',
    `<div class="stack"><div class="lab-grid">${rows.join('')}</div>
 <div class="row wrap">${button('sound', sound ? 'Mute all' : 'Enable sound', 'compact')}${button('soundtest', 'Hear ' + troops[testKind].name, 'compact', !sound || mix === 'off')}${liveCrew ? button('chattertest','Try chatter','compact',chatter === 'off') : ''}</div>
 <div id="palette-example">${samples}</div>
 <small>Army counts group nearby units by house. Tap ×5 to zoom in on five units. Your own divisions stay separate.</small>
 <small>Auto outlines your land and shows territories as you zoom out. Borders shows every visible boundary. Terrain hides territory outlines.</small>
 ${g.settings.sandbox?.watch ? button('ranking', 'Follow a house') : button('locate', houseBadge(g, p) + ' Find my capital') + button('explored', 'Fit explored area')}
 ${button('close', 'Back to map', 'gold')}</div>`,
  )
}
function clearTrace() {
  tracked = -1
  board?.lockUnit(-1)
  try {
    if (room) sessionStorage.removeItem('crown-trace-' + room.code)
  } catch {}
}
function followPiece(id: number) {
  const { g, r } = current(),
    unit = g.units.find((u) => u.id === id)
  if (!unit) {
    toast('That unit is no longer on the map.')
    return
  }
  tracked = unit.id
  trackingName = troops[unit.kind].name + ' ' + unit.id + ' · ' + (g.players[unit.p]?.name ?? 'Rogue')
  follow = subject = unit.p
  chosen = unit.at
  board?.select(chosen)
  board?.setFocusHouse(follow)
  board?.lockUnit(unit.id, true)
  try {
    sessionStorage.setItem('crown-trace-' + r.code, String(id))
  } catch {}
  if (r.settings.sandbox?.watch) showSelection()
  else details()
}
function syncPiece(g: Game) {
  if (tracked < 0) return
  const u = g.units.find((u) => u.id === tracked)
  if (!u) {
    const label = trackingName || 'Unit ' + tracked
    clearTrace()
    chosen = follow = subject = -1
    board?.setFocusHouse(-1)
    board?.select(-1)
    if (g.settings.sandbox?.watch && g.winner === null) paused = true
    toast(label + (g.settings.sandbox?.watch ? ' was lost. Camera released.' : ' is no longer in sight.'))
    return
  }
  if (chosen !== u.at) {
    chosen = u.at
    board?.select(chosen)
    board?.lockUnit(u.id)
  }
}
function fleetPanel() {
  const { g } = current(),
    p = g.players[subject]
  if (!p) return ranking()
  const rows = g.units
    .filter((u) => u.p === subject)
    .map(
      (u) =>
        `<button type="button" data-do="trace-${u.id}">${icon('center')}<span>${troops[u.kind].name} · Unit ${u.id}<br><small>${escape(tileName(g.cells[u.at]))}</small></span><b>${u.hp}/${maxHp(g, u)} HP</b></button>`,
    )
  overlay(
    'fleet',
    'Follow a unit',
    `<div class="stack"><div class="row left">${houseBadge(g, p.id)} <h3>${escape(p.name)}</h3></div><div class="god-rows">${rows.join('') || '<p>This house has no active units.</p>'}</div>${button('ranking', 'All houses')}</div>`,
  )
}
function showSelection() {
  const { g, c } = current()
  const container = element('god-selection'),
    u = c && on(g, c.id)
  if (follow < 0 && tracked < 0 && c) subject = u?.p ?? c.owner ?? territory(g, c)?.owner ?? -1
  const p = g.players[subject]
  if (!c && !p) {
    container.hidden = true
    return
  }
  container.hidden = false
  const detail = u
    ? troops[u.kind].name + ' ' + u.id + ' · ' + u.hp + '/' + maxHp(g, u) + ' HP'
    : follow >= 0
      ? p?.out
        ? 'Eliminated'
        : (room!.counts?.[follow] ?? 0) + ' cities · ' + p.gold + ' gold'
      : c
        ? tileName(c) + (c.biome ? ' · ' + regionNames[c.biome] : '')
        : ''
  const pinned = tracked >= 0,
    owner = p ? escape(p.name) : u?.p === -1 ? 'Rogue' : 'Open tile'
  const parts = [
    u && !pinned ? `<button type="button" data-do="trace-${u.id}">Follow unit</button>` : '',
    p && !p.out && follow < 0 ? `<button type="button" data-do="follow-${p.id}">Follow house</button>` : '',
    p && !p.out && follow >= 0 ? `<button type="button" data-do="fleet">Units</button>` : '',
    pinned && p ? `<button type="button" data-do="follow-${p.id}">House</button>` : '',
  ].join('')
  const html = `<div class="trace-info">${p ? houseBadge(g, p.id) : ''}<span><b>${pinned ? 'Tracking · ' : follow >= 0 ? 'Following · ' : ''}${owner}</b><small>${escape(detail)}</small></span><button data-do="unfollow" aria-label="Stop following and clear selection">${icon('close')}</button></div>${parts ? '<div class="trace-actions">' + parts + '</div>' : ''}`
  if (container.dataset.cache !== html) {
    container.innerHTML = html
    container.dataset.cache = html
  }
}
function watchPick(at: number) {
  if (modal) return
  if (at < 0) at = -1
  const { g } = current()
  clearTrace()
  chosen = at
  follow = -1
  subject = on(g, at)?.p ?? g.cells[at]?.owner ?? -1
  board?.setFocusHouse(-1)
  board?.select(chosen)
  showSelection()
}
function track(id: number) {
  const { g } = current()
  clearTrace()
  subject = follow = id
  chosen = -1
  board?.setFocusHouse(id)
  board?.select(-1)
  const at = g.units.find((u) => u.p === id)?.at ?? g.cells.find((c) => c.owner === id && c.city)?.id
  if (at !== undefined) board?.flyTo(at)
  showSelection()
}
function clockButtons() {
  const ended = room!.game!.winner !== null
  element('god-play').textContent = ended ? 'Results' : paused ? 'Play' : 'Pause'
  element('god-power').toggleAttribute('disabled', ended)
  for (const b of app.querySelectorAll<HTMLButtonElement>('.god-speed')) {
    b.setAttribute('aria-pressed', String(b.dataset.do === 'speed-' + speed))
    b.disabled = ended
  }
  for (const b of app.querySelectorAll<HTMLButtonElement>('.god-step')) b.disabled = ended
}
async function advance(batch: number, paced = false) {
  if (ticking || busy || !room || room.game?.winner !== null) return
  ticking = true
  try {
    await send({ op: 'poll', batch, paced })
  } finally {
    ticking = false
  }
}
function describeBeat(g: Game, b: Beat) {
  const a = b.action,
    house = g.players[b.player],
    unit = b.kind ? troops[b.kind].name : 'Crew'
  const prefix = numberOf(b.player) + ' ' + house.name + ' · '
  switch (a.type) {
    case 'move':
      return prefix + unit + ' moved to ' + tileName(g.cells[a.at])
    case 'attack':
      return prefix + unit + ' attacked'
    case 'train':
      return prefix + 'Trained ' + troops[a.kind].name
    case 'sam':
      return prefix + 'Upgraded a Skyguard to SAM'
    case 'found':
      return prefix + 'Founded ' + tileName(g.cells[a.at])
    case 'build':
      return prefix + 'Gathered resources'
    case 'recover':
      return prefix + (a.patient === undefined ? 'Restored nearby crews at ' : 'Restored crew #' + a.patient + ' at ') + tileName(g.cells[a.at])
    case 'housing':
      return prefix + 'Built housing at ' + tileName(g.cells[a.at])
    case 'field':
      return prefix + 'Placed a minefield'
    case 'clearField':
      return prefix + 'Cleared a minefield'
    case 'factory':
      return prefix + 'Opened a factory'
    case 'construct':
      return prefix + 'Built ' + works[a.work].name
    case 'wall':
      return prefix + 'Raised a palisade'
    case 'district':
      return prefix + 'Built a ' + (a.district === 'tower' ? 'watchtower' : 'market')
    case 'upgrade':
      return prefix + 'Upgraded ' + g.cells[a.at].city!.name
    case 'research':
      return prefix + 'Learned ' + studies[a.tech][0]
    case 'end':
      return g.winner === null
        ? numberOf(g.active) + ' ' + g.players[g.active].name + ' begins a turn'
        : prefix + 'Turn complete'
    default:
      return prefix + 'Changed diplomatic terms'
  }
}
function renderDirector(r: View, old: View | undefined, order: Order) {
  const g = r.game!,
    start = !board || !old?.game || old.code !== r.code || order.op === 'rematch'
  if (start) {
    screen = 'match'
    document.body.className = 'match observing'
    util.innerHTML = ''
    chosen = follow = subject = tracked = -1
    paused = order.op === 'poll'
    speed = g.players.length < 12 ? 1 : 5
    board?.destroy()
    app.innerHTML = `<canvas id="map" tabindex="0" aria-label="World map. WASD pans the map. Select a tile to inspect or follow a house."></canvas>
  <div class="god-header">${square('pause', 'Game menu', 'menu')}<button class="box" data-do="pause">${icon('star')}<span><b>God mode</b><small id="god-round"></small></span></button>
  <button class="box" id="god-rank" data-do="ranking">${icon('castle')}<span><b id="god-alive"></b><small id="god-leader"></small></span></button></div>
  <div class="god-selection box" id="god-selection" hidden></div>
  <div id="zoom" role="group" aria-label="Map controls">${mapTools()}</div>
  <button type="button" class="box god-feed" data-do="journal"><b>Events</b><small id="god-news"></small>${icon('next')}</button>
  <nav class="god-dock box" aria-label="Time controls"><button type="button" id="god-play" class="btn gold" data-do="flow">Pause</button>
  <button type="button" class="god-step" data-do="step-1" title="Advance one house and pause">+1 turn</button><button type="button" class="god-step" data-do="step-65" title="Finish this round and pause">+Round</button>
  <i class="divider"></i>${[1, 5, 65].map((n) => `<button type="button" class="god-speed" data-do="speed-${n}">${n === 65 ? 'Turbo' : n + '×'}</button>`).join('')}<i class="divider"></i>
  <button type="button" id="god-power" class="btn" data-do="power">${icon('spark')} Intervene</button></nav>`
    board = new Board(element('map') as HTMLCanvasElement, r, watchPick, unitCue)
    board.setOverview(armyOverview)
    if (order.op === 'poll') {
      let id = -1
      try {
        id = Number(sessionStorage.getItem('crown-trace-' + r.code) ?? -1)
      } catch {}
      if (g.units.some((u) => u.id === id)) followPiece(id)
    } else clearTrace()
  } else {
    board!.update(r, chosen)
    syncPiece(g)
  }
  const w = g.settings.sandbox!,
    list = standing(r),
    top = list[0]
  element('god-round').textContent = 'Round ' + g.round + ' / ' + w.rounds + ' · ' + g.turn
  element('god-alive').textContent = list.filter((v) => !v.p.out).length + ' / ' + g.players.length + ' alive'
  element('god-leader').textContent =
    numberOf(top.p.id) +
    ' ' +
    top.p.name +
    ' · ' +
    top.value +
    ' ' +
    (g.settings.mode === 'conquest' && top.value === 1 ? 'cap' : standingsUnit(g))
  const news = (follow >= 0 ? g.news?.find((x) => x.player === follow) : null) ?? g.news?.[0]
  element('god-news').textContent =
    r.beat && speed === 1 && (follow < 0 || r.beat.player === follow)
      ? describeBeat(g, r.beat)
      : (news?.msg ?? 'Select a unit or open the standings to follow a house.')
  if (r.beat && 'at' in r.beat.action) board?.spotlight(r.beat.action.at, beatDelay(r.beat, tempo))
  if (tracked < 0 && follow >= 0 && old?.game) {
    const at = g.units.find(
      (u) => u.p === follow && !old.game!.units.some((v) => v.id === u.id && v.at === u.at),
    )?.at
    if (at !== undefined) board?.focus(at, false)
  }
  showSelection()
  clockButtons()
  if (order.op === 'direct') toast(g.news?.[0]?.msg || 'World updated.')
  if (g.winner !== null && (old?.game?.winner == null || start)) {
    paused = true
    watchResult()
  }
}

function renderMatch(r: View, old: View | undefined, order: Order) {
  queueMicrotask(syncMusic)
  if (!board || old?.code !== r.code || !old?.game || order.op === 'rematch') versionLabel(!!r.game?.settings.strongholds)
  if (r.settings.sandbox?.watch) {
    renderDirector(r, old, order)
    return
  }
  if (!old?.game || r.code !== old.code || order.op === 'rematch') tracked = follow = subject = -1
  const g = r.game!,
    start = !board || old?.code !== r.code || !old?.game || order.op === 'rematch'
  if (start || g.turn !== old?.game?.turn || old?.you !== r.you) unitNav.reset()
  else unitNav.cancel()
  if (start || g.active === r.you || g.winner !== null || g.players[r.you].out) skipToPlayer = false
  if (start || (!turnPlan.preview && old?.game?.turn !== g.turn) || g.winner !== null) {
    fieldGroups.reset()
    strong.reset()
    if (strong.open || fieldGroups.panel) close()
    destination = planning = -1
    if (!start && (panelParent || ['train', 'city', 'resource', 'fight'].includes(modal))) close()
  }
  if (start) {
    screen = 'match'
    document.body.className = 'match'
    util.innerHTML = ''
    app.innerHTML = `<canvas id="map" tabindex="0" aria-label="Kingdom map. WASD pans the map. Left and right browse units. R filters ready units. X skips or revisits. Enter reviews actions. T switches to tile navigation."></canvas><div id="status"></div><div id="zoom" role="group" aria-label="Map controls">${mapTools()}</div><div id="actionbar"></div><div id="details"></div>`
    board?.destroy()
    board = new Board(element('map') as HTMLCanvasElement, r, pick, unitCue, portable ? undefined : ms => timings.draws.add(ms))
    board.setOverview(armyOverview)
    if (g.settings.strongholds) fieldGroups.bind(board)
    chosen = -1
  }
  let recoveryReceipt = ''
  if (order.op === 'play') {
    const a = order.action
    if (a.type === 'move') {
      destination = -1
      chosen = g.settings.trial?.airCover && g.round===1 && old?.contacts?.length && !r.contacts?.length ? -1 : a.at
    } else if (a.type === 'attack') {
      const latest=g.clashes?.at(-1)
      const zoomExchange=hasRoster(g.settings) && latest?.owner===r.you && latest.unit===a.id && latest.to===a.at &&
        shared(latest.attacker) && dist(g.cells[latest.from],g.cells[latest.to])>3
      chosen = zoomExchange || (g.settings.trial?.airCover && g.round===1) ? -1 : g.units.find((u) => u.id === a.id)?.at ?? a.at
      close()
    } else if (a.type === 'approvePlan') {
      if (modal === 'campaign') close()
      chosen = destination = -1
      if (!a.finishTurn) toast('Plan approved. Ready units act at turn end.')
      const key = savePrefix + 'campaign-' + r.code
      try {
        preferences?.setItem(key + '-cities',a.options.cities ? 'on' : 'off')
        preferences?.setItem(key + '-reserves',a.options.reserves ? 'on' : 'off')
      } catch { /* Never retry a committed order because preferences failed. */ }
    } else if (a.type === 'doctrine') {
      close()
      toast(lookLabels[a.style] + ' unit art saved.')
    } else if (a.type === 'sam') {
      chosen = a.at
      close()
      ring('buy')
      toast('SAM ready · Select a visible aircraft within ' + samRange + ' tiles.')
    } else if (a.type === 'found') {
      chosen = a.at
      close()
      ring('buy')
      toast((g.cells[a.at]?.city?.name ?? 'City') + ' founded. Train here next turn.')
    } else if (a.type === 'end' || a.type === 'resign') {
      chosen = -1
      close()
    } else if (
      a.type === 'research' ||
      a.type === 'build' ||
      a.type === 'district' ||
      a.type === 'wall' ||
      a.type === 'construct' ||
      a.type === 'recover' ||
      a.type === 'housing' ||
      a.type === 'factory' ||
      a.type === 'upgrade' ||
      a.type === 'train'
    ) {
      if (!turnPlan.preview) ring('buy')
      const fromCity = modal === 'city' || (modal === 'train' && !!panelParent)
      if (a.type === 'train' && fromCity) back()
      else if (a.type !== 'research' && !fromCity && !strong.open && !strong.mapping) close()
      if (a.type === 'train' && hull(a.kind) && !fromCity) {
        const ship = g.units.find(
          (u) => u.p === r.you && hull(u.kind) && !old?.game?.units.some((v) => v.id === u.id),
        )
        if (ship) {
          chosen = ship.at
          board?.focus(chosen, false)
          toast(troops[a.kind].name + ' launched at ' + g.cells[a.at].city!.name + '.')
        }
      }
    }
    if (a.type === 'field' || a.type === 'clearField') {
      if (modal === 'siteField' || modal === 'clearField') close()
      if (!turnPlan.preview) {
        if (a.type === 'field') ring('buy')
        toast(a.type === 'field' ? 'Minefield built · Enemy vehicles stop here.' : 'Minefield cleared · No gold spent.')
      }
    }
    if (a.type === 'enqueue' && modal === 'resource') {
      close()
      toast(projectLabel(g,a.order) + ' added to ' + g.cells[a.at].city!.name + '’s queue.')
    }
    if (a.type === 'construct' && !strong.open && !strong.mapping)
      toast(works[a.work].name + ' built.')
    if ((a.type === 'build' || a.type === 'district' || (a.type === 'construct' && a.work !== 'fob' && !strong.mapping)) && g.cells[a.at].built !== undefined) {
      destination = -1
      chosen = g.cells[a.at].built!
      // The selected recipient becomes the working city. Keep the planner open
      // when a shared resource grows a different city on the same border.
      if (planning >= 0) planning = chosen
      if (a.type === 'district')
        toast(
          (a.district === 'tower' ? 'Watchtower' : 'Market') +
            ' built for ' +
            g.cells[chosen].city!.name +
            '.',
        )
    }
    if (a.type === 'housing' || (a.type === 'build' && g.cells[a.at].built !== undefined)) {
      const b = g.cells[a.type === 'housing' ? a.at : g.cells[a.at].built!]
      if (level(b) > 1 && !b.city!.industry && !b.city!.watch && level(old!.game!.cells[b.id]) === 1) {
        chosen = b.id
        toast(b.city!.name + ' leveled up. Choose a bonus.')
      } else toast(b.city!.name + ' grew to ' + b.city!.pop + ' population.')
    }
    if (a.type === 'recover' && old?.game) {
      const group = recoveryTargets(old.game, old.game.cells[a.at], r.you, a.patient)
      const price = group.length * recoveryCost
      const total = price + (turnPlan.preview ? ' gold planned' : ' gold spent')
      recoveryReceipt = '<div class="quick-site recover-site recovery-receipt" role="status"><span class="site-art" aria-hidden="true">' +
        icon('heart') + '</span><div class="grow"><h3>Recovery <b>' + total + '</b></h3><small>' +
        group.map(u => recoveryLine(old.game!, u)).join('<br>') + '</small></div></div>'
      if (modal !== 'city') toast(g.cells[a.at].city!.name + ' · Recovery · ' + total)
    }
    if (a.type === 'factory') toast('Factory opened · +1 gold per turn')
    if (a.type === 'upgrade')
      toast(g.cells[a.at].city!.name + ' · ' + (a.bonus === 'industry' ? '+1 gold per turn' : '+2 sight'))
    if (a.type === 'peace' || a.type === 'gift' || a.type === 'cancel')
      toast(a.type === 'gift' ? 'Gold sent.' : 'Diplomacy updated.')
  }
  if (!start && !turnPlan.preview && g.turn !== old?.game?.turn && g.active === r.you && g.winner === null) {
    ring('turn')
    // The guide and identity already announce the new turn. A toast here
    // would cover the next action just as it becomes available on phones.
    if (!showTips(g, r.you, tipMode)) toast(
      turnPlan.size ? 'Your turn · Review ' + turnPlan.size + (turnPlan.size === 1 ? ' planned order' : ' planned orders') :
      g.round === 1
        ? (roundLights(g.settings) ? 'All houses score light at round end' :
           g.settings.trial?.shortOpening ? 'Your turn · The first Scout had one step' : modes[g.settings.mode][0] + ' · Your first turn')
        : 'Your turn · +' +
            income(g, r.you) +
            ' gold' +
            (roundLights(g.settings) ? ' · ' + g.players[r.you].light + ' light' : beacons(g, r.you) ? ' · +' + beacons(g, r.you) + ' light' : ''),
    )
  }
  board!.update(r, chosen, !!turnPlan.preview)
  if (start) supplyVisible = !!r.settings.logistics && preferences?.getItem(savePrefix + 'supply-layer') !== 'off'
  board!.setSupply(supplyVisible && !turnPlan.preview ? playerSupply(r) : undefined)
  if (r.supply && !turnPlan.preview && g.active === r.you) {
    const count = r.supply.broken.filter(id => !old?.supply?.broken.includes(id) || old.supply.round !== g.round).length
    if (count) toast('Supply cut · ' + count + (count === 1 ? ' crew' : ' crews'))
  }
  if (fieldGroups.open || fieldGroups.panel) fieldGroups.refresh(order.op==='play'?order.action:undefined)
  if (tracked >= 0) syncPiece(g)
  if (planning >= 0) {
    if (chosen !== planning || g.cells[planning]?.owner !== r.you || !g.cells[planning]?.city) planning = -1
    else board!.plan(sites(g, g.cells[planning], r.you), planning)
  }
  if (destination >= 0) board!.preview(destination)
  if (r.beat && 'at' in r.beat.action && g.active !== r.you && r.visible.includes(r.beat.action.at))
    board!.spotlight(r.beat.action.at, rivalDelay(r.beat, g.players.length, rivalTempo))
  const raid = g.units.find((u) => u.raid !== undefined && g.cells[u.raid].owner === r.you)
  if (!turnPlan.preview && raid && g.active === r.you && g.winner === null && (start || g.turn !== old?.game?.turn))
    toast('Raid at ' + g.cells[raid.raid!].city!.name + '! Bring a crew within 1 tile this turn.')
  hud(true)
  if (g.winner !== null && (old?.game?.winner == null || start)) {
    ring('win')
    finish()
  } else if (modal === 'city') {
    if (!g.cells[chosen]?.city || g.cells[chosen].owner !== r.you) close()
    else manage(recoveryReceipt)
  } else if (modal === 'siteField' || modal === 'clearField') {
    if ((modal === 'siteField') !== (g.cells[chosen]?.field === undefined)) close()
    else fieldPanel()
  } else if (modal === 'samUpgrade') {
    const guard = on(g,chosen)
    if (g.turn !== old?.game?.turn || !guard || samIssue(g,r.you,guard)) close()
  } else if (modal === 'settlement') {
    if (g.turn !== old?.game?.turn || on(g,chosen)?.kind !== 'engineer') close()
    else settlementPanel()
  } else if (modal === 'study') study()
  else if (modal === 'doctrine') chooseStyle()
  else if (modal === 'standings' || (modal === 'timerVote' && (r.paceVote || r.expansion)) ||
    (modal === 'expansionForm' && (r.paceVote || r.expansion))) standings()
  else if (modal === 'pause' && (r.expansion?.id !== old?.expansion?.id || r.paceVote?.id !== old?.paceVote?.id)) pause()
  else if (modal === 'orders' && !turnPlan.sending) reviewOrders()
  else if (modal === 'history') historyPanel()
  else if (modal === 'finish') finish()
  if (strong.open || strong.mapping) strong.refresh(order.op === 'play' ? order.action : undefined)
  if (!start && !modal && !turnPlan.preview && !turnPlan.sending && order.op === 'play')
    board?.speak(chatter, order.action, old?.you === r.you ? old.game : undefined)
  if (start && (fullStart(g.settings) || g.settings.trial?.pinehaven || g.settings.trial?.airCover || g.settings.trial?.roster) && !g.settings.sandbox?.watch && g.round === 1) board?.showOpening()
  if(hasRoster(g.settings) && order.op==='play' && order.action.type==='attack' && chosen===-1){
    const latest=g.clashes?.at(-1)
    if(latest && latest.owner===r.you && latest.unit===order.action.id && latest.to===order.action.at)
      board?.showExchange(latest.from,latest.to)
  }
  if (g.settings.trial?.airCover && g.round===1 && order.op==='play' && order.action.type==='move' &&
      old?.contacts?.length && !r.contacts?.length && !turnPlan.preview) {
    element('toast').classList.remove('show')
    board?.showOpening()
  }
  if (start && order.op === 'create' && g.settings.trial && g.winner === null) {
    if (g.settings.trial.airCover)
      element('toast').classList.remove('show')
    if (roundLights(g.settings)) toast('Houses earn light together at round end')
    else if (g.settings.trial.shortOpening && g.turn === 1 && g.active === r.you) toast('Your opening Scout can move one tile')
  }
  if (order.op==='play' && order.action.type==='survey' && hasRoster(g.settings)) {
    const scan=g.players[r.you]?.survey
    if(scan && scan.turn===g.turn) toast(sectors[scan.sector]+' · '+(scan.echoes.length ?
      scan.echoes.length+' marked · Tap ? to find' : 'No unseen rivals'))
  }
  if (start && order.op === 'create' && g.settings.trainingGround && g.winner === null) strong.welcome()
}
// The timer and pending indicator have their own lifecycle. Rebuilding the
// same buttons on a spectator update used to reset focus and pay layout cost.
const rendered = new WeakMap<HTMLElement, string>()
function markup(slot: HTMLElement, html: string) {
  if (rendered.get(slot) === html) return
  slot.innerHTML = html
  rendered.set(slot, html)
}
// Keep the bar and its focus/resize observers in place as the draft grows.
// Only the number on these two plain-text labels changes between moves.
function updateLabel(node: Element | null, text: string) {
  if (node && node.textContent !== text) node.textContent = text
}
function hud(withDetails = false) {
  const { r, g, me, p, turn } = current(),
    active = room!.game!.players[room!.game!.active],
    mode = g.settings.mode
  const drafting = !!turnPlan.preview
  if (g.settings.strongholds) markup(element('zoom'), mapTools(g, p, drafting))
  const state = drafting ? 'Planning' :
    g.winner !== null
      ? 'Game over'
      : me.out
        ? 'Spectating'
        : turn
          ? 'Your turn'
          : escape(active.name) + '’s turn'
  const goal =
    mode === 'beacon'
      ? icon('beacon') +
        ' ' +
        me.light +
        '/' +
        (g.settings.sandbox?.lights ?? 8) +
        ' light' +
        (beacons(g, p) ? ' <span class="increase">+' + beacons(g, p) + '</span>' : '')
      : mode === 'conquest'
        ? icon('castle') +
          ' ' +
          cities(g, p).filter((c) => c.city!.capital !== null).length +
          '/' +
          g.players.length +
          ' capitals'
        : icon('star') + ' ' + score(g, p) + ' pts'
  markup(element('status'),
    `<div class="top-left row">${square('pause', 'Game menu', 'menu')}<button class="box identity${drafting ? ' draft-mode' : ''}" data-do="history" title="${drafting ? escape(active.name) + '’s turn · Private estimate' : 'Turn history'}">${g.players[0].tint ? houseBadge(g, active.id) : shield(active.house, 31)}<span class="cut"><span class="display cut">${state}</span><small><span class="round-word">Round </span>${room!.game!.round}${g.settings.sandbox ? ' / ' + g.settings.sandbox.rounds : mode === 'score' ? ' / 20' : mode === 'conquest' ? ' / 40' : ''}<span id="timer"></span></small></span></button></div>
    <button class="box objective" data-do="standings" title="Standings and diplomacy"><span class="mode-label">${modes[mode][0]}</span><span class="goal">${goal}</span></button>
    <div id="turn-guide" class="box" aria-live="polite" aria-atomic="true"></div>
    <button class="box purse${drafting ? ' draft-mode' : ''}" data-do="economy" title="${drafting ? 'Estimated treasury and cities' : 'Treasury and cities'}">${drafting ? '≈' : ''}${gold(me.gold)} <span class="increase">+${income(g, p)}</span><span class="sep"></span>${icon('helm')} ${army(g, p).length}/${capacity(g, p)}</button>${drafting ? '' : supplyBadge(r, supplyVisible)}${drafting ? '' : trialBadge(r)}`)
  if (drafting) updateLabel(element('status').querySelector('.identity .display'), 'Planning · ' + turnPlan.size)
  countdown()
  const ready = turn && !drafting ? readyUnits(g,p).length : 0
  const vote = room!.expansion ?? room!.paceVote
  const needsVote = vote?.voters.includes(p) && !vote.yes.includes(p)
  const review = button('reviewOrders', 'Review', 'plan-btn', false, 'Review planned orders')
  const right = g.winner !== null ? button('finish', 'Results', 'gold')
    : drafting ? review
    : turn ? (turnPlan.size ? review : ready ? square('nextunit', 'Next ready unit · ' + ready + ' ready · ← → browse · R filters', 'next') : '') +
        button('end', 'End turn ' + icon('next'), 'gold', turnPlan.sending)
    : mayPlan(room) ? button('planAhead', turnPlan.size ? 'Plan · ' + turnPlan.size : 'Plan ahead', 'plan-btn')
    : active.bot && portable && r.solo && !me.out
      ? button('skipRivals', skipToPlayer ? 'Skipping…' : 'Skip turns ' + icon('next'), '', skipToPlayer, 'Skip to your next turn')
      : button('history', active.bot ? 'Bot turn…' : 'Waiting…', '', false, 'Turn history')
  element('actionbar').classList.toggle('has-plan', !!turnPlan.size)
  markup(element('actionbar'),
    `<div class="row left">${button('study', icon('book') + '<span>Research</span>', '', false, 'Research')}${button('standings', icon('group') + (needsVote ? '<span>Players · Vote</span>' : '<span>Players</span>'), needsVote ? 'vote-alert' : '', false, needsVote ? 'Players · Vote now' : 'Players and diplomacy')}</div>
    <div class="row">${right}</div>`)
  if (drafting || (turn && turnPlan.size))
    updateLabel(element('actionbar').querySelector('[data-do="reviewOrders"]'), 'Review ' + turnPlan.size)
  // Replace the selection first, then track the bar even while the card
  // is empty. The next selection can use the space measured at layout.
  if (withDetails) details()
  placeUnitCard(element('actionbar'),element('details'))
  if (!withDetails) paintTip()
}
function plan() {
  const { g, c, p, turn } = current()
  if (!turn || !c?.city || c.owner !== p) return
  close()
  destination = -1
  planning = c.id
  board!.plan(sites(g, c, p), planning, true)
  board!.focus(planning)
  details()
}
function confirmMove() {
  const { g, u, turn, p } = current()
  if (!turn || !u || u.p !== p || !moves(g, u).has(destination)) return
  void play({ type: 'move', id: u.id, at: destination })
}
function pick(at: number, pointerType?: string, shiftAttack?: boolean, directRoute = false) {
  if (!room?.game || modal) return
  if (busy && inFlight?.order.op === 'play') {
    // A tap behind a pending move may only select or preview after the move.
    // It can never confirm a move, attack or spend anything on its own.
    if (!inFlight.next && inFlight.order.action.type !== 'end')
      inFlight.tap = { at, pointerType, planning, selected: chosen }
    return
  }
  if (room.contacts?.includes(at) && !fieldGroups.pending && !turnPlan.preview && planning < 0 && !strong.mapping) {
    toast(hasRoster(room.game.settings) ? 'Contact only · Bring a friendly unit closer to identify it.' : room.game.settings.trial?.airCover ? 'Radar contact only · Move a Scout closer.' : 'Scout contact · Move closer to identify this rival.')
    return
  }
  if (fieldGroups.pick(at, directRoute) || strong.pick(at)) return
  if (unitNav.active) { unitNav.cancel(); board?.preview(-1) }
  if (pointerType) unitNav.pointer()
  const { u, turn, g, p } = current()
  if (at < 0) {
    // A stray tap off the board should not discard a development session.
    if (planning < 0 || at === -2) selectTile(-1)
    return
  }
  if (planning >= 0) {
    if (at === planning) {
      manage()
      return
    }
    if (g.cells[at]?.city && g.cells[at].owner === p) {
      selectTile(at)
      plan()
      return
    }
    if (!sites(g, g.cells[planning], p).has(at)) {
      toast('Pick a marked tile, another city, or Done.')
      return
    }
    resource(at)
    return
  }
  if (u && turn && u.p === p) {
    if (moves(g, u).has(at)) {
      if (turnPlan.preview && !g.players[p].seen.includes(at) && !room.visible.includes(at))
        return toast('Plan moves within your known map.')
      if (destination === at) {
        if (!buttonOnly) confirmMove()
        else toast('Use the Move button to confirm.')
      }
      else {
        destination = at
        board!.preview(at)
        details()
      }
      return
    }
    const v = targets(g, u).find((v) => v.at === at)
    if (v) {
      destination = -1
      board!.preview(-1)
      details()
      if (turnPlan.preview) toast('Choose attacks on your turn.')
      else if (shiftAttack !== undefined && shiftAttack !== quickAttack && !busy && !turnPlan.sending)
        void play({ type: 'attack', id: u.id, at: v.at })
      else preview(u, v)
      return
    }
    // Leave nearby movement, attack, planning and navigation unchanged.
    if (pointerType && !inFlight && destination < 0 && !room.contacts?.includes(at) && fieldGroups.offer(u, at)) return
  }
  selectTile(chosen === at ? -1 : at, false, pointerType !== 'touch' && pointerType !== 'pen', !pointerType)
}
function selectTile(at: number, center = false, recenter = true, fromKeys = false) {
  if (fromKeys) unitNav.cancel()
  else unitNav.pointer()
  if (fieldGroups.open) fieldGroups.reset()
  if (strong.mapping) strong.reset()
  if (tracked >= 0) {
    clearTrace()
    board?.setFocusHouse(-1)
    follow = subject = -1
  }
  destination = planning = -1
  chosen = at
  board!.select(at)
  if (at >= 0 && recenter) board!.focus(at, center)
  details()
}
function tileName(c: Cell) {
  if (c.quarter) return 'Neighborhood'
  if (c.field !== undefined) return 'Minefield'
  if (c.work) return works[c.work].name
  if (c.city) return c.city.name
  if (c.beacon) return 'Beacon'
  if (c.chest)
    return c.scar === 'crater' ? 'Crater treasure' : c.scar === 'shards' ? 'Meteor fragments' : 'Treasure'
  if (c.scar === 'ash' && c.resource === 'ore' && c.built === undefined) return 'Volcanic ore'
  if (c.scar === 'surf' && c.resource === 'fish' && c.built === undefined) return 'Tidal fish'
  if (c.district) return c.district === 'market' ? 'Market' : 'Watchtower'
  if (c.resource)
    return c.built !== undefined
      ? resources[c.resource][0]
      : { fruit: 'Fruit', timber: 'Timber', ore: 'Ore', fish: 'Fish' }[c.resource]
  return c.deep
    ? 'Deep water'
    : { wood: 'Forest', hill: 'Hills', grass: 'Meadow', sea: 'Shallows' }[c.terrain]
}
function beaconGuide(g: Game) {
  if (roundLights(g.settings)) return 'Step on a beacon to claim it. ' + goalText(g.settings)
  const what =
    g.settings.mode === 'beacon'
      ? 'First to ' + (g.settings.sandbox?.lights ?? 8) + ' light wins.'
      : g.settings.mode === 'score'
        ? 'Each light adds 1 point.'
        : 'Points break ties in capitals.'
  return 'Step on it with a ground crew to claim it. It stays yours when you leave. See 1 tile away or 2 with Trailcraft. Gain 5 points while held and 1 light per turn. ' + what
}
// Name the crew and show the actual result before spending.
function recoveryLine(g: Game, u: Unit) {
  const name = u.sam ? 'SAM Skyguard' : troops[u.kind].name
  return name + ' #' + u.id + ' · ' + u.hp + ' → ' + (u.hp + recoveryHP(g, u)) + ' HP'
}
function careHint(g: Game, u: Unit) {
  const care = injuryOptions(g, u)
  if (!care) return ''
  const site = care.offer
  const treatment = care.clinic
  const clinic = treatment ? '<span>Infirmary +' + treatment + ' HP even after acting</span>' : ''
  const rest = '<span>' + (care.idle
    ? 'Rest +' + care.rest + ' HP if you do not move or attack'
    : 'No rest this turn after moving or acting') + '</span>'
  const offer = site
    ? '<button type="button" data-do="viewCare-' + site.city.id + '" class="unit-recovery"><span>View recovery</span><span>' +
      (g.players[u.p].eraPlan && site.crews > 1 ? recoveryCost + ' gold each' :
        site.cost + ' gold' + (site.crews > 1 ? ' for ' + site.crews + ' crews' : '')) + '</span>' + icon('next') + '</button>'
    : '<span class="unit-care-note">' + (care.treated ? 'City care used this round' : 'Recover at a friendly city') + '</span>'
  return '<div class="unit-care"><div class="unit-healing">' + clinic + rest + '</div>' + offer + '</div>'
}
// The existing goal slot doubles as a guide. It never intercepts map input,
// sends an order or uses a target saved by an earlier render.
function turnTip(): ReturnType<typeof nextTip> | undefined {
  const { r, g, p } = current()
  if (turnPlan.preview || turnPlan.sending || planning >= 0 || fieldGroups.open ||
      strong.mapping || unitNav.active || tracked >= 0) return
  const review = () => preferences?.getItem(savePrefix + 'campaign-' + r.code + '-cities') !== 'off' &&
    hasCitySuggestion(g,p)
  if (showTips(g,p,tipMode)) {
    const tip = nextTip(r,chosen,destination,quickAttack,turnPlan.size)
    return tip?.campaign && !review() ? { text: 'Your division acts at turn end.', highlight: 'end' } : tip
  }
  // When the opening guide ends, a standing division keeps a review shortcut
  // in the score slot. Never cover the map or replace an active unit order.
  if (tipMode === 'off' || g.round <= 3 || turnPlan.size || g.cells[chosen] ||
      !showTips(g,p,'always') || !review()) return
  const n = g.players[p].groups!.filter(m => m.division?.mode === 'auto').length
  return { text: n + (n === 1 ? ' automatic division' : ' automatic divisions'), campaign: true, label: 'Review plan' }
}
function paintTip() {
  const slot = document.getElementById('turn-guide')
  if (!slot) return false
  const tip = turnTip()
  if (!tip) {
    delete app.dataset.tip
    markup(slot, '')
    return false
  }
  const { g, p } = current()
  const goal = objective(g,p)
  const action = tip.campaign ? 'tipCampaign' : tip.preview !== undefined ? 'tipPreview' : tip.focus !== undefined ? 'tipFocus' : ''
  app.dataset.tip = tip.highlight ?? action
  const explanation = modes[g.settings.mode][0] + ' · ' + goalText(g.settings)
  markup(slot, `<button type="button" class="tip-goal" data-do="standings" title="${escape(explanation)}" aria-label="${escape(explanation + ' ' + goal.count + '. ' + tip.text + ' Open standings.')}">
    ${icon(goal.icon)}<span><span class="tip-title">${goal.count}<span>${goal.rule}</span></span><span class="tip-text">${tip.text}</span></span></button>` +
    (action ? button(action,tip.label! + icon('next'),'tip-action') : ''))
  return true
}
function details() {
  const { r, g, p, turn, me, c, u } = current()
  const guided = paintTip()
  const slot = element('details')
  slot.className = ''
  if (fieldGroups.open) {
    slot.className = 'box selected group-bar'
    markup(slot,fieldGroups.bar())
    return
  }
  if (strong.mapping) {
    slot.className = 'box selected keep-map'
    markup(slot,strong.mapBar())
    return
  }
  if (planning >= 0) {
    slot.className = 'box selected planner'
    const open = sites(g, c, p)
    const bonus = level(c) > 1 && !c.city!.industry && !c.city!.watch
    const affordable =
      [...open].some(
        ([id, grow]) =>
          grow && has(g, p, resources[g.cells[id].resource!][3]) && harvestCost(g, g.cells[id], c) <= me.gold,
      ) ||
      (me.gold >= 4 && [...open.keys()].some((id) => territory(g, g.cells[id])?.id === c.id) && (districtChoice(g, c, 'market') || districtChoice(g, c, 'tower')))
    const note =
      ![...open.values()].includes(true) && canHouse(g, c, p)
        ? 'City → Housing · +1 population for ' + housingCost + ' gold.'
        : !open.size
          ? 'All available tiles developed.'
          : !affordable
            ? 'No affordable projects. Check gold and research.'
            : '<b class="growth">+</b> Growth &nbsp; <b class="district">◆</b> District only'
    markup(slot, `<div class="grow"><h3>${c.city!.name} · ${c.city!.pop}/${populationGoal(g,c)} pop.</h3><small>${note}</small></div>
    <div class="row">${button('city', 'City', 'compact')}${button('cancelPlan', 'Done', 'compact gold')}</div>
    ${bonus ? '<div class="row free-bonus"><small>Free bonus</small>' + button('industry', '+1 income', 'compact') + button('watch', '+2 sight', 'compact') + '</div>' : ''}`)
    return
  }
  if (destination >= 0 && u && turn) {
    const d = g.cells[destination],
      gain = fieldStops(g,d,u) ? 'Minefield · Ends this unit’s turn. No damage.'
        : d.field !== undefined ? 'This unit can cross the minefield freely.'
        : d.chest
        ? 'Collect ' + (has(g, p, 'salvage') ? 5 : 3) + ' gold.'
        : d.beacon
          ? roundLights(g.settings) ? 'Hold for 1 light at round end.' : 'Hold for 1 light on your next turn.'
          : d.city && d.owner !== p
            ? d.city.wall ? 'Break the palisade first, then hold for one more turn.' : 'Hold until your next turn to claim.'
            : u.kind === 'engineer' && growingCities(g) && r.visible.includes(d.id) && !settlementIssue(g,p,d)
              ? 'Potential city · ' + settlementSite(g,d).cost + ' gold. ' + settlementSite(g,d).benefit
            : still(u.kind)
              ? 'Moving ends this unit’s turn.'
              : d.deep
                ? 'Cross deep water.'
                : buttonOnly ? 'Choose Move to confirm.' : 'Tap the tile again to move.'
    slot.className = 'box selected'
    markup(slot, `<div class="grow"><h3>Move to ${tileName(d)}?</h3><small>${gain}${(playerSupply(r)?.remaining[d.id] ?? 0) < 0 ? ' · Outside current supply' : ''}</small></div><div class="row">${button('cancelMove', 'Cancel', 'compact')}${button('move', 'Move', 'compact gold')}</div>`)
    return
  }
  if (!c) {
    const ready = turn && !turnPlan.preview ? readyUnits(g,p)[0] : army(g, p).find((v) => !v.used && !v.moved)
    const siege = occupiedTown(g, p)
    const threat = siege ?? cities(g, p).find((city) =>
      g.units.some((v) => v.p !== p && dist(g.cells[v.at], city) <= 1),
    )
    if (
      !turn &&
      r.solo &&
      g.players[g.active].bot &&
      g.winner === null &&
      !me.out &&
      !skipToPlayer &&
      r.beat &&
      'at' in r.beat.action &&
      r.visible.includes(r.beat.action.at)
    ) {
      markup(slot, button(
        'focus-' + r.beat.action.at,
        escape(describeBeat(g, r.beat)),
        'rival-activity compact',
        false,
        'Show action on the map',
      ))
      return
    }
    const prompt =
      turnPlan.preview ? 'Private plan · Review orders before playing' :
      siege && (!r.solo || turn)
        ? turn && waitingOutSiege(g, p)
          ? siege.city!.name + ' occupied · End turn to wait'
          : siege.city!.name + ' under siege · ' + (turn ? 'Act this turn' : 'Show city')
        : turn && threat
        ? 'Defend ' + threat.city!.name + ' · hostile crew nearby'
        : guided && turn ? ''
        : turn && g.round === 1
          ? ready
            ? matchMedia('(pointer: coarse)').matches
              ? 'Tap here to select a ready unit'
              : '← → Browse units · R filters ready units'
            : army(g, p).length === 1
              ? 'Select your empty capital to train a unit'
              : 'End your turn when ready'
          : turn && g.round === 2
            ? 'Hold a city until your next turn to claim it'
            : !turn && g.winner === null && r.seats[g.active].away
              ? 'Player away · Open Players for options'
              : ''
    markup(slot, prompt
      ? `<button class="hint box" data-do="${turnPlan.preview ? 'reviewOrders' : siege ? 'focus-' + siege.id : turn ? (threat ? 'focus-' + threat.id : ready ? 'nextunit' : army(g, p).length === 1 ? 'economy' : 'help') : 'standings'}">${prompt}</button>`
      : '')
    return
  }
  let title = '',
    body = '',
    actions = '',
    portraitKey = '',
    unitHead = '',
    unitButtons = '',
    unitCare = '',
    badge = ''
  const add = (id: string, label: string, enabled = true, cls = 'gold') => {
    const item = button(id, label, 'compact ' + cls, !enabled)
    if (u && (id.startsWith('group:route:') || id.startsWith('group:unit:') || id.startsWith('group:view:'))) unitButtons += item
    else actions += item
  }
  const known = me.seen.includes(c.id) || g.winner !== null
  if (!known && !c.city && !c.beacon) {
    title = 'Uncharted territory'
    body = 'Move closer to uncover this tile.'
  } else if (u) {
    const own = u.p === p,
      rogue = u.p < 0
    title =
      (rogue ? 'Rogue' : u.sam ? 'SAM Skyguard' : troops[u.kind].name) +
      (c.terrain === 'sea' && takesLand(u.kind) ? ' · Ship' : '')
    const state = rogue
      ? 'Raiding'
      : !own
        ? escape(g.players[u.p].name)
        : u.skipTurn === g.turn ? 'Skipped' : u.used
          ? 'Done'
          : u.moved
            ? 'Moved'
            : 'Ready'
    badge = rogue ? icon('flag') : g.players[0].tint ? houseBadge(g, u.p) : shield(g.players[u.p].house, 22)
    const enemy = turnPlan.preview ? [] : targets(g, u)
    if (rogue)
      body +=
        '<br>Defend ' +
        (u.raid !== undefined ? g.cells[u.raid].city?.name || 'the city' : 'the city') +
        ' within 1 tile or lose up to 3 gold next round.'
    if (g.settings.sandbox && (me.out || !turn || !own || u.used))
      add(tracked === u.id ? 'unpin' : 'trace-' + u.id, tracked === u.id ? 'Unpin' : 'Follow unit', true, '')
    if (u.kind === 'artillery') body += '<br>' + basePower(g, u.kind) + ' power · Move or attack this turn.'
    if (hasRoster(g.settings) && special(u.kind)) {
      body += '<br>' + (u.sam ? 'SAM · +' + samBonus + ' power against visible aircraft within ' +
        samRange + ' tiles. Other targets and replies stay at range ' + replyRange(g,u) + '.' : unitNotes[u.kind])
      if(own && !shared(u.kind)) body+='<br>Sight '+ownSight(g,u)
    }
    if (hasCoverRules(g)) {
      if (shared(u.kind) || (g.settings.trial?.airCover && (u.kind === 'plane' || u.kind === 'battleship'))) {
        body += '<br>Sight ' + ownSight(g,u) + ' · Shared sight extends your reach.'
        if (own && enemy.length) body += '<br>' + spottedBy(g,u,enemy[0])
      }
      if (coverUnit(g,u.kind)) body += u.sam || !hasRoster(g.settings)
        ? '<br>Air cover · This tile and adjacent allies take 1 less damage from aircraft. Cover does not stack.'
        : '<br>Air cover does not stack.'
      else if (airShield(g,u)) body += hasRoster(g.settings)?'<br>Air cover · One less damage from aircraft.':'<br>Air cover · One less damage from Planes.'
    }
    if (own && turn && u.eraMove && u.eraSource !== undefined)
      body += '<br>' + movementProject(u.eraSource) + ' · +' + u.eraMove + ' move this turn.'
    if (u.kind === 'breaker') body += '<br>+4 power against Tanks.'
    if (u.kind === 'mage') body += '<br>Move or attack once. Mages cannot heal other units.'
    if (own && turn && !u.used && u.skipTurn !== g.turn) {
      body +=
        '<br>' +
        (u.moved ? '' : moves(g, u).size ? 'Tap blue to preview. ' : '') +
        (turnPlan.preview ? 'Attack on your turn.' : enemy.length ? (quickAttack ? 'Tap red to attack now.' : 'Tap red to preview combat.') : u.moved ? 'No enemies in range.' : '')
    }
    if (c.city && c.owner !== u.p) {
      if (!takesLand(u.kind) || rogue) body += '<br>Only a ground crew can claim a city.'
      else if (c.owner === p && occupying(c, u))
        body += turn && waitingOutSiege(g, p)
          ? '<br>No crews left. You can’t train while the city is occupied. End turn to wait.'
          : '<br>Clear ' + c.city.name + ' before ' + escape(g.players[u.p].name) + '’s next turn or lose the city.'
      else if (own) body += '<br>Hold ' + c.city.name + ' until next turn to claim it. Train one turn later.'
      else body += '<br>This crew can claim ' + c.city.name + ' on its next turn.'
    }
    if (own && u.kind === 'skyguard' && !u.sam && hasRoster(g.settings) && !turnPlan.preview && g.winner === null) {
      add('samUpgrade', 'Upgrade to SAM ' + gold(samCost), turn && !samIssue(g,p,u))
    }
    if (own && u.kind === 'engineer' && growingCities(g) && !turnPlan.preview && g.winner === null) {
      const ready = turn && !settlementReady(g,p,u)
      add('foundCity', ready ? 'Found city ' + gold(settlementSite(g,c).cost) : 'Found city', true, ready ? 'gold' : '')
    }
    if (c.quarter) body += '<br>Neighborhood · 1 move. Friendly crews recover 1 extra HP when resting.'
    if (c.city && c.owner === p) {
      add('city', c.city.name, true, '')
      if (turn && sites(g, c, p).size) add('plan', 'Plan tiles', true, 'gold')
      if (c.city.securing) body += '<br>Securing city · move the crew off to train next turn.'
    }
    if (own && freeSite(g, c, p) && (sites(g, territory(g, c)!, p).has(c.id) || growthCities(g, c, p).length)) add('resource', 'Develop', turn)
    if (c.beacon && c.owner === p) body += '<br>Beacon held · +1 light next turn'
    if (c.work) body += '<br>' + works[c.work].name + ' · ' + workSummary(g,c)
    if (own && g.settings.strongholds && !me.out && g.winner === null) {
      title += ' #' + u.id
      const direct = groupFor(g,p,u.id)
      if (turn && !turnPlan.preview && (!direct || direct.members.length > 1))
        add('group:route:' + u.id, 'Route', true, 'squad-link')
      if (direct) {
        body += '<br>' + groupName(direct) + (direct.division ? ' · ' + modeLabel[direct.division.mode] : ' · ' + direct.members.length + ' selected')
        if (direct.job === 'move' || direct.job === 'capture') {
          const goal = g.cells[direct.targets[0]]
          if (goal) body += ' · ' + jobs[direct.job] + ' ' +
            (goal.city ? escape(goal.city.name) : '(' + goal.q + ', ' + goal.r + ')') +
            (direct.targets.length > 1 ? ' +' + (direct.targets.length - 1) : '')
        }
        if (direct.division?.roe) body += ' · Division ROE · ' + policies[direct.fire]
        if (turn && !turnPlan.preview) add('group:view:' + direct.id, direct.division ? 'Division' : 'Orders', true, 'squad-link')
      } else if (turn && !turnPlan.preview) add('group:unit:' + u.id, 'Group', true, '')
      if (turn && !turnPlan.preview && !supportOnly(u.kind)) add('group:engage:'+u.id, direct?.division?.roe?'Personal ROE':u.engagement==='auto'?'Auto-engage':u.engagement==='return'?'Return only':'ROE',true,u.engagement?'squad-link':'')
      if (c.work === 'fob' && g.cells[c.built!]?.owner === p) add('keep:field:' + c.id,'Base',true,'')
      else if (turn && !workIssue(g,c,p,'fob')) add('keep:field:' + c.id,'Build FOB',true,'')
    }
    const tint = playerTint(g,u.p)
    const team = !own && !rogue ? '<span class="unit-owner">' + state + '</span>' : ''
    const status = team || '<span class="unit-state' + (own && !u.used ? ' active' : '') + '">' + state + '</span>'
    portraitKey = [u.kind,c.terrain === 'sea',tint.color,tint.shadow,tint.doctrine,!!u.sam].join(':')
    unitHead = `<div class="unit-name"><h3>${title}</h3></div>
      <div class="unit-colors">${badge}</div>
      <div class="unit-stats"><span aria-label="${u.hp} of ${maxHp(g,u)} health">${icon('heart')} ${u.hp}/${maxHp(g,u)}</span>
        <span>Move ${rogue ? 0 : stride(g,u)}</span><span>${supportOnly(u.kind) ? u.kind==='recovery' ? '+1 rest' : 'Sight '+ownSight(g,u) : u.sam ? 'Air '+samRange+' · Other '+range(g,u) : 'Range '+range(g,u)}</span>${status}</div>`
    if (own) unitCare = careHint(g, u)
  } else if (c.city) {
    title = c.city.name + ' · Lv ' + level(c)
    badge =
      c.owner !== null
        ? g.players[0].tint
          ? houseBadge(g, c.owner)
          : shield(g.players[c.owner].house, 30)
        : icon('castle')
    if (c.owner === p) {
      body = cityInfo(g, c)
      if (g.settings.strongholds && queueSummary(g,p,c)) body += '<br>' + queueSummary(g,p,c)
      if (level(c) >= 2 && !c.city.watch && !c.city.industry) add('city', 'Choose bonus', turn)
      else add('city', 'Manage city')
      if (turn && sites(g, c, p).size) add('plan', 'Plan tiles', true, '')
      if (!c.city.trained && !c.city.securing) add('train', 'Train', turn)
    } else
      body =
        (c.owner === null ? 'Independent' : escape(g.players[c.owner].name)) +
        (c.remembered ? ' · Last seen. Return to check control.' : ' · Occupy until your next turn to claim.')
  } else if (c.beacon) {
    title = 'Beacon · ' + modes[g.settings.mode][0]
    badge = icon('beacon')
    body = (c.owner === null ? 'Unclaimed' : escape(g.players[c.owner].name)) + ' · ' + beaconGuide(g)
  } else if (c.chest) {
    title = tileName(c)
    body = 'Move here to collect ' + (has(g, p, 'salvage') ? 5 : 3) + ' gold.'
    badge = icon('chest')
  } else {
    const b = territory(g, c)
    title = tileName(c) + (c.biome ? ' · ' + regionNames[c.biome] : '')
    if (c.field !== undefined) {
      body = c.fieldOwner === p ? 'Your vehicles pass freely.' : 'Stops hostile land vehicles for this turn.'
    } else if (c.quarter) {
      body = 'Streets cost 1 move. Friendly crews recover 1 extra HP when resting here. Building here replaces the neighborhood.'
      if (b?.city && b.owner === p) add('switchCity-' + b.id, b.city.name, true, '')
    } else if (c.work) {
      body = workSummary(g,c)
      const home = g.cells[c.built!]
      if (home?.owner === p) {
        if (c.work === 'fob') add('keep:field:' + c.id,'Recruit')
        add('keep:build:' + home.id,home.city!.name,true,'')
      }
    } else if (c.district) {
      body =
        c.district === 'market'
          ? b?.owner === p
            ? marketIncome(g, b)
              ? 'Earning ' + marketIncome(g, b) + ' gold per turn.'
              : 'Blockaded · no income.'
            : 'Earns up to 3 gold per turn.'
          : 'Protects adjacent crews. Reveals nearby tiles.'
    } else if (c.resource) {
      const info = resources[c.resource]
      body =
        c.built !== undefined
          ? 'Developed' + (b?.city ? ' for ' + b.city.name : '') + '.'
          : !b || b.owner !== p
            ? 'Outside your borders. Claim or grow a nearby city.'
            : b.city!.pop >= 5
              ? growingCities(g) ? 'This city has finished resource growth. Check its population in Manage city.' : b.city!.name + ' is at maximum population.'
              : '+' +
                Math.min(info[2], 5 - b.city!.pop) +
                ' population for ' +
                b.city!.name +
                (info[3] && !has(g, p, info[3]) ? ' · Needs ' + studies[info[3]][0] : '')
    } else {
      body =
        travel(g, c, p) +
        (travel(g, c, p) > 1 ? ' moves' : ' move') +
        (c.deep
          ? has(g, p, 'sailing')
            ? ' · Sailing learned.'
            : ' · Sailing cuts the cost to 1.'
          : c.terrain === 'sea'
            ? ' · Crews sail automatically.'
            : c.terrain === 'wood'
              ? ' · Reduces damage by 1.'
              : '')
    }
    if (c.remembered) body += ' · Last seen'
    else if (b?.owner === p && b.city && !body.includes(b.city.name))
      body += ' · Your territory · ' + escape(b.city.name)
    else if (c.control != null && c.control !== p && g.players[c.control])
      body += ' · ' + escape(g.players[c.control].name) + ' territory'
    if (b?.owner === p && freeSite(g, c, p) && (sites(g, b, p).has(c.id) || growthCities(g, c, p).length)) add('resource', 'Develop', turn)
  }
  if (known && g.settings.minefields && g.settings.strongholds && modern(g)) {
    if (c.field !== undefined) {
      if (u) body += '<br>Minefield · ' + (c.fieldOwner === p ? 'Friendly' : 'Vehicle stop')
      if (!c.remembered && g.winner === null && !me.out) {
        const ready = fieldClearers(g,c,p).length > 0
        add('inspectField', ready ? 'Clear field' : 'Field info', true, ready && turn ? 'gold' : '')
      }
    } else if (turn && !u && !c.remembered && fieldSite(g,c,p) &&
        !me.production?.some(q => q.items.some(order => order.at === c.id))) {
      add('inspectField','Minefield ' + gold(fieldCost),true,'')
    }
  }
  if (unitHead && u) {
    // Header, context and controls span the same width. Never split a stat
    // across lines or center the house number against multiline help text.
    const lines = body.split('<br>').map(text => text.trim()).filter(Boolean)
    if (u.p === p && playerSupply(r)) lines.push(supplyLine(r, u.at))
    if (c.city?.wall) lines.push(icon('castle') + ' Palisade delays capture by 1 turn.')
    const info = lines.length ? '<div class="unit-notes">' + lines.map(t => '<span>' + t + '</span>').join('') + '</div>' : ''
    const keys = turn && u.p === p && !turnPlan.preview ? unitNav.card(g,p,u) : ''
    const buttons = unitButtons + actions
    const controls = buttons ? '<div class="row unit-actions">' + buttons + '</div>' : ''
    // The siege shortcut promises a time-sensitive instruction on the first tap.
    const folded = !keys && !(c.owner === p && occupying(c, u))
    const label = unitCare ? 'Unit details and recovery' : 'Unit details'
    const face = folded && (info || unitCare)
      ? `<button type="button" class="unit-portrait" data-portrait="${portraitKey}" data-do="unitMore"
          aria-expanded="false" aria-label="${label}" title="${label}"></button>`
      : `<div class="unit-portrait" data-portrait="${portraitKey}" aria-hidden="true"></div>`
    slot.className = 'box selected unit-card' + (folded ? ' quiet-card' : '')
    markup(slot, '<div class="left unit-header">' + face + unitHead + square('deselect', 'Deselect', 'close') + '</div>' +
      keys + (unitNav.active ? '' : info + unitCare + controls))
    slot.querySelector('[data-do="unitMore"]')?.setAttribute('aria-expanded', 'false')
    placeUnitCard(element('actionbar'), slot)
    const portrait = slot.querySelector<HTMLElement>('.unit-portrait')!
    if (!portrait.firstChild)
      portrait.append(unitSprite(g.players[u.p]?.house ?? -1, u.kind, c.terrain === 'sea', playerTint(g,u.p), undefined, u.sam))
    return
  }
  if (c.city?.wall) body += '<br>Palisade · one extra turn before capture.'
  slot.className = 'box selected'
  markup(slot, `<div class="row left grow"><div class="badge">${badge}</div><div class="grow"><h3>${title}</h3><small>${body}</small></div></div>${actions ? '<div class="row">' + actions + '</div>' : ''}${square('deselect', 'Deselect', 'close')}`)
}
// Each option refers to a specific tile and, for clearing, a chosen ready unit.
function fieldPanel() {
  const {g,p,me,c,turn} = current()
  if (!c || c.remembered) return close()
  if (c.field === undefined) {
    const home = fieldSite(g,c,p)
    if (!home?.city) return close()
    return overlay('siteField', 'Build minefield', `<div class="stack">
      <div class="row"><h3>${escape(home.city.name)}</h3>${gold(me.gold)}</div>
      <p>Enemy Tanks, Tank destroyers and Artillery stop here for the turn. They lose no HP. Other units pass freely.</p>
      <small>One per city. It stays until a ground unit spends its turn clearing it or the city changes hands.${c.resource ? ' Clear it before developing this resource.' : ''}</small>
      <div class="row equal">${button('close','Cancel')}${button('placeField-' + c.id,(turnPlan.preview ? 'Plan ' : 'Build ') + gold(fieldCost),'gold',!turn || me.gold < fieldCost)}</div></div>`)
  }
  const list = fieldClearers(g,c,p)
  const owner = c.fieldOwner === p ? 'Your house' : escape(g.players[c.fieldOwner!]?.name ?? 'Unknown')
  const options = turn ? list.map(u => button('clearField-' + u.id + '-' + c.id,
      'Clear with ' + troops[u.kind].name + ' #' + u.id + ' · ' + u.hp + ' HP','gold')).join('') : ''
  overlay('clearField','Minefield',`<div class="stack"><h3>${owner}</h3>
    <p>Hostile land vehicles stop here for the turn. Other units pass freely.</p>
    <small>Clearing costs no gold and uses one ground unit’s whole turn. Choose a ready unit here or on an adjacent tile.</small>
    ${options || '<small>' + (!turn ? 'Wait for your turn.' : 'No eligible unit. Check the tile for an enemy or an active truce.') + '</small>'}
    ${button('close','Back to map')}</div>`)
}
function settlementPanel() {
  const { g, p, c, u, turn, me, r } = current()
  if (!u || u.p !== p || u.kind !== 'engineer' || !growingCities(g) || turnPlan.preview) return close()
  const site = settlementSite(g,c)
  const issue = turn ? settlementReady(g,p,u) : 'Wait for your turn.'
  const clear = !settlementIssue(g,p,c)
  const options = turn && !clear ? [...moves(g,u).keys()].map(at => g.cells[at])
    .filter(d => r.visible.includes(d.id) && !settlementIssue(g,p,d))
    .sort((a,b) => dist(c,a) - dist(c,b) || a.id - b.id).slice(0,3) : []
  const sites = options.map(d => button('siteMove-' + d.id,
    'Preview ' + bearing(c,d) + ' · ' + dist(c,d) + ' · ' + tileName(d) + ' ' + gold(settlementSite(g,d).cost),'compact')).join('')
  overlay('settlement','Found city',
    '<div class="stack"><div class="row"><h3>' + escape(tileName(c)) + '</h3>' + gold(me.gold) + '</div>' +
    (clear ? '<p>' + site.benefit + (site.coastal ? ' The coast gives access to ships.' : '') + '</p>' +
      '<small>Your Engineer becomes the settlement. It claims nearby land now and can train next turn.</small>' : '') +
    (issue ? '<p>' + issue + '</p>' : '') +
    (clear ? button('settle-' + u.id + '-' + c.id + '-' + g.turn,'Found city for ' + gold(site.cost),'gold',!!issue) : '') +
    (sites ? '<small>Nearby possibilities · Check the site after moving.</small>' + sites : '') +
    '<small>Choose open land at least 3 tiles from all cities. Grassland adds 1 population, woods cost 4 gold instead of 6, and hills start with a palisade. One new city per turn.</small>' +
    button('close','Back to map','compact') + '</div>')
}
function cityInfo(g: Game, c: Cell) {
  const b = c.city!
  const gain = cityGrowth(g,c)
  return `+${yieldGold(g, c)} gold · ${b.pop}/${populationGoal(g,c)} population${gain ? ' · +' + gain + ' next turn' : ''}${b.securing ? ' · Train next turn' : b.trained ? ' · Trained' : ''}`
}
function bearing(city: Cell, c: Cell) {
  const q = c.q - city.q,
    r = c.r - city.r
  const index = (Math.round((Math.atan2(q + r, q - r) * 4) / Math.PI) + 8) % 8
  return ['East', 'Southeast', 'South', 'Southwest', 'West', 'Northwest', 'North', 'Northeast'][index]
}
function manage(recoveryReceipt = '') {
  const { g, p, c, me, turn } = current()
  if (!c?.city || c.owner !== p) return
  const available = sites(g, c, p)
  const productionIssue = cityProductionIssue(g, c)
  const b = c.city
  const owned = cities(g, p)
  const index = owned.findIndex((t) => t.id === c.id)
  const other = (by: number) => owned[(index + by + owned.length) % owned.length]
  const prev = other(-1),
    next = other(1)
  const local = nearby(g, c)
  const market = local.find((site) => site.district === 'market' && site.built === c.id)
  const tower = local.find((site) => site.district === 'tower' && site.built === c.id)
  const districts = [
    market ? (marketIncome(g, c) ? 'Market +' + marketIncome(g, c) + ' gold' : 'Market blockaded') : '',
    tower ? 'Watchtower' : '',
    b.factory ? 'Factory +1 gold' : '',
    b.wall ? 'Palisade' : '',
    ...local.filter(site => site.work && site.built === c.id).map(site => works[site.work!].name),
    b.industry ? 'Income bonus' : b.watch ? (hasCoverRules(g) ? 'Sight + radar' : 'Sight bonus') : '',
  ]
    .filter(Boolean)
    .join(' · ')
  const needsBonus = level(c) > 1 && !b.industry && !b.watch
  const bonus = needsBonus
    ? `<div class="city-bonus"><small>Free bonus</small>${button('industry', '+1 income', 'compact gold', !turn)}${button('watch', '+2 sight', 'compact gold', !turn)}</div>
       <small>Gain 1 extra gold per turn or see ${has(g, p, 'trails') ? '5 tiles instead of 3' : '4 tiles instead of 2'} away. Sight leaves your borders unchanged.</small>`
    : ''
  const options = [...available]
    .filter(([, grow]) => grow)
    .map(([at]) => {
      const tile = g.cells[at],
        [name, , gain, tech] = resources[tile.resource!]
      const cost = harvestCost(g, tile, c)
      const locked = tech && !has(g, p, tech)
      const add = Math.min(gain, 5 - b.pop)
      const required = tech && locked ? studies[tech][0] : ''
      const where = bearing(c, tile) + ' · ' + dist(c, tile) + (dist(c, tile) === 1 ? ' tile' : ' tiles')
      const action = locked ? 'study-' + tech : 'build-' + at
      const label = locked ? 'Learn ' + required : 'Build ' + name + ' · ' + where + ' · ' + cost + ' gold'
      const content = locked ? required : 'Build ' + gold(cost)
      const info = `<div class="quick-site" data-site="${at}"><span class="site-art" aria-hidden="true"></span>
      <div class="grow"><h3>${name} <b>+${add}</b></h3><small>${where}</small></div>
      ${button(action, content, 'compact ' + (locked ? '' : 'gold'), !turn || (!locked && (!!productionIssue || me.gold < cost)), label)}</div>`
      return { info, rank: (locked ? 100 : 0) + cost, at }
    })
    .sort((a, b) => a.rank - b.rank || a.at - b.at)
  const expanded = !!shade.querySelector('.city-building details[open]')
  const list = options
    .slice(0, 3)
    .map((o) => o.info)
    .join('')
  const more =
    options.length > 3
      ? `<details ${expanded ? 'open' : ''}><summary>${options.length - 3} more ${options.length === 4 ? 'site' : 'sites'}</summary>${options
          .slice(3)
          .map((o) => o.info)
          .join('')}</details>`
      : ''
  const limit = populationGoal(g,c)
  const floor = b.pop === populationLimit(g) ? 0 : populationFloor(c)
  const size = b.pop === populationLimit(g) ? 5 : limit - floor
  const population = Array.from(
    { length: size },
    (_, i) => '<i class="' + (i < b.pop - floor ? 'filled' : '') + '"></i>',
  ).join('')
  const navigation =
    owned.length < 2
      ? ''
      : `<div class="town-switch">${square('switchCity-' + prev.id, 'Previous city · ' + prev.city!.name, 'next')}<small>City ${index + 1} of ${owned.length}</small>${square('switchCity-' + next.id, 'Next city · ' + next.city!.name, 'next')}</div>`
  const trainText = b.securing
    ? 'Train next turn'
    : b.trained
      ? 'Trained this turn'
      : on(g, c.id)
        ? 'Move unit to train'
        : 'Train a unit'
  const patients = recoveryTargets(g, c, p)
  const bill = patients.length * recoveryCost
  const individual = !!me.eraPlan && patients.length > 1
  const healing = patients.reduce((n, u) => n + recoveryHP(g, u), 0)
  const factoryReason = productionIssue || (b.securing ? 'Available next turn after the city is secured.'
    : !turn ? 'Build on your turn or use Plan ahead.'
    : me.gold < 6 ? 'Need ' + (6 - me.gold) + ' more gold.'
    : 'No research needed.')
  const factory = hasWorks(g) && !b.factory
    ? '<div class="city-factory">' + button('factory', 'Build factory ' + gold(6), 'compact', !turn || me.gold < 6 || !!b.securing || !!productionIssue) +
      '<small><strong>' + factoryReason + '</strong> +1 gold per turn. Unlocks Artillery, Planes and coastal Battleships.</small></div>'
    : ''
  const housing = !options.length && canHouse(g, c, p)
  const gain = cityGrowth(g,c)
  const blocks = local.filter(t => t.quarter && territory(g,t)?.id === c.id).length
  const hint = growingCities(g) && b.pop >= 5
    ? (b.pop >= populationLimit(g) ? 'Metropolis · Maximum population.' :
        gain ? '+' + gain + ' population each turn. Level ' + (level(c)+1) + ' in ' + Math.ceil((limit - b.pop)/gain) + ' turn(s).' :
          'Growth resumes when the city is secure.') +
      (gain === 1 && limit - b.pop > 1 ? ' A windmill plus a local orchard or fishery doubles growth.' : '') +
      ' Neighborhoods ' + blocks + '/' + Math.max(0,level(c)-3) + ' · One can grow on open land per turn from level 4.'
    : housing
    ? ''
    : !available.size
      ? b.pop === 5
        ? 'Full population. All building sites are in use.'
        : 'No open tiles in this city.'
      : b.pop >= 5
        ? 'Full population. Plan tiles to place a district.'
        : !options.length
          ? 'Plan tiles to place a district.'
          : ''
  overlay(
    'city',
    b.name,
    `<div class="stack city-building">${navigation}
    <div class="city-overview"><div class="row"><h3>Level ${level(c)} <em>+${yieldGold(g, c)} gold / turn</em></h3>${gold(me.gold)}</div>
    <div class="row"><div class="pop-meter">${population}</div><small>${b.pop + '/' + limit + ' population'}</small></div>
    ${districts ? '<small class="city-assets">' + districts + '</small>' : ''}</div>
    ${bonus}
    ${g.settings.strongholds ? '<div class="keep-city-actions">' + button('keep:build:' + c.id, 'Buildings', 'compact green') +
      button('keep:queue:' + c.id, 'Production queue', 'compact') + '</div>' +
      (queueSummary(g,p,c) ? '<small>' + queueSummary(g,p,c) + '</small>' : '') : ''}
    <div class="row city-main">${button('plan', icon('center') + ' Plan tiles', 'gold', !turn || !available.size)}${button('train', trainText, '', !turn || !!on(g, c.id) || b.trained || !!b.securing)}</div>
    ${productionIssue ? `<small>${productionIssue}</small>` : ''}
    ${hint ? '<small>' + hint + '</small>' : ''}
    ${factory}
    ${
      housing
        ? `<div class="quick-site housing-site" data-site="${c.id}"><span class="site-art" aria-hidden="true"></span>
      <div class="grow"><h3>Housing <b>+1 pop.</b></h3><small>${me.gold < housingCost ? 'Need ' + (housingCost - me.gold) + ' more gold.' : 'Grow without a resource tile.'}</small></div>
      ${button('housing', 'Build ' + gold(housingCost), 'compact gold', !turn || !!productionIssue || me.gold < housingCost, 'Build housing · +1 population · ' + housingCost + ' gold')}</div>`
        : ''
    }
    ${recoveryReceipt}
    ${
      individual
        ? `<div class="recover-site recovery-list">
        <div class="row fill"><h3>Recovery</h3>${button('recover', 'Heal all ' + gold(bill), 'compact gold',
          !turn || me.gold < bill, 'Heal all ' + patients.length + ' crews for ' + bill + ' gold')}</div>
        ${patients.map(u => '<div class="row fill"><small>' + recoveryLine(g, u) + '</small>' +
          button('recover-' + u.id, 'Heal ' + gold(recoveryCost), 'compact', !turn || me.gold < recoveryCost,
            'Heal ' + recoveryLine(g, u) + ' for ' + recoveryCost + ' gold') + '</div>').join('')}</div>`
        : patients.length
        ? `<div class="quick-site recover-site"><span class="site-art" aria-hidden="true">${icon('heart')}</span>
      <div class="grow"><h3>Recovery <b>+${healing} HP</b></h3><small>${patients.map(u => recoveryLine(g, u)).join('<br>')}<br>${me.gold < bill ? 'Need ' + (bill - me.gold) + ' more gold.' : 'once per crew per round'}</small></div>
      ${button('recover', 'Heal ' + gold(bill), 'compact gold', !turn || me.gold < bill, 'Recover ' + patients.map(u => recoveryLine(g, u)).join(', ') + ' · ' + bill + ' gold')}</div>`
        : ''
    }
    ${options.length ? '<div><div class="row quick-head"><h3>Quick build</h3><small>+ population</small></div>' + list + more + '</div>' : ''}
    <small>${level(c) === 1 ? 'At 2 population, borders expand and you choose a bonus.' : level(c) === 2 ? 'Reach 5 population for level 3 and more unit capacity.' : has(g, p, 'planning') ? 'Planning lets you build both a market and a watchtower here.' : 'Learn Planning to build both a market and a watchtower.'}</small></div>`,
  )
  for (const row of shade.querySelectorAll<HTMLElement>('.quick-site[data-site]')) {
    const id = Number(row.dataset.site)
    const tile = tileSprite(g, g.cells[id], false)
    row.querySelector('.site-art')!.append(tile)
    row.addEventListener('pointerenter', () => board?.preview(id))
    row.addEventListener('pointerleave', () => board?.preview(-1))
    row.addEventListener('focusin', () => board?.preview(id))
    row.addEventListener('focusout', () => board?.preview(-1))
  }
}
function training() {
  const { g, c, p, me, turn } = current()
  const full = army(g, p).length >= capacity(g, p)
  const options = trainingList(g,p,c)
    .map((k) => {
      const t = troops[k],
        cost = trainCost(g, p, k),
        locked = t.tech && !has(g, p, t.tech),
        blocker =
          needsFactory(k) && !c.city?.factory
            ? 'Factory needed'
            : hull(k) && !berth(g, c)
              ? 'No sea route'
              : ''
      return `<div class="row subtle recruit"><span class="unit-art" data-kind="${k}" aria-hidden="true"></span><div class="grow"><h3>${t.name}</h3><small>${t.hp + (has(g, p, 'drill') ? 2 : 0)} HP · ${supportOnly(k) ? (k==='recovery'?'Helps rest':'Survey')+' · '+t.move+' move' : (basePower(g,k)+Number(hull(k) && has(g,p,'fleet')))+' power · '+(t.move+Number(hull(k)&&has(g,p,'sailing')))+' move · '+t.range+' range'}${locked || blocker ? ' · ' + cost + ' gold' : ''}${special(k) ? '<br>'+unitNotes[k] : vehicleTips[k] ? '<br>' + vehicleTips[k] : k === 'mage' ? '<br>Move or attack from range. Star lore improves rest for all crews.' : k === 'corsair' ? '<br>Fast, fragile raider.' : ''}</small></div>${locked ? button('study-' + t.tech, studies[t.tech as Tech][0], 'compact') : needsFactory(k) && !c.city?.factory ? button('viewFactory', 'View factory', 'compact', false, 'Factory needed · View city') : button('train-' + k, blocker || gold(cost) + ' Train', 'compact gold', !!blocker || !turn || me.gold < cost || full)}</div>`
    })
    .join('')
  overlay(
    'train',
    'Train at ' + c.city!.name,
    `<div class="stack tight"><div class="row"><p>${army(g, p).length}/${capacity(g, p)} units</p>${gold(me.gold)}</div><small>${full ? 'Grow or capture a city to support more units.' : 'New units can move next turn.'}</small>${g.settings.strongholds ? button('keep:units:' + c.id,'Queue or repeat units','compact') : ''}${hasRoster(g.settings) ? trainingFilters() : ''}${options}</div>`,
  )
  for (const node of shade.querySelectorAll<HTMLElement>('.unit-art')) {
    const kind = node.dataset.kind as Kind
    node.append(unitSprite(me.house, kind, hull(kind), playerTint(g, p)))
  }
}
function resource(at = chosen, preferred = planning) {
  const { g, turn, me, p } = current()
  const c = g.cells[at], home = c && territory(g, c)
  if (!turn || !home?.city || home.owner !== p || !freeSite(g, c, p)) return
  const eligible = growthCities(g, c, p)
  const choices = eligible.includes(home) ? eligible : [home, ...eligible]
  const city = choices.find((v) => v.id === preferred) ?? eligible[0] ?? home
  if (!city.city) return
  const picker = choices.length > 1 ? select('project-city', 'Develop for', String(city.id),
    Object.fromEntries(choices.map((v) => [v.id, escape(v.city!.name) + ' · ' + v.city!.pop + '/' + populationGoal(g,v) + ' pop.']))) : ''
  const productionIssue = cityProductionIssue(g, city)
  projectTile = at
  projectCity = city.id
  board!.preview(at)
  const section = (title: string, desc: string, btn: string) =>
    `<div class="row subtle${g.settings.strongholds ? ' keep-resource' : ''}"><div class="grow"><h3>${title}</h3><small>${desc}</small></div>${btn}</div>`
  const reservation = me.production?.find(q => q.items.some(o => o.at === at))
  const queueButton = (action: string) => !g.settings.strongholds || turnPlan.preview ? '' :
    reservation ? button('keep:queue:' + reservation.at,'Queued','compact') :
      button('keep:' + action,'+ Queue','compact')
  const development = (action:string, order:string) => action + queueButton(order)
  let options = ''
  if (c.resource && city.city.pop < 5) {
    const [label, , growth, tech] = resources[c.resource],
      cost = harvestCost(g, c, city)
    const n = Math.min(5 - city.city.pop, growth)
    options += section(
      label,
      '+' + n + ' population' + (tech && !has(g, p, tech) ? ' · Needs ' + studies[tech][0] : ''),
      tech && !has(g, p, tech)
        ? button('study-' + tech, 'Research', 'compact')
        : development(button('build-' + at, 'Build ' + gold(cost), 'compact gold', !!productionIssue || me.gold < cost), 'harvest:' + at + ':' + city.id),
    )
  }
  const market = city === home && districtChoice(g, city, 'market'),
    tower = city === home && districtChoice(g, city, 'tower')
  const value = marketValue(g, c, city)
  const adjacent = g.cells.filter((b) => b.built === city.id && !b.district && !b.work && dist(b, c) === 1).length
  const projected =
    '+' +
    value +
    ' gold per turn · ' +
    (adjacent === 0 ? 'No adjacent harvests' : adjacent + ' nearby harvest' + (adjacent > 1 ? 's' : '')) +
    (value === 3 ? ' · Maximum' : ' · Up to 3')
  if (market)
    options += section(
      'Market',
      projected,
      development(button('market-' + at, 'Build ' + gold(4), 'compact gold', !!productionIssue || me.gold < 4), 'district:' + at + ':market:' + city.id),
    )
  if (tower)
    options += section(
      'Watchtower',
      '3 sight. Friendly crews within 1 tile take 1 less damage.',
      development(button('tower-' + at, 'Build ' + gold(4), 'compact gold', !!productionIssue || me.gold < 4), 'district:' + at + ':tower:' + city.id),
    )
  if (g.settings.strongholds && city === home) for (const work of workKinds) {
    if (work === 'fob' || workIssue(g,c,p,work)) continue
    const {name,tip,cost} = works[work]
    const income = work === 'mill' || work === 'harbor' ? ' Here +' + workValue(g,c,work) + ' gold per turn.' : ''
    const buy = button('keep:raise:' + at + ':' + work,'Build ' + gold(cost),'compact gold',me.gold < cost)
    options += '<div class="keep-project"><span class="keep-art" aria-hidden="true" data-work-art="' + work + '"></span>' +
      '<div class="keep-grow"><h3>' + name + '</h3><small>' + tip + income + '</small></div>' +
      '<div class="keep-choices">' + development(buy,'work:' + at + ':' + work + ':' + city.id) + '</div></div>'
  }
  const warning =
    market || tower
      ? '<small>Each city has one district slot until level 3 with Planning.' +
        (c.resource ? ' Building a district replaces this resource permanently.' : '') +
        '</small>'
      : ''
  overlay(
    'resource',
    tileName(c) + ' · ' + city.city.name,
    `<div class="stack">${picker}<div class="row"><p>Choose a project</p>${gold(me.gold)}</div>${productionIssue ? `<small>${productionIssue} Queued orders wait until the city is ready.</small>` : ''}${options}${warning}${button('close', 'Back to map', 'compact')}</div>`,
  )
  if (g.settings.strongholds) paintInsignia(shade,g,p)
}
function study(target?: Tech) {
  const { g, p, me, turn } = current()
  const paths = ['Commerce', 'Navigation', 'Exploration', 'Command', 'Raiding', 'Agriculture']
    .map((name, i) => {
      const nodes = (Object.keys(studies) as Tech[])
        .slice(i * 3, i * 3 + 3)
        .map((t) => {
          const [title, , prev, desc] = studies[t],
            known = has(g, p, t),
            can = has(g, p, prev),
            cost = price(g, p, t),
            discount = researchDiscount(g, p, t)
          return `<button class="skill ${known ? 'learned' : can ? 'available' : 'locked'}" data-do="tech-${t}" ${!turn || known || !can || cost > me.gold ? 'disabled' : ''}><span class="row fill"><span class="display">${title}</span>${known ? icon('check') : gold(cost)}</span>${!known && discount ? `<small>Libraries save ${discount} gold on this discovery.</small>` : ''}<small>${t === 'masonry' ? '<strong>Mining</strong> · Mines on ore add 2 population. Your cities take 1 less damage.' : desc}${modern(g) && t === 'drill' ? ' Unlocks Tank destroyers.' : modern(g) && t === 'steel' ? ' Unlocks Tanks.' : hasWorks(g) && t === 'sailing' ? ' Enables Battleships at coastal factories.' : ''}${hasRoster(g.settings) ? unitResearch(t) : ''}</small></button>`
        })
        .join('')
      return '<section class="stack tight"><h3>' + name + '</h3>' + nodes + '</section>'
    })
    .join('')
  overlay(
    'study',
    'Research',
    `<div class="stack">${eraProjects(g, p, turn && !turnPlan.preview && !turnPlan.sending && !me.out)}${me.eraPlan ? '<details class="study-help"><summary>Research costs and factories</summary>' : ''}<small class="industry-guide"><strong>Starting units · ${eras[g.settings.era || 'classic']}</strong>${g.settings.minefields ? ' · Minefields on' : ''}<br>${!modern(g) ? 'Tanks and factories are off in this match.' : hasWorks(g) ? 'Steel unlocks Tanks. Build factories in Manage city for 6 gold.' : 'Steel unlocks Tanks. Factories are off in this match.'}</small><div class="row"><small>Learn each path in order. Each extra city adds 1 gold.${g.settings.strongholds ? ' Each Library subtracts 1 gold, down to a minimum of 2 gold per discovery.' : ''}</small>${me.eraPlan ? '' : gold(me.gold)}</div>${me.eraPlan ? '</details><div class="row fill"><strong>Studies · ' + me.tech.length + '/' + Object.keys(studies).length + '</strong>' + gold(me.gold) + '</div>' : ''}<div class="paths">${paths}</div></div>`,
    true,
  )
  if (target && Object.hasOwn(studies, target)) {
    const goal = shade.querySelector<HTMLElement>('[data-do="tech-' + target + '"]')
    goal?.classList.add('skill-goal')
    goal?.closest('section')?.scrollIntoView({ block: 'center' })
  }
}
function preview(u: Unit, v: Unit) {
  board?.previewBattle(u, v)
  const { g } = current(),
    hit = damage(g, u, v),
    counter =
      hit < v.hp && dist(g.cells[u.at], g.cells[v.at]) <= replyRange(g, v)
        ? damage(g, { ...v, hp: v.hp - hit }, u)
        : 0
  const uncovered = hasCoverRules(g) && wing(u.kind) ?
    damage(g,u,{...v,airShield:false}) : hit
  const report = hasCoverRules(g) ?
    '<div class="sky-report"><strong>'+spottedBy(g,u,v)+'</strong>' +
    '<span>Distance ' + dist(g.cells[u.at],g.cells[v.at]) + ' · Sight ' + ownSight(g,u) + ' · Range ' + range(g,u,v) + '</span>' +
    (samAgainst(u,v) ? '<b>SAM · +' + samBonus + ' power against aircraft</b>' : '') +
    (uncovered>hit ? '<b>Anti-air · '+uncovered+' → '+hit+' damage</b>' :
      hull(u.kind) && airShield(g,v) ? (hasRoster(g.settings)?'<b>Air cover only affects aircraft.</b>':'<b>Air cover only affects Planes.</b>') : '') + '</div>' : ''
  const side = (a: Unit, d: number) =>
    `<div class="stack tight center subtle"><div class="face-off" aria-hidden="true"></div><h3>${a.p < 0 ? 'Rogue' : a.sam ? 'SAM Skyguard' : troops[a.kind].name}</h3><span>${icon('heart')} ${a.hp} → ${Math.max(0, a.hp - d)}</span></div>`
  overlay(
    'fight',
    'Combat preview',
    `<div class="stack"><div class="row equal">${side(u, counter)}${side(v, hit)}</div>${report}${(u.kind === 'breaker' && v.kind === 'tank') || (v.kind === 'breaker' && u.kind === 'tank') ? '<small>Tank destroyer · +4 power against Tanks</small>' : ''}<p>${hit >= v.hp ? 'You will defeat this unit.' : counter ? 'Their counterattack will deal ' + counter + ' damage.' : 'They cannot strike back at this distance.'}</p>${button('attack-' + v.at, 'Attack', 'red')}
    <label class="instant-combat"><input type="checkbox" id="quick-attack" aria-describedby="attack-hint" ${quickAttack ? 'checked' : ''}>
      <span>Quick attack<small id="attack-hint">${attackHint()}</small></span></label></div>`,
  )
  for (const [i, slot] of shade.querySelectorAll<HTMLElement>('.face-off').entries()) {
    const piece = i ? v : u
    slot.append(
      unitSprite(
        g.players[piece.p]?.house ?? -1,
        piece.kind,
        g.cells[piece.at].terrain === 'sea',
        playerTint(g, piece.p),
        i ? 4 : 0,
        piece.sam,
      ),
    )
  }
}
function economy() {
  const { g, p, me } = current()
  const owned = cities(g, p)
    .map((c) => {
      const patients = recoveryTargets(g, c, p)
      const actions = [
        canHouse(g, c, p) ? 'Housing · ' + housingCost + ' gold' : '',
        patients.length ? 'Recovery · ' + (g.players[p].eraPlan && patients.length > 1
          ? recoveryCost + ' gold each' : patients.length * recoveryCost + ' gold') : '',
      ].filter(Boolean)
      return `<div class="row subtle kingdom-row"><button class="locate-city" aria-label="Find ${c.city!.name} on map" data-do="focus-${c.id}">${icon('center')}</button><button class="row fill" data-do="manage-${c.id}"><span class="grow"><span class="display">${c.city!.name} · Lv ${level(c)}</span><br><small>${cityInfo(g, c)}</small>${actions.length ? '<br><small class="city-assets">' + actions.join(' · ') + '</small>' : ''}</span>${icon('next')}</button></div>`
    })
    .join('')
  overlay(
    'economy',
    'Your kingdom',
    `<div class="stack"><div class="row">${g.players[0].tint ? houseBadge(g, p) : shield(me.house)}<h2 class="grow">${houses[me.house].name}</h2>${gold(me.gold)}</div><p>Income +${income(g, p)} gold per turn · ${army(g, p).length}/${capacity(g, p)} units</p>${owned}<small>Grow or claim cities to increase income and support more units.</small></div>`,
  )
}
const paceLabels: Record<Settings['pace'], string> = {
  open: 'No limit', blitz: '1 minute', live: '2 minutes', long: '3 minutes', quick: 'Fast start', daily: '24 hours',
}
function canExpand(r: View) {
  return mayPlan(r) && r.host === r.you && !r.paceVote &&
    frontierRadius(r.settings, r.seats.length, r.game.radius)>0
}
function guestBots(r: View) {
  if (!mayPlan(r) || r.host !== r.you || r.paceVote) return []
  const players = r.game.players
  return r.seats.filter(s => s.bot && !s.canReturn && players[s.id]?.bot && !players[s.id].out)
}
function frontierSize(r: View) {
  if (!r.game) return 'Vast'
  const side = 2 * frontierRadius(r.settings, r.seats.length, r.game.radius) + 1
  return 'Vast ' + side + ' × ' + side
}
const frontierGrant = (s: Settings) => fullStart(s) ?
  'A level 2 capital with a factory and harbor, a Scout, all eight specialists and 16 gold.' :
  'A level 2 capital, a Scout, a Guard and 12 gold on new land.'
function inviteButton(r: View, style: string) {
  if (r.expansion) return ''
  const takeover = guestBots(r).length ? button('inviteBot', 'Invite guest · Take over a bot', style) : ''
  return takeover + (canExpand(r)
    ? button('expandMap', 'Invite player ' + (r.seats.length + 1) + ' · Expand to Vast', style)
    : '')
}
function pendingVotes(r: View, vote: NonNullable<View['expansion'] | View['paceVote']>) {
  const outstanding = vote.voters.filter(id => !vote.yes.includes(id))
  if (!outstanding.length) return ''
  const people = outstanding.map(id => {
    const seat = r.seats[id]
    const label = id === r.you ? 'you' : escape(seat.name)
    return label + (seat.away ? ' (away)' : '')
  })
  return '<small class="remaining-voters">Waiting for ' + people.join(', ') + ' to vote.</small>'
}
function expansionPanel(r: View) {
  const ballot = r.expansion
  if (!ballot) return inviteButton(r, 'compact green')
  const host = r.host === r.you
  const eligible = ballot.voters.includes(r.you), yes = ballot.yes.includes(r.you)
  const ready = ballot.yes.length === ballot.voters.length && ballot.joined
  const expired = !ballot.joined && ballot.expires <= Date.now() + clockDelta
  const bot = ballot.botSeat
  const status = ready ? (bot === undefined ? 'The map expands next round.' : 'The guest takes over next round.') : expired
    ? (host ? 'The guest link expired. Replace it below.' : 'The host needs to replace the expired link.')
    : ballot.joined ? (bot === undefined ? 'The guest is ready. The map expands next round once everyone agrees.'
      : 'The guest will take over next round once everyone agrees.')
      : bot !== undefined ? 'The guest must open the private link and choose Join as guest.'
      : 'The guest must open the private link and choose Join as a new player.'
  return `<section class="subtle stack tight expansion-vote">
    <h3>${escape(ballot.name)} · ${bot === undefined ? frontierSize(r) : 'Take over House ' + numberOf(bot)}</h3>
    <p>${bot === undefined ? frontierGrant(r.settings) :
      'The guest inherits ' + escape(r.seats[bot].name) + '’s cities, units, research and gold.'}</p>
    <small>${ballot.yes.length} of ${ballot.voters.length} approved · ${ballot.joined ? 'Guest ready' : 'Waiting for guest'}</small>
    <strong>${status}</strong>
    ${pendingVotes(r, ballot)}
    <small>${bot !== undefined ? 'The bot plays until the handoff. The map and turn order stay the same.' :
      'The current map stays in the center. All cities, units and turn order carry over. The guest plays last.' +
      (r.settings.mode === 'conquest' ? ' The guest adds a capital that you must also capture to win.' : '')}</small>
    ${eligible ? '<div class="row equal">' +
      (!yes ? button('approveExpansion-' + ballot.id, 'Approve', 'compact gold') : '') +
      button('rejectExpansion-' + ballot.id, host ? 'Cancel invite' : yes ? 'Withdraw approval' : 'Decline', 'compact') + '</div>' : ''}
    ${host && !ballot.joined ? button('renewExpansion-' + ballot.id, 'Replace private link', 'compact') : ''}
    </section>`
}
function expansionForm(takeover = false) {
  if (!room || room.expansion) return
  if (takeover) {
    const options = guestBots(room)
    if (!options.length) return standings()
    const choices = Object.fromEntries(options.map(s => [s.id, 'House ' + numberOf(s.id) + ' · ' + escape(s.name)]))
    return overlay('expansionForm', 'Invite a guest', `<form class="stack" id="frontier-form">
      <label class="field">Guest name<input id="guestName" placeholder="Enter their name" maxlength="18" required autocomplete="off"></label>
      ${select('botSeat', 'Bot to take over', String(options[0].id), choices)}
      <div class="subtle stack tight"><p>The guest inherits this bot’s cities, units, research and gold. The map and turn order stay the same.</p></div>
      <p>Send the private link to your guest. The bot plays until the next round after the guest joins and every active player agrees, including anyone away.</p>
      <small>Your vote counts as a yes. The link works once for 10 minutes.</small>
      <button type="submit" data-do="offerExpansion" class="btn gold">Start vote and get link</button>
      ${button('standings', 'Back to Players', 'compact')}</form>`)
  }
  if (!canExpand(room)) return
  const side = 2 * room.game!.radius + 1
  const absent = room.seats.filter(s => s.away && !s.bot && !room!.game!.players[s.id].out)
  overlay('expansionForm', 'Invite a new player', `<form class="stack" id="frontier-form">
    <label class="field">Guest name<input id="guestName" placeholder="Enter their name" maxlength="18" required autocomplete="off"></label>
    <div class="frontier-map subtle stack tight">
      <h3>${side} × ${side} → ${frontierSize(room)}</h3>
      <p>The current map stays in the center. The new player goes last and starts on the outer land.</p>
      <small>${frontierGrant(room.settings)}</small>
    </div>
    <p>Send the guest a one-use link. Once they check in and all active players approve, the map expands at the start of the next round.</p>
    ${absent.length ? '<small class="remaining-voters">Away players must also vote. Wait for ' +
      absent.map(s => escape(s.name)).join(', ') + ' or set up bot coverage in Players first. A seat change cancels the vote.</small>' : ''}
    <small>Your proposal counts as a yes. The timer stays the same.${room.settings.mode === 'conquest' ? ' The guest adds a capital that you must also capture to win.' : ''}</small>
    <button type="submit" data-do="offerExpansion" class="btn gold">Start vote and get link</button>
    ${button('standings', 'Back to Players', 'compact')}</form>`)
}
function showExpansionLink(r: View, token: string) {
  if (!r.expansion || r.expansion.joined || r.host !== r.you) return
  const guest = escape(r.expansion.name)
  const bot = r.expansion.botSeat
  const link = location.origin + location.pathname + '#' + r.code + '.' + token +
    (bot === undefined ? '.guest' : '.bot-' + bot)
  overlay('expansionLink', 'Invite ' + guest, `<div class="stack">
    <p>Send this link privately to <strong>${guest}</strong>${bot !== undefined ? ' for House ' + numberOf(bot) : ''}. It can be used once within 10 minutes.</p>
    <input id="transferUrl" readonly aria-label="Private guest link" value="${escape(link)}">
    ${button('copyTransfer', 'Copy private link', 'gold')}
    <small>Everyone else can refresh this match and choose Players → Approve. The guest can check in now and will enter automatically next round once all players agree.</small>
    ${button('standings', 'View vote', 'compact')}</div>`)
}
function waitingRoom(r: View) {
  const ballot = r.expansion!
  screen = 'waiting'
  close()
  app.innerHTML = `<div class="backdrop lobby" data-waiting-expansion>
    <section class="panel" role="status" aria-live="polite">
      <div class="panel-scroll"><div class="stack">
      <h1>Welcome, ${escape(ballot.name)}</h1>
      <h3>${ballot.yes.length} of ${ballot.voters.length} players approved</h3>
      <p>${ballot.yes.length === ballot.voters.length ? 'Everyone agreed. You’ll enter automatically at the start of the next round.' :
        'Your seat is reserved. You’ll enter next round once everyone agrees in Players.'}</p>
      <div class="subtle stack tight">${ballot.botSeat === undefined
        ? '<strong>Vast</strong><p>' + frontierGrant(r.settings) + '</p>'
        : '<strong>House ' + numberOf(ballot.botSeat) + '</strong><p>You’ll take over the bot’s cities, units, research and gold.</p>'}</div>
      <small>Keep this tab open. You can also return from Resume game in this browser.</small>
      ${button('menu', 'Save and exit', 'compact')}
      </div></div>
    </section></div>`
}
function timerPanel(r: View) {
  if (r.expansion) return '' 
  if (r.local || r.solo || r.game?.winner !== null) return ''
  const host = r.host === r.you && !r.game.players[r.you].out
  const vote = r.paceVote
  const current = '<strong>Turn limit · ' + paceLabels[r.settings.pace] + '</strong>'
  if (!vote) return '<section class="subtle row wrap">' + current +
    (host ? button('proposeTimer', 'Change timer', 'compact') : '') + '</section>'
  const eligible = vote.voters.includes(r.you), approved = vote.yes.includes(r.you)
  const ready = vote.yes.length === vote.voters.length
  return `<section class="subtle stack tight timer-vote">${current}
    <h3>${ready ? 'Next round' : 'Proposed'} · ${paceLabels[vote.pace]}</h3>
    <small>${vote.yes.length} of ${vote.voters.length} agreed. ${ready ? 'The timer changes at the start of the next round.' : 'Every active human must agree. If approved, the change starts next round.'}</small>
    ${vote.pace === 'quick' ? '<small>30 seconds in rounds 1–3, then 2 minutes.</small>' : ''}
    ${pendingVotes(r, vote)}
    ${eligible ? '<div class="row equal">' +
      (!approved ? button('approveTimer-' + vote.id, 'Approve', 'compact gold') : '') +
      button('rejectTimer-' + vote.id, host ? 'Cancel vote' : approved ? 'Withdraw approval' : 'Decline', 'compact') + '</div>' : ''}
    </section>`
}
function timerForm() {
  const r = room!
  if (!mayPlan(r) || r.host !== r.you || r.paceVote) return standings()
  const options = Object.fromEntries(Object.entries(paceLabels).filter(([k]) => k !== r.settings.pace))
  overlay('timerVote', 'Change timer', `<div class="stack">
    <p>Current turn limit · <strong>${paceLabels[r.settings.pace]}</strong></p>
    ${select('nextPace', 'New turn limit', r.settings.pace === 'long' ? 'live' : 'long', options)}
    <small>Fast start gives each player 30 seconds in rounds 1–3 and 2 minutes after that.</small>
    <p>Your proposal counts as a yes. Every active human must agree. A change takes effect next round, so nobody loses time this turn.</p>
    <small>A decline or a change in active players cancels the vote.</small>
    ${button('offerTimer', 'Start vote', 'gold')}${button('standings', 'Back to Players', 'compact')}
    </div>`)
}
// Use the chart already received for this seat. No live opponent lookup.
function conquestChart(r: View) {
  const g=r.game!
  const caps=new Map<number, number>()
  if(g.settings.mode==='conquest') {
    for (const row of standing(r)) caps.set(row.p.id,row.value)
  }
  return (id:number,light:number)=>{
    const n=caps.get(id)
    if(n===undefined) return light+' light'
    if(g.winner===null && id!==r.you && !g.players[id].out) return n+' charted'
    return countLabel(g.players[id].out ? 0 : n, 'cap')
  }
}
function countLabel(n:number,singular:string,plural=singular+'s') {
  return n+' '+(n===1?singular:plural)
}
function conquestDecision(r:View) {
  const g=r.game!
  if(g.settings.mode!=='conquest' || g.winner===null || !g.result?.startsWith('Capital standings')) return ''
  const [first,next]=standing(r).filter(row=>!row.p.out)
  if(!next || first.p.id!==g.winner)return ''
  if(first.value!==next.value)return 'Most capitals at the end of round '+g.round+'.'
  const tie='Tied at '+countLabel(first.value,'capital')+'. '
  if(first.points!==next.points)return tie+'Points decided the win, '+first.points+' to '+next.points+'.'
  if(first.p.gold!==next.p.gold)return tie+'Points were equal. Gold decided the win, '+first.p.gold+' to '+next.p.gold+'.'
  return tie+'Points and Gold were equal. The lower house number won.'
}
function conquestNote(g:Game) {
  if(g.settings.mode!=='conquest')return ''
  return '<small data-conquest-chart>'+(g.winner===null?'Rival capitals come from your chart. Unseen changes can affect the order. ':'Final capital counts. ')+
    'Ties go to points, then Gold, then the lower house number.</small>'
}
function standings() {
  const { r, g, p, me, turn } = current(room!)
  const chart = conquestChart(r)
  const list = (g.settings.sandbox || g.players.length > 4 ? standing(r).map((row) => row.p) : g.players)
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
        !self && !me.out && r.seats[v.id].away && (r.host === p || v.id === r.host) && !v.out && g.winner === null
      const passHost = !r.local && !r.solo && r.host === p && !self && !v.bot && !v.out &&
        !r.seats[v.id].away && g.winner === null
      return `<div class="subtle stack tight"><div class="row">${g.players[0].tint ? houseBadge(g, v.id) : shield(v.house, 28)}<div class="grow playername"><h3>${escape(v.name)}${self ? ' (you)' : ''}</h3><small>${houses[v.house].name} · <span data-uniform="${v.id}">${lookLabels[playerLook(g,v.id)]}</span> · ${!r.solo && !r.local && v.id === r.host ? 'Host · ' : ''}${v.out ? 'Eliminated' : v.bot ? 'Bot' : r.seats[v.id].away ? 'Away' : v.id === g.active ? 'Taking turn' : 'Online'}</small></div><strong>${chart(v.id,v.light)}</strong></div>
    ${rivalLabel(v.rival, g.campaignRivals)}
    <small>${countLabel(r.counts?.[v.id] ?? cities(g,v.id).length,'city','cities')} · ${countLabel(beacons(g,v.id),'beacon')} · ${countLabel(v.tech.length,'study','studies')} · ${v.gold} gold · ${points(v.id)} pts</small>
    ${ok ? '<div class="row left wrap">' + peaceAction + button('gift-' + v.id, 'Give ' + gold(3), 'compact', !turn || me.gold < 3) + '</div>' : ''}
    ${passHost ? button('passHost-' + v.id, 'Pass host', 'compact', !!(r.paceVote || r.expansion)) : ''}
    ${replace ? button('replace-' + v.id, 'Replace with bot', 'compact red') : ''}
    ${!r.local && r.host === p && r.seats[v.id].canReturn ? button('inviteBack-' + v.id, 'Invite back', 'compact gold') : ''}</div>`
    })
    .join('')
  overlay(
    'standings',
    'Players',
    `<div class="stack tight"><p><strong>${modes[g.settings.mode][0]}</strong> · ${goalText(g.settings)}</p>${conquestNote(g)}${!r.local && r.canTakeHost ? '<section class="subtle stack tight"><p>The host is away. You can take over room management without changing any player’s seat.</p>' + button('takeover', 'Take over as host', 'compact gold') + '</section>' : ''}${expansionPanel(r)}${timerPanel(r)}${list}<small>Truces prevent attacks for three rounds. You can offer a truce or send a gift on your turn.</small></div>`,
  )
}
function points(p: number) {
  const { g, r } = current(room!)
  return r.scores?.[p] ?? score(g, p)
}
function decisionPanel(r: View) {
  if (!r.local || !r.solo || !r.settings.trial || !r.game) return ''
  const s = r.choices
  const now = s?.current
  const last = s?.last
  const onTurn = r.game.winner === null && r.game.active === r.you
  const row = (label: string, c: NonNullable<typeof now>) =>
    '<div class="trial-breakdown"><b>' + label + ' · ' + c.direct + (c.direct === 1 ? ' choice' : ' choices') +
    '</b><small>Units ' + c.units + ' · Orders ' + c.orders + ' · Development ' + c.development +
    (c.diplomacy ? ' · Diplomacy ' + c.diplomacy : '') + '</small><small>Delegated units in action · ' + c.delegated + '</small></div>'
  return '<section class="decision-panel stack tight"><h3>Your decisions</h3>' +
    (now ? row('This turn', now) : onTurn ? '<small>No choices yet this turn.</small>' : '') +
    (last ? row('Round ' + last.round, last) : '') +
    (s?.completed ? '<small>' + (s.total / s.completed).toFixed(1) + ' per turn · Peak ' + s.peak +
      ' across ' + s.completed + (s.completed === 1 ? ' turn' : ' turns') + '</small>' : '') +
    (s?.history && s.history.length > 1 ? '<details><summary>Recent turns</summary>' +
      '<table><thead><tr><th>Round</th><th>Choices</th><th>Delegated</th></tr></thead><tbody>' +
      s.history.map(c => '<tr><td>' + c.round + '</td><td>' + c.direct + '</td><td>' + c.delegated + '</td></tr>').join('') +
      '</tbody></table></details>' : '') +
    '<small>Each order you give counts once. You can always end your turn with zero choices. Browsing and ending a turn don’t count. Totals stay in this save.</small></section>'
}
function historyPanel(since = 0) {
  const { g, turn, p } = current(room!)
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
      goalText(g.settings) +
      '</p></div>'
    : ''
  const list = g.log
    .filter((n) => n.turn >= since)
    .map((n) => {
      const where = n.at !== undefined ? square('focus-' + n.at, 'Show on map', 'center') : ''
      return `<div class="row left subtle">${g.players[0].tint ? houseBadge(g, n.p) : shield(g.players[n.p].house, 23)}<div class="grow"><small>Round ${n.round}</small><p><strong>${escape(g.players[n.p].name)}</strong> ${escape(n.msg)}</p></div>${where}</div>`
    })
    .join('')
  overlay(
    'history',
    since ? 'Since your visit' : 'Turn history',
    '<div class="stack tight">' +
      header + (since ? '' : decisionPanel(room!)) +
      (list || '<small>No new events in sight.</small>') +
      (since ? button('close', 'Back to the map', 'gold') : '') +
      '</div>',
  )
}
let draftSession: { source: View; options: CampaignOptions; preview: Draft } | undefined
function openCampaign(preferencesForTurn?: CampaignOptions) {
  const r = room
  if (!r?.game || busy || turnPlan.preview || turnPlan.sending || !canReviewCampaign(r.game,r.you)) return
  if (fieldGroups.pending || strong.mapping) return toast('Finish the current map order first.')
  if (!preferencesForTurn) {
    if (fieldGroups.open) fieldGroups.cancel()
    if (modal) close()
  }
  const g = r.game, p = r.you, active = existingCampaign(g,p)
  const key = savePrefix + 'campaign-' + r.code
  const options: CampaignOptions = preferencesForTurn ?? {
    style: active ?? 'division',
    cities: preferences?.getItem(key + '-cities') !== 'off',
    launch: true, reserves: preferences?.getItem(key + '-reserves') !== 'off',
  }
  const approved = g.players[p].campaignTurn === g.turn || r.choices?.campaignTurn === g.turn
  const preview = campaignDraft(g,p,options,approved ? Infinity : r.choices?.current?.direct)
  draftSession = { source:r, options, preview }
  overlay('campaign', active === 'support' ? 'Division orders' : approved ? 'Campaign orders' : 'Review campaign', campaignPanel(g,p,options,preview,approved), !active && !preview.warning && !approved)
  paintInsignia(shade,g,p)
  for (const toggle of shade.querySelectorAll<HTMLInputElement>('[data-campaign]')) {
    toggle.onchange = () => {
      const name = toggle.dataset.campaign!
      openCampaign({ ...options, [name]: toggle.checked })
      shade.querySelector<HTMLInputElement>('[data-campaign="' + name + '"]')?.focus({preventScroll:true})
    }
  }
}
async function approveCampaign(finishTurn = false) {
  const plan = draftSession, r = room
  if (!plan || !r?.game || !plan.preview.orders.length || busy || turnPlan.preview ||
      turnPlan.sending || modal !== 'campaign') return
  if (r.code !== plan.source.code || r.rev !== plan.source.rev || r.you !== plan.source.you ||
      !canReviewCampaign(r.game,r.you) || r.game.turn !== plan.source.game?.turn) {
    close()
    return toast('The turn changed. Review the orders again.')
  }
  draftSession = undefined
  if (!archive || !r.local || !r.settings.trial?.campaign) {
    try {
      await send({ op:'play', action:{ type:'approvePlan', turn:r.game.turn, review:reviewKey(plan.preview),
        options:plan.options, finishTurn } })
    } finally {
      // An offline or rejected request must not leave a dead approval button.
      // Reopen from the synced board so a lost acknowledgement is never replayed.
      if (modal === 'campaign' && !draftSession) close()
    }
    return
  }
  // Isolated development trials also tally each underlying order in their save.
  const ac = new AbortController()
  clearTimeout(interval)
  pending?.abort()
  pending = ac
  busy = true
  try {
    const { localRequest } = await import('./local.ts')
    const response = await localRequest({ op:'approveCampaign', code:r.code, rev:r.rev, seat:r.you,
      options:plan.options, preview:plan.preview, finishTurn },ac.signal)
    if (ac.signal.aborted || room !== r) return
    if (modal === 'campaign') close()
    accept(response,finishTurn ? {op:'play',action:{type:'end'}} : {op:'poll'},r.code)
    const key = savePrefix + 'campaign-' + r.code
    // A preference quota error cannot undo or retry a completed purchase.
    try {
      preferences?.setItem(key + '-cities',plan.options.cities ? 'on' : 'off')
      preferences?.setItem(key + '-reserves',plan.options.reserves ? 'on' : 'off')
    } catch { /* The orders are already in the save. */ }
    if (!finishTurn) toast(plan.preview.now.length ? 'Opening orders sent. Your turn is still open.' : 'Orders saved. Ready units act at turn end.')
  } catch (err) {
    if (!ac.signal.aborted && r === room) {
      close()
      toast(err instanceof Error ? err.message : 'Review the saved position before trying again.')
      window.setTimeout(() => { if (room === r) void send({op:'poll'},r.code,true) }, 30)
    }
  } finally {
    if (pending === ac) { pending = undefined; busy = false; schedule() }
  }
}

let contactIndex = 0
function openUnitBook(tab:string,sector=2) {
  if (room && !hasRoster(room.game?.settings)) return
  const r=room?.game?room:undefined
  overlay('unitBook','Unit guide',unitGuide(tab,button,r?.game,r?.you,sector,portable),true)
  drawUnitSamples(shade,r?.game,r?.you)
  shade.querySelector('.panel-scroll')!.scrollTop=0
}
function trialBadge(r: View) {
  const g = r.game!
  if (g.winner !== null || g.settings.sandbox?.watch || g.players[r.you].out) return ''
  const count = r.contacts?.length ?? 0
  if (hasRoster(g.settings)) return '<div class="roster-tools">' +
    button('unitBook-air',icon('book')+'<span>Units</span>','compact',false,'Unit guide') +
    button('unitBook-space','Space','compact',false,'Space Force survey') +
    (count ? button('contact',count+' ?','compact contact-chip',false,'Find an anonymous contact') : '') + '</div>'
  if (!g.settings.trial || g.active !== r.you) return ''
  const division = g.settings.trial.pinehaven && g.players[r.you].groups?.find(m => m.id === 1 && m.division)
  const desk = archive && g.settings.trial.campaign && !g.settings.trial.pinehaven
  const shortcut = desk ? button('campaign', 'Campaign ›', 'trial-chip cp-shortcut', false, 'Review campaign orders and recruiting') :
    division ? button('group:view:1', escape(division.division!.name) + ' ›', 'trial-chip', false, 'Review Pinewatch orders') : ''
  const contacts = count ? button('contact', '<b>?</b> ' + count + '<span class="contact-label">' + (count > 1 ? ' contacts' : ' contact') + '</span>',
    'trial-chip contact-chip', false, 'Find an anonymous Scout contact') : ''
  const rule = shortOpening(g) ? '<span class="trial-chip">Scout · 1 step</span>' :
    roundLights(g.settings) ? '<span class="trial-chip">Light at round end</span>' : ''
  return shortcut || contacts || rule ? '<div class="trial-strip">' + shortcut + contacts + rule + '</div>' : ''
}
let supplyVisible = false
let copyingSupply = false
const supplySaveKey = (source: string) => savePrefix + 'supply-' + source
function knownSupplyCopy(source: string) {
  const id = preferences?.getItem(supplySaveKey(source))
  return id && id !== source && codes().includes(id) ? id : undefined
}

function supplyPanel() {
  const r = room
  if (!eligibleSupply(r) || turnPlan.preview) return
  if (playerSupply(r)) {
    overlay('supply', 'Supply lines', supplyReport(r, chosen, supplyVisible))
    return
  }
  const resume = knownSupplyCopy(r.code)
  const ready = r.game.active === r.you
  overlay('supply', 'Supply lines', `<div class="stack sl-report">
    <div class="sl-hero"><strong>Try logistics in a separate save</strong></div>
    <p>Keep this world, cities and crews. Everyone in the copy uses supply lines. Your original game stays unchanged.</p>
    ${resume ? button('supplyResume', 'Resume logistics copy', 'green') : ''}
    ${button('supplyCopy', ready ? (resume ? 'Make another copy' : 'Play with supply lines') : 'Copy on your turn', resume ? '' : 'gold', !ready || copyingSupply)}
    ${supplyGuide}</div>`)
}

async function startSupplyCopy() {
  const r = room
  if (copyingSupply || !portable || !eligibleSupply(r) || playerSupply(r) || busy ||
      turnPlan.preview || turnPlan.sending || r.game.active !== r.you || modal !== 'supply') return
  copyingSupply = true
  const trigger = document.querySelector<HTMLButtonElement>('[data-do="supplyCopy"]')
  if (trigger) trigger.disabled = true
  try {
    const { copyWithSupply } = await import('./local.ts')
    const id = await copyWithSupply(r.code, r.rev, r.you)
    try { preferences?.setItem(supplySaveKey(r.code), id) } catch { /* The saved game is discoverable by its key. */ }
    if (room === r && modal === 'supply') route(id)
    else toast('Logistics copy saved. Find it in Saved games.')
  } catch (error) {
    if (room === r) toast(error instanceof Error ? error.message : 'Could not copy this game.')
  } finally {
    copyingSupply = false
    if (trigger?.isConnected) trigger.disabled = false
  }
}

function showSupplyMap(selectedUnit?: number) {
  const r = room
  if (!eligibleSupply(r) || turnPlan.preview || !board) return
  const network = playerSupply(r)
  if (!network) return supplyPanel()
  if (modal === 'supply') close()
  const unit = selectedUnit === undefined ? undefined : r.game.units.find(u => u.id === selectedUnit && u.p === r.you)
  if (selectedUnit !== undefined && !unit) return toast('That crew is no longer here.')
  supplyVisible = !!unit || !supplyVisible
  try { preferences?.setItem(savePrefix + 'supply-layer', supplyVisible ? 'on' : 'off') } catch { /* Session only. */ }
  board.setSupply(supplyVisible ? network : undefined)
  if (unit) {
    if (fieldGroups.open) fieldGroups.cancel()
    if (strong.mapping) strong.cancel()
    selectTile(unit.at, true)
  }
  hud()
  toast(!supplyVisible ? 'Supply layer hidden' : unit ? supplyLine(r, unit.at) : 'Teal tiles have supply · Amber crews are cut off')
}

function chooseStyle() {
  if (!room?.game || room.settings.sandbox?.watch) return
  const { game, you } = room
  overlay('doctrine', 'Unit doctrine', stylePanel(game, you, !!turnPlan.preview), true)
  illustratePanel(shade, game, you)
}
function pause() {
  if (room?.settings.sandbox?.watch) {
    watchMenu()
    return
  }
  const { r, g, me } = current()
  overlay(
    'pause',
    'Game menu',
    `<div class="stack tight"><div class="row"><h3>${modes[g.settings.mode][0]}</h3><div class="row">${square('sound', sound ? 'Mute sound' : 'Enable sound', sound ? 'sound' : 'mute')}${document.fullscreenEnabled ? square('full', 'Fullscreen', document.fullscreenElement ? 'exit' : 'full') : ''}</div></div>
  <p>${goalText(g.settings)}</p><small>${g.settings.strongholds ? 'Strongholds' : 'Frontiers'} · ${2 * g.radius + 1} × ${2 * g.radius + 1} · Raids ${g.settings.raids}</small><small>Industry · ${eras[g.settings.era ?? 'classic']}${g.settings.minefields ? ' · Minefields on' : ''}</small>${r.local ? '<small>Saved on this device</small>' : r.solo ? '' : '<small>Room ' + r.code + '</small>'}
  ${!portable && !r.solo ? timings.panel(offline ? 'Reconnecting' : stream ? stream.readyState === 1 ? 'Live' : 'Connecting' : 'Polling') : ''}
  ${button('close', 'Continue', 'gold')}${select('display-music','Music',music,musicLevels,!sound)}${button('doctrine',paletteLabel(g,r.you),'compact green')}${showTips(g, r.you, 'always') ? select('turn-tips','Turn tips',tipMode,{ opening: 'First 3 rounds', always: 'Every round', off: 'Off' }) : ''}${feedbackLink('match', 'btn compact', true)}${paths.control()}${hasRoster(g.settings) && !turnPlan.preview ? button('unitBook-air',icon('book')+' Unit guide','compact') : ''}${eligibleSupply(r) && !turnPlan.preview ? button('supply', 'Supply lines', r.settings.logistics ? 'green' : '') : ''}${newClient() ? button('refreshClient', 'Refresh to v' + newClient() + ' · Keep my seat') : ''}${room!.expansion || room!.paceVote ? button('standings', 'View player vote', 'green') : inviteButton(room!, 'green')}${balanceControl()}${button('display', 'Map display')}${g.settings.sandbox ? button('journal', 'World events') + (g.winner === null ? button('tune', 'Event settings', '', g.active !== r.you) : '') + button('sandbox', 'Edit sandbox and start new') : ''}${button('help', icon('book') + ' How to play')}${button('history', 'Turn history')}${r.local ? '' : button('transfer', 'Move to another device')}${button('menu', 'Save and exit')}
  ${!turnPlan.preview && g.winner === null && !me.out ? button('resign', 'Resign', 'red') : ''}
  <small>${r.local ? 'Your progress is saved after each move. Open Resume game on this device to continue.' : `Progress is saved after every action. In a multiplayer match, an absent player can be replaced after ${r.settings.pace === 'daily' ? '24 hours' : '60 seconds'}.`}</small></div>`,
  )
}
function finish() {
  const { g, p, r } = current()
  const chart = conquestChart(r)
  const winner = g.players[g.winner!]
  overlay(
    'finish',
    winner.id === p ? 'Victory!' : 'Game over',
    `<div class="stack center"><div>${g.players[0].tint ? houseBadge(g, winner.id) : shield(winner.house, 62)}</div><h2 class="playername">${escape(winner.name)} wins</h2><p>${conquestDecision(r) || (g.result+' · Round '+g.round)}</p>
    ${feedbackLink('results')}${conquestNote(g)}
    ${g.settings.sandbox ? button('rematch', 'Replay original seed', 'gold') + button('sandbox', 'Change settings') + button('menu', 'Main menu') + '<small>Houses are ranked by the victory goal. The badge is the house number.</small>' : ''}
    ${(g.settings.sandbox || g.players.length > 4 ? standing(r).map((row) => row.p) : g.players).map((s) => `<div class="row subtle result-row">${g.players[0].tint ? houseBadge(g, s.id) : shield(s.house, 23)}<div><h3 class="playername">${escape(s.name)}</h3><small>${points(s.id)} pts${g.settings.mode==='conquest'?' · '+s.gold+' gold':''}</small></div><strong>${chart(s.id,s.light)}</strong></div>`).join('')}
    ${g.settings.sandbox ? '' : (archive || g.settings.trial?.pinehaven || g.settings.trial?.roster || g.settings.trial?.airCover ? '' : p === r.host || r.local ? button('rematch', r.solo || r.local ? 'Play again' : 'Return to lobby', 'gold') : r.canTakeHost ? button('takeover', 'Take over as host', 'gold') : '<small>Waiting for the host to return to the lobby.</small>') + button('menu', 'Main menu')}</div>`,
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
  if (!btn || btn.disabled) return
  const [action, arg] = btn.dataset.do!.split('-'),
    id = Number(arg)
  if (!preferences && ['local', 'host', 'join', 'solo', 'claim'].includes(action)) {
    storageHelp()
    return
  }
  // Touch browsers can count Select Scout → Preview as a double tap.
  // Allow both steps, but don't open standings on a stray follow-up tap.
  if (event.detail > 1 && btn.closest('.quick-site, #turn-guide .tip-goal')) return
  pressed = btn
  queueMicrotask(() => { if (pressed === btn) pressed = undefined })
  if (!['sound', 'move', 'attack', 'soundtest'].includes(action)) ring()
  if (action === 'unitKey') {
    if (event.detail <= 1 && useUnitKey(arg)) board?.focusSelection()
    return
  }
  if (unitNav.active) { unitNav.cancel(); board?.preview(-1); details() }
  if (action.startsWith('group:')) {
    if (event.detail > 1 && /^group:(prefer|unmark)/.test(action)) return
    if (!room?.game || room.settings.sandbox?.watch || turnPlan.preview || busy || turnPlan.sending) return
    if (event.detail>1 && /^group:(send|dispatch|drop|release|applyRule|save|saveDivision|removeDivision|reinforce)(:|$)/.test(action)) return
    if ((btn.classList.contains('trial-chip') || btn.closest('.roster-tools')) && fieldGroups.pending) {
      toast('Finish or cancel the current group order first.')
      return
    }
    if (archive && room.settings.trial) element('toast').classList.remove('show')
    fieldGroups.click(btn.dataset.do!)
    return
  }
  if (action.startsWith('keep:')) {
    if (fieldGroups.open) fieldGroups.cancel()
    if (event.detail > 1 && /^(keep:(?:drop|up|direct|place|raise|found|baseTrain))(:|$)/.test(action)) return
    if (room?.game && !room.settings.sandbox?.watch) strong.click(btn.dataset.do!)
    return
  }
  switch (action) {
    case 'doctrine':
      if (!busy && !turnPlan.sending && (modal === 'pause' || modal === 'unitBook')) chooseStyle()
      break
    case 'chooseLook': {
      if (modal !== 'doctrine' || !room?.game || turnPlan.preview || turnPlan.sending || busy) break
      const style = unitLooks.find(s => s === arg)
      if (style && canChangeLook(room.game, room.you))
        void play({ type: 'doctrine', style, turn: room.game.turn })
      break
    }
    case 'branch':
      filterTraining(shade,arg)
      break
    case 'unitBook':
    case 'unitZone':
      if (busy || turnPlan.preview || turnPlan.sending ||
         (modal && modal!=='unitBook' && modal!=='pause' && modal!=='help') || (action==='unitZone' && (modal!=='unitBook' || !room?.game || id<0 || id>3 || !Number.isInteger(id)))) break
      if(room && (fieldGroups.pending || strong.mapping || planning>=0)) { toast('Finish or cancel the current order first.'); break }
      if(action==='unitZone')openUnitBook('space',id)
      else openUnitBook(arg)
      break
    case 'unitRecruit': {
      if(busy || modal!=='unitBook' || !room?.game || !hasRoster(room.game.settings) || room.game.active!==room.you ||
           turnPlan.preview || turnPlan.sending || !Object.hasOwn(troops,arg))break
      const c=recruitingTown(room.game,room.you,arg as Kind)
      if(!c)break
      close()
      selectTile(c.id,true)
      if(on(room.game,c.id)||c.city!.trained)strong.click('keep:units:'+c.id)
      else {
        training()
        const button=shade.querySelector<HTMLElement>('[data-do="train-'+arg+'"]')
        const row=button?.closest('.recruit')
        row?.classList.add('recruit-goal')
        row?.scrollIntoView({block:'center'})
      }
      break
    }
    case 'unitSector':
      if(event.detail<=1 && room?.game && hasRoster(room.game.settings) && modal==='unitBook' &&
           !busy && !turnPlan.preview && !turnPlan.sending && !surveyIssue(room.game,room.you)) {
        close()
        void play({type:'survey',turn:room.game.turn,sector:id})
      }
      break
    case 'tipCampaign':
      if (!busy && !modal && event.detail <= 1 && turnTip()?.campaign) openCampaign()
      break
    case 'campaign':
      if (!busy && event.detail <= 1) openCampaign()
      break
    case 'campaignPreference': {
      const plan = draftSession
      if (modal !== 'campaign' || busy || !room || !plan || plan.preview.orders.length ||
          plan.source.code !== room.code || plan.source.you !== room.you) break
      try {
        if (!preferences) throw new Error()
        preferences.setItem(savePrefix + 'campaign-' + room.code + '-cities',plan.options.cities ? 'on' : 'off')
        close()
        details()
        toast(plan.options.cities ? 'City suggestions on.' : 'City suggestions off. Existing queues keep running.')
      } catch { toast('This browser could not save your preference.') }
      break
    }
    case 'campaignApprove':
    case 'campaignFinish':
      if (modal === 'campaign' && !busy && event.detail <= 1) void approveCampaign(action === 'campaignFinish')
      break
    case 'contact':
      if (room?.contacts?.length && !modal && !busy && !turnPlan.preview) {
        const at = room.contacts[contactIndex++ % room.contacts.length]
        board?.focus(at)
        toast(hasRoster(room.settings)?'Contact only · Identify with friendly sight.':room.settings.trial?.airCover?'Radar contact · Only a friendly sighting reveals the unit.':'Scout contact · Move closer to identify this rival.')
      }
      break
    case 'supply':
      supplyPanel()
      break
    case 'supplyCopy':
      void startSupplyCopy()
      break
    case 'supplyResume':
    case 'supplyReturn': {
      if (!portable || !eligibleSupply(room) || modal !== 'supply') return
      const save = action === 'supplyResume' ? knownSupplyCopy(room.code) : room.supplyOriginal
      if (save && codes().includes(save)) route(save)
      else toast('This game is no longer in Saved games.')
      break
    }
    case 'supplyMap':
      showSupplyMap()
      break
    case 'supplyFind':
      showSupplyMap(id)
      break
    case 'planAhead':
      switchPlan(true)
      break
    case 'liveMap':
      if (turnPlan.preview) switchPlan(false)
      else close()
      break
    case 'reviewOrders':
      reviewOrders()
      break
    case 'removeOrder':
      removeOrder(id)
      break
    case 'clearOrders':
      removeOrder()
      break
    case 'applyOrders':
      void applyOrders()
      break
    case 'expandMap':
      expansionForm()
      break
    case 'inviteBot':
      expansionForm(true)
      break
    case 'renewExpansion':
      if (room?.expansion?.id === id && !busy) void send({ op: 'renewExpansion', proposal: id })
      break
    case 'approveExpansion':
    case 'rejectExpansion':
      if (room?.expansion?.id === id && !busy)
        void send({ op: 'expansionVote', proposal: id, approve: action === 'approveExpansion', botSeat: room.expansion.botSeat })
      break
    case 'joinBot':
      if (!busy && !room && !getKey(code)) void send({ op: 'joinExpansion', transfer, botSeat: id }, code)
      break
    case 'joinExpansion':
      if (!busy && !room && !getKey(code)) void send({ op: 'joinExpansion', transfer }, code)
      break
    case 'proposeTimer':
      timerForm()
      break
    case 'offerTimer':
      if (modal === 'timerVote' && !busy)
        void send({ op: 'proposePace', pace: (element('nextPace') as HTMLSelectElement).value as Settings['pace'] })
      break
    case 'approveTimer':
    case 'rejectTimer':
      if (room?.paceVote?.id === id && !busy)
        void send({ op: 'paceVote', proposal: id, approve: action === 'approveTimer' })
      break
    case 'sandbox':
      if (archive) { location.assign('/sandbox.html?setup'); break }
      if (portable) newSandbox()
      else if (hosted) location.assign('/sandbox.html?setup')
      break
    case 'recover':
      void play({ type: 'recover', at: chosen, ...(arg !== undefined ? { patient: id } : {}) })
      break
    case 'housing':
      void play({ type: 'housing', at: chosen })
      break
    case 'factory':
      void play({ type: 'factory', at: chosen })
      break
    case 'refreshClient':
      if (!newClient() || !room?.code || room.local || portable) break
      if (busy || inFlight || offline) {
        toast('Wait until your last action has synced, then refresh.')
        break
      }
      location.reload()
      break
    case 'display':
      displayOptions()
      break
    case 'explored':
      close()
      selectTile(-1)
      board?.fitExplored()
      break
    case 'locate': {
      const { g, p } = current()
      const c = g.cells.find((c) => c.city?.capital === p && c.owner === p) ?? cities(g, p)[0]
      close()
      if (c) {
        selectTile(c.id, true)
        board?.flyTo(c.id)
      } else toast('No cities remaining.')
      break
    }
    case 'trace':
      close()
      followPiece(id)
      break
    case 'fleet':
      fleetPanel()
      break
    case 'unpin':
      selectTile(-1)
      break
    case 'ranking':
      ranking()
      break
    case 'journal':
      journal()
      break
    case 'balance': {
      const { g } = current()
      confirmAction(
        'Update Artillery?',
        'Starting in round ' +
          (g.round + 1) +
          ', Artillery has 7 power instead of 4 and costs 9 gold instead of 8. This applies to every house and existing Artillery. The rest of your world stays the same.',
        'adoptBalance',
        'Apply next round',
      )
      break
    }
    case 'adoptBalance':
      void send({ op: 'adoptBalance' })
      break
    case 'tune':
      tuneEvents()
      break
    case 'disasters':
      journal(true)
      break
    case 'replayScene': {
      const d = room?.game?.disasters?.find((d) => d.id === id)
      if (d) playScene(d, true)
      break
    }
    case 'impact': {
      const d = room?.game?.disasters?.find((d) => d.id === id)
      if (!d || d.at < 0) break
      const watch = room?.settings.sandbox?.watch
      if (watch) paused = true
      close()
      if (watch) {
        watchPick(d.at)
        clockButtons()
      } else selectTile(d.at, true)
      board?.flyTo(d.at)
      board?.spotlight(d.at, 3000, d.tiles)
      break
    }
    case 'follow':
      close()
      track(id)
      break
    case 'unfollow':
      watchPick(-1)
      break
    case 'visit':
      close()
      watchPick(id)
      board?.flyTo(id)
      break
    case 'power':
      powers()
      break
    case 'giveRandom':
    case 'give': {
      const target = Number((element('god-target') as HTMLSelectElement).value)
      subject = target
      if (follow !== target) {
        clearTrace()
        follow = -1
        board?.setFocusHouse(-1)
      }
      close()
      void send({ op: 'direct', hand: { target, kind: arg as EventKind, at: action === 'giveRandom' ? -1 : chosen } })
      break
    }
    case 'skipRivals':
      if (
        portable &&
        room?.solo &&
        !room.settings.sandbox?.watch &&
        room.game?.players[room.game.active].bot &&
        !room.game.players[room.you].out
      ) {
        skipToPlayer = true
        hud(true)
        schedule()
      }
      break
    case 'flow':
      if (room!.game!.winner !== null) watchResult()
      else {
        paused = !paused
        clockButtons()
        schedule()
      }
      break
    case 'speed':
      speed = id
      clockButtons()
      schedule()
      break
    case 'step':
      paused = true
      clockButtons()
      clearTimeout(interval)
      void advance(id)
      break
    case 'separate':
      window.open(location.href, '_blank', 'noopener,noreferrer')
      break
    case 'local':
      if (archive) { location.assign('/sandbox.html?local'); break }
      if (portable) localEntry()
      break
    case 'online':
      if (portable) hosted ? location.assign('/') : onlineEntry()
      break
    case 'reveal':
      if (portable && room?.local && modal === 'handover') {
        if (Number(readList((savePrefix + 'last-') + room.code)[2]) > room.rev) {
          guardPass(true)
          return
        }
        close()
        renderMatch(room, undefined, { op: 'poll' })
      }
      break
    case 'forget':
      if (portable)
        confirmAction(
          'Delete this game?',
          `Delete the local save for ${escape(arg)}? This cannot be undone.`,
          'discard-' + arg,
          'Delete',
        )
      break
    case 'discard':
      if (portable)
        void import('./local.ts')
          .then((m) => m.deleteLocal(arg))
          .then(() => {
            forget(arg)
            menu()
            if (codes().length) resume()
          })
          .catch(() => toast('Could not remove that save.'))
      break
    case 'host':
    case 'solo':
    case 'join':
      if (action === 'join') {
        code = ''
        if (!room && location.hash) history.replaceState(null, '', location.pathname + location.search)
      }
      if (archive) { location.assign('/?'+action); break }
      if (modal==='unitBook') setup.era='ready'
      entry(action)
      break
    case 'resume':
      if (arg) void connect(arg)
      else resume()
      break
    case 'menu':
      menu()
      break
    case 'backPanel':
    case 'close':
      back()
      break
    case 'chattertest':
      close()
      if (!board?.speak(chatter,'sample')) toast('Bring one of your crews into view to try chatter.')
      break
    case 'soundtest': {
      if (!sound || mix === 'off') return
      const unit = on(current().g, chosen)?.kind ?? 'tank'
      soundtrack.hush()
      soundtrack.sample(unit)
      break
    }
    case 'sound':
      sound = !sound
      soundtrack.configure(sound, mix)
      if (sound) soundtrack.unlock()
      syncMusic()
      preferences?.setItem('th-sound', sound ? 'on' : 'off')
      ring()
      if (modal === 'display') displayOptions()
      else if (room?.game) pause()
      else utilities()
      break
    case 'full':
      void (
        document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()
      ).catch(() => toast('Fullscreen unavailable.'))
      break
    case 'help':
      help()
      break
    case 'copy':
      void invite()
      break
    case 'inspect': {
      const h = houses[id], skill = studies[h.tech]
      overlay('inspect', h.name, `<div class="stack"><h3>${skill[0]}</h3><p>${skill[3]}</p><small>Already chosen by ${escape(room!.seats.find(s => s.house === id)!.name)}.</small>${button('close', 'Back to lobby', 'gold')}</div>`)
      break
    }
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
      if (room) void send({ op: 'ready', ready: !room.seats[room.you].ready })
      break
    case 'fillbots':
    case 'bot':
      if (room) void send({ op: 'bot', count: action === 'bot' ? 1 : roomCapacity - room.seats.length })
      break
    case 'takeover':
    case 'transfer':
    case 'start':
    case 'leave':
    case 'rematch':
      if (archive) break
      void send({ op: action })
      break
    case 'remove':
      void send({ op: 'remove', id })
      break
    case 'inviteBack':
      void send({ op: 'inviteBack', id })
      break
    case 'passHost':
      if (room && room.seats[id]) confirmAction(
        'Pass host to ' + escape(room.seats[id].name) + '?',
        'You keep your seat and the timer stays the same. If you close the game, the new host can replace you with a bot after ' +
        (room.settings.pace === 'daily' ? '24 hours' : 'one minute') +
        ' away. The server still needs to stay online.',
        'passHostNow-' + id,
        'Pass host',
      )
      break
    case 'passHostNow':
      close()
      void send({ op: 'passHost', id })
      break
    case 'replace':
      confirmAction(
        'Replace player?',
        (room?.expansion || room?.paceVote ? 'Replacing a player cancels the current vote. ' : '') +
          'A bot will play this seat. The host can invite the player back from Players with a new private link.',
        'replaceNow-' + id,
        'Replace',
      )
      break
    case 'replaceNow':
      close()
      void send({ op: 'replace', id })
      break
    case 'pause':
      pause()
      break
    case 'eraPref': {
      const { g, turn } = current()
      if (!turn || busy || turnPlan.preview || turnPlan.sending || !isDirection(arg)) return
      void send({ op: 'play', action: { type: 'eraDirection', turn: g.turn, pref: arg } }).then(() => {
        const row = shade.querySelector<HTMLDetailsElement>('#eraPath')
        if (row) {
          row.open = true
          row.querySelector<HTMLButtonElement>('[aria-pressed=true]')?.scrollIntoView({ block: 'nearest' })
        }
      })
      break
    }
    case 'study':
      {
        const show = () => study(arg as Tech | undefined)
        if (modal === 'train') openChild('training', training, show)
        else if (modal === 'city') openChild('city', manage, show)
        else if (modal === 'resource') {
          const at = projectTile, city = projectCity
          openChild('project', () => resource(at, city), show)
        } else show()
      }
      break
    case 'tech':
      void play({ type: 'research', tech: arg as Tech })
      break
    case 'move':
      confirmMove()
      break
    case 'samUpgrade': {
      if (!room?.game || busy || turnPlan.preview || turnPlan.sending) break
      const {g,p,u,turn} = current()
      if (!u || !turn || samIssue(g,p,u)) break
      overlay('samUpgrade', 'Upgrade to SAM', `<div class="stack">
        <p>This Skyguard gains <strong>+${samBonus} power</strong> against aircraft. It can reach aircraft your side sees up to <strong>${samRange} tiles</strong> away.</p>
        <p>It keeps its air cover. Other targets and replies stay at range ${replyRange(g,u)}.</p>
        <small>The upgrade lasts for the match and leaves this crew ready to act.</small>
        <div class="row equal">${button('close','Cancel')}${button('equipSAM-'+u.id+'-'+u.at+'-'+g.turn,'Upgrade '+gold(samCost),'gold')}</div></div>`)
      break
    }
    case 'equipSAM': {
      if (modal !== 'samUpgrade' || busy || turnPlan.preview || turnPlan.sending) break
      const [, , at, stamp] = btn.dataset.do!.split('-').map(Number)
      const { g, p, u, turn } = current()
      if (turn && u?.id === id && u.at === at && g.turn === stamp && !samIssue(g,p,u))
        void play({type:'sam', id, at, turn:stamp})
      break
    }
    case 'foundCity':
      settlementPanel()
      break
    case 'siteMove':
      if (modal === 'settlement' && current().turn && !busy && !turnPlan.preview) {
        close()
        pick(id,'touch')
      }
      break
    case 'settle': {
      if (modal !== 'settlement' || busy || turnPlan.preview || turnPlan.sending) break
      const [, , at, stamp] = btn.dataset.do!.split('-').map(Number)
      const { g, p, u, turn } = current()
      if (turn && u?.id === id && u.at === at && g.turn === stamp && !settlementReady(g,p,u))
        void play({ type:'found', id, at, turn:stamp })
      break
    }
    case 'inspectField':
      fieldPanel()
      break
    case 'placeField':
      if (modal === 'siteField' && chosen === id && current().turn && !busy)
        void play({type:'field',at:id})
      break
    case 'clearField':
      if (modal === 'clearField' && current().turn && chosen === Number(btn.dataset.do!.split('-')[2]) && !busy)
        void play({type:'clearField',id,at:chosen})
      break
    case 'cancelMove':
      selectTile(chosen)
      if (event.detail === 0) app.querySelector<HTMLButtonElement>('[data-do=tipPreview]')?.focus()
      break
    case 'plan':
      plan()
      break
    case 'cancelPlan':
      selectTile(planning)
      break
    case 'market':
    case 'tower':
      void play({ type: 'district', at: id, district: action })
      break
    case 'resource':
      resource()
      break
    case 'build':
      void play({ type: 'build', at: arg ? id : chosen,
        ...(modal === 'city' ? { city: chosen } : modal === 'resource' ? { city: projectCity } : {}) })
      break
    case 'viewFactory': {
      if (modal !== 'train' || !room?.game) break
      const { c, p } = current()
      if (!c?.city || c.owner !== p) break
      if (panelParent) back()
      else manage()
      shade.querySelector('.city-factory')?.scrollIntoView({ block: 'nearest' })
      break
    }
    case 'unitMore': {
      if (!room?.game || modal) break
      const slot = element('details')
      btn.setAttribute('aria-expanded', String(!slot.classList.toggle('quiet-card')))
      slot.scrollTop = 0
      break
    }
    case 'viewCare': {
      if (!room?.game || modal) break
      const { c, u, g, p } = current()
      if (c && u && u.p === p && injuryOptions(g, u)?.offer?.city.id === id) {
        selectTile(id, true)
        manage()
        shade.querySelector('.recover-site')?.scrollIntoView({ block: 'nearest' })
      }
      break
    }
    case 'switchCity': {
      const { g, p } = current()
      if (g.cells[id]?.city && g.cells[id].owner === p) {
        const wasPlanning = planning >= 0
        selectTile(id, true)
        if (wasPlanning) {
          planning = id
          board!.plan(sites(g, g.cells[id], p), id, true)
          board!.focus(id)
          details()
        }
        manage()
        shade.querySelector('.panel-scroll')!.scrollTop = 0
      }
      break
    }
    case 'city':
      manage()
      break
    case 'industry':
    case 'watch':
      void play({ type: 'upgrade', at: chosen, bonus: action })
      break
    case 'train':
      if (arg) void play({ type: 'train', at: chosen, kind: arg as Kind })
      else if (modal === 'city') openChild('city', manage, training)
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
    case 'returnView':
      board?.returnView()
      break
    case 'plus':
      board!.zoom(1.25)
      break
    case 'minus':
      board!.zoom(0.8)
      break
    case 'center':
      if (room?.settings.sandbox?.watch) watchPick(-1)
      else if (tracked >= 0) selectTile(-1)
      board!.fit(true)
      break
    case 'manage':
      close()
      selectTile(id, true)
      manage()
      break
    case 'focus':
      close()
      selectTile(id, true)
      break
    case 'deselect':
      selectTile(-1)
      break
    case 'tipFocus':
    case 'tipPreview': {
      if (busy || modal || offline || !board || !room?.game || !btn.isConnected) break
      const tip = turnTip()
      if (action === 'tipFocus' && tip?.focus !== undefined) {
        selectTile(tip.focus, true)
        if (event.detail === 0) app.querySelector<HTMLButtonElement>('[data-do=tipPreview], #details [data-do=train]')?.focus()
      } else if (action === 'tipPreview' && tip?.preview !== undefined && destination < 0) {
        // Use the same preview as the first tap on a blue dot. Never call
        // pick() twice or confirm a move from this shortcut.
        destination = tip.preview
        board.preview(destination)
        details()
        board.focus(destination, true)
        // Keyboard users can tab from Cancel to Move. Repeating Enter is safe.
        if (event.detail === 0) app.querySelector<HTMLButtonElement>('[data-do=cancelMove]')?.focus()
      }
      break
    }
    case 'nextunit': {
      const { g, p, u } = current()
      unitNav.nextReady(g,p,u)
      break
    }
    case 'end':
      if (fieldGroups.pending) {
        confirmAction('Leave group orders?', 'These orders have not been sent. End your turn and discard this selection?', 'discardGroupAndEnd', 'Discard and end')
        break
      }
      void play({ type: 'end' })
      break
    case 'discardGroupAndEnd':
      if (modal !== 'confirm' || !fieldGroups.pending || !current().turn) break
      close()
      fieldGroups.cancel()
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
  if (!modal && eligibleSupply(room) && e.key.toLowerCase() === 'v' && !e.defaultPrevented &&
      !e.metaKey && !e.ctrlKey && !e.altKey && !e.shiftKey && !e.repeat && !e.isComposing &&
      !(e.target as HTMLElement).closest('input,select,textarea,[contenteditable]') && !busy && !turnPlan.preview) {
    e.preventDefault()
    showSupplyMap()
    return
  }
  const target = e.target
  if (e.isComposing || e.defaultPrevented || (target instanceof HTMLElement &&
      (target.isContentEditable || target.closest('input,select,textarea,[role="textbox"]')))) return
  const key = e.key.toLowerCase()
  if (!modal && !e.metaKey && !e.ctrlKey && !e.altKey && !e.shiftKey &&
      ['arrowleft','arrowright','arrowup','arrowdown','r','x','enter','t','escape'].includes(key) &&
      !(key === 'enter' && target instanceof Element && target.closest('button,a'))) {
    if ((e.repeat && !key.startsWith('arrow')) || useUnitKey(key)) {
      e.preventDefault()
      e.stopPropagation()
      return
    }
  }
  if (!modal && unitNav.active && ['g','h','l','c'].includes(key)) {
    unitNav.cancel()
    board?.preview(-1)
    details()
  }
  if (key === 'c' && !modal && !e.metaKey && !e.ctrlKey && !e.altKey && !e.shiftKey && !e.repeat &&
      room?.game && canReviewCampaign(room.game,room.you) && planning < 0) {
    e.preventDefault()
    return openCampaign()
  }
  if (!modal && room?.game?.settings.strongholds && !room.settings.sandbox?.watch && e.key.toLowerCase()==='g' &&
      !e.metaKey && !e.ctrlKey && !e.altKey && !e.repeat && !(e.target as HTMLElement).closest('input,select,textarea')) {
    if (!busy && !turnPlan.preview && !turnPlan.sending) fieldGroups.click('group:start')
    return
  }
  if (!modal && room?.game?.settings.strongholds && !room.settings.sandbox?.watch && e.key.toLowerCase() === 'h' &&
      !e.metaKey && !e.ctrlKey && !e.altKey && !e.repeat && !(e.target as HTMLElement).closest('input,select,textarea')) {
    if (fieldGroups.open) fieldGroups.cancel()
    strong.click('keep:hq')
    return
  }
  if (!modal && room?.game && e.key.toLowerCase() === 'l' && !e.metaKey && !e.ctrlKey && !e.altKey) {
    displayOptions()
    return
  }
  if (
    !modal &&
    room?.settings.sandbox?.watch &&
    e.code === 'Space' &&
    !(e.target as HTMLElement).closest('button,input,select')
  ) {
    e.preventDefault()
    if (!e.repeat) element('god-play').click()
    return
  }
  if (e.key === 'Escape') {
    if (modal === 'handover') return
    if (modal) back()
    else if (room?.game) {
      if (room.settings.sandbox?.watch) {
        if (chosen !== -1 || follow >= 0 || tracked >= 0) watchPick(-1)
        else watchMenu()
        return
      }
      if (fieldGroups.open) fieldGroups.back()
      else if (strong.mapping) strong.cancel()
      else if (destination >= 0 || planning >= 0) selectTile(chosen)
      else if (chosen !== -1) selectTile(-1)
      else pause()
    }
  }
})
function countdown() {
  const timer = document.getElementById('timer')
  if (!timer) return
  if (!room?.deadline) {
    if (timer.textContent) timer.textContent = ''
    return
  }
  const left = Math.max(0, Math.ceil((room.deadline - Date.now() - clockDelta) / 1000))
  timer.style.color = left < 20 ? '#ff8974' : '#ffd564'
  const text =
    ' · ' +
    (left >= 3600
      ? Math.floor(left / 3600) + 'h ' + Math.floor((left % 3600) / 60) + 'm'
      : Math.floor(left / 60) + ':' + String(left % 60).padStart(2, '0'))
  if (timer.textContent !== text) timer.textContent = text
}
window.setInterval(countdown, 500)
function route(hash: string) {
  // Keep an ordinary invite through reload. A private transfer secret, on the
  // other hand, is consumed from the address bar as soon as it is read.
  menu(!portable && /^[A-Z2-9]{6}$/i.test(hash))
  const [c, token, purpose] = hash.split('.')
  if (!/^[A-Z2-9]{6}$/i.test(c) && !(archive && /^U[A-Z2-9]{6}$/i.test(c))) return
  code = c.toUpperCase()
  if (!preferences) {
    storageHelp()
    return
  }
  if (!portable && token && /^[0-9a-f]{48}$/.test(token)) {
    transfer = token
    if (purpose === 'guest' || /^bot-\d{1,2}$/.test(purpose)) {
      if (getKey(code)) {
        void connect(code)
        return
      }
      if (purpose !== 'guest') {
        const bot = Number(purpose.slice(4))
        overlay('claim', 'Join as a guest', `<div class="stack">
          <p>Take over the bot in <strong>House ${numberOf(bot)}</strong> with its cities, units, research and gold.</p>
          <p>Once everyone approves, you’ll enter at the start of the next round.</p>
          ${button('joinBot-' + bot, 'Join as guest', 'gold')}
          <small>Use the browser you want to play in. This invitation works once.</small></div>`)
        return
      }
      overlay('claim', 'Join the frontier', `<div class="stack">
        <p>Check in as a new player in room <strong>${code}</strong>. Once everyone agrees, you’ll enter automatically at the start of the next round.</p>
        <div class="subtle stack tight"><h3>Vast</h3><p>Your new capital and crews will start on the outer land.</p></div>
        ${button('joinExpansion', 'Join as a new player', 'gold')}
        <small>Use the browser you want to play in. This invitation works once.</small></div>`)
      return
    }
    if (purpose === 'return') {
      overlay('claim', 'Rejoin match', `<div class="stack"><p>Take your seat back from the bot in room <strong>${code}</strong>? You’ll keep your cities, units and current progress.</p>
        ${button('claim', 'Take my seat back', 'gold')}</div>`)
      return
    }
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
if (hosted && !location.hash) {
  const shortcut = location.search.slice(1)
  if (archive) {
    if (shortcut==='units') location.replace('/?units')
    else if (codes().length) resume()
  } else if (shortcut==='units') openUnitBook('air')
  else if (portable && shortcut==='local') localEntry()
  else if (shortcut==='host' || shortcut==='solo' || shortcut==='strongholds') {
    if (shortcut!=='strongholds') setup.era='ready'
    entry(shortcut==='host' && !portable ? 'host' : 'solo')
  }
}
if (hosted && portable && !location.hash && location.search === '?setup') {
  history.replaceState(null, '', location.pathname)
  newSandbox()
}
