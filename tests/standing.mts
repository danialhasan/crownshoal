import assert from 'node:assert/strict'
import { apply, defaults, dist, newGame, sight, troops, type Kind, type Unit } from '../release/src/rules.ts'
import { publicGame } from '../release/src/view.ts'
import { commandPlan } from '../release/src/commandPlan.ts'
import type { TaskGroup } from '../release/src/groupOrders.ts'

function board() {
  const g = structuredClone(newGame([0,1].map(id => ({id, house:id, bot:id!==0, name:'Side '+id})), {...defaults, strongholds:true}, 3901))
  g.cells = g.cells.map(({q,r,id})=>({q,r,id,terrain:'grass',owner:null}))
  g.players[0].seen = g.cells.map(c=>c.id)
  delete g.players[0].chart
  g.units = []
  const tile = (x:number,y=0) => g.cells.find(c=>c.q===x&&c.r===y)!
  const town = (x:number,y:number,owner:number|null,capital:number|null=null) => {
    const c=tile(x,y)
    c.city={name:'City',capital,trained:false,pop:1}
    c.owner=owner
    return c.id
  }
  const crew = (x:number,y=0,p=0,kind:Kind='scout',hp:number=troops[kind].hp)=>{
    const u:Unit={id:g.units.length+1,at:tile(x,y).id,p,kind,hp,moved:false,used:false}
    g.units.push(u)
    return u
  }
  const task = (options:Partial<TaskGroup>={}):TaskGroup=>({id:1,job:'control',radius:3,fire:'free',
    members:g.units.filter(u=>u.p===0).map(u=>u.id),targets:[tile(0).id],...options})
  function check(order=task()) {
    const save=JSON.stringify(g)
    const rows=commandPlan(g,0,[order])
    assert.equal(JSON.stringify(g),save)
    assert.deepEqual(commandPlan(JSON.parse(save),0,[order]),rows)
    assert.deepEqual(commandPlan(publicGame(g,0,sight(g,0)),0,[order]),rows)
    if(!order.division && rows.length) {
      const replay=JSON.parse(save)
      apply(replay,0,{type:'groupOrder',order,dispatch:true})
      for(const [i,row] of rows.entries()){
        const report=replay.players[0].reports[i]
        assert.equal(report.unit,row.id)
        for(const key of ['move','attack','finish','goal','clearField','reason'] as const)
          assert.equal(report[key],row[key])
      }
    }
    return rows
  }
  return {g,tile,town,crew,task,check}
}
import {progressGroups} from '../release/src/groupOrders.ts'
{
  const {g,town,crew,task,check,tile}=board()
  const first=town(0,0,0), next=tile(-5).id
  crew(-1,0,0,'guard')
  crew(0,0,1,'scout',1)
  g.players[0].groups=[task({job:'capture',targets:[first,next]})]
  progressGroups(g,0)
  const route=g.players[0].groups[0]
  assert.deepEqual(route.targets,[first,next])
  const [row]=check(route)
  assert.equal(row.attack,first)
  assert.equal(row.finish,first)
  route.targets=[first]
  progressGroups(g,0)
  assert.equal(g.players[0].groups[0].job,'capture')
  g.units.pop()
  progressGroups(g,0)
  assert.equal(g.players[0].groups[0].job,'defend')
}
{
  const {town,crew,task,check}=board()
  town(0,0,0);town(1,0,null);crew(0,0,0,'guard')
  assert.equal(check(task({job:'defend'}))[0].move,undefined)
}
{
  const {town,crew,task,check,g,tile}=board()
  town(0,0,0);town(-3,0,null);crew(-5,0,0,'guard')
  const [r]=check(task({job:'defend',radius:2}))
  assert.ok(r.move!==undefined && !g.cells[r.move].city && dist(g.cells[r.move],tile(0))<5)
}
{
  const {g,town,crew,task,check}=board()
  town(0,0,0);const a=crew(0,0,0,'guard');crew(1,0,1,'titan')
  const b=crew(0,1,0,'guard');b.engagement='return'
  const order=task({job:'defend',members:[a.id],division:{name:'East',mode:'auto',cities:[]}})
  g.players[0].groups=[order,task({id:2,members:[b.id],division:{name:'West',mode:'paused',cities:[]}})]
  assert.equal(check(order)[0].attack,undefined)
  delete b.engagement
  assert.equal(check(order)[0].attack,undefined)
}
{
  const {town,crew,task,check}=board()
  const unsafe=town(0,0,null),safe=town(-3,0,null)
  crew(-1,0,0,'guard');crew(1,0,1,'titan');crew(1,1,1,'titan')
  for (const fire of ['return','free'] as const) {
    const [row]=check(task({fire}))
    assert.equal(row.goal,safe)
    assert.equal(row.move,safe)
    assert.notEqual(row.finish,unsafe)
  }
}
for(const mode of ['ready','manual','return','spent','skip']){
  const {g,town,crew,task,check}=board()
  town(0,0,0);crew(0,0,0,'guard',4);crew(1,0,1,'titan',5)
  const b=crew(0,1,0,'ranger')
  if (mode==='manual') b.manual=true
  if (mode==='return') b.engagement='return'
  if (mode==='spent') b.used=true
  if (mode==='skip') b.skipTurn=g.turn
  const rows=check(task({job:'defend',division:{name:'East',mode:'auto',cities:[]}}))
  if(mode==='ready') assert.deepEqual(rows.map(r=>r.attack),[g.units[1].at,g.units[1].at])
  else assert.equal(rows[0].attack,undefined,mode)
}
{
  const {town,crew,task,check}=board()
  town(2,0,0);crew(2,0,0,'guard');crew(3,0,1,'scout',1);crew(-3,0,0,'guard')
  const [post,recruit]=check(task({job:'defend'}))
  assert.equal(post.move,undefined)
  assert.equal(post.finish,undefined)
  assert.ok(recruit.move!==undefined)
}
{
  const {g,town,crew,task}=board()
  const site=town(5,0,1)
  crew(-4,0,0,'guard')
  g.players[0].groups=[task({job:'capture',targets:[site]})]
  assert.ok(!sight(g,0).has(site))
  progressGroups(g,0)
  const before=structuredClone(g.players[0].groups)
  crew(5,0,1,'guard')
  progressGroups(g,0)
  assert.deepEqual(g.players[0].groups,before)
  assert.equal(before[0].job,'capture')
}
{
  const {town,crew,check}=board()
  const center=town(0,0,null)
  crew(-1).used=true
  const ready=crew(-2,1)
  const rows=check()
  assert.deepEqual(rows.map(r=>r.id),[ready.id])
  assert.equal(rows[0].move,center)
}
// A mission which includes the capital must not give it away for a
// nearby prize. When the approach clears, the order can advance again.
for (const job of ['campaign','control','defend'] as const) {
  const {g,town,crew,task,tile,check}=board()
  const capital=town(0,0,0,0)
  const prize=town(-1,0,null)
  const guard=crew(0,0,0,'guard')
  const enemy=crew(1,-1,1,'scout')
  for(const fire of ['free','return'] as const){
    const [row]=check(task({job,fire}))
    assert.equal(row.move,undefined)
    assert.equal(row.finish,undefined)
    assert.equal(row.from,capital)
    if(fire==='return') assert.equal(row.attack,undefined)
  }
  enemy.at=tile(5,0).id
  if(job!=='defend'){
    const [row]=check(task({job,fire:'return'}))
    assert.equal(row.move,prize)
    assert.equal(guard.at,capital)
  }
}
// A second contact nearby should not pull a ready unit away from a
// survivable action on the marked town. Changing the engagement rule
// still suppresses the action.
for (const job of ['capture','defend','control'] as const) {
  const {town,crew,task,check,g}=board()
  const focus=town(0,0,job==='defend'?0:1)
  crew(-1,0,0,job==='control'?'ranger':'guard')
  crew(0,0,1,job==='control'?'guard':'titan',5)
  crew(0,-1,1,'guard')
  const [direct]=check(task({job}))
  assert.equal(direct.attack,focus,job)
  const [limited]=check(task({job,fire:'return'}))
  assert.equal(limited.attack,undefined)
  assert.equal(g.players[0].groups,undefined)
}

console.log('Standing-order cases passed for occupied and unseen stops, Defend posts and approaches, eligible support, capital coverage, and safe Control options.')
