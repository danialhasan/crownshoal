import { army, cities, troops, type Game } from './rules.ts'
import { logisticsEnabled, supplyNetwork, supplyPath, type SupplyNetwork } from './supply.ts'
import type { View } from './protocol.ts'
import './supply.css'

// Each projection is immutable for one revision. Never reuse a different
// player's coverage or a preview computed on a different chart.
const networks = new WeakMap<View, SupplyNetwork>()
export function eligibleSupply(r?: View): r is View & { game: Game } {
  return !!(r?.game?.settings.strongholds && !r.game.settings.sandbox?.watch &&
    r.game.winner === null && !r.game.players[r.you].out &&
    (r.game.settings.logistics || (r.solo && r.local && r.you === r.host && !r.game.settings.roster)))
}
export function playerSupply(r: View) {
  if (!eligibleSupply(r) || !logisticsEnabled(r.game)) return
  let net = networks.get(r)
  if (!net) {
    net = supplyNetwork(r.game, r.you)
    networks.set(r, net)
  }
  return net
}

const parcel = '<svg width="21" height="20" viewBox="0 0 21 20" aria-hidden="true" shape-rendering="crispEdges"><path fill="#070f29" d="M1 2h19v17H1z"/><path fill="#e98a33" d="M3 4h15v13H3z"/><path fill="#713d2e" d="M5 6h11v9H5z"/><path fill="#ffce66" d="M3 4h15v2H3zm0 11h15v2H3zM5 6h3v3H5zm3 3h5v3H8zm5 3h3v3h-3z"/><path fill="#ffeda4" d="M3 4h15v1H3zM3 6h1v9H3z"/></svg>'
const safe = (s: string) => s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
export const supplyGuide = `<div class="sl-guide">
  <div><b>4</b><span><strong>Cities</strong> supply four land steps in any direction. Connected <strong>forward bases</strong> extend it four steps and supplied Engineers extend it two.</span></div>
  <div><b>6</b><span><strong>Harbors</strong> carry supplies six steps over water. The last step can reach the far shore.</span></div>
  <div><b>+1</b><span><strong>Cut off?</strong> Rest restores just 1 HP. You can still move and act. Infirmaries and paid recovery still work.</span></div>
</div><p class="sl-foot">Routes avoid visible rivals and unexplored tiles. Crews reconnect automatically when a path opens.</p>`

export function supplyBadge(r: View, shown: boolean) {
  const net = playerSupply(r)
  if (!net) return ''
  const team = army(r.game!, r.you)
  const lost = team.reduce((n,u)=>n + Number(net.remaining[u.at] < 0),0)
  const label = lost ? lost + ' cut off' : 'Supply ' + team.length + '/' + team.length
  return `<button type="button" data-do="supply" class="sl-chip${lost ? ' sl-cut' : ''}${shown ? ' sl-on' : ''}" title="Supply lines · V toggles routes" aria-label="Supply lines, ${label}">${parcel}<span>${label}</span></button>`
}
export function supplyLine(r: View, at: number) {
  const net = playerSupply(r)
  if (!net) return ''
  const path = supplyPath(net, at, r.game)
  if (!path.length) return 'Cut off · Rest +1 HP'
  const town = r.game!.cells[net.source[at]]?.city
  const via = path.find(id => net.relays.has(id))
  return 'Supplied by ' + safe(town?.name ?? 'home') + (via !== undefined ? ' via ' +
    (r.game!.cells[via].work === 'harbor' ? 'harbor' : r.game!.cells[via].work === 'fob' ? 'forward base' : 'Engineer') : '')
}
export function supplyReport(r: View, at: number, shown: boolean) {
  const g = r.game!, p = r.you, net = playerSupply(r)!
  const team = army(g, p)
  const cut = new Set(r.supply?.broken)
  const lost = team.filter(u=>net.remaining[u.at] < 0)
    .sort((a,b) => Number(cut.has(b.id)) - Number(cut.has(a.id)) || a.hp - b.hp || a.id-b.id)
  const hubs = cities(g,p).filter(c=>net.source[c.id]===c.id).length
  const ports = [...net.relays].filter(id=>g.cells[id].work==='harbor').length
  const chosen = team.find(u=>u.at===at)
  const where = (u: typeof team[number]) => {
    const c = g.cells[u.at]
    return `<button class="sl-crew" type="button" data-do="supplyFind-${u.id}"><span>${troops[u.kind].name} #${u.id}
      <small>${cut.has(u.id)?'Route broken · ':''}${u.hp} HP · (${c.q}, ${c.r})</small></span><strong>Locate ›</strong></button>`
  }
  const connected = team.length - lost.length
  return `<div class="stack sl-report">
    <div class="sl-summary"><div>${parcel}<b>${connected}/${team.length} supplied</b></div>
      <div class="sl-meter"><span style="width:${team.length ? Math.floor(100 * connected / team.length) : 0}%"></span></div>
      <small>${hubs} ${hubs===1?'city':'cities'} · ${net.relays.size-ports} ${net.relays.size-ports===1?'base':'bases'} · ${ports} ${ports===1?'harbor':'harbors'} connected</small>
    </div>
    ${chosen ? '<div class="sl-focus"><b>'+troops[chosen.kind].name+' #'+chosen.id+'</b><span>'+supplyLine(r,at)+'</span></div>' : ''}
    <button class="btn gold" data-do="supplyMap" type="button">${shown?'Hide supply lines':'Show supply lines'}</button>
    <small class="sl-help">Select a crew on the map to trace its route. Press V to toggle the layer.</small>
    ${lost.length ? `<h3 class="sl-danger">${lost.length} cut off</h3><div class="sl-list">${lost.map(where).join('')}</div>` : ''}
    <details class="sl-rules"${lost.length ? '' : ' open'}><summary>How supply works</summary>${supplyGuide}</details>
    ${r.supplyOriginal ? '<button class="btn" data-do="supplyReturn" type="button">Return to original game</button>' : ''}
  </div>`
}
