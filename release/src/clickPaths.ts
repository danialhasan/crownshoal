import {buttons,depth,maxActions, type Batch, type PathMode} from './pathSchema.ts'
import './clickPaths.css'

// Nothing unique to the installation, match, seat, or turn leaves the tab.
// Keep one short suffix in memory. Sort a histogram before sending, not a click log.
const setting='crown-share-paths-v1'
const privacy=()=>navigator.doNotTrack==='1'||(navigator as Navigator & {globalPrivacyControl?:boolean}).globalPrivacyControl===true
const boundaries=new Set(['end','menu','campaignFinish','reveal','otherButton','setupSubmit','leave','passHostNow'])
const choices=new Set(['lineup','opponents','difficulty','size','mode','era','pace'])
export function clickPaths(enabled:boolean,scope:()=>PathMode) {
  const empty={control:()=>'',boundary:()=>{}}
  if(!enabled || !/^https?:$/.test(location.protocol))return empty
  // Preserve both choices from 2.7.4. A missing preference is the only new default.
  // Fail closed if this browser cannot read the preference.
  function saved(){
    try{
      const value=localStorage.getItem(setting)
      return value===null || value==='on'
    }catch{return false}
  }
  let sharing=saved()&&!privacy()
  let timer=0, last=0, total=0, current:PathMode='menu'
  const counts=new Map<string,number>(), recent:string[]=[]
  const requests=new Set<AbortController>()
  function boundary(){recent.length=0}
  function clear(){
    window.clearTimeout(timer)
    timer=total=0
    counts.clear()
  }
  function flush(){
    if(!sharing || privacy() || !total){clear();boundary();return}
    const data:Batch={v:1, mode:current,counts:[...counts].sort(([a],[b])=>a<b?-1:a>b?1:0)}
    clear()
    // A slow counter must never delay orders, retries, navigation or a handoff.
    if(requests.size>=2 || !navigator.onLine)return
    const request=new AbortController()
    requests.add(request)
    try{
      void fetch('/paths',{method:'POST',mode:'same-origin',credentials:'omit',referrerPolicy:'no-referrer',
        cache:'no-store',redirect:'error',keepalive:true,signal:request.signal,
        headers:{'Content-Type':'application/json'},body:JSON.stringify(data)})
        .catch(()=>{}).finally(()=>requests.delete(request))
    }catch{requests.delete(request)}
  }
  function update(on:boolean){
    sharing=on&&!privacy()
    if(!sharing){
      clear(); boundary()
      for(const r of requests)r.abort()
    }
    for(const input of document.querySelectorAll<HTMLInputElement>('[data-share-paths]'))input.checked=sharing
  }
  function record(token:string){
    const mode=scope(), t=performance.now()
    if(current!==mode){flush();boundary();current=mode}
    if(t-last>30000)boundary()
    last=t
    recent.push(token)
    if(recent.length>depth)recent.shift()
    const key=recent.join('/')
    counts.set(key,(counts.get(key)??0)+1)
    if(boundaries.has(token))boundary()
    if(++total>=maxActions)flush()
    else if(!timer)timer=window.setTimeout(flush,60000)
  }
  window.addEventListener('storage',e=>{if(e.key===null||e.key===setting)update(saved())})
  window.addEventListener('pageshow',e=>{if(e.persisted)update(saved())})
  const leave=()=>{boundary();flush()}
  window.addEventListener('pagehide',leave)
  document.addEventListener('visibilitychange',()=>{if(document.hidden)leave()})
  document.addEventListener('change',e=>{
    const el=e.target
    if(!e.isTrusted||!(el instanceof HTMLElement))return
    if(el instanceof HTMLInputElement && el.matches('[data-share-paths]')){
      update(el.checked)
      try{localStorage.setItem(setting,sharing?'on':'off')}catch{/* Tab only. */}
      return
    }
    if(!sharing||privacy()||el.closest('#player-feedback')||!el.matches('select,input[type=radio],input[type=checkbox]'))return
    const key=choices.has(el.id)?el.id:el.getAttribute('name')||''
    record(choices.has(key)?key:'choice')
  },true)
  document.addEventListener('click',e=>{
    const el=e.target
    if(!sharing||!e.isTrusted||privacy()||!(el instanceof Element))return
    if(el.closest('.path-choice,#player-feedback,[data-feedback],textarea,[contenteditable],input,select')){boundary();return}
    const b=el.closest('button')
    if(!b){if(el.closest('#map'))record('mapTap');return}
    const raw=b.dataset.do??''
    if(/^group:retarget:\d+$/.test(raw))return record('directObjective')
    if(/^group:more:\d+$/.test(raw))return record('directStop')
    if(raw.startsWith('keep:units:') && b.closest('.keep-town'))return record('townUnits')
    const code=raw.split('-',1)[0].split(':').slice(0,2).join(':')
    record(buttons.has(code)?code:b.type==='submit'&&b.closest('#setup')?'setupSubmit':'otherButton')
  },true)
  return {boundary,control:()=>privacy()?'':rawControl(sharing)}
}
function rawControl(on:boolean){
  return '<label class="path-choice"><input type="checkbox" data-share-paths '+(on?'checked':'')+'><span>Share anonymous button counts<small>Up to four steps, pooled for 14 days. No names, text or map positions. Uncheck to stop.</small></span></label>'
}
