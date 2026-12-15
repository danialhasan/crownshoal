import { colorFor } from './mapStyle.ts'
import type { Game, Doctrine } from './rules.ts'

export type Pigment = { color: string; shadow: string; doctrine: Doctrine }
export const styles = ['western','eastern','european'] as const
export const labels = { western:'Western', eastern:'Eastern', european:'European' } as const

// Every screen in a match sees the same public room code. Deal a shuffled
// set of three looks at a time, without drawing from the board's hidden seed.
// Both human and computer seats get a style. Overrides belong to the player
// record so a returning player and a newly connected viewer see the same art.
export function dealLooks(code: string) {
  let state = 2166136261
  for (const ch of code.toUpperCase()) state = Math.imul(state ^ ch.charCodeAt(0),16777619) >>> 0
  function draw(limit: number) {
    state = (state + 0x9e3779b9) | 0
    let a = Math.imul(state ^ (state >>> 16),0x21f0aaad)
    a = Math.imul(a ^ (a >>> 15),0x735a2d97)
    return ((a ^ (a >>> 15)) >>> 0) % limit
  }
  const order: Doctrine[] = []
  for (let i=0;i<64;i+=3) {
    const group = [...styles]
    while (group.length) order.push(group.splice(draw(group.length),1)[0])
  }
  return order
}

let deal = dealLooks(''), active = ''
export function matchLooks(code: string) {
  if (code !== active) { active=code; deal=dealLooks(code) }
}
export function look(g: Game, seat: number): Doctrine {
  const preferred=g.players[seat]?.doctrine
  return preferred && styles.includes(preferred) ? preferred : deal[seat] ?? 'western'
}
export function available(g: Game, seat: number) {
  const player=g.players[seat]
  return !!player && !player.bot && !player.out && !g.settings.sandbox?.watch && g.winner === null &&
    g.round <= 5 && g.active === seat
}
const tints = new WeakMap<object, Partial<Record<Doctrine, Pigment>>>()
export function playerTint(g: Game, seat: number): Pigment {
  const base=colorFor(g, seat)
  const style=look(g,seat)
  let palette=tints.get(base)
  if(!palette){palette={};tints.set(base,palette)}
  return palette[style] ??= { color:base.color, shadow:base.shadow, doctrine:style }
}
