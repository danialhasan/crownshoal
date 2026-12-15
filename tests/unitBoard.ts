// Synthetic fixed board for regression tests. Never included in the client.
import { atCoordinate, has, maxHp, refreshWorld, type Cell, type Game, type Settings, type Kind, type Tech, type Unit } from '../release/src/rules.ts'

export function validUnitTrial(s: Settings) {
  const t = s.trial
  return !!t && t.roster === true && (t.buildUp === undefined || typeof t.buildUp === 'boolean') &&
    t.contacts === true && t.campaign === true && t.priority === true &&
    Object.keys(t).every(k => ['roster', 'buildUp', 'contacts', 'campaign', 'priority'].includes(k)) &&
    s.mode === 'conquest' && s.terrain === 'inland' && s.size === 'vast' && s.era === 'works' &&
    s.strongholds === true && s.fairOrders === true && s.logistics === true && s.pace === 'open' &&
    !s.minefields && !s.sandbox && !s.trainingGround && s.raids === 'off' &&
    s.atlas?.version === 1 && s.atlas.water === 0 && s.atlas.relief === 0
}

// North and south start with identical budgets, routes and rosters. All
// branches enter the same solo save adapter and use the ordinary turn loop.
export function archway(g:Game) {
  if (!validUnitTrial(g.settings) || g.players.length !== 2 || g.radius !== 12)
    throw Error('Choose the two-house New units Conquest exercise.')
  const muster = !g.settings.trial?.buildUp
  const tile=(q:number,r:number)=>atCoordinate(g,q,r)!
  g.cells=g.cells.map(({id,q,r}):Cell=>{
    const x=Math.abs(q), y=Math.abs(r)
    const water=(y<=1 && x<=8) || (x===8 && y<=3) || (x>9 && y>6) || (x===9 && y>9)
    const v=(37*x+71*y+Math.abs(3*q-5*r))%17
    const terrain: Cell['terrain']=water?'sea':v<4?'wood':v<7?'hill':'grass'
    const c:Cell={id,q,r,terrain,height:water?0:terrain==='hill'?10:7,owner:null}
    if((Math.abs(q*r)+x*11+y)%7===2)c.resource=water?'fish':terrain==='wood'?'timber':terrain==='hill'?'ore':'fruit'
    return c
  })
  const land=(q:number,r:number)=>{
    const c=tile(q,r)
    c.terrain='grass'
    c.height=7
    delete c.resource
    return c
  }
  const town=(q:number,r:number,name:string,p:number|null,capital=false)=>{
    const c=land(q,r)
    c.owner=p
    c.city={name,capital:capital ? p : null,pop:p===null?1:muster?5:2,trained:false,
      ...(p!==null && {factory:muster||capital,watch:capital})}
    return c
  }
  g.units=[]
  g.nextId=1
  const oldTech:Tech[]=['trade','tactics','sailing']
  const ready:Tech[]=[...oldTech,'hulls','fleet','trails','riding','lore','farms','stores','planning','drill','steel']
  for(const p of g.players){
    const t=p.id===0?1:-1
    p.gold=muster?16:20
    p.light=0
    p.tech=[...(muster?ready:oldTech)]
    p.seen=[];p.chart={}
    delete p.survey
    delete p.groups
    p.out=false
    const cap=town(-5*t,-2*t,p.id?'Sunward':'Tideglass',p.id,true)
    town(-7*t,-7*t,p.id?'Honeypine':'Northmill',p.id)
    town(3*t,-7*t,p.id?'Woodmere':'Glassbank',p.id)
    town(7*t,-2*t,p.id?'Kingfisher':'Eastgate',null)
    town(1*t,-3*t,p.id?'Plover':'Coral Hill',null)
    town(9*t,5*t,p.id?'Brightwood':'Snowcap',null)
    const port=tile(-5*t,-t)
    delete port.resource
    port.built=cap.id
    port.work='harbor'
    for(const [q,r,res] of [[-6,-2,'fruit'],[-5,-3,'timber'],[-8,-7,'ore'],[2,-7,'fruit']] as const){
      const c=land(q*t,r*t)
      c.resource=res
      c.terrain=res==='fruit'?'grass':res==='timber'?'wood':'hill'
    }
    function add(kind:Kind,q:number,r:number,hurt=0){
      const c=kind==='destroyer'?tile(q*t,r*t):land(q*t,r*t)
      if(!has(g,p.id,kind==='destroyer'?'fleet':'')||c.city||g.units.some(u=>u.at===c.id))throw Error('Cannot place starting unit.')
      const u:Unit={p:p.id,id:g.nextId++,kind,at:c.id,hp:1,used:false,moved:false}
      u.hp=maxHp(g,u)-hurt
      g.units.push(u)
    }
    if(muster){
      add('awacs',-5,-4)
      add('drone',-6,-5)
      add('destroyer',-4,-1)
      add('jet',-1,-4)
      add('skyguard',-2,-3)
      add('railgun',-2,-2)
      add('recovery',-3,-4)
      add('guard',-4,-4,5)
    }else add('scout',-4,-2)
    add('engineer',-1,-2)
  }
  refreshWorld(g)
}
