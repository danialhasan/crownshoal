import { icon } from './art.ts'
import type { Game } from './rules.ts'

function tool(action: string, image: string, label: string, hint: string, key = '', disabled = false) {
  return `<button type="button" class="square" data-do="${action}" aria-label="${hint}" ${key ? 'aria-keyshortcuts="' + key + '"' : ''} ${disabled ? 'disabled' : ''}>${icon(image)}<span>${label}</span><small aria-hidden="true">${hint}</small></button>`
}

const view = tool('display', 'group', 'View', 'View (L) · Map display, army counts and sound', 'L') +
  tool('plus', 'plus', 'In', 'Zoom in') +
  tool('center', 'center', 'Fit', 'Fit map · Stop following · WASD pans') +
  tool('minus', 'minus', 'Out', 'Zoom out') +
  tool('returnView', 'back', 'Return', 'Return to the view before reviewing orders')
const hq = tool('keep:hq', 'flag', 'HQ', 'HQ (H) · Headquarters for divisions and towns', 'H')

export function mapTools(game?: Game, seat = -1, drafting = false) {
  const me = game?.players[seat]
  if (!game?.settings.strongholds || game.settings.sandbox?.watch || !me || me.out || me.bot || game.winner !== null)
    return view
  const groups = !!me.groups?.length
  const unavailable = drafting ? 'Return to the live map to select units' : game.active !== seat ? 'Available on your turn' : ''
  const label = groups ? 'Orders' : 'Select'
  const hint = unavailable ? label + ' · ' + unavailable : groups
    ? 'Orders (G) · Review orders or select units'
    : 'Select units (G) · Tap units, drag a box or start a Campaign (C)'
  return hq + tool('group:start', 'groupBox', label, hint, unavailable ? '' : 'G', !!unavailable) + view
}
