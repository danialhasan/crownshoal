import * as E from './engine.js'
import {contact} from './sight.js'

const FLEETS = [
 ['skiff','brig','tender'], ['cutter','ironclad','carrier'],
 ['kite','falcon','manta'], ['comet','halo','ark']
]
export const starts=[
 ['balanced','Balanced · 6 units'],['convoy','Grand fleet · 12 units'],['scouts','Fast patrol · 4 units']
]
export function newVoyage(settings,style='balanced'){
 const s=E.createGame(settings)
 s.startStyle=style
 if(style==='convoy'||style==='scouts'){
  for(const team of [0,1]){
   const home=s.towers.find(t=>t.team===team&&t.home)
   if(style==='scouts'){
    const retain=s.units.filter(u=>u.team===team).filter((_,i)=>[0,1,3,4].includes(i))
    s.units=s.units.filter(u=>u.team!==team||retain.includes(u))
    for(const [i,u] of retain.entries()){
     const type=FLEETS[s.era][i%2]
     Object.assign(u,{type,hp:E.TYPES[type].hp,maxHp:E.TYPES[type].hp,armor:undefined,maxArmor:undefined})
    }
   }else{
    const offsets=[[-2,-2],[-3,-2],[-4,-1],[-3,1],[-2,2],[-1,2]]
    for(const [i,[dx,dy]] of offsets.entries()){
     const x=home.x+(team?-dx:dx),y=home.y+dy
     if(s.land[x+y*s.width]||s.units.some(u=>u.x===x&&u.y===y))continue
     const type=FLEETS[Math.min(1,s.era)][i%3]
     s.units.push({id:s.nextId++,x,y,type,team,hp:E.TYPES[type].hp,fleet:team?null:i<3?1:2,target:null,acted:false})
    }
   }
  }
 }
 return E.initializeExpansion(s)
}

export function atlasTrial(seed=2){
 const s=newVoyage({seed,width:64,density:26,era:1})
 const home=s.towers.find(t=>t.team===0&&t.home)
 const x=home.x-2,y=home.y-8
 for(let dy=-2;dy<=2;dy++)for(let dx=-5;dx<=5;dx++){
  if(Math.abs(dx)+Math.abs(dy)*1.6>6)continue
  s.land[(y+dy)*s.width+x+dx]=1
 }
 const add=(id,dx,team,hp,armor,xp)=>({id,x:x+dx,y,team,type:'atlas',hp,maxHp:E.TYPES.atlas.hp,armor,maxArmor:4,xp,fleet:null,target:null,acted:false})
 for(const u of s.units)u.id+=2
 s.nextId+=2
 const a=add(1,-1,0,5,3,24),b=add(2,1,1,10,4,0)
 b.move=0;b.power=4
 s.rivals[1].gold=0
 s.units.unshift(a,b)
 s.towers.push({id:9901,x:x-3,y,name:'Skyforge',team:0,home:false,city:true,value:1})
 s.towers.push({id:9902,x:x+3,y,name:'Ash Vault',team:1,home:false,city:true,value:1})
 s.gold=42
 s.trial='atlas'
 s.log=['Skyforge trial · Watch the two Atlas crews exchange on the first turn.']
 for(let j=-5;j<=5;j++)for(let i=-5;i<=5;i++)s.fog[(y+j)*s.width+x+i]=2
 return E.initializeExpansion(s)
}

export function delegate(s,fleetId,policy){
 if(s.winner!==null)return 'This voyage has ended.'
 const fleet=s.fleets.find(f=>f.id===fleetId)
 if(!fleet)return 'Choose a fleet.'
 const list=s.units.filter(u=>u.fleet===fleetId&&!u.team)
 if(!list.length)return 'Assign a unit first.'
 if(policy==='manual'){fleet.policy=null;return null}
 if(!['claim','guard'].includes(policy))return 'Choose a valid objective.'
 const seen=t=>!s.continuation||s.fog[t.y*s.width+t.x]===2||!t.team
 const cost=t=>Math.min(...list.map(u=>E.distance(s,u,t)))
 const reserved=s.fleets.filter(f=>f!==fleet&&f.target).map(f=>f.target)
 const enemies=s.units.filter(u=>u.team&&contact(s,u)>0)
 function rank(t){
  if(policy==='guard')return Math.min(50,...enemies.map(u=>E.distance(s,t,u)))*5+cost(t)
  const taken=reserved.some(p=>E.distance(s,p,t)===0)
  return cost(t)/(t.value||1)+(taken?20:0)
 }
 const candidates=s.towers.filter(t=>seen(t)&&(policy==='claim'?t.team!==0&&!t.home:!t.team))
 candidates.sort((a,b)=>rank(a)-rank(b)||a.id-b.id)
 for(const t of candidates){
  if(!E.fleetOrder(s,fleetId,t.x,t.y)){fleet.policy=policy;return null}
  // A naval division can watch the water next to a coastal city.
  const berths=[]
  for(let dx=-1;dx<=1;dx++)for(let dy=-1;dy<=1;dy++){
   if(!dx&&!dy)continue
   const p={x:E.wrapX(s,t.x+dx),y:t.y+dy}
   if(p.y>=0&&p.y<s.height)berths.push({...p,cost:Math.min(...list.map(u=>E.berthCost(s,u,p)))})
  }
  for(const p of berths.sort((a,b)=>a.cost-b.cost)){
   if(!E.fleetOrder(s,fleetId,p.x,p.y)){fleet.policy=policy;return null}
  }
 }
 return 'No reachable objective is charted. Scout farther or change the fleet.'
}
export function resolve(s){
 for(const f of s.fleets)if(f.policy)delegate(s,f.id,f.policy)
 return E.endTurn(s)
}

export function lastBeacon(){
 const s=atlasTrial()
 s.trial='beacon';s.era=3;s.goal=65;s.gold=42
 const atlas=s.units[0]
 const scan={id:s.nextId++,type:'survey',x:21,y:11,team:0,xp:8,hp:5,fleet:null,target:null,acted:false}
 const ping={id:s.nextId++,type:'cutter',x:39,y:11,team:1,hp:7,fleet:null,target:null,acted:false}
 s.units.push(scan,ping)
 s.land[ping.y*s.width+ping.x]=0
 for(let y=0;y<=31;y++)for(let x=1;x<=41;x++)s.fog[y*s.width+x]=2
 const light=s.towers.find(t=>t.name==='Bell Reef')
 light.name='Last Beacon';light.value=3
 s.fleets[0].target={x:light.x,y:light.y}
 s.orbit={x:atlas.x,y:atlas.y,energy:5,used:false,start:1,guard:null}
 s.log=['Skyforge · Hold the Last Beacon for three points per turn. The Dawn sector covers your veteran Atlas.']
 return E.initializeExpansion(s)
}

// Open Sea has no land, tech progression or non-Steam ship production.
export function openSea(){
 const s=newVoyage({seed:214,width:64,density:0,era:1,progression:false})
 s.trial='naval'
 s.goal=40
 s.log=['Open Sea · Hold tide towers for one point each turn. Reach 40 with the lead.']
 return s
}
