// Canvas pixels live inside the chart's border, which can span several tiles
// at miniature scale. Clamp border clicks to their nearest map edge.
export function chartPoint(e,s){
  const el=e.currentTarget,b=el.getBoundingClientRect()
  const index=(offset,length,n)=>Math.max(0,Math.min(n-1,Math.floor(offset*n/length)))
  return {x:index(e.clientX-b.left-el.clientLeft,b.width-2*el.clientLeft,s.width),
    y:index(e.clientY-b.top-el.clientTop,b.height-2*el.clientTop,s.height)}
}

export function mountTravel(sea,{cam,sheet,dragBy,zoom,toTile,tap,schedule,hover}){
  const pointers=new Map()
  const point=e=>({x:e.clientX,y:e.clientY})
  const gap=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y)
  const midpoint=(a,b)=>({x:(a.x+b.x)/2,y:(a.y+b.y)/2})
  let moved=false, lastHover=null, residual=0, lastZoom=0
  function clearHover(){
    hover(null)
    lastHover=null
  }
  // zoom() rounds to whole pixels. Carry small trackpad and pinch deltas
  // forward, without banking motion beyond either zoom limit.
  function scale(factor,p){
    const target=(cam.z+residual)*factor
    zoom(target/cam.z,p.x,p.y)
    residual=Math.abs(target-cam.z)<=.5 ? target-cam.z : 0
  }
  function down(e){
    if(e.button!==0)return
    sea.setPointerCapture(e.pointerId)
    pointers.set(e.pointerId,point(e))
    moved=pointers.size>1
    residual=0
    clearHover()
    schedule()
  }
  function move(e){
    const p=point(e),prev=pointers.get(e.pointerId)
    if(!prev){
      if(!pointers.size && e.pointerType==='mouse'){
        const t=toTile(p.x,p.y)
        if(lastHover?.x!==t.x || lastHover?.y!==t.y){
          hover(t)
          lastHover=t
          schedule()
        }
      }
      return
    }
    if(pointers.size===1){
      if(!moved && gap(p,prev)<6)return
      moved=true
      pointers.set(e.pointerId,p)
      dragBy(p.x-prev.x,p.y-prev.y)
    }else{
      const [a,b]=pointers.values()
      pointers.set(e.pointerId,p)
      const [c,d]=pointers.values()
      const from=midpoint(a,b),to=midpoint(c,d)
      if(gap(a,b)>4 && gap(c,d)>4)scale(gap(c,d)/gap(a,b),from)
      dragBy(to.x-from.x,to.y-from.y)
    }
    schedule()
  }
  function up(e){
    if(!pointers.has(e.pointerId))return
    move(e)
    pointers.delete(e.pointerId)
    if(!moved && e.button===0)tap(toTile(e.clientX,e.clientY,true))
  }
  function cancel(e){
    if(pointers.delete(e.pointerId))moved=true
  }
  function wheel(e){
    e.preventDefault()
    if(e.timeStamp-lastZoom>250)residual=0
    lastZoom=e.timeStamp
    const unit=e.deltaMode===1 ? 16 : e.deltaMode===2 ? sea.clientHeight : 1
    scale(Math.exp(-e.deltaY*unit*.0018),point(e))
    clearHover()
    schedule()
  }
  // Pan in CSS pixels, using the same inverse projection as a pointer drag.
  const held=new Set()
  let frame=0,lastTime=0,tapUntil=0
  const blocked=()=>sheet.open||document.hidden||!document.hasFocus()||document.querySelector('dialog[open]')||
    document.activeElement?.isContentEditable||document.activeElement?.matches('input,textarea,select')
  function stop(){
    cancelAnimationFrame(frame)
    held.clear()
  }
  function shift(now){
    const dx=held.has('a')-held.has('d'),dy=held.has('w')-held.has('s')
    const length=Math.hypot(dx,dy)
    const distance=.72*Math.min(100,now-lastTime)
    lastTime=now
    if(length&&distance>0){
      clearHover()
      dragBy(distance*dx/length,distance*dy/length)
      schedule()
    }
  }
  function tick(){
    if(blocked())return stop()
    shift(performance.now())
    frame=requestAnimationFrame(tick)
  }
  function keydown(e){
    if(e.metaKey||e.ctrlKey||e.altKey||e.isComposing)return stop()
    const key=e.key.toLowerCase()
    if(!['w','a','s','d'].includes(key)||e.defaultPrevented||blocked())return
    e.preventDefault()
    if(e.repeat||held.has(key))return
    const now=performance.now()
    if(!held.size){
      lastTime=now
      tapUntil=now+60
      frame=requestAnimationFrame(tick)
    }else{
      shift(now)
      tapUntil=0
    }
    held.add(key)
  }
  function keyup(e){
    const key=e.key.toLowerCase()
    if(!held.has(key))return
    if(blocked())return stop()
    // Even a press released before the first frame should visibly nudge the map.
    shift(Math.max(performance.now(),tapUntil))
    held.delete(key)
    if(!held.size)stop()
  }
  const keys={keydown,keyup,blur:stop,focusin:stop,focusout:stop,pagehide:stop}
  for(const [name,fn] of Object.entries(keys))window.addEventListener(name,fn)
  document.addEventListener('visibilitychange',stop)
  const listeners={pointerdown:down,pointermove:move,pointerup:up,pointercancel:cancel,
    lostpointercapture:cancel,pointerleave:()=>{clearHover();schedule()},
    contextmenu:e=>e.preventDefault(),wheel}
  for(const [name,fn] of Object.entries(listeners))sea.addEventListener(name,fn,{passive:false})
  return ()=>{
    stop()
    for(const [name,fn] of Object.entries(keys))window.removeEventListener(name,fn)
    document.removeEventListener('visibilitychange',stop)
    for(const [name,fn] of Object.entries(listeners))sea.removeEventListener(name,fn)
    for(const id of pointers.keys())if(sea.hasPointerCapture(id))sea.releasePointerCapture(id)
    pointers.clear()
  }
}
