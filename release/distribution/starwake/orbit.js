// Three support craft share one charge bank. Positions derive from one saved
// origin, so a forecast still holds after a refit, a move or a lost flagship.
import {distance,maxHealth,wrapX} from './engine.js'

const capacity=5, fuelCapacity=5
const craft=[
  {id:'escort',label:'Escort',name:'Moonwake Escort',cost:2,
    description:'Allies inside at clash take 2 less damage per hit, down to 1.'},
  {id:'shuttle',label:'Shuttle',name:'Pearl Shuttle',cost:2,
    description:'Mend up to 3 HP per ally and restore missing XP to surviving reserve crews in this sector.'},
  {id:'cruiser',label:'Cruiser',name:'Sunthread Cruiser',cost:3,
    description:'Collect 6 gold from sunlight with at least one ally inside now.'},
]
const tracks=[
  {id:'dawn',name:'Dawn',offset:0,rate:1},
  {id:'noon',name:'Noon',offset:3,rate:-2},
  {id:'dusk',name:'Dusk',offset:-4,rate:3},
]

function initialOrbit(s){
  const p=s.units.find(u=>u.team===0 && u.hp>0) || s.towers.find(t=>t.team===0)
  return {x:p?.x??Math.floor(s.width/2),y:p?.y??Math.floor(s.height/2),
    start:s.turn,energy:capacity,fuel:fuelCapacity,station:null,used:false,guard:null}
}

// Called before movement on the first unlocked turn, including legacy saves.
// Merely opening a preview or attempting an invalid order never changes a save.
export function ensureOrbit(s){
  if(s.era>=3 && !s.orbit)s.orbit=initialOrbit(s)
}

function center(s,anchor,radius,track,elapsed){
  const speed=Math.max(1,Math.round(radius/3))
  const dx=track.offset*radius+elapsed*track.rate*speed
  // Dawn follows the fleet's starting latitude. Two differently inclined
  // tracks bring support to distant cities even on tall imported maps.
  const span=s.height-1
  const phase=2*Math.PI*dx/s.width
  let y
  if(track.id==='dawn')y=anchor.y+radius*.65*Math.sin(phase)
  else if(track.id==='noon')y=span*(.5-.41*Math.sin(phase))
  else y=span*(.5+.41*Math.cos(phase))
  return {x:wrapX(s,anchor.x+dx),y:Math.min(span,Math.max(0,Math.round(y)))}
}

function inside(s,sector,u){
  return u.team===0 && u.hp>0 && distance(s,sector,u)<=sector.radius
}

// Only returning crews are eligible. The loss ledger remains historical,
// and old entries without a known recovery location have no sector.
function recoverable(s,sector,c){
  return c.outcome==='partial' && c.xp<c.originalXp &&
    Number.isInteger(c.x) && Number.isInteger(c.y) &&
    c.x>=0 && c.x<s.width && c.y>=0 && c.y<s.height &&
    distance(s,sector,c)<=sector.radius
}

export function orbitStatus(s){
  const unlocked=s.era>=3
  const orbit=s.orbit??initialOrbit(s)
  const station=orbit.station??null
  const preferredRadius=Math.max(6,Math.round(s.width/14))
  const radius=Math.min(preferredRadius,Math.max(1,Math.round(Math.min(s.width,s.height)/4)))
  const elapsed=s.turn-orbit.start
  const sectors=unlocked ? tracks.map(track=>{
    const p=center(s,orbit,radius,track,elapsed)
    const next=center(s,orbit,radius,track,elapsed+1)
    const sector={id:track.id,name:track.name,...p,radius,nextX:next.x,nextY:next.y,
      fuelCost:station===track.id ? 1 : 2,allies:0,damaged:0,recoverable:0}
    for(const u of s.units)if(inside(s,sector,u)){
      sector.allies++
      if(u.hp<maxHealth(u))sector.damaged++
    }
    for(const c of s.crews??[])if(recoverable(s,sector,c))sector.recoverable++
    return sector
  }) : []
  return {unlocked,energy:unlocked?orbit.energy:0,capacity,used:orbit.used,sectors,
    fuel:unlocked ? (orbit.fuel??fuelCapacity) : 0,fuelCapacity,station,
    craft:craft.map(c=>({...c})),guard:orbit.guard?{...orbit.guard}:null}
}

function record(s,text){
  s.log.unshift(text)
  s.log.length=Math.min(s.log.length,16)
}

export function orbitOrder(s,craftId,sectorId){
  if(s.winner!=null)return 'This match is over.'
  const status=orbitStatus(s)
  if(!status.unlocked)return 'Reach Orbit to deploy support craft.'
  if(status.used)return 'The next orbital order is available next turn.'
  // The support fleet drifts with its last sector at no cost until deployed.
  // Taking on fuel consumes the whole order regardless of location.
  if(craftId==='resupply'){
    if(status.fuel>=fuelCapacity)return 'Fuel tanks are already full.'
    ensureOrbit(s)
    s.orbit.fuel=fuelCapacity
    s.orbit.used=true
    record(s,'Orbital support resupplied to '+fuelCapacity+' fuel.')
    return null
  }
  const ship=craft.find(c=>c.id===craftId)
  const sector=status.sectors.find(t=>t.id===sectorId)
  if(!ship || !sector)return 'Choose a craft and a sector.'
  if(status.energy<ship.cost)return 'You need '+(ship.cost-status.energy)+' more energy.'
  if(status.fuel<sector.fuelCost)return 'Resupply orbital fuel before deploying here.'
  if(ship.id==='shuttle' && !sector.damaged && !sector.recoverable)
    return 'Choose a sector with a damaged ally or a reserve crew missing XP.'
  if(ship.id==='cruiser' && !sector.allies)return 'Choose a sector with an allied unit.'
  ensureOrbit(s)
  s.orbit.station=sector.id
  s.orbit.fuel=status.fuel-sector.fuelCost
  s.orbit.energy-=ship.cost
  s.orbit.used=true
  let result
  if(ship.id==='escort'){
    const {x,y,radius}=sector
    s.orbit.guard={x,y,radius}
    result='covers allies during this clash'
  }else if(ship.id==='shuttle'){
    let restored=0
    for(const u of s.units)if(inside(s,sector,u)){
      const n=Math.min(3,maxHealth(u)-u.hp)
      if(n<=0)continue
      u.hp+=n
      restored+=n
      s.events.push({type:'heal',x:u.x,y:u.y,text:'+'+n})
    }
    let xp=0
    for(const c of s.crews??[])if(recoverable(s,sector,c)){
      xp+=c.originalXp-c.xp
      c.xp=c.originalXp
    }
    result='restored '+[restored && restored+' HP',xp && xp+' crew XP'].filter(Boolean).join(' and ')
  }else{
    s.gold+=6
    result='collected 6 gold'
  }
  record(s,sector.name+' · '+ship.name+' '+result+'.')
  return null
}

export function orbitalGuard(s,unit,damage){
  const guard=s.orbit?.guard
  return guard && damage>1 && inside(s,guard,unit) ? Math.max(1,damage-2) : damage
}

// Called after clash, before the engine advances its turn counter.
export function tickOrbit(s){
  if(s.era<3)return
  ensureOrbit(s)
  s.orbit.energy=Math.min(capacity,s.orbit.energy+1)
  s.orbit.guard=null
  s.orbit.used=false
}
