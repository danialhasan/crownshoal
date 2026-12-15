import assert from 'node:assert/strict'
import { newGame, defaults, apply, atCoordinate, sight, dist, moves, refreshWorld, troops, type Unit, type Kind } from '../release/src/rules.ts'
import { commandPlan } from '../release/src/commandPlan.ts'
import { validateGroup, progressGroups, maxStops, type Task } from '../release/src/groupOrders.ts'
import { travelPlan } from '../release/src/travelPlan.ts'
import { publicGame } from '../release/src/view.ts'

import { make } from './routeFixture.mts'
for(const kind of Object.keys(troops) as Kind[]) {
  const {g,u,at,task,finish,review}=make(kind)
  const first=at(3).id, last=at(3,-3).id
  refreshWorld(g)
  assert(!g.players[0].seen.includes(first))
  const order=task([first,last])
  const initial=review(order)[0]
  assert(initial.move !== undefined && moves(g,u).has(initial.move),kind)
  assert.equal(initial.move,travelPlan(g,u,first).next,kind+' review matches first leg')
  assert(sight(g,u.p).has(initial.move),kind)
  apply(g,0,{type:'groupOrder',order,dispatch:true})
  assert.equal(u.at,initial.move)
  assert(!publicGame(g,1,sight(g,1)).players[0].groups)
  const start=u.at
  finish()
  assert.equal(u.at,start,'one action per turn')
  let arrived=false
  for(let i=0;i<16 && u.at!==last;i++) {
    assert.equal(g.players[0].groups![0].targets[0],arrived?last:first)
    finish()
    if(u.at===first)arrived=true
  }
  assert(arrived,kind+' skipped the first point')
  assert.equal(u.at,last,kind+' missed final stop')
  finish()
  assert.equal(u.at,last,kind+' drifted')
}
{
  for(const kind of ['drone','jet'] as const){
    const {g,u,at,add,review,task}=make(kind)
    refreshWorld(g)
    const route=()=>review(task([at(4).id]))[0].move!
    const limit=kind==='drone'?2:3
    assert.equal(dist(g.cells[u.at],g.cells[route()]),limit)
    const outside=add(-5+limit+1,0,'guard',1)
    refreshWorld(g)
    assert(!sight(g,0).has(outside.at))
    const before=route()
    g.units.pop()
    assert.equal(route(),before,'an unknown occupant cannot change the preview')
    add(-3,2,'awacs')
    refreshWorld(g)
    assert.equal(dist(g.cells[u.at],g.cells[route()]),4)
  }
}
{
  const {g,u,at,task,review}=make('tank')
  refreshWorld(g)
  const goal=at(5).id
  const order=task([goal])
  const planned=review(order)
  const route=travelPlan(g,u,goal)
  assert.equal(route.turns,4)
  assert(route.uncertain)
  const copy=structuredClone(g)
  for(const c of copy.cells) if(!sight(g,0).has(c.id)&&!c.city) {c.terrain='sea';c.deep=true}
  copy.units.push({...u,id:997,p:1,at:goal})
  assert.deepEqual(travelPlan(copy,copy.units[0],goal),route)
  assert.deepEqual(commandPlan(copy,0,[validateGroup(copy,0,order)]),planned)
  for(const job of ['capture','defend','control','campaign'] as const)
    assert.throws(()=>validateGroup(g,0,task([goal],[u.id],job)))
  for(const targets of [[],[goal,goal],[-1],[g.cells.length],[0.5],g.cells.slice(0,maxStops+1).map(c=>c.id)])
    assert.throws(()=>validateGroup(g,0,task(targets)))
}
{
  const {g,u,at,add,task,finish,reveal,review}=make('tank')
  const a=add(-4,1)
  // A wall lies between the group and the destination. A legal opening is off-axis.
  for(const c of g.cells)if(c.q===-2&&c.r!==3)c.terrain='sea'
  reveal()
  const mark=at(3).id, last=at(4,-3).id
  const order=task([mark,last],[u.id,a.id])
  const route=travelPlan(g,u,mark)
  assert(route.path.includes(at(-2,3).id))
  const rows=review(order)
  const ends=rows.map(r=>r.move??r.from)
  assert.equal(new Set(ends).size,2)
  apply(g,0,{type:'groupOrder',order})
  apply(g,0,{type:'division',id:1,division:{name:'Gulls',mode:'auto',roe:'return',cities:[at(-5,-5).id]}})
  for(let k=0;k<10;k++) {
    finish()
    if([u.at,a.at].includes(last))break
  }
  const m=g.players[0].groups![0]
  assert.deepEqual(m.targets,[last])
  assert([u.at,a.at].includes(last))
  assert.equal(m.division?.name,'Gulls')
  assert.deepEqual(m.division?.cities,[at(-5,-5).id])
  const edited=task([last,mark],m.members)
  apply(g,0,{type:'groupOrder',order:edited})
  assert.deepEqual(g.players[0].groups![0].division,m.division)
}
{
  const {g,u,at,add,task,finish,reveal}=make()
  const stop=at(2).id, last=at(4).id
  const other=add(2,0)
  reveal()
  apply(g,0,{type:'groupOrder',order:task([stop,last])})
  progressGroups(g,0)
  assert.equal(g.players[0].groups![0].targets[0],stop)
  other.at=at(3,1).id
  apply(g,0,{type:'standDown',id:u.id,turn:g.turn,skip:true})
  finish()
  assert.equal(u.at,at(-5).id)
  const row=commandPlan(g,0,g.players[0].groups)[0]
  const manual=at(-4,1).id
  assert.notEqual(row.move,manual)
  apply(g,0,{type:'move',id:u.id,at:manual})
  finish()
  assert.equal(u.at,manual)
  finish()
  assert.notEqual(u.at,manual)
  const before=u.at
  apply(g,0,{type:'releaseGroup',id:1})
  finish()
  assert.equal(before,u.at)
  assert(!g.players[0].groups?.length)
}
{
  const {g,u,at,task,finish,city,reveal}=make('tank')
  const a=city(-3,0,1), b=city(1,0,null)
  a.city!.capital=null
  a.city!.wall=true
  reveal()
  const order=task([a.id,b.id],[u.id],'capture')
  apply(g,0,{type:'groupOrder',order,dispatch:true})
  assert.equal(u.at,a.id)
  finish()
  assert.equal(a.owner,1)
  assert.equal(g.players[0].groups![0].targets[0],a.id)
  finish()
  assert.equal(a.owner,0)
  assert.equal(g.players[0].groups![0].targets[0],b.id)
  for(let i=0;i<4&&b.owner!==0;i++)finish()
  assert.equal(b.owner,0)
  assert.equal(g.players[0].groups![0].job,'defend')
  assert.equal(u.at,at(1).id)
}
{
  const {g,u,at,task,review,reveal}=make('plane')
  const stop=at(3).id
  at(3).city={name:'Beach',capital:null,trained:false,pop:1}
  reveal()
  assert(travelPlan(g,u,stop).blocked)
  const row=review(task([stop]))[0]
  assert(row.move!==undefined && dist(g.cells[row.move],at(3))<8)
}
console.log('PASS all '+Object.keys(troops).length+' unit kinds, active divisions, fog, privacy, detours, city claims, manual overrides and release.')
