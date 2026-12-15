import { takesLand, skipsSites } from './unitRoles.ts'
import type { View } from './protocol.ts'
import {
  army, capacity, cities, dist, landmarks, moves, on, roundLights, score, targets,
  trainCost, type Cell, type Game, type Unit,
} from './rules.ts'
import { occupiedTown, occupying, waitingOutSiege } from './siege.ts'
import { readyUnits } from './unitNavigation.ts'

export type TipsPreference = 'opening' | 'always' | 'off'
export function showTips(g: Game, p: number, preference: TipsPreference) {
  return g.winner === null && !g.players[p].out && !g.players[p].bot && !g.settings.sandbox?.watch &&
    !g.settings.trainingGround && !g.settings.trial &&
    (preference === 'always' || preference === 'opening' && g.round <= 3)
}

// Keep the score and the rule together, even after the player's first move.
export function objective(g: Game, p: number) {
  const { mode, sandbox } = g.settings
  if (mode === 'beacon') {
    const target = sandbox?.lights ?? 8
    return { icon: 'beacon', count: g.players[p].light + '/' + target + ' light',
      rule: roundLights(g.settings) ? 'Most light wins' : 'First to ' + target + ' wins',
      opening: 'Move onto beacons for light.' }
  }
  if (mode === 'conquest') {
    const n = cities(g,p).filter(c => c.city!.capital !== null).length
    return { icon: 'castle', count: n + '/' + g.players.length + ' capitals', rule: 'Take them all',
      opening: 'Claim towns to grow your army.' }
  }
  return { icon: 'star', count: score(g,p) + ' pts', rule: 'Lead at round ' + (sandbox?.rounds ?? 20),
    opening: 'Claim towns to score points.' }
}

type Tip = {
  text: string
  focus?: number
  campaign?: true
  preview?: number
  label?: string
  highlight?: 'move' | 'end' | 'train' | 'reviewOrders'
}

// Read only the active player's projected map. In particular, do not steer
// toward remembered owners, unidentified contacts or terrain behind fog.
function suggestion(r: View, unit: Unit, walk: Map<number, number>): Tip {
  const g = r.game!, p = r.you
  const visible = new Set(r.visible)
  const canClaim = takesLand(unit.kind)
  const { lights, towns } = landmarks(g)
  const vacant = (c: Cell) => !on(g,c.id) && !r.contacts?.includes(c.id) && c.field === undefined
  const beacons = lights.filter(c => c.owner !== p && vacant(c))
  const open = canClaim ? towns.filter(c => visible.has(c.id) && c.owner === null && vacant(c)) : []
  const goals = g.settings.mode === 'beacon' && !skipsSites(unit.kind) && beacons.length ? beacons : open
  const here = g.cells[unit.at]
  const target = goals.reduce<Cell | undefined>((best,c) =>
    !best || dist(c,here) < dist(best,here) ? c : best, undefined)
  const options = [...walk.keys()].map(id => g.cells[id]).filter(c =>
    (visible.has(c.id) || c.beacon) && c.field === undefined && !r.contacts?.includes(c.id) &&
    (!c.city || c.owner === p || canClaim && c.owner === null))
  // A suggested step is optional. The player can always pick a different dot.
  const progress = target && options.filter(c => dist(c,target) < dist(here,target))
    .sort((a,b) => dist(a,target) - dist(b,target) || dist(b,here) - dist(a,here))[0]
  const step = progress ?? options.filter(c => c.owner !== p).sort((a,b) => dist(b,here) - dist(a,here))[0]
  if (!step) return { text: 'Tap a blue dot to preview a move.' }
  const text = progress
    ? target!.beacon ? 'Tap a blue dot toward a beacon.' : 'Tap a blue dot toward a town.'
    : 'Tap a blue dot to explore.'
  return { text, preview: step.id, label: 'Preview' }
}

export function nextTip(r: View, selected: number, destination: number, quickAttack: boolean, orders: number): Tip {
  const g = r.game!, p = r.you, c = g.cells[selected], u = on(g,selected)
  if (g.active !== p) return { text: r.solo || r.local
    ? 'Wait for your turn. ' + objective(g,p).opening
    : orders ? 'Review your plan when your turn starts.' : 'While you wait, try moves with Plan ahead.' }
  const own = u?.p === p ? u : undefined
  if (own && destination >= 0 && moves(g,own).has(destination))
    return { text: 'Choose Move to confirm or Cancel to go back.', highlight: 'move' }
  if (orders) return { text: 'Review your planned orders.', highlight: 'reviewOrders' }
  if (own) {
    const walk = moves(g,own)
    if (walk.size) return suggestion(r,own,walk)
    if (targets(g,own).length)
      return { text: quickAttack ? 'Red attacks immediately. You can also end your turn.' : 'Tap red to preview combat, or end your turn.' }
  }
  const danger = occupiedTown(g,p)
  if (danger && waitingOutSiege(g, p))
    return { text: 'No crews left. End turn to wait for a town to clear.', highlight: 'end' }
  if (danger && danger.id !== selected) return { text: 'A rival is taking your city.', focus: danger.id, label: 'Find city' }
  // Match the shortcut to the player's standing orders. A selected piece,
  // a pending move and an occupied town keep their more urgent controls.
  const group = g.players[p].groups
  if (!c && group?.some(m => m.division?.mode === 'auto')) {
    const done = g.players[p].campaignTurn === g.turn
    return done ? { text: 'Plan approved. End turn when ready.', highlight: 'end' } :
      { text: 'Your division acts at turn end.', campaign: true, label: 'Review plan' }
  }
  const ready = readyUnits(g,p).find(v => v !== own)
  const holding = own && occupying(c,own)
  const lit = own && c.beacon && c.owner === p
  const result = holding ? c.city!.wall ? 'Hold here to break the wall.' : 'Stay to claim it next turn.'
    : lit ? 'This beacon earns 1 light per turn.' : ''
  if (ready) return {
    text: result || (own?.moved ? 'Another unit is ready.' : objective(g,p).opening),
    focus: ready.at, label: ready.kind === 'scout' ? 'Select Scout' : 'Select unit',
  }
  if (result) return { text: holding
    ? c.city!.wall ? 'End turn here to break the wall.' : 'End turn here to claim the town next turn.'
    : 'Choose End turn to earn light from this beacon.', highlight: 'end' }
  const canRecruit = (tile: Cell) => tile.city && tile.owner === p && !tile.city.securing &&
    !tile.city.trained && !on(g,tile.id)
  const free = army(g,p).length < capacity(g,p) && g.players[p].gold >= trainCost(g,p,'scout')
  if (free && c && canRecruit(c))
    return { text: 'Choose Train for a unit or End turn to save gold.', highlight: 'train' }
  const town = free && cities(g,p).find(canRecruit)
  if (town) return { text: 'Train a unit or choose End turn.', focus: town.id, label: 'Find city', highlight: 'end' }
  return { text: 'Choose End turn to let the others play.', highlight: 'end' }
}
