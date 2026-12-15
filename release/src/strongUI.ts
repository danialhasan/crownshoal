import { trainingList, trainingFilters } from './unitGuide.ts'
import { hull, special, unitNotes, supportOnly } from './unitRoles.ts'
import { canReviewCampaign } from './campaignOrders.ts'
import { icon } from './art.ts'
import { fieldIcon } from './fieldArt.ts'
import {
  army, berth, canField, canHouse, capacity, cities, cityProductionIssue, dist, fieldCost, fieldSite, freeSite, has, hasWorks,
  landmarks, level, modern, needsFactory, nearby, on, populationGoal, studies, territory, trainCost, troops, yieldGold,
  type Action, type Cell, type Game, type Kind, type Project,
  type Tech, type Unit, type Work,
} from './rules.ts'
import type { Board } from './board.ts'
import { baseFor, fobIssue, forwardKinds, wallCost, wallIssue, wallTip, workIssue, workKinds, workSites, workValue, works } from './works.ts'
import { jobs } from './groupOrders.ts'
import { groupName, modeLabel } from './divisionUI.ts'
import { projectCost, projectLabel, queueLimit } from './production.ts'
import { playerTint, unitSprite, workIcon } from './sprites.ts'
import './strongholds.css'

type Host = {
  state: () => { g: Game; p: number; turn: boolean; draft: boolean }
  modal: () => string
  board: () => Board
  overlay: (key: string, title: string, body: string, wide?: boolean) => void
  play: (a: Action) => void
  close: () => void
  details: () => void
  toast: (text: string) => void
  select: (at: number, focus?: boolean) => void
  city: (at: number) => void
  plan: (at: number) => void
}
type Page = 'build' | 'units' | 'queue' | 'hq' | 'field' | 'welcome'
type MapTask = { type: 'site'; work: Work; at?: number }
  | { type: 'minefield'; at?: number }

const art = (name: Work | 'wall' | 'command') => '<span class="keep-art" aria-hidden="true" data-work-art="' + name + '"></span>'
const piece = (kind: Kind) => '<span class="keep-unit" aria-hidden="true" data-crew-art="' + kind + '"></span>'
const coin = (n: number) => '<span class="money">' + icon('coin') + n + '</span>'
const description = (s: string) => '<small>' + s + '</small>'
const spot = (c: Cell) => c.city?.name || (c.beacon ? 'Beacon ' : '') + '(' + c.q + ', ' + c.r + ')'
const titleOf = (u: Unit) => troops[u.kind].name + ' #' + u.id
const disabled = (flag: boolean) => flag ? ' disabled' : ''
const b = (id: string, label: string, cls = '', off = false, name = '') =>
  '<button type="button" class="btn compact ' + cls + '" data-do="keep:' + id + '"' + disabled(off) +
  (name ? ' aria-label="' + name + '" title="' + name + '"' : '') + '>' + label + '</button>'
const tab = (key: string, label: string, selected: boolean, off = false, name = '') =>
  '<button type="button" data-do="keep:' + key + '" aria-pressed="' + selected + '"' +
  (name ? ' aria-label="' + name + '" title="' + name + '"' : '') + disabled(off) + '>' + label + '</button>'
const row = (body: string, cls = '') => '<div class="keep-line ' + cls + '">' + body + '</div>'
const txt = (head: string, line = '') => '<div class="keep-grow"><h3>' + head + '</h3>' + (line ? description(line) : '') + '</div>'
const choices = (labels: string, cls = '') => '<div class="keep-tabs ' + cls + '">' + labels + '</div>'
const cash = (g: Game, p: number) => coin(g.players[p].gold) + ' <span class="keep-stat">' + icon('helm') + ' ' + army(g,p).length + '/' + capacity(g,p) + '</span>'
const team = (g: Game,p: number) => g.units.filter(u => u.p === p)
const noAction = (g: Game,p: number) => g.active !== p || g.players[p].out || g.winner !== null
export function paintInsignia(parent: Element, g: Game, p: number) {
  const t = playerTint(g, p)
  for (const node of parent.querySelectorAll<HTMLElement>('[data-field-art]:empty')) {
    const source = fieldIcon(t.color), canvas = document.createElement('canvas')
    canvas.width = source.width
    canvas.height = source.height
    canvas.getContext('2d')!.drawImage(source, 0, 0)
    node.append(canvas)
  }
  for (const node of parent.querySelectorAll<HTMLElement>('[data-work-art]:empty'))
    node.append(workIcon(node.dataset.workArt as Work | 'wall' | 'command', t.color, t.shadow))
  for (const node of parent.querySelectorAll<HTMLElement>('[data-crew-art]:empty')) {
    const kind = node.dataset.crewArt as Kind
    node.append(unitSprite(g.players[p].house, kind, hull(kind), t))
  }
}
function recruitNote(g: Game, p: number, c: Cell) {
  const group = g.players[p].groups?.find(m => m.division?.cities.includes(c.id))
  return group?.division ? 'Recruits join ' + groupName(group) + ' · ' + modeLabel[group.division.mode] + ' orders' : ''
}
export function queueSummary(g: Game, p: number, c: Cell) {
  return [productionNote(g,p,c), recruitNote(g,p,c)].filter(Boolean).join(' · ')
}
function productionNote(g: Game, p: number, c: Cell) {
  const q = g.players[p].production?.find(q => q.at === c.id)
  if (!q || (!q.items.length && !q.repeat)) return q?.last ? 'Finished ' + q.last : ''
  if (q.paused) return 'Queue paused'
  if (q.problem) return q.problem
  return (q.items.length ? projectLabel(g,q.items[0]) + ' next' : '') + (q.repeat ? (q.items.length ? ' · ' : '') + 'Repeat ' + troops[q.repeat].name : '')
}
export function workSummary(g: Game, c: Cell) {
  if (!c.work) return ''
  if (c.work === 'mill' || c.work === 'harbor') {
    const amount = workValue(g, c, c.work)
    return amount ? '+' + amount + ' gold per turn.' : 'Connect an orchard or sawmill for +1 gold per turn.'
  }
  return works[c.work].tip
}

export class StrongUI {
  private page: Page = 'hq'
  private at = -1
  private map?: MapTask
  private viewKey = ''
  constructor(private host: Host) {}
  get mapping() { return !!this.map }
  get open() { return this.host.modal().startsWith('keep-') }
  reset() {
    this.map = undefined
    this.viewKey = ''
    this.host.board()?.briefing()
  }
  private town() {
    const {g,p} = this.host.state(), c = g.cells[this.at]
    return c?.city && c.owner === p ? c : undefined
  }
  private panel(title: string, body: string, wide = true) {
    const {g,p} = this.host.state()
    const key = 'keep-' + this.page
    const ref = key + '/' + this.at
    const reset = this.viewKey !== ref
    this.host.overlay(key, title, '<div class="keep">' + body + '</div>', wide)
    this.viewKey = ref
    const panel = document.querySelector('#shade .panel')!
    if (reset) panel.querySelector('.panel-scroll')!.scrollTop = 0
    paintInsignia(panel, g, p)
  }
  private show(page: Page, id?: number) {
    this.page = page
    if (id !== undefined) this.at = id
    if (this.map) {
      this.reset()
      this.host.select(-1)
    }
    this.draw()
  }
  welcome() {
    this.page = 'welcome'
    this.draw()
  }
  private draw() {
    const {g,p,turn,draft} = this.host.state()
    if (g.winner !== null || !g.settings.strongholds || g.players[p].out) return this.host.close()
    if (this.page === 'welcome') {
      const capital = cities(g, p).find(c => c.city!.capital === p)!
      this.panel('The Fernreef campaign',
        '<p>Lead two towns against three rivals on a Vast map. This solo match starts with 32 gold and four units.</p>' +
        row(art('mill') + txt('Build Fernreef', 'Place a windmill beside an orchard. Queue a Library or repeat Guards.') +
          b('build:' + capital.id, 'Build', 'gold')) +
        row(art('command') + txt('Take Frostrock', 'Select your units, choose Capture and mark the town. Review the route before sending.') +
          '<button class="btn compact" type="button" data-do="group:new">Select units</button>') +
        row(art('fob') + txt('Open a forward base', 'Select the Guard south of the capital to build a new recruiting site.') +
          b('field:' + team(g,p).find(u => u.kind === 'guard')!.at, 'Inspect')) +
        b('focus:' + capital.id, 'Explore the map', 'keep-wide'), true)
      return
    }
    if (this.page === 'field') return this.field()
    if (this.page === 'hq') return this.headquarters()
    const city = this.town()
    if (!city) return this.host.close()
    const q = g.players[p].production?.find(q => q.at === city.id)
    const towns = cities(g,p), index = towns.indexOf(city)
    const arrow = (n: number) => b('town:' + towns[(index+n+towns.length)%towns.length].id, n < 0 ? '‹' : '›', 'keep-turn', towns.length < 2, n < 0 ? 'Previous city' : 'Next city')
    const top = '<div class="keep-top">' + arrow(-1) + '<span class="keep-grow">Level ' + level(city) + ' · ' + city.city!.pop + '/' + populationGoal(g,city) + ' population · +' + yieldGold(g,city) + ' gold</span>' +
      cash(g,p) + arrow(1) + '</div>' +
      choices(tab('build', 'Buildings', this.page === 'build') + tab('units', 'Units', this.page === 'units') + tab('queue', 'Queue' +
        (q?.items.length ? ' (' + q.items.length + ')' : '') + (q?.repeat ? ' ↻' : ''), this.page === 'queue')) +
      (draft ? description('Private plan. Edit production during your turn.') : !turn ? description('You can review this town now and edit it on your turn.') : '')
    const status = this.page === 'queue' ? '' :
      (q?.paused ? row(txt('Production paused', 'Queued orders and repeat units wait until you resume.') +
        b('resume', 'Resume', '', !turn || draft), 'keep-alert') : '') +
      ((q?.items.length ?? 0) >= queueLimit ? description('Queue full · Remove an order in Queue to add another. Repeat units do not use a slot.') : '')
    const content = this.page === 'build' ? this.catalog(city) : this.page === 'units' ? this.units(city) : this.queue(city)
    this.panel(city.city!.name, top + status + content + '<div class="keep-bottom">' + b('city', 'Manage city') + b('focus:' + city.id, 'Show on map') + '</div>')
  }
  private catalog(c: Cell) {
    const {g,p,turn,draft} = this.host.state()
    const me = g.players[p], q = me.production?.find(x => x.at === c.id)
    const issue = cityProductionIssue(g, c)
    const occupied = (at: number) => me.production?.some(t => t.items.some(x => x.at === at))
    const item = (picture: string, title: string, cost: number, tip: string, actions: string, cls = '') =>
      '<article class="keep-work ' + cls + '"><div class="keep-work-title">' + picture + txt(title) + coin(cost) +
      '</div><small>' + tip + '</small><div class="keep-buy">' + actions + '</div></article>'
    const buy = (type: 'wall' | 'factory' | 'housing', price: number, reason?: string) => reason ? description(reason) :
      q?.items.some(x => x.type === type) ? b('queue', 'View in queue') :
      b('direct:' + type, 'Build now', 'gold', !turn || !!issue || me.gold < price) +
      (!draft ? b('enqueue:' + type, '+ Queue', '', !turn || (q?.items.length ?? 0) >= queueLimit) : '')
    const line = (work: Work) => {
      const found = landmarks(g).works.find(site => site.built === c.id && site.work === work)
      const queued = q?.items.find(x => x.type === 'construct' && x.work === work)
      const sites = work === 'fob' ? this.bases(c) : workSites(g, c, work).filter(site => !occupied(site.id))
      const reason = work === 'fob' ? 'Move a ground unit 2–4 tiles from town onto open land without resources.'
        : c.city!.securing ? 'Secure this city first.' : work === 'harbor' ? 'Needs open shallow water.' : 'Needs open land. Grow the city to expand.'
      const action = found ? b('focus:' + found.id, icon('check') + ' Built · Locate', 'green') : queued ? b('queue', 'View in queue')
        : !sites.length ? description(reason)
        : b('site:' + work, 'Choose site · ' + sites.length, 'gold', !turn)
      const def = works[work]
      return item(art(work), def.name, def.cost, def.tip, action, found ? 'built' : '')
    }
    const palisade = item(art('wall'), 'Palisade', wallCost, wallTip, buy('wall', wallCost, wallIssue(g, c, p)))
    const factory = hasWorks(g) ? item('<span class="keep-art">' + icon('castle') + '</span>', 'Factory', 6,
      '+1 gold each turn. Train industrial units in this city.', buy('factory', 6, c.city!.factory ? 'Built here.' : '')) : ''
    const fieldsEnabled = g.settings.minefields === true && g.settings.strongholds && modern(g)
    const existingField = fieldsEnabled ? nearby(g,c).find(site => site.field === c.id && site.fieldOwner === p) : undefined
    const fieldSites = fieldsEnabled && !existingField ? this.minefieldSites() : []
    const minefield = fieldsEnabled ? item(
      '<span class="keep-art" aria-hidden="true" data-field-art></span>', 'Minefield', fieldCost,
      'Stops hostile land vehicles on entry and prevents their attack that turn. Troops and flyers pass. One per city.',
      existingField ? b('focus:' + existingField.id, icon('check') + ' Built · Locate', 'green') :
        c.city!.securing ? description('Secure this city first.') : !fieldSites.length ? description('Needs an empty land tile in this city’s territory.') :
          b('minefield', 'Choose site · ' + fieldSites.length, 'gold', !turn), existingField ? 'built' : '') : ''
    return (issue ? description(issue + ' Queued production waits until the city is ready.') : '') + '<div class="keep-works">' + line('mill') + line('harbor') + palisade + line('fob') +
      line('library') + line('barracks') + line('infirmary') + factory + minefield + '</div>' +
      row(txt('Harvests and districts', 'Choose a resource, market or watchtower directly on the map.') +
        b('plan', 'Plan tiles', '', !turn)) +
      (canHouse(g,c,p) ? row(txt('Housing', '+1 population for 3 gold.') + buy('housing', 3)) : '')
  }
  private bases(c: Cell) {
    const {g,p} = this.host.state()
    return army(g,p).map(u => g.cells[u.at]).filter(site => !workIssue(g,site,p,'fob') && baseFor(g,site,p)?.id === c.id)
  }
  private units(c: Cell) {
    const {g,p,turn,draft} = this.host.state()
    const me = g.players[p], q = me.production?.find(x => x.at === c.id)
    const units = trainingList(g,p,c)
    const blocked = c.city!.securing ? 'Secure this town first.' : c.city!.trained ? 'This town already trained a unit this turn.' :
      on(g,c.id) ? 'Move the unit out of town to train now.' :
      army(g,p).length >= capacity(g,p) ? 'Grow a town or build Barracks to support more units.' : ''
    const linked = recruitNote(g,p,c)
    return (linked ? description(linked) : '') + description('Train now or queue a unit for later. Repeat trains one per turn after the queue clears until you stop it or pick another unit. Each recruit costs gold only when trained. Queued units need space in or beside the city and ships need an open berth. New units act next turn.') +
      (blocked ? '<div class="keep-alert">' + blocked + ' You can still queue units.</div>' : '') +
      (q?.repeat ? row(txt('Repeating ' + troops[q.repeat].name, q.paused ? 'Paused' : 'One per turn when space and gold allow.') + b('stop','Stop repeat', '', !turn || draft), 'keep-repeat') : '') +
      (g.settings.roster || g.settings.trial?.roster ? trainingFilters() : '') +
      units.map(k => {
        const u = troops[k], cost = trainCost(g,p,k), locked = u.tech && !has(g,p,u.tech)
        const need = locked ? 'Requires ' + studies[u.tech as Tech][0] : needsFactory(k) && !c.city!.factory ? 'Needs a factory' :
          hull(k) && !berth(g,c) ? 'Needs an open coast' : ''
        const off = !turn || draft, repeated = q?.repeat === k
        const queued = q?.items.filter(o => o.type === 'train' && o.kind === k).length ?? 0
        const stats = u.hp + ' base HP · ' + u.move + ' base move' + (supportOnly(k)?'':' · '+u.range+' range') + (special(k)?'<br>'+unitNotes[k]:'')
        const detail = need || stats + (me.gold < cost ? '<br>Need ' + (cost - me.gold) + ' more gold to train now' : '')
        return row(piece(k) + txt(u.name + ' ' + coin(cost), detail + (queued ? ' · ' + queued + ' queued' : '')) +
          '<div class="keep-choices">' +
          b('train:' + k, draft ? 'Plan' : 'Train', 'gold', !turn || !!blocked || !!need || me.gold < cost, (draft ? 'Plan ' : 'Train ') + u.name) +
          b('once:' + k, '+ Queue', '', off || (q?.items.length ?? 0) >= queueLimit, 'Queue ' + u.name) +
          b((repeated ? 'stop' : 'repeat:' + k), repeated ? 'Stop' : 'Repeat', repeated ? 'green' : '', off,
            (repeated ? 'Stop repeating ' : 'Repeat ') + u.name) + '</div>', 'keep-training' + (repeated ? ' keep-repeat' : ''))
      }).join('')
  }
  private queue(c: Cell) {
    const {g,p,turn,draft} = this.host.state()
    const q = g.players[p].production?.find(x => x.at === c.id)
    const off = !turn || draft
    const intro = description('One order each turn after income. Queued orders go first, then repeat units. Cities rotate priority. Blocked orders wait for free and retry next turn. Growth orders are removed when the city reaches 5 population.')
    const linked = recruitNote(g,p,c)
    let html = (linked ? description(linked) : '') + intro
    if (q?.problem) html += '<div class="keep-alert">' + q.problem + '</div>'
    if (q?.last) html += description('Most recently finished · ' + q.last)
    if (q?.paused && !q.repeat && !q.items.length) html += row(txt('Production paused', 'New orders will wait until you resume.') +
      b('resume', 'Resume', '', off), 'keep-alert')
    if (!q || (!q.repeat && !q.items.length)) return html + row(art('mill') + txt('Queue empty', 'Pick a building or unit above to get started.')) +
      '<div class="keep-bottom">' + b('build','Browse buildings','gold') + b('units','Queue units') + '</div>'
    html += row(txt(q.paused ? 'Production paused' : 'Production active',
        q.items.length + ' of ' + queueLimit + ' orders' + (q.repeat ? ' · Repeat on' : '')) +
      b(q.paused ? 'resume' : 'pause', q.paused ? 'Resume' : 'Pause', '', off))
    html += q.items.map((o,i) => {
      const tile = g.cells[o.at]
      const label = projectLabel(g,o)
      const picture = o.type === 'train' ? piece(o.kind) : o.type === 'construct' ? art(o.work) : o.type === 'wall' ? art('wall') :
        '<span class="keep-art">' + icon('castle') + '</span>'
      return row('<span class="keep-n">' + (i+1) + '</span>' + picture +
        txt(label + ' ' + coin(projectCost(g,p,o)), o.at === c.id ? (i ? 'Waiting' : 'First in line') : 'Tile ' + spot(tile)) +
        '<div class="keep-choices">' + (i ? b('up:' + i, '↑', '', off, 'Move ' + label + ' up') : '') +
        b('drop:' + i, '×', '', off, 'Remove ' + label) + '</div>', 'keep-order')
    }).join('')
    if (q.repeat) html += row(piece(q.repeat) + txt('Repeat ' + troops[q.repeat].name, trainCost(g,p,q.repeat) + ' gold when trained.') +
        b('stop', 'Stop repeat', '', off), 'keep-repeat')
    return html
  }
  private field() {
    const {g,p,turn,draft} = this.host.state(), c = g.cells[this.at]
    if (!c) return this.host.close()
    const home = c.work === 'fob' ? g.cells[c.built!] : baseFor(g, c, p)
    const issue = c.work === 'fob' ? fobIssue(g,c,p) : workIssue(g,c,p,'fob')
    const valid = !!home?.city && home.owner === p
    let body = row(art('fob') + txt(valid ? home.city!.name + ' outpost' : 'Forward base', works.fob.tip) + coin(g.players[p].gold))
    if (c.work !== 'fob') body += description(issue || 'Build on this tile. Move the builder away before recruiting.') +
      b('found:' + c.id, 'Build base ' + coin(works.fob.cost), 'gold keep-wide', !!issue || !turn || g.players[p].gold < works.fob.cost)
    else {
      if (issue) body += description(issue)
      const linked = valid && recruitNote(g,p,home!)
      if (linked) body += description(linked)
      if (valid) for (const k of forwardKinds) {
        const t = troops[k], cost = trainCost(g,p,k), unlocked = has(g,p,t.tech)
        body += row(piece(k) + txt(t.name, unlocked ? t.hp + ' base HP' : 'Requires Tactics') +
          b('baseTrain:' + k, 'Train ' + coin(cost), 'gold', !!issue || !turn || !unlocked || g.players[p].gold < cost || army(g,p).length >= capacity(g,p)))
      }
    }
    if (draft) body += description('Your order goes into the private plan.')
    this.panel('Forward base',body + b('focus:' + c.id, 'Show on map', 'keep-wide'), false)
  }
  private headquarters() {
    const {g,p,turn,draft} = this.host.state()
    const groups = g.players[p].groups ?? [], towns = cities(g,p)
    const canEdit = turn && !draft
    const groupButton = (id: string, label: string) => canEdit
      ? '<button type="button" class="btn compact squad-link" data-do="group:' + id + '">' + label + '</button>' : ''
    let body = row(art('command') + txt('Groups &amp; divisions', groups.length ? groups.length + ' active orders' : 'No standing group orders') + cash(g,p))
    if (canEdit) body += row(txt('Select units', 'Tap your units or drag a box around them. Save a group order to form a division.') +
      groupButton('new','Select units') + (groups.length ? groupButton('list','Orders') : ''))
    if (canEdit && canReviewCampaign(g,p))
      body += row(txt(groups.length ? 'Division plan' : 'Campaign',groups.length ? 'Review the next moves and optional city orders.' :
        'Split up to claim towns and beacons. Review the orders before starting.') +
        '<button type="button" class="btn compact gold" data-do="campaign" aria-keyshortcuts="C">' +
        (groups.length ? 'Review plan' : 'Campaign') + '</button>')
    body += groups.map(m => {
      const unit = g.units.find(u => u.p === p && m.members.includes(u.id))
      const count = m.members.length + (m.members.length === 1 ? ' unit' : ' units')
      return row((unit ? piece(unit.kind) : '') + txt(groupName(m), count + ' · ' + jobs[m.job] +
        (m.division ? ' · ' + modeLabel[m.division.mode] : '')) + groupButton('view:' + m.id, 'View'))
    }).join('')
    const mine = g.units.filter(u => u.p === p).sort((a,b) => a.id - b.id)
    if (mine.length) {
      const assigned = new Map(groups.flatMap(m => m.members.map(id => [id, groupName(m)] as const)))
      body += '<details class="keep-pool"><summary>Find a unit · ' + mine.length + '</summary>' +
        mine.map(u => row(txt(titleOf(u), (assigned.get(u.id) || 'Independent') + ' · ' +
          (u.skipTurn === g.turn ? 'Skipped' : u.used ? 'Done' : turn ? 'Ready' : 'Waiting')) +
          b('focus:' + u.at, 'Show', '', false, 'Show ' + titleOf(u)))).join('') + '</details>'
    }
    body += '<h3 class="keep-section">Towns · ' + towns.length + '</h3>'
    body += towns.map(c => {
      const queue = queueSummary(g,p,c)
      return row(txt(spot(c), queue || 'Level ' + level(c) + ' · +' + yieldGold(g,c) + ' gold per turn') +
        '<div class="keep-choices">' + b('build:' + c.id, 'Build') +
        b('units:' + c.id, 'Units', '', false, 'Units in ' + spot(c)) +
        b('queue:' + c.id, 'Queue') + '</div>', 'keep-town')
    }).join('')
    this.panel('Headquarters', body)
  }
  private minefieldSites() {
    const {g,p} = this.host.state(), c = this.town()
    if (!c || g.settings.minefields !== true || !g.settings.strongholds || !modern(g)) return []
    return nearby(g,c).filter(site => fieldSite(g,site,p)?.id === c.id &&
      !g.players[p].production?.some(q => q.items.some(x => x.at === site.id)))
  }
  private freeSites(work: Work) {
    const {g,p} = this.host.state(), c = this.town()
    if (!c) return []
    if (work === 'fob') return this.bases(c)
    return workSites(g,c,work).filter(site => !g.players[p].production?.some(q => q.items.some(x => x.at === site.id)))
  }
  private enter(task: MapTask) {
    this.host.close()
    this.host.select(-1)
    this.map = task
    this.drawMap(true)
    this.host.details()
  }
  private drawMap(enter = false) {
    const m = this.map, board = this.host.board()
    if (!m) return
    if (m.type === 'minefield') {
      if (!this.town()) return this.cancel()
      const sites = this.minefieldSites()
      board.plan(new Map(sites.map(c => [c.id,false])), this.at, enter)
      if (m.at !== undefined && !sites.some(c => c.id === m.at)) delete m.at
      board.briefing({origin:this.at,pins:m.at !== undefined ? [m.at] : []})
      if (enter) board.focus(sites.length === 1 ? sites[0].id : this.at)
      return
    }
    if (m.type === 'site') {
      if (!this.town()) return this.cancel()
      const sites = this.freeSites(m.work)
      board.plan(new Map(sites.map(c => [c.id,false])), this.at, enter)
      if (m.at !== undefined && !sites.some(c => c.id === m.at)) delete m.at
      board.briefing({origin:this.at,pins:m.at !== undefined ? [m.at] : [],ghost:m.work})
      if (enter) board.focus(sites.length === 1 || m.work === 'fob' ? sites[0]?.id ?? this.at : this.at)
      return
    }
  }
  cancel() {
    this.reset()
    this.host.select(-1)
  }
  pick(at: number) {
    const m = this.map
    if (!m) return false
    if (at === -2) this.cancel()
    if (at < 0) return true
    const {g,p} = this.host.state()
    if (m.type === 'minefield') {
      if (!this.minefieldSites().some(c => c.id === at)) {
        this.host.toast('Choose a highlighted site for this town.')
        return true
      }
      m.at = at
    } else if (m.type === 'site') {
      if (!this.freeSites(m.work).some(c => c.id === at)) {
        this.host.toast(workIssue(g,g.cells[at],p,m.work) || 'Choose a highlighted site for this town.')
        return true
      }
      m.at = at
    }
    this.drawMap()
    this.host.details()
    return true
  }
  mapBar() {
    const m = this.map
    if (!m) return ''
    const {g,p,draft,turn} = this.host.state()
    const back = b('mapCancel','Back')
    const bar = (title: string, line: string, buttons: string) =>
      txt(title,line) + '<div class="keep-bottom">' + buttons + '</div>'
    if (m.type === 'minefield') {
      const site = m.at === undefined ? undefined : g.cells[m.at]
      return bar('Minefield ' + coin(fieldCost), !site ? 'Pick a highlighted tile.' :
        spot(site) + ' · Persists until cleared by a ready ground unit on or beside it, or this city is lost. Clearing uses the unit’s turn.',
        back + (site ? b('placeField', draft ? 'Plan minefield' : 'Build minefield', 'gold',
          !turn || g.players[p].gold < fieldCost || !this.minefieldSites().some(c => c.id === site.id)) : ''))
    }
    if (m.type === 'site') {
      const site = m.at === undefined ? undefined : g.cells[m.at]
      const name = works[m.work].name, cost = works[m.work].cost
      const full = (g.players[p].production?.find(q => q.at === this.at)?.items.length ?? 0) >= queueLimit
      const hint = !site ? 'Pick a highlighted tile.' :
        m.work === 'mill' || m.work === 'harbor' ? '+' + workValue(g,site,m.work) + ' gold per turn here' :
        m.work === 'fob' ? 'Move your crew away to recruit here.' : spot(site)
      return bar(name + ' ' + coin(cost), hint + (site?.resource ? ' · Replaces resource' : '') + (full && m.work !== 'fob' && !draft ? ' · Queue full' : ''),
        back + (site ? (m.work !== 'fob' && !draft ? b('place:queue','+ Queue','',!turn || full) : '') +
          b('place:now',draft ? 'Plan' : 'Build now','gold',!turn || g.players[p].gold < cost) : ''))
    }
    return ''
  }
  refresh(a?: Action) {
    if (this.map) {
      if (this.map.type === 'minefield' && a?.type === 'field') this.show('build')
      else if (this.map.type === 'site' && (a?.type === 'construct' || a?.type === 'enqueue')) {
        if (a.type === 'enqueue') this.show('queue',a.at)
        else this.show('build')
      }
      else {
        this.drawMap()
        this.host.details()
      }
      return
    }
    if (!this.open) return
    if (a?.type === 'enqueue' && this.page === 'build') return this.show('queue',a.at)
    this.draw()
  }
  click(raw: string) {
    const [,key,arg,extra,recipient] = raw.split(':')
    const {g,p} = this.host.state()
    if (!g.settings.strongholds || g.winner !== null || g.players[p].out) return
    const host = this.host, play = host.play, at = this.at, n = Number(arg), map = this.map
    switch (key) {
      case 'hq': return this.show('hq')
      case 'town': return this.show(this.page,n)
      case 'build': case 'units': case 'queue': case 'field':
        return this.show(key,arg === undefined ? undefined : n)
      case 'focus': this.reset(); host.close(); return host.select(n,true)
      case 'city': return host.city(at)
      case 'plan': return host.plan(at)
      case 'minefield':
        if (g.settings.minefields === true && modern(g) && this.town()) return this.enter({type:'minefield'})
        return
      case 'placeField':
        if (map?.type === 'minefield' && map.at !== undefined && this.host.state().turn &&
            g.players[p].gold >= fieldCost && this.minefieldSites().some(c => c.id === map.at))
          play({type:'field',at:map.at})
        return
      case 'site': return this.enter({type:'site',work:arg as Work})
      case 'direct': return play({type:arg as 'wall'|'housing'|'factory',at})
      case 'enqueue': return play({type:'enqueue',at,order:{type:arg as 'wall'|'housing'|'factory',at}})
      case 'once': case 'repeat':
        return play({type:'enqueue',at,order:{type:'train',kind:arg as Kind,at},repeat:key === 'repeat'})
      case 'stop': case 'pause': case 'resume': case 'clear': return play({type:'queue',at,op:key})
      case 'up': case 'drop': return play({type:'queue',at,op:key,index:n})
      case 'found': return play({type:'construct',work:'fob',at:n})
      case 'baseTrain': case 'train': return play({type:'train',kind:arg as Kind,at})
      case 'harvest': case 'district': case 'work': {
        const city = key === 'harvest' ? Number(extra) : Number(recipient)
        const order: Project = key === 'harvest' ? {type:'build',at:n,city} :
          key === 'district' ? {type:'district',at:n,district:extra as 'market'|'tower'} :
            {type:'construct',at:n,work:extra as Work}
        return play({type:'enqueue',at:city,order})
      }
      case 'raise': return play({type:'construct',at:n,work:extra as Work})
      case 'mapCancel': return this.show('build')
      case 'place':
        if (map?.type === 'site' && map.at !== undefined) {
          const order: Project = {type:'construct',at:map.at,work:map.work}
          play(arg === 'queue' ? {type:'enqueue',at,order} : order)
        }
        return
    }
  }
}
