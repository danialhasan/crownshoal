import {domain} from './engine.js'

export const category=u=>u.embarked?'Land · Embarked':({sea:'Ship',land:'Land',air:'Aircraft',space:'Orbital'})[domain(u)]
export function membership(s,u){
 const f=s.fleets.find(q=>q.id===u.fleet)
 return f?'Fleet · '+f.name:'No fleet'
}
export function composition(units){
 const counts=new Map()
 for(const u of units){
  const role=category(u)
  counts.set(role,(counts.get(role)||0)+1)
 }
 return [...counts].map(([role,n])=>n+' '+(role==='Ship'&&n!==1?'ships':role==='Orbital'||role==='Land'?role.toLowerCase()+' unit'+(n===1?'':'s'):role.toLowerCase())).join(' · ')
}
export function mapRole(u){
 switch(domain(u)){
  case 'space':return 'The violet star marks an orbital unit. Give it a tile on the shared map. Orbit support sends a separate craft to a moving sector.'
  case 'air':return 'The cyan wings mark an aircraft. It can cross land and water on the shared map.'
  default:return ''
 }
}
