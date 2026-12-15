import { wing } from './unitRoles.ts'
import { dist, type Action, type Game, type Kind, type Unit } from './rules.ts'

export const chatterOptions = { quiet: 'Occasional', lively: 'Chatty', off: 'Off' }
export type Chatter = keyof typeof chatterOptions
export type Line = { id: number; line: string }
type Exchange = [string, string]
type Cue =
  'move' | 'water' | 'arrival' | 'attack' | 'recruit' | 'command' | 'group' | 'return' | 'care' | 'sample'
const calls: Record<Cue, Exchange[]> = {
  move: [
    ['Which way is north?', 'The way you just came.'],
    ['Mind the mud!', 'Too late.'],
    ['Last one buys supper.', 'You still owe me lunch!'],
    ['Nearly there?', 'Ask me after this hill.'],
  ],
  water: [
    ['Who packed the oars?', 'I thought you did.'],
    ['Salt in my boots again.', 'Better than crabs!'],
    ['Feel that breeze?', 'Race you to shore.'],
  ],
  arrival: [
    ['Roof over our heads!', 'Dibs on the dry bunk.'],
    ['Where do we hang the flag?', 'Somewhere tall.'],
    ['That was a long road.', 'I saved you a seat.'],
  ],
  attack: [
    ['Still with me?', 'Right beside you.'],
    ['That woke the gulls!', 'And the next island.'],
    ['All in one piece?', 'More or less!'],
  ],
  recruit: [
    ['Where do I sign?', 'Under the coffee stain.'],
    ['First day on watch.', 'You get the good boots.'],
    ['Reporting for duty!', 'Welcome aboard.'],
  ],
  command: [
    ['How does the flag look?', 'A little to the left.'],
    ['Roll call!', 'Here, captain!'],
    ['Who has the chart?', 'Try your other pocket.'],
  ],
  group: [
    ['Got the new orders?', 'Aye, lead on!'],
    ['Stay together, crew.', 'Even the gulls?'],
    ['Is everyone ready?', 'Just tying my boots!'],
  ],
  return: [
    ['Easy now, crew.', 'Quiet as low tide.'],
    ['Let them go first.', 'Aye, we can wait.'],
  ],
  care: [
    ['Feeling better?', 'Good as new!'],
    ['Soup is ready!', 'Save me a bowl.'],
  ],
  sample: [
    ['How do I sound?', 'Clear as a ship’s bell!'],
    ['Can you hear me?', 'Aye, loud and clear!'],
  ],
}
const travel: Record<Kind, Exchange> = {
  mage: ['The stars say this way.', 'It’s noon.'],
  titan: ['Make a little room!', 'How much is a little?'],
  drone: ['Can you see us?', 'Wave higher!'],
  awacs: ['The clouds look like islands.', 'Or very fluffy ships.'],
  engineer: ['How far to the next town?', 'Two roads and a bridge.'],
  recovery: ['Packed the spare wheel?', 'All four of them.'],
  jet: ['Just passing through!', 'You forgot your hat!'],
  destroyer: ['Found the coast!', 'Port or starboard?'],
  railgun: ['Stopping here.', 'Time for tea.'],
  skyguard: ['I see a kite!', 'That one’s ours.'],
  scout: ['Found a shortcut!', 'You said that last time.'],
  guard: ['My boots are squeaking.', 'We know.'],
  ranger: ['Hear those birds?', 'That was me.'],
  rider: ['My horse knows the way.', 'Better than the map?'],
  corsair: ['Smells like treasure.', 'That’s my lunch.'],
  tank: ['Bumpy road ahead!', 'Mind my tea!'],
  breaker: ['Can we take the bridge?', 'You go first.'],
  artillery: ['Another hill?', 'I’ll help you push.'],
  plane: ['Grand view up here!', 'Wave when you spot us.'],
  battleship: ['Whistle for the wind!', 'I only know one tune.'],
}

// This is a local response to a confirmed input. No game RNG, event log,
// other house, or unseen cell is consulted when choosing an exchange.
export function exchange(
  g: Game,
  p: number,
  visible: ReadonlySet<number>,
  painted: ReadonlySet<number>,
  action: Action | 'sample',
  sequence: number,
  selected = -1,
): Line[] {
  if (g.winner !== null || g.players[p]?.out || (action !== 'sample' && g.active !== p)) return []
  let cue: Cue
  let ids: readonly number[] | undefined
  let site = selected
  if (action === 'sample') cue = 'sample'
  else
    switch (action.type) {
      case 'move':
      case 'attack':
        cue = action.type
        ids = [action.id]
        break
      case 'train':
        cue = 'recruit'
        site = action.at
        break
      case 'recover':
        cue = 'care'
        site = action.at
        break
      case 'dispatch':
      case 'promote':
      case 'command':
        ids = [action.id]
        cue = 'command'
        break
      case 'dispatchGroup': {
        const group = g.players[p].groups?.find((m) => m.id === action.id)
        if (!group) return []
        ids = group.members
        cue = group.fire === 'return' ? 'return' : 'group'
        break
      }
      case 'groupOrder':
        ids = action.order.members
        cue = action.order.fire === 'return' ? 'return' : 'group'
        break
      case 'engagement':
        ids = action.members
        cue = action.policy === 'return' ? 'return' : 'command'
        break
      default:
        return []
    }
  const nearby = g.units.filter((u) => u.p === p && painted.has(u.id) && visible.has(u.at))
  const fromSite = (u: Unit) => (g.cells[site] ? dist(g.cells[site], g.cells[u.at]) : 0)
  const member = ids && new Set(ids)
  const speaker = member
    ? nearby.find((u) => member.has(u.id))
    : nearby
        .filter((u) => cue === 'sample' || fromSite(u) <= 2)
        .sort((a, b) => fromSite(a) - fromSite(b) || a.id - b.id)[0]
  if (!speaker) return []
  const here = g.cells[speaker.at]
  if (cue === 'move' && here.city) cue = 'arrival'
  else if (cue === 'move' && here.terrain === 'sea' && !wing(speaker.kind)) cue = 'water'
  const distance = (u: Unit) => dist(here, g.cells[u.at])
  const reply = nearby
    .filter((u) => u.id !== speaker.id && distance(u) <= 4)
    .sort((a, b) => distance(a) - distance(b) || a.id - b.id)[0]
  const index = sequence + speaker.id + g.round
  const lines =
    cue === 'move' && index % 3 !== 0 ? travel[speaker.kind] : calls[cue][index % calls[cue].length]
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
