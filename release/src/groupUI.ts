import { canOffer } from './routeOffer.ts'
import { hasPriority } from './unitRoles.ts'
import { travelPlan, canLand, type Itinerary } from './travelPlan.ts'
import { canReviewCampaign } from './campaignOrders.ts'
import { icon } from './art.ts'
import { type Board } from './board.ts'
import { type Action, type Cell, type Game, type Unit, dist, troops } from './rules.ts'
import { commandPlan, type CommandStep } from './commandPlan.ts'
import {
  groupFor,
  jobs,
  maxStops,
  policies,
  priorityOptions,
  validateGroup,
  type GroupJob,
  type Policy,
  type Task,
  type TaskGroup,
} from './groupOrders.ts'
import { paintInsignia } from './strongUI.ts'
import { validateDivision, type Division } from './divisions.ts'
import { availableUnits, divisionSettings, escaped, groupName, linkedCities, modeLabel, ready, recruits } from './divisionUI.ts'
import './group.css'
import './division.css'

// Older room servers do not understand a division-wide override.
const allowROE = true

type Host = {
  confirmRoute: () => boolean
  state: () => { g: Game; p: number; turn: boolean }
  board: () => Board | undefined
  ready: () => boolean
  modal: () => string
  clear: () => void
  restore: (at:number) => void
  play: (a: Action) => void
  overlay: (key: string, title: string, html: string, wide?: boolean) => void
  close: () => void
  details: () => void
  toast: (s: string) => void
}
type Phase = 'mission' | 'select' | 'target' | 'preview' | 'active'
type Shortcut = 'retarget' | 'more'
type Edit = Task & { fromMap?:number; quickRoute?: boolean; shortcut?: Shortcut; assignments?: string; stop?: number; replaceStop?: number; snapshot?: string; phase: Phase; focus?: number; active?: number; replacing?: number; seat: number; turn: number }
const disabled = (off: boolean) => (off ? ' disabled' : '')
const btn = (key: string, label: string, cls = '', off = false, name = '') =>
  '<button type="button" class="btn compact ' +
  cls +
  '" data-do="group:' +
  key +
  '"' +
  disabled(off) +
  (name ? ' aria-label="' + name + '" title="' + name + '"' : '') +
  '>' +
  label +
  '</button>'
const text = (c: Cell) => escaped(c.city?.name ?? '') || (c.beacon ? 'Beacon ' : '') + '(' + c.q + ', ' + c.r + ')'
const name = (u: Unit) => troops[u.kind].name + ' #' + u.id
const words = (n: number) => n + ' unit' + (n === 1 ? '' : 's')
const jobHint: Record<GroupJob, string> = {
  capture: 'Choose a town, beacon or tile.',
  campaign: 'Choose a starting focus. Members can split up for other towns and beacons.',
  move: 'Choose a tile, even in fog. Add more stops after the first.',
  defend: 'Pick a center to guard. The group stays in the area.',
  control: 'Pick a center to claim nearby towns and beacons.',
}
const fireHint: Record<Policy, string> = {
  free: 'Take safe attacks along the way.',
  objective: 'Start fights only near the goal.',
  return: 'Never strike first. Normal counters still apply.',
}

// Describe the current projected position. A report can refer to an earlier
// stop or an obstacle that has since moved. Never infer who moved the unit.
function autoStop(g: Game, m: TaskGroup, u?: Unit) {
  if (!u || m.job !== 'move' || m.members.length !== 1 || m.division) return ''
  const at = m.targets[0]
  if (u.at === at) return m.targets.length === 1 ? 'At stop · Holding here' : 'At stop #1'
  if (dist(g.cells[u.at], g.cells[at]) === 1 && g.players[u.p].seen.includes(at) &&
      canLand(u.kind, g.cells[at]) && g.units.some(v => v.at === at))
    return ready(g, u) ? 'Occupied · Retry at turn end' : 'Occupied · Retry next turn'
  if (u.moved && u.orderedTurn !== g.turn) return 'Route resumes next turn'
  return ''
}

export class GroupUI {
  private edit?: Edit
  private route?: Itinerary & { occupied?: boolean; beside?: boolean }
  private plan?: CommandStep[]
  private roe: number[] = []
  private listTop = 0
  private sheet?: { seat: number; turn: number; id: number; signature: string }
  constructor(private host: Host) {}
  get open() {
    return this.edit !== undefined
  }
  get pending() {
    return !!this.edit?.members.length && !this.edit.active
  }
  get panel() {
    return this.host.modal().startsWith('group-')
  }
  private canControl() {
    const { g, p, turn } = this.host.state()
    const me = g.players[p]
    return (
      g.settings.strongholds && turn && !!me && !me.out && !me.bot && !g.settings.sandbox?.watch
    )
  }
  bind(board: Board) {
    board.groupInput({
      active: () =>
        !this.host.ready() || this.host.modal() || !this.canControl()
          ? 'off'
          : !this.edit
            ? 'idle'
            : this.edit.phase === 'select'
              ? 'select'
              : 'off',
      select: (ids, add, tap) => this.select(ids, add, !!tap),
      target: (at) => this.pick(at),
      hint: () => this.host.toast('Hold the right button and drag around your units, or press G.'),
    })
  }
  reset() {
    this.roe = []
    this.sheet = undefined
    this.listTop = 0
    if (!this.edit) return
    this.edit = undefined
    this.plan = undefined
    const board = this.host.board()
    board?.cancelBox()
    board?.markGroup([])
    board?.briefing()
  }
  cancel() {
    const d=this.edit
    let unit:Unit|undefined
    if(d?.fromMap !== undefined) {
      const {g,p}=this.host.state()
      if(d.seat===p && d.turn===g.turn && this.canControl())
        unit=g.units.find(u=>u.p===p && u.id===d.fromMap)
      this.host.board()?.returnView()
    }
    this.reset()
    if (this.panel) this.host.close()
    if (unit) this.host.restore(unit.at)
    else this.host.details()
  }
  private begin(existing?: TaskGroup, shortcut?: Shortcut) {
    const top = this.host.modal() === 'group-list' ? this.scrollTop() : existing ? this.listTop : 0
    if (this.host.modal()) this.host.close()
    this.reset()
    this.listTop = top
    this.host.clear()
    const { g, p } = this.host.state()
    const own = new Set(g.units.filter(u => u.p === p).map(u => u.id))
    this.edit = {
      seat: p,
      turn: g.turn,
      job: existing?.job ?? 'move',
      fire: existing?.fire ?? 'free',
      radius: existing?.radius ?? 3,
      phase: existing ? 'active' : 'select',
      active: existing?.id,
      targets: existing?.targets.slice() ?? [],
      members: existing?.members.filter(id => own.has(id)) ?? [],
    }
    if (shortcut) {
      this.startChange(this.edit)
      this.edit.shortcut = shortcut
      if (shortcut === 'retarget') this.retarget(this.edit)
      else this.edit.phase = 'target'
      this.paint(shortcut === 'more')
    } else if (existing) this.paint(true)
    return this.edit
  }
  // Revisions cover the whole room. A poll from another tab can advance
  // that revision while replacing only the selected crews' assignments.
  private assignments(d: Edit) {
    const {g,p} = this.host.state()
    const selected = new Set(d.members)
    return JSON.stringify(g.players[p]?.groups?.filter(m=>m.members.some(id=>selected.has(id))) ?? [])
  }
  private changed(d: Edit) {
    const {g,p} = this.host.state()
    return d.turn !== g.turn || d.seat !== p ||
      (!d.active && !d.replacing && d.assignments !== undefined && d.assignments !== this.assignments(d))
  }
  private select(ids: number[], add: boolean, tap = false) {
    const { g, p } = this.host.state()
    const own = new Set(g.units.filter((u) => u.p === p).map((u) => u.id))
    ids = ids.filter((id) => own.has(id))
    if (!ids.length) return this.host.toast('Drag around your own units.')
    const edit = this.edit ?? this.begin()
    if (add && this.changed(edit)) return this.expired()
    const members = new Set(add ? edit.members : [])
    for (const id of ids) {
      if (tap && members.has(id)) members.delete(id)
      else members.add(id)
    }
    edit.members = [...members].sort((a, b) => a - b)
    edit.assignments = this.assignments(edit)
    this.paint()
  }
  private task(d: Edit): Task {
    return {
      members: d.members.slice(),
      targets: d.targets.slice(),
      job: d.job,
      fire: d.fire,
      radius: d.radius,
    }
  }
  private steps(d: Edit) {
    if (this.plan) return this.plan
    const { g, p } = this.host.state()
    const group = this.assigned(d)
    return (this.plan = group ? commandPlan(g, p, [group]) : [])
  }
  confirmationChanged() {
    // Replace the briefing so cached hover text and held presses expire together.
    if (this.edit?.phase === 'target') this.paint()
    else this.host.details()
  }
  // Forecast only on a new hovered tile. Recheck the same intent on click,
  // without ever committing the hover's plan or changing its draft.
  private quickMove(d: Edit, at: number) {
    if (!d.quickRoute || d.phase !== 'target' || d.job !== 'move' || d.members.length !== 1 ||
        d.targets.length || d.replacing || this.host.confirmRoute() || !this.host.ready() ||
        !this.canControl() || this.changed(d)) return
    const { g, p } = this.host.state()
    const unit = g.units.find(u => u.p === p && u.id === d.members[0])
    if (!unit || !ready(g, unit) || groupFor(g, p, unit.id) || g.units.some(v => v.at === at) ||
        (g.players[p].seen.includes(at) && !canLand(unit.kind, g.cells[at]))) return
    const order = validateGroup(g, p, { ...this.task(d), targets: [at] })
    return commandPlan(g, p, [order]).find(step => step.id === unit.id)?.move
  }
  private paint(fit = false, reuse = false) {
    const d = this.edit,
      board = this.host.board()
    if (!d || !board) return
    if (!reuse) this.plan = undefined
    this.route = undefined
    const { g, p } = this.host.state()
    const focus =
      d.focus !== undefined && d.members.includes(d.focus)
        ? g.units.find((u) => u.p === p && u.id === d.focus)
        : undefined
    if (focus) {
      const step = this.steps(d).find((s) => s.id === focus.id)
      board.markGroup([focus.id])
      board.briefing({
        origin: focus.at,
        pins: [step?.goal ?? d.targets[0]],
        steps: step ? [step] : [],
        single: true,
      })
      this.host.details()
      if (fit) board.fitOrders()
      return
    }
    delete d.focus
    board.markGroup(d.members)
    const origin = g.units.find((u) => u.p === p && u.id === d.members[0])?.at
    if (origin === undefined || d.phase === 'select' || d.phase === 'mission') board.briefing()
    else {
      const viewing = d.phase === 'preview' || d.phase === 'active'
      const radius =
        d.job === 'control' || d.job === 'defend' || d.fire === 'objective' ? d.radius : undefined
      const steps = viewing ? this.steps(d) : undefined
      const member = g.units.find(u => u.at === origin && u.p === p)
      if (viewing && member && d.members.length === 1 && d.job === 'move' && d.targets.length) {
        const goal = d.targets[0]
        const beside = g.players[p].seen.includes(goal) && !canLand(member.kind,g.cells[goal])
        const occupied = !beside && g.units.some(v => v.at === goal && v.id !== member.id)
        this.route = { ...travelPlan(g,member,goal,1,undefined,beside || occupied ? 1 : 0), occupied, beside }
      }
      const plotting = d.phase === 'target' && d.job === 'move' && d.members.length === 1 &&
        (!d.targets.length || d.replaceStop === 0)
      board.briefing({ origin, pins: d.targets, radius, steps, trail:this.route?.path,
        plotting, quickMove: plotting && d.quickRoute ? at => this.quickMove(d, at) : undefined,
        selectedStop:d.stop, route:d.job === 'move' || d.job === 'capture' })
    }
    this.host.details()
    if (fit) board.fitOrders()
  }
  // A click from a selected unit is always a preview, even on a mouse.
  // Only the existing explicit Route tool may send on the first click.
  offer(u:Unit,at:number) {
    const {g,p}=this.host.state()
    if(this.edit || !this.host.ready() || this.host.modal() || !this.canControl() || !canOffer(g,u,p,at))return false
    const leg=travelPlan(g,u,at)
    if(leg.blocked || leg.turns<2 || leg.next===undefined)return false
    const d=this.begin()
    d.members=[u.id]
    d.assignments=this.assignments(d)
    d.phase='preview'
    d.fromMap=u.id
    d.targets=[at]
    d.fire='return'
    this.paint(true)
    return true
  }
  pick(at: number, directRoute = false) {
    const d = this.edit
    if (!d) return false
    if (at === -2) {
      this.back()
      return true
    }
    if (at < 0 || d.phase === 'mission') return true
    if (d.phase === 'active' || d.phase === 'preview') {
      const { g, p } = this.host.state()
      if (d.phase === 'active' && hasPriority(g.settings) && this.assigned(d)?.division &&
          g.units.some(u => u.at === at && u.p >= 0 && u.p !== p)) {
        this.priorityPanel(d, at)
        return true
      }
      const crew = g.units.find((u) => u.at === at && u.p === p && d.members.includes(u.id))
      if (crew) {
        d.focus = crew.id
        this.paint(true, true)
      }
      return true
    }
    const { g, p } = this.host.state()
    if (!d.members.length) {
      this.host.toast('Select your units first.')
      return true
    }
    if (!g.cells[at]) return true
    const known = g.players[p].seen.includes(at)
    if (d.phase === 'select') {
      const c = g.cells[at]
      d.job = known && (c.city || c.beacon) && c.owner !== p ? 'capture' : 'move'
    }
    if (!known && d.job !== 'move') {
      this.host.toast('Pick an explored tile, or choose Move to enter fog.')
      return true
    }
    if (d.targets.includes(at)) {
      this.host.toast('That stop is already on the route.')
      return true
    }
    const quick = directRoute && this.quickMove(d, at) !== undefined
    if (d.replaceStop !== undefined) {
      d.targets[d.replaceStop] = at
      delete d.replaceStop
    } else {
      if (d.targets.length >= maxStops) return true
      d.targets.push(at)
    }
    delete d.quickRoute
    delete d.shortcut
    d.phase = 'preview'
    if (quick) {
      this.paint()
      this.click('group:send')
      return true
    }
    this.paint(true)
    return true
  }
  back() {
    const d = this.edit
    if (!d) return
    if (d.focus !== undefined) {
      delete d.focus
      this.paint(true, true)
      return
    }
    if (d.stop !== undefined || d.replaceStop !== undefined) {
      delete d.stop
      delete d.replaceStop
      if (d.phase === 'target') d.phase = 'preview'
      this.paint(true)
      return
    }
    if (d.shortcut === 'more' || (d.shortcut === 'retarget' && d.phase === 'mission')) {
      const top = this.listTop
      this.cancel()
      this.listTop = top
      return this.groupList()
    }
    if (d.phase === 'mission') {
      const { g, p } = this.host.state()
      const current = g.players[p].groups?.find(m => m.id === d.replacing)
      if (current) this.begin(current)
      else this.cancel()
      return
    }
    if (d.fromMap !== undefined && d.phase==='preview' && d.targets.length===1) return this.cancel()
    if (d.phase === 'select' || d.phase === 'active') return this.cancel()
    if (d.phase === 'preview') {
      d.targets.pop()
      d.phase = 'target'
    } else d.phase = d.targets.length ? 'preview' : d.replacing ? 'mission' : 'select'
    this.paint(d.phase === 'preview')
  }
  private retarget(d: Edit) {
    d.targets = []
    d.phase = 'mission'
  }
  private startChange(d: Edit) {
    if (!d.active) return
    d.snapshot = JSON.stringify(this.assigned(d))
    d.replacing = d.active
    delete d.active
    d.phase = 'preview'
  }
  private positionStop(d: Edit, index: number) {
    if (!Number.isInteger(index) || d.targets[index] === undefined) return
    d.stop = index
    this.paint()
    this.host.board()?.focus(d.targets[index],true)
  }
  private stopList(d: Edit, g: Game) {
    if (d.job !== 'move' && d.job !== 'capture') return ''
    const stops = d.targets.map((at, i) => {
      const label = text(g.cells[at])
      const action = 'stop:' + i
      return btn(action, '<b>' + (i + 1) + '</b><span>' + label + '</span>',
        'g-stop' + (i === d.stop ? ' current' : ''), false,
        'Stop ' + (i+1) + ', ' + label + '. Show on map and edit')
    }).join('')
    return '<div class="g-itinerary"><div class="g-stops" role="group" aria-label="Route stops">' +
      stops + '</div>' + (d.targets.length < maxStops ? btn('more','+ Stop','g-link',false,'Add a stop') : '') + '</div>'
  }
  private stopEditor(d: Edit, g: Game) {
    const i = d.stop!
    return '<div class="g-head">' + btn('doneStop', '‹', 'g-back', false, 'Back to orders') +
      '<h3>Stop ' + (i+1) + ' · ' + text(g.cells[d.targets[i]]) + '</h3>' +
      btn('doneStop','Done','g-link') + '</div><div class="g-buttons">' +
      btn('earlier','‹ Earlier','', i===0) + btn('later','Later ›','',i===d.targets.length-1) +
      btn('changeStop','Replace','squad-link') + btn('removeStop','Remove','red',d.targets.length===1) + '</div>'
  }
  private engagement(ids: number[]) {
    const { g, p } = this.host.state()
    const selected = new Set(ids)
    const units = g.units.filter((u) => u.p === p && selected.has(u.id))
    if (!units.length || units.length !== ids.length) return this.host.toast('Select your units again.')
    this.roe = ids.slice()
    const card = (policy: 'normal' | 'auto' | 'return', heading: string, info: string) => {
      const chosen = units.every((u) => (u.engagement ?? 'normal') === policy)
      return (
        '<button type="button" class="g-rule" aria-pressed="' +
        chosen +
        '" data-do="group:applyRule:' +
        policy +
        '">' +
        '<span class="g-check">' +
        (chosen ? icon('check') : '') +
        '</span><span><strong>' +
        heading +
        '</strong><small>' +
        info +
        '</small></span></button>'
      )
    }
    const past = g.players[p].reports?.find((r) => r.leader === 0 && selected.has(r.unit))
    const last =
      past?.attack !== undefined
        ? '<small>Last automatic attack · Round ' +
          past.round +
          ' · ' +
          text(g.cells[past.attack]) +
          '</small>'
        : ''
    const lead = units.length === 1 ? name(units[0]) : words(units.length)
    const group = units.some((u) => groupFor(g, p, u.id))
    const overrides = (g.players[p].groups ?? []).filter(m => m.division?.roe && m.members.some(id => selected.has(id)))
    const notice = overrides.length
      ? '<small>' + overrides.map(m => groupName(m) + ' · ' + policies[m.fire]).join('<br>') +
        '<br>Division ROE takes priority. Personal rules apply again on release.</small>'
      : ''
    this.host.overlay(
      'group-engage',
      'Rules of engagement',
      '<div class="keep group-panel"><h3 class="keep-section">' +
        lead +
        '</h3>' +
        notice +
        card('normal', 'Normal', 'Take orders from you or a group. No extra attacks.') +
        card(
          'auto',
          'Auto-engage',
          'At end turn, unused units can attack a visible enemy in reach. They never chase. A close victory can move the unit onto the tile.',
        ) +
        card(
          'return',
          'Return fire only',
          overrides.length ? 'Block automatic attacks outside divisions with their own ROE.' :
            'Block all automatic attacks, including group attacks. You can still order an attack yourself.',
        ) +
        '<small>' +
        (group ? 'Group orders take priority over Auto-engage. ' : '') +
        'Units still counter when attacked within range. These rules stay in effect until you change them.</small>' +
        last +
        btn('map', 'Back', 'squad-link') +
        '</div>',
    )
  }
  private scrollTop() {
    return document.querySelector('#shade .panel-scroll')?.scrollTop ?? 0
  }
  private groupList() {
    if (this.host.modal() === 'group-list') this.listTop = this.scrollTop()
    this.sheet = undefined
    const { g, p } = this.host.state()
    const groups = g.players[p].groups ?? []
    const own = new Map(g.units.filter(u => u.p === p).map(u => [u.id, u]))
    let decisions = 0
    const choices = groups.map(m => {
      const living = m.members.filter(id => own.has(id))
      if (!living.length) return ''
      const count = living.filter(id => ready(g, own.get(id)!)).length
      const path = m.job === 'move' || m.job === 'capture' ? '<div class="dv-route">' +
        m.targets.map((id,i) => btn('pin:'+m.id+':'+i,'<b>'+(i+1)+'</b><span>'+text(g.cells[id])+'</span>',
          'g-stop',false,'Show stop '+(i+1)+' on the map')).join('') +
        (m.targets.length < maxStops ? btn('more:' + m.id, '+ Stop', 'dv-append', false, 'Add a stop') : '') + '</div>' :
        '<small>'+text(g.cells[m.targets[0]])+'</small>'
      const mode = m.division?.mode ?? 'auto'
      const review = mode === 'review' && count > 0
      if (review) decisions++
      const links = m.division?.cities.length ?? 0
      const roe = m.division && allowROE
        ? (m.division.roe ? 'Division ROE · ' + policies[m.fire] + ' · ' + words(living.length) : 'ROE · ' + policies[m.fire] + ' + personal limits')
        : policies[m.fire]
      const stop = autoStop(g, m, own.get(living[0]))
      const status = review ? 'Review · Optional' : modeLabel[mode]
      const cityCount = links ? ' · ' + links + (links === 1 ? ' city' : ' cities') : ''
      return `<section class="keep-line dv-order${review ? ' dv-review' : ''}" data-mode="${mode}">
        <div class="dv-status"><span>${status}</span><span>${stop || (count + ' / ' + living.length + ' ready')}</span></div>
        <div class="keep-grow"><h3>${groupName(m)} · ${jobs[m.job]}</h3></div>
        <div class="keep-bottom">
          ${btn('view:' + m.id, 'View', review ? 'gold' : 'squad-link')}
          ${btn('retarget:' + m.id, 'Change objective', 'squad-link')}
        </div>
        <div class="keep-grow">${path}<small>${roe}${cityCount}</small></div>
        <div class="keep-bottom">
          ${btn('division:' + m.id, m.division ? (allowROE ? 'ROE & settings' : 'Settings') : 'Form division')}
          ${m.division ? btn('add:' + m.id, 'Add units') :
            m.job === 'move' && m.members.length === 1 ? btn('stopRoute:' + m.id, 'Release', 'red') : ''}
        </div>
        ${linkedCities(g, p, m)}</section>`
    }).join('')
    this.host.overlay(
      'group-list',
      'Orders',
      '<div class="keep group-panel">' +
        '<div class="keep-line"><div class="keep-grow"><h3>Choose units</h3><small>Tap units or drag a box.<span class="dv-mouse"> Shift-drag also works.</span></small></div>' +
        btn('new', 'Select', 'gold') +
        '</div>' +
        (canReviewCampaign(g,p) ?
          '<div class="keep-line"><div class="keep-grow"><h3>Division plan</h3><small>Review moves and city orders.</small></div>' +
          '<button type="button" data-do="campaign" class="btn compact gold">Review plan</button></div>' : '') +
        (decisions ? '<h3 class="keep-section">' + decisions + ' ready for review</h3><small>Open View to send orders or end your turn to skip.</small>' : '') +
        choices +
        '</div>',
    )
    const scroll = document.querySelector('#shade .panel-scroll')
    if (scroll) scroll.scrollTop = this.listTop
  }
  // Keep drafts in the open dialog only. A different seat, turn or roster
  // must never submit a name or selected units from the previous view.
  private signature(m: TaskGroup, adding: boolean) {
    const { g, p } = this.host.state()
    const choices = adding
      ? availableUnits(g, p).map(u => [u.id, u.kind, u.at, ready(g, u)])
      : [g.cells.filter(c => c.city && c.owner === p).map(c => c.id),
         g.players[p].groups?.map(other => other.division), g.players[p].production]
    const members = new Set(m.members)
    return JSON.stringify([m, choices, g.units.filter(u => u.p === p && members.has(u.id)).map(u => u.id)])
  }
  private divisionPanel(m: TaskGroup, adding: boolean) {
    const { g, p } = this.host.state()
    if (adding && !m.division) return
    if (this.host.modal() === 'group-list') this.listTop = this.scrollTop()
    this.sheet = { id: m.id, seat: p, turn: g.turn, signature: this.signature(m, adding) }
    const units = adding ? availableUnits(g, p) : []
    const body = adding
      ? `<h3 class="keep-section">${groupName(m)}</h3>
         <small>Add unassigned units to this division. Spent units wait until next turn.</small>
         ${recruits(g, units)}`
      : divisionSettings(g, p, m, allowROE)
    this.host.overlay(
      adding ? 'group-add' : 'group-division',
      adding ? 'Add units' : m.division ? 'Division settings' : 'Form division',
      `<div class="keep group-panel">
        ${body}
        ${!adding && m.division ? btn('unname', 'Remove division settings') : ''}
        <div class="keep-bottom dv-tools">
          <div role="alert"></div>
          ${btn('list', 'Orders')}
          ${adding ? btn('reinforce', 'Add units', 'gold', !units.length) : btn('saveDivision', 'Save division', 'gold')}
        </div>
      </div>`,
    )
    if (!adding) {
      const field = document.querySelector<HTMLInputElement>('#division-name')!
      const alert = document.querySelector<HTMLElement>('#shade .dv-tools [role="alert"]')!
      field.addEventListener('input', () => {
        alert.textContent = ''
        field.removeAttribute('aria-invalid')
      })
    }
    const add = document.querySelector<HTMLButtonElement>('#shade [data-do="group:reinforce"]')
    if (add) {
      add.disabled = true
      add.closest('.group-panel')!.addEventListener('change', () => {
        const count = this.checked('unit').length
        add.disabled = !count
        add.textContent = count ? 'Add · ' + count : 'Add units'
      })
    }
  }
  private checked(key: 'unit' | 'city') {
    return [...document.querySelectorAll<HTMLInputElement>('#shade input[name="division-' + key + '"]:checked')].map(el => Number(el.value))
  }
  private divisionAction(key: string) {
    const { g, p } = this.host.state()
    const modal = this.host.modal()
    const sheet = this.sheet
    const m = g.players[p].groups?.find(x => x.id === sheet?.id)
    if (!sheet || !m || sheet.seat !== p || sheet.turn !== g.turn ||
        this.signature(m, modal === 'group-add') !== sheet.signature) return this.cancel()
    if (key === 'reinforce' && modal === 'group-add') {
      const members = this.checked('unit')
      if (members.length) this.host.play({ type: 'reinforce', id: m.id, members })
      return
    }
    if (key === 'removeDivision' && modal === 'group-unname')
      return this.host.play({ type: 'division', id: m.id, division: null })
    if (modal !== 'group-division') return
    if (key === 'unname' && m.division) {
      this.host.overlay('group-unname', 'Remove settings?',
        `<div class="keep group-panel"><p>${groupName(m)} becomes Group ${m.id}. Its units keep their orders and resume automatic dispatch at turn end. City links end, but production continues.</p>
        <div class="keep-bottom">${btn('division:' + m.id, 'Cancel')}${btn('removeDivision', 'Resume auto', 'gold')}</div></div>`)
      return
    }
    if (key !== 'saveDivision') return
    const input = document.querySelector<HTMLInputElement>('#division-name')!
    const mode = document.querySelector<HTMLInputElement>('#shade input[name="division-mode"]:checked')!.value as Division['mode']
    let division: Division
    try {
      const rule = allowROE ? document.querySelector<HTMLInputElement>('#shade input[name="division-roe"]:checked')?.value : 'personal'
      if (!rule) throw new Error('Choose a division rule of engagement.')
      division = validateDivision(g, p, m, {
        name: input.value, mode, cities: this.checked('city'),
        ...(m.job === 'campaign' && document.querySelector<HTMLInputElement>('#campaign-reserves')?.checked ? { reserves: true } : {}),
        ...(rule === 'personal' ? {} : { roe: rule as Policy }),
      })
    } catch (error) {
      document.querySelector('#shade .dv-tools [role="alert"]')!.textContent =
        error instanceof Error ? error.message : 'Check your settings.'
      input.setAttribute('aria-invalid', 'true')
      input.focus()
      return
    }
    this.host.play({ type: 'division', id: m.id, division })
  }
  private assigned(d: Edit) {
    const { g, p } = this.host.state()
    if (d.active) return g.players[p].groups?.find(m => m.id === d.active)
    if (d.phase === 'preview') return validateGroup(g, p, this.task(d))
  }
  private priorityPanel(d: Edit, focus?: number) {
    const { g, p } = this.host.state()
    const m = this.assigned(d)
    if (!m?.division || !d.active || !hasPriority(g.settings)) return
    const { targets, reason } = priorityOptions(g, p, m)
    const choices = g.units.filter(u => targets.has(u.id))
    const defaultPlan = choices.length ? commandPlan(g, p, [{...m, priority:undefined}]) : []
    const unavailable = focus !== undefined && !choices.some(u => u.at === focus)
    const explanation = reason || (unavailable ? 'That rival is outside the current plan. Choose a safe option below.' : '')
    const list = choices.map(u => {
      const marked = u.id === m.priority?.target
      const place = text(g.cells[u.at])
      const planned = defaultPlan.filter(step => step.attack === u.at).length
      const label = planned ? 'Planned ×' + planned : 'Alternative'
      return btn('prefer:' + u.id, '<span>' + name(u) + (marked ? ' ★' : '') + '<em>' + label + '</em></span><small>' +
        place + ' · ' + u.hp + ' HP</small>', 'priority-card ' + (marked ? 'green' : u.at === focus ? 'gold' : ''), marked)
    }).join('')
    d.snapshot = JSON.stringify(m)
    this.host.overlay('group-priority', 'Priority this turn', `<div class="stack priority-panel">
      <div><h3>${groupName(m)} · ${policies[m.fire]}</h3><small>${jobs[m.job]} · ${text(g.cells[m.targets[0]])}</small></div>
      ${explanation ? '<p class="subtle">' + explanation + '</p>' : ''}
      ${list ? '<p>Planned shows where the division would act on its own. Favor a rival without changing the mission or gaining an extra action.</p>' + list : ''}
      ${m.priority ? btn('unmark', 'Clear priority') : ''}
      <small>${m.division.mode === 'review' ? 'Review mode waits for Send now.' : m.division.mode === 'auto' ?
        'Use Send now or let the division act at turn end.' : 'Paused divisions wait.'} The mark clears if you lose sight.</small>
      ${btn('map', 'Back to map', 'squad-link')}</div>`)
  }
  private inspect(confirm = false, fromList = false) {
    const d = this.edit
    if (!d) return
    const { g, p } = this.host.state()
    const units = new Map(g.units.filter((u) => u.p === p).map((u) => [u.id, u]))
    const steps = new Map(this.steps(d).map((s) => [s.id, s]))
    const path = d.targets.map((at) => text(g.cells[at])).join(' → ')
    const resume = 'Released units keep their progress and personal rules. Spent actions stay spent.'
    const overlap = d.members.filter((id) => groupFor(g, p, id)).length
    const note = d.active || d.replacing
      ? resume
      : (overlap ? 'Replaces previous group orders for ' + words(overlap) + '. ' : '') +
        resume
    const current = this.assigned(d)
    const division = current?.division
    const paused = division?.mode === 'paused'
    const title = d.active ? (division ? 'Division roster' : 'Group ' + d.active) : 'Review group'
    if (confirm && d.active) {
      if (!current) return this.expired()
      d.snapshot = JSON.stringify(current)
      this.host.overlay(
        'group-release',
        division ? 'Release division?' : 'Release group ' + d.active + '?',
        '<div class="keep group-panel"><p>' +
          (division ? 'Unlink all cities from ' + escaped(division.name) + '. City production continues. ' : '') +
          (current.job === 'move' && !division && d.members.length === 1 && units.has(d.members[0])
            ? 'Stop ' + name(units.get(d.members[0])!) + ' from following the route to ' + path
            : 'Stop this order for ' + words(d.members.length)) +
          '. ' +
          resume +
          '</p><div class="keep-bottom">' +
          btn(fromList ? 'keepRoute' : 'inspect', 'Cancel') +
          btn('release:' + d.active, division ? 'Release division' : 'Release group', 'red') +
          '</div></div>',
      )
      return
    }
    const rows = d.members
      .map((id) => {
        const u = units.get(id),
          s = steps.get(id)
        if (!u) return ''
        const move =
          s?.move !== undefined
            ? ' → ' + text(g.cells[s.move])
            : s?.clearField !== undefined
              ? ' · Clear field ' + text(g.cells[s.clearField])
              : ''
        const next = s?.attack !== undefined ? ' · Attack ' + text(g.cells[s.attack]) : ''
        const line = s
          ? text(g.cells[s.from]) + move + next + ' · ' + s.reason
          : paused ? 'Paused. No group orders.' : 'Already acted. Joins next turn.'
        return (
          '<div class="keep-line"><span class="keep-unit" aria-hidden="true" data-crew-art="' +
          u.kind +
          '"></span><div class="keep-grow"><h3>' +
          name(u) +
          '</h3><small>' +
          line +
          '</small></div>' +
          '<div class="g-row-tools">' +
          btn('focus:' + id, 'Map', 'squad-link', false, 'Show ' + name(u) + ' on map') +
          btn(
            'drop:' + id,
            d.active ? 'Detach' : 'Remove',
            '',
            (!!d.active && d.members.length === 1) || !!(d.replacing && division),
            (d.active ? 'Detach ' : 'Remove ') + name(u),
          ) +
          '</div></div>'
        )
      })
      .join('')
    const history = d.active
      ? (g.players[p].reports?.filter((r) => r.leader === -d.active!).slice(0, 20) ?? [])
      : []
    const past = history.length
      ? '<h3 class="keep-section">Recent orders</h3>' +
        history
          .map(
            (r) =>
              '<div class="keep-line"><div class="keep-grow"><h3>Round ' +
              r.round +
              ' · ' +
              troops[r.kind].name +
              ' #' +
              r.unit +
              '</h3><small>' +
              text(g.cells[r.from]) +
              (r.move !== undefined ? ' → ' + text(g.cells[r.move]) : '') +
              (r.attack !== undefined ? ' · Attack ' + text(g.cells[r.attack]) : '') +
              (r.goal !== undefined ? ' · Goal ' + text(g.cells[r.goal]) : '') +
              ' · ' +
              r.reason +
              '</small></div></div>',
          )
          .join('')
      : ''
    this.host.overlay(
      'group-inspect',
      title,
      '<div class="keep group-panel">' +
        '<h3 class="keep-section">' +
        (division ? escaped(division.name) + ' · ' + modeLabel[division.mode] + '<br>' : '') +
        jobs[d.job] +
        ' · ' +
        policies[d.fire] +
        '</h3><p>' +
        path +
        '</p><small>' +
        fireHint[d.fire] +
        ' ' +
        note +
        '</small>' +
        '<div class="keep-bottom">' +
        btn('map', 'Back to map', 'squad-link') +
        (d.active ? btn('confirm', division ? 'Release division' : 'Release group', 'red') : btn('save', division ? 'Save orders' : 'At end turn', 'gold')) +
        (d.active && division ? btn('add:' + d.active, 'Add units') : '') +
        '</div>' +
        '<h3 class="keep-section">' +
        (paused ? 'Paused' : (d.active ? 'This turn · ' : '') + steps.size + ' ready') +
        ' · ' +
        words(d.members.length) +
        '</h3>' +
        rows +
        past +
        '</div>',
      true,
    )
    paintInsignia(document.querySelector('#shade .panel')!, g, p)
  }
  private policySummary(d: Edit, g: Game) {
    const members = new Set(d.members)
    const rules = new Set(g.units.filter((u) => members.has(u.id)).map((u) => u.engagement ?? 'normal'))
    const rule =
      rules.size > 1
        ? 'Mixed rules'
        : rules.has('auto')
          ? 'Auto-engage'
          : rules.has('return')
            ? 'Return fire only'
            : ''
    return (rule ? rule + ' · ' : '') + 'Choose a mission or tap a destination.'
  }
  bar() {
    const d = this.edit
    if (!d) return ''
    const { g, p } = this.host.state()
    const count = d.members.length
    const ids = new Set(d.members)
    const available = g.units.filter((u) => ids.has(u.id) && u.p === p && ready(g, u)).length
    const close = btn('cancel', icon('close'), 'g-close', false, 'Close group controls')
    const back = btn('back', '‹', 'g-back', false, 'Go back')
    const header = (title: string, lead = '', action = '') =>
      '<div class="g-head">' + lead + '<h3 role="status">' + title + '</h3>' + action + close + '</div>'
    const note = (s: string) => '<small>' + s + '</small>'
    const actions = (s: string) => '<div class="g-buttons">' + s + '</div>'
    if (d.phase === 'mission')
      return header('Change objective', back) +
        note('Control holds one area. Campaign lets units split up. Pick a mission, then tap the map.') +
        actions((Object.keys(jobs) as GroupJob[])
          .map(k => btn('job:' + k, jobs[k], d.job === k ? 'gold' : '')).join(''))
    if (d.phase === 'select')
      return (
        header(
          count ? count + ' selected · ' + available + ' ready' : 'Select units',
          '',
          count
            ? btn('bulkRules', 'Rules', 'g-link', false, 'Rules of engagement') +
                btn('clear', 'Clear', 'g-link')
            : g.players[p].groups?.length
              ? btn('list', 'Orders', 'g-link')
              : canReviewCampaign(g,p) ? '<button type="button" data-do="campaign" class="btn compact gold" aria-keyshortcuts="C">Campaign</button>' : '',
        ) +
        note((count ? this.policySummary(d, g) : 'Tap your units or drag a box around them.') +
          (matchMedia('(pointer: coarse)').matches
            ? (count ? ' Tap units to add or remove.' : ' Pan with two fingers.')
            : (count ? ' Shift-drag adds. Space-drag pans.' : ' Hold Space and drag to pan.'))) +
        (count ? actions((Object.keys(jobs) as GroupJob[]).map(k => btn('job:' + k, jobs[k])).join('')) :
          canReviewCampaign(g,p) && !g.players[p].groups?.length ?
            note('Campaign splits up your army to claim towns and beacons.') : '')
      )
    if (d.phase === 'target')
      return (
        header(jobs[d.job] + ' · ' + words(count), back) +
        note(
          d.replaceStop !== undefined ? 'Pick a replacement for stop ' + (d.replaceStop+1) + '.' :
          d.targets.length ? 'Choose stop ' + (d.targets.length + 1) + ' of ' + maxStops + '.' :
          d.quickRoute && !this.host.confirmRoute() && matchMedia('(hover: hover)').matches ?
            'Hover to see what a click does. Shift-click to review.' :
          jobHint[d.job] + (d.job === 'move' ? '' : ' Tap an explored tile to preview.'),
        )
      )
    const current = this.assigned(d)
    const division = current?.division
    const paused = division?.mode === 'paused'
    if (d.focus !== undefined) {
      const index = d.members.indexOf(d.focus)
      const crew = g.units.find((u) => u.p === p && u.id === d.focus)
      if (crew && index >= 0) {
        const step = this.steps(d).find((s) => s.id === crew.id)
        const end = step?.attack ?? step?.clearField ?? step?.move
        const action =
          step?.attack !== undefined
            ? 'Attack'
            : step?.clearField !== undefined
              ? 'Clear field'
              : step?.move !== undefined
                ? 'Move'
                : 'Hold'
        const status = step
          ? (end !== undefined ? action + ' · ' + text(g.cells[end]) + ' · ' : '') + step.reason
          : paused ? 'Paused. No group orders.' : 'Already acted. Joins next turn.'
        const prev = btn('cycle:-1', '‹', 'g-back', count === 1, 'Previous group member')
        const next = btn('cycle:1', '›', 'g-back', count === 1, 'Next group member')
        return (
          header(
            name(crew) + '<span class="g-place">' + (index + 1) + ' / ' + count + '</span>',
            prev,
            next,
          ) +
          note(status) +
          actions(btn('all', 'All units', 'squad-link') + btn('inspect', d.active ? 'Roster' : 'Review'))
        )
      }
    }
    const path = d.targets.map((n) => text(g.cells[n])).join(' → ')
    const steps = this.steps(d)
    const route = this.stopList(d,g)
    if (d.stop !== undefined && d.targets[d.stop] !== undefined) return this.stopEditor(d,g)
    const t = this.route
    const stop = current && d.phase === 'active' && t
      ? autoStop(g, current, g.units.find(u => u.p === p && u.id === d.members[0])) : ''
    const eta = t ? '<span class="g-eta">' + (t.blocked ? 'Blocked' : t.occupied ? (t.turns ? 'Occupied' : 'Occupied · waiting') : t.turns === 0 ? (t.beside ? 'Beside stop' : 'At stop') :
      (t.uncertain ? '≈ ' : '') + t.turns + (t.turns === 1 ? ' turn' : ' turns') + (d.targets.length > 1 ? ' to #1' : '')) + '</span>' : ''
    if (d.phase === 'active')
      return (
        header(current ? groupName(current) : 'Group ' + d.active, '',
          btn('division:' + d.active, division ? (allowROE ? 'ROE & settings' : 'Settings') : 'Division', 'g-link') +
          btn('list', 'Orders', 'g-link')) + route +
        note((division ? modeLabel[division.mode] + ' · ' : '') + jobs[d.job] + (route ? '' : ' · ' + path) +
          ' · ' + policies[d.fire] + ' · ' + (stop ? 'Auto · ' + stop :
            !division && available && t && !t.blocked && !t.beside && !t.occupied && t.turns > 0
              ? available + ' ready · Auto · ' + eta + (d.targets.length === 1 ? ' to stop' : '')
              : available + ' ready' + (eta ? ' · ' + eta : ''))) +
        actions(
          btn('inspect', 'Roster') +
            btn('edit', 'Edit') +
            (division && hasPriority(g.settings) ?
              btn('priority', current?.priority ? '★ #' + current.priority.target : 'Priority', current?.priority ? 'green' : 'squad-link',
                false, current?.priority ? 'Change priority for this turn' : 'Priority this turn') :
              btn('confirm', 'Release', 'red')) +
            btn('dispatch', 'Send now', 'gold', !steps.length),
        )
      )
    const showRadius = d.job === 'defend' || d.job === 'control' || d.fire === 'objective'
    const range = showRadius
      ? btn('radius', d.radius + ' tiles', 'g-link', false, 'Change radius. Now ' + d.radius + ' tiles')
      : ''
    const rule = (key: Policy) =>
      '<button type="button" aria-pressed="' +
      (key === d.fire) +
      '" data-do="group:fire:' +
      key +
      '">' +
      policies[key] +
      '</button>'
    const waiting = g.units.filter((u) => u.p === p && ids.has(u.id) && u.engagement === 'return').length
    const changing = g.players[p].groups?.some((m) => m.members.some((id) => ids.has(id)))
    const breaking = !division && g.players[p].groups?.some(m => m.division && m.members.every(id => ids.has(id)))
    const leaving = !d.replacing && d.members.length === 1 ? groupFor(g,p,d.members[0]) : undefined
    const pending =
      (division?.roe ? ' · Division ROE' : waiting && d.fire !== 'return' ? ' · ' + waiting + ' return only' : '') +
      (breaking ? ' · Replaces a division and unlinks its cities' :
        leaving && leaving.members.length > 1 ? ' · Leaves ' + groupName(leaving) : changing ? ' · Updates existing orders' : '')
    const place = text(g.cells[d.targets[0]]) + (d.targets.length > 1 ? ' +' + (d.targets.length - 1) : '')
    const frequency = d.fromMap!==undefined ? 'Auto after sending' : paused ? 'Paused' : division?.mode === 'review' ? 'Review only' : 'Repeats each turn'
    return (
      header(d.fromMap!==undefined?'Review route':jobs[d.job] + '<span class="g-place">' + (route ? words(count) : place) + '</span>', back,
        (d.fromMap!==undefined && d.targets.length===1 ? btn('tile','Tile','g-link',false,'Inspect tile without sending') : '') + eta + range) + route +
      '<div class="g-policy" role="group" aria-label="Rules of engagement">' +
      rule('free') +
      rule('objective') +
      rule('return') +
      '</div>' +
      note('<strong class="g-frequency">' + frequency + ' · </strong>' + fireHint[d.fire] + pending) +
      actions(
        btn('inspect', 'Review · ' + count, 'squad-link') +
          (division ? btn('save', 'Save orders') : btn('save', 'At turn end', '', false, 'Start automatically at end turn')) +
          btn('send', 'Send now', 'gold', !steps.length),
      ) +
      (d.replacing ? actions(btn('retarget', 'Change objective', 'squad-link')) : '') +
      '<small class="g-repeat">' +
      (paused ? 'Paused. Save orders now and resume in Settings.' :
        division?.mode === 'review' ? 'Review mode. Only Send now dispatches units.' :
        t?.blocked ? t.blocked + ' Waiting for a route.' :
        t?.occupied ? 'Approaches this stop and waits for it to clear.' :
        t?.beside ? 'This unit stops beside the marked tile.' :
        d.fromMap!==undefined ? (t?.uncertain ? 'Auto rechecks fog each turn, then holds at the stop.' : 'Auto follows this route, then holds. Release to stop.') :
        d.job === 'move' ? (t?.uncertain ? 'Estimated through fog. Rechecks each turn.' : 'Follows the stops in order, then holds position.') :
        d.job === 'capture' ? 'Claims each stop, then defends the last one.' :
        'Repeats each turn until released. Used units wait.') + '</small>'
    )
  }
  // A poll can deliver another tab's changes while the old prompt is open.
  // Check the actual group again on commit even when no repaint has run.
  private unchanged(d: Edit) {
    const {g, p} = this.host.state()
    const group = g.players[p].groups?.find(m => m.id === (d.active ?? d.replacing))
    return d.turn === g.turn && d.seat === p && !!group && d.snapshot === JSON.stringify(group)
  }
  private expired() {
    this.cancel()
    this.host.toast('Group changed. Check the latest orders.')
  }
  refresh(action?: Action) {
    const d = this.edit
    const { g, p } = this.host.state()
    if (!this.canControl() || (d && (d.turn !== g.turn || d.seat !== p))) {
      this.reset()
      if (this.panel) this.host.close()
      return
    }
    const modal = this.host.modal()
    if (modal === 'group-division' || modal === 'group-add' || modal === 'group-unname') {
      const sheet = this.sheet
      if (!sheet || sheet.seat !== p || sheet.turn !== g.turn) return this.cancel()
      const m = g.players[p].groups?.find(m => m.id === sheet.id)
      const saved = (action?.type === 'division' || action?.type === 'reinforce') && action.id === sheet.id
      if (!saved && m && this.signature(m, modal === 'group-add') === sheet.signature) return
      const top = this.listTop
      this.reset()
      this.host.details()
      this.listTop = top
      this.groupList()
      if (!saved) this.host.toast('Group changed. Check the latest orders.')
      return
    }
    if (action?.type === 'engagement' && this.host.modal() === 'group-engage') {
      this.host.close()
      if (action.members.some(id => groupFor(g, p, id)?.division?.roe))
        this.host.toast('Personal rules saved. Division ROE still applies.')
      else if (!d)
        this.host.toast(
          action.policy === 'auto'
            ? 'Auto-engage enabled'
            : action.policy === 'return'
              ? 'Return fire only'
              : 'Normal orders restored',
        )
    }
    if (action?.type === 'groupOrder' && d) {
      const top = this.listTop
      this.reset()
      if (this.panel) this.host.close()
      const assigned = groupFor(g, p, action.order.members[0])
      if (d.replacing && assigned?.division) {
        this.host.details()
        this.listTop = top
        this.groupList()
      }
      this.host.toast(
        (assigned ? 'Group ' + assigned.id : 'Group order') +
          ' · ' +
          (action.dispatch ? 'Sent' : 'Saved') +
          (this.host.modal() === 'group-list' ? '' : ' · Review in Orders (G).'),
      )
      return
    }
    if (modal === 'group-priority' && d) {
      if (action?.type === 'priority' && action.id === d.active) {
        this.host.close()
        delete d.snapshot
        this.host.toast(action.target === null ? 'Priority cleared' : 'Priority set for this turn · Orders ready')
      } else if (!this.unchanged(d)) return this.expired()
      else this.priorityPanel(d)
    }
    if (modal === 'group-release' && action?.type === 'releaseGroup' && d?.active === action.id && !action.members)
      return this.cancel()
    if (d && this.changed(d)) return this.expired()
    if (d && (modal === 'group-release' || d.replacing) && !this.unchanged(d)) return this.expired()
    if (this.host.modal() === 'group-list') this.groupList()
    if (!d) return
    const own = new Set(g.units.filter(u => u.p === p).map(u => u.id))
    if (d.active) {
      const m = g.players[p].groups?.find((x) => x.id === d.active)
      if (!m) {
        this.reset()
        if (this.panel) this.host.close()
        return
      }
      d.members = m.members.filter(id => own.has(id))
      if (!d.members.length) return this.cancel()
      if (d.stop !== undefined && m.targets[d.stop] !== d.targets[d.stop]) delete d.stop
      d.job = m.job
      d.targets = m.targets.slice()
      d.fire = m.fire
      d.radius = m.radius
    } else if (d.members.some(id => !own.has(id)) ||
        (d.replacing && !g.players[p].groups?.some(m => m.id === d.replacing &&
          m.members.filter(id => own.has(id)).join() === d.members.join()))) {
      this.reset()
      if (this.panel) this.host.close()
      this.host.toast('The group changed. Select the units again.')
      return
    }
    this.paint()
    if (this.host.modal() === 'group-inspect') this.inspect()
  }
  click(raw: string) {
    const { g, p } = this.host.state()
    if (!this.canControl()) return this.host.toast('Select units on your turn.')
    const [, key, arg] = raw.split(':'),
      n = Number(arg)
    if ((key === 'retarget' || key === 'more') && arg !== undefined) {
      if (this.host.modal() !== 'group-list' || !this.host.ready()) return
      const m = g.players[p].groups?.find(m => m.id === n)
      if (!m || !g.units.some(u => u.p === p && m.members.includes(u.id))) return
      if (key === 'more' && ((m.job !== 'move' && m.job !== 'capture') || m.targets.length >= maxStops)) return
      return this.begin(m, key)
    }
    if (key === 'keepRoute' && this.host.modal() === 'group-release') {
      const top = this.listTop
      this.cancel()
      this.listTop = top
      return this.groupList()
    }
    if (key === 'stopRoute') {
      if (this.host.modal() !== 'group-list' || !this.host.ready()) return
      const m = g.players[p].groups?.find(m => m.id === n)
      if (!m || m.division || m.job !== 'move' || m.members.length !== 1 ||
          !g.units.some(u => u.p === p && u.id === m.members[0])) return
      this.begin(m)
      return this.inspect(true, true)
    }
    if (key === 'pin') {
      const m = g.players[p].groups?.find(m => m.id === n)
      const index = Number(raw.split(':')[3])
      if (m && m.targets[index] !== undefined) this.positionStop(this.begin(m),index)
      return
    }
    if (key === 'route') {
      const unit = g.units.find(u => u.p === p && u.id === n)
      if (this.edit || !unit) return
      const current = groupFor(g,p,n)
      if (current?.members.length === 1 && current.job === 'move') return this.begin(current)
      const d = this.begin()
      d.members = [n]
      d.quickRoute = !current
      d.assignments = this.assignments(d)
      d.phase = 'target'
      d.fire = 'return'
      return this.paint()
    }
    if (key === 'unit') {
      if (this.edit || !g.units.some(u => u.p === p && u.id === n)) return
      const group = groupFor(g,p,n)
      if (group) return this.begin(group)
      return this.select([n], false)
    }
    if (key === 'engage') return this.engagement([n])
    if (key === 'map') return this.host.close()
    if (key === 'applyRule') {
      if (this.host.modal() !== 'group-engage' || (arg !== 'auto' && arg !== 'normal' && arg !== 'return'))
        return
      return this.host.play({ type: 'engagement', members: this.roe.slice(), policy: arg })
    }
    if (key === 'start' || key === 'list') {
      if (this.edit || key === 'list' || g.players[p].groups?.length) return this.groupList()
      this.begin()
      return this.paint()
    }
    if (key === 'new') {
      this.begin()
      return this.paint()
    }
    if (key === 'division' || key === 'add') {
      const m = g.players[p].groups?.find(m => m.id === n)
      if (m) this.divisionPanel(m, key === 'add')
      return
    }
    if (['saveDivision', 'unname', 'removeDivision', 'reinforce'].includes(key)) return this.divisionAction(key)
    if (key === 'view') {
      const m = g.players[p].groups?.find((m) => m.id === n)
      if (m) this.begin(m)
      return
    }
    const d = this.edit
    if (!d) return
    switch (key) {
      case 'priority':
        return this.priorityPanel(d)
      case 'prefer':
      case 'unmark':
        if (!d.active || this.host.modal() !== 'group-priority' || !this.unchanged(d)) return this.expired()
        return this.host.play({type:'priority', id:d.active, turn:d.turn, target:key==='unmark' ? null : n})
      case 'tile': {
        if(d.fromMap===undefined || d.phase!=='preview' || d.targets.length!==1 || this.host.modal())return
        const stop=d.targets[0]
        this.reset()
        return this.host.restore(stop)
      }
      case 'cancel':
        return this.cancel()
      case 'back':
        return this.back()
      case 'clear':
        d.members = []
        d.assignments = undefined
        break
      case 'job':
        if (!d.members.length || !Object.hasOwn(jobs, arg)) return
        d.job = arg as GroupJob
        d.targets = []
        d.phase = 'target'
        break
      case 'more':
        if ((d.job !== 'capture' && d.job !== 'move') || d.targets.length >= maxStops) return
        this.startChange(d)
        d.phase = 'target'
        break
      case 'stop':
        return this.positionStop(d,n)
      case 'doneStop':
        delete d.stop
        return this.paint(true)
      case 'earlier':
      case 'later':
      case 'removeStop':
      case 'changeStop': {
        const i = d.stop
        if (i === undefined || d.targets[i] === undefined) return
        this.startChange(d)
        if (key === 'changeStop') {
          d.replaceStop = i
          d.phase = 'target'
        } else if (key === 'removeStop') {
          if (d.targets.length === 1) return
          d.targets.splice(i,1)
        } else {
          const j = i + (key === 'earlier' ? -1 : 1)
          if (d.targets[j] === undefined) return
          const old = d.targets[i]
          d.targets[i] = d.targets[j]
          d.targets[j] = old
        }
        delete d.stop
        return this.paint(true)
      }
      case 'fire':
        if (!Object.hasOwn(policies, arg)) return
        d.fire = arg as Policy
        break
      case 'radius':
        d.radius = d.radius === 2 ? 3 : d.radius === 3 ? 4 : 2
        break
      case 'focus':
        if (!d.members.includes(n)) return
        this.host.close()
        d.focus = n
        return this.paint(true, true)
      case 'cycle':
        if (d.focus === undefined || Math.abs(n) !== 1) return
        d.focus = d.members[(d.members.indexOf(d.focus) + n + d.members.length) % d.members.length]
        return this.paint(true, true)
      case 'all':
        delete d.focus
        return this.paint(true, true)
      case 'inspect':
        if (d.focus !== undefined) {
          delete d.focus
          this.paint(true, true)
        }
        return this.inspect()
      case 'bulkRules':
        return this.engagement(d.members)
      case 'retarget':
        if (!d.replacing) return
        this.retarget(d)
        break
      case 'edit':
        if (!d.active) return
        this.startChange(d)
        break
      case 'drop':
        if (!d.members.includes(n)) return
        if (d.active) return this.host.play({ type: 'releaseGroup', id: d.active, members: [n] })
        if (d.replacing && this.assigned(d)?.division) return
        if (this.changed(d) || (d.replacing && !this.unchanged(d))) return this.expired()
        d.replacing = undefined
        d.members = d.members.filter((id) => id !== n)
        d.assignments = this.assignments(d)
        if (!d.members.length) {
          this.host.close()
          return this.cancel()
        }
        this.paint()
        return this.inspect()
      case 'confirm':
        if (d.active) return this.inspect(true)
        return
      case 'release':
        if (d.active !== n || this.host.modal() !== 'group-release') return
        if (!this.unchanged(d)) return this.expired()
        d.snapshot = undefined
        return this.host.play({ type: 'releaseGroup', id: n })
      case 'dispatch':
        if (d.active) return this.host.play({ type: 'dispatchGroup', id: d.active })
        return
      case 'send':
      case 'save':
        if (this.changed(d) || (d.replacing && !this.unchanged(d))) return this.expired()
        if (d.phase === 'preview')
          return this.host.play({ type: 'groupOrder', order: this.task(d), dispatch: key === 'send' })
        return
    }
    this.paint()
  }
}
