// All participants and rooms are disposable. Use the same state transitions as multiplayer.
import assert from 'node:assert/strict'
import {create,change,view} from '../release/server/rooms.ts'
import {defaults,cities,army} from '../release/src/rules.ts'
import {defaultAtlas} from '../release/src/atlas.ts'
const settings={...defaults,mode:'conquest',size:'vast',terrain:'inland',era:'works',pace:'live',strongholds:true,roster:true,atlas:defaultAtlas}
const copy=x=>JSON.parse(JSON.stringify(x))
function match(count=3) {
  const now=100000
  const {room,key:host}=create({op:'create',name:'Cedar',house:0,settings,solo:false},'GUESTS',now)
  const send=(key,op,data={},time=now)=>change(room,{key,op,rev:room.rev,...data},time)
  send(host,'bot',{count:count-2})
  const friend=send(undefined,'join',{house:1,name:'Pine'}).key
  send(friend,'ready',{ready:true})
  room.rotate=true
  send(host,'start')
  assert(room.game.players[0].bot)
  const offer=(botSeat=0)=>send(host,'proposeExpansion',{botSeat,name:'Maple'})
  const vote=(approve=true,botSeat=0)=>send(friend,'expansionVote',{approve,proposal:room.expansion.id,botSeat})
  const join=(transfer,time=now)=>send(undefined,'joinExpansion',{transfer,botSeat:0},time)
  return {host,friend,room,now,send,offer,vote,join}
}
{
  const {room,host,friend,now,send,offer,vote,join}=match()
  assert.throws(()=>send(friend,'proposeExpansion',{botSeat:0,name:'Maple'}))
  assert.throws(()=>offer(room.host))
  assert.throws(()=>offer(99))
  const link=offer().transfer
  assert.throws(()=>send(undefined,'joinExpansion',{transfer:link}))
  assert.throws(()=>send(undefined,'joinExpansion',{transfer:link,botSeat:1}))
  assert.throws(()=>send(friend,'expansionVote',{approve:true,proposal:room.expansion.id}))
  assert.throws(()=>vote(true,1))
  assert.throws(()=>join(link,now+600000))
  const replacement=send(host,'renewExpansion',{proposal:room.expansion.id}).transfer
  assert.throws(()=>join(link))
  const guest=join(replacement)
  assert.throws(()=>join(replacement))
  assert(guest.room.waitingForExpansion && !guest.room.game)
  assert.deepEqual(guest.room.visible,[])
  assert.equal(guest.room.seats.length,1)
  assert(!JSON.stringify(view(room,friend,now)).includes(replacement))
  assert.throws(()=>send(guest.key,'play',{action:{type:'end'}}))
  vote(false)
  assert(!room.expansion && room.seats[0].bot)
  assert.throws(()=>send(guest.key,'poll'))
  room.seats[0].seenAt=now
  assert.throws(()=>offer())
  assert(view(room,host,now).seats[0].canReturn)
}
for(const n of [3,8,29]){
  const {room,host,friend,now,send,offer,vote,join}=match(n)
  const {game:g}=room
  const side=g.radius
  const before=copy(g)
  const invite=offer().transfer
  const guest=join(invite)
  assert(view(copy(room),guest.key,now).waitingForExpansion)
  assert(room.seats[0].bot && g.players[0].bot)
  assert.deepEqual(copy(g),before)
  const voters=room.expansion.voters
  assert.equal(voters.length,2)
  vote()
  assert(view(room,guest.key,now).waitingForExpansion)
  // Resolve a real opening turn for each bot, then both humans.
  let clock=now
  for(let i=0;i<500 && g.players[g.active].bot;i++){
    clock+=3000
    send(host,'poll',{},clock)
  }
  assert.equal(g.active,n-2)
  assert.equal(g.round,1)
  send(friend,'play',{action:{type:'end'}},clock)
  assert.equal(g.active,room.host)
  // A normal turn boundary can capture a village or complete a queue. Compare
  // with the same transition under continued bot ownership.
  const control=copy(room)
  delete control.expansion
  change(control,{key:host,op:'play',rev:control.rev,action:{type:'end'}},clock)
  const oldHouse=g.players[0].house,tech=[...g.players[0].tech]
  if(n===8)send(guest.key,'poll',{},clock=room.deadline+1)
  else send(host,'play',{action:{type:'end'}},clock)
  assert.equal(g.active,0)
  assert.equal(g.round,2)
  assert.equal(g.radius,side)
  assert.equal(room.seats.length,n)
  assert.equal(g.players.length,n)
  assert(!room.expansion && !room.plan && !room.seats[0].bot && !g.players[0].bot)
  assert.equal(g.players[0].name,'Maple')
  assert.equal(g.players[0].house,oldHouse)
  assert.deepEqual(g.players[0].tech,tech)
  assert.deepEqual(copy(army(g,0)),copy(army(control.game,0)))
  assert.deepEqual(copy(cities(g,0)),copy(cities(control.game,0)))
  assert.equal(g.players[0].gold,control.game.players[0].gold)
  assert.deepEqual(copy(g.cells),copy(control.game.cells))
  assert.equal(room.deadline-clock,120000)
  const after=copy(room)
  const joined=view(after,guest.key,clock)
  assert.equal(joined.you,0)
  assert(joined.game && joined.game.units.every(u=>u.p===0 || joined.visible.includes(u.at)))
  change(after,{op:'play',key:guest.key,rev:after.rev,action:{type:'end'}},clock+1)
  assert.equal(after.game.turn,g.turn+1)
  assert.throws(()=>join(invite))
  console.log('PASS',n,'seats, guest inherits a bot at next round after consent, timer and reload')
}
