import {contact} from './sight.js'
// Orthographic chart. Longitude wraps, and picks always return map indices.
const N=480, C=N/2, R=202, PI=Math.PI, TAU=2*PI
const clamp=(v,lo,hi)=>Math.max(lo,Math.min(hi,v))
const longitude=(x,w)=>TAU*((x+.5)/w-.5)
const latitude=(y,h)=>PI*(.5-(y+.5)/h)
const ink='#051b39', gold='#ffdb6f', cream='#fff8d7'
const color=(s,team)=>s.houses?.[team]?.color || (team===0?'#4dcaff':team>0?'#ff6959':gold)

export function mountGlobe(canvas,state,cam,onPick){
  const {width:w,height:h,land,fog}=state
  const ctx=canvas.getContext('2d')
  canvas.width=canvas.height=N
  const oldCursor=canvas.style.cursor, oldTouch=canvas.style.touchAction
  canvas.style.touchAction='none'
  canvas.style.cursor='grab'
  const wrap=x=>((x%w)+w)%w
  const focus={x:wrap(Math.round(cam.x)),y:clamp(Math.round(cam.y),0,h-1)}
  const oldTab=canvas.getAttribute('tabindex'),oldLabel=canvas.getAttribute('aria-label')
  canvas.tabIndex=0
  canvas.setAttribute('aria-label','Globe. Drag to rotate, or use the arrow keys. Enter opens the center tile. Home resets the globe.')
  const controls=document.createElement('div')
  controls.className='stack'
  controls.style.margin='6px 0'
  const reset=document.createElement('button'),go=document.createElement('button')
  reset.className='blue'
  reset.textContent='Reset view'
  go.className='gold'
  reset.type=go.type='button'
  controls.append(reset,go)
  // A square canvas wider than a landscape phone is tall can trap touch
  // scrolling, leaving the center and both controls below the dialog edge.
  const panel=document.createElement('div')
  canvas.before(panel)
  panel.append(canvas,controls)
  const compact=matchMedia('(orientation: landscape) and (max-height: 600px) and (min-width: 480px)')
  function layout(){
    const side=compact.matches && canvas.closest('dialog')
    panel.style.display=side?'grid':'block'
    panel.style.gridTemplateColumns='minmax(0, min(62%, max(140px, 90dvh - 146px))) 1fr'
    panel.style.alignItems='center'
    panel.style.gap='12px'
    controls.style.flexDirection=side?'column':'row'
  }
  layout()
  compact.addEventListener('change',layout)
  let yaw=longitude(focus.x,w), pitch=latitude(focus.y,h)
  let drag=null, hover=null, frame=0
  const unknown=i=>state.continuation && !fog[i]
  const visible=p=>{
    const i=p.y*w+p.x
    return !unknown(i) && (p.team<=0 || fog[i]===2)
  }

  // Cache the chart colours rather than reading uncharted neighbours for coasts.
  const palette=new Uint32Array(w*h)
  const sea=i=>!unknown(i) && !land[i]
  for(let i=0;i<palette.length;i++){
    if(unknown(i)){palette[i]=0x163969;continue}
    const edge=land[i] && ((i%w && sea(i-1)) || (i%w<w-1 && sea(i+1)) ||
      (i>=w && sea(i-w)) || (i+w<w*h && sea(i+w)))
    const grain=Math.imul(i^(i>>>9),0x9e3779b1)>>>30
    let rgb=land[i] ? (edge ? 0xfbe397 : grain ? 0x95cf68 : 0x73be71)
      : (grain ? 0x168eba : 0x1c9abf)
    const owner=state.owners?.[i]
    if(owner>=0 && (owner===0 || fog[i]===2)){
      const tint=parseInt(color(state,owner).slice(1),16)
      rgb=((rgb&0xfefefe)>>>1)+((tint&0xfefefe)>>>1)
    }
    if(fog[i]!==2) rgb=((rgb&0xfefefe)>>>1)+0x002047
    palette[i]=rgb
  }

  function point(e){
    const b=canvas.getBoundingClientRect()
    return {x:(e.clientX-b.left-canvas.clientLeft)*N/(b.width-2*canvas.clientLeft),
      y:(e.clientY-b.top-canvas.clientTop)*N/(b.height-2*canvas.clientTop)}
  }
  function pick({x,y}){
    const a=(x-C)/R,b=(C-y)/R,z=1-a*a-b*b
    if(z<0)return null
    const d=Math.sqrt(z),cos=Math.cos(pitch),sin=Math.sin(pitch)
    const u=(Math.atan2(a,d*cos-b*sin)+yaw)/TAU+.5
    const v=.5-Math.asin(clamp(b*cos+d*sin,-1,1))/PI
    return {x:Math.min(w-1,Math.floor((u-Math.floor(u))*w)),y:clamp(Math.floor(v*h),0,h-1)}
  }
  function project(p){
    const lon=longitude(p.x,w)-yaw,lat=latitude(p.y,h)
    const z=Math.cos(lat)*Math.cos(lon),b=Math.sin(lat)
    if(z*Math.cos(pitch)+b*Math.sin(pitch)<=0)return null
    return [Math.round(C+R*Math.cos(lat)*Math.sin(lon)), Math.round(C-R*(b*Math.cos(pitch)-z*Math.sin(pitch)))]
  }
  function rect(x,y,w,h,c){ctx.fillStyle=c;ctx.fillRect(x,y,w,h)}
  function label(text,x,y,c){
    ctx.font='29px Pixel, monospace'
    ctx.textAlign='center'
    ctx.fillStyle=c
    ctx.fillText(text,x,y)
  }
  rect(0,0,N,N,ink)
  for(let i=1;i<=155;i++){
    const x=i*719%N,y=(i*37+i*i*17)%N
    rect(x,y,2,2,i%4?'#33598a':'#8fc2de')
    if(i%17===0){rect(x-3,y,8,2,gold);rect(x,y-3,2,8,gold)}
  }
  for(let i=0;i<72;i++){
    const angle=i*TAU/72
    ctx.save()
    ctx.translate(C,C);ctx.rotate(angle)
    rect(-1,R+9,2,i%6?4:10,i%6?'#567da0':gold)
    ctx.restore()
  }
  ctx.beginPath();ctx.arc(C,C,R+4,0,TAU)
  ctx.fillStyle='#52b9d3';ctx.fill()
  // Store screen-space depth and light once. Dragging needs only the inverse rotation.
  const base=ctx.getImageData(0,0,N,N)
  const buffer=ctx.createImageData(N,N)
  const depth=new Float32Array(N*N),light=new Float32Array(N*N)
  for(let y=0;y<N;y++)for(let x=0;x<N;x++){
    const a=(x+.5-C)/R,b=(C-y-.5)/R,z=1-a*a-b*b,i=y*N+x
    if(z<=0)continue
    depth[i]=Math.sqrt(z)
    light[i]=.56+Math.round((.47*depth[i]-.24*a+.24*b)*9)/9
  }
  function render(){
    frame=0
    const pixels=buffer.data,cos=Math.cos(pitch),sin=Math.sin(pitch)
    pixels.set(base.data)
    for(let y=C-R;y<C+R;y++){
      const b=(C-y-.5)/R
      for(let x=C-R;x<C+R;x++){
        const i=y*N+x,d=depth[i]
        if(!d)continue
        const u=(Math.atan2((x+.5-C)/R,d*cos-b*sin)+yaw)/TAU+.5
        const v=.5-Math.asin(clamp(b*cos+d*sin,-1,1))/PI
        const col=Math.min(w-1,Math.floor((u-Math.floor(u))*w))
        const row=clamp(Math.floor(v*h),0,h-1)
        const rgb=palette[row*w+col]
        const k=light[i],j=4*i
        // A dashed gold meridian marks the discontinuity between the two map edges.
        const seam=Math.abs(u-Math.round(u))<.0016 && (v*64|0)%2
        const line=(Math.abs(u*12-Math.round(u*12))<.006 || Math.abs(v*6-Math.round(v*6))<.006)?18:0
        pixels[j]=seam?255:(rgb>>16)*k+line
        pixels[j+1]=seam?219:((rgb>>8)&255)*k+line
        pixels[j+2]=seam?111:(rgb&255)*k+line+18
      }
    }
    ctx.putImageData(buffer,0,0)
    for(const unit of state.units){
      if(!visible(unit)||!contact(state,unit))continue
      const pt=project(unit)
      if(!pt)continue
      const [x,y]=pt
      rect(x-4,y-4,8,8,ink);rect(x-2,y-2,4,4,contact(state,unit)===1?'#fff5be':color(state,unit.team))
    }
    for(const tower of state.towers){
      if(!visible(tower))continue
      const pt=project(tower)
      if(!pt)continue
      const [x,y]=pt,c=color(state,tower.team)
      rect(x-6,y-6,12,12,ink);rect(x-4,y-4,8,8,c)
      if(tower.home){
        rect(x-8,y-9,16,6,ink)
        for(let n=-6;n<=4;n+=5)rect(x+n,y-7,3,4,cream)
        rect(x-6,y-4,13,2,cream)
      }
    }
    for(const unit of state.units){
      if(!unit.refit||!visible(unit)||contact(state,unit)!==2||fog[unit.y*w+unit.x]!==2)continue
      const pt=project(unit)
      if(!pt)continue
      rect(pt[0]-6,pt[1]-11,12,6,ink)
      for(let j=0;j<unit.refit.remaining;j++)rect(pt[0]-5+j*6,pt[1]-10,4,4,gold)
    }
    // A fixed reticle makes the center readout actionable after a drag.
    for(const dx of [-1,1])for(const dy of [-1,1]){
      const x=C+dx*13,y=C+dy*13
      rect(x+dx,y+dy,-dx*9,-dy*5,ink);rect(x+dx,y+dy,-dx*5,-dy*9,ink)
      rect(x,y,-dx*7,-dy*3,gold);rect(x,y,-dx*3,-dy*7,gold)
    }
  }
  function readout(){
    rect(0,N-29,N,29,ink)
    const center=pick({x:C,y:C}),p=hover||center
    const tower=state.towers.find(t=>t.x===p.x&&t.y===p.y&&visible(t)&&(!state.continuation||fog[p.y*w+p.x]===2))
    const name=tower?.name?.slice(0,18)||(hover?'Tile':'Center')
    label(name+'  '+p.x+', '+p.y,C,N-6,cream)
    const action='Go to '+center.x+', '+center.y
    if(go.textContent!==action)go.textContent=action
  }
  function redraw(){render(); readout()}
  function centerOn(p){
    yaw=longitude(wrap(p.x),w)
    pitch=latitude(clamp(p.y,0,h-1),h)
    hover=null
    cancelAnimationFrame(frame)
    redraw()
  }
  reset.onclick=()=>centerOn(focus)
  go.onclick=()=>onPick(pick({x:C,y:C}))
  function keydown(e){
    if(drag || e.altKey || e.ctrlKey || e.metaKey)return
    const center=pick({x:C,y:C})
    const step=e.shiftKey?8:1
    switch(e.key){
      case 'ArrowLeft':center.x-=step;break
      case 'ArrowRight':center.x+=step;break
      case 'ArrowUp':center.y-=step;break
      case 'ArrowDown':center.y+=step;break
      case 'Home':Object.assign(center,focus);break
      case 'Enter':e.preventDefault();e.stopPropagation();if(!e.repeat)onPick(center);return
      default:return
    }
    e.preventDefault()
    centerOn(center)
  }
  function move(e){
    const p=point(e)
    if(!drag){
      hover=pick(p)
      canvas.style.cursor=hover?'grab':'default'
      readout()
      return
    }
    if(e.pointerId!==drag.id)return
    const dx=p.x-drag.x,dy=p.y-drag.y
    if(!drag.moved && Math.hypot(dx,dy)<6)return
    drag.moved=true
    yaw=(drag.yaw-dx*PI/N)%TAU
    pitch=clamp(drag.pitch+dy*PI/N,-PI/2,PI/2)
    hover=null
    if(!frame)frame=requestAnimationFrame(redraw)
  }
  function down(e){
    if(drag){drag.cancelled=true;return}
    if(e.button!==0 || e.isPrimary===false)return
    drag={...point(e),id:e.pointerId,yaw,pitch,moved:false}
    canvas.setPointerCapture(e.pointerId)
    canvas.style.cursor='grabbing'
  }
  function end(e){
    if(e.pointerId!==drag?.id)return
    if(e.type==='pointerup')move(e)
    const tile=e.type==='pointerup' && !drag.moved && !drag.cancelled && pick(point(e))
    drag=null
    canvas.style.cursor='grab'
    if(tile)onPick(tile)
  }
  function leave(){hover=null;readout()}
  const events={keydown,pointerdown:down,pointermove:move,pointerup:end,pointercancel:end,lostpointercapture:end,pointerleave:leave}
  for(const [name,fn] of Object.entries(events))canvas.addEventListener(name,fn)
  redraw()
  return ()=>{
    cancelAnimationFrame(frame)
    for(const [name,fn] of Object.entries(events))canvas.removeEventListener(name,fn)
    if(drag && canvas.hasPointerCapture(drag.id))canvas.releasePointerCapture(drag.id)
    compact.removeEventListener('change',layout)
    panel.replaceWith(canvas)
    for(const [name,value] of [['tabindex',oldTab],['aria-label',oldLabel]]){
      if(value==null)canvas.removeAttribute(name)
      else canvas.setAttribute(name,value)
    }
    canvas.style.cursor=oldCursor
    canvas.style.touchAction=oldTouch
  }
}
