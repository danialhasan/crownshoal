import {exportMission} from './starwake-transfer.ts'
import {readBranch} from './local.ts'
let crossing = false
const canBranch=()=>!archive && !!(room?.game && room.solo && !room.game.settings.sandbox?.watch && room.game.winner===null && room.game.active===room.you && !room.game.players[room.you].out && !turnPlan.preview && !turnPlan.sending && !turnPlan.size)
const starIcon='<svg class="icon" aria-hidden="true" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="9"/><ellipse cx="12" cy="12" rx="4" ry="9"/><path d="M3 12h18M6 6q6 3 12 0M6 18q6-3 12 0"/></svg>'
function wakeButton(){
 return canBranch()?button('starwake',starIcon+'<span>Expand</span>','sw-expand',false,'Expand this world in Starwake'):''
}
const voyageSlot=(code:string)=>'crownshoal.starwake.continuation.v1'+'.'+code
function savedVoyage(code:string,player:number,seed?:number){
 try {
   const raw=localStorage.getItem(voyageSlot(code))
   if(!raw||raw.length>16_000_000)return
   const s=JSON.parse(raw)
   if(s?.continuation && s.sourcePlayer===player && (seed===undefined||s.seed===(seed>>>0)) &&
     Number.isSafeInteger(s.turn)&&s.turn>0&&Number.isSafeInteger(s.sourceTurn)&&s.sourceTurn>=0&&
     Array.isArray(s.units)&&Array.isArray(s.towers)&&s.width*s.height===s.fog?.length)
     return {turn:s.turn as number}
 }catch{}
}
async function crossDialog(){
 if(!canBranch()||busy){toast('Choose a settled turn to make your copy.');return}
 const {g,p,r}=current()
 const {code,rev}=r, origin=modal
 let last=savedVoyage(code,p)
 if(last){
   try{
     const game=await readBranch(code,rev,p)
     if(room?.code!==code||room.rev!==rev||modal!==origin||!canBranch()||busy)return
     last=savedVoyage(code,p,game.seed)
   }catch{toast('The saved turn changed. Reopen the mission to continue.');return}
 }
 const count=army(g,p).length, n=cities(g,p).length
 overlay('starwake','Beyond the shoals',
 '<div class="stack sw-options"><div class="sw-scene"><strong>Starwake</strong><div>Round '+g.round+' · '+n+' cities · '+count+' units · '+g.players[p].gold+' gold</div></div>'+
 '<p>Keep this map and its crews. Sail around the world, send fleets on missions and advance into orbit.</p>'+
 '<small>Your original save stays here with its queues, orders and treaties. The copy starts a new score race. Use the crown menu to save it and return.</small>'+
 (last ? button('resumeSeas',starIcon+' Resume Starwake · Round '+last.turn,'gold') : '')+
 button('sailAway',last?'Start again from this turn':starIcon+' Open a Starwake copy',last?'':'gold')+button('close','Stay in Strongholds')+'</div>')
}
async function openSeas(resume=false){
 if(crossing||document.getElementById('wake-view')||!canBranch()||!room||modal!=='starwake')return
 crossing=true
 const {rev,code, you}=room
 try{
   const g=await readBranch(code,rev,you)
   if(!room||room.code!==code||room.rev!==rev||modal!=='starwake'||!canBranch())return
   if(resume&&!savedVoyage(code,you,g.seed)){crossDialog();toast('That voyage is unavailable. Your mission is safe.');return}
   const copy=exportMission(g,you)
   mountSeas({resume,mission:copy,code},code,resume)
 }catch{toast('The saved turn changed. Reopen the mission to continue.')}
 finally{crossing=false}
}
function mountSeas(init:object,code?:string,resume=false,trigger='naval'){
   const layer=document.createElement('iframe')
   layer.id='wake-view';layer.title='Starwake · your separate voyage'
   const template=__VOYAGE_TEMPLATE__
   const encoded=JSON.stringify(init).replaceAll('<','\\u003c').replaceAll('>','\\u003e')
   layer.srcdoc=template.replace('CONFIGURATION',()=>encoded)
   let ready=false,closed=false
   const block=(e:KeyboardEvent)=>{e.stopImmediatePropagation()}
   const onLoad=()=>{
    const body=layer.contentDocument
    if(!body||!body.getElementById('dock')?.children.length){leave();toast('The voyage did not open. The mission is safe.');return}
    if(resume&&!(layer.contentWindow as any)?.STARWAKE_RESUMED){leave();toast('That saved voyage could not be opened. Your mission is safe.');return}
    ready=true;layer.focus()
   }
   const leave=()=>{
     if(closed)return
     closed=true
     window.removeEventListener('keydown',block,true)
     window.removeEventListener('message',onNote)
     shade.inert=false
     layer.remove()
     if(!code){
       document.querySelector<HTMLElement>('#setup [data-do="'+trigger+'"]')?.focus({preventScroll:true})
       return
     }
     close()
     document.querySelector<HTMLElement>('#actionbar [data-do="starwake"]')?.focus({preventScroll:true})
     if(ready)void send({op:'poll'})
   }
   const onNote=(e:MessageEvent)=>{if(e.origin===location.origin&&e.source===layer.contentWindow&&e.data==='starwake:back')leave()}
   window.addEventListener('message',onNote)
   layer.addEventListener('load',onLoad,{once:true})
   shade.inert=true
   window.addEventListener('keydown',block,true)
   try {document.body.appendChild(layer)}catch(err){leave();throw err}
}
route(location.hash.slice(1))
