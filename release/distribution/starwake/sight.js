// Sight is independent of saved state. The engine registers its roster once
// after assembly, so the chart and AI use the same radii without an import cycle.
export const survey = {
  name:'Sunlens', era:2, move:13, range:2, hp:5, power:1, cost:10, air:true,
  sight:20, identify:16,
  description:'Identifies rivals within 16 tiles and spots anonymous contacts out to 20.'
}

let roster = {survey}
export function registerSight(types) {
  roster = types
}

// Group once by observer, never by target. Entries refer to live positions,
// so a moving scout immediately changes coverage. No map-sized array per house.
const observers = new WeakMap()
export function invalidateSight(s) {
  observers.delete(s)
}
function sources(s,team) {
  let groups = observers.get(s)
  if (!groups || groups.units!==s.units || groups.towers!==s.towers ||
      groups.unitCount!==s.units.length || groups.towerCount!==s.towers.length) {
    groups = {units:s.units,towers:s.towers,unitCount:s.units.length,towerCount:s.towers.length,
      byTeam:new Map()}
    for (const list of [s.units,s.towers]) for (const item of list) {
      if (item.team<0) continue
      let group = groups.byTeam.get(item.team)
      if (!group) groups.byTeam.set(item.team,group=[])
      group.push(item)
    }
    observers.set(s,groups)
  }
  return groups.byTeam.get(team)
}

function gap(width,p,q) {
  const dx = Math.abs(p.x-q.x)
  return Math.max(Math.min(dx,width-dx), Math.abs(p.y-q.y))
}

// 0 hides the unit. 1 exposes only the occupied tile. 2 permits the full
// unit card and targeted actions. Knowledge of terrain alone grants no ID.
export function contact(s,u,viewerTeam=0) {
  if (!u || u.x<0 || u.x>=s.width || u.y<0 || u.y>=s.height) return 0
  if (u.team===viewerTeam) return 2
  if (viewerTeam===0) {
    if (s.fog[u.y*s.width+u.x]!==2) return 0
    if (s.flare && gap(s.width,s.flare,u)<=6) return 2
  }
  const group = sources(s,viewerTeam)
  if (!group) return 0
  let result = 0
  for (const source of group) {
    const stats = source.type && roster[source.type]
    const reach = stats ? stats.sight : source.home ? 8 : 5
    const distance = gap(s.width,source,u)
    if (distance>reach) continue
    const identify = stats?.identify ?? Math.min(10,reach-2)
    if (distance<=identify) return 2
    result = 1
  }
  return result
}
