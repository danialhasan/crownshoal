import type { Game, Cell } from './rules.ts'

// Blank geometry contains no game or player state and can also be reused across
// committed revisions. Verify coordinates before reuse, including imported maps.
const blankBoards = new Map<number, readonly Cell[]>()
export function blankBoard(g: Game): readonly Cell[] {
  const prior = blankBoards.get(g.radius)
  if (
    prior?.length === g.cells.length &&
    g.cells.every((c, i) => c.id === prior[i].id && c.q === prior[i].q && c.r === prior[i].r)
  )
    return prior
  const blank = g.cells.map(({ id, q, r }) =>
    Object.freeze({ id, q, r, terrain: 'sea' as const, owner: null }),
  )
  blankBoards.set(g.radius, Object.freeze(blank))
  return blank
}
