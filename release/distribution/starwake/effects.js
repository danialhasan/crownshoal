// Stateless turn playback. Every exchange and loss comes from a disclosed event.
// Drawing the same frame twice never advances a simulation or consumes randomness.
import { contact } from './sight.js'

const ink='#092040', sun='#ffe45e', snow='#fffde5', coral='#ff7044', mint='#73ffce',
  sky='#65e7ff', violet='#b798ff', sea='#31b8de', sand='#ecad64'
const tau=Math.PI*2, sat=n=>Math.min(1,Math.max(0,n)), ease=n=>1-(1-n)**2
const line = new Set(['atlas','nimbus','titan'])
const allowed = new Set(['hit','heal','sunk','move','starlight','capture','evolve'])
const pigments={land:[sun,coral,snow,sand],sea:[sky,snow,sea,mint],air:[snow,coral,sun,sky],space:[violet,sky,snow,mint]}
function domain(k){
  if(['kite','falcon','manta','survey','original-plane'].includes(k))return 'air'
  if(['comet','halo','ark','shuttle','escort','cruiser'].includes(k))return 'space'
  if(line.has(k)||k==='ground'||(k?.startsWith('original-')&&k!=='original-battleship'))return 'land'
  return 'sea'
}
function disclosed(s,e,visible){
  if(!allowed.has(e.type)||e.visibility!=null&&e.visibility!==2||!visible(s,e.x,e.y))return false
  return e.type==='starlight'||contact(s,e)===2
}
export function battleFocus(s,events,visible){
  let best=0,point=null
  for(const e of events){
    const priority=e.type==='sunk'?(e.team===0?6:5):e.type==='hit'?(e.absorbed?4:3):e.type==='capture'?2:e.type==='heal'?1:0
    if(priority>best&&disclosed(s,e,visible)){best=priority;point={x:e.x,y:e.y}}
  }
  return point
}
function artFor(e){
  if(e.domain==='sea'&&e.unitType==='ground')return 'embarked'
  if(e.originalType&&['ground','ironclad','falcon'].includes(e.unitType))return 'original-'+e.originalType
  return e.unitType
}
function between(s,z,iso,ax,ay,bx,by){
  let dx=bx-ax
  if(s.wrapX!==false)dx-=Math.round(dx/s.width)*s.width
  const dy=by-ay
  return iso?[(dx-dy)*z*.7,(dx+dy)*z*.35]:[dx*z,dy*z]
}

export function battleFX(c,s,z,events,frame,iso,emblem,visible){
  const f=sat(frame),pixel=Math.max(1,Math.round(z/26))
  const moves=new Map(),incoming=new Map(),outgoing=new Map(),readings=new Map(),queue=[]
  if(f<1)for(const e of events){
    if(!disclosed(s,e,visible))continue
    const source=e.fromX!=null&&e.fromY!=null&&visible(s,e.fromX,e.fromY)&&
      contact(s,{x:e.fromX,y:e.fromY,team:e.type==='move'?e.team:e.sourceTeam})===2
    const seed=((e.x*13+e.y*29+(Number(e.unitId)||0)*7+queue.length*17)>>>0)%101
    const [dx,dy]=source?between(s,z,iso,e.fromX,e.fromY,e.x,e.y):[0,0]
    const row={e,seed,source,dx,dy,at:.54,kind:artFor(e)}
    if(e.type==='move') {
      if(source&&e.unitId!=null)moves.set(e.unitId,row)
      continue
    }
    if(e.type==='hit'||e.type==='heal'){
      const previous=incoming.get(e.unitId)
      row.at=e.type==='heal'?.64:previous?Math.min(.68,previous.at+.055):.515+seed*.0006
      if(e.unitId!=null){
        if(previous&&previous.e.type===e.type){
          previous.later=true
          row.totalDamage=(previous.totalDamage??previous.e.damage??0)+(e.damage??0)
          if(e.type==='heal')row.totalHeal=(previous.totalHeal??Number(previous.e.text))+Number(e.text)
          row.totalArmor=(previous.totalArmor??previous.e.absorbed??0)+(e.absorbed??0)
          row.totalGuard=(previous.totalGuard??previous.e.guarded??0)+(e.guarded??0)
        }
        incoming.set(e.unitId,row)
        if(e.hpBefore!=null||e.armorBefore!=null){
          const state=readings.get(e.unitId)||{hp:e.hpBefore,armor:e.armorBefore}
          if(f>=row.at){
            state.hp=e.hpAfter??state.hp
            state.armor=e.armorAfter??state.armor
          }
          readings.set(e.unitId,state)
        }
      }
      if(source&&e.sourceId!=null&&e.type==='hit'){
        const old=outgoing.get(e.sourceId)
        if(!old||Math.abs(old.at-.15-f)>Math.abs(row.at-.15-f))outgoing.set(e.sourceId,row)
      }
    }
    if(e.type==='starlight')row.at=.15
    if(e.type==='evolve'||e.type==='capture')row.at=.42
    queue.push(row)
  }
  for(const q of queue)if(q.e.type==='sunk')q.at=incoming.get(q.e.unitId)?.at??.54
  function vitals(u){
    const state=readings.get(u.id)
    return state?{hp:state.hp??u.hp,armor:state.armor??u.armor}:u
  }
  function move(u){
    const e=moves.get(u.id)?.e
    if(e&&f<.44&&e.x===u.x&&e.y===u.y&&contact(s,u)===2)return e
  }
  function block(x,y,w,h,col){
    c.fillStyle=col;c.fillRect(Math.round(x-w/2),Math.round(y-h/2),Math.max(1,Math.round(w)),Math.max(1,Math.round(h)))
  }
  function star(x,y,d,col){
    block(x,y,d*2,pixel,col);block(x,y,pixel,d*2,col);block(x,y,pixel*2,pixel*2,snow)
  }
  function image(k,team,x,y,d,angle=0){
    const img=emblem(s,k,team), size=Math.round(d)
    if(!angle)c.drawImage(img,Math.round(x-size/2),Math.round(y-size/2),size,size)
    else {
      c.save();c.translate(Math.round(x),Math.round(y));c.rotate(angle)
      c.drawImage(img,-Math.floor(size/2),-Math.floor(size/2),size,size);c.restore()
    }
  }
  function orbit(x,y,r,flatten,col,n=20,offset=0){
    for(let i=0;i<n;i++){
      const a=tau*i/n+offset
      block(x+Math.cos(a)*r,y+Math.sin(a)*r*flatten,pixel*2,pixel,col)
    }
  }
  function angleFor(row,team){
    const rest=team>0?.43:-.43
    if(!row||(!row.dx&&!row.dy))return rest
    const angle=Math.atan2(row.dy,row.dx)-(team>0?Math.PI:0)-rest
    const t=sat((f-.16)/.2)*(1-sat((f-.76)/.24))
    return rest+Math.atan2(Math.sin(angle),Math.cos(angle))*t*t*(3-2*t)
  }
  function trail(row,x,y,d,k){
    if(!row||f>=.44||f<=0)return
    const a=Math.atan2(row.dy,row.dx),dx=Math.cos(a),dy=Math.sin(a)
    const scene=row.e.domain||domain(k),pal=pigments[scene]||pigments.sea
    for(let j=0;j<10;j++){
      const b=(j%2?1:-1),q=(f*4+Math.floor(j/2)/5)%1
      const back=d*(.2+q*.54),shift=b*d*(.16+q*(scene==='sea'?.26:.12))
      const tx=x-back*dx-shift*dy,ty=y-back*dy+shift*dx
      if(scene==='space')star(tx,ty,2*pixel*(1-q),pal[j%4])
      else block(tx,ty,3*pixel*(1-q),pixel*(2-q),scene==='land'?(j%3?sand:'#b37850'):pal[j%4])
    }
  }
  function piece(kind,team,id,x,y,d){
    const shot=outgoing.get(id),hit=incoming.get(id)
    const shock=hit?sat(1-Math.abs((f-hit.at-.035)/.045)):0
    if(shock){x+=Math.sin(90*f)*d*.09*shock;y-=d*.05*shock}
    trail(moves.get(id),x,y,d,kind)
    if(!line.has(kind)){image(kind,team,x,y,d);return}
    image(kind+'-hull',team,x,y,d)
    const a=angleFor(shot,team)
    const kick=shot?sat(1-Math.abs(f-(shot.at-.14))/.055)*d*.1*(team>0?-1:1):0
    image(kind+'-turret',team,x-Math.cos(a)*kick,y-Math.sin(a)*kick,d,a)
  }
  function unit(u,x,y,d){
    const level=contact(s,u)
    if(level===1)image('contact',-1,x,y,d)
    else if(level===2)piece(u.artKey||u.type,u.team,u.id,x,y,d)
  }
  function arc(row,x,y){
    const {dx,dy,e,source,at}=row
    if(!source||(!dx&&!dy))return
    const q=(f-at+.15)/.15
    if(q<0||q>=1)return
    const scene=e.sourceDomain||domain(e.sourceType)
    const col=e.type==='heal'?mint:scene==='space'?violet:scene==='air'?sky:sun
    const h=(scene==='space'?0:scene==='sea'?.28:.46)*z
    if(q<.34)star(x-dx,y-dy,pixel*5*(1-q),col)
    for(let j=6;j>=0;j--){
      const t=Math.max(0,q-.024*j)
      const px=x-(1-t)*dx,py=y-(1-t)*dy-4*t*(1-t)*h
      block(px,py,pixel*(3-j*.35),pixel*(3-j*.35),j?col:snow)
      if(!j)star(px,py,pixel*2.5,col)
    }
  }
  const captions=[]
  function caption(text,x,y,col){
    if(!text||z<17)return
    captions.push({text,x,y,col})
  }
  function print({text,x,y,col}){
    c.save()
    c.textAlign='center';c.textBaseline='middle'
    c.font=Math.round(Math.max(13,Math.min(22,z*.43)))+'px Pixel, sans-serif'
    c.lineJoin='round';c.lineWidth=4;c.strokeStyle=ink;c.fillStyle=col
    c.strokeText(text,Math.round(x),Math.round(y));c.fillText(text,Math.round(x),Math.round(y))
    c.restore()
  }
  function shockwave(row,x,y,q){
    const {e,seed}=row,scene=e.domain||domain(row.kind)
    const pal=pigments[scene]||pigments.land
    const heal=e.type==='heal',armored=e.absorbed>0||e.guarded>0,spell=e.type==='starlight'
    const good=heal||e.type==='evolve'||e.type==='capture'
    const col=heal?mint:armored?sky:spell?violet:sun
    const r=z*(spell?2.3:.62)
    if(armored&&q<.63){
      const a=q/.63
      orbit(x,y,z*(.46+a*.18),.88,sky,22,a*.18)
      for(let i=-3;i<=3;i++)block(x+i*.1*z,y-z*(.41-.022*i*i),pixel*2,pixel*3,snow)
    }
    if(good||spell)orbit(x,y,r*ease(q),spell?.6:.42,col,20,q*.4)
    if(q<.28)star(x,y,z*(.42-q),col)
    for(let i=0;i<(spell?32:11);i++){
      const a=i*2.4+seed
      const d=r*(.58+(i%5)*.13)*ease(q)
      const tx=x+Math.cos(a)*d,ty=y+Math.sin(a)*d*(good?.45:.8)-(good?q*z*.8:0)
      const w=pixel*(2.6-q*2)
      if(good||spell)star(tx,ty,w,col)
      else block(tx,ty,w,w*(scene==='sea'?2:1),armored?(i%2?sky:snow):pal[i%4])
    }
    if(q>=.96||row.later)return
    const labelY=y-z*(.52+.62*q)
    if(e.type==='hit'&&e.damage!=null){
      const damage=row.totalDamage??e.damage
      const armor=row.totalArmor??e.absorbed,guard=row.totalGuard??e.guarded
      if(damage)caption('−'+damage,x,labelY,sun)
      if(armor||guard)caption(armor?'Armor −'+armor:'Guard '+guard,x,
        labelY-(damage?Math.max(14,Math.min(23,z*.44)):0),sky)
    }else caption(heal&&row.totalHeal?'+'+row.totalHeal:e.text,x,labelY,col)
  }
  function breakup(row,x,y,q){
    const {e,kind,seed}=row,scene=e.domain||domain(kind),tank=line.has(kind)
    const pal=pigments[scene]||pigments.land
    const d=z*(iso?.93:1.05),sign=seed%2?-1:1,fall=4*q*(1-q)
    // Cut the actual sprite into pixel panels. Water swallows each panel,
    // sky panels tumble, and orbit panels spin out in a widening spiral.
    if(kind&&e.team!=null){
      const base=emblem(s,tank?kind+'-hull':kind,e.team)
      for(let j=0;j<6;j++){
        const i=j%3,b=j<3?0:1,side=i-1
        const a=seed+j*2.4+q*1.5,drift=(.42+.13*(j%3))*q
        let dx=side*(.33+drift),dy=(b-.5)*.5-.32*fall+.7*q*q,rot=sign*(j-2)*q
        if(scene==='sea'){dx=side*(.333+.18*q);dy=(b-.5)*.5+q*.42;rot=side*q*.7}
        if(scene==='space'){dx=side*.33+Math.cos(a)*q;dy=(b-.5)*.5+Math.sin(a)*q;rot*=2}
        if(scene==='air'){dy-=fall*(.3+(j%3)*.18);rot*=2}
        const shrink=1-q*q
        c.save();c.translate(Math.round(x+d*dx),Math.round(y+d*dy));c.rotate(rot)
        c.drawImage(base,i*16,b*24,16,24,-d*shrink/6,-d*shrink/4,d*shrink/3,d*shrink/2);c.restore()
      }
      if(tank){
        const a=angleFor(outgoing.get(e.unitId),e.team)
        image(kind+'-turret',e.team,x+sign*d*q*.88,y-d*(1.03*fall-.38*q*q),d*(1-q**4),a+sign*q*tau*.82)
      }
    }
    if(scene==='sea'){
      orbit(x,y+d*.32,d*(.28+q*.68),.27,sky,24)
      orbit(x,y+d*.32,d*(.12+q*.58),.3,snow,15,.15)
    } else if(scene==='space') {
      orbit(x,y,d*q,1,violet,24,q)
      orbit(x,y,d*.84*q,.38,sky,14,-q)
    } else if(scene==='land') {
      for(let i=0;i<8;i++){
        const v=i/7-.5
        block(x+v*d*1.5*q,y+d*(.23+.13*Math.sin(i*8)-.15*q),d*(.22-.18*q),d*(.2-.16*q),i%2?sand:'#f8d589')
      }
    }
    for(let j=0;j<17;j++){
      const a=seed+j*2.4,h=(.18+(j%5)*.17)*d
      const px=x+Math.cos(a)*q*d*(.58+j%4*.22)
      const py=scene==='space'?y+Math.sin(a)*q*d:y+(scene==='sea'?.25:0)*d-h*fall+q*q*.38*d
      if(q<.83&&j%4===0)star(px,py,pixel*(4-3*q),pal[j%4])
      else block(px,py,pixel*(3-2*q),pixel*(scene==='sea'?4:2)*(1-q),pal[j%4])
    }
    if(q<.35)star(x,y,d*(.63-1.6*q),scene==='space'?sky:sun)
    if(e.crewOutcome&&q>.36&&q<.95)
      caption(e.crewOutcome==='lost'?'Crew lost':'Crew saved',x,y+d*(.7+q*.3),snow)
  }
  function draw(copies){
    if(!queue.length)return
    captions.length=0
    c.save()
    const lift=z*(iso?.11:.06)
    // Keep lost tokens on the chart until the corresponding impact.
    for(const row of queue)if(row.e.type==='sunk'&&f<row.at&&row.kind&&row.e.team!=null){
      const {e,kind}=row
      copies(e,(x,y)=>{
        const move=moves.get(e.unitId),back=Math.max(0,1-f/.44)**2
        piece(kind,e.team,e.unitId,x-(move?.dx||0)*back,y-lift-(move?.dy||0)*back,z*(iso?.93:1.05))
      })
    }
    for(const row of queue){
      const {e,at}=row
      const exchange=e.type==='hit'||e.type==='heal'
      if(f<at&&(!exchange||f<at-.15))continue
      copies(e,(x,y)=>{
        y-=lift
        if(f<at){arc(row,x,y);return}
        const q=sat((f-at)/(1-at))
        if(e.type==='sunk')breakup(row,x,y,q)
        else shockwave(row,x,y,q)
      })
    }
    for(const args of captions)print(args)
    c.restore()
  }
  return {unit,draw,vitals,move}
}
