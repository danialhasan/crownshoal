// Starwake is a separate, deterministic scenario. The entire save is plain JSON.
import {survey,contact,invalidateSight,registerSight} from './sight.js'
import {baseIncome,mendBases} from './bases.js'
import {tickOrbit,orbitalGuard,ensureOrbit} from './orbit.js'

export const ERAS = ['Sail', 'Steam', 'Sky', 'Orbit']
function hull(name, era, move, range, hp, power, cost, description, sight = 7) {
  return {name, era, move, range, hp, power, cost, description, air: era >= 2, sight}
}
function atlas(name,era,move,range,hp,power,cost,armor) {
  return {...hull(name,era,move,range,hp,power,cost,
    'Land only. Its '+armor+' armor absorbs hits before hull damage.',range+5),
    air:false,land:true,armor}
}
export const TYPES = {
  skiff: hull('Wind Skiff', 0, 5, 2, 5, 2, 5, 'Charts 10 tiles in every direction.', 10),
  brig: hull('Coral Brig', 0, 3, 3, 9, 3, 8, 'Gains 1 power near a friendly tower.'),
  tender: hull('Pearl Tender', 0, 4, 2, 6, 1, 7, 'Mends 2 HP on one ally within 3 tiles.'),
  cutter: hull('Foam Cutter', 1, 7, 3, 7, 2, 8, 'Gains 2 power after moving 4 tiles.'),
  ironclad: hull('Basalt Ironclad', 1, 3, 4, 13, 4, 12, 'Absorbs 1 damage from each hit, down to 1.'),
  carrier: hull('Cloud Carrier', 1, 4, 5, 10, 2, 11, 'Mends 1 HP on every ally within 3 tiles.'),
  kite: hull('Sun Kite', 2, 11, 3, 6, 3, 9, 'Charts 14 tiles and crosses islands.', 14),
  falcon: hull('Glass Falcon', 2, 8, 4, 8, 4, 12, 'Gains 2 power against airborne rivals.', 9),
  manta: hull('Dusk Manta', 2, 7, 5, 10, 3, 14, 'Echoes 1 damage to foes beside its target.', 9),
  comet: hull('Blue Comet', 3, 15, 4, 9, 3, 12, 'Gains 2 power after moving 6 tiles.', 14),
  halo: hull('Solar Halo', 3, 9, 7, 10, 4, 15, 'Gains 2 power when holding position.', 10),
  ground: hull('Island Guard', 0, 3, 2, 8, 3, 6, 'Moves on land and holds island cities.'),
  ark: hull('Bloom Ark', 3, 8, 5, 14, 3, 17, 'Mends 2 HP on every ally within 4 tiles.', 10),
  atlas: atlas('Atlas',1,3,3,10,4,12,4),
  nimbus: atlas('Nimbus',2,5,4,12,5,16,6),
  titan: atlas('Titan',3,6,5,15,6,20,8),
  survey,
}
registerSight(TYPES)
export const wrapX = (s,x) => ((x%s.width)+s.width)%s.width
const longitudeGap = (s,a,b) => {
  const dx=Math.abs(a.x-b.x)
  return Math.min(dx,s.width-dx)
}
export const distance = (s,a,b) => Math.max(longitudeGap(s,a,b), Math.abs(a.y-b.y))
// Prefer the shortest wrapped approach, then the least sideways drift on
// equal-turn approaches. Callers still check terrain and fleet reachability.
export function berthCost(s,u,p) {
  return distance(s,u,p)*(s.width**2+s.height**2)+longitudeGap(s,u,p)**2+(u.y-p.y)**2
}
const valid = (s,x,y) => Number.isInteger(x) && Number.isInteger(y) &&
  x >= 0 && y >= 0 && x < s.width && y < s.height
const index = (s,p) => p.y * s.width + p.x
const point = (s,i) => ({x:i % s.width, y:Math.floor(i / s.width)})
const coords = ({x,y}) => ({x,y})
const amphibious = u => u.type==='ground' && u.domain==='land'
const landOnly = type => type==='ground' || !!TYPES[type].land
const crossesTerrain = u => TYPES[u.type].air || amphibious(u)
const roster = era => Object.keys(TYPES).filter(k => !landOnly(k) && k!=='survey' && TYPES[k].era === era)
export const visible = (s,x,y) => Number.isInteger(x) && valid(s,0,y) && s.fog[y*s.width+wrapX(s,x)] === 2
export const income = (s,team=0) => 3 + s.towers.filter(t => t.team === team && !t.home).length + baseIncome(s,team)
export const advanceCost = s => [14,20,26,0][s.era]
export function movement(s,u) {
  if (u.refit) return 0
  const current = !s.continuation && s.width >= 128 && (Math.abs(u.x-s.width/2)>20 || Math.abs(u.y-s.height/2)>16)
  return (u.move??TYPES[u.type].move) * (current ? 2 : 1)
}
function announce(s,text) {
  s.log.unshift(text)
  s.log.length = Math.min(s.log.length, 16)
}
// A contact is a map marker only. No event may identify its design, expose
// its movement trail, or provide hidden source coordinates to an animation.
function emit(s,type,p,text,from,details={}) {
  const isUnit=!!TYPES[p.type]
  if (isUnit && contact(s,p)!==2) return
  const event={type,...coords(p),text,visibility:2,...details}
  if (isUnit) {
    Object.assign(event,{unitId:p.id,unitType:p.type,team:p.team,domain:domain(p)})
    if (p.originalType) event.originalType=p.originalType
    if (type==='heal') Object.assign(event,{hpAfter:p.hp,hpBefore:p.hp-Number(text)})
  }
  if (from && (TYPES[from.type] ? contact(s,from)===2 : visible(s,from.x,from.y) || type==='move')) {
    Object.assign(event,{fromX:from.x,fromY:from.y})
    if (TYPES[from.type]) {
      Object.assign(event,{sourceId:from.id,sourceType:from.type,sourceTeam:from.team,sourceDomain:domain(from)})
      if (from.originalType) event.sourceOriginalType=from.originalType
    }
  }
  s.events.push(event)
}

// Mirrored value noise puts both home fleets on equally navigable coasts.
function archipelago(s) {
  let seed = s.seed
  const random = () => ((seed = (Math.imul(seed,1664525) + 1013904223) >>> 0) / 4294967296)
  const {width:w,height:h} = s
  const heights = new Float32Array(w*h)
  for (const [size,weight] of [[9,1],[4,.72],[2,.46],[1,.2]]) {
    const stride = Math.ceil(w/size)+2
    const lattice = Float32Array.from({length:stride*(Math.ceil(h/size)+2)},random)
    for (let y=0;y<h;y++) for (let x=0;x<w;x++) {
      const u = Math.abs(x-w/2)/size, v = y/size
      const i = Math.floor(v)*stride+Math.floor(u), a = u%1, b = v%1
      heights[y*w+x] += weight*((1-b)*((1-a)*lattice[i]+a*lattice[i+1]) +
        b*((1-a)*lattice[i+stride]+a*lattice[i+stride+1]))
    }
  }
  const threshold = heights.slice().sort()[Math.floor(heights.length*(1-s.density/100))] ?? Infinity
  s.land = Array.from(heights,n => +(n >= threshold))
  // Clear small anchorages and open a passage only when an island fully encloses a tower.
  for (const t of s.towers) {
    const radius = t.home ? 5 : 2
    for (let dy=-radius;dy<=radius;dy++) for (let dx=-radius;dx<=radius;dx++) {
      if (dx*dx+dy*dy <= radius*radius+2 && valid(s,t.x+dx,t.y+dy))
        s.land[(t.y+dy)*w+t.x+dx] = 0
    }
  }
  const hub = s.towers.find(t => t.x===w/2 && t.y===h/2)
  let ocean = distances(s,hub)
  for (const t of s.towers) {
    if (ocean[index(s,t)] >= 0) continue
    const n = distance(s,hub,t)
    for (let i=0;i<=n;i++) {
      const x = Math.round(t.x+(hub.x-t.x)*i/n), y = Math.round(t.y+(hub.y-t.y)*i/n)
      for (const col of [x,w-x]) for (let d=-1;d<=1;d++) s.land[(y+d)*w+col] = 0
    }
    ocean = distances(s,hub)
  }
  // Inland lakes cannot strand ships or accept unreachable orders.
  for (let i=0;i<s.land.length;i++) if (ocean[i] < 0) s.land[i] = 1
}

function launch(s,team,type,x,y,fleet=null) {
  const u = {id:s.nextId++,team,type,x,y,hp:TYPES[type].hp,fleet,target:null,acted:false}
  initUnit(u)
  s.units.push(u)
  invalidateSight(s)
  return u
}
export function createGame({width=64,density=30,era=0,progression=true,seed=123}={}) {
  if (![64,128,256].includes(width)) throw new RangeError('Choose a chart width of 64, 128 or 256.')
  if (!Number.isInteger(era) || !ERAS[era]) throw new RangeError('Unknown era.')
  const height = width*5/8, cx = width/2, cy = height/2
  const s = {width,height,seed:seed>>>0,density:Math.min(60,Math.max(0,Number(density)||0)),
    land:[],fog:Array(width*height).fill(0),units:[],towers:[],nextId:1,
    fleets:['Northwind','Sundrift'].map((name,i)=>({id:i+1,name,target:null,team:0})),
    turn:1,era,progression:!!progression,gold:14,rivals:{1:{gold:10,era}},score:[0,0],
    goal:width===64 ? 95 : width===128 ? 140 : 190,winner:null,events:[],log:[],cooldown:0,flare:null}
  function tower(name,x,y,team=-1,value=1) {
    s.towers.push({id:s.towers.length+1,name,x:cx+x,y:cy+y,team,home:team>=0,value})
  }
  tower('Pearl Haven',-14,0,0,0)
  tower('Cinder Bay',14,0,1,0)
  tower('Bell Reef',-9,-3)
  tower('Rosewater',9,-3)
  tower('Saffron',-10,6)
  tower('Bramble',10,6)
  tower('Crownshoal',0,0)
  tower('Moon Gate',0,-12)
  tower('Sun Gate',0,12)
  tower('Saltglass',-23,-8)
  tower('Redwake',23,-8)
  if (width>=128) {
    tower('White Aurora',-36,21,-1,3)
    tower('Crimson Aurora',36,21,-1,3)
    tower('Deepstar',0,-32,-1,3)
    tower('Opal Reach',-53,-19,-1,3)
    tower('Garnet Reach',53,-19,-1,3)
  }
  if (width>=256) {
    tower('Far Lantern',-105,11,-1,3)
    tower('Last Lantern',105,11,-1,3)
    tower('Violet Straits',-62,-60,-1,3)
    tower('Indigo Straits',62,-60,-1,3)
    tower('Starfall',0,64,-1,3)
  }
  archipelago(s)
  const [scout,line,support] = roster(era)
  for (const team of [0,1]) {
    const sign = team ? -1 : 1
    const add = (type,x,y,fleet) => launch(s,team,type,cx+sign*x,cy+y,team ? null : fleet)
    add(scout,-11,-3,1)
    add(line,-12,-2,1)
    add(support,-13,-3,1)
    add(line,-12,3,2)
    add(scout,-13,4,2)
    add(scout,-15,0,null)
  }
  refresh(s)
  initializeExpansion(s)
  announce(s,'Bell Reef lies two tiles east of Northwind. Hold tide towers to score.')
  return s
}

// Normalize a converted mission without regenerating its terrain or units.
// Only the importer reads the source save. Combat, scoring and subsequent
// snapshots operate entirely on this new object.
export function prepareContinuation(s) {
  if (!Number.isInteger(s.width) || !Number.isInteger(s.height) ||
      s.width<=0 || s.height<=0 || s.land.length!==s.width*s.height)
    throw new Error('Invalid mission dimensions.')
  s.continuation=true
  s.land=Array.from(s.land,cell=>Number(Boolean(cell)))
  s.seed??=0
  s.density??=Math.round(100*s.land.reduce((n,v)=>n+v,0)/s.land.length)
  s.era??=0
  s.progression??=true
  s.turn??=1
  s.gold??=14
  s.fleets??=['Northwind','Sundrift'].map((name,i)=>({id:i+1,name,target:null,team:0}))
  s.nextId=1
  const teams=new Set([0])
  for (const u of s.units) {
    if (!valid(s,u.x,u.y) || !Object.hasOwn(TYPES,u.type) || !Number.isInteger(u.team) || u.team<0)
      throw new Error('Invalid mission unit.')
    u.fleet??=null
    u.target??=null
    u.acted=!!(u.used || u.moved || u.acted)
    if (amphibious(u)) u.embarked=!s.land[index(s,u)]
    u.hp??=u.maxHp??TYPES[u.type].hp
    u.maxHp??=Math.max(u.hp,TYPES[u.type].hp)
    s.nextId=Math.max(s.nextId,u.id+1)
    teams.add(u.team)
  }
  for (const t of s.towers) {
    if (!valid(s,t.x,t.y) || !Number.isInteger(t.team) || t.team< -1)
      throw new Error('Invalid mission tower.')
    t.home??=false
    t.value??=t.home ? 0 : 1
    if (t.team>=0) teams.add(t.team)
  }
  s.unitLimits={}
  for (const team of teams) s.unitLimits[team]=20+s.units.filter(u=>u.team===team).length
  s.rivals={}
  for (const team of teams) if (team) s.rivals[team]={gold:10,era:s.era}
  s.score=Array.from({length:Math.max(...teams)+1},(_,i)=>s.score?.[i]??0)
  s.goal??=Math.max(35,Math.ceil(s.towers.length*22/teams.size))
  s.winner=null
  s.events=[]
  s.log??=[]
  s.cooldown=0
  s.flare=null
  if (s.fog?.length!==s.land.length) {
    s.fog=Array(s.land.length).fill(0)
    refresh(s)
  } else s.fog=Array.from(s.fog)
  return initializeExpansion(s)
}
function teamName(s,team) {
  return s.houses?.[team]?.name || s.teamNames?.[team] || s.towers.find(t=>t.home && t.team===team)?.name || 'House '+team
}
export const maxHealth=u=>u.maxHp??TYPES[u.type].hp
function reveal(s,p,r) {
  const left=wrapX(s,p.x-r), length=Math.min(2*r+1,s.width)
  for (let y=Math.max(0,p.y-r);y<=Math.min(s.height-1,p.y+r);y++) {
    const offset=y*s.width
    s.fog.fill(2,offset+left,offset+Math.min(s.width,left+length))
    if (left+length>s.width) s.fog.fill(2,offset,offset+left+length-s.width)
  }
}
export function refresh(s) {
  invalidateSight(s)
  for (let i=0;i<s.fog.length;i++) if (s.fog[i]===2) s.fog[i]=1
  for (const t of s.towers) if (t.team===0) reveal(s,t,t.home ? 8 : 5)
  for (const u of s.units) if (u.team===0) reveal(s,u,TYPES[u.type].sight)
  if (s.flare) reveal(s,s.flare,6)
}

// A reverse breadth-first field is shared by every member of a fleet. Cache
// only static water routes, outside the JSON snapshot, bounded per chart.
const charts = new WeakMap()
function distances(s,goal) {
  const w=s.width, h=s.height, start=index(s,goal)
  const field=new Int32Array(w*h).fill(-1), queue=new Int32Array(w*h)
  let head=0, tail=1
  queue[0]=start
  field[start]=0
  while (head<tail) {
    const i=queue[head++], x=i%w, y=Math.floor(i/w)
    for (let dy=y===0 ? 0 : -1;dy<=(y===h-1 ? 0 : 1);dy++)
      for (let dx=-1;dx<=1;dx++) {
        const n=i+dy*w+dx+(x+dx<0 ? w : x+dx===w ? -w : 0)
        if (field[n]!==-1 || s.land[n]!==s.land[start]) continue
        field[n]=field[i]+1
        queue[tail++]=n
      }
  }
  return field
}
function routeField(s,goal) {
  let cache=charts.get(s.land)
  if (!cache) charts.set(s.land,cache=new Map())
  const key=index(s,goal)
  if (!cache.has(key)) {
    if (cache.size>=(s.continuation && s.land.length<=5000 ? 192 : 24)) cache.delete(cache.keys().next().value)
    cache.set(key,distances(s,goal))
  }
  return cache.get(key)
}
export function path(s,u,x,y,occupied=null) {
  if (Number.isInteger(x)) x=wrapX(s,x)
  if (!u || !valid(s,x,y) || !valid(s,u.x,u.y)) return []
  const goal={x,y}, free=crossesTerrain(u)
  if (!free && !canReach(s,u,goal)) return []
  const field=free ? null : routeField(s,goal)
  const steps=[]
  let p=u
  while (distance(s,p,goal)>0) {
    let best=null, penalty=Infinity
    for (let dy=-1;dy<=1;dy++) for (let dx=-1;dx<=1;dx++) {
      const q={x:wrapX(s,p.x+dx),y:p.y+dy}
      if (!valid(s,q.x,q.y) || occupied?.has(index(s,q))) continue
      if (free ? distance(s,q,goal)>=distance(s,p,goal) : field[index(s,q)]<0 ||
        (field[index(s,p)]>=0 && field[index(s,q)]>=field[index(s,p)])) continue
      const cost=longitudeGap(s,goal,q)**2+(y-q.y)**2+
        (!free && field[index(s,p)]<0 ? field[index(s,q)]*(s.width**2+s.height**2) : 0)
      if (cost<penalty) {best=q;penalty=cost}
    }
    if (!best) return []
    steps.push(best)
    if (occupied) break // A live unit commits just its next adjacent tile.
    p=best
  }
  return steps
}

const finished = 'This match is over.'
// Imported maps may have hundreds of isolated islands. Label their connected
// components once to eliminate repeated path searches during rival planning.
const regions=new WeakMap()
function connectedRegions(s) {
  if (regions.has(s.land)) return regions.get(s.land)
  const labels=new Int32Array(s.land.length), queue=new Int32Array(s.land.length)
  let label=0
  for (let i=0;i<labels.length;i++) {
    if (labels[i]) continue
    labels[i]=++label
    queue[0]=i
    let head=0,tail=1
    while (head<tail) {
      const cell=queue[head++], p=point(s,cell)
      for (let dy=-1;dy<=1;dy++) for (let dx=-1;dx<=1;dx++) {
        if (!valid(s,0,p.y+dy)) continue
        const n=(p.y+dy)*s.width+wrapX(s,p.x+dx)
        if (!labels[n] && s.land[n]===s.land[i]) {
          labels[n]=label
          queue[tail++]=n
        }
      }
    }
  }
  regions.set(s.land,labels)
  return labels
}
function canReach(s,u,goal) {
  if (crossesTerrain(u)) return true
  const terrain=Number(landOnly(u.type))
  if (s.land[index(s,goal)]!==terrain) return false
  if (!s.continuation && !terrain) return s.land[index(s,u)]===terrain
  const labels=connectedRegions(s)
  if (labels[index(s,goal)]===labels[index(s,u)]) return true
  // A carried-over vessel moored on a coastal city tile may launch into
  // adjacent water. Once afloat, it cannot return to land.
  if (terrain===0 && s.land[index(s,u)]===1) {
    for (let dy=-1;dy<=1;dy++) for (let dx=-1;dx<=1;dx++)
      if (labels[(u.y+dy)*s.width+wrapX(s,u.x+dx)]===labels[index(s,goal)]) return true
  }
  return false
}
function checkDestination(s,units,x,y) {
  if (x===null) return null
  if (!valid(s,x,y)) return 'Choose a tile on the chart.'
  if (s.land[y*s.width+x] && units.some(u=>!TYPES[u.type].air && !landOnly(u.type)))
    return 'Ships need open water.'
  if (!s.land[y*s.width+x] && units.some(u=>landOnly(u.type) && !amphibious(u))) return 'This unit needs land.'
  if (units.some(u=>!canReach(s,u,{x,y}))) return 'There is no route to that tile.'
  return null
}
export function assign(s,id,fleetId) {
  if (s.winner!==null) return finished
  const u=s.units.find(u=>u.id===id && !u.team)
  if (!u) return 'Choose one of your units.'
  if (u.refit) return 'Cancel the refit before issuing a new order.'
  if (fleetId!==null && !s.fleets.some(f=>f.id===fleetId)) return 'Choose a fleet.'
  const target=s.fleets.find(f=>f.id===fleetId)?.target
  if (target && !canReach(s,u,target)) return 'This unit cannot reach the fleet objective.'
  u.fleet=fleetId
  u.target=null
  return null
}
export function order(s,id,x,y) {
  if (Number.isInteger(x)) x=wrapX(s,x)
  if (s.winner!==null) return finished
  const u=s.units.find(u=>u.id===id && !u.team)
  if (!u) return 'Choose one of your units.'
  if (u.refit) return 'Cancel the refit before issuing a new order.'
  const error=checkDestination(s,[u],x,y)
  if (error) return error
  u.fleet=null
  u.target=x===null ? null : {x,y}
  return null
}
export function fleetOrder(s,fleetId,x,y) {
  if (Number.isInteger(x)) x=wrapX(s,x)
  if (s.winner!==null) return finished
  const fleet=s.fleets.find(f=>f.id===fleetId)
  if (!fleet) return 'Choose a fleet.'
  const members=s.units.filter(u=>u.fleet===fleetId)
  if (x!==null && !members.length) return 'Assign a unit to this fleet first.'
  const error=checkDestination(s,members,x,y)
  if (error) return error
  if (x!==null && members.some(u=>u.refit && !canReach(s,{...u,type:u.refit.type},{x,y})))
    return 'The new design cannot reach this objective.'
  fleet.target=x===null ? null : {x,y}
  return null
}
function construct(s,team,type,crew=null) {
  const hull=Object.hasOwn(TYPES,type) && TYPES[type]
  if (!hull) return 'Choose a unit.'
  if (s.trial==='naval' && !roster(1).includes(type)) return 'Open Sea uses Steam ships only.'
  if (type==='ground' && !s.continuation) return 'Island Guards are available in continued missions.'
  const economy=team ? s.rivals[team] : s
  if (hull.era>economy.era) return 'Advance to '+ERAS[hull.era]+' first.'
  if (economy.gold<hull.cost) return 'You need '+(hull.cost-economy.gold)+' more gold.'
  const limit=s.unitLimits?.[team]??20
  if (s.units.filter(u=>u.team===team).length>=limit) return 'The fleet limit is '+limit+' units.'
  const ports=s.towers.filter(t=>t.team===team && (s.continuation || t.home || hull.land))
    .sort((a,b)=> hull.land ?
      Number(!!b.city && !!s.land[index(s,b)])-Number(!!a.city && !!s.land[index(s,a)]) :
      Number(b.home)-Number(a.home))
  if (!ports.length) return 'Capture a city first.'
  const berth=launchSite(s,ports,type)
  if (!berth) return landOnly(type) ? 'No free land near an owned base.' : 'No free launch tile near an owned base.'
  const {x,y,home}=berth
  economy.gold-=hull.cost
  const u=launch(s,team,type,x,y)
  if (crew) {
    u.xp=crew.xp
    u.crewName=crew.name
    u.crewId=crew.id
    s.crews.splice(s.crews.indexOf(crew),1)
  }
  if (!team || contact(s,u)===2) emit(s,'build',u,hull.name)
  if (!team) {
    announce(s,hull.name+' launched at '+home.name+'.')
    reveal(s,u,hull.sight)
  }
  return null
}
// Standard charts have floating towers. Prefer a shore within reach of a
// tower, so a ground formation can contest it from the first turn. Land
// cities are always preferred over coastal staging sites.
function launchSite(s,ports,type) {
  const hull=TYPES[type]
  const shore=hull.land && !s.continuation
  const radius=shore ? 10 : s.continuation ? 2 : 4
  let fallback=null
  for (const home of ports) for (let r=0;r<=radius;r++) for (let dy=-r;dy<=r;dy++) for (let dx=-r;dx<=r;dx++) {
    if (Math.max(Math.abs(dx),Math.abs(dy))!==r) continue
    const x=wrapX(s,home.x+dx), y=home.y+dy
    if (!valid(s,x,y) || (!hull.air && s.land[y*s.width+x]!==Number(landOnly(type))) ||
        s.units.some(u=>u.x===x && u.y===y)) continue
    const site={x,y,home}
    if (!shore || home.city || s.towers.some(t=>!t.home && distance(s,t,site)<=hull.range)) return site
    fallback??=site
  }
  return fallback
}
export function build(s,type,crewId=null) {
  if (s.winner!==null) return finished
  const crew=crewId===null ? null : s.crews?.find(c=>c.id===crewId)
  if (crewId!==null && !crew) return 'Choose an available crew.'
  return construct(s,0,type,crew)
}
export function advance(s) {
  if (s.winner!==null) return finished
  if (!s.progression) return 'This match stays in the starting era.'
  if (s.era>=3) return 'You have reached Orbit.'
  if (s.gold<advanceCost(s)) return 'You need '+(advanceCost(s)-s.gold)+' more gold.'
  s.gold-=advanceCost(s)
  s.era++
  announce(s,ERAS[s.era]+' reached. New designs are available.')
  emit(s,'advance',s.towers.find(t=>!t.team) || s.units.find(u=>!u.team) || {x:0,y:0},ERAS[s.era])
  return null
}
// Select every action before applying damage. Resolve the queued hits in a
// stable order so that the visible armor and HP transitions compose exactly.
function resolveHits(s,hits) {
  const losses=[]
  for (const {source,target:u,amount,spell} of hits) {
    if (u.hp<=0) continue
    const hpBefore=u.hp, armorBefore=u.armor
    const afterHull=!spell && u.type==='ironclad' ? Math.max(1,amount-1) : amount
    const afterGuard=orbitalGuard(s,u,afterHull)
    const absorbed=Math.min(armorBefore,afterGuard)
    const damage=Math.min(hpBefore,afterGuard-absorbed)
    u.armor-=absorbed
    u.hp-=damage
    const details={hpBefore,hpAfter:u.hp,armorBefore,armorAfter:u.armor,absorbed,damage,
      guarded:amount-afterGuard}
    const text=damage ? '−'+damage : 'Armor −'+absorbed
    emit(s,'hit',u,text,source,details)
    if (u.hp===0) losses.push({u,source,spell,details})
  }
  for (const {u,source,spell,details} of losses) {
    const cause=spell || domain(u)==='space' ? 'rift' : domain(u)==='air' ? 'fall' : 'wreck'
    const record=u.team ? null : recover(s,u,cause)
    if (contact(s,u)!==2) continue
    let text=(u.team ? 'Rival ' : 'Your ')+TYPES[u.type].name+' was lost.'
    if (record) text+=record.outcome==='lost' ? ' Crew lost.' : ' Crew recovered with '+record.xp+' XP.'
    emit(s,'sunk',u,text,source,{...details,cause,...(record ? {crewOutcome:record.outcome} : {})})
    announce(s,text)
  }
  if (losses.length) {
    s.units=s.units.filter(u=>u.hp>0)
    invalidateSight(s)
  }
}
// Tide echo uses a current shared identification, never remembered terrain.
// Both the rival and its tile are locked when the player reviews the choice.
export const echoReach=16
export const echoPower=3
export const echoDesign=u=>u?.type==='carrier'||u?.type==='manta'
export function echoBlock(s,u) {
  if (s.winner!==null) return finished
  if (s.width<64 || s.era<2) return 'Tide echo needs Sky or Orbit on a chart at least 64 tiles wide.'
  if (!echoDesign(u) || u.team!==0 || !(u.hp>0)) return 'Choose a Cloud Carrier or Dusk Manta.'
  if (u.refit) return 'Refitting units cannot use Tide echo.'
  if (u.standDown===s.turn) return 'Revisit this unit before using Tide echo.'
  const clock=(s.live?.units??s.liveCarry)?.[u.id]
  if (u.acted || clock?.steps || clock?.cooldown || clock?.clashed)
    return 'This unit has acted or is still recovering.'
  return null
}
export function echoEligible(s,u,v) {
  if (!v || !(v.team>0) || !(v.hp>0) || contact(s,v)!==2) return false
  const d=distance(s,u,v)
  return d>TYPES[u.type].sight && d<=echoReach
}
export function tideEcho(s,id,rivalId,x,y,turn) {
  const u=s.units.find(q=>q.id===id)
  const error=echoBlock(s,u)
  if (error) return error
  invalidateSight(s)
  const v=s.units.find(q=>q.id===rivalId && q.x===x && q.y===y)
  if (turn!==s.turn || !echoEligible(s,u,v)) return 'That choice is no longer available. Review shared sight.'
  u.acted=true
  u.echoTurn=s.turn
  u.xp+=2
  resolveHits(s,[{source:u,target:v,amount:echoPower,spell:true}])
  return null
}

export function starlight(s,x,y) {
  if (Number.isInteger(x)) x=wrapX(s,x)
  if (s.winner!==null) return finished
  if (s.era<3) return 'Reach Orbit to call Starlight.'
  if (s.cooldown) return 'Starlight is recharging.'
  if (!valid(s,x,y)) return 'Choose a tile on the chart.'
  initializeExpansion(s)
  s.flare={x,y,expires:s.turn+1}
  s.cooldown=4
  reveal(s,s.flare,6)
  emit(s,'starlight',s.flare,'Starlight')
  const hits=s.units.filter(u=>u.team && distance(s,u,s.flare)<=2)
    .map(target=>({source:s.flare,target,amount:3,spell:true}))
  announce(s,'Starlight revealed the chart and struck '+hits.length+' rival units.')
  resolveHits(s,hits)
  return null
}

// The rival knows only public tower states. Each group commits to a crossing
// until arrival, so a distant objective does not pull it back and forth.
function planRival(s,team) {
  const economy=s.rivals[team]
  const count=s.units.filter(u=>u.team===team).length
  if (!count && !s.towers.some(t=>t.team===team)) return
  const cost=[14,20,26][economy.era]
  if (s.progression && cost && economy.gold>=cost && count>=4) {
    economy.gold-=cost
    economy.era++
    // A rival funds one refit when entering an era if the treasury permits.
    for (const u of s.units) {
      if (u.team!==team || u.refit || u.acted) continue
      const option=designs(s,u,economy.era).find(o=>TYPES[o.type].era===economy.era && o.cost<=economy.gold)
      if (option) {queueRefit(u,option,economy);break}
    }
    if (!s.continuation) announce(s,teamName(s,team)+' reached '+ERAS[economy.era]+'.')
  }
  if (count<(s.trial==='naval'?6:12) && (count<5 || !s.progression || economy.era===3 || s.turn%4===0)) {
    const types=roster(economy.era)
    const choice=types[(s.turn+s.nextId)%types.length]
    if (construct(s,team,choice)) {
      if (s.continuation && economy.era<2) construct(s,team,'ground')
      else if (count<4) construct(s,team,'skiff')
    }
  }
  planObjectives(s,team)
}
function planObjectives(s,team) {
  const claims=new Map()
  const rivals=s.units.filter(u=>u.team===team && !u.refit)
  for (const u of rivals) {
    const t=s.towers.find(t=>t.id===u.towerId)
    if (!t || t.team===team) {
      u.towerId=null
      u.target=null
    } else claims.set(t.id,(claims.get(t.id)||0)+1)
  }
  // Open Sea uses two opposing flotillas. Each follows its lead ship
  // to a shared objective, as the player's two starting fleets do.
  const flotillas=new Map()
  for (const u of rivals) {
    if(s.trial==='naval'){
      u.division??=u.y<s.height/2?1:2
      const lead=flotillas.get(u.division)
      if(lead){
        u.towerId=lead.towerId
        u.target=lead.target
        continue
      }
      flotillas.set(u.division,u)
    }
    if (u.target) continue
    let best=null, rating=Infinity
    for (const t of s.towers) {
      if (t.home || t.team===team || !canReach(s,u,t)) continue
      const assigned=claims.get(t.id)||0
      const travel=distance(s,u,t)/(t.value===3 ? ((u.move??TYPES[u.type].move)>=7 ? 3 : 1.7) : 1)
      const value=travel+assigned*4+Math.max(0,assigned-1)*10+(t.team===0 ? 2 : 0)
      if (value<rating) {best=t;rating=value}
    }
    // Imported cities may all be on land. Rival ships then patrol the
    // nearest reachable coast instead of remaining at their starting berth.
    if (!best && s.continuation && !crossesTerrain(u) && !landOnly(u.type)) {
      let berth=null, approach=Infinity
      for (const city of s.towers) {
        if (city.team<0 || city.team===team || distance(s,u,city)>rating+1) continue
        for (let dy=-1;dy<=1;dy++) for (let dx=-1;dx<=1;dx++) {
          const p={x:wrapX(s,city.x+dx),y:city.y+dy}
          if (!valid(s,p.x,p.y) || !canReach(s,u,p)) continue
          const cost=berthCost(s,u,p)
          if (cost<approach) {berth=p;best=city;rating=distance(s,u,p);approach=cost}
        }
      }
      if (berth) {
        u.target=berth
        u.towerId=best.id
        continue
      }
    }
    if (best) {
      u.target=coords(best)
      u.towerId=best.id
      claims.set(best.id,(claims.get(best.id)||0)+1)
    }
  }
}

function objective(s,u) {
  return u.fleet===null ? u.target : s.fleets.find(f=>f.id===u.fleet)?.target
}
function sail(s,ready=null) {
  // Alternate initiative, moving the closest fleet members first. Units
  // may cross friendly tiles but never share a final tile.
  const occupied=new Map(s.units.map(u=>[index(s,u),u]))
  const moved=new Map()
  const trails=[]
  const identified=new Set(s.units.filter(u=>contact(s,u)===2))
  const participants=s.units.filter(u=>!u.acted && !u.refit && objective(s,u) && (!ready || ready.has(u)))
  participants.sort((a,b)=>distance(s,a,objective(s,a))-distance(s,b,objective(s,b)) ||
    (s.turn%2 ? a.team-b.team : b.team-a.team) || a.id-b.id)
  for (const u of participants) {
    const target=objective(s,u), stats=TYPES[u.type]
    const route=path(s,u,target.x,target.y,ready ? occupied : null)
    const speed=ready ? 1 : movement(s,u)
    let steps=0
    const defender=occupied.get(index(s,target))
    for (let i=0;i<Math.min(route.length,speed);i++) {
      const p=route[i], other=occupied.get(index(s,p))
      if (other && other.team!==u.team) break
      if (other) continue
      // The local observer may identify the destination while approaching.
      // Shared observers use the last confirmed picture until movement ends.
      if (defender && defender.team!==u.team) {
        const gap=distance(s,steps ? route[steps-1] : u,target)
        const localRadius=stats.identify??Math.min(10,stats.sight-2)
        if (gap<=(u.range??stats.range) && (gap<=localRadius || contact(s,defender,u.team)===2)) break
      }
      steps=i+1
    }
    if (!steps) continue
    const from=coords(u)
    occupied.delete(index(s,u))
    Object.assign(u,route[steps-1])
    if (amphibious(u)) u.embarked=!s.land[index(s,u)]
    occupied.set(index(s,u),u)
    moved.set(u.id,steps)
    if (identified.has(u)) trails.push({u,from})
  }
  if (!ready || moved.size) refresh(s)
  for (const {u,from} of trails) emit(s,'move',u,TYPES[u.type].name,from)
  return moved
}
function nearTower(s,u) {
  return s.towers.some(t=>t.team===u.team && distance(s,t,u)<=2)
}
function clash(s,moved,live=null) {
  // Resolve attacks simultaneously. Ties favor a designated objective,
  // then a wounded opponent, then the closer opponent.
  const start=s.events.length
  const hits=[]
  for (const u of s.units) {
    if (u.acted || u.refit || (live && (u.standDown===s.turn || live[u.id].cooldown>0))) continue
    const stats=TYPES[u.type], goal=objective(s,u)
    let victim=null, rank=Infinity
    for (const v of s.units) {
      if (u.team===v.team || distance(s,u,v)>(u.range??stats.range) || contact(s,v,u.team)!==2) continue
      const score=goal && distance(s,v,goal)===0 ? -1 : v.hp*10+distance(s,u,v)
      if (score<rank) {victim=v;rank=score}
    }
    if (!victim) continue
    const steps=live ? live[u.id].steps : moved.get(u.id)||0
    if (live) {
      live[u.id].cooldown=6000
      if (echoDesign(u)) live[u.id].clashed=true
    }
    let n=power(u)
    if (u.type==='brig' && nearTower(s,u)) n++
    if ((u.type==='cutter' && steps>=4) || (u.type==='comet' && steps>=6) ||
      (u.type==='falcon' && TYPES[victim.type].air) || (u.type==='halo' && !steps)) n+=2
    hits.push({source:u,target:victim,amount:n})
    u.xp+=2
    if (u.type==='manta') for (const v of s.units)
      if (v!==victim && v.team!==u.team && distance(s,v,victim)===1 && contact(s,v,u.team)===2)
        hits.push({source:u,target:v,amount:1})
  }
  resolveHits(s,hits)
  const contacts=s.events.slice(start).filter(e=>e.type==='hit').length
  if (contacts) announce(s,'Turn '+s.turn+' · '+contacts+(contacts===1 ? ' hit' : ' hits')+' in sight.')
}
function capture(s) {
  let changed=false
  for (const t of s.towers) {
    if (t.home) continue
    const u=s.units.find(u=>u.x===t.x && u.y===t.y)
    if (!u || u.acted || u.refit || t.team===u.team || (s.live && u.standDown===s.turn)) continue
    changed=true
    const wasOurs=t.team===0
    t.team=u.team
    invalidateSight(s)
    if (s.owners) s.owners[index(s,t)]=u.team
    if (s.continuation && u.team && !wasOurs && contact(s,u)!==2) continue
    const message=(u.team ? teamName(s,u.team)+' took ' : 'You took ')+t.name+'.'
    announce(s,message)
    emit(s,'capture',t,message)
  }
  return changed
}
function mend(s) {
  for (const u of s.units) {
    if (u.acted || u.refit || !['tender','carrier','ark'].includes(u.type)) continue
    const damaged=s.units.filter(v=>v.team===u.team && v!==u &&
      distance(s,u,v)<=(u.type==='ark'?4:3) && v.hp<maxHealth(v))
    damaged.sort((a,b)=>a.hp-b.hp)
    for (const v of damaged) {
      const n=Math.min(maxHealth(v)-v.hp,u.type==='carrier'?1:2)
      v.hp+=n
      if (visible(s,v.x,v.y)) emit(s,'heal',v,'+'+n,visible(s,u.x,u.y) ? u : null)
      if (u.type==='tender') break
    }
  }
}
// Movement accrues per hull, not per frame. A blocked or idle ship cannot
// stockpile a long jump. Both sides choose hits before either takes losses.
export function liveStep(s,at,step,cycle) {
  if (!s.live || s.winner!==null) return
  const clocks=s.live.units
  if (at===0) {
    initializeExpansion(s)
    ensureOrbit(s)
    for (const team of Object.keys(s.rivals)) planRival(s,Number(team))
  } else if (at%1000===0) {
    for (const team of Object.keys(s.rivals)) planObjectives(s,Number(team))
  }
  const ready=new Set()
  for (const u of s.units) {
    const c=clocks[u.id]??={credit:0,steps:0,cooldown:0}
    c.cooldown=Math.max(0,c.cooldown-step)
    if (u.acted || u.refit || u.standDown===s.turn) {
      c.credit=0
      continue
    }
    const target=objective(s,u)
    if (!target || distance(s,u,target)===0) {
      c.credit=0
      continue
    }
    c.credit+=Math.max(0,movement(s,u))*step
    if (c.credit>=cycle) {
      c.credit=Math.min(c.credit-cycle,cycle-1)
      ready.add(u)
    }
  }
  if (ready.size) {
    for (const [id] of sail(s,ready)) clocks[id].steps++
  }
  const count=s.units.length
  clash(s,null,clocks)
  if (count!==s.units.length) refresh(s)
  if (capture(s)) refresh(s)
  if (at+step===cycle) {
    for (const u of s.units) if (!u.team && u.standDown===s.turn) u.acted=true
    settle(s)
    s.live.units={}
    for (const u of s.units) {
      const c=clocks[u.id]
      c.steps=0
      delete c.clashed
      s.live.units[u.id]=c
    }
  }
}

export function endTurn(s) {
  if (s.live) return 'Finish the real-time interval first.'
  if (s.winner!==null) return finished
  if (s.liveCarry) delete s.liveCarry
  initializeExpansion(s)
  ensureOrbit(s)
  s.events=[]
  for (const u of s.units) if (!u.team && u.standDown===s.turn) u.acted=true
  for (const team of Object.keys(s.rivals)) planRival(s,Number(team))
  const moved=sail(s)
  clash(s,moved)
  capture(s)
  return settle(s)
}
function settle(s) {
  mend(s)
  mendBases(s,{distance,maxHealth,visible,emit})
  // Damage and removal happen before any refit can finish.
  const completed=[]
  for (const u of s.units) if (u.refit && --u.refit.remaining===0)
    completed.push({u,text:finishRefit(s,u)})
  for (const u of s.units) if (u.acted) {
    u.acted=false
    delete u.echoTurn
    delete u.standDown
    if ('moved' in u) u.moved=false
    if ('used' in u) u.used=false
  }
  for (const t of s.towers) if (t.team>=0) s.score[t.team]+=t.value
  s.gold+=income(s)
  for (const team of Object.keys(s.rivals)) s.rivals[team].gold+=income(s,Number(team))
  s.cooldown=Math.max(0,s.cooldown-1)
  tickOrbit(s)
  s.turn++
  if (s.flare && s.turn>s.flare.expires) s.flare=null
  refresh(s)
  for (const {u,text} of completed) if (visible(s,u.x,u.y) && contact(s,u)===2) {
    if (!u.team) announce(s,text)
    emit(s,'evolve',u,text)
  }
  const high=Math.max(...s.score)
  if (s.turn>=(s.eligibleTurn??0) && high>=s.goal && s.score.indexOf(high)===s.score.lastIndexOf(high)) {
    s.winner=s.score.indexOf(high)
    const result=s.winner ? teamName(s,s.winner)+' won the tide race.' : 'You won the tide race!'
    announce(s,result)
    emit(s,'victory',s.towers.find(t=>t.team===s.winner) || {x:0,y:0},result)
  }
  return null
}

// A refit trades the old design for any unlocked later-era role. Keep the
// crew, veteran record, orders, and first-round action flags on the same
// object. A sea design must be able to honor the existing course.
export function visibleRefit(s,u) {
  return u?.refit && u.hp>0 && visible(s,u.x,u.y) && contact(s,u)===2 ? {...u.refit} : null
}
export function evolutionOptions(s,u) {
  if (s.winner!==null || !u || u.team!==0 || u.hp<=0 || u.refit || u.echoTurn===s.turn || !Object.hasOwn(TYPES,u.type)) return []
  return designs(s,u,s.era)
}
function designs(s,u,era) {
  const goal=objective(s,u)
  const options=[]
  for (const [type,design] of Object.entries(TYPES)) {
    if (design.era<=TYPES[u.type].era || design.era>era) continue
    if (!design.air && (s.land[index(s,u)]!==Number(landOnly(type)) ||
      (goal && !canReach(s,{...u,type},goal)))) continue
    options.push({type,cost:Math.ceil(design.cost*.75)})
  }
  return options
}
export function evolve(s,id,newType) {
  if (s.winner!==null) return finished
  const u=s.units.find(u=>u.id===id && u.team===0)
  if (!u) return 'Choose one of your units.'
  if (u.refit) return 'Cancel the refit before issuing a new order.'
  if (u.echoTurn===s.turn) return 'Wait until next turn to refit after Tide echo.'
  const option=evolutionOptions(s,u).find(o=>o.type===newType)
  if (!option) return 'Choose an unlocked later design that can follow this course.'
  if (s.gold<option.cost) return 'You need '+(option.cost-s.gold)+' more gold.'
  queueRefit(u,option,s)
  return null
}
function queueRefit(u,{type,cost},economy) {
  const total=TYPES[type].era===TYPES[u.type].era+1 ? 1 : 2
  economy.gold-=cost
  u.refit={type,cost,remaining:total,total}
}
// Undo restores the whole pre-order snapshot. Cancellation after a turn has
// been committed releases the unit but does not return the gold already spent.
export function cancelRefit(s,id) {
  if (s.winner!==null) return finished
  const u=s.units.find(u=>u.id===id && u.team===0)
  if (!u?.refit) return 'Choose one of your units undergoing a refit.'
  delete u.refit
  return null
}
function finishRefit(s,u) {
  const {type:newType,cost}=u.refit
  delete u.refit
  const old=TYPES[u.type], design=TYPES[newType]
  const health=Math.ceil(u.hp*design.hp/maxHealth(u))
  u.originalType??=u.type
  u.lineage??=[]
  u.lineage.push({turn:s.turn,from:u.type,to:newType,cost})
  u.type=newType
  u.embarked=false
  u.domain=domain(u)
  u.maxArmor=design.armor??0
  u.armor=u.maxArmor
  u.hp=Math.min(design.hp,Math.max(1,health))
  u.maxHp=design.hp
  // Imported movement, power and range describe the old hull. New designs
  // use the same base values and powers as their shipyard equivalents.
  delete u.move
  delete u.range
  delete u.power
  return old.name+' became '+design.name+(u.team ? '.' : ' for '+cost+' gold.')
}

// Expansion fields are additive. In particular, a missing armor value is
// distinct from a spent layer, so reloading never replenishes armor.
function initUnit(u) {
  if (!Number.isFinite(u.xp) || u.xp<0) u.xp=0
  u.maxHp??=TYPES[u.type].hp
  if (!Number.isFinite(u.maxArmor) || u.maxArmor<0)
    u.maxArmor=Math.max(Number.isFinite(u.armor) ? u.armor : 0,TYPES[u.type].armor??0)
  u.armor=Number.isFinite(u.armor) ? Math.max(0,Math.min(u.maxArmor,u.armor)) : u.maxArmor
}
export function initializeExpansion(s) {
  s.recoveryLevel??=0
  s.crews??=[]
  s.losses??=[]
  s.nextCrewId??=1
  for (const u of s.units) initUnit(u)
  return s
}
export function domain(u) {
  if (u.embarked) return 'sea'
  if (landOnly(u.type)) return 'land'
  if (TYPES[u.type].air) return TYPES[u.type].era===3 ? 'space' : 'air'
  return 'sea'
}
export const veterancy=u=>(u.xp>=35 ? 3 : u.xp>=20 ? 2 : u.xp>=10 ? 1 : 0)
export const power=u=>(u.power??TYPES[u.type].power)+veterancy(u)
export const recoveryCost=s=>[8,14,20,0][s.recoveryLevel??0]
export function recoveryChances(s,cause='wreck') {
  const bonus=10*(s.recoveryLevel??0)
  if (cause==='rift') return {lost:55-bonus,partial:30,safe:15+bonus}
  if (cause==='fall') return {lost:45-bonus,partial:45,safe:10+bonus}
  return {lost:40-bonus,partial:40,safe:20+bonus}
}
export function researchRecovery(s) {
  if (s.winner!==null) return finished
  const cost=recoveryCost(s)
  if (!cost) return 'Crew recovery research is complete.'
  if (s.gold<cost) return 'You need '+(cost-s.gold)+' more gold.'
  s.gold-=cost
  s.recoveryLevel=(s.recoveryLevel??0)+1
  announce(s,'Crew recovery improved. '+recoveryChances(s).safe+'% chance to preserve all XP after a wreck.')
  return null
}
// An independent keyed draw prevents unrelated moves or UI actions from
// changing a casualty result. Research moves the thresholds, never the draw.
function recover(s,u,cause) {
  let h=s.seed^Math.imul(u.id,0x9e3779b1)^Math.imul(s.turn,0x85ebca6b)
  h=Math.imul(h^(h>>>16),0x7feb352d)
  h=Math.imul(h^(h>>>15),0x846ca68b)
  const roll=((h^(h>>>16))>>>0)%100
  const chances=recoveryChances(s,cause)
  const outcome=roll<chances.lost ? 'lost' : roll<100-chances.safe ? 'partial' : 'safe'
  const xp=outcome==='lost' ? 0 : outcome==='partial' ? Math.ceil(u.xp/2) : u.xp
  const name=u.crewName||TYPES[u.type].name+' '+u.id
  const record={x:u.x,y:u.y,turn:s.turn,name,cause,outcome,xp,sourceType:u.type,originalXp:u.xp}
  s.losses.unshift(record)
  if (s.losses.length>50) s.losses.pop()
  if (outcome!=='lost') s.crews.push({...record,id:s.nextCrewId++})
  return record
}
