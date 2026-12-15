import {prepareContinuation} from './engine.js'
function pigment(col){
 if(/^#[\da-f]{6}$/i.test(col))return col
 const m=/^hsl\(([\d.]+),\s*([\d.]+)%,\s*([\d.]+)%\)$/.exec(col)
 if(!m)return '#38a9ff'
 const h=+m[1],s=+m[2]/100,l=+m[3]/100,a=s*Math.min(l,1-l)
 return '#'+[0,8,4].map(n=>{const k=(n+h/30)%12;return Math.round(255*(l-a*Math.max(-1,Math.min(k-3,9-k,1)))).toString(16).padStart(2,'0')}).join('')
}
export function importMission(src){
 const f=structuredClone(src)
 const {width:w,height:h}=f
 const check=ok=>{if(!ok)throw Error('Choose a valid Starwake mission exported from Crownshoal.')}
 check(f.version==='starwake-1'&&Number.isInteger(w)&&Number.isInteger(h)&&w>=3&&h>=3&&w<=512&&h<=512)
 const n=w*h
 for(const k of ['land','owners'])check(Array.isArray(f[k])&&f[k].length===n)
 check(Array.isArray(f.houses)&&f.houses.length>0&&f.houses.length<=128&&f.houses.some(q=>q.id===f.player))
 check(Array.isArray(f.units)&&f.units.length<=n&&Array.isArray(f.cities)&&f.cities.length<=n)
 check(f.houses.every(q=>Number.isSafeInteger(q.id)&&q.id>=0&&Number.isFinite(q.gold)&&Number.isFinite(q.score)&&typeof q.name==='string'))
 check(Number.isSafeInteger(f.turn)&&Number.isSafeInteger(f.round??f.turn)&&Number.isSafeInteger(f.seed))
 check(f.land.every(q=>q===0||q===1)&&f.owners.every(Number.isInteger))
 check(!f.terrain||Array.isArray(f.terrain)&&f.terrain.length===n&&f.terrain.every(t=>['sea','grass','wood','hill'].includes(t)))
 check(!f.visible||Array.isArray(f.visible)&&f.visible.length===n)
 check(!f.tileIds||Array.isArray(f.tileIds)&&f.tileIds.length===n&&f.tileIds.every(Number.isInteger))
 const houses=f.houses.sort((a,b)=>Number(b.id===f.player)-Number(a.id===f.player)).map(q=>({...q,color:pigment(q.color)}))
 const map=new Map(houses.map((q,i)=>[q.id,i]))
 const team=id=>map.get(id)??-1
 const entity=u=>Number.isInteger(u.id)&&Number.isInteger(u.x)&&Number.isInteger(u.y)&&u.x>=0&&u.x<w&&u.y>=0&&u.y<h
 check(f.units.every(u=>entity(u)&&team(u.owner)>=0&&u.hp>0)&&f.cities.every(entity))
 const score=houses.map(q=>Math.max(0,Number(q.score)||0))
 check(f.units.every(u=>Number.isFinite(u.hp)&&Number.isFinite(u.maxHp)&&u.maxHp>=u.hp&&typeof u.type==='string'&&['move','power','range'].every(k=>u[k]==null||Number.isFinite(u[k]))))
 check(new Set(f.units.map(u=>u.id)).size===f.units.length&&new Set(f.houses.map(q=>q.id)).size===f.houses.length)
 check(f.cities.every(t=>typeof t.name==='string'&&Number.isFinite(t.hp)))
 const units=f.units.map(u=>{
  const type=u.domain==='space'?'comet':u.domain==='air'?'falcon':u.type==='battleship'?'ironclad':u.type==='tank'&&f.land[u.y*w+u.x]?'atlas':'ground'
  return {...u,lineage:[],refit:null,team:team(u.owner),originalType:u.type,originalDomain:u.domain,domain:type==='ground'?'land':u.domain,type,fleet:null,target:null}
 })
 const towers=f.cities.map(t=>({...t,city:true,team:team(t.owner),home:false,value:1}))
 const highestIncome=Math.max(...houses.map((_,id)=>towers.filter(t=>t.team===id).length))
 const s=prepareContinuation({width:w,height:h,seed:f.seed,land:f.land,owners:f.owners.map(team),terrain:f.terrain,
  fog:f.visible?.length===n?f.visible.map((v,i)=>v?2:f.explored?.[i]?1:0):undefined,
  tileIds:f.tileIds,improvements:f.improvements,progress:f.progress,sourceTurn:f.turn,turn:f.round??f.turn,
  sourcePlayer:f.player,units,towers,houses,teamNames:houses.map(q=>q.name),score,gold:houses[0].gold,
  era:[0,1,2,3].includes(f.era)?f.era:2,eligibleTurn:(f.round??f.turn)+15,goal:Math.max(...score)+Math.max(68,highestIncome*24,Math.ceil(towers.length*25/houses.length))})
 for(const [k,q] of Object.entries(s.rivals))q.gold=houses[k].gold
 s.score=score
 s.log.unshift('The new race begins at round '+s.turn+'. Your cities now earn one point each per round.')
 return s
}
