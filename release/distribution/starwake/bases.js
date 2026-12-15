// A tower carries its improvement through capture. Older voyages and imported
// cities need no migration. Only a successful purchase adds these fields.
const designs = {
  market: {type:'market', name:'Pearl Market', level:1, cost:8, income:1,
    description:'Earn 1 extra gold each turn.', next:'exchange'},
  exchange: {type:'exchange', name:'Tide Exchange', level:2, cost:12, income:2,
    description:'Earn 2 extra gold each turn.'},
  pool: {type:'pool', name:'Bloom Pool', level:1, cost:8, heal:1,
    description:'Restore 1 HP each turn to each ally within 2 tiles.', next:'gardens'},
  gardens: {type:'gardens', name:'Bloom Gardens', level:2, cost:12, heal:2,
    description:'Restore 2 HP each turn to each ally within 2 tiles.'}
}
for (const design of Object.values(designs)) Object.freeze(design)

export function baseInfo(tower) {
  const type=tower?.base
  return typeof type==='string' && Object.hasOwn(designs,type) ? designs[type] : null
}

export function baseOptions(s,tower) {
  if (s.winner!==null || tower?.team!==0 || tower.baseTurn===s.turn) return []
  const current=baseInfo(tower)
  if (!current) return [designs.market,designs.pool]
  return current.next ? [designs[current.next]] : []
}

export function evolveBase(s,id,type) {
  if (s.winner!==null) return 'This match is over.'
  const tower=s.towers.find(t=>t.id===id)
  if (tower?.team!==0) return 'Choose a base you own.'
  if (tower.baseTurn===s.turn) return 'Wait until next turn to improve this base again.'
  const option=baseOptions(s,tower).find(d=>d.type===type)
  if (!option) return 'Choose an available base improvement.'
  if (s.gold<option.cost) return 'You need '+(option.cost-s.gold)+' more gold.'
  s.gold-=option.cost
  tower.base=option.type
  tower.baseTurn=s.turn
  s.log.unshift(tower.name+' gained '+option.name+' for '+option.cost+' gold.')
  s.log.length=Math.min(16,s.log.length)
  s.events.push({type:'evolve',x:tower.x,y:tower.y,text:option.name})
  return null
}

export function baseIncome(s,team=0) {
  let extra=0
  for (const t of s.towers) if (t.team===team) extra+=baseInfo(t)?.income??0
  return extra
}

// Only the strongest nearby bloom applies. Resolve after capture so new
// occupants can benefit immediately, including across the longitude seam.
export function mendBases(s,{distance,maxHealth,visible,emit}) {
  const blooms=s.towers.filter(t=>t.team>=0 && baseInfo(t)?.heal)
  if (!blooms.length) return
  for (const u of s.units) {
    const missing=maxHealth(u)-u.hp
    if (u.hp<=0 || missing<=0) continue
    let best=null, amount=0
    for (const t of blooms) {
      if (t.team!==u.team || distance(s,t,u)>2) continue
      const heal=baseInfo(t).heal
      if (heal>amount) {best=t;amount=heal}
    }
    if (!best) continue
    const restored=Math.min(missing,amount)
    u.hp+=restored
    if (visible(s,u.x,u.y)) emit(s,'heal',u,'+'+restored,visible(s,best.x,best.y) ? best : null)
  }
}
