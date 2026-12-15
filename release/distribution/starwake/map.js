import {activeClip,offset} from './motion.js'
import {domainMark} from './domain-art.js'
import {drawIso,emblem,labelHits} from './iso.js'
import {TYPES,path,visible,wrapX} from './engine.js'
import {contact} from './sight.js'
import {battleFX} from './effects.js'
import {orbitStatus} from './orbit.js'
const canvas=document.querySelector('#sea'), c=canvas.getContext('2d',{alpha:false})
export const cam={x:0,y:0,z:54,iso:false}
let current
const norm=x=>wrapX(current,x)
const nearX=x=>x+Math.round((cam.x-x)/current.width)*current.width
const clamp=(n,a,b)=>Math.min(b,Math.max(a,n)), hash=(x,y)=>((Math.imul(x,92837111)^Math.imul(y,689287499))>>>0)
const ink='#052343'
export const color=(s,id)=>s.houses?.[id]?.color||(['#38a9ff','#ff6557'][id]??'#ffdd73')
const sides=[[-1,0],[0,-1],[1,0],[0,1]]
let W,H,ratio,anim=0,started=0,fx=[],frame=0
export function size(){
 W=canvas.clientWidth;H=canvas.clientHeight;ratio=Math.min(2,devicePixelRatio||1)
 canvas.width=Math.round(W*ratio);canvas.height=Math.round(H*ratio)
 c.setTransform(ratio,0,0,ratio,0,0);c.imageSmoothingEnabled=false
}
export function focus(p,initial=false){
 if(!p)return
 if(initial)cam.z=Math.round(clamp(Math.min(W/11,H/14),32,70))
 cam.x=p.x+(initial&&W>=650?2:0);cam.y=p.y+(initial?2:0)+Math.min(.8,24/cam.z)
}
function delta(x,y){
 return cam.iso?[(x+2*y)/1.4/cam.z,(2*y-x)/1.4/cam.z]:[x/cam.z,y/cam.z]
}
export function dragBy(dx,dy){const [a,b]=delta(dx,dy);cam.x-=a;cam.y-=b}
export function toTile(x,y,click=false){
 if(click){
  const hit=labelHits.find(q=>Math.abs(x-q.x)<=q.hw&&Math.abs(y-q.y)<=q.hh)
  if(hit)return {x:hit.target.x,y:hit.target.y}
 }
 const [a,b]=delta(x-W/2,y-H/2);return {x:norm(Math.round(a+cam.x)),y:Math.round(b+cam.y)}}
export function zoom(k,x=W/2,y=H/2){
 const [a,b]=delta(x-W/2,y-H/2)
 cam.z=Math.round(clamp(cam.z*k,Math.max(10,Math.ceil(W/current.width)),96))
 const [d,e]=delta(x-W/2,y-H/2);cam.x+=a-d;cam.y+=b-e
}
const X=x=>Math.round(W/2+(x-cam.x)*cam.z),Y=y=>Math.round(H/2+(y-cam.y)*cam.z)
function rect(x,y,w,h,col){c.fillStyle=col;c.fillRect(x,y,w,h)}
function stamp(name,team,x,y,size){
 const d=Math.round(size);c.drawImage(emblem(current,name,team),Math.round(x-d/2),Math.round(y-d/2),d,d)
}
function label(str,x,y,col='#fff3bd',bg=ink,font=18,target){
 c.font=font+'px Pixel';c.textAlign='center';c.textBaseline='middle'
 const w=Math.ceil(c.measureText(str).width/2)+5,h=Math.ceil(font/2)
 if(target)labelHits.push({x,y,hw:w,hh:h,target})
 rect(x-w,y-h,w*2,h*2,bg);c.fillStyle=col;c.fillText(str,x,y+1)
}
function bracket(x,y,z,col){
 const a=Math.floor(z*.51),d=Math.floor(z*.25)
 for(const i of [-1,1])for(const j of [-1,1]){
  rect(x+i*a,y+j*a,-i*d,-j*4,col);rect(x+i*a,y+j*a,-i*4,-j*d,col)
 }
}
function sea(s,x,y,z){
 const nx=norm(x),i=y*s.width+nx,land=s.land[i],n=hash(nx,y),l=X(x-.5),t=Y(y-.5),cx=X(x),cy=Y(y)
 if(s.continuation&&!s.fog[i]){rect(l,t,z,z,'#103463');return}
 const near=(a,b)=>{const j=(y+b)*s.width+norm(nx+a);return y+b>=0&&y+b<s.height&&(s.continuation&&!s.fog[j]?land:s.land[j])}
 const coast=sides.some(([a,b])=>!!near(a,b)!==!!land)
 const known=s.fog[i]===2
 if(land){
  rect(l,t,z,z,'#6dbe60')
  // Beach bands meet the water on the four open edges.
  for(const [a,b] of sides)if(!near(a,b)){
   for(const [q,col] of [[.22,'#a0d46c'],[.155,'#ffe19b'],[.065,'#f1ad5f']]){
    const d=Math.max(1,Math.round(z*q))
    rect(l+(a>0?z-d:0),t+(b>0?z-d:0),a?d:z,b?d:z,col)
   }
  }
  if(z>=17){
   if(!sides.some(([a,b])=>near(a,b))) {
    rect(l,t,z,z,'#269fc1');stamp('island',-1,cx,cy,z)
   }else if(n%4!==0)stamp('island3',-1,cx,cy,z*(.57+.12*(n%3)))
   else{rect(cx-4,cy-4,6,3,'#9adb68');rect(cx-2,cy-7,2,3,'#9adb68')}
  }
 }else{
  const v=Math.sin(x*.36+y*.22)+Math.sin(y*.43-x*.27)+Math.sin(y*.6+x*.39)
  rect(l,t,z,z,coast?'#20afbc':v>1.8?'#1a99bb':v>.7?'#178fb6':v>-.6?'#1689b3':v>-1.65?'#1483ae':'#137eaa')
  if(coast)for(const [a,b] of sides)if(near(a,b)){
   for(const [q,col] of [[.30,'#37c6c3'],[.12,'#70ddd1'],[.04,'#c6f5df']]){
    const d=Math.max(1,Math.round(z*q))
    rect(l+(a>0?z-d:0),t+(b>0?z-d:0),a?d:z,b?d:z,col)
   }
  }
  if(z>17){
   if(n%31===3)stamp('reef',-1,cx,cy,z*.71)
   else if(n%73===0&&!coast)stamp('whale',-1,cx,cy,z*.94)
   else if(n%5===1)stamp('waves',-1,cx,cy,z*.7)
   else{
    const dx=l+Math.floor(z*(.14+(n%25)/40)),dy=t+Math.floor(z*(.14+(n%39)/52))
    rect(dx,dy,Math.max(2,Math.floor(z*.13)),2,'#61d9e076');rect(dx-4,dy+3,4,1,'#7edbe573')
   }
  }
 }
 if(!known)rect(l,t,z,z,s.fog[i]?'#0c35645e':'#082c5b87')
 if(z>=20){
  rect(l,t,z,1,'#032c501f');rect(l,t,1,z,'#032c501f')
  rect(l,t,2,2,'#e1f8fa3b')
 }
 if(nx===0)rect(l,t,2,z,'#ffdf7299')
 if(known&&s.owners&&s.owners[i]>=0){
  const team=s.owners[i], hue=color(s,team)
  rect(l,t,z,z,hue+'2b')
  for(const [a,b] of sides)if(s.fog[(y+b)*s.width+norm(nx+a)]!==2||s.owners[(y+b)*s.width+norm(nx+a)]!==team)
   rect(l+(a>0?z-2:0),t+(b>0?z-2:0),a?2:z,b?2:z,hue)
 }
}
let miniImage
export function world(s,el,full=false){
 const scale=Math.max(2,Math.ceil((full?880:440)/s.width)),w=scale*s.width,h=scale*s.height
 if(el.width!==w||el.height!==h){el.width=w;el.height=h;el.style.aspectRatio=s.width+'/'+s.height}
 const ctx=el.getContext('2d')
 if(!miniImage||miniImage.units!==s.units.length||miniImage.key!==s.land||miniImage.w!==w||miniImage.turn!==s.turn||miniImage.flare!==s.flare){
  const off=document.createElement('canvas');off.width=w;off.height=h
  const a=off.getContext('2d')
  for(let i=0;i<s.land.length;i++){
   a.fillStyle=s.continuation&&!s.fog[i]?'#103463':s.land[i]?(s.fog[i]===2?'#9cd46b':'#478673'):(s.fog[i]===2?'#1b94ba':'#0c537e')
   a.fillRect((i%s.width)*scale,Math.floor(i/s.width)*scale,scale,scale)
  }
  miniImage={units:s.units.length,key:s.land,w,turn:s.turn,flare:s.flare,off}
 }
 ctx.drawImage(miniImage.off,0,0)
 for(const t of [...s.towers.filter(t=>!s.continuation||s.fog[t.y*s.width+t.x]===2),...s.units.filter(u=>contact(s,u)>0)]){
  const anonymous='type' in t&&contact(s,t)===1
  const size=Math.max(t.name&&'value'in t?10:5,Math.round(scale*(t.home?1.5:.8)))
  const l=(t.x+.5)*scale-size/2,top=(t.y+.5)*scale-size/2
  ctx.fillStyle=ink;ctx.fillRect(l-1,top-1,size+2,size+2);ctx.fillStyle=anonymous?'#fff4ce':color(s,t.team);ctx.fillRect(l,top,size,size)
  if(!anonymous&&t.refit&&visible(s,t.x,t.y)){ctx.fillStyle='#ffdf69';ctx.fillRect(l,top-4,t.refit.remaining*4,3)}
 }
 if(s.era===3&&full){
  for(const t of orbitStatus(s).sectors){
   ctx.strokeStyle='#a4f5ff';ctx.lineWidth=2
   const a=(t.x+.5)*scale,b=(t.y+.5)*scale,r=(t.radius+.5)*scale
   for(const x of [a,a-w,a+w])ctx.strokeRect(x-r,b-r,r*2,r*2)
   ctx.font='28px Pixel';ctx.fillStyle='#fff3a3';ctx.textAlign='center'
   ctx.fillText(t.name,a,b-6)
  }
 }
 ctx.strokeStyle='#fff5be';ctx.lineWidth=3;ctx.strokeRect((cam.x+.5-W/2/cam.z)*scale,(cam.y+.5-H/2/cam.z)*scale,W/cam.z*scale,H/cam.z*scale)
}
export function stopAnimation(){cancelAnimationFrame(anim);fx=[];frame=0}
export function animate(events,render,duration=1600,force=false){
 cancelAnimationFrame(anim);started=performance.now();fx=events.filter(e=>['capture','sunk','hit','heal','starlight','move'].includes(e.type))
 if(!force&&matchMedia('(prefers-reduced-motion: reduce)').matches||!fx.length){fx=[];render();return}
 function tick(t){frame=Math.max(0,(t-started)/duration);if(frame>=1){fx=[];render();return}render();anim=requestAnimationFrame(tick)}
 anim=requestAnimationFrame(tick)
}
export function draw(s,members,goal,hover,spell){
 const clip=activeClip(s)
 renderBoard(s,members,goal,hover,spell,fx.length?fx:clip?.events??[],fx.length?frame:clip?clip.age/clip.duration:0)
}
function renderBoard(s,members,goal,hover,spell,fx,frame){
 const z=cam.z
 current=s;cam.x=((cam.x%s.width)+s.width)%s.width;cam.y=clamp(cam.y,0,s.height-1)
 if(cam.iso){drawIso(c,W,H,cam,s,members,goal,hover,spell,fx,frame);return inset(s)}
 rect(0,0,W,H,'#0b3f68')
 const left=Math.floor(cam.x-W/2/z-1),right=Math.ceil(cam.x+W/2/z+1)
 const top=Math.max(0,Math.floor(cam.y-H/2/z-1)),bottom=Math.min(s.height,Math.ceil(cam.y+H/2/z+1))
 for(let y=top;y<bottom;y++)for(let x=left;x<right;x++)sea(s,x,y,z)
 const on=p=>nearX(p.x)>=left-1&&nearX(p.x)<=right&&p.y>=top-1&&p.y<=bottom
 const battle=battleFX(c,s,z,fx,frame,false,emblem,visible)
 const units=s.units.filter(u=>on(u)&&contact(s,u)>0)
 labelHits.length=0
 const towerLabels=[]
 for(const t of s.towers.filter(t=>on(t)&&(!s.continuation||s.fog[t.y*s.width+t.x]===2))){
  const x=X(nearX(t.x)),y=Y(t.y),occupied=units.some(u=>u.x===t.x&&u.y===t.y)
  const r=t.home?1.23:1.03
  if(!occupied)stamp(t.base||(t.city?'city':t.home?'home':'tower'),t.team,x,y-z*.09,z*r)
  else stamp(t.base||(t.city?'city':t.home?'home':'tower'),t.team,x-z*.25,y-z*.35,z*.68)
  if(z>=28) towerLabels.push([t.name+(t.value>1?' +'+t.value:''),x,y+Math.round(z*.57),color(s,t.team),ink,z>=44?20:16,t])
  else rect(x-Math.ceil(z*.2),y+Math.round(z*.3),Math.ceil(z*.4),3,color(s,t.team))
 }
 if(goal){
  for(const u of members){
   const route=path(s,u,goal.x,goal.y)
   c.beginPath();c.moveTo(X(nearX(u.x)),Y(u.y))
   let prev=nearX(u.x)
   for(const p of route){
    if(s.continuation&&!s.fog[p.y*s.width+p.x])break
    const x=nearX(p.x)
    if(Math.abs(x-prev)>1)c.moveTo(X(x),Y(p.y));else c.lineTo(X(x),Y(p.y))
    prev=x
   }
   c.strokeStyle='#093257';c.lineWidth=5;c.stroke();c.setLineDash([6,6]);c.lineWidth=3;c.strokeStyle='#ffdf67';c.stroke();c.setLineDash([])
  }
  bracket(X(nearX(goal.x)),Y(goal.y),z,'#ffdf69')
 }
 for(const u of units){
  let x=X(nearX(u.x)),y=Y(u.y)
  if(contact(s,u)===1){stamp('contact',-1,x,y,z*.89);continue}
  const move=battle.move(u),live=offset(s,u)
  if(live){
   x+=Math.round(live.x*z);y+=Math.round(live.y*z)
   labelHits.unshift({target:u,x,y,hw:z*.34,hh:z*.34})
  }else if(move&&frame<.44){
   const t=(1-frame/.44)**2,dx=move.fromX-u.x
   x+=Math.round((dx-Math.round(dx/s.width)*s.width)*z*t);y+=Math.round((move.fromY-u.y)*z*t)
  }
  const selected=members.includes(u)
  if(selected){
   rect(x-Math.floor(z/2),y-Math.floor(z/2),z,z,'#ffee7d35')
   bracket(x,y,z,'#ffe574')
  }
  battle.unit(u,x,y-z*.06,z*1.05)
  if(u.refit&&visible(s,u.x,u.y)){
   const top=y-z*.52
   rect(x-10,top-2,20,9,ink)
   for(let n=0;n<u.refit.remaining;n++)rect(x-7+n*8,top,6,5,'#ffdf69')
  }
  domainMark(c,u,x,y,z,selected,selected&&members.length===1)
  const shown=battle.vitals(u)
  const w=Math.round(z*.63),l=x-Math.floor(w/2),a=y+Math.floor(z*.34)
  if(shown.armor>0){rect(l-2,a-6,w+4,5,ink);rect(l,a-5,w*shown.armor/u.maxArmor,3,'#9df6ff')}
  rect(l-2,a-2,w+4,7,ink);rect(l,a,w,3,'#852f39');rect(l,a,Math.ceil(w*shown.hp/(u.maxHp||TYPES[u.type].hp)),3,color(s,u.team))
 }
 for(const args of towerLabels)label(...args)
 if(hover&&on(hover)){
  bracket(X(nearX(hover.x)),Y(hover.y),z,'#c1faff')
  if(spell)rect(X(nearX(hover.x)-2.5),Y(hover.y-2.5),z*5,z*5,'#ffd25666')
 }
 battle.draw((e,fn)=>{if(on(e))fn(X(nearX(e.x)),Y(e.y))})
 inset(s)
}
function inset(s){
 const mini=document.getElementById('mini')
 if(mini.offsetWidth)world(s,mini)
 document.getElementById('coords').textContent=s.width+' × '+s.height+'  ·  '+norm(Math.round(cam.x))+', '+Math.round(cam.y)
}
