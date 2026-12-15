import { hasRoster } from './unitRoles.ts'
import { dist, maxHp, type Cell, type Game, type Unit } from './rules.ts'
import { shared, supportOnly } from './unitRoles.ts'

// Score only known tiles and our own pieces. The anonymous overlay is never
// an input to the rival or to a division. No player has to set a second order.
export function supportPlan(g:Game,member:Unit) {
  if (!hasRoster(g.settings) || (!supportOnly(member.kind) && member.kind!=='skyguard')) return
  const others=g.units.filter(u=>u.p===member.p&&member.id!==u.id&&u.hp>0)
  const close=(c:Cell,v:Unit)=>dist(c,g.cells[v.at])<=1
  const peers=others.filter(v=>v.kind===member.kind)
  const wounded=others.filter(v=>v.hp<maxHp(g,v) && !v.used && !v.moved)
  const partners=others.filter(v=>shared(v.kind))
  // The member is the only moving piece while this list is scored.
  // Resolve overlap with its peers once for this decision.
  const nearbyCrew=others.filter(v=>v.kind!==member.kind && !peers.some(a=>close(g.cells[v.at],a)))
  const waiting=wounded.filter(v=>!peers.some(a=>a!==v && close(g.cells[v.at],a)))
  function count(c: Cell, units: Unit[], distance=1) {
    let found = 0
    for (const v of units) if (dist(c,g.cells[v.at])<=distance) found++
    return found
  }
  const nearby=(c:Cell)=>count(c,nearbyCrew)
  const patients=(c:Cell)=>count(c,waiting)
  return {
    value(c:Cell, risk:number, fresh:number) {
      const danger=(member.kind==='skyguard' ? 0.5 : 2)*risk+(risk>=member.hp?25:0)
      if(member.kind==='skyguard')return Math.min(3,nearby(c))*2-danger
      if(member.kind==='recovery')return 17*patients(c)+Math.min(2,nearby(c))*2-danger
      if(member.kind==='awacs'){
        const near=count(c,partners,4)
        return Math.min(3,near)*4+Math.min(40,fresh)*0.1-danger
      }
      return Math.min(16,fresh)*0.6-danger
    },
    reason(c:Cell){
      if(member.kind==='recovery' && patients(c))return 'Help a resting crew recover.'
      if(member.kind==='skyguard' && nearby(c))return 'Provide air cover for nearby crews.'
      if(member.kind==='awacs' && partners.some(v=>dist(c,g.cells[v.at])<=4))return 'Share sight with nearby crews.'
      return ''
    }
  }
}

