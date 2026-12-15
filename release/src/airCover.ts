import { eyes } from './unitRoles.ts'
import { canSee, dist, has, stride, troops, type Game, type Unit } from './rules.ts'

export const ownSight = (g:Game, u:Unit) => eyes(u,stride(g,u)) + Number(has(g,u.p,'trails'))
export function spottedBy(g:Game, u:Unit, v:Unit) {
  const c = g.cells[v.at]
  if (dist(g.cells[u.at],c) <= ownSight(g,u)) return 'In sight'
  if (!canSee(g,u.p,c)) return 'Outside sight'
  const friend = g.units.find(f=>f.p===u.p && dist(g.cells[f.at],c)<=ownSight(g,f))
  return 'BVR · Seen by ' + (friend ? troops[friend.kind].name : 'your side')
}

