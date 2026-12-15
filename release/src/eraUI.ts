import { directions, eraGate, eraTitles, lastRound, qualifies, renewalRounds, type Direction, type EraPlan } from './eraPlan.ts'
import type { Game, Settings } from './rules.ts'
import './eraUI.css'

const build = ['Seed banks', 'Trade fairs', 'Machine works', 'Public hospitals', 'Orbital gardens', 'Tide colonies']
const explore = ['Trail markers', 'Expeditions', 'Rail depots', 'Aerial surveys', 'Orbital foundries', 'Fold gates']
const building = [
  'Add 1 resident to a small town once.',
  'Earn 2 gold each round you hold two secure towns.',
  'Add a factory to one secure town.',
  'Heal your most injured crew by up to 3 HP each round.',
  'Add up to 2 residents to a town with fewer than 5.',
  'Found one town on a clear coast you can see.',
]
const exploring = [
  'One ready Scout gains 1 move and 1 sight each round.',
  'Train a free Scout if you have a free town and a crew slot.',
  'Up to two ready land crews near town gain 2 moves each round.',
  'A distant crew gains up to 2 sight each round.',
  'Replace one lost crew for free if a town can train it.',
  'Ready land crews gain 2 moves each round.',
]
const waiting = {
  loss: 'No eligible crew lost yet.',
  study: 'You need the required study first.',
  slots: 'Your army was full. Free a crew slot.',
  town: 'You need a secure town.',
  factory: 'You need a town with a factory.',
  training: 'Training used the slot. Leave a town empty with no training queued.',
  occupied: 'A crew blocked training. Leave a town empty.',
  berth: 'Leave a harbor open for the ship.',
}
export function planHint(s: Settings, pref: Direction) {
  if (pref === 'A') return 'Adapt picks projects for you. Change your plan in Research.'
  const i = s.era === 'ready' ? 3 : 0
  return 'First project · ' + (pref === 'B' ? building : exploring)[i]
}

function upcoming(g: Game, p: number, k: number) {
  const name = eraTitles[k], known = g.players[p].tech.length
  // Seats that still have a turn this round do not have to wait a full round.
  const nextTurn = g.round + Number(g.active >= p)
  const gate = eraGate(g.settings, k)
  if (qualifies(g.settings, k, known, nextTurn)) return name + ' starts next turn'
  const remaining = gate.studies - known
  if (remaining <= 0) return name + ' starts in round ' + gate.earliest
  if (nextTurn >= gate.earliest) return name + ' · ' + remaining + (remaining === 1 ? ' more study' : ' more studies') + ' or round ' + gate.automatic
  return name + ' from round ' + gate.earliest + ' · ' + remaining + (remaining === 1 ? ' more study' : ' more studies')
}

function movementResult(plan: EraPlan, start: number, ended: boolean) {
  const ready = plan.moveReady?.[start]
  if (!ready) return ended ? 'No eligible crew' : ''
  return 'Extra move available in round ' + ready + (ended ? ' · Unused' : '')
}

export function movementProject(index: number) {
  return explore[index]
}

function renewals(plan: EraPlan, round: number) {
  const benefit = plan.choices[5] === 'B' ? 'A town within 2 residents of its next level grows.'
    : plan.choices[5] === 'E' ? 'Up to two ready land crews can move 1 extra tile.'
    : 'Your last project can help a town grow or crews move farther.'
  const rows = renewalRounds.map(start => {
    const delivery = plan.delivered.find(row => row[3] === start)
    const result = delivery ? (delivery[1] === 'level' ? 'Town grew' : delivery[2] + (delivery[2] === 1 ? ' crew moved farther' : ' crews moved farther')) + ' in round ' + delivery[0]
      : plan.choices[5] === 'E' && round >= start ? movementResult(plan, start, round > start + 2) || 'Active'
      : round > start + 2 ? 'Unused' : round >= start ? 'Active' : 'Upcoming'
    return '<small>Rounds ' + start + '–' + (start + 2) + ' · ' + result + '</small>'
  })
  return '<div class="era-renewals"><b>New Shores renewals</b><small>' + benefit + ' Once per window.</small>' + rows.join('') + '</div>'
}

export function eraProjects(g: Game, p: number, canEdit: boolean) {
  const me = g.players[p], plan = me.eraPlan
  if (!plan) return ''
  const current = plan.next - 1, more = plan.next < eraTitles.length, over = g.winner !== null || me.out
  const min = g.settings.era === 'ready' ? 3 : 0
  const row = (k: number) => {
    const start = plan.earned[k]
    if (!start) {
      const gate = eraGate(g.settings, k)
      const when = 'Round ' + gate.earliest + ' with ' + gate.studies + (gate.studies === 1 ? ' study' : ' studies') + ', or round ' + gate.automatic + ' automatically.'
      return '<div class="era-row"><b>' + eraTitles[k] + '</b><small>' + when +
        '</small><small><strong>Build · ' + build[k] + '</strong> ' + building[k] +
        '</small><small><strong>Explore · ' + explore[k] + '</strong> ' + exploring[k] + '</small></div>'
    }
    const b = plan.choices[k] === 'B', end = lastRound(plan, k)
    const ended = g.round > end || over
    const blocked = !ended && plan.waiting?.index === k
      ? (k === 1 ? 'Free Scout' : 'Free replacement') + ' · ' + waiting[plan.waiting.reason] +
        (g.round < end ? ' Tries again next turn.' : ' Last chance passed.')
      : ''
    const heading = eraTitles[k] + ' · ' + (b ? build : explore)[k]
    const when = ended ? 'Finished · Rounds ' + start + '–' + Math.min(end, g.round) : 'Rounds ' + start + '–' + end
    const travel = !b && (k === 2 || k === 5)
    const report = travel
      ? plan.first[k] ? 'Moved farther in round ' + plan.first[k] : movementResult(plan, start, ended)
      : plan.first[k] ? 'First benefit in round ' + plan.first[k] : ended ? 'Unused' : ''
    const result = report ? ' · ' + report : ''
    return '<div class="era-row"><b>' + heading + '</b><small>' + when + result + '</small>' +
      (!ended || k !== current ? '<small>' + (blocked || (b ? building : exploring)[k]) + '</small>' : '') + '</div>'
  }
  const controls = more && !over ? '<small>Choose future projects. Adapt picks for you. Your current project stays.</small>' +
    '<div class="era-choices">' + (Object.keys(directions) as Direction[]).map(v =>
      '<button type="button" class="btn compact" data-do="eraPref-' + v + '" aria-pressed="' + (v === plan.pref) + '"' +
      (!canEdit || v === plan.pref ? ' disabled' : '') + '>' + (v === plan.pref ? '✓ ' : '') + directions[v] + '</button>'
    ).join('') + '</div>' + (canEdit ? '' : '<small>Change your plan on your turn, outside a preview.</small>') : ''
  const summary = more && !over ? directions[plan.pref] + ' · ' + upcoming(g, p, plan.next) : 'Project history'
  const windows = g.settings.mode === 'conquest' ? renewals(plan, g.round) : ''
  return '<section class="era-panel" data-era-panel>' +
    (current >= min ? row(current) : '<b>Your first project starts on your turn.</b>') +
    (more ? '' : windows) + '<details id="eraPath"><summary>' + summary + '</summary>' + controls +
    '<small>Projects start at the beginning of your turn. They cost no gold.</small>' +
    eraTitles.map((_, k) => k >= min && k !== current && (!over || plan.earned[k]) ? row(k) : '').join('') +
    (more && !over ? windows : '') + '</details></section>'
}
