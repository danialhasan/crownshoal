// Compare the existing player Campaign and previous saved-game bot with new rivals.
import {apply,random} from '../release/src/rules.ts'
import {assignLineup} from '../release/src/rivals.ts'
import {botTurn} from '../release/src/bot.ts'
import {campaignView,campaignDraft,reviewKey,existingCampaign} from '../release/src/campaignOrders.ts'
import assert from 'node:assert/strict'
// Reuse the release 2.7.2 balance maps and starting slots.
import {defaults,newGame,houses} from '../release/src/rules.ts'
import {atlasSettings,landscapes} from '../release/src/atlas.ts'
function setup(i,n=2,era='ready',book=0){
 const a=Math.floor(i/18),b=i%18,mode=['conquest','score','beacon'][b%3],terrain=Object.keys(landscapes)[Math.floor(b/3)]
 const size=['normal','large','small','normal'][(a+b)%4]
 const settings={...defaults,mode,terrain,size,era,atlas:atlasSettings(),roster:true,strongholds:true,fairOrders:true,logistics:!!((a+Math.floor(b/3))%2),difficulty:'normal'}
 const seats=Array.from({length:n},(_,id)=>({id,house:(id+a+b)%houses.length,name:'Player '+id,bot:true}))
 const seed=Math.imul(104729,800070+book*5000+i)>>>0
 return newGame(seats,settings,seed)
}
function row(d){process.stdout.write(JSON.stringify(d)+'\n')}
function each(fn){
 const [offset,step,from,count]=process.argv.slice(2).map(Number)
 for(let i=from+offset;i<from+count;i+=step)fn(i)
}
function take(g,policy,s){
 const p=g.active,me=g.players[p],turn=g.turn
 const record=a=>{s.orders++;if(a.type==='research')s.studies++;if(a.type==='factory')s.factories++}
 const play=a=>{apply(g,p,a);record(a)}
 s.turns++
 if(policy==='campaign'){
  const v=campaignView(g,p),style=existingCampaign(v,p),options={style:style??'division',cities:true,launch:true,reserves:true}
  const draft=campaignDraft(v,p,options)
  if (!draft.warning&&draft.orders.length){
   play({type:'approvePlan',turn,options,review:reviewKey(draft),finishTurn:!!style&&g.round>1})
   s.approvals++
   for(const {action:a} of draft.orders){
    if(a.type==='research')s.studies++
    if(a.type==='factory')s.factories++
   }
  }
  if(g.winner===null&&turn===g.turn)play({type:'end'})
 }else{
  if (policy==='legacy') delete g.campaignRivals
  botTurn(g,record)
  g.campaignRivals=true
 }
 assert(g.winner!==null||turn<g.turn)
}
function game(base,players){
 const g=structuredClone(base)
 const stats=players.map((policy,p)=>{
  g.players[p].bot=policy!=='campaign'
  return {policy,style:policy==="campaign"?undefined:g.players[p].rival,turns:0,orders:0,approvals:0,factories:0,studies:0,buys:{}}
 })
 while(g.winner===null&&g.round<=70){
  const p=g.active,start=g.nextId
  take(g,players[p],stats[p])
  // Include recruits on the incoming turn, such as division queues.
  for (const u of g.units) if (u.id>=start && u.p>=0){
   const buys=stats[u.p].buys
   buys[u.kind]=(buys[u.kind]??0)+1
  }
 }
 assert(g.winner!==null)
 assert.equal(new Set(g.units.map(u=>u.at)).size,g.units.length)
 const sample=p=>{return {...stats[p],win:Number(g.winner===p),seat:p}}
 return {round:g.round,winner:g.winner,obs:players.map((_,p)=>sample(p))}
}


// Local policy study. Each of the two mixed games gives Campaign four seats.
// Reversing the assignment means every starting position tries both systems.
each(i=>{
 const n=8,era=i%2?'works':'ready'
 const base=setup(Math.floor(i/2),n,era,131+i%2)
 const common={i,n,era,seed:base.seed,terrain:base.settings.terrain,mode:base.settings.mode,logistics:base.settings.logistics,size:base.settings.size}
 base.settings.rivals='mixed'
 assignLineup(base.players,'mixed',base.seed)
 const rand=random(base.seed ^ 0x4c1f3a21)
 const order=Array.from({length:n},(_,j)=>j)
 for(let j=n-1;j>0;j--){const k=Math.floor(rand()*(j+1));[order[j],order[k]]=[order[k],order[j]]}
 const chosen=order.slice(0,n/2)

 for (const rival of ['campaign','legacy']) for(const flip of [0,1]){
   const policies=base.players.map((_,j)=>chosen.includes(j)===!!flip?rival:'new')
   row({...common,arm:rival,flip,...game(base,policies)})
 }
 row({...common,arm:'mixed',...game(base,base.players.map(()=>'new'))})
})
