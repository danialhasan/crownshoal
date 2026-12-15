import { type Game, trainCost, troops, type Unit } from './rules.ts'
import { type TaskGroup, coveredUnits, policies, type Policy } from './groupOrders.ts'
import type { Division } from './divisions.ts'

export const escaped = (s: string) =>
  s.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;').replaceAll("'", '&#39;')

export const groupName = (m: TaskGroup) => m.division ? escaped(m.division.name) : 'Group ' + m.id
export const modeLabel = { auto: 'Auto', review: 'Review', paused: 'Paused' }
export const ready = (g: Game, u: Unit) => !u.moved && !u.used && u.orderedTurn !== g.turn && u.skipTurn !== g.turn

export function availableUnits(g: Game, p: number) {
  const taken = coveredUnits(g, p)
  return g.units.filter(u => u.p === p && !taken.has(u.id) && !u.manual)
}

const check = (key: 'unit' | 'city', id: number, label: string, checked = false, locked = false) =>
  `<label class="dv-choice"><input type="checkbox" name="division-${key}" value="${id}"${checked ? ' checked' : ''}${locked ? ' disabled' : ''}><span>${label}</span></label>`

const choices = (legend: string, rows: string[], empty: string) =>
  rows.length
    ? `<fieldset class="dv-options"><legend>${legend}</legend>${rows.join('')}</fieldset>`
    : `<small>${empty}</small>`

export function recruits(g: Game, units: Unit[]) {
  return choices('Available units', units.map(u => {
    const c = g.cells[u.at]
    const position = c.city ? escaped(c.city.name) : '(' + c.q + ', ' + c.r + ')'
    return check('unit', u.id, `${troops[u.kind].name} #${u.id}<small>${position} · ${ready(g, u) ? 'Ready' : 'Next turn'}</small>`)
  }), 'No eligible units are available.')
}

// A link routes future recruits. It never creates a production order.
function trainingStatus(g: Game, p: number, at: number) {
  const q = g.players[p].production?.find(order => order.at === at)
  const queued = q?.items.filter(item => item.type === 'train').length ?? 0
  return [
    q?.paused ? 'Production paused' : '',
    queued ? queued + (queued === 1 ? ' recruit queued' : ' recruits queued') : '',
    q?.repeat ? 'Repeat ' + troops[q.repeat].name + ' · ' + trainCost(g, p, q.repeat) + ' gold each' : '',
    !queued && !q?.repeat ? 'No recruitment queued' : '',
    q?.problem && !q.paused ? escaped(q.problem) : '',
  ].filter(Boolean).join(' · ')
}

export function linkedCities(g: Game, p: number, m: TaskGroup) {
  const cities = (m.division?.cities ?? []).map(at => {
    const c = g.cells[at]
    if (!c?.city || c.owner !== p) return ''
    const name = escaped(c.city.name)
    return `<div class="dv-city"><small><b>${name}</b><br>${trainingStatus(g, p, at)}</small>
      <button type="button" class="btn compact" data-do="keep:units:${at}" aria-label="Open recruitment in ${name}">Recruit…</button></div>`
  }).filter(Boolean)
  return cities.length > 1 ? `<details><summary>Recruitment · ${cities.length} cities</summary>${cities.join('')}</details>` : cities.join('')
}

function engagementSettings(g: Game, p: number, m: TaskGroup) {
  const ids = new Set(m.members)
  const count = g.units.filter(u => u.p === p && ids.has(u.id)).length
  const option = (value: Policy | 'personal', hint: string) =>
    `<label class="dv-choice"><input type="radio" name="division-roe" value="${value}"${(m.division?.roe ?? 'personal') === value ? ' checked' : ''}><span>${value === 'personal' ? 'Keep personal limits' : policies[value]}<small>${hint}</small></span></label>`
  return `<fieldset class="dv-options"><legend>Division ROE · ${count} ${count === 1 ? 'unit' : 'units'}</legend>
    ${option('personal', 'Use the mission rule (' + policies[m.fire] + ') and respect individual Return only orders.')}
    ${option('free', 'Take safe attacks along the way.')}
    ${option('objective', 'Only start fights within ' + m.radius + ' tiles of the target.')}
    ${option('return', 'Counter when attacked. Never strike first.')}
  </fieldset>
  <small>A division rule overrides personal limits for everyone, including future recruits. Personal rules resume on release. Saving sends no units.</small>`
}

export function divisionSettings(g: Game, p: number, m: TaskGroup, allowROE = false) {
  const current = m.division
  const linked = new Map<number, string>()
  for (const other of g.players[p].groups ?? []) {
    if (other.id === m.id || !other.division) continue
    for (const at of other.division.cities) linked.set(at, groupName(other))
  }
  const cities = g.cells.filter(c => c.owner === p && c.city).map(c => {
    const other = linked.get(c.id)
    return check('city', c.id, escaped(c.city!.name) + '<small>' + (other ? 'Linked to ' + other : trainingStatus(g, p, c.id)) + '</small>',
      current?.cities.includes(c.id), !!other)
  })
  const mode = (value: Division['mode'], label: string, hint: string) =>
    `<label class="dv-choice"><input type="radio" name="division-mode" value="${value}"${(current?.mode ?? 'auto') === value ? ' checked' : ''}><span>${label}<small>${hint}</small></span></label>`
  return `<label class="dv-name" for="division-name">Division name
      <input id="division-name" type="text" autocomplete="off" maxlength="24" required value="${escaped(current?.name ?? 'Division ' + m.id)}">
    </label>
    ${allowROE ? engagementSettings(g, p, m) : ''}
    <fieldset class="dv-options"><legend>Orders</legend>
      ${mode('auto', 'Auto', 'Send ready units at turn end.')}
      ${mode('review', 'Review', 'Choose Send now or end your turn to skip.')}
      ${mode('paused', 'Pause', 'Stop orders until you change mode. Recruiting continues.')}
    </fieldset>
    <small>You can still give individual orders in any mode.</small>
    <h3 class="keep-section">Recruitment</h3>
    <small>Each city can send new recruits to one division until unlinked or lost. Linking is free and leaves production unchanged. Set training in the city’s Units tab.</small>
    ${m.job === 'campaign' ?
      '<label class="dv-choice"><input id="campaign-reserves" type="checkbox"' + (current?.reserves ? ' checked' : '') +
      '><span>Include unlinked cities<small>Accept their next recruits while this campaign is active. Existing units stay put.</small></span></label>' : ''}
    ${choices('Link cities', cities, 'You have no cities to link.')}`
}
