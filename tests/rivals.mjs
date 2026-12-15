// Run with node --experimental-strip-types tests/rivals.mjs. All games are disposable.
import assert from 'node:assert/strict'
import { create, change } from '../release/server/rooms.ts'
import { apply, army, defaults, newGame, sightMask, troops, cities } from '../release/src/rules.ts'
import { botTurn } from '../release/src/bot.ts'
import { advanceBots, advanceRoom, advanceRivals } from '../release/src/pacing.ts'
import { botCampaignPlan, commandPlan } from '../release/src/commandPlan.ts'
import { takesLand } from '../release/src/unitRoles.ts'
import { rivalStrategy, recruit } from '../release/src/rivalStrategy.ts'
import { clans, assignLineup } from '../release/src/rivals.ts'
import { campaignDraft, campaignView } from '../release/src/campaignOrders.ts'

const json = x => JSON.parse(JSON.stringify(x))
const opts = { ...defaults, strongholds:true, roster:true, fairOrders:true, era:'ready', logistics:true, minefields:true }
const seats = Array.from({length:8}, (_,id)=>({name:'Seat '+id, house:id%6, id, bot:id!==7}))
const fresh = (style,seed=3901,extra={}) => {
  const g = newGame(json(seats),{...opts, rivals:style, ...extra},seed)
  assignLineup(g.players,style,seed)
  return g
}
const collect = g => {
  const actions = []
  botTurn(g, a=>actions.push(a))
  assert.equal(actions.at(-1).type, 'end')
  assert(actions.every(a=>!['groupOrder','division','approvePlan','enqueue'].includes(a.type)))
  return actions
}
for (const style of [...clans,'mixed','classic']) {
  for (const era of ['works','ready']) {
    for (const difficulty of ['easy','normal','hard']) {
      const base=fresh(style,3901,{era,difficulty,mode:era==='works'?'score':'beacon'})
      const g=json(base), team=army(g,0)
      assert(g.campaignRivals)
      assert.equal(rivalStrategy(g).style,style==='classic'?undefined:g.players[0].rival)
      assert.equal(botCampaignPlan(g,0,team,g.players[0].rival).length,team.length)
      assert.deepEqual(commandPlan(g,0,[{id:1,members:team.map(u=>u.id),targets:[team[0].at],job:'campaign',fire:'free',radius:3}]),[])
      assert.deepEqual(g,json(base))
      const actions=collect(g)
      assert(actions.some(a=>a.type==='move'||a.type==='attack')||difficulty==='easy')
      const replay=json(base)
      for (const a of actions) apply(replay,0,a)
      assert.deepEqual(json(replay),json(g))
      assert(!g.players[0].reports && !g.players[0].groups)
      for (const advance of [s=>advanceBots(s,1,true),s=>advanceRoom(s),s=>advanceRivals(s,7,1)]) {
        let save={game:json(base)}
        for(let i=0;save.game.active===0 && i<=actions.length;i++) {
          advance(save)
          save=json(save)
        }
        assert(!save.plan)
        assert.deepEqual(save.game,json(g))
      }
      const human=json(base)
      human.players[0].bot=false
      delete human.players[0].rival
      assert.deepEqual(botCampaignPlan(human,0,army(human,0)),[])
      const suggestion=()=>campaignDraft(campaignView(human,0),0,{style:'division',cities:true,reserves:true,launch:true})
      const before=suggestion()
      delete human.campaignRivals
      assert.deepEqual(before,suggestion())
    }
  }
}
console.log('PASS all 6 styles, mixed and balanced, both starts, 3 difficulties, unchanged human approvals, atomic actions and 3 replay paths')
{
  const g=fresh('crown',6721)
  const visible=sightMask(g,0)
  const foe=g.units.find(u=>u.p===1&&!visible.has(u.at))
  assert(foe)
  const plan=rivalStrategy(g), before=collect(json(g))
  foe.kind='tank'
  assert.deepEqual(rivalStrategy(g),plan)
  assert.deepEqual(collect(json(g)),before)
  const near=g.cells.find(c=>visible.has(c.id)&&!c.city&&!g.units.some(u=>u.at===c.id))
  foe.at=near.id
  const alert=rivalStrategy(g)
  assert(alert.preference.breaker>plan.preference.breaker)
  foe.kind='plane'
  assert(rivalStrategy(g).preference.skyguard>plan.preference.skyguard)
}
{
  const bought=new Set()
  for (let i=0;i<20&&bought.size<20;i++) {
    const g=fresh('classic',1052+i)
    const town=cities(g,0)[0]
    g.players[0].gold=30
    const plan=rivalStrategy(g)
    // The complete opening has four town takers and five specialist units.
    // It should first request more ground crews. Then free the starting dock
    // and support slots to exercise the full choice, under the same rules.
    for (let j=0;j<100;j++) assert(takesLand(recruit(g,town,plan,j/100)))
    g.units=g.units.filter(u=>u.p!==0 || takesLand(u.kind))
    for(let j=0;j<1000;j++) {
      const kind=recruit(g,town,plan,j/1000)
      if(!bought.has(kind)) apply(json(g),0,{type:'train',at:town.id,kind})
      bought.add(kind)
    }
  }
  assert.deepEqual(bought,new Set(Object.keys(troops)))
}
console.log('PASS unseen changes leave the bot turn intact, Crown responds to visible changes and all 20 unit types are reachable')
for(const n of [2,5,8]) {
  const {room,key}=create({op:'create',name:'Host',house:0,settings:opts},'RIVALS',10000)
  const send=(op,data={})=>change(room,{key,op,rev:room.rev,...data},10000)
  send('bot',{count:n-1})
  send('start')
  assert(room.game.campaignRivals)
  const bots=room.game.players.filter(p=>p.bot)
  assert.equal(bots.length,n-1)
  assert.equal(new Set(bots.map(p=>p.rival)).size,Math.min(6,n-1))
  assert(bots.every(p=>clans.includes(p.rival)))
  assert(!room.game.players[room.host].rival)
  let saved=json(room)
  for(let i=0;i<500 && saved.game.round<3;i++) {
    const bot=saved.game.players[saved.game.active].bot
    const request=bot?{op:'poll'}:{op:'play',action:{type:'end'}}
    change(saved,{key,...request,rev:saved.rev},20000+i*2500)
    saved=json(saved)
  }
  assert.equal(saved.game.round,3)
  assert.deepEqual(saved.game.players.map(p=>p.rival),room.game.players.map(p=>p.rival))
}
console.log('PASS 2, 5 and 8-seat room handoffs with a reload between every update')

