// Presentation only. A projected pose never changes the board, a save or an order.
// Replay and continuous navigation share visibility checks and the same unit art.
import {movement,visible} from './engine.js'
import {contact} from './sight.js'
import {CYCLE} from './realtime.js'
const scenes=new WeakMap()
export function clearMotion(s){scenes.delete(s)}
const known=(s,x,y,team)=>visible(s,x,y)&&contact(s,{x,y,team})===2
function permitted(s,e){
 return e.visibility===2&&e.fromX!=null&&known(s,e.x,e.y,e.team)&&known(s,e.fromX,e.fromY,e.team)
}
export function advanceMotion(s,ms,events,reduced){
 if(reduced){clearMotion(s);return false}
 let scene=scenes.get(s)
 if(!scene){
  if(!events?.length)return false
  scenes.set(s,scene={moves:new Map(),clips:[]})
 }
 const {moves,clips}=scene
 for(const [id,m] of moves)if((m.age+=ms)>=m.duration)moves.delete(id)
 if(clips.length&&(clips[0].age+=ms)>=clips[0].duration)clips.shift()
 if(events?.length){
  const units=new Map(s.units.map(u=>[u.id,u])),burst=[]
  for(const e of events){
   if(e.type!=='move'){if(['hit','sunk','heal','capture','starlight'].includes(e.type))burst.push(e);continue}
   const u=units.get(e.unitId)
   if(!u||u.x!==e.x||u.y!==e.y||!permitted(s,e))continue
   let dx=e.fromX-e.x
   if(s.wrapX!==false)dx-=Math.round(dx/s.width)*s.width
   moves.set(u.id,{e,dx,dy:e.fromY-e.y,age:0,duration:Math.min(1100,CYCLE*.91/Math.max(1,movement(s,u)))})
  }
  if(burst.length){
   const last=clips.at(-1)
   // A dense fight should read as one exchange, and never queue long after play.
   if(last&&(last.age<155||clips.length>=2))last.events.push(...burst)
   else clips.push({events:burst,age:0,duration:900})
  }
 }
 if(!moves.size&&!clips.length)clearMotion(s)
 return true
}
export function offset(s,u){
 const m=scenes.get(s)?.moves.get(u.id)
 if(!m||m.e.x!==u.x||m.e.y!==u.y||!permitted(s,m.e))return
 const r=m.age/m.duration,t=(1-r)*(1-r)*(1+2*r)
 return {x:m.dx*t,y:m.dy*t}
}
export function activeClip(s){return scenes.get(s)?.clips[0]}
