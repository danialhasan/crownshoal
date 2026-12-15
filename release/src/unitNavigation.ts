import { army, around, damage, dist, fieldClearers, moves, replyRange, targets, troops, type Action, type Cell, type Game, type Unit } from './rules.ts'


type Choice = { type: 'move' | 'attack' | 'clearField'; id: number; at: number }
type Host = {
  select: (at: number) => void
  preview: (at: number) => void
  focus: () => void
  redraw: () => void
  play: (a: Action) => void
  toast: (message: string) => void
  tile: (cell: Cell) => string
}
function clearable(g: Game, u: Unit) {
  if (!g.settings.minefields || u.moved || u.used) return []
  const here = g.cells[u.at]
  return [here, ...around(g, here)].filter(c => c.field !== undefined && fieldClearers(g, c, u.p).includes(u))
}
export function readyUnits(g: Game, p: number) {
  return army(g, p).filter(u => !u.used && u.skipTurn !== g.turn &&
    (moves(g, u).size || targets(g, u).length || clearable(g, u).length))
}
export function choices(g: Game, u: Unit): Choice[] {
  const entries: Choice[] = []
  for (const v of targets(g,u)) entries.push({type:'attack', id:u.id, at:v.at})
  for (const c of clearable(g,u)) entries.push({type:'clearField', id:u.id, at:c.id})
  for (const at of moves(g,u).keys()) entries.push({type:'move', id:u.id, at})
  return entries
}
function summary(entries: Choice[]) {
  const labels = []
  for (const [key, label] of [['move','move'], ['attack','attack'], ['clearField','field']] as const) {
    const n = entries.filter(a => a.type === key).length
    if (n) labels.push(n + ' ' + label + (n === 1 ? '' : 's'))
  }
  return labels.join(' · ') || 'No actions left'
}
function describe(g: Game, a: Choice, u: Unit, host: Host) {
  const c = g.cells[a.at], where = ' (' + c.q + ', ' + c.r + ')'
  if (a.type === 'move') return 'Move to ' + host.tile(c) + where
  if (a.type === 'clearField') return 'Clear field' + where
  const enemy = g.units.find(v => v.at === a.at)!
  const hit = damage(g, u, enemy)
  const back = hit < enemy.hp && dist(g.cells[u.at], c) <= replyRange(g, enemy)
    ? damage(g, { ...enemy, hp: enemy.hp - hit }, u) : 0
  return 'Attack ' + troops[enemy.kind].name + where + ' · ' + Math.min(enemy.hp, hit) + ' damage · ' + back + ' back'
}
function control(key: string, label: string, title: string, disabled = false) {
  return '<button type="button" data-do="unitKey-' + key + '" title="' + title + '" aria-label="' + title +
    '"' + (disabled ? ' disabled' : '') + '>' + label + '</button>'
}

// All browsing state is local. Only an explicit last confirmation can send
// a tactical order. A replacement view or a pointer selection cancels it.
export class UnitNavigation {
  private browsing = false
  private tiles = false
  private onlyReady = false
  private index = -1
  private confirming = false
  constructor(private host: Host) {}
  reset() {
    this.browsing = this.tiles = this.onlyReady = false
    this.cancel()
  }
  pointer() {
    this.browsing = this.tiles = false
    this.cancel()
  }
  get active() { return this.index >= 0 }
  cancel() {
    this.index = -1
    this.confirming = false
  }
  private cycle(g: Game, p: number, selected: Unit | undefined, direction: number, ready = this.onlyReady) {
    const all = army(g,p)
    const eligible = ready ? new Set(readyUnits(g,p)) : undefined
    const start = selected?.p === p ? all.indexOf(selected) : direction > 0 ? -1 : 0
    for (let i = 1; i <= all.length; i++) {
      const unit = all[(start + i * direction + all.length) % all.length]
      if (!eligible || eligible.has(unit)) {
        this.host.select(unit.at)
        this.host.focus()
        return
      }
    }
    this.host.redraw()
    this.host.toast(all.length ? 'No ready units · R shows all units' : 'No units to select')
  }
  nextReady(g: Game, p: number, u?: Unit) {
    this.pointer()
    this.cycle(g,p,u,1,true)
  }
  handle(key: string, g: Game, p: number, u: Unit | undefined, turn: boolean) {
    if (key === 't' || (this.tiles && key === 'escape')) {
      this.browsing = true
      this.tiles = !this.tiles
      this.cancel()
      this.host.preview(-1)
      this.host.focus()
      this.host.toast(this.tiles ? 'Tiles · Arrows move · Enter selects · T returns to units' : 'Units · ← → browse · R filters')
      return true
    }
    if (this.tiles) return false
    const own = u?.p === p
    const direction = key === 'arrowleft' || key === 'arrowup' ? -1 : 1
    if (this.index >= 0 && own && turn) {
      const actions = choices(g,u)
      if (!actions[this.index]) { this.cancel(); this.host.preview(-1); return true }
      if (key === 'escape') {
        if (this.confirming) this.confirming = false
        else this.cancel()
      } else if (key === 'enter') {
        if (this.confirming) {
          const action = actions[this.index]
          this.cancel()
          this.host.preview(-1)
          this.host.play(action)
          return true
        }
        this.confirming = true
      } else if (key.startsWith('arrow')) {
        const type = actions[this.index].type
        this.confirming = false
        const jump = actions.some(v => v.type !== type) && (key === 'arrowup' || key === 'arrowdown')
        for (let step = 0; step < actions.length; step++) {
          this.index = (this.index + direction + actions.length) % actions.length
          if (!jump || actions[this.index].type !== type) break
        }
      } else return false
      this.host.preview(actions[this.index]?.at ?? -1)
      return true
    }
    if (key === 'escape' && this.browsing) {
      this.pointer()
      this.host.preview(-1)
      return true
    }
    if (key === 'r') {
      this.browsing = true
      this.onlyReady = !this.onlyReady
      if (!own || (this.onlyReady && !readyUnits(g,p).includes(u))) this.cycle(g,p,u,1)
      else this.host.redraw()
      return true
    }
    if (key === 'arrowleft' || key === 'arrowright') {
      this.browsing = true
      this.cycle(g,p,u,direction)
      return true
    }
    if (key === 'arrowup' || key === 'arrowdown') {
      this.host.toast('T switches to tile navigation')
      return true
    }
    if (!own || !turn) return key === 'enter'
    if (key === 'x') {
      this.browsing = true
      if (!u.used) this.host.play({type:'standDown', id:u.id, turn:g.turn, skip:u.skipTurn !== g.turn})
      return true
    }
    if (key === 'enter') {
      this.browsing = true
      const action = choices(g,u)[0]
      if (!action) this.host.toast(u.skipTurn === g.turn ? 'X to revisit this unit' : 'No actions left')
      else {
        this.index = 0
        this.host.preview(action.at)
      }
      return true
    }
    return false
  }
  card(g: Game, p: number, u: Unit) {
    if (!this.browsing && u.skipTurn !== g.turn) return ''
    const all = army(g,p), ready = readyUnits(g,p), actions = choices(g,u)
    const skipped = u.skipTurn === g.turn
    const action = actions[this.index]
    let status: string, buttons: string
    if (this.tiles) {
      status = 'Tile mode · Arrows move · Enter selects'
      buttons = control('t','T · Units','Return to units')
    } else if (action) {
      status = (this.confirming ? 'Confirm · ' : (this.index+1) + '/' + actions.length + ' · ') + describe(g,action,u,this.host)
      buttons = control('escape','Esc · Back','Back') + control('arrowleft','←','Previous target') +
        control('arrowright','→','Next target') + control('enter',this.confirming ? 'Enter · Confirm' : 'Enter · Review',this.confirming ? 'Confirm action' : 'Review action')
    } else {
      status = skipped ? 'Skipped · No automatic orders this turn' : summary(actions)
      const count = this.onlyReady ? 'Ready ' + ready.length + '/' + all.length : 'All ' + all.length + ' · ' + ready.length + ' ready'
      buttons = control('arrowleft','←','Previous unit') + control('arrowright','→','Next unit') +
        control('r','R · ' + count, this.onlyReady ? 'Show all units' : 'Show ready units only') +
        control('x',skipped ? 'X · Revisit' : 'X · Skip',skipped ? 'Allow orders again' : 'Skip this turn, including automatic orders',u.used) +
        control('enter','Enter · Actions','Browse actions',!actions.length)
    }
    return '<div class="unit-keys"><div role="status">' + status + (this.tiles ? '' : action ? (actions.some(v => v.type !== action.type) ? ' · ↑↓ type' : '') : ' · T tiles') + '</div><div>' + buttons + '</div></div>'
  }
}
