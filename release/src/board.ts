import { canOffer } from './routeOffer.ts'
import { hasPriority } from './unitRoles.ts'
import { hasRoster } from './unitRoles.ts'
import { wing, hull, hasCoverRules, coverUnit } from './unitRoles.ts'
import { TankScene } from './tankScene.ts'
import { paintSupply } from './supplyArt.ts'
import type { SupplyNetwork } from './supply.ts'
import { keyboardPan } from './keyboardPan.ts'
import { exchange, placeLine, type BubbleBlocker, type Chatter, type Line } from './crewTalk.ts'
import { ImpactShot, impactSites } from './impact.ts'
import type { Disaster, Hazard } from './disasters.ts'
import type { ActionSound } from './sound.ts'
import { Headings, vehicle, bearingOnBoard } from './headings.ts'
import {
  random,
  atCoordinate,
  level,
  maxHp,
  moves,
  nearby,
  on,
  targets,
  type Cell,
  type Game,
  type Unit,
  type Kind,
} from './rules.ts'
import type { View } from './protocol.ts'
import { tileSprite, unitSprite, playerTint, badgePixels, workBadge, workIcon } from './sprites.ts'
import { PoliticalMap, houseMark } from './political.ts'
import { style, overview, numbers, numberOf, showCityNumber } from './mapStyle.ts'
import { battleOffset, paintBattle, type Battle, type Clash } from './battleFx.ts'
import { fieldIcon } from './fieldArt.ts'

import type { Work } from './rules.ts'
import type { CommandStep } from './commandPlan.ts'
import { travelPlan, canLand } from './travelPlan.ts'
import { groupFor } from './groupOrders.ts'
import { layoutArmies, markerAt, paintArmy, type ArmyMarker, type ProjectedCrew } from './overviewMarkers.ts'
type Brief = {
  origin: number
  pins: number[]
  route?: boolean
  trail?: number[]
  plotting?: boolean
  passive?: boolean
  quickMove?: (at: number) => number | undefined
  firstLeg?: number
  arrival?: string
  selectedStop?: number
  radius?: number
  steps?: CommandStep[]
  single?: boolean
  ghost?: Work
}
type Point = { x: number; y: number }
// Renderer coordinates are in map units. Artwork is sampled at a higher
// resolution, so source dimensions must never determine a token's footprint.
const tokenWidth=46, tokenHeight=48
type UnitPick = Point & {
  id: number; owner: number; at: number
  art?: HTMLCanvasElement; radius?: number
  baseY?: number; badge?: { halfW: number; halfH: number }; idle?: boolean; grouped?: boolean
}
const point = (c: Cell) => ({ x: (c.q - c.r) * 40, y: (c.q + c.r) * 24 })
const lift = (c: Cell) => c.height ?? (c.terrain === 'hill' ? 11 : c.terrain === 'sea' ? 0 : 7)
const tokenPoint = (c: Cell) => ({
  x: point(c).x + (c.city || c.beacon ? 12 : 0),
  y: point(c).y + (c.city ? -9 : c.beacon ? 0 : -lift(c)),
})
const polygon = [
  [-40, 0],
  [0, -24],
  [40, 0],
  [0, 24],
]
const gap = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y)
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches
export class Board {
  private ctx: CanvasRenderingContext2D
  private w = 0
  private h = 0
  private z = 1
  private fitScale = 1
  private x = 0
  private y = 0
  private r: View
  private g: Game
  private sel = -1
  private hover = -1
  private brief?: Brief
  private pickedRoute?: Brief
  private projected?: { draft: Brief; game: Game; at: number; preview: Brief }
  // Hover only plans from the player's current map. Never issue actions from a draw.
  private plottedRoute(draft: Brief): Brief {
    const at = this.hover
    if (!draft.plotting || at < 0 || at === draft.origin || !this.g.cells[at]) return draft
    const cache = this.projected
    if (cache?.draft === draft && cache.game === this.g && cache.at === at) return cache.preview
    const unit = on(this.g,draft.origin)
    if (!unit || unit.p !== this.r.you) return draft
    if(draft.passive && (this.walk.has(at) || this.hits.has(at) || this.r.contacts?.includes(at) ||
       !canOffer(this.g,unit,this.r.you,at))) return draft
    const beside = this.seen.has(at) && !canLand(unit.kind,this.g.cells[at])
    const occupied = !!on(this.g,at)
    const trip = travelPlan(this.g,unit,at,1,undefined,beside || occupied ? 1 : 0)
    const eta = (trip.uncertain ? '≈ ' : '') + trip.turns + (trip.turns === 1 ? ' turn' : ' turns')
    if(draft.passive && (trip.blocked || trip.turns<2 || trip.next===undefined))return draft
    const move = draft.quickMove?.(at)
    const action = move !== undefined ? 'Click sends · Shift reviews' : 'Review'
    const duration = trip.blocked ? 'Blocked' : occupied ? 'Occupied' : beside ? 'Beside · ' + eta : eta
    const arrival = duration + ' · ' + action
    const preview = { ...draft, pins:[at], trail:trip.path, firstLeg: draft.quickMove ? move : trip.next,
      arrival, steps:[], radius:undefined }
    this.projected = { draft, game:this.g, at, preview }
    return preview
  }
  private stamp?: HTMLCanvasElement
  briefing(next?: Brief) {
    // Start keyboard targeting at the group origin, independent of the previous city or tile.
    if (next && !this.brief && !next.ghost) this.cursor = next.origin
    this.projected = undefined
    this.brief = next
    this.stamp = undefined
    if (next?.ghost) {
      const t = playerTint(this.g, this.r.you)
      this.stamp = workIcon(next.ghost, t.color, t.shadow)
    }
    this.invalidate()
  }
  private goal = -1
  private sites = new Map<number, boolean>()
  private cursor = -1
  private visible = new Set<number>()
  // A view is bound to a seat and its current sight. Replace these indexes
  // for every update, including previews with the same server revision.
  private viewport?: { x:number; y:number; z:number; w:number; h:number; cells:Cell[] }
  private pieces = new Map<number, Unit>()
  private occupied = new Set<number>()
  private watchCities: Cell[] = []
  private cover: Unit[] = []
  private seen = new Set<number>()
  private walk = new Map<number, number>()
  private hits = new Set<number>()
  // Rebuilt with selection/view updates, never with animation frames.
  private groupTiles = new Set<number>()
  private tiles = new Map<number, HTMLCanvasElement>()
  private sprites = new Map<string, HTMLCanvasElement>()
  private spritePixels = new WeakMap<HTMLCanvasElement, Uint8ClampedArray>()
  private unitPicks: UnitPick[] = []
  private group?: { active: () => 'idle' | 'select' | 'off'; select: (ids: number[], additive: boolean, toggle?: boolean) => void; target?: (at:number) => void; hint?: () => void }
  private groupMarks = new Set<number>()
  private box?: { id: number; at: number; from: Point; to: Point; moved: boolean; additive: boolean; shift: boolean; strike?: { at: number; rev: number; sel: number }; mode: 'idle' | 'select'; x: number; y: number; z: number }
  private suppressContext = false
  private overviewEnabled = false
  private armyMarkers: ArmyMarker[] = []
  private armyLayout?: { camera: string; result: ReturnType<typeof layoutArmies> }
  private supply?: SupplyNetwork
  setSupply(network?: SupplyNetwork) {
    if (network === this.supply) return
    this.supply = network
    this.invalidate()
  }
  setOverview(enabled: boolean) {
    if (enabled === this.overviewEnabled) return
    this.overviewEnabled = enabled
    this.cancelBox()
    this.armyMarkers = []
    this.armyLayout = undefined
    this.canvas.removeAttribute('title')
  }
  overviewActive() {
    return this.overviewEnabled && this.z < .58 && !this.shot && !this.drafting && !this.brief &&
      this.focusUnit < 0 && !this.outgoing && !this.walk.size && !this.hits.size && !this.sites.size &&
      !this.groupMarks.size && this.group?.active() !== 'select'
  }
  private armiesOnMap() {
    // Idle water animation should not regroup a stationary world. Every
    // projected view invalidates this cache, even when its revision is reused.
    const camera = [Math.round(this.x), Math.round(this.y), this.z, this.w, this.h, this.focusHouse, style.fade].join(':')
    if (this.armyLayout?.camera === camera) return this.armyLayout.result
    const own = this.watch() ? undefined : this.r.you
    const divisions = new Map<number, number>()
    if (own !== undefined) for (const group of this.g.players[own]?.groups ?? [])
      if (group.division) for (const id of group.members) divisions.set(id, group.id)
    const crews: ProjectedCrew[] = []
    for (const u of this.g.units) {
      if (!this.visible.has(u.at) || (style.fade === 'yes' && this.focusHouse >= 0 && u.p !== this.focusHouse)) continue
      const c = this.g.cells[u.at], pt = tokenPoint(c)
      const x = Math.round(this.x) + pt.x * this.z, y = Math.round(this.y) + pt.y * this.z
      if (x < 0 || y < 0 || x >= this.w || y >= this.h) continue
      crews.push({ id: u.id, at: u.at, p: u.p, q: c.q, r: c.r, x, y })
    }
    const result = layoutArmies(crews, this.z, this.w, this.h, own, divisions)
    this.armyLayout = { camera, result }
    return result
  }
  private drillArmy(start: ArmyMarker, end?: ArmyMarker) {
    if (!this.overviewActive() || end?.cluster.id !== start.cluster.id || end.unit !== start.unit ||
        end.at !== start.at || !this.visible.has(start.at) ||
        !this.g.units.some(u => u.id === start.unit && u.at === start.at && u.p === start.cluster.p)) return
    this.cursor = this.hover = -1
    this.flyTo(start.at)
  }
  groupInput(input: { active: () => 'idle' | 'select' | 'off'; select: (ids: number[], additive: boolean, toggle?: boolean) => void; target?: (at:number) => void; hint?: () => void }) {
    this.cancelBox()
    this.group = input
  }
  markGroup(ids: readonly number[]) {
    this.groupMarks = new Set(ids)
    this.invalidate()
  }
  cancelBox() {
    this.box = undefined
    this.cancelPress()
    for (const id of this.pointers.keys()) {
      if (this.canvas.hasPointerCapture(id)) this.canvas.releasePointerCapture(id)
    }
    this.pointers.clear()
    this.invalidate()
  }
  // Use the positions actually painted, including sprite offsets, compact dots,
  // camera rounding and zoom. Never infer ownership from a tile's owner.
  private boxIds() {
    const box = this.box
    if (!box || !box.moved) return []
    const left = Math.min(box.from.x, box.to.x), right = Math.max(box.from.x, box.to.x)
    const top = Math.min(box.from.y, box.to.y), bottom = Math.max(box.from.y, box.to.y)
    const own = new Map(this.g.units.filter(u => u.p === this.r.you && this.visible.has(u.at)).map(u => [u.id, u.at]))
    return this.unitPicks.filter(u => {
      if (u.owner !== this.r.you || own.get(u.id) !== u.at) return false
      const x = Math.round(this.x) + (u.x + (u.art ? tokenWidth / 2 : 0)) * this.z
      const y = Math.round(this.y) + (u.y + (u.art ? tokenHeight / 2 : 0)) * this.z
      return x >= left && x <= right && y >= top && y <= bottom
    }).map(u => u.id)
  }
  private groupTap(p: Point) {
    const at = this.hit(p, true)
    const u = this.g.units.find(u => u.at === at && u.p === this.r.you && this.visible.has(u.at))
    if (u) this.group?.select([u.id], true, true)
    else if (at >= 0) this.group?.target?.(at)
  }
  // Voice bubbles track the actual painted center in screen space, including
  // motion. The only timers change or clear a line. Neither blocks a command.
  private voice?: { id: number; node: HTMLDivElement; width: number; player: number; hud: BubbleBlocker[] }
  private voiceTimer = 0
  private nextChat = 0
  private chatCount = 0
  silence() {
    clearTimeout(this.voiceTimer)
    this.voice?.node.remove()
    this.voice = undefined
  }
  speak(mode: Chatter, action: import('./rules.ts').Action | 'sample', previous?: Game) {
    if (action !== 'sample' && this.g.settings.trial?.pinehaven && this.g.settings.trial.campaign) return false
    if (mode === 'off' || document.hidden || this.drafting || this.watch() || this.shot) return false
    const now = performance.now()
    if (action !== 'sample' && now < this.nextChat) return false
    const obstacles = () => {
      const view = this.canvas.getBoundingClientRect()
      const boxes = document.querySelectorAll('#status > *, #zoom button, #actionbar > *, #details > *, #toast.show')
      return Array.from(boxes, node => node.getBoundingClientRect())
        .filter(r => r.width && r.height)
        .map(r => ({left:r.left-view.left, right:r.right-view.left, top:r.top-view.top, bottom:r.bottom-view.top}))
    }
    const shown = new Set<number>()
    const sampleArea = action === 'sample' ? obstacles() : undefined
    for (const u of this.unitPicks) {
      if (u.owner !== this.r.you) continue
      const x = this.x + (u.x + (u.art ? tokenWidth : 0) / 2) * this.z
      const y = this.y + (u.y + (u.art ? tokenHeight : 0) / 2) * this.z
      if (x <= 10 || x >= this.w - 15 || y <= 32 || y >= this.h - 32) continue
      if (sampleArea && !placeLine(x, y, Math.round((u.art ? tokenHeight : 8)/2*this.z)+10,
        Math.min(166,this.w-20), this.w, this.h, sampleArea)) continue
      shown.add(u.id)
    }
    const lines = exchange(this.g, this.r.you, this.visible, shown, action, this.chatCount, this.sel, previous)
    if (!lines.length) return false
    this.chatCount++
    this.nextChat = now + (mode === 'lively' ? 6300 : 22000)
    const seat = this.r.you
    const turn = this.g.turn
    const say = (line?: Line) => {
      this.silence()
      if (!line || document.hidden || this.events.signal.aborted || this.r.you !== seat ||
          this.g.turn !== turn || this.shot || this.drafting) return
      const unit = this.g.units.find(u => u.id === line.id && u.p === seat && this.visible.has(u.at))
      if (!unit) return
      const node = document.createElement('div')
      node.className = 'crew-line'
      node.setAttribute('role','status')
      node.setAttribute('aria-atomic','true')
      node.hidden = false
      node.style.visibility = 'hidden'
      this.canvas.after(node)
      node.textContent = line.line
      this.voice = { id: unit.id, node, width: node.offsetWidth, player: seat, hud: obstacles() }
      this.drawLine()
      this.voiceTimer = window.setTimeout(() => say(lines.shift()), 2350)
    }
    say(lines.shift())
    return true
  }
  private drawLine() {
    if (!this.voice) return
    const {id,node,width,player,hud} = this.voice
    const u = this.unitPicks.find(p => p.id === id && p.owner === player && this.visible.has(p.at))
    if (!u || player !== this.r.you || this.shot || this.drafting || this.box || this.g.winner !== null) {
      node.style.visibility = 'hidden'
      return
    }
    const x = Math.round(this.x + (u.x + (u.art ? tokenWidth : 0) / 2) * this.z)
    const y = Math.round(this.y + (u.y + (u.art ? tokenHeight : 0) / 2) * this.z)
    const gap = Math.round((u.art ? tokenHeight : 8) / 2 * this.z) + 10
    const position = placeLine(x,y,gap,width,this.w,this.h,hud)
    if (!position) {
      node.style.visibility = 'hidden'
      return
    }
    const {left,top,below} = position
    node.style.visibility = 'visible'
    node.classList.toggle('below',below)
    node.style.setProperty('--nib', Math.max(8,Math.min(width-20,x-left-6))+'px')
    node.style.transform = 'translate('+left+'px,'+top+'px)'
  }
  private pointers = new Map<number, Point>()
  private start?: Point
  private press?: { route?: Brief; shift: boolean; revision: number; selection: number; marked: boolean; id: number; at: number; point: Point; x: number; y: number; z: number; marker?: ArmyMarker }
  private dragged = false
  private mist = new Map<number, HTMLCanvasElement>()
  private terrain = document.createElement('canvas')
  private terrainDirty = true
  private region = { left: 0, top: 0, right: 0, bottom: 0 }
  private wake = 0
  private anim = 0
  private readonly panFrame: (now: number) => boolean
  private events = new AbortController()
  private motion = new Map<number, { start: number; from: Point }>()
  // A local move can start travelling during the network round trip. Only the
  // sprite moves. The game, vision, targets, costs and sound wait for the server.
  private outgoing?: { id: number; start: number; from: Point; to: number }
  anticipateMove(id: number, to: number) {
    const unit = this.g.units.find(u => u.id === id)
    if (reduce || this.drafting || this.watch() || !unit || unit.p !== this.r.you ||
      unit.p !== this.g.active || unit.at !== this.sel || !this.walk.has(to) ||
      !this.visible.has(unit.at) || !this.visible.has(to)) return
    const move = this.outgoing = { id, start: performance.now(), from: tokenPoint(this.g.cells[unit.at]), to }
    this.invalidate()
    // This also runs after errors, expired turns, navigation and aborts. A late
    // promise cannot remove a subsequent animation or change another board.
    return () => {
      if (this.outgoing !== move) return
      this.outgoing = undefined
      this.invalidate()
    }
  }
  private political = new PoliticalMap()
  private focusUnit = -1
  private shot?: ImpactShot
  // Neither a skip nor a replay writes to the match. The camera borrows
  // this board while preserving its selection, follow target and view mode.
  showImpact(
    d: Disaster,
    still: boolean,
    progress: HTMLElement,
    cue: (key: Hazard | 'approach') => void,
    done: () => void,
    previous?: View,
  ) {
    const formerlyVisible = new Set(previous?.visible)
    const old = previous?.game
    const sites = impactSites(d, this.visible, (id) => {
      const c = this.g.cells[id]
      if (!c) return
      const { x, y } = point(c)
      const before = old?.cells[id]
      const site = { x, y: y - lift(c), id, sea: c.terrain === 'sea' }
      // Only interpolate terrain that the same player saw in BOTH frames.
      // Historical replay uses today's map and never fetches a previous world.
      if (still || !old || !before || !formerlyVisible.has(id)) return site
      const changed = c.scar !== before.scar || c.resource !== before.resource || c.chest !== before.chest
      const prevUnit = on(old, id),
        unit = on(this.g, id)
      const loss =
        prevUnit && unit && prevUnit.id === unit.id && d.source === 'You'
          ? Math.max(0, prevUnit.hp - unit.hp)
          : 0
      return { ...site, before: changed ? tileSprite(old, before, false) : undefined, loss }
    })
    if (!sites.length) return
    const original = {
      x: this.pan?.toX ?? this.x,
      y: this.pan?.toY ?? this.y,
      z: this.z,
      w: this.w,
      h: this.h,
    }
    this.pan = undefined
    const shot = (this.shot = new ImpactShot(d, sites, original, still, progress, cue, done))
    if (shot.pending.size) this.terrainDirty = true
    this.invalidate()
    return () => {
      if (this.shot !== shot) return
      if (shot.pending.size) this.terrainDirty = true
      this.shot = undefined
      const prev = shot.previous(this.w, this.h)
      this.x = prev.x
      this.y = prev.y
      this.z = prev.z
      this.invalidate()
    }
  }
  private headings = new Headings()
  previewBattle(a?: Unit, b?: Unit) {
    if (a && b) this.headings.aim(a, b, this.g.cells)
    else this.headings.cancel()
    this.invalidate()
  }
  private focusHouse = -1
  private pan?: { start: number; fromX: number; fromY: number; toX: number; toY: number }
  refreshStyle(colors: boolean) {
    this.political.invalidate()
    if (colors) {
      this.terrainDirty = true
      this.tiles.clear()
      this.sprites.clear()
      this.update(this.r, this.sel)
    }
    this.invalidate()
  }
  lockUnit(id: number, initial = false) {
    this.focusUnit = id
    this.pan = undefined
    this.invalidate()
    const unit = this.g.units.find((u) => u.id === id)
    if (!unit) return
    if (initial) {
      this.flyTo(unit.at)
      return
    }
    const cell = this.g.cells[unit.at],
      p = point(cell)
    if (reduce) {
      this.focus(unit.at)
      return
    }
    this.forgetOrdersView()
    this.pan = {
      start: performance.now(),
      fromX: this.x,
      fromY: this.y,
      toX: this.w / 2 - p.x * this.z,
      toY: this.h * 0.43 - p.y * this.z,
    }
  }
  private tankScene?: TankScene
  private battles: Battle[] = []
  private lastClash = -1
  private lastCombat = 0
  private cadence = 1200
  private watch(g = this.g, r = this.r) {
    return (
      r.you === 0 && !!(g.settings as Game['settings'] & { sandbox?: { watch?: boolean } }).sandbox?.watch
    )
  }
  setFocusHouse(id: number) {
    if (this.focusHouse !== id) this.political.invalidate()
    this.focusHouse = id
    this.invalidate()
  }
  flyTo(id: number) {
    this.z = Math.max(this.z, 1.6)
    this.focus(id)
  }
  private highlight?: { at: number; end: number; tiles: number[] }
  private clearHighlight = 0
  spotlight(at: number, ms = 1200, tiles: number[] = []) {
    this.highlight = { at, end: performance.now() + ms, tiles }
    clearTimeout(this.clearHighlight)
    this.clearHighlight = window.setTimeout(() => {
      this.highlight = undefined
      this.invalidate()
    }, ms)
    this.invalidate()
  }
  private effects: { pos: Point; label: string; color: string; start: number }[] = []
  constructor(
    private canvas: HTMLCanvasElement,
    r: View,
    private pick: (at: number, pointerType?: string, shiftAttack?: boolean, directRoute?: boolean) => void,
    private cue?: (a: ActionSound) => void,
    private drawTime?: (ms: number) => void,
  ) {
    this.r = r
    this.g = r.game!
    this.ctx = canvas.getContext('2d', { alpha: false })!
    this.resize()
    this.update(r, -1)
    this.fit()
    const signal = this.events.signal
    this.panFrame = keyboardPan(signal, () => !this.shot && !this.pointers.size && canvas.isConnected, (dx, dy) => {
      this.pan = undefined
      this.x += dx
      this.y += dy
      this.clamp()
    }, this.invalidate)
    let spacePan = false
    window.addEventListener(
      'resize',
      () => {
        this.cancelBox()
        this.resize()
        if (this.shot) {
          this.invalidate()
          return
        }
        this.fit()
        if (this.focusUnit >= 0) this.lockUnit(this.focusUnit, true)
      },
      { signal },
    )
    canvas.addEventListener(
      'pointerdown',
      (e) => {
        const mode = this.group?.active() ?? 'off'
        if (e.button !== 0 && !(e.button === 2 && mode !== 'off')) return
        if (e.button === 0) this.suppressContext = false
        if (e.button === 2) this.suppressContext = true
        this.pan = undefined
        // Tapping the board skips a replay and restores normal picking immediately.
        if (this.tankScene) {
          this.tankScene = undefined
          this.draw(performance.now())
          this.invalidate()
        }
        canvas.setPointerCapture(e.pointerId)
        const p = this.pointerPoint(e)
        this.pointers.set(e.pointerId, p)
        if (this.pointers.size === 1) {
          this.start = p
          this.dragged = false
          // Latch pan at pointer-down. Releasing Space before the pointer
          // must never turn this gesture into a tap, order or selection.
          if (mode === 'select' && spacePan && e.button === 0) {
            this.press = undefined
            return
          }
          if (mode !== 'off' && (e.button === 2 || mode === 'select' || e.shiftKey)) {
            e.preventDefault()
            const at = this.hit(p)
            const strike = mode === 'idle' && e.button === 0 && e.shiftKey && this.hits.has(at) &&
              !markerAt(this.armyMarkers, p) ? { at, rev: this.r.rev, sel: this.sel } : undefined
            this.box = { strike, id: e.pointerId, at: this.hit(p, true), from: p, to: p, moved: false,
              additive: e.shiftKey || (mode === 'select' && e.button === 2), shift: e.shiftKey, mode,
              x: this.x, y: this.y, z: this.z }
            this.hover = -1
            this.press = undefined
            this.invalidate()
            return
          }
          const at = this.hit(p)
          this.press = { route: this.brief?.plotting && this.hover === at ? this.brief : undefined, shift: e.shiftKey, revision: this.r.rev, selection: this.sel, marked: this.hits.has(at),
            id: e.pointerId, at, point: p, x: this.x, y: this.y, z: this.z,
            marker: markerAt(this.armyMarkers, p) }
        } else {
          this.box = undefined
          this.invalidate()
          this.dragged = true
          this.press = undefined
        }
      },
      { signal },
    )
    canvas.addEventListener(
      'pointermove',
      (e) => {
        const p = this.pointerPoint(e)
        const prev = this.pointers.get(e.pointerId)
        if (!prev) {
          const marker = markerAt(this.armyMarkers, p)
          if (marker) {
            const {p: owner, division, count} = marker.cluster
            const house = this.g.players[owner]
            const mission = division === undefined ? undefined : house?.groups?.find(m => m.id === division)?.division
            const label = mission?.name ?? (house ? numberOf(owner) + ' ' + house.name : 'Rogues')
            this.canvas.title = label + ' · ' + count + ' units · Click to zoom'
          } else if (this.canvas.title) this.canvas.removeAttribute('title')
          const hit = this.hit(p)
          if (this.hover !== hit) this.invalidate()
          this.hover = hit
          return
        }
        if (this.box?.id === e.pointerId) {
          const box = this.box
          if (this.group?.active() !== box.mode || this.x !== box.x || this.y !== box.y || this.z !== box.z) {
            this.cancelBox()
            return
          }
          box.to = p
          box.moved ||= gap(p, box.from) > 6
          this.pointers.set(e.pointerId, p)
          this.invalidate()
          return
        }
        if (this.start && gap(p, this.start) > 6) this.dragged = true
        if (this.pointers.size === 2) {
          const other = [...this.pointers].find(([id]) => id !== e.pointerId)![1]
          const old = gap(prev, other)
          // Preserve the world point between the fingers while their midpoint
          // moves. Scaling around only the new midpoint loses two-finger pans.
          if (old > 3) this.zoom(gap(p, other) / old,
            { x: (other.x + prev.x) / 2, y: (other.y + prev.y) / 2 },
            { x: (other.x + p.x) / 2, y: (other.y + p.y) / 2 })
        } else if (this.dragged) {
          this.x += p.x - prev.x
          this.y += p.y - prev.y
          this.clamp()
        }
        this.pointers.set(e.pointerId, p)
        this.invalidate()
        this.hover = -1
      },
      { signal },
    )
    canvas.addEventListener(
      'pointerup',
      (e) => {
        if (this.box?.id === e.pointerId) {
          const box = this.box, p = this.pointerPoint(e)
          box.to = p
          box.moved ||= gap(p, box.from) > 6
          const valid = this.group?.active() === box.mode && this.x === box.x && this.y === box.y && this.z === box.z
          const ids = this.boxIds()
          this.cancelBox()
          if (valid) {
            if (box.moved) this.group?.select(ids, box.additive || e.shiftKey)
            else if (box.mode === 'select' && this.hit(p, true) === box.at) this.groupTap(p)
            else if (box.strike && e.shiftKey && e.button === 0 && !e.metaKey && !e.ctrlKey && !e.altKey &&
              box.strike.rev === this.r.rev && box.strike.sel === this.sel && this.hits.has(box.strike.at) &&
              !markerAt(this.armyMarkers, p) && this.hit(p) === box.strike.at) {
              this.cursor = box.strike.at
              this.pick(box.strike.at, e.pointerType, true)
            }
            else if (box.mode === 'idle' && e.button === 2) {
              if (this.sel < 0) return this.group?.hint?.()
              // A stationary right click still cancels a tile preview. Some
              // browsers send contextmenu on press, others only on release.
              this.cursor = this.hover = -1
              this.pick(-2)
            }
          }
          return
        }
        const p = this.pointerPoint(e),
          press = this.press,
          at = this.hit(p)
        // A contact belongs to the tile and camera where it began. A resize,
        // tracked-unit update, or small drift across an edge must not place on
        // a different tile when the finger lifts.
        if (
          this.pointers.has(e.pointerId) && !this.dragged && press?.id === e.pointerId &&
          gap(p, press.point) <= 6 &&
          this.x === press.x && this.y === press.y && this.z === press.z
        ) {
          // A count can span several tiles. Never turn a vanished, moved or
          // newly appeared badge into a command on the underlying terrain.
          const marker = markerAt(this.armyMarkers, p)
          if (press.marker) this.drillArmy(press.marker, marker)
          else if (!marker && at === press.at) {
            this.cursor = at
            // A held gesture can outlive an animation, a changed selection or a turn.
            // Only an unchanged, direct press may skip combat confirmation.
            const direct = e.button === 0 && press.marked && this.hits.has(at) &&
              press.revision === this.r.rev && press.selection === this.sel && press.shift === e.shiftKey &&
              !e.metaKey && !e.altKey && !e.ctrlKey
            const route = e.pointerType === 'mouse' && e.button === 0 && press.route !== undefined &&
              press.route === this.brief && press.revision === this.r.rev && press.selection === this.sel &&
              !press.shift && !e.shiftKey && !e.metaKey && !e.altKey && !e.ctrlKey
            this.pick(at, e.pointerType, direct ? e.shiftKey : undefined, route)
          }
        }
        this.pointers.delete(e.pointerId)
        this.press = undefined
        this.start = undefined
      },
      { signal },
    )
    canvas.addEventListener(
      'pointercancel',
      (e) => {
        if (this.box?.id === e.pointerId) this.box = undefined
        this.invalidate()
        this.pointers.delete(e.pointerId)
        this.dragged = true
        this.press = undefined
      },
      { signal },
    )
    canvas.addEventListener('lostpointercapture', (e) => {
      if (this.pointers.has(e.pointerId)) this.cancelBox()
    }, { signal })
    canvas.addEventListener(
      'contextmenu',
      (e) => {
        e.preventDefault()
        if (this.suppressContext || (this.group && this.group.active() !== 'off')) {
          this.suppressContext = false
          return
        }
        this.cursor = -1
        this.hover = -1
        this.pick(-2)
      },
      { signal },
    )
    canvas.addEventListener(
      'pointerleave',
      () => {
        this.hover = -1
        this.invalidate()
      },
      { signal },
    )
    canvas.addEventListener(
      'wheel',
      (e) => {
        e.preventDefault()
        this.cancelBox()
        this.zoom(Math.exp(Math.max(-0.3, Math.min(0.3, -e.deltaY * 0.002))), this.pointerPoint(e))
      },
      { passive: false, signal },
    )
    window.addEventListener(
      'keydown',
      (e) => {
        if (e.key === 'Escape') this.cancelBox()
        if (e.key === 'Shift' && this.box) { this.box.shift = true; this.invalidate() }
        if (document.getElementById('shade')?.childElementCount) return
        if (e.target instanceof HTMLElement && (e.target.isContentEditable || /^(INPUT|TEXTAREA|SELECT|BUTTON)$/.test(e.target.tagName))) return
        if (e.code === 'Space' && !e.ctrlKey && !e.altKey && !e.metaKey && this.group?.active() === 'select') {
          e.preventDefault()
          spacePan = true
        }
        if (e.key === '+' || e.key === '=') this.zoom(1.25)
        if (e.key === '-') this.zoom(0.8)
        if (e.key.startsWith('Arrow')) {
          e.preventDefault()
          const c =
            this.g.cells[this.cursor] ||
            this.g.cells[this.sel] ||
            this.g.cells.find((c) => c.owner === this.r.you && c.city)!
          if (!c) return
          const dx = e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0
          const dy = e.key === 'ArrowUp' ? -1 : e.key === 'ArrowDown' ? 1 : 0
          const next = atCoordinate(this.g, c.q + dx, c.r + dy)
          this.hover = this.cursor = next?.id ?? c.id
          this.focus(this.cursor, false)
          this.canvas.focus({ preventScroll: true })
        }
        if (e.key === 'Enter' && document.activeElement === canvas && this.cursor >= 0) {
          if (this.group?.active() === 'select') {
            const u = this.g.units.find(u => u.at === this.cursor && u.p === this.r.you && this.visible.has(u.at))
            if (u) this.group.select([u.id], true, true)
            else if (this.cursor >= 0) this.group.target?.(this.cursor)
          } else this.pick(this.cursor)
        }
      },
      { signal },
    )
    document.addEventListener(
      'visibilitychange',
      () => {
        if (document.hidden) { spacePan = false; this.cancelBox(); this.silence() }
        else this.invalidate()
      },
      { signal },
    )
    window.addEventListener('keyup', e => {
      if (e.code === 'Space') spacePan = false
      if (e.key === 'Shift' && this.box) { this.box.shift = false; this.invalidate() }
    }, { signal })
    const resetPan = () => { spacePan = false; this.cancelBox() }
    window.addEventListener('blur', resetPan, { signal })
    document.getElementById('player-feedback')?.addEventListener('focusin', resetPan, { signal })
    document.fonts.ready.then(() => this.invalidate())
    this.invalidate()
  }
  // Coalesce bursts of input into a single draw before the next browser paint.
  // Idle water effects run at a much lower cadence, or stop with reduced motion.
  private invalidate = () => {
    if (this.anim || this.events.signal.aborted || document.hidden) return
    clearTimeout(this.wake)
    this.anim = requestAnimationFrame((now) => {
      this.anim = 0
      if (document.hidden) return
      const start = this.drawTime ? performance.now() : 0
      const panning = this.panFrame(now)
      this.draw(now)
      this.drawTime?.(performance.now() - start)
      if (panning || this.shot?.live || this.pan || this.motion.size || this.tankScene || this.effects.length || this.battles.length ||
          (this.outgoing && now - this.outgoing.start < 260))
        this.invalidate()
      else if (!reduce) this.wake = window.setTimeout(this.invalidate, 145)
    })
  }
  destroy() {
    this.silence()
    this.cancelBox()
    cancelAnimationFrame(this.anim)
    clearTimeout(this.wake)
    clearTimeout(this.clearHighlight)
    this.events.abort()
  }
  private pointerPoint(e: { clientX: number; clientY: number }): Point {
    const rect = this.canvas.getBoundingClientRect()
    return {
      x: (e.clientX - rect.left) * this.w / (rect.width || this.w),
      y: (e.clientY - rect.top) * this.h / (rect.height || this.h),
    }
  }
  private cancelPress() {
    this.press = undefined
    this.start = undefined
    this.dragged = true
  }
  private resize() {
    if (this.voice) this.silence()
    this.w = this.canvas.clientWidth
    this.h = this.canvas.clientHeight
    const dpr = Math.min(2, devicePixelRatio || 1)
    this.canvas.width = Math.round(this.w * dpr)
    this.canvas.height = Math.round(this.h * dpr)
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    this.ctx.imageSmoothingEnabled = false
    const n = this.g.radius
    this.fitScale = Math.max(
      this.g.settings.sandbox || this.g.players.length > 4 ? 0.045 : 0.13,
      Math.min(2.6, (this.w - 30) / (80 * (2 * n + 1)), (this.h - 155) / (96 * n + 85)),
    )
  }
  fit(full = false) {
    this.pan = undefined
    this.z = full || this.watch() ? this.fitScale : Math.max(this.w < 700 ? 1.18 : 1.48, this.fitScale)
    this.x = this.w / 2
    this.y = this.h / 2 - 2
    const home = this.g.cells.find((c) => c.owner === this.r.you && c.city)
    if (home && !full && this.z > this.fitScale * 1.08) {
      const p = point(home)
      const bounded = (offset: number, limit: number) =>
        Math.sign(offset) * Math.min(Math.abs(offset) * 0.28, limit)
      this.x -= p.x * this.z - bounded(p.x * this.z, this.w * 0.24)
      this.y -= p.y * this.z - bounded(p.y * this.z, this.h * 0.18)
    }
    this.clamp()
  }
  fitExplored() {
    const known = this.g.players[this.r.you]?.seen ?? []
    if (!known.length) return this.fit()
    this.fitTiles(known, this.w / 2, this.h * .46, this.w - 50, Math.max(110, this.h - 210))
  }
  // Keep the first view across successive order previews. A different
  // camera move (including a drag, zoom, resize or Fit) ends that history.
  private beforeOrders?: Point & { z: number }
  private forgetOrdersView() {
    if (!this.beforeOrders) return
    this.beforeOrders = undefined
    document.getElementById('zoom')?.removeAttribute('data-return-view')
  }
  returnView() {
    const saved = this.beforeOrders
    if (!saved || this.shot) return
    this.pan = undefined
    this.x = saved.x
    this.y = saved.y
    this.z = saved.z
    this.forgetOrdersView()
    this.invalidate()
  }
  fitOrders() {
    const b = this.brief
    if (!b?.steps || this.drafting) return
    const tiles = new Set([b.origin])
    for (const s of b.steps) {
      tiles.add(s.from)
      for (const at of [s.move,s.attack,s.finish,s.clearField]) if (at !== undefined) tiles.add(at)
    }
    // Keep a close view of the action, even when the final goal is far away.
    if (!b.single) for (const id of b.pins) tiles.add(id)
    const saved = this.beforeOrders ?? { x: this.x, y: this.y, z: this.z }
    this.fitAbovePanel([...tiles])
    if (saved.x !== this.x || saved.y !== this.y || saved.z !== this.z) {
      this.beforeOrders = saved
      document.getElementById('zoom')?.setAttribute('data-return-view', '')
    }
  }
  showExchange(a:number,b:number) {
    if (!hasRoster(this.g.settings) || !this.visible.has(a) || !this.visible.has(b))return
    const compact=this.h<=540, mobile=this.w<660
    const top=compact?84:mobile?165:124
    const bottom=this.h-(compact?82:mobile?130:110)
    this.fitTiles([a,b],this.w/2,(top+bottom)/2,Math.max(135,this.w-(mobile?54:220)),Math.max(90,bottom-top),.4)
    this.invalidate()
  }
  showOpening() {
    if (hasRoster(this.g.settings)) {
      const crew=this.g.units.filter(u=>u.p===this.r.you).map(u=>u.at)
      if(!crew.length)return
      const compact=this.h<=540, phone=this.w<660 && !compact
      const top=compact?97:phone?180:132
      const bottom=this.h-(compact?110:phone?139:121)
      this.fitTiles(crew,this.w/2,(top+bottom)/2,Math.min(556,this.w-(phone?30:160)),
        Math.min(411,Math.max(114,bottom-top)),.55)
      this.invalidate()
      return
    }
    if (this.g.settings.trial?.airCover) {
      const points = [...this.g.units.map(u=>u.at),...(this.r.contacts??[])]
      const compact = this.h<=540
      const short = this.h<710
      const top = compact ? 86 : short ? 131 : 170, bottom = this.h - (compact ? 89 : short ? 125 : 156)
      const focus = compact ? points.filter(id=>{
        const c=this.g.cells[id]
        return this.r.contacts?.includes(id) || this.g.units.some(u=>u.at===c.id && (u.p!==this.r.you || u.kind==='scout'))
      }) : points
      this.fitTiles(focus.length ? focus : points,compact ? this.w*.53 : this.w/2,(top+bottom)/2,
        this.w-72,Math.max(92,bottom-top),compact ? .86 : .84)
      return
    }
    if (this.g.settings.trial?.pinehaven && this.g.settings.trial?.campaign) {
      const division = this.g.players[this.r.you].groups?.find(m => m.id === 1)
      if (division) {
        const tiles = this.g.units.filter(u => division.members.includes(u.id)).map(u => u.at)
        const top = this.w < 650 && this.h > 500 ? 200 : this.h < 500 ? 86 : 106
        const bottom = this.h - (this.h < 500 ? 74 : 118)
        this.fitTiles([...tiles,...division.targets],this.w/2,(top+bottom)/2+5,
          this.w-(this.w<650 ? 25:124),Math.max(80,bottom-top),.3)
        return
      }
    }
    const marks = this.r.contacts ?? []
    const crew = this.g.units.map(u => u.at)
    // Use the same camera in the control and both scout variants.
    const edge = this.g.cells.find(c => c.q === 4 && c.r === 2)
    const tiles = [...crew, ...marks, ...(edge ? [edge.id] : [])]
    // The landscape shortcuts sit to the left of the battle. Leave room
    // beneath the contact for the keyboard hint or the action bar.
    if (this.h <= 540 && this.w >= 660 && !document.querySelector('#details.group-bar')) {
      const origin = this.canvas.getBoundingClientRect().top
      const top = Math.max(0, ...Array.from(document.querySelectorAll('#status > :not(.trial-strip)'),
        el => el.getBoundingClientRect().bottom - origin)) + 4
      const bottom = Math.min(this.h, ...Array.from(document.querySelectorAll('#details .hint, #actionbar > *'),
        el => el.getBoundingClientRect().top - origin).filter(y => y > top)) - 4
      this.fitTiles(tiles, this.w / 2, (top + bottom) / 2, this.w - 280, bottom - top, .045)
    } else this.fitAbovePanel(tiles)
  }
  private fitAbovePanel(ids: number[]) {
    // Measure after displaying the controls. On phones the action panel can be
    // several rows tall and the zoom controls can occupy the top right.
    const view = this.canvas.getBoundingClientRect()
    const top = Math.max(0, ...Array.from(document.querySelectorAll('#status > *'),
      node => node.getBoundingClientRect().bottom - view.top)) + 8
    const side = document.querySelector<HTMLElement>('#details.group-bar')
    const beside = side && matchMedia('(max-height:540px) and (orientation:landscape)').matches
    const left = beside ? side.getBoundingClientRect().right - view.left + 12 : 8
    const bottom = Math.min(this.h, ...Array.from(document.querySelectorAll(beside ? '#actionbar > *' : '#details, #actionbar > *'),
      node => node.getBoundingClientRect().top - view.top).filter(y => y > top)) - 8
    const right = Math.min(this.w, ...Array.from(document.querySelectorAll('#zoom button'),
      node => node.getBoundingClientRect().left - view.left).filter(x => x > this.w * .5)) - 8
    this.fitTiles(ids, (right + left) / 2, (top + bottom) / 2,
      right - left, Math.max(60, bottom - top), .045)
  }
  private fitTiles(known: number[], cx: number, cy: number, width: number, height: number, minZoom = this.fitScale) {
    let left = Infinity,
      right = -Infinity,
      top = Infinity,
      bottom = -Infinity
    for (const id of known) {
      const p = point(this.g.cells[id])
      left = Math.min(left, p.x - 48)
      right = Math.max(right, p.x + 48)
      top = Math.min(top, p.y - 60)
      bottom = Math.max(bottom, p.y + 40)
    }
    this.pan = undefined
    const duel = this.g.settings.trial?.pinehaven && this.g.settings.trial?.campaign
    this.z = Math.max(minZoom, Math.min(duel ? 4.5 : hasRoster(this.g.settings) ? 1.72 : 2.6,
      width / (right - left - (duel ? 33 : 0)), height / (bottom - top)))
    this.x = cx - (this.z * (left + right)) / 2
    this.y = cy - (this.z * (top + bottom)) / 2
    this.clamp()
  }
  private clamp() {
    this.forgetOrdersView()
    this.invalidate()
    const bx = this.z * 80 * this.g.radius,
      by = this.z * 48 * this.g.radius
    this.x = Math.max(this.w / 2 - bx, Math.min(this.w / 2 + bx, this.x))
    this.y = Math.max(this.h / 2 - by - 60, Math.min(this.h / 2 + by, this.y))
  }
  focus(id: number, force = true) {
    this.pan = undefined
    this.invalidate()
    const c = this.g.cells[id]
    if (!c) return
    const p = point(c),
      x = this.x + p.x * this.z,
      y = this.y + p.y * this.z
    if (force || x < 65 || x > this.w - 65 || y < 135 || y > this.h - 218) {
      this.x = this.w / 2 - p.x * this.z
      this.y = this.h * 0.43 - p.y * this.z
      this.clamp()
    }
  }
  zoom(factor: number, p: Point = { x: this.w / 2, y: this.h / 2 }, to: Point = p) {
    this.pan = undefined
    const z = Math.max(this.fitScale * 0.9, Math.min(this.g.settings.trial?.pinehaven ? 5.4 : 3.8, this.z * factor))
    this.x = to.x + ((this.x - p.x) * z) / this.z
    this.y = to.y + ((this.y - p.y) * z) / this.z
    this.z = z
    this.clamp()
  }
  private highRelief = false
  private tileAt(x: number, y: number) {
    const flat = overview(this.z) > 0.5
    const inside = (b: Cell) => {
      const center = point(b)
      const dx = Math.abs(center.x - x)
      const dy = Math.abs(center.y - (flat ? 0 : lift(b)) - y)
      return dx * 0.6 + dy <= 24.6
    }
    if (!flat && this.highRelief) return this.g.cells.findLast(inside)?.id ?? -1
    // Inverse isometric projection. Within the diamond each coordinate
    // differs by at most (24.6 + |lift|) / 48, less than one tile.
    // Raised tiles overlap, so the last painted cell still wins.
    const q = Math.floor(x / 80 + y / 48), r = Math.floor(y / 48 - x / 80)
    let winner = -1
    for (let i = q; i <= q + 1; i++) for (let j = r; j <= r + 1; j++) {
      const tile = atCoordinate(this.g, i, j)
      if (tile && tile.id > winner && inside(tile)) winner = tile.id
    }
    return winner
  }
  private hit(p: Point, unitsFirst = false) {
    const x = (p.x - Math.round(this.x)) / this.z,
      y = (p.y - Math.round(this.y)) / this.z
    const at = this.tileAt(x, y)
    // Only explicit city development targets the ground through a piece.
    // A walk or attack highlight behind a visible unit must never steal it.
    if (!unitsFirst && this.sites.has(at)) return at
    for (let i = this.unitPicks.length - 1; i >= 0; i--) {
      const unit = this.unitPicks[i]
      if (unit.radius !== undefined) {
        if (Math.hypot(x - unit.x, y - unit.y) <= unit.radius) return unit.at
        continue
      }
      const dx=x-unit.x, dy=y-unit.y
      // The health bar and number stay fixed while idle artwork bobs.
      const cx=dx-tokenWidth/2, cy=y-unit.baseY!
      if (unit.badge && Math.abs(cx+15)<unit.badge.halfW && Math.abs(cy+22)<unit.badge.halfH) return unit.at
      if ((cx>=-14 && cx<14 && cy>=11 && cy<17) ||
          (unit.idle && cx>=-18 && cx< -11 && cy>=10 && cy<17) ||
          (unit.grouped && cx>=7 && cx<20 && dy>=3 && dy<14)) return unit.at
      if (dx<0 || dx>=tokenWidth || dy<0 || dy>=tokenHeight) continue
      const art=unit.art!, px=Math.floor(dx*art.width/tokenWidth), py=Math.floor(dy*art.height/tokenHeight)
      if (px < 0 || py < 0 || px >= art.width || py >= art.height) continue
      let pixels = this.spritePixels.get(art)
      if (!pixels) {
        pixels = art.getContext('2d')!.getImageData(0, 0, art.width, art.height).data
        this.spritePixels.set(art, pixels)
      }
      if (pixels[(py * art.width + px) * 4 + 3] > 0) return unit.at
    }
    return at
  }
  private drafting = false
  update(next: View, sel: number, drafting = this.drafting) {
    const switchingPreview = this.drafting !== drafting
    this.drafting = drafting
    if (switchingPreview) {
      this.effects = []
      this.motion.clear()
    }
    const g = next.game!,
      now = performance.now()
    const watching = this.watch(g, next)
    this.armyLayout = undefined
    if (this.canvas.title) this.canvas.removeAttribute('title')
    // A private movement preview preserves its chart and terrain references
    // unless a chest or beacon changed. Live frames always reconcile normally.
    const sameChart = drafting && !switchingPreview && next.you === this.r.you &&
      g.cells === this.g.cells && this.r.visible === next.visible &&
      this.g.players[next.you]?.seen === g.players[next.you]?.seen
    const shown = sameChart || (watching && this.visible.size === g.cells.length && next.visible.length === g.cells.length)
      ? this.visible : new Set(next.visible)
    const seen = sameChart ? this.seen : watching
      ? shown
      : new Set(g.winner === null ? (g.players[next.you]?.seen ?? next.visible) : next.visible)
    if (g.seed !== this.g.seed) {
      this.lastClash = -1
      this.battles = []
      this.motion.clear()
      this.effects = []
    }
    const clashes = (g as Game & { clashes?: Clash[] }).clashes ?? []
    const newest = clashes.reduce((n, c) => Math.max(n, c.seq), this.lastClash)
    const fresh =
      this.lastClash < 0
        ? []
        : clashes.filter((c) => c.seq > this.lastClash && shown.has(c.from) && shown.has(c.to))
    if (this.tankScene && (fresh.length || switchingPreview || this.g.turn !== g.turn ||
        this.g.seed !== g.seed || this.r.you !== next.you || this.r.rev !== next.rev ||
        [...this.tankScene.cells].some(id => !shown.has(id)))) this.tankScene = undefined
    if (!reduce && !drafting && !switchingPreview && !watching && fresh.length && !this.overviewActive() &&
        this.g.seed === g.seed && this.r.you === next.you)
      this.tankScene = TankScene.make(this.g,g,fresh,shown,this.visible,this.headings,tokenPoint,maxHp,now)
    this.headings.sync(g, shown, fresh)
    this.lastClash = Math.max(0, newest)
    const damaged = new Set<number>()
    if (fresh.length && this.tankScene) {
      this.battles = this.battles.filter(b => !this.tankScene!.pieces.has(b.unit) && !this.tankScene!.pieces.has(b.other))
      for (const id of this.tankScene.pieces.keys()) {
        this.motion.delete(id)
        damaged.add(id)
      }
    } else if (fresh.length) {
      this.cadence = this.lastCombat ? this.cadence * 0.4 + Math.min(1200, now - this.lastCombat) * 0.6 : 1200
      this.lastCombat = now
      const duration = reduce ? 650 : Math.max(110, Math.min(1100, this.cadence * 0.9))
      // Only the same fully visible clashes that animate can make a sound.
      // A crowded update plays one encounter, favoring the crew being watched.
      const featured =
        fresh.find((c) => c.unit === this.focusUnit || c.other === this.focusUnit) ??
        (!watching ? fresh.find((c) => c.owner === next.you || c.target === next.you) : undefined) ??
        fresh.at(-1)!
      const dx = point(g.cells[featured.from]).x - point(g.cells[featured.to]).x
      this.cue?.({ type: 'clash', clash: featured, duration, pan: Math.sign(dx) * 0.75 })
      for (const clash of fresh.slice(-12)) {
        const a = g.cells[clash.from],
          b = g.cells[clash.to]
        if (!a || !b) continue
        damaged.add(clash.unit)
        damaged.add(clash.other)
        this.battles.push({
          ...clash,
          start: now,
          duration,
          a: tokenPoint(a),
          b: tokenPoint(b),
          color: playerTint(g, clash.owner).color,
          reply: playerTint(g, clash.target).color,
        })
      }
      this.battles = this.battles.slice(-12)
    }
    this.battles = this.battles.filter((b) => shown.has(b.from) && shown.has(b.to))
    let changed = false,
      borders = false
    if (!sameChart) this.highRelief = false
    if (!sameChart) for (const c of g.cells) {
      if (c.height !== undefined && Math.abs(c.height) > 23) this.highRelief = true
      const prev = this.g.cells[c.id]
      const known = seen.has(c.id)
      if (shown.has(c.id) !== this.visible.has(c.id)) changed = borders = true
      // Unchanged wire tiles can still change visibility, house color or
      // their sponsoring city's owner. Check those dependencies first.
      if (prev === c && c.owner === null && !c.work && this.seen.has(c.id) === known) continue
      if (
        !borders &&
        (this.seen.has(c.id) !== known ||
          !prev ||
          prev.owner !== c.owner ||
          prev.control !== c.control ||
          prev.terrain !== c.terrain ||
          prev.coast !== c.coast ||
          prev.biome !== c.biome ||
          prev.height !== c.height ||
          prev.depth !== c.depth ||
          prev.deep !== c.deep ||
          prev.beacon !== c.beacon ||
          prev.built !== c.built ||
          prev.city?.pop !== c.city?.pop ||
          prev.city?.capital !== c.city?.capital)
      )
        borders = true
      if (
        this.seen.has(c.id) !== known ||
        !prev ||
        prev.owner !== c.owner ||
        prev.control !== c.control ||
        prev.terrain !== c.terrain ||
        prev.biome !== c.biome ||
        prev.height !== c.height ||
        prev.coast !== c.coast ||
        prev.depth !== c.depth ||
        prev.deep !== c.deep ||
        prev.chest !== c.chest ||
        prev.scar !== c.scar ||
        prev.beacon !== c.beacon ||
        prev.district !== c.district ||
        prev.quarter !== c.quarter ||
        prev.work !== c.work ||
        prev.city?.wall !== c.city?.wall ||
        (c.work && c.built != null && this.g.cells[c.built]?.owner !== g.cells[c.built]?.owner) ||
        prev.resource !== c.resource ||
        prev.built !== c.built ||
        prev.city?.pop !== c.city?.pop ||
        prev.city?.capital !== c.city?.capital ||
        (prev.city as Cell['city'] & { factory?: boolean })?.factory !==
          (c.city as Cell['city'] & { factory?: boolean })?.factory ||
        (c.owner !== null &&
          (playerTint(this.g, c.owner).color !== playerTint(g, c.owner).color ||
            playerTint(this.g, c.owner).shadow !== playerTint(g, c.owner).shadow))
      ) {
        changed = true
        this.tiles.delete(c.id)
      }
      if (!watching && prev?.owner !== c.owner && c.owner === next.you)
        this.effects.push({
          pos: point(c),
          label: c.city ? 'Claimed!' : 'Beacon lit!',
          start: now,
          color: '#ffe36a',
        })
      if (!watching && prev?.chest && !c.chest && shown.has(c.id) && on(g, c.id)?.p === next.you)
        this.effects.push({
          pos: point(c),
          label: next.game!.players[next.you].tech.includes('salvage') ? '+5 gold' : '+3 gold',
          start: now,
          color: '#ffe36a',
        })
    }
    const unitMap = new Map(g.units.map((u) => [u.id, u]))
    if (!drafting && !switchingPreview && !fresh.length && this.g !== g && this.cue && this.g.seed === g.seed && this.g.winner === null) {
      for (const before of this.g.units) {
        const after = unitMap.get(before.id)
        if (
          !after ||
          after.at === before.at ||
          !this.visible.has(before.at) ||
          !shown.has(before.at) ||
          !shown.has(after.at)
        )
          continue
        const to = g.cells[after.at]
        const sailing = to.terrain === 'sea' && !wing(after.kind) && !hull(after.kind)
        this.cue({
          type: 'move',
          kind: sailing ? 'sail' : after.kind,
          pan: Math.sign(point(to).x - point(g.cells[before.at]).x) * 0.6,
        })
        break
      }
    }
    for (const id of this.motion.keys()) if (!unitMap.has(id)) this.motion.delete(id)
    if (!reduce && !switchingPreview)
      for (const u of this.g.units) {
        const nextUnit = unitMap.get(u.id)
        if (nextUnit && !this.tankScene?.pieces.has(u.id) && u.at !== nextUnit.at && shown.has(u.at) && shown.has(nextUnit.at)) {
          const sent = this.outgoing
          // Continue at the same point on the arc. Do not play a second move
          // when the server confirms a sprite that already reached its tile.
          const start = sent?.id === u.id && sent.to === nextUnit.at ? sent.start : now
          this.motion.set(u.id, { start, from: tokenPoint(this.g.cells[u.at]) })
        }
        const delta = (nextUnit?.hp || 0) - u.hp
        if (delta && shown.has(u.at) && !damaged.has(u.id))
          this.effects.push({
            pos: point(this.g.cells[u.at]),
            label: delta > 0 ? '+' + delta : String(delta),
            start: now,
            color: delta > 0 ? '#90ff7e' : '#ff8870',
          })
      }
    this.effects = this.effects.slice(-24)
    if (this.voice && (this.r.you !== next.you || this.g.turn !== g.turn || switchingPreview ||
        g.winner !== null || !unitMap.has(this.voice.id))) this.silence()
    this.r = next
    this.g = g
    this.visible = shown
    this.seen = seen
    if (!sameChart) this.viewport = undefined
    this.pieces = unitMap
    this.occupied.clear()
    this.cover = []
    const withCover = hasCoverRules(g)
    for (const u of g.units) if (shown.has(u.at)) {
      this.occupied.add(u.at)
      if (withCover && coverUnit(g,u.kind)) this.cover.push(u)
    }
    if (!sameChart) this.watchCities = withCover
      ? g.cells.filter(c => c.city?.watch && shown.has(c.id) && c.owner===next.you)
      : []
    if (changed) this.terrainDirty = true
    if (borders) this.political.invalidate()
    // A fast simulation may update many houses in one paint; retain only recent motion.
    while (this.motion.size > 64) this.motion.delete(this.motion.keys().next().value!)
    this.select(sel)
  }
  preview(at: number) {
    this.invalidate()
    this.goal = at
  }
  plan(sites: Map<number, boolean>, center: number, entering = false) {
    this.select(-1)
    if (entering) this.z = Math.max(this.z, this.w < 700 ? 1.32 : 1.48)
    this.cursor = this.sel = center
    this.sites = sites
  }
  focusSelection() {
    this.cursor = this.sel
    this.canvas.focus({ preventScroll: true })
  }
  select(id: number) {
    this.invalidate()
    this.sites.clear()
    this.goal = -1
    this.sel = id
    const u = on(this.g, id),
      ready = !this.watch() && u && u.p === this.r.you && u.p === this.g.active && this.g.winner === null
    this.walk = ready ? moves(this.g, u) : new Map()
    if (this.drafting) for (const id of this.walk.keys()) if (!this.seen.has(id)) this.walk.delete(id)
    this.hits = new Set(ready && !this.drafting ? targets(this.g, u).map((v) => v.at) : [])
    this.groupTiles.clear()
    this.pickedRoute = undefined
    if (!this.drafting && !this.watch() && u?.p === this.r.you && this.visible.has(u.at)) {
      const group = groupFor(this.g, this.r.you, u.id)
      if (!group && ready && this.g.settings.strongholds && !u.used && !u.moved)
        this.pickedRoute={origin:id,pins:[],route:true,plotting:true,passive:true}
      if (group) {
        if (group.job === 'move' || group.job === 'capture')
          this.pickedRoute = { origin: id, pins: group.targets, route: true }
        const members = new Set(group.members)
        for (const member of this.g.units)
          if (member.p === this.r.you && members.has(member.id) && this.visible.has(member.at)) this.groupTiles.add(member.at)
      }
    }
  }
  private diamond(
    x: number,
    y: number,
    scale: number,
    stroke: string,
    width: number,
    fill?: string,
    ctx = this.ctx,
  ) {
    ctx.beginPath()
    for (const [dx, dy] of polygon) ctx.lineTo(x + dx * scale, y + dy * scale)
    ctx.closePath()
    if (fill) {
      ctx.fillStyle = fill
      ctx.fill()
    }
    ctx.strokeStyle = stroke
    ctx.lineWidth = width
    ctx.stroke()
  }
  private text(label: string, x: number, y: number, size: number, color: string, background = false) {
    if (!label) return
    const ctx = this.ctx
    ctx.font = size + 'px "Jersey 10", monospace'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    if (background) {
      const w = ctx.measureText(label).width
      ctx.fillStyle = '#071e42e6'
      ctx.fillRect(x - w / 2 - 4, y - size * 0.41, w + 8, size * 0.87)
    } else {
      ctx.lineWidth = 3
      ctx.strokeStyle = '#092746'
      ctx.lineJoin = 'round'
      ctx.strokeText(label, x, y)
    }
    ctx.fillStyle = color
    ctx.fillText(label, x, y)
  }
  private paintUnit(u: Unit, time: number, compact = false) {
    const sending = this.outgoing?.id === u.id ? this.outgoing : undefined
    const ctx = this.ctx,
      c = this.g.cells[sending?.to ?? u.at],
      h = this.g.players[u.p]?.house ?? -1,
      sea = c.terrain === 'sea'
    const tint = playerTint(this.g, u.p)
    const industrial = vehicle(u.kind)
    let heading = industrial ? this.headings.get(u) : 7
    if (industrial && sending) heading = bearingOnBoard(this.g.cells[u.at], c)
    else if (industrial && this.sel === u.at) {
      const preview = this.hits.has(this.hover) ? this.hover : this.goal
      if (preview >= 0 && (this.hits.has(preview) || this.walk.has(preview)))
        heading = bearingOnBoard(c, this.g.cells[preview])
    }
    const key = h + u.kind + (sea ? 's' : 'l') + tint.color + tint.shadow + heading + tint.doctrine + (u.sam ? ':sam' : '')
    const pt = tokenPoint(c),
      anim = sending ?? this.motion.get(u.id)
    if (anim) {
      const t = Math.max(0, Math.min(1, (time - anim.start) / 260))
      pt.x = anim.from.x + (pt.x - anim.from.x) * t
      pt.y = anim.from.y + (pt.y - anim.from.y) * t - Math.sin(Math.PI * t) * 11
      if (t === 1) this.motion.delete(u.id)
    }
    for (const battle of this.battles) {
      if (battle.unit !== u.id && battle.other !== u.id) continue
      const offset = battleOffset(battle, u.id, time, reduce)
      pt.x += offset.x
      pt.y += offset.y
    }
    const { x, y } = pt
    const idle =
      !this.watch() && u.p === this.r.you && this.g.active === u.p && !u.used && this.g.winner === null
    const bob = reduce ? 0 : Math.round(Math.sin(time * 0.003 + u.id) * (sea || idle ? 1.3 : 0))
    const faded = style.fade === 'yes' && this.focusHouse >= 0 && u.p !== this.focusHouse
    const pinned = u.id === this.focusUnit
    if (pinned) {
      this.diamond(x, y, 0.85, '#07234a', 5, '#ffe76955')
      this.diamond(x, y, 0.85, '#fff97e', 2.8)
      this.text('▼', x, y - 42, 20, '#ffe96b')
    }
    if (compact || (!this.shot && overview(this.z) > 0.75 && this.z < 0.6 && !pinned)) {
      if (!faded) {
        const own = !this.watch() && u.p === this.r.you
        const radius = Math.max(own ? 1.55 / this.z : 0, Math.min(14, Math.max(6, 2.8 / this.z)))
        if (!sending) this.unitPicks.push({ id: u.id, owner: u.p, at: u.at, x, y, radius: radius + 1.2 / this.z })
        ctx.fillStyle = '#071d3d'
        ctx.beginPath()
        ctx.arc(x, y, radius + 1.2 / this.z, 0, Math.PI * 2)
        ctx.fill()
        ctx.fillStyle = tint.color
        ctx.beginPath()
        ctx.arc(x, y, radius, 0, Math.PI * 2)
        ctx.fill()
        if (own) {
          ctx.strokeStyle = '#fff9d8'
          ctx.lineWidth = .85 / this.z
          ctx.stroke()
        }
      }
      return
    }
    if (!this.sprites.has(key)) this.sprites.set(key, unitSprite(h, u.kind, sea, tint, heading, u.sam))
    if (faded) ctx.globalAlpha = 0.28
    else if (u.used && u.p === this.g.active) ctx.globalAlpha = 0.82
    const art = this.sprites.get(key)!
    const left=x-tokenWidth/2, top=y-32+bob
    ctx.drawImage(art, left, top, tokenWidth, tokenHeight)
    const grouped=!this.shot && !this.brief && this.groupTiles.has(u.at)
    if (grouped) {
      // A small pixel chevron matches the roster stripe and stays distinct
      // from the blue move dots, even beside a same-colour unassigned unit.
      const sx = x + 13, sy = y - 28 + bob
      ctx.fillStyle = '#062548'
      ctx.fillRect(sx - 6, sy - 1, 13, 6)
      ctx.fillRect(sx - 4, sy + 5, 9, 2)
      ctx.fillRect(sx - 2, sy + 7, 5, 2)
      ctx.fillStyle = '#73ffea'
      ctx.fillRect(sx - 4, sy + 1, 9, 2)
      ctx.fillRect(sx - 2, sy + 3, 5, 2)
      ctx.fillRect(sx, sy + 5, 1, 2)
    }
    if (!faded) ctx.globalAlpha = 1
    ctx.fillStyle = '#081d3f'
    ctx.fillRect(x - 14, y + 11, 28, 6)
    ctx.fillStyle = tint.color
    const hp = u.hp + (this.shot?.injuries.get(u.at) ?? 0)
    ctx.fillRect(x - 13, y + 12, Math.ceil((26 * hp) / maxHp(this.g, u)), 4)
    ctx.fillStyle = tint.shadow
    ctx.fillRect(x - 13, y + 15, Math.ceil((26 * hp) / maxHp(this.g, u)), 1)
    let badge: UnitPick['badge']
    if (!faded && u.p >= 0 && numbers(this.g) && (this.z >= 0.61 || style.badges === 'all') && this.z >= 0.39) {
      const half=houseMark(ctx, x - 15, y - 22, numberOf(u.p), tint.color, this.z, pinned, true)
      badge={halfW:(half+(pinned?2:0))/this.z, halfH:(pinned?10:8)/this.z}
    }
    if (!sending) this.unitPicks.push({ id:u.id, owner:u.p, at:u.at, x:left, y:top, baseY:y, art, badge, idle, grouped })
    ctx.globalAlpha = 1
    if (u.p < 0) this.text('!', x, y - 30, 20, '#ffe261', true)
    if (idle) {
      ctx.fillStyle = '#071c3e'
      ctx.fillRect(x - 18, y + 10, 7, 7)
      ctx.fillStyle = '#fffbd0'
      ctx.fillRect(x - 17, y + 11, 5, 5)
    }
  }
  private tile(c: Cell) {
    const prior = this.tiles.get(c.id)
    if (prior) return prior
    let art: HTMLCanvasElement
    if (!this.seen.has(c.id) && !c.city && !c.beacon) {
      const k = Math.floor(random(c.id * 8135 + this.g.radius * 115)() * 9)
      if (!this.mist.has(k)) this.mist.set(k, tileSprite(this.g, c, true))
      art = this.mist.get(k)!
    } else art = tileSprite(this.g, c, false)
    this.tiles.set(c.id, art)
    return art
  }
  // Cache only the overscanned visible region. Large worlds must not allocate
  // a full-world bitmap, which can exceed mobile Safari's canvas limits.
  private compose() {
    const w = 80 * this.g.radius + 44,
      h = 48 * this.g.radius + (this.g.settings.atlas ? 72 : 54)
    const left = Math.max(-w, Math.floor(-this.x / this.z) - 2)
    const top = Math.max(-h, Math.floor(-this.y / this.z) - 2)
    const right = Math.min(w, Math.ceil((this.w - this.x) / this.z) + 2)
    const bottom = Math.min(h, Math.ceil((this.h - this.y) / this.z) + 2)
    const old = this.region
    if (
      !this.terrainDirty &&
      left >= old.left &&
      top >= old.top &&
      right <= old.right &&
      bottom <= old.bottom
    )
      return
    const padding = 160
    const r = (this.region = {
      left: Math.max(-w, left - padding),
      top: Math.max(-h, top - padding),
      right: Math.min(w, right + padding),
      bottom: Math.min(h, bottom + padding),
    })
    const canvas = this.terrain
    const cw = Math.max(1, r.right - r.left),
      ch = Math.max(1, r.bottom - r.top),
      scale = Math.min(1, 4096 / cw, 4096 / ch, Math.sqrt(4_194_304 / (cw * ch))),
      pixelWidth = Math.max(1, Math.floor(cw * scale)),
      pixelHeight = Math.max(1, Math.floor(ch * scale))
    if (canvas.width !== pixelWidth) canvas.width = pixelWidth
    if (canvas.height !== pixelHeight) canvas.height = pixelHeight
    const ctx = canvas.getContext('2d')!
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.clearRect(0, 0, canvas.width, canvas.height)
    ctx.setTransform(pixelWidth / cw, 0, 0, pixelHeight / ch, -r.left * pixelWidth / cw, -r.top * pixelHeight / ch)
    ctx.imageSmoothingEnabled = false
    const nearby: Cell[] = []
    for (const c of this.g.cells) {
      const { x, y } = point(c)
      if (x < r.left - 44 || x > r.right + 44 || y < r.top - 42 || y > r.bottom + 80) continue
      nearby.push(c)
      this.diamond(x, y + 5, 1, '#0a3a79', 3, '#0a4989', ctx)
    }
    for (const c of nearby) {
      const { x, y } = point(c),
        tile = this.shot?.pending.get(c.id) ?? this.tile(c)
      ctx.drawImage(tile, x - 41, y - (tile.height - 34))
      if (!this.visible.has(c.id) && this.seen.has(c.id))
        this.diamond(x, y - lift(c), 1, '#0d438535', 0.4, '#133c8052', ctx)
    }
    this.terrainDirty = false
  }
  private drawBriefing(b: Brief) {
    if (!b || !this.g.cells[b.origin]) return
    const ctx = this.ctx, z = Math.max(.25, this.z)
    const center = (id: number) => {
      const c = this.g.cells[id], pt = point(c)
      return { x: pt.x, y: pt.y - (this.z > .5 ? lift(c) : 0) }
    }
    const link = (from: number, to: number, color: string, dashed = false) => {
      const a = center(from), end = center(to)
      if (from === to) return
      const angle = Math.atan2(end.y - a.y, end.x - a.x)
      ctx.beginPath()
      ctx.moveTo(a.x, a.y)
      ctx.lineTo(end.x, end.y)
      ctx.lineCap = 'round'
      ctx.strokeStyle = '#071c43dd'
      ctx.lineWidth = 4.5 / z
      ctx.stroke()
      if (dashed) ctx.setLineDash([5 / z, 5 / z])
      ctx.strokeStyle = color
      ctx.lineWidth = 2.5 / z
      ctx.stroke()
      ctx.setLineDash([])
      if (!dashed) {
        ctx.save()
        ctx.translate(end.x, end.y)
        ctx.rotate(angle)
        ctx.beginPath()
        ctx.moveTo(0, 0)
        ctx.lineTo(-10 / z, 5 / z)
        ctx.lineTo(-10 / z, -5 / z)
        ctx.closePath()
        ctx.fillStyle = color
        ctx.strokeStyle = '#071c43'
        ctx.lineWidth = 1 / z
        ctx.stroke()
        ctx.fill()
        ctx.restore()
      }
    }
    ctx.save()
    if (b.single) {
      const {x,y} = center(b.origin)
      this.diamond(x, y, .97, '#082744', 5/z)
      this.diamond(x, y, .97, '#83ffeb', 2.5/z)
    }
    if (b.trail?.length) {
      const end = b.firstLeg ?? b.steps?.[0]?.move
      let now = end !== undefined
      let prev = b.origin
      for (const id of b.trail) {
        const a = center(prev), d = center(id)
        ctx.beginPath()
        ctx.moveTo(a.x,a.y)
        ctx.lineTo(d.x,d.y)
        ctx.strokeStyle = '#0d2949cc'
        ctx.lineWidth = 4/z
        ctx.stroke()
        if (!now) ctx.setLineDash([4/z,4/z])
        ctx.strokeStyle = now ? '#78ffef' : '#ffdf78'
        ctx.lineWidth = 2/z
        ctx.stroke()
        ctx.setLineDash([])
        prev = id
        if (id === end) {
          now = false
          ctx.beginPath()
          ctx.arc(d.x,d.y,4/z,0,2*Math.PI)
          ctx.fillStyle='#77ffe4'
          ctx.fill()
        }
      }
    }
    if (b.steps) for (const step of b.steps) {
      if (step.clearField !== undefined) link(step.from, step.clearField, '#ffdd57', true)
      if (step.move !== undefined && !b.trail?.includes(step.move)) link(step.from, step.move, '#78ffef')
      if (step.attack !== undefined) link(step.move ?? step.from, step.attack, '#ff8460')
    }
    let last = b.origin
    for (const [i, id] of b.pins.entries()) {
      if (!this.g.cells[id]) continue
      const { x, y } = center(id)
      if (b.radius) {
        this.diamond(x, y, b.radius * 2 + 1, '#0e3053dd', 4.5/z, '#48eadb24')
        this.diamond(x, y, b.radius * 2 + 1, '#76f8ef', 2/z)
      }
      if (b.ghost && this.stamp) {
        this.diamond(x, y, .96, '#fff4b0', 3, '#fada6477')
        ctx.globalAlpha = .85
        ctx.drawImage(this.stamp, x - 28, y - 34)
      } else {
        if ((!b.steps || (b.route && (i > 0 || !b.trail))) && !b.single) link(last, id, '#ffdd57', true)
        if (i === b.selectedStop) this.diamond(x,y,1.15,'#9ffff2',3/z,'#78ffef4d')
        this.diamond(x, y, .95, '#ffe97a', 2 / z)
        if (b.arrival) {
          ctx.font = (22/z) + 'px "Jersey 10", monospace'
          ctx.textAlign = 'center'
          ctx.textBaseline = 'middle'
          const w = ctx.measureText(b.arrival).width + 16/z
          const cx = Math.max((8-this.x)/z + w/2,Math.min(x,(this.w-8-this.x)/z - w/2))
          const cy = (y*this.z + this.y < 96 ? y+40/z : y-39/z)
          ctx.fillStyle = '#081f3d'
          ctx.fillRect(cx-w/2,cy-14/z,w,28/z)
          ctx.fillStyle = b.firstLeg === undefined ? '#ffdf78' : '#78ffef'
          ctx.fillText(b.arrival,cx,cy)
          continue
        }
        ctx.fillStyle = '#10284b'
        ctx.fillRect(x - 11/z, y - 25/z, 22/z, 21/z)
        ctx.fillStyle = '#ffe06d'
        ctx.fillRect(x - 9/z, y - 23/z, 18/z, 17/z)
        ctx.font = (21/z) + 'px "Jersey 10", monospace'
        ctx.textAlign = 'center'
        ctx.textBaseline = 'middle'
        ctx.fillStyle = '#0b294c'
        ctx.fillText(String(i + 1), x, y - 14/z)
      }
      last = id
    }
    ctx.restore()
  }
  private drawGroup() {
    if (!this.groupMarks.size && !this.box?.moved) return
    const ctx = this.ctx, preview = new Set(this.boxIds())
    ctx.save()
    for (const u of this.unitPicks) {
      if (u.radius === 0 || u.owner !== this.r.you || (!this.groupMarks.has(u.id) && !preview.has(u.id))) continue
      const x = Math.round(this.x) + (u.x + (u.art ? tokenWidth / 2 : 0)) * this.z
      const y = Math.round(this.y) + (u.y + (u.art ? tokenHeight / 2 : 0)) * this.z
      // Brackets leave the center of the sprite, its banner and route readable.
      const px=Math.round(x),py=Math.round(y)
      // At strategic scale the four corners would merge into a solid block.
      if (this.z<.43) {
        const radius = Math.max(2, Math.min(5, this.z*13))
        ctx.beginPath()
        ctx.arc(px,py,radius,0,Math.PI*2)
        ctx.lineWidth=3
        ctx.strokeStyle='#052343'
        ctx.stroke()
        ctx.lineWidth=1.5
        ctx.strokeStyle=preview.has(u.id)?'#ffe687':'#90ffec'
        ctx.stroke()
        continue
      }
      const wide=Math.max(6,Math.round((u.art ? tokenWidth*.43 : u.radius??5)*this.z))
      const high=Math.max(6,Math.round((u.art ? tokenHeight*.4 : u.radius??5)*this.z))
      const len=Math.max(3,Math.min(10,Math.round(wide*.41)))
      for(const sign of [-1,1]) for(const side of [-1,1]) {
        const cx=px+wide*sign, cy=py+high*side
        ctx.fillStyle='#052343'
        ctx.fillRect(cx-(sign>0?len+1:2),cy-2,len+4,5)
        ctx.fillRect(cx-2,cy-(side>0?len+1:2),5,len+4)
        ctx.fillStyle=preview.has(u.id)?'#ffe687':'#90ffec'
        ctx.fillRect(cx-(sign>0?len:1),cy-1,len+2,3)
        ctx.fillRect(cx-1,cy-(side>0?len:1),3,len+2)
      }
    }
    const box = this.box
    if (box?.moved) {
      const x = Math.min(box.from.x, box.to.x), y = Math.min(box.from.y, box.to.y)
      const width = Math.abs(box.to.x - box.from.x), height = Math.abs(box.to.y - box.from.y)
      ctx.fillStyle = '#6fffe51b'
      ctx.fillRect(x, y, width, height)
      ctx.strokeStyle = '#05243e'
      ctx.lineWidth = 3
      ctx.strokeRect(x, y, width, height)
      ctx.setLineDash([6, 4])
      ctx.strokeStyle = '#a3fff1'
      ctx.lineWidth = 1.5
      ctx.strokeRect(x, y, width, height)
      ctx.setLineDash([])
      const units = `${preview.size} unit${preview.size === 1 ? '' : 's'}`
      const label = !this.groupMarks.size ? units
        : !preview.size ? 'Keep selection'
        : box.additive || box.shift ? 'Add · ' + new Set([...this.groupMarks, ...preview]).size + ' total'
        : 'Replace · ' + units
      ctx.font = '16px "Nunito Sans", sans-serif'
      const labelWidth = ctx.measureText(label).width + 16
      const lx = Math.max(0, Math.min(this.w - labelWidth, x)), ly = Math.max(0, y - 29)
      ctx.fillStyle = '#06243e'
      ctx.fillRect(lx, ly, labelWidth, 25)
      ctx.fillStyle = '#c6fff5'
      ctx.textAlign = 'left'
      ctx.textBaseline = 'middle'
      ctx.fillText(label, lx + 8, ly + 12)
    }
    ctx.restore()
  }
  private draw(now: number) {
    if (this.pan) {
      const p = this.pan,
        t = Math.min(1, Math.max(0, (now - p.start) / 260))
      this.x = p.fromX + (p.toX - p.fromX) * t
      this.y = p.fromY + (p.toY - p.fromY) * t
      if (t === 1) this.pan = undefined
    }
    for (const [id, move] of this.motion) if (now - move.start >= 260) this.motion.delete(id)
    const shot = this.shot
    if (shot) {
      const pending = shot.pending.size
      const pose = shot.camera(now, this.w, this.h)
      if (pending !== shot.pending.size) this.terrainDirty = true
      this.x = pose.x
      this.y = pose.y
      this.z = pose.z
    }
    const detailShot = shot && (this.z > 0.55 || !shot.live || shot.inFrame)
    const mix = detailShot ? 0 : overview(this.z)
    if (mix < 1) this.compose()
    const ctx = this.ctx,
      w = this.w,
      h = this.h,
      t = reduce ? 0 : now / 1000
    const grad = ctx.createRadialGradient(w * 0.5, h * 0.44, 0, w * 0.5, h * 0.5, Math.max(w * 0.66, h * 0.8))
    grad.addColorStop(0, '#168dc1')
    grad.addColorStop(0.63, '#0a6bb0')
    grad.addColorStop(1, '#073c80')
    ctx.fillStyle = grad
    ctx.fillRect(0, 0, w, h)
    for (let i = 0; i < (w * h) / 2000; i++) {
      const x = (((i * 137.7 + Math.sin(i * 57.43) * 200 + this.x * 0.35) % w) + w) % w,
        y = (((i * 79.5 + Math.cos(i * 120.3) * 160 + this.y * 0.35) % h) + h) % h
      ctx.fillStyle = i % 5 === 0 ? '#91eaff44' : '#408fcd55'
      ctx.fillRect(Math.round(x + Math.sin(t + i) * 2), Math.round(y), 4 + ((i * 47) % 18), 2)
      if (i % 4 === 0) ctx.fillRect(Math.round(x + 7), Math.round(y + 3), 6, 1)
    }
    ctx.save()
    ctx.translate(Math.round(this.x), Math.round(this.y))
    ctx.scale(this.z, this.z)
    const onScreen = (c: Cell) => {
      const p = point(c)
      return (
        Math.abs(this.x + p.x * this.z - w / 2) < w / 2 + 65 * this.z &&
        Math.abs(this.y + p.y * this.z - h / 2) < h / 2 + 65 * this.z
      )
    }
    const detail =
      mix < 0.5 ||
      this.sel >= 0 ||
      this.goal >= 0 ||
      this.hover >= 0 ||
      this.walk.size ||
      this.sites.size ||
      this.hits.size
    // Idle water, unit and combat animation do not change the camera.
    // Reuse the visible tile list until the camera, display or view changes.
    if (detail && (!this.viewport || this.viewport.x!==this.x || this.viewport.y!==this.y ||
        this.viewport.z!==this.z || this.viewport.w!==w || this.viewport.h!==h)) {
      this.viewport = { x:this.x, y:this.y, z:this.z, w,h,cells:this.g.cells.filter(onScreen) }
    }
    const shown = detail ? this.viewport!.cells : []
    const occupied = this.occupied
    if (mix < 1) {
      const r = this.region
      ctx.drawImage(this.terrain, r.left, r.top, r.right - r.left, r.bottom - r.top)
    }
    if (!detailShot) this.political.paint(ctx, this.g, this.z, this.visible, this.seen, this.focusHouse)
    if (!detailShot && mix < 0.5 && style.layers === 'auto' && !this.watch())
      this.political.ownBorder(ctx, this.g, this.z, this.visible, this.r.you)
    if (mix < 0.5)
      for (const c of shown) {
        const { x, y } = point(c)
        if (c.terrain === 'sea' && this.seen.has(c.id) && Math.sin(t * 2 + c.id * 4) > 0.65) {
          ctx.fillStyle = '#aafff0'
          ctx.fillRect(x - 12, y - 10, 6, 1)
          ctx.fillRect(x - 7, y - 12, 4, 1)
        }
      }
    for (const c of shown) {
      const { x, y: cy } = point(c),
        y = cy - (mix > 0.5 ? 0 : lift(c))
      if (mix < 0.5 && c.owner !== null && this.seen.has(c.id)) {
        const selected = c.owner === this.focusHouse
        this.diamond(
          x,
          y,
          0.93,
          playerTint(this.g, c.owner).color,
          selected ? 3 : 1.8,
          selected ? '#ffffff30' : undefined,
        )
      }
      if (shot) continue
      if (this.walk.has(c.id)) {
        this.diamond(x, y, 0.9, '#a9ffff', 1.6, '#75fcfc39')
        ctx.beginPath()
        ctx.arc(x, y, 4.5, 0, Math.PI * 2)
        ctx.fillStyle = '#0f5971'
        ctx.fill()
        ctx.beginPath()
        ctx.arc(x, y, 3, 0, Math.PI * 2)
        ctx.fillStyle = '#c8fff7'
        ctx.fill()
      }
      if (this.sites.has(c.id)) {
        const growth = this.sites.get(c.id)
        const color = growth ? '#9cff90' : '#ffcf53'
        this.diamond(x, y, 0.94, '#093d50', 4)
        this.diamond(x, y, 0.94, color, 2)
        const px = x + 17,
          py = y + 2
        ctx.fillStyle = '#083552'
        ctx.fillRect(px - 7, py - 7, 14, 14)
        ctx.fillStyle = color
        if (growth) {
          ctx.fillRect(px - 5, py - 1, 10, 3)
          ctx.fillRect(px - 1, py - 5, 3, 10)
        } else this.diamond(px, py, 0.14, color, 1, color)
      }
      if (this.hits.has(c.id)) this.diamond(x, y, 0.92, '#ff553f', 3, '#ff3c3949')
      if (!this.brief && this.groupTiles.has(c.id)) {
        // Inset outlines leave sprites, health bars and existing selection edges
        // clear. Cap screen widths so adjacent tiles stay distinct at map scale.
        const color = '#95fff1'
        const edge = Math.min(3.5, 1.5 / this.z)
        this.diamond(x, y, .76, '#072746', edge + Math.min(3, 1.5 / this.z))
        this.diamond(x, y, .76, color, edge)
      }
      if (this.goal === c.id) {
        this.diamond(x, y, 0.97, '#803a11', 6)
        this.diamond(x, y, 0.97, '#ffda43', 3, '#ffd62355')
        this.text('▼', x, y - 29 + Math.sin(t * 5) * 2, 16, '#ffe65e')
      } else if (this.sel === c.id) {
        this.diamond(x, y, 0.95, '#824930', 5)
        this.diamond(x, y, 0.95, '#ffe65e', 3)
      } else if (this.hover === c.id) this.diamond(x, y, 0.94, '#fffcdf', 2, '#ffffee33')
      if (
        this.sel >= 0 &&
        this.g.cells[this.sel]?.district === 'tower' &&
        Math.max(Math.abs(c.q - this.g.cells[this.sel].q), Math.abs(c.r - this.g.cells[this.sel].r)) <= 1
      )
        this.diamond(x, y, 0.88, '#a0f2ed', 2, '#8efcea29')
      if (mix < 0.5 && style.names !== 'off' && c.city && !(this.sites.size && this.sel === c.id)) {
        let name =
          this.z < 0.55
            ? this.watch() && this.z < 0.3
              ? ''
              : c.city.capital !== null
                ? '★'
                : '◆'
            : (c.city.capital !== null ? '★ ' : '') +
              (c.owner !== null && showCityNumber(this.g) ? numberOf(c.owner) + ' ' : '') +
              (style.names === 'number' && c.owner !== null ? '' : c.city.name + ' ' + level(c))
        let labelY = cy + 14 - Math.max(0, lift(c) - 7)
        const fontSize = Math.min(15, Math.max(11, 16 / this.z))
        // Keep names off neighboring silhouettes. In a packed formation
        // use the compact city marker if no full label fits above or below.
        if (name && this.z >= 0.55) {
          const near = nearby(this.g, c)
            .filter((t) => occupied.has(t.id))
            .map(tokenPoint)
          if (near.length) {
            ctx.font = fontSize + 'px "Jersey 10", monospace'
            const radius = ctx.measureText(name).width / 2 + 4
            const safe = (y: number, r: number) =>
              !near.some((p) => Math.abs(p.x - x) < r + 23 && y > p.y - 38 && y < p.y + 24)
            const slots = [labelY, cy + 22, cy - 52, cy + 42]
            const free = slots.find((y) => safe(y, radius))
            if (free !== undefined) labelY = free
            else {
              name =
                (c.city.capital !== null ? '★ ' : '◆ ') +
                (c.owner !== null && showCityNumber(this.g) ? numberOf(c.owner) : level(c))
              labelY = slots.find((y) => safe(y, 13)) ?? labelY
            }
          }
        }
        this.text(
          name,
          x,
          labelY,
          fontSize,
          c.remembered ? '#adcae7' : c.owner === null ? '#fff3d3' : '#ffe269',
          true,
        )
      }
      if (mix < 0.5 && c.beacon && !on(this.g, c.id) && Math.sin(t * 3 + c.id) > 0) {
        ctx.fillStyle = '#fffbb2'
        ctx.fillRect(x - 1, y - 23, 3, 4)
      }
    }
    // Warning marks sit above movement/selection fills but below standing units.
    // Read the chart's cell, not hidden world state; zero is a valid sponsor ID.
    if (!shot && this.g.settings.strongholds && this.g.settings.minefields && this.z >= .25) {
      ctx.save()
      const compact = this.z < .65
      for (const c of detail ? shown : this.g.cells) {
        if (c.field === undefined || !this.seen.has(c.id) || (!detail && !onScreen(c))) continue
        const p = point(c), y = p.y - (mix > .5 ? 0 : lift(c))
        const tint = c.fieldOwner === undefined ? undefined : playerTint(this.g, c.fieldOwner).color
        const icon = fieldIcon(tint, compact)
        ctx.globalAlpha = this.visible.has(c.id) ? 1 : .57
        // The left shoulder leaves the center available for move dots and plans.
        // At map scale cap the badge footprint instead of covering adjacent tiles.
        const size = compact ? Math.min(13, Math.max(7, 13 * this.z)) / this.z : 23
        ctx.drawImage(icon, Math.round(p.x - 25 - size / 2), Math.round(y - size / 2), size, size)
      }
      ctx.restore()
    }
    this.battles = this.battles.filter((b) => now - b.start < b.duration)
    if (this.supply && !detailShot && !this.drafting)
      paintSupply(ctx, this.g, this.r.you, this.supply, this.sel, this.z, mix > .5, point, lift, onScreen)
    if (!detailShot && !this.drafting && this.r.contacts?.length) {
      ctx.save()
      const size = Math.min(32, Math.max(7, this.z * 22))
      for (const at of this.r.contacts) {
        const tile = this.g.cells[at]
        if (!tile || !onScreen(tile) || this.visible.has(at)) continue
        const {x,y} = point(tile)
        ctx.save()
        ctx.translate(x, y - (mix < .5 ? lift(tile) : 0))
        ctx.scale(size / this.z / 20, size / this.z / 20)
        ctx.fillStyle = '#051c36'
        ctx.fillRect(-8,-11,16,22); ctx.fillRect(-11,-8,22,16)
        ctx.fillStyle = '#73ffe1'
        ctx.fillRect(-7,-9,14,18); ctx.fillRect(-9,-7,18,14)
        if (size >= 13) {
          ctx.fillStyle = '#062344'
          ctx.fillRect(-7,-7,14,14)
          ctx.fillStyle = '#fff7c6'
          ctx.fillRect(-3,-5,6,2); ctx.fillRect(-4,-4,2,3); ctx.fillRect(2,-4,2,4)
          ctx.fillRect(-1,-1,4,2); ctx.fillRect(-1,1,2,1); ctx.fillRect(-1,3,2,2)
        }
        ctx.restore()
      }
      ctx.restore()
    }
    const shownIds = { has: (id: number) => onScreen(this.g.cells[id]) }
    if (this.tankScene && (now - this.tankScene.start >= this.tankScene.duration ||
        this.overviewActive() || shot)) this.tankScene = undefined
    this.unitPicks = []
    const armies = this.overviewActive() ? this.armiesOnMap() : undefined
    if (armies) this.armyMarkers = armies.markers
    else if (this.armyMarkers.length) {
      this.armyMarkers = []
      this.canvas.removeAttribute('title')
    }
    for (const u of this.g.units) if (this.visible.has(u.at) && shownIds.has(u.at)) {
      const marker = armies?.byMember.get(u.id)
      if (this.tankScene?.pieces.has(u.id)) continue
      if (!marker) this.paintUnit(u, now, !!armies)
      else {
        // Drag selection uses the same painted center for every visible member.
        const x = (marker.x - Math.round(this.x)) / this.z, y = (marker.y - Math.round(this.y)) / this.z
        this.unitPicks.push({ id: u.id, owner: u.p, at: u.at, x, y, radius: 0 })
      }
    }
    if (!shot && this.g.settings.strongholds && this.z < .96 && this.z >= .25) {
      // Keep landmarks identifiable at map scale without hiding unit tokens.
      const size = badgePixels(this.z), half = size >> 1
      ctx.save()
      ctx.scale(1 / this.z, 1 / this.z)
      ctx.imageSmoothingEnabled = false
      for (const c of detail ? shown : this.g.cells) if (c.work && this.seen.has(c.id) && (detail || onScreen(c))) {
        const pt = point(c), covered = occupied.has(c.id)
        if (covered && this.z < .45) continue
        const x = (pt.x + (covered ? 19 : 0)) * this.z
        const y = (pt.y - (mix > .5 ? 0 : lift(c)) - (covered ? 13 : 6)) * this.z
        ctx.globalAlpha = this.visible.has(c.id) ? 1 : .57
        ctx.drawImage(workBadge(c.work), Math.round(x) - half, Math.round(y) - half, size, size)
      }
      ctx.restore()
    }
    // At overview scale the numeric house labels and army counts read as
    // competing totals. Leave explicit label preferences and house focus intact.
    if (!detailShot && (!this.armyMarkers.length || style.names !== 'auto' || this.focusHouse >= 0))
      this.political.labelsOn(ctx, this.g, this.z, this.focusHouse, this.unitPicks)
    const visibleRoute = this.brief ?? (!this.drafting && this.goal < 0 ? this.pickedRoute : undefined)
    if (!shot && visibleRoute) {
      const r=this.plottedRoute(visibleRoute)
      if (!r.passive || r.pins.length) this.drawBriefing(r)
    }
    // A defeated token briefly fades at its last permitted position, so impact is readable.
    this.tankScene?.draw(ctx,now,this.cue)
    const living = this.pieces,
      departing = new Set<number>()
    for (const battle of this.battles) {
      for (const [id, at, kind, owner, pos] of [
        [battle.unit, battle.from, battle.attacker, battle.owner, battle.a],
        [battle.other, battle.to, battle.defender, battle.target, battle.b],
      ] as const) {
        if (reduce || living.has(id) || departing.has(id) || !shownIds.has(at)) continue
        departing.add(id)
        const tint = playerTint(this.g, owner),
          sea = this.g.cells[at].terrain === 'sea'
        const other = at === battle.from ? battle.to : battle.from
        const heading = vehicle(kind) ? bearingOnBoard(this.g.cells[at], this.g.cells[other]) : 7
        const house = this.g.players[owner]?.house ?? -1,
          key = house + kind + (sea ? 's' : 'l') + tint.color + tint.shadow + heading + tint.doctrine
        if (!this.sprites.has(key)) this.sprites.set(key, unitSprite(house, kind as Kind, sea, tint, heading))
        const progress = Math.min(1, (now - battle.start) / battle.duration)
        ctx.globalAlpha = Math.max(0, 1 - progress * 1.4)
        ctx.drawImage(this.sprites.get(key)!, pos.x - 23, pos.y - 32 + progress * 8, 46, 48)
        ctx.globalAlpha = 1
      }
      if (shownIds.has(battle.from) || shownIds.has(battle.to)) paintBattle(ctx, battle, now, reduce)
    }
    if (!shot && hasPriority(this.g.settings)) for (const m of this.g.players[this.r.you]?.groups ?? []) {
      if (!m.priority || m.priority.turn !== this.g.turn) continue
      const u = this.pieces.get(m.priority!.target)
      if (!u || !this.visible.has(u.at)) continue
      const c = this.g.cells[u.at], {x,y} = point(c)
      this.diamond(x,y-lift(c),.96,'#132750',4 / this.z)
      this.diamond(x,y-lift(c),.96,'#ffbf50',2 / this.z)
    }
    if (!shot && this.highlight && now < this.highlight.end) {
      for (const id of this.highlight.tiles) {
        const cell = this.g.cells[id]
        if (!cell || !this.visible.has(id) || id === this.highlight.at) continue
        const p = point(cell)
        this.diamond(p.x, p.y - lift(cell), 0.89, '#ffb054', 1.6, '#ff982b35')
      }
      const c = this.g.cells[this.highlight.at]
      if (c && this.visible.has(c.id)) {
        const p = point(c),
          width = Math.max(1, 1 / this.z)
        this.diamond(p.x, p.y - lift(c), 0.94, '#132750', 4.6 * width)
        this.diamond(p.x, p.y - lift(c), 0.94, '#ffed8a', 2.1 * width)
      }
    }
    if (!shot && hasCoverRules(this.g) && !this.drafting && this.z>.55) {
      for (const c of this.watchCities) if (onScreen(c)) {
        const pos=point(c)
        this.text('Radar',pos.x-18-23/this.z,pos.y-lift(c)-18,17/this.z,'#8bf5e8',true)
      }
      for (const u of this.cover) {
        if (!shownIds.has(u.at)) continue
        const c=this.g.cells[u.at], pos=point(c)
        this.text('AA',pos.x+17,pos.y-lift(c)-29,16/this.z,'#8bf5e8',true)
      }
    }
    this.effects = this.effects.filter((f) => now - f.start < 1200)
    if (!shot)
      for (const f of this.effects)
        this.text(f.label, f.pos.x, f.pos.y - 28 - (now - f.start) / 50, 19, f.color)
    ctx.restore()
    shot?.paint(ctx, w, h, { x: this.x, y: this.y, z: this.z })
    if (this.armyMarkers.length) {
      ctx.save()
      const preview = this.box?.moved ? new Set(this.boxIds()) : undefined
      for (const marker of this.armyMarkers) {
        const selected = !!preview && marker.cluster.memberIds.some(id => preview.has(id))
        paintArmy(ctx, marker, playerTint(this.g, marker.cluster.p).color, selected)
      }
      ctx.restore()
    }
    this.drawGroup()
    this.drawLine()
  }
}
