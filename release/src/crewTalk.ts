import { hull, wing } from './unitRoles.ts'
import { dist, maxHp, type Action, type Game, type Unit } from './rules.ts'
import type { Task } from './groupOrders.ts'

export const chatterOptions = { quiet: 'Occasional', lively: 'Chatty', off: 'Off' }
export type Chatter = keyof typeof chatterOptions
export type Line = { id: number; line: string }
type Exchange = [string, string]

function underway(g: Game, u: Unit, index: number): Exchange {
  const here = g.cells[u.at]
  if (wing(u.kind)) return ['In the air.', 'How’s the view?']
  if (here.city) return here.owner === u.p
    ? ['In town.', 'Save me a seat.']
    : ['At the city gates.', 'Keep watch.']
  if (here.beacon) return ['At the beacon.', 'Keep it in sight.']
  if (here.terrain === 'sea') return index % 2
    ? ['Making way!', 'Mind the wake.']
    : ['Out on the water.', 'Steady as she goes.']
  if (here.terrain === 'wood') return ['Among the trees.', 'Mind the branches.']
  if (here.terrain === 'hill') return ['Made the climb.', 'Enjoy the view.']
  if (u.kind === 'scout') return ['Scouting ahead.', 'Keep us posted.']
  if (u.kind === 'rider') return ['Whoa, easy there.', 'Give that horse a rest.']
  return index % 2 ? ['In position.', 'Copy that.'] : ['On the grass.', 'Keep a lookout.']
}

// Describe this crew's condition, even when the latest attack was not
// what caused its injuries. No inference about the fate of another unit.
function afterAttack(g: Game, u: Unit, previous?: Game): Exchange {
  const hp = u.hp + ' HP.'
  if (u.hp === maxHp(g, u)) return ['No damage here.', 'Good to hear.']
  const before = previous?.turn === g.turn && previous.units.find(v => v.id === u.id && v.p === u.p)
  if (before && before.hp === u.hp) return ['No new damage.', 'Good to hear.']
  if (wing(u.kind)) return ['Still flying. ' + hp, 'Keep her steady.']
  if (hull(u.kind) || g.cells[u.at].terrain === 'sea') return ['Still afloat. ' + hp, 'Check the hull.']
  return [u.hp * 2 <= maxHp(g, u) ? 'Down to ' + hp : 'Still standing. ' + hp, 'Take it easy.']
}

function orders(g: Game, u: Unit, task: Task, sent: boolean, previous?: Game): Exchange {
  if (!sent) return task.job === 'move' ? ['Route marked.', 'Copy that.'] : ['Orders noted.', 'Standing by.']
  // A saved route or a fire policy alone says nothing about movement.
  // Check the current unit's own report, never the planned steps.
  const me = g.players[u.p]
  const group = me.groups?.find(m => m.members.includes(u.id))
  const report = group && u.orderedTurn === g.turn ? me.reports?.find(r =>
    r.leader === -group.id && r.unit === u.id && r.round === g.round &&
    (r.finish ?? r.move ?? r.from) === u.at) : undefined
  if (report?.attack !== undefined) return afterAttack(g, u, previous)
  if (task.job === 'move' && u.at === task.targets[0]) return ['At our stop.', 'Copy that.']
  if (report?.move !== undefined) {
    if (task.job === 'move') return ['On course.', 'Keep us posted.']
    return underway(g, u, g.round)
  }
  if (report?.clearField !== undefined) return ['Field cleared.', 'Much obliged.']
  if (report) return ['Holding here.', 'Copy that.']
  return task.job === 'move' ? ['Route received.', 'Copy that.'] : ['Orders received.', 'Understood.']
}

// Only a visible, painted crew from the player's own seat can speak.
// A reply can come from a bystander, so it never claims to share an order.
export function exchange(
  g: Game,
  p: number,
  visible: ReadonlySet<number>,
  painted: ReadonlySet<number>,
  action: Action | 'sample',
  sequence: number,
  selected = -1,
  previous?: Game,
): Line[] {
  if (g.winner !== null || g.players[p]?.out || (action !== 'sample' && g.active !== p)) return []
  const nearby = g.units.filter(u => u.p === p && painted.has(u.id) && visible.has(u.at))
  const closest = (units: Unit[], at: number) => {
    const distance = (u: Unit) => g.cells[at] ? dist(g.cells[at], g.cells[u.at]) : 0
    return units.sort((a, b) => distance(a) - distance(b) || a.id - b.id)[0]
  }
  let speaker: Unit | undefined
  let lines: Exchange
  if (action === 'sample') {
    speaker = closest(nearby, selected)
    lines = sequence % 2 ? ['How do I sound?', 'Clear as a ship’s bell!'] : ['Can you hear me?', 'Aye, loud and clear!']
  } else switch (action.type) {
    case 'move':
    case 'attack':
      speaker = nearby.find(u => u.id === action.id)
      if (!speaker) return []
      lines = action.type === 'attack' ? afterAttack(g, speaker, previous) : underway(g, speaker, sequence + g.round + speaker.id)
      break
    case 'train':
      speaker = nearby.find(u => u.id === g.nextId - 1 && u.kind === action.kind)
      lines = ['Reporting for duty!', 'Welcome to the crew.']
      break
    case 'recover':
      speaker = closest(nearby.filter(u => u.recoveredRound === g.round &&
        (action.patient === undefined || u.id === action.patient) && dist(g.cells[action.at], g.cells[u.at]) <= 1), action.at)
      if (!speaker) return []
      lines = speaker.hp === maxHp(g, speaker)
        ? ['Back to full strength!', 'Good to hear.']
        : ['Up to ' + speaker.hp + ' HP.', 'Take it easy.']
      break
    case 'dispatchGroup':
    case 'groupOrder': {
      const task = action.type === 'groupOrder' ? action.order : g.players[p].groups?.find(m => m.id === action.id)
      if (!task) return []
      const members = new Set(task.members)
      const shown = nearby.filter(u => members.has(u.id))
      speaker = shown.find(u => u.orderedTurn === g.turn) ?? shown[0]
      if (!speaker) return []
      lines = orders(g, speaker, task, action.type === 'dispatchGroup' || !!action.dispatch, previous)
      break
    }
    case 'engagement':
      speaker = nearby.find(u => action.members.includes(u.id))
      lines = action.policy === 'return' ? ['Return fire only.', 'Understood.']
        : action.policy === 'auto' ? ['Auto-engage set.', 'Understood.'] : ['Normal orders.', 'Understood.']
      break
    default:
      return []
  }
  if (!speaker) return []
  const here = g.cells[speaker.at]
  const reply = closest(nearby.filter(u => u !== speaker && dist(here, g.cells[u.at]) <= 4), speaker.at)
  const pair = [{ id: speaker.id, line: lines[0] }]
  if (reply) pair.push({ id: reply.id, line: lines[1] })
  return pair
}

// Coordinates are in canvas CSS pixels. Measure the HUD once when a line starts,
// then move the line with its unit without forcing layout on each frame.
export type BubbleBlocker = Pick<DOMRect, 'left' | 'right' | 'top' | 'bottom'>
export function placeLine(
  x: number,
  y: number,
  gap: number,
  width: number,
  w: number,
  h: number,
  hud: BubbleBlocker[],
) {
  const leftMin = Math.max(7, x - width + 13),
    leftMax = Math.min(w - width - 7, x - 13)
  if (leftMin > leftMax || y < 0 || y > h) return
  for (const below of [false, true]) {
    const top = below ? y + gap : y - gap - 34
    if (top < 6 || top + 39 > h) continue
    let left = leftMin,
      right = leftMax
    for (const r of hud) {
      if (r.top >= top + 40 || r.bottom <= top - 6) continue
      if (r.right <= x) left = Math.max(left, r.right + 6)
      else if (r.left >= x) right = Math.min(right, r.left - width - 6)
      else {
        left = Infinity
        break
      }
    }
    if (left <= right) return { left: Math.round(Math.max(left, Math.min(right, x - width / 2))), top, below }
  }
}
