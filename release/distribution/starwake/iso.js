import {domainMark} from './domain-art.js'
import {TYPES,path,visible} from './engine.js'
import {sprite} from './art.js'
import {contact} from './sight.js'
import {offset} from './motion.js'
import {battleFX} from './effects.js'
import {paintEarth,paintWild} from './terrain/terrainArt.ts'

const ink='#062544', gold='#ffdf69'
const mod=(x,w)=>((x%w)+w)%w
const hash=(x,y)=>(Math.imul(x,92837111)^Math.imul(y,689287499))>>>0
const color=(s,id)=>s.houses?.[id]?.color||(['#38a9ff','#ff6557'][id]??'#ffdd73')
const tiles=new Map(), flags=new Map()
export const labelHits=[]
const edges=[[0,-1],[1,0],[0,1],[-1,0]]
const corners=[[0,-1],[1,0],[0,1],[-1,0]]

// Sprite pixels rise above the tile they belong to. Compress the opaque
// silhouette into strips once, so a tap on a mast selects the ship while
// transparent corners still reach the water or a neighboring unit.
const masks=new WeakMap()
function hitStrips(kind,team){
 const art=sprite(kind,team>0?1:team)
 if(masks.has(art))return masks.get(art)
 const strips=[],w=art.width,h=art.height
 const rgba=art.getContext('2d').getImageData(0,0,w,h).data
 for(let y=0;y<h;y+=4){
  let lo=w,hi=-1
  for(let j=y;j<Math.min(y+4,h);j++)for(let x=0;x<w;x++){
   if(rgba[(j*w+x)*4+3]<150)continue
   lo=Math.min(lo,x);hi=Math.max(hi,x)
  }
  if(hi>=lo)strips.push([(lo+hi+1)/(2*w)-.5,(y+2)/h-.5,(hi-lo+1)/(2*w),2/h])
 }
 masks.set(art,strips)
 return strips
}

// Reuse the original 80 × 48 Crownshoal art, including shoreline pixels,
// while projecting the board on Starwake's 2:1 diamond grid.
function tile(terrain,depth,coast,variant,fog,biome){
 const key=terrain+'/'+depth+'/'+coast+'/'+variant+'/'+fog+'/'+biome
 if(tiles.has(key))return tiles.get(key)
 const a=document.createElement('canvas')
 a.width=82;a.height=88
 const c=a.getContext('2d')
 c.translate(41,59)
 const height=terrain==='sea'?0:terrain==='hill'?11:6
 const cell={terrain,height,depth,coast,biome}
 let seed=variant*137+17
 const rng=()=>((seed=Math.imul(seed,1664525)+1013904223)>>>0)/4294967296
 paintEarth(c,cell,rng)
 c.translate(0,-height)
 paintWild(c,cell,rng)
 if(fog!==2){
  c.globalCompositeOperation='source-atop'
  c.fillStyle=fog?'#0b305b76':'#08234f9c'
  c.fillRect(-41,-59,82,100)
 }
 if(tiles.size>=384)tiles.delete(tiles.keys().next().value)
 tiles.set(key,a)
 return a
}

// Only replace the three house pigments in Starwake's source sprites.
export function emblem(s,kind,team){
 const base=sprite(kind,team>0?1:team),hue=s.houses?.[team]?.color
 if(team<0||!/^#[0-9a-f]{6}$/i.test(hue))return base
 const key=kind+'/'+hue+'/'+(team>0)
 if(flags.has(key))return flags.get(key)
 const a=document.createElement('canvas')
 a.width=a.height=48
 const c=a.getContext('2d')
 c.drawImage(base,0,0)
 const img=c.getImageData(0,0,48,48),p=img.data
 const tones=team?[0xef384a,0xff9271,0x971f48]:[0x1561ea,0x54bcff,0x203896]
 const rgb=[1,3,5].map(i=>parseInt(hue.slice(i,i+2),16))
 for(let i=0;i<p.length;i+=4){
  const t=tones.indexOf((p[i]<<16)|(p[i+1]<<8)|p[i+2])
  if(t>=0)for(let j=0;j<3;j++)p[i+j]=t===0?rgb[j]:t===1?rgb[j]*.56+112:rgb[j]*.56
 }
 c.putImageData(img,0,0)
 if(flags.size>=256)flags.delete(flags.keys().next().value)
 flags.set(key,a)
 return a
}

// At atlas zoom a pixel per cell is sufficient. Project it with the same
// affine transform as the actors instead of blitting 25,000 tiny sprites.
let atlas
function overview(c,s,a,b,reach,cam,X,Y,owner,seen,wrap){
 const {width:w,height:h}=s
 if(!atlas||atlas.width!==w||atlas.height!==h){
  atlas=document.createElement('canvas')
  atlas.width=w;atlas.height=h
 }
 const g=atlas.getContext('2d'),image=g.createImageData(w,h),p=image.data
 const teams=new Map()
 for(let i=0;i<w*h;i++){
  if(!seen(i))continue
  const terrain=s.terrain?.[i]
  const rgb=!s.land[i]?0x197fbb:terrain==='hill'?0xb0a8a4:terrain==='wood'?0x43a26d:0xa1d765
  const team=owner(i)
  if(team>=0&&!teams.has(team))teams.set(team,parseInt(color(s,team).slice(1),16))
  const hue=teams.get(team)
  const amount=s.fog[i]===2?1:s.fog[i] ? .57 : .37
  for(let j=0;j<3;j++){
   const shift=16-j*8,base=rgb>>shift&255
   const value=team<0?base:base*.44+(hue>>shift&255)*.56
   p[4*i+j]=value*amount+((0x08234f>>shift)&255)*(1-amount)
  }
  p[4*i+3]=255
 }
 g.putImageData(image,0,0)
 c.save()
 c.transform(a,b,-a,b,X(-.5,-.5),Y(-.5,-.5))
 const lo=wrap?Math.floor((cam.x-reach)/w):0,hi=wrap?Math.floor((cam.x+reach)/w):0
 for(let k=lo;k<=hi;k++)c.drawImage(atlas,k*w,0)
 c.restore()
}

// Screen-space chart paper. No world data, including the map seed, is
// sampled here, so unexplored coastlines remain completely concealed.
let paper
function uncharted(c,W,H){
 if(!paper){
  paper=document.createElement('canvas')
  paper.width=512;paper.height=256
  const g=paper.getContext('2d')
  g.fillStyle='#092b50';g.fillRect(0,0,512,256)
  g.strokeStyle='#174168';g.lineWidth=.8
  g.beginPath()
  for(let j=-2;j<5;j++){
   g.moveTo(0,128*j);g.lineTo(512,128*j+256)
   g.moveTo(0,128*j);g.lineTo(512,128*j-256)
  }
  g.stroke()
  for(let y=0;y<4;y++)for(let x=0;x<4;x++){
   const px=x*128,py=y*64
   if((x+y)%2===0){
    g.fillStyle='#26587b';g.fillRect(px-2,py,5,1);g.fillRect(px,py-2,1,5)
   }
   const n=hash(x+23,y+14)
   const u=px+12+n%100,v=py+10+(n>>>8)%40
   g.fillStyle='#1c476a';g.fillRect(u,v,3,1)
   if(n%3===1){
    g.fillRect(u+3,v-1,5,1);g.fillRect(u+8,v,4,1)
    g.fillRect(u-4,v+4,6,1)
   }else if(n%3===2)g.fillRect(u+1,v-1,1,3)
  }
 }
 c.fillStyle=c.createPattern(paper,'repeat');c.fillRect(0,0,W,H)
}

export function drawIso(c,W,H,cam,s,members=[],goal,hover,spell,fx=[],frame=0){
 labelHits.length=0
 const {width:w,height:h}=s,z=cam.z,a=z*.7,b=z*.35
 const wrap=s.wrapX!==false
 const X=(x,y)=>W/2+(x-y-cam.x+cam.y)*a
 const Y=(x,y)=>H/2+(x+y-cam.x-cam.y)*b
 const delta=d=>wrap?mod(d+w/2,w)-w/2:d
 const index=(x,y)=>y*w+mod(x,w)
 const seen=i=>!s.continuation||s.fog[i]>0
 const owner=i=>s.continuation&&s.fog[i]!==2?-1:s.owners?.[i]??-1
 const rect=(x,y,width,height,col)=>{
  c.fillStyle=col;c.fillRect(Math.round(x),Math.round(y),Math.round(width),Math.round(height))
 }
 const stamp=(kind,team,x,y,size)=>{
  const d=Math.round(size)
  c.drawImage(emblem(s,kind,team),Math.round(x-d/2),Math.round(y-d/2),d,d)
 }
 function diamond(x,y,scale=1){
  c.beginPath();c.moveTo(x,y-b*scale);c.lineTo(x+a*scale,y)
  c.lineTo(x,y+b*scale);c.lineTo(x-a*scale,y);c.closePath()
 }
 function ring(x,y,hue,scale=1){
  diamond(x,y,scale);c.fillStyle=hue+'33';c.fill()
  c.strokeStyle=ink;c.lineWidth=z<22?3:5;c.stroke()
  c.strokeStyle=hue;c.lineWidth=z<22?1.5:3;c.stroke()
 }
 // Do not collapse wrapped copies when the viewport spans more than a world.
 const reach=W/(4*a)+H/(4*b)+4
 function copies(p,fn,extra=0){
  const start=wrap?Math.ceil((cam.x-reach-extra-p.x)/w):0
  const end=wrap?Math.floor((cam.x+reach+extra-p.x)/w):0
  for(let k=start;k<=end;k++){
   const x=p.x+k*w
   const px=X(x,p.y),py=Y(x,p.y)
   if(extra||px>=-z*2&&px<=W+z*2&&py>=-z*2&&py<=H+z*2)fn(px,py,x)
  }
 }
 c.save()
 c.imageSmoothingEnabled=false
 c.lineJoin='round'
 if(s.continuation)uncharted(c,W,H)
 else rect(0,0,W,H,'#0a3558')
 // Traverse visible diagonals back to front. Vertical bounds include tall peaks.
 const row=cam.x+cam.y,col=cam.x-cam.y
 const top=Math.floor(row-H/(2*b)-2),bottom=Math.ceil(row+H/(2*b)+3)
 const left=col-W/(2*a)-1,right=col+W/(2*a)+1
 const tw=Math.ceil(2*a*82/80)+1,th=Math.ceil(2*b*88/48)+1
 if(z<17)overview(c,s,a,b,reach,cam,X,Y,owner,seen,wrap)
 else for(let r=top;r<=bottom;r++){
  const lo=Math.max(r-h+1,Math.ceil((r+left)/2),wrap?-Infinity:0)
  const hi=Math.min(r,Math.floor((r+right)/2),wrap?Infinity:w-1)
  const py=Y(0,r)
  for(let x=lo;x<=hi;x++){
   const y=r-x,q=mod(x,w),i=y*w+q
   if(!seen(i))continue
   const px=X(x,y),n=hash(q,y),land=!!s.land[i]
   const kind=s.terrain?.[i]||(land?(n%11<3?'wood':n%11===6?'hill':'grass'):'sea'),team=owner(i)
   let coast=0,border=0
   for(let j=0;j<4;j++){
    const dx=q+edges[j][0],dy=y+edges[j][1],k=index(dx,dy)
    const outside=dy<0||dy>=h||(!wrap&&(dx<0||dx>=w))
    if(!outside&&seen(k)&&!!s.land[k]!==land)coast|=1<<j
    if(team>=0&&(outside||owner(k)!==team))border|=1<<j
   }
   const depth=land||coast?0:Math.sin(q*.31+y*.23)+Math.cos(y*.37-q*.22)>.9?1:
    Math.sin(q*.19+y*.31)<-.65?3:2
   const biome='meadow'
   const img=tile(kind,depth,coast,coast?0:n%5,s.fog[i],biome)
   c.drawImage(img,Math.round(px-tw/2),Math.round(py-th*59/88),tw,th)
   if(z>=25&&!land&&s.fog[i]===2&&!coast){
    if(n%109===3)stamp('whale',-1,px,py,.8*z)
    else if(n%41===7)stamp('reef',-1,px,py,.6*z)
   }
   if(team>=0){
    const hue=color(s,team),cy=py-b*(land?kind==='hill' ? .45 : .25:0)
    diamond(px,cy);c.fillStyle=hue+'32';c.fill()
    if(border){
     c.beginPath()
     for(let j=0;j<4;j++)if(border&(1<<j)){
      const v=corners[j],u=corners[(j+1)%4]
      c.moveTo(px+v[0]*a,cy+v[1]*b);c.lineTo(px+u[0]*a,cy+u[1]*b)
     }
     c.strokeStyle=hue;c.lineWidth=z<20?1:2.5;c.stroke()
    }
   }
  }
 }
 if(goal){
  for(const u of members){
   const route=path(s,u,goal.x,goal.y)
   copies(u,(px,py,x)=>{
    c.beginPath();c.moveTo(px,py)
    for(const p of route){
     if(!seen(index(p.x,p.y)))break
     x+=delta(p.x-x)
     c.lineTo(X(x,p.y),Y(x,p.y))
    }
    c.strokeStyle=ink;c.lineWidth=5;c.stroke()
    c.setLineDash([6,6]);c.strokeStyle=gold;c.lineWidth=3;c.stroke();c.setLineDash([])
   },route.length+1)
  }
  copies(goal,(x,y)=>ring(x,y,gold))
 }
 const battle=battleFX(c,s,z,fx,frame,true,emblem,visible)
 const units=s.units.filter(u=>contact(s,u)>0&&seen(index(u.x,u.y)))
 const occupied=new Set(units.map(u=>index(u.x,u.y)))
 const towns=new Set(),labels=[],actors=[],bars=[]
 const compact=z<26
 function pip(x,y,team,city,selected=false){
  const size=Math.max(2,Math.round(z*(city ? .28 : .19)))
  const px=Math.round(x),py=Math.round(y),hue=color(s,team)
  if(city){
   rect(px-size-1,py-size-1,2*size+3,2*size+3,ink)
   rect(px-size,py-size,2*size+1,2*size+1,'#fff1bb')
   rect(px-size+1,py-size+1,2*size-1,2*size-1,hue)
  }else{
   c.beginPath();c.arc(px,py,size,0,Math.PI*2)
   c.strokeStyle=selected?gold:ink;c.lineWidth=selected?4:2.5;c.stroke()
   c.fillStyle=hue;c.fill()
  }
 }
 for(const t of s.towers){
  const i=index(t.x,t.y)
  if(!seen(i)||s.continuation&&t.team>0&&!visible(s,t.x,t.y))continue
  towns.add(i)
  copies(t,(x,y)=>{
   const busy=occupied.has(i)
   if(compact){pip(x-(busy ? .22*z : 0),y,t.team,true);return}
   actors.push({target:t,kind:t.base||(t.city?'city':t.home?'home':'tower'),team:t.team,
    x:x-(busy ? .27*z : 0),y:y-(busy ? .33 : .22)*z,size:z*(busy ? .73 : t.home ? 1.13 : .96),depth:y-1})
   if(z>=28)labels.push({target:t,x,y:y+z*(busy ? .36 : .25)+9,str:t.name+(t.value>1?' +'+t.value:''),hue:color(s,t.team),
    priority:hover&&hover.x===t.x&&hover.y===t.y?4:t.team===0?3:t.home?2:1})
   else rect(x-z*.2,y+z*.2,z*.4,3,color(s,t.team))
  })
 }
 for(const u of units){
  const busy=towns.has(index(u.x,u.y)),selected=members.includes(u)
  if(contact(s,u)===1){
   copies(u,(x,y)=>{actors.push({target:{x:u.x,y:u.y},kind:'contact',team:-1,x,y:y-z*.12,size:Math.max(12,z*.86),depth:y})})
   continue
  }
  // Give adjacent crews breathing room. Only displayed neighbors count,
  // so a hidden rival cannot subtly change the size of a known sprite.
  const crowded=!compact&&edges.reduce((n,[dx,dy])=>n+Number(occupied.has(index(u.x+dx,u.y+dy))),0)>=2
  const move=frame<.44&&battle.move(u),live=offset(s,u)
  copies(u,(x,y)=>{
   if(live){x+=(live.x-live.y)*a;y+=(live.x+live.y)*b}
   else if(move){
    const t=(1-frame/.44)**2,dx=delta(move.fromX-u.x),dy=move.fromY-u.y
    x+=(dx-dy)*a*t;y+=(dx+dy)*b*t
   }
   if(selected)ring(x,y,gold)
   if(busy)x+=.22*z
   if(compact){
    pip(x,y,u.team,false,selected)
    domainMark(c,u,x,y,z,selected,selected&&members.length===1)
    if(u.refit&&visible(s,u.x,u.y))rect(x-3,y-7,u.refit.remaining*3,2,gold)
    return
   }
   actors.push({u,kind:u.artKey||u.type,team:u.team,x,y:y-z*.11,size:z*(crowded ? .75 : busy ? .81 : .93),depth:y})
   bars.push({x,y:y+z*(crowded ? .18 : .24),u,selected,crowded})
  })
 }
 actors.sort((p,q)=>p.depth-q.depth)
 for(const v of actors)v.u?battle.unit(v.u,v.x,v.y,v.size):stamp(v.kind,v.team,v.x,v.y,v.size)
 const blocks=[]
 for(const {x,y,u,selected,crowded} of bars){
  const shown=battle.vitals(u)
  const width=Math.ceil(z*(crowded ? .46 : .56)),l=x-width/2,hp=shown.hp/(u.maxHp||TYPES[u.type].hp),thick=z<23?2:3
  if(shown.armor>0){
   rect(l-1,y-5,width+2,5,ink);rect(l,y-4,width*shown.armor/u.maxArmor,3,'#a6ecff')
  }
  rect(l-1,y-1,width+2,thick+2,selected?gold:ink)
  rect(l,y,width,thick,'#852f39');rect(l,y,width*hp,thick,color(s,u.team))
  if(u.refit&&visible(s,u.x,u.y)){
   const top=y-z*.66
   rect(x-10,top-2,20,9,ink)
   for(let n=0;n<u.refit.remaining;n++)rect(x-7+n*8,top,6,5,gold)
  }
  domainMark(c,u,x,y-z*(crowded ? .18 : .24),z,selected,selected&&members.length===1)
  blocks.push([x,y-z*.37,z*.34,z*.42])
 }
 if(members.length===1)for(const {x,y,selected} of bars)if(selected){
  const top=y-z*.90
  for(let j=0;j<4;j++){
   const w=9-j*2
   rect(x-w-2,top+j*3-1,2*w+4,6,ink)
  }
  for(let j=0;j<4;j++){
   const w=9-j*2
   rect(x-w,top+j*3,2*w,3,gold)
  }
 }
 c.textAlign='center';c.textBaseline='middle'
 function label(str,x,y,hue,font,priority,target){
  c.font=font+'px Pixel'
  const hw=Math.ceil(c.measureText(str).width/2)+6,hh=Math.ceil(font/2)
  if(priority){
   const free=(px,py)=>!blocks.some(([cx,cy,w,h])=>Math.abs(px-cx)<w+hw&&Math.abs(py-cy)<h+hh)
   if(!free(x,y)){
    if(priority<3)return
    // Keep the captain's city name in dense fleets, preferring the nearest
    // open space. The normal anchor remains the fallback in a full crowd.
    const candidates=[[0,hh+4],[-hw*.6,0],[hw*.6,0],[0,-z-2*hh-4],[0,2*hh+6]]
    const offset=candidates.find(([dx,dy])=>x+dx>=hw&&x+dx<=W-hw&&y+dy>=hh&&y+dy<=H-hh&&free(x+dx,y+dy))
    if(offset){x+=offset[0];y+=offset[1]}
   }
  }
  if(target)labelHits.push({x,y,hw,hh,target})
  rect(x-hw,y-hh,2*hw,2*hh,ink)
  rect(x-hw,y-hh,3,2*hh,hue)
  c.fillStyle='#fff6d4';c.fillText(str,Math.round(x),Math.round(y)+1)
  blocks.push([x,y,hw,hh])
 }
 for(const t of labels.sort((p,q)=>q.priority-p.priority))label(t.str,t.x,t.y,t.hue,z>=44?20:16,t.priority,t.target)
 // Labels draw last. Resolve the remaining taps from front to back.
 for(let i=actors.length-1;i>=0;i--){
  const v=actors[i],target=v.u||v.target
  const d=Math.round(v.size)
  if(!target||d<20)continue
  for(const [dx,dy,sw,sh] of hitStrips(v.kind,v.team)){
   labelHits.push({target,x:v.x+dx*d,y:v.y+dy*d,hw:sw*d+1.5,hh:sh*d+Math.min(3,d*.06)})
  }
 }
 if(hover)copies(hover,(x,y)=>{
  if(spell)ring(x,y,gold,5)
  ring(x,y,'#c1faff')
 },spell?5:0)
 battle.draw(copies)
 c.restore()
}
