import type { Cell, Game, Player } from './rules.ts'

// Clone the small tree of plain save or projection data, including shared
// settings, sparse arrays and optional fields. Never mutate the source.
export function copyDraft<T>(value: T, copies = new WeakMap<object, unknown>()): T {
  if (value === null || typeof value !== 'object') return value
  if (copies.has(value)) return copies.get(value) as T
  if (Array.isArray(value)) {
    const result = value.slice()
    copies.set(value, result)
    for (let i = 0; i < result.length; i++) {
      const child = result[i]
      if (child !== null && typeof child === 'object') result[i] = copyDraft(child, copies)
    }
    return result as T
  }
  if (Object.getPrototypeOf(value) !== Object.prototype &&
      Object.getPrototypeOf(value) !== null) {
    const result = structuredClone(value)
    copies.set(value, result)
    return result
  }
  const result = {} as T
  copies.set(value, result)
  for (const key of Object.keys(value)) {
    const entry = copyDraft((value as Record<string, unknown>)[key], copies)
    if (key === '__proto__') Object.defineProperty(result, key,
      { value: entry, enumerable: true, writable: true, configurable: true })
    else (result as Record<string, unknown>)[key] = entry
  }
  return result
}

// The required fields alone describe a blank tile on a projected board.
// Preserve every optional property on charted tiles, including false and 0.
function copyCell(c: Cell): Cell {
  if (c.city) return { ...c, city: { ...c.city } }
  if (c.terrain === 'sea' && c.owner === null && c.height === undefined && Object.keys(c).length === 5)
    return { id: c.id, q: c.q, r: c.r, terrain: 'sea', owner: null }
  return { ...c }
}

// Charts use tile numbers as keys. Keep the general clone for old saves
// with other shapes, including properties that look like prototype keys.
function copyChart(chart: NonNullable<Player['chart']>) {
  const result: typeof chart = {}
  for (const key of Object.keys(chart)) {
    const id = Number(key), c = chart[id]
    if (!Number.isSafeInteger(id) || String(id) !== key || !c || c.id !== id)
      return copyDraft(chart)
    result[id] = copyCell(c)
  }
  return result
}

// Game boards are dense. A cell contains only scalars and an optional
// flat city. A fresh board gets its own geometry-dependent indexes.
type State = Game | { game?: Game }
function gameOf(state: State) { return 'cells' in state ? state : state.game }
export function copyState<T extends State>(state: T): T {
  const game = gameOf(state)
  if (!game) return copyDraft(state)
  const copies = new WeakMap<object, unknown>()
  copies.set(game.cells, game.cells.map(copyCell))
  // Only older units can have a nested order. No shared writable records
  // escape a simulation, a private draft or a pending room transaction.
  copies.set(game.units, game.units.map(u => u.command ? copyDraft(u) : { ...u }))
  for (const p of game.players) if (p.chart) copies.set(p.chart, copyChart(p.chart))
  return copyDraft(state, copies)
}
