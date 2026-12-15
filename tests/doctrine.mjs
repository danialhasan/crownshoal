// Each room and seat exists only in memory. No network or real save input.
import assert from 'node:assert/strict'
import {create,change,view} from '../release/server/rooms.ts'
import {defaults,houses,army} from '../release/src/rules.ts'
import {dealLooks,look,matchLooks,playerTint,labels,styles,available} from '../release/src/doctrine.ts'
import {category} from '../release/src/decisions.ts'
import {planOrders} from '../release/src/orders.ts'
import {defaultAtlas} from '../release/src/atlas.ts'

const now=40000
const counts={western:0,eastern:0,european:0}
for(let i=0;i<750;i++){
  const name='TEST'+i.toString(32).padStart(2,'0')
  const order=dealLooks(name)
  assert.deepEqual(order,dealLooks(name.toLowerCase()))
  assert.equal(order.length>=64,true)
  for(let k=0;k<63;k+=3)assert.equal(new Set(order.slice(k,k+3)).size,3)
  counts[order[0]]++
}
for (const n of Object.values(counts)) assert(n>185 && n<305)
assert.equal(category('doctrine'),null)
console.log('PASS repeatable random appearance with coverage of all three styles')

for(const n of [2,5,8]){
  const code='CROWNS'
  const settings={...defaults,mode:'conquest',terrain:'inland',size:'large',pace:'live',era:'works',atlas:defaultAtlas,strongholds:true}
  const state=create({op:'create',name:'Player 1',house:0,settings},code,now)
  const room=state.room, keys=[state.key]
  for(let i=1;i<n;i++){
    const join=change(room,{op:'join',name:'Player '+(i+1),house:i%houses.length},now)
    assert(join.key)
    keys.push(join.key)
  }
  for(const key of keys.slice(1))change(room,{key,op:'ready',ready:true,rev:room.rev},now)
  change(room,{op:'start',key:state.key,rev:room.rev},now)
  const seats=keys.slice().sort((a,b)=>view(room,a,now).you-view(room,b,now).you)
  const send=(p,action,rev=room.rev)=>change(room,{op:'play',key:seats[p],action,rev},now)
  const g=room.game
  assert(g && g.players.length===n && g.round===1)
  matchLooks(code)
  const original=seats.map((_,p)=>look(g,p))
  assert.deepEqual(original,dealLooks(code).slice(0,n))
  const saved=[]
  for(let round=1;round<=6;round++)for(let p=0;p<n;p++){
    assert.equal(g.round,round)
    assert.equal(g.active,p)
    const prior=structuredClone(g), rev=room.rev, deadline=room.deadline
    const style=styles[(p+round)%3], action={type:'doctrine',style,turn:g.turn}
    const other=(p+1)%n
    assert(!available(g,other))
    assert.throws(()=>send(other,action))
    assert.throws(()=>send(p,{...action,turn:g.turn-1}))
    for(const bogus of ['',null,0,false,{},['western'],'constructor','WESTERN','__proto__','wrong'])assert.throws(()=>send(p,{...action,style:bogus}))
    assert.equal(room.rev,rev)
    assert.deepEqual(g,prior)
    if(round<6){
      assert(available(g,p))
      const before=view(room,seats[p],now)
      send(p,{...action,id:other,player:other})
      saved[p]=style
      prior.players[p].doctrine=style
      assert.deepEqual(g,prior)
      assert.equal(room.deadline,deadline)
      assert.equal(room.rev,rev+1)
      assert.throws(()=>send(p,action,rev))
      const peer=view(room,seats[other],now).game
      assert.equal(peer.seed,0)
      assert.equal(look(peer,p),style)
      assert.equal(playerTint(peer,p).doctrine,style)
      const recovered=view(JSON.parse(JSON.stringify(room)),seats[p],now)
      assert.equal(look(recovered.game,p),style)
      assert.equal(playerTint(before.game,p).color,playerTint(recovered.game,p).color)
      assert.equal(playerTint(before.game,p).shadow,playerTint(recovered.game,p).shadow)
      assert.equal(army(before.game,p).length,army(recovered.game,p).length)
      assert(planOrders(before,[action]).rows[0].problem)
      if(round===5){
        send(p,{...action,style:styles[(p+round+1)%3]})
        send(p,action)
        assert.deepEqual(g,prior)
      }
    } else {
      assert(!available(g,p))
      assert.throws(()=>send(p,action),/through round 5/)
      assert.equal(room.rev,rev)
      assert.deepEqual(g,prior)
      assert.equal(g.players[p].doctrine,saved[p])
    }
    send(p,{type:'end'})
    if(round===5)assert.throws(()=>send(p,action))
  }
  assert.deepEqual(room.game.players.map(p=>p.doctrine),saved)
  console.log('PASS',n,'seats, active player only, unchanged clocks and board, peer visibility, fifth-turn lock and reload')
}

// Expansion keeps a single cutoff for the whole map. Joining after it has
// passed still grants a starting look, but cannot give a second choice window.
{
 const settings={...defaults,mode:'conquest',terrain:'inland',size:'small',pace:'live',era:'works',atlas:defaultAtlas,strongholds:true}
 const {room,key}=create({op:'create',name:'Alpha',house:0,settings},'CROWNS',now)
 const go=(key,op,opts={})=>change(room,{key,op,rev:room.rev,...opts},now)
 const peer=go(undefined,'join',{name:'Bravo',house:1}).key
 go(peer,'ready',{ready:true})
 go(key,'start')
 const seats=[key,peer].sort((a,b)=>view(room,a,now).you-view(room,b,now).you)
 const end=()=>go(seats[room.game.active],'play',{action:{type:'end'}})
 go(seats[0],'play',{action:{type:'doctrine',style:'western',turn:room.game.turn}})
 while(room.game.round<5)end()
 const {transfer}=go(key,'proposeExpansion',{name:'Charlie'})
 go(peer,'expansionVote',{proposal:room.expansion.id,approve:true})
 const guest=go(undefined,'joinExpansion',{transfer}).key
 for(let i=0;i<4;i++)end()
 assert.equal(room.game.active,2)
 assert.equal(room.game.round,6)
 assert.equal(room.game.players[0].doctrine,'western')
 matchLooks(room.code)
 assert(styles.includes(look(room.game,2)))
 assert(!available(room.game,2))
 assert.throws(()=>go(guest,'play',{action:{type:'doctrine',style:'western',turn:room.game.turn}}),/through round 5/)
 console.log('PASS expansion preserves the existing choice and locks a late guest')
}
