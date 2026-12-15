// Exercise the same room API as the Worker with disposable, synthetic players only.
import assert from 'node:assert/strict'
import {create,change,view} from '../release/server/rooms.ts'
import {expandFrontier} from '../release/server/frontier.ts'
import {newGame,defaults,houses,army,cities,moves,capacity,canField,targets,troops,seaArea,atCoordinate} from '../release/src/rules.ts'
import {roster} from '../release/src/unitRoles.ts'
import {defaultAtlas,landscapes,atlasSettings} from '../release/src/atlas.ts'
import {pack,unpack} from '../release/src/changes.ts'
import {advanceRoom,advanceBots} from '../release/src/pacing.ts'
import {supplyNetwork} from '../release/src/supply.ts'
const json=x=>JSON.parse(JSON.stringify(x))
const now=120000
const base={...defaults,pace:'open',terrain:'inland',mode:'conquest',size:'normal',atlas:defaultAtlas,roster:true,era:'ready',logistics:true,strongholds:true}
const home=(g,id)=>cities(g,id).find(c=>c.city.capital===id)
function start(n,extra={}) {
 const settings={...base,...extra}
 const {room,key}=create({name:'Host',op:'create',house:0,settings},'CROWNS',now)
 const go=(key,op,data={},t=now)=>change(room,{op,key,rev:room.rev,...data},t)
 const keys=[key]
 for (let i=1;i<n;i++)keys.push(go(undefined,'join',{name:'Player '+i,house:i%houses.length}).key)
 for (const k of keys.slice(1))go(k,'ready',{ready:true})
 go(key,'start')
 keys.sort((a,b)=>view(room,a,now).you-view(room,b,now).you)
 return {room,key,keys,go,send:(id,action,rev=room.rev)=>go(keys[id],'play',{action,rev})}
}
for(const n of [2,5,8])for(const era of ['works','ready']){
 const {room,key,keys,go,send}=start(n,{era,trial:{roster:true,mode:'invalid'}})
 const g=room.game
 assert.equal(g.settings.trial,undefined)
 assert(g.settings.fairOrders && g.settings.logistics)
 assert.equal(Object.keys(troops).filter(k=>canField(g,k)).length,20)
 for(let p=0;p<n;p++){
  assert.equal(p,g.active)
  const own=army(g,p)
  assert.deepEqual(new Set(own.map(u=>u.kind)),new Set(era==='ready'?[...roster,'scout']:['engineer','scout']))
  const first=json(view(room,keys[p],now))
  assert.equal(army(first.game,p).length,own.length)
  assert(first.game.units.every(u=>u.p===p || first.visible.includes(u.at)))
  if(era==='ready'){
   const rev=room.rev
   const survey={type:'survey',turn:g.turn,sector:p%4}
   assert.throws(()=>send((p+1)%n,survey))
   const cost=g.players[p].gold
   send(p,survey)
   assert.equal(g.players[p].gold,cost-3)
   assert.throws(()=>send(p,survey,rev))
   assert.throws(()=>send(p,survey))
   for(const k of keys){
    const r=json(view(room,k,now))
    assert.equal(!!r.game.players[p].survey,r.you===p)
    assert(r.game.units.every(u=>u.p===r.you||r.visible.includes(u.at)))
    assert(!r.supplyBySeat)
    assert.deepEqual(r.supply,room.supplyBySeat[r.you])
    if(r.you===p)assert(r.supply)
    if(r.you===p)assert.deepEqual(unpack(first,json(pack(first,r,false,true))),r)
   }
   const at=home(g,p).id
   send(p,{type:'train',at,kind:'jet'})
   assert.equal(army(g,p).length,10)
   assert.throws(()=>send(p,{type:'train',at,kind:'jet'}))
  }else assert.throws(()=>send(p,{type:'survey',turn:g.turn,sector:1}))
  send(p,{type:'end'})
  assert(!view(room,keys[p],now).game.players[p].survey)
 }
 assert.equal(g.round,2)
 console.log('PASS',n,era,'room, projection, resume and turn cycle')
}
{
 const {room,keys,send}=start(2,{roster:undefined})
 assert(!room.game.settings.roster)
 assert.equal(Object.keys(troops).filter(k=>canField(room.game,k)).length,12)
 assert.throws(()=>send(0,{type:'survey',turn:1,sector:0}))
 assert.throws(()=>send(0,{type:'train',kind:'engineer',at:home(room.game,0).id}))
 console.log('PASS old rooms retain the old roster')
}
{
 const {room,go,keys,send}=start(3,{size:'small'})
 room.seats[0].bot=true
 const g=room.game=newGame(room.seats.map(({id,name,bot,house})=>({id,name,bot,house})),room.settings,2)
 let tick=now
 const step=()=>go(keys[1],'poll',{},tick+=6000)
 const until=turn=>{for(let i=0;g.turn<turn&&i<400;i++)g.active===0?step():send(g.active,{type:'end'})
  assert.equal(g.turn,turn)}
 until(7)
 assert.equal(g.active,0)
 // Persist a partial bot turn, as a release before batching would do.
 advanceBots(room,1,true)
 assert(room.plan?.actions.length)
 send(2,{type:'resign'})
 assert(!room.plan)
 assert(g.players[2].out)
 until(8)
 console.log('PASS resignation drops stale bot plans and the next player can play')
}
for (const n of [2,5]) {
 const {room,key,keys,go,send}=start(n)
 const pos=room.game.units.map(({at})=>room.game.cells[at]).map(c=>[c.q,c.r])
 const {transfer}=go(key,'proposeExpansion',{name:'Guest'})
 for(const k of keys)if(k!==key)go(k,'expansionVote',{proposal:room.expansion.id,approve:true})
 const guest=go(undefined,'joinExpansion',{transfer}).key
 assert(!view(room,guest,now).game)
 for(let i=0;i<n;i++)send(i,{type:'end'})
 const g=room.game,r=view(room,guest,now)
 assert.equal(r.you,n)
 assert.equal(r.game.settings.size,'vast')
 assert.equal(army(g,n).length,9)
 assert.deepEqual(pos,g.units.slice(0,n*9).map(({at})=>[g.cells[at].q,g.cells[at].r]))
 assert.throws(()=>go(undefined,'joinExpansion',{transfer}))
 console.log('PASS late player after',n,'seats gets the same roster by unanimous vote')
}
const samples=Number(process.argv[2])||48
for(let i=0;i<samples;i++){
 const n=i%4+2, seats=Array.from({length:n+1},(_,id)=>({id,name:'Player '+id,house:id,bot:false}))
 const settings={...base,terrain:Object.keys(landscapes)[(i+Math.floor(i/4))%6],size:['small','normal','large'][i%3],atlas:atlasSettings([0,-12,12][Math.floor(i/3)%3],0)}
 const old=newGame(seats.slice(0,n),settings,325367*i+871)
 old.players[0].survey={turn:old.turn,sector:1,echoes:[old.units[9].at]}
 const g=expandFrontier(old,seats[n])
 assert.equal(g.cells[g.players[0].survey.echoes[0]].q,old.cells[old.units[9].at].q)
 assert.deepEqual(g.players[0].survey.echoes,[g.units[9].at])
 assert(g.radius>old.radius && g.radius<=32)
 assert.equal(g.units.length,9*(n+1))
 assert.equal(new Set(g.units.map(u=>u.at)).size,g.units.length)
 assert(army(g,n).every(u=>moves(g,u).size>0))
 assert(capacity(g,n)>9)
 const ship=g.cells[army(g,n).find(u=>u.kind==='destroyer').at],capital=home(g,n)
 assert.equal(ship.work,'harbor')
 assert(capital.city.factory&&ship.built===capital.id)
 assert(seaArea(g,ship)>=6)
 assert(g.players[n].tech.includes('planning'))
 const net=supplyNetwork(g,n)
 assert(army(g,n).every(u=>net.remaining[u.at]>=0))
 assert.equal(g.players[n].gold,16)
 for(const c of old.cells){
  const d=atCoordinate(g,c.q,c.r)
  assert.equal(c.q,d.q);assert.equal(c.r,d.r)
  assert.equal(c.terrain,d.terrain);assert.deepEqual(c.city,d.city)
 }
}
console.log('PASS',samples,'late join layouts preserve the existing land and units')


{
 let all=0, batches=0, visible=0
 for(let i=0;i<80;i++){
  const n=i%4*2+2
  const seats=Array.from({length:n},(_,id)=>({id,name:'Player '+id,house:id%houses.length,bot:id===0}))
  const g=newGame(seats,{...base,size:'small',era:i%3?'ready':'works'},79091+i*167)
  const one={game:structuredClone(g)},grouped={game:g}
  while(one.game.turn===1){
   advanceBots(one,1,true)
   all++
  }
  while(g.turn===1){
   const beat=advanceRoom(grouped)
   assert(++batches<=all)
   if(beat&&beat.action.type!=='end')visible++
  }
  assert.deepEqual(g,one.game)
  assert(!grouped.plan)
 }
 assert(batches<all/2)
 assert(visible>0)
 console.log('PASS 80 identical bot turns,',all,'actions in',batches,'updates including',visible,'observed actions')
}

// Cover both sides of each starting-region and compact-formation boundary.
for (const n of [2,5,8,9,10,16,17,25,26,36,37,49,50,64,65]) {
 const seats = Array.from({length:n},(_,id)=>({id,name:'House '+id,house:id%houses.length,bot:id>0}))
 const settings = {...base,size:'small',terrain:Object.keys(landscapes)[n%6],
  atlas:atlasSettings(n%2 ? 12 : -12,0),...(n>64?{sandbox:{watch:false,seed:31415,gold:16}}:{})}
 const g=newGame(seats,settings,31415+n)
 assert.equal(g.units.length,n*9)
 assert.equal(new Set(g.units.map(u=>u.at)).size,n*9)
 for(const u of g.units){
  assert.equal(targets(g,u).length,0,`opening in ${n} seats in reach of ${u.kind}`)
  assert(moves(g,u).size,`no initial move for ${u.kind} in ${n} seats`)
  if(u.kind==='destroyer')assert(seaArea(g,g.cells[u.at])>=6)
 }
}
console.log('PASS separate opening positions, moves and ports at size boundaries through 65 houses')
