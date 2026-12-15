// A visible exchange is a replay of the rules log. This file never mutates the
// game, queries hidden units or rolls new results. The canvas owns its clock.
import type { Cell, Clash, Game, Unit } from './rules.ts'
import { playerTint, type Pigment } from './doctrine.ts'
import { motor, parked, pivot as hub } from './landModels.ts'
import { bearingOnBoard, type Headings } from './headings.ts'
import type { ActionSound } from './sound.ts'

type C = CanvasRenderingContext2D
type Point = {x:number;y:number}
const navy='#0a1d39',steel='#425878',ivory='#fff5ce',gold='#ffbd37'
const clamp = (v:number) => Math.max(0,Math.min(1,v))
const ease = (x:number) => {const u=clamp(x);return u*u*(3-2*u)}
const mix = (a:number,b:number,u:number)=>a+(b-a)*u
const blend = (a:Point,b:Point,u:number)=>({x:mix(a.x,b.x,u),y:mix(a.y,b.y,u)})
const turn = (a:number,b:number,t:number)=>a+Math.atan2(Math.sin(b-a),Math.cos(b-a))*t
const bearing = (p:Point,q:Point)=>Math.atan2((q.y-p.y)/.6,q.x-p.x)
const rect = (c:C,x:number,y:number,w:number,h:number,ink:string) => {
 c.fillStyle=ink;c.fillRect(Math.round(x),Math.round(y),w,h)
}
function line(c:C,a:Point,b:Point,size:number,ink:string) {
 const n=Math.ceil(Math.max(Math.abs(a.x-b.x),Math.abs(a.y-b.y)))||1
 for(let j=0;j<=n;j++)rect(c,mix(a.x,b.x,j/n)-size/2,mix(a.y,b.y,j/n)-size/2,size,size,ink)
}
function oval(c:C,x:number,y:number,rx:number,ry:number,ink:string) {
 for(let j=-Math.floor(ry);j<=ry;j++){
  const w=Math.round(rx*Math.sqrt(Math.max(0,1-j*j/(ry*ry))))
  rect(c,x-w,y+j,2*w+1,1,ink)
 }
}
function vector(a:number,r:number) { return {x:Math.cos(a)*r,y:Math.sin(a)*r*.58} }
const add=(a:Point,b:Point)=>({x:a.x+b.x,y:a.y+b.y})
// Cache the short spin and recoil cycle. This bounds texture memory even
// in a long match and keeps stationary frames off the model rasterizer.
const frames = new Map<string, HTMLCanvasElement>()
function drawTank(c:C,p:Pigment,h:number,a:number,kick:number,part:'whole'|'base'|'cap') {
 const angle=Math.round(a*48)/48,offset=Math.round(kick*2)/2
 const key=[p.doctrine,p.color,p.shadow,h,angle,offset,part].join('/')
 let frame=frames.get(key)
 if(!frame) {
   frame=motor(p,'tank',h,angle,offset,part)
   if(frames.size>=80)frames.delete(frames.keys().next().value!)
   frames.set(key,frame)
 }
 c.drawImage(frame,-frame.width/4,-32,frame.width/2,48)
}
type Arc={at:number;from:Point;to:Point;duration:number}
type Pose={at:number;until:number;a:number}
type Piece={
 id:number;old:Unit;initial:Point;final?:Point;start:number;end:number;
 hp:number;max:number;ink:Pigment;arcs:Arc[];poses:Pose[];gone?:number;seed:number
}
type Beat={at:number;land:number;a:Piece;b:Piece;amount:number;guard:boolean;reply:boolean;seed:number}
type Cue={at:number;action:ActionSound;sent:boolean}
const addArc=(p:Piece,start:number,from:Point,to:Point,duration:number)=>{
 if(from.x===to.x&&from.y===to.y)return 0
 p.arcs.push({at:start,from,to,duration});return duration
}
function locate(p:Piece,t:number) {
 let pt={...p.initial}
 for(const arc of p.arcs) {
  if(t<arc.at)break
  const u=ease((t-arc.at)/arc.duration)
  pt=blend(arc.from,arc.to,u);pt.y-=Math.sin(Math.PI*u)*6
 }
 return pt
}
function poseAt(p:Piece,t:number,duration:number) {
 const h=t>=duration-210?p.end:p.start
 let angle=parked(p.start)
 for(const v of p.poses){
  if(t<v.at)break
  angle=turn(angle,v.a,ease((t-v.at)/(v.until-v.at)))
 }
 return {h,a:turn(angle,parked(p.end),ease((t-duration+290)/270))}
}
function flicker(seed:number) {
 let n=(seed+1)>>>0
 return ()=>{n=(Math.imul(n,1664525)+1013904223)>>>0;return n/4294967296}
}
function burst(c:C,point:Point,u:number,seed:number,color:string,wreck=false) {
 if(u<0||u>=1)return
 const rng=flicker(seed),r=wreck?17:9
 c.save();c.translate(point.x,point.y)
 if(u<.4){
  const flash=Math.sin(Math.PI*Math.sqrt(u/.4))
  oval(c,0,0,Math.max(1,r*flash),Math.max(1,r*.76*flash),'#ff743c')
  oval(c,0,0,Math.max(1,r*.73*flash),Math.max(1,r*.53*flash),color)
  oval(c,0,0,Math.max(1,r*.43*flash),Math.max(1,r*.33*flash),'#fff9dc')
 }
 for(let i=0;i<(wreck?24:11);i++){
  const theta=rng()*Math.PI*2,speed=(.65+rng()*1.6)*r
  const v=clamp((u-rng()*.08)*1.23)
  const x=Math.cos(theta)*(speed*v+2),y=(Math.sin(theta)*.9-.75)*speed*v + .95*speed*v*v
  const size=1+Math.round((1-v)*rng()*(wreck?4:2))
  c.globalAlpha=1-ease((v-.42)/.58)
  rect(c,x,y,size,size,i%4===0?ivory:i%4===1?color:i%4===2?gold:wreck?steel:'#fff')
 }
 c.restore()
}
function breakup(c:C,p:Piece,at:Point,u:number,a:number) {
 if(u<=0||u>=1)return
 const random=flicker(p.seed*1567+p.id*29)
 const side=random()>.5?-1:1
 const reach=side*(18+random()*14)
 const lift=20+random()*16
 const drift=random()*12+6
 c.save();c.translate(at.x,at.y)
 for(let i=0;i<7;i++){
  const d=clamp((u-.06-i*.05)*1.7),cloud=2+5*d
  if(d<=0)continue
  c.globalAlpha=(.72-.60*d)*(1-ease((u-.64)/.32))
  oval(c,(random()-.5)*(9+15*d)+side*drift*d,-d*(22+random()*16),cloud,cloud,i%2?'#32405f':'#69768e')
 }
 const t=clamp(u/.84)
 const x=reach*t,y=11*t-4*lift*t*(1-t)
 c.globalAlpha=(1-ease((u-.59)/.4))
 oval(c,x,16,7-t*2,2,'#061d4680')
 c.translate(x,y);c.scale(1-.45*t,1-.42*t);c.rotate(side*t*(3+2*random()))
 const pivot=hub(p.end)
 c.translate(-pivot.x,-pivot.y)
 drawTank(c,p.ink,p.end,a+side*t*3,0,'cap')
 c.restore()
}
function pop(c:C,at:Point,label:string,color:string,t:number) {
 if(t<0||t>1)return
 c.save()
 c.globalAlpha=1-ease((t-.68)/.32)
 c.font='14px "Jersey 10", monospace';c.textAlign='center';c.textBaseline='middle'
 const w=Math.ceil(c.measureText(label).width/2)+4
 const x=Math.round(at.x),y=Math.round(at.y-26-10*ease(t))
 rect(c,x-w,y-8,w*2,16,'#061a39f5');rect(c,x-w,y+7,w*2,2,color)
 c.fillStyle=color;c.fillText(label,x,y)
 c.restore()
}
export class TankScene {
 pieces=new Map<number,Piece>()
 beats:Beat[]=[]
 cues:Cue[]=[]
 duration=0
 cells=new Set<number>()
 start:number
 constructor(start:number){this.start=start}
 get active(){return this.pieces.size>0}
 static make(old:Game,next:Game,records:Clash[],shown:Set<number>,previous:Set<number>,headings:Headings,
    point:(a:Cell)=>Point,max:(g:Game,u:Unit)=>number,now:number){
  // Only play exchanges whose cast is known before and after the change.
  // On a stale view, an unseen participant or rapid mixed orders, use the
  // existing compact feedback rather than invent an ending.
  if(!records.length||records.length>4||records.some(e=>e.attacker!=='tank'||e.defender!=='tank'))return
  const scene=new TankScene(now)
  const get=(id:number)=>{
   const found=scene.pieces.get(id)
   if(found)return found
   const u=old.units.find(v=>v.id===id),end=next.units.find(v=>v.id===id)
   if(!u||u.kind!=='tank'||!previous.has(u.at)||!shown.has(u.at)||old.cells[u.at].terrain==='sea')return
   if(end&&(!shown.has(end.at)||next.cells[end.at].terrain==='sea'))return
   const start=headings.get(u)
   const piece:Piece={id,initial:point(old.cells[u.at]),final:end&&point(next.cells[end.at]),old:u,
    start,end:start,hp:u.hp,max:max(old,u),ink:playerTint(old,u.p),arcs:[],poses:[],seed:0}
   scene.pieces.set(id,piece);scene.cells.add(u.at)
   return piece
  }
  let at=0
  for(const x of records){
   const a=get(x.unit),b=get(x.other)
   if(!a||!b||a.gone!==undefined||b.gone!==undefined||!shown.has(x.from)||!shown.has(x.to))return
   if(next.cells[x.from].terrain==='sea'||next.cells[x.to].terrain==='sea')return
   const A=point(next.cells[x.from]),B=point(next.cells[x.to])
   scene.cells.add(x.from);scene.cells.add(x.to)
   const direction=bearingOnBoard(next.cells[x.from],next.cells[x.to])
   a.end=direction;b.end=(direction+4)%8
   const lead=addArc(a,at,locate(a,at),A,280)
   if(Math.hypot(locate(b,at).x-B.x,locate(b,at).y-B.y)>1)return
   at+=lead
   a.poses.push({at,until:at+320,a:bearing(A,B)})
   b.poses.push({at:at+80,until:at+480,a:bearing(B,A)})
   at+=365
   const beat=(who:Piece,other:Piece,n:number,reply:boolean)=>{
    const land=at+260
    const seed=(x.seq*137+x.from*251+x.other*31+x.to*17+old.turn*97)>>>0
    other.hp-=n
    if(other.hp===0){other.gone=land;other.seed=seed}
    scene.beats.push({at,land,a:who,b:other,amount:n,guard:!reply&&x.guard,reply,seed})
    at+=530
   }
   scene.cues.push({at,sent:false,action:{type:'clash',clash:x,pan:Math.sign(A.x-B.x)*.75,duration:1000}})
   beat(a,b,x.hit,false)
   if(x.back)beat(b,a,x.back,true)
   if(b.gone&&a.final&&a.final.x===B.x&&a.final.y===B.y){
     addArc(a,b.gone+460,A,B,390)
   }
  }
  scene.duration=Math.max(at+360,...[...scene.pieces.values()].map(p=>(p.gone??0)+1100))
  for(const piece of scene.pieces.values()){
   const end=next.units.find(v=>v.id===piece.id)
   if((end?.hp??0)!==piece.hp||!!end!==!piece.gone)return
   if(end){
    const dest=point(next.cells[end.at]),last=locate(piece,scene.duration)
    if(dest.x!==last.x||dest.y!==last.y)return
   }
  }
  return scene
 }
 draw(ctx:C,now:number,cue?: (a:ActionSound)=>void){
  const t=now-this.start
  for(const c of this.cues){
   if(!c.sent&&t>=c.at){c.sent=true;if(t-c.at<100)cue?.(c.action)}
  }
  const parts=[...this.pieces.values()].map(p=>{
   const pt=locate(p,t),{h,a}=poseAt(p,t,this.duration)
   const age=t-(p.gone??Infinity)
   let kick=0,health=p.old.hp
   for(const b of this.beats){
    const f=t-b.at,hit=t-b.land
    if(p===b.a&&f>=0&&f<220){
     kick=4*Math.sin(Math.PI*Math.sqrt(f/220))
     const off=vector(a,kick*.8);pt.x-=off.x;pt.y-=off.y
    }
    if(p===b.b&&hit>=0){
     health-=b.amount
     if(hit<195)pt.x+=Math.cos(hit*.088)*3*(1-hit/195)
    }
   }
   return {p,at:pt,h,a,kick,age,health,top:add(pt,hub(h))}
  }).sort((a,b)=>b.age-a.age||a.at.y-b.at.y)
  for(const {p,at,h,a,kick,age,health} of parts){
   if(age>=520)continue
   ctx.save();ctx.translate(Math.round(at.x),Math.round(at.y))
   if(age>=0)ctx.globalAlpha=1-ease((age-120)/400)
   drawTank(ctx,p.ink,h,a,kick,age>=0?'base':'whole')
   if(health>0){
    rect(ctx,-14,11,28,6,navy)
    const width=Math.ceil(26*health/p.max)
    rect(ctx,-13,12,width,4,p.ink.color);rect(ctx,-13,15,width,1,p.ink.shadow)
   }
   ctx.restore()
  }
  for(const {p,age,top,a} of parts)if(age>=0)breakup(ctx,p,top,age/1050,a)
  for(const beat of this.beats){
   const f=t-beat.at,hit=t-beat.land
   if(f<0||hit>900)continue
   const left=parts.find(v=>v.p===beat.a)!,right=parts.find(v=>v.p===beat.b)!
   const origin=add(left.top,vector(left.a,19.84-left.kick)),dest=right.top
   const finish=beat.b.gone===beat.land
   if(f<210)burst(ctx,origin,f/210,beat.seed,gold)
   if(hit<0){
     const p=f/(beat.land-beat.at)
     for(let i=5;i>=0;i--){
      const v=clamp(p-.07*i),m=blend(origin,dest,v)
      rect(ctx,m.x-1,m.y-1-Math.sin(Math.PI*v)*3,3,3,i?i>2?'#ff9b38ad':gold:ivory)
     }
   }else{
     burst(ctx,dest,hit/(finish?725:380),beat.seed+97,beat.guard?'#83efff':gold,finish)
     // Place the number above its own source tile, never on moving debris.
     pop(ctx,{x:dest.x,y:dest.y-2},(beat.reply?'Reply ':beat.guard?'Guard ':'')+'−'+beat.amount,
       beat.reply?'#ffc27b':beat.guard?'#94fffe':ivory,hit/560)
   }
  }
 }
}
