import { resources, studies, trainCost, troops, type Game, type Action, type Kind } from './rules.ts'
import { type CampaignOptions, existingCampaign, type Draft } from './campaignOrders.ts'
import type { CommandStep } from './commandPlan.ts'
import { icon } from './art.ts'

const text = (s: string) => s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
const sprite = (kind: Kind) => '<span class="keep-unit" data-crew-art="' + kind + '" aria-hidden="true"></span>'
const coin = (n: number) => '<span class="money">' + icon('coin') + n + '</span>'
const location = (g: Game, at: number) => {
  const c = g.cells[at]
  return c.city ? text(c.city.name) : (c.beacon ? 'Beacon ' : '') + '(' + c.q + ', ' + c.r + ')'
}
function directive(g: Game, p: number, a: Action) {
  switch (a.type) {
    case 'groupOrder': return 'Form Pinewatch with ' + a.order.members.length + (a.order.members.length === 1 ? ' unit' : ' units') + (a.dispatch ? ' and send now' : '')
    case 'division': return 'Link your cities to Pinewatch'
    case 'dispatchGroup': return 'Send the opening move now'
    case 'train': return 'Train ' + troops[a.kind].name + ' at ' + location(g,a.at)
    case 'enqueue': return a.order.type === 'train' ? 'Repeat ' + troops[a.order.kind].name + ' at ' +
      location(g,a.at) + ' · ' + trainCost(g,p,a.order.kind) + ' gold each' : ''
    case 'research': return 'Research ' + studies[a.tech][0]
    case 'build': {
      const resource = g.cells[a.at].resource
      const name = resource ? resources[resource][0] : 'Resource'
      return name + ' at ' + location(g,a.at) + (a.city === undefined ? '' : ' for ' + location(g,a.city))
    }
    case 'housing': return 'Build housing in ' + location(g,a.at)
    case 'upgrade': return 'Industry in ' + location(g,a.at) + ' · +1 gold per turn'
    default: throw new Error('Unknown campaign suggestion.')
  }
}
const check = (name: keyof CampaignOptions, checked: boolean, label: string) =>
  '<label class="cp-check"><input type="checkbox" data-campaign="' + name + '"' + (checked ? ' checked' : '') + '>' + label + '</label>'
const button = (id: string, label: string, color = 'compact') =>
  '<button type="button" data-do="' + id + '" class="btn ' + color + '">' + label + '</button>'

function stepList(g: Game, rows: CommandStep[], when: string) {
  if (!rows.length) return ''
  return '<details class="cp-steps"' + (when === 'Now' ? ' open' : '') + '><summary>' + when +
    ' · ' + rows.length + (rows.length === 1 ? ' unit' : ' units') + '</summary>' +
    rows.map(s => {
      const unit = g.units.find(u => u.id === s.id)!
      const move = s.move !== undefined ? ' → ' + location(g,s.move) :
        s.clearField !== undefined ? ' · Clear field ' + location(g,s.clearField) : ''
      const fight = s.attack === undefined ? '' : ' · Attack ' + location(g,s.attack)
      return '<div class="cp-step">' + sprite(unit.kind) + '<span><b>' + troops[unit.kind].name + ' #' + unit.id +
        move + fight + '</b><small>' + text(s.reason) + '</small></span></div>'
    }).join('') + (when === 'Now' ? '' :
      '<small>Orders update with new discoveries or changes you make before ending the turn.</small>') + '</details>'
}

export function campaignPanel(g: Game, p: number, o: CampaignOptions, draft: Draft, approved: boolean) {
  const active = existingCampaign(g,p), me = g.players[p]
  const team = active === 'division' ? me.groups?.[0] : undefined
  const fresh = !active && !draft.warning && !approved && draft.orders.some(s => s.action.type === 'groupOrder')
  const setup = draft.orders.find(q => q.action.type === 'groupOrder')?.action
  const leader = setup?.type === 'groupOrder' ? g.units.find(u => u.id === setup.order.members[0]) : undefined
  const picker = fresh ? '<div class="cp-row">' + (leader ? sprite(leader.kind) : '') + '<h3>Pinewatch division</h3></div>' : ''
  const cost = draft.orders.reduce((sum,s) => sum + s.cost,0)
  const instructions = 'Campaign lets units split up to claim towns and beacons. Choose Capture for one town or Control for one area.'
  const optionalJoin = 'Include new recruits from unlinked cities'
  const usesQueue = draft.orders.some(s => s.action.type === 'enqueue')
  const bill = draft.orders.map(({ action, cost }) =>
    '<li><span>' + directive(g,p,action) + '</span>' + (cost ? coin(cost) : '') + '</li>').join('')
  const managers = (team?.division ? button('group:division:' + team.id,'Division settings') : '') +
    (team ? button('group:view:' + team.id,'Review route') : '')
  const queues = (me.production ?? []).filter(q => q.repeat).map(q =>
    '<div class="cp-row"><span>' + location(g,q.at) + ' · ' + troops[q.repeat!].name +
    (q.paused ? ' · Paused' : '') + '</span>' + button('keep:queue:' + q.at,'Manage') + '</div>').join('')
  const suggestions = !approved && !draft.warning
  const options = suggestions ? (fresh ? check('reserves', o.reserves, optionalJoin) : '') +
    (fresh && g.round === 1 ? check('launch',o.launch,'Send the opening move now') : '') +
    check('cities',o.cities,'Suggest city orders each turn') : ''
  const note = draft.warning ?? (approved ? 'Plan approved. Ready units follow their orders at turn end.' :
    !draft.orders.length ? 'There are no new orders to approve. You can play by hand or end your turn.' : '')
  const approve = draft.orders.length && suggestions ? button('campaignApprove',
    (draft.now.length ? 'Approve & send' : active ? 'Approve' : 'Approve plan') + (cost ? ' · ' + cost + ' gold' : ''), 'gold cp-confirm') : ''
  const canFinish = active && g.round > 1 && approve
  const footer = canFinish
    ? '<small>Approve keeps your turn open. Skipped units stay put.</small>' +
      '<div class="cp-actions">' + approve + button('campaignFinish','Approve & end turn','green cp-confirm') + '</div>'
    : '<small>Your turn stays open. Ready units act at turn end unless you move or skip them.</small>' + approve
  const forecasts = stepList(g,draft.now,'Now') + stepList(g,draft.later,'Turn end forecast')
  return '<div class="keep cp-desk">' + (fresh ? '<div class="cp-columns"><div class="cp-column">' : '') + picker +
    (fresh ? '<p>' + instructions + '</p>' : '') +
    (!active && !fresh && !approved && !draft.warning ? '<p>No available units to form a division. Recruit first or return next turn.</p>' : '') +
    (active ? '<div class="cp-row"><h3>' + text(team?.division?.name ?? 'Standing orders') + '</h3>' + coin(me.gold) + '</div>' : '') +
    (active === 'support' ? '<small>Your missions stay in place. To switch one to Campaign, open Orders → View → Edit → Change objective.</small>' : '') +
    (options ? '<div class="cp-options">' + options + '</div>' : '') +
    (suggestions && !o.cities ? '<small>You handle city spending. Existing queues keep running. Turn suggestions on again under Orders → Review plan.</small>' : '') +
    (fresh ? forecasts + '</div><div class="cp-column">' : '') +
    (note ? '<p class="cp-note">' + text(note) + '</p>' : '') +
    (suggestions && bill ? '<div class="cp-ledger"><div class="cp-row"><h3>' + draft.orders.length +
        (draft.orders.length === 1 ? ' order' : ' orders') + '</h3><b>' + coin(me.gold) + ' → ' + coin(me.gold-cost) +
      '</b></div><ol>' + bill + '</ol>' + (usesQueue ?
        '<small>Repeat training spends gold each time you have room on a future turn. Stop it under Recruitment.</small>' : '') + '</div>' : '') +
    (fresh ? '</div></div>' : forecasts) +
    (approve ? '<div class="cp-footer">' + footer + '</div>' : '') +
    (managers ? '<div class="cp-tools">' + managers + '</div>' : '') +
    (queues ? '<details class="cp-steps"><summary>Recruitment · ' +
      (me.production ?? []).filter(q => q.repeat).length + '</summary>' + queues + '</details>' : '') +
    (!approve && suggestions && active ? button('campaignPreference','Save preference','gold') :
      !approve ? button('close','Back to map','gold') : '') + '</div>'
}
