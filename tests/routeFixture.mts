import assert from 'node:assert/strict'
import { newGame, defaults, apply, atCoordinate, sight, troops, type Unit, type Kind } from '../release/src/rules.ts'
import { hull, special } from '../release/src/unitRoles.ts'
import { commandPlan } from '../release/src/commandPlan.ts'
import { validateGroup, progressGroups, maxStops, type Task } from '../release/src/groupOrders.ts'
import { publicGame } from '../release/src/view.ts'

export function make(kind: Kind = 'scout') {
  const g = structuredClone(newGame([0,1].map(id => ({id,name:'House '+id,house:id,bot:false})),
    { ...defaults, strongholds:true, era:'works', size:'large', terrain:'inland', mode:'conquest' }, 340))
  if(special(kind))g.settings.roster=true
  g.cells = g.cells.map(({q,r,id})=>({q,r,id,owner:null,terrain:hull(kind)?'sea':'grass'}))
  g.units = []
  for (const p of g.players) { p.tech=[]; p.seen=[]; p.chart={} }
  const at = (q:number,r=0) => atCoordinate(g,q,r)!
  function city(q:number,r:number,owner:number|null) {
    const c=at(q,r)
    c.terrain='grass'
    c.owner=owner
    c.city={name:'Port '+q,trained:false,capital:owner,pop:1}
    return c
  }
  city(-5,-5,0)
  city(5,5,1)
  function add(x:number,y:number,role:Kind=kind,p=0) {
    const u:Unit = { at:at(x,y).id,id:g.units.length+1,kind:role,moved:false,used:false,hp:troops[role].hp,p }
    g.units.push(u)
    return u
  }
  const u = add(-5,0)
  const task = (stops:number[],ids=[u.id],job:Task['job']='move'):Task =>
    ({ job, members:ids, radius:3, targets:stops, fire:'return' })
  function finish() {
    assert.equal(g.active,0)
    apply(g,0,{type:'end'})
    assert.equal(g.active,1)
    apply(g,1,{type:'end'})
    assert.equal(g.active,0)
  }
  function review(order: Task) {
    const pov=publicGame(g,0,sight(g,0))
    const before=JSON.stringify(g)
    const rows=commandPlan(g,0,[validateGroup(g,0,order)])
    assert.deepEqual(commandPlan(pov,0,[validateGroup(pov,0,order)]),rows)
    assert.equal(JSON.stringify(g),before)
    return rows
  }
  function reveal() {
    g.players[0].seen=g.cells.map(c=>c.id)
    g.players[0].chart=Object.fromEntries(g.cells.map(c=>[c.id,structuredClone(c)]))
  }
  return {g,u,at,add,city,task,finish,review,reveal}
}
