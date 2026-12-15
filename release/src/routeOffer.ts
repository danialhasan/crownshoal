import {on,type Game,type Unit} from './rules.ts'
import {groupFor} from './groupOrders.ts'
import {canLand} from './travelPlan.ts'
// The normal selection, project, attack and assignment paths have priority.
// Unknown tiles carry placeholder terrain. Use only information on the player's chart.
export function canOffer(g:Game,u:Unit,p:number,at:number) {
  const tile=g.cells[at]
  if(!tile || u.at===at || !g.settings.strongholds || u.p!==p || g.active!==p ||
    g.winner!==null || g.players[p].out || g.players[p].bot || u.used || u.moved ||
    u.skipTurn===g.turn || u.orderedTurn===g.turn || groupFor(g,p,u.id) ||
    tile.city || tile.beacon || tile.chest || tile.resource || tile.work || tile.district ||
    tile.quarter || tile.field!==undefined || on(g,at)) return false
  return !g.players[p].seen.includes(at) || canLand(u.kind,tile)
}
