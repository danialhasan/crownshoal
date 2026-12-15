import {houses,troops,basePower,territory,maxHp,level,sight,score,type Game} from '../src/rules.ts'
function valid(test:unknown):asserts test{if(!test)throw new Error('This turn cannot be transferred.')}
const assert={ok:valid as (x:unknown,why?:string)=>void,equal:(a:unknown,b:unknown)=>valid(a===b)}
function compact<T extends object>(v:T,keys:string[]) {
  return Object.fromEntries(keys.filter(k=>Object.hasOwn(v,k)).map(k=>[k,(v as any)[k]]))
}
export function exportMission(g: Game,player:number) {
  assert.equal(g.active,player);assert.equal(g.winner,null)
  assert.ok(g.players[player] && !g.players[player].bot && !g.players[player].out)
  assert.ok(g.players.every(p=>p.id===player || p.bot),'local solo missions only')
  const width=2*g.radius+1, height=width
  const coord=(c:Game['cells'][number])=>({x:c.q+g.radius,y:c.r+g.radius})
  const index=(c:Game['cells'][number])=>(c.r+g.radius)*width+c.q+g.radius
  const tiles=[...g.cells].sort((a,b)=>index(a)-index(b))
  assert.equal(tiles.length,width*height)
  for(const [i,c] of tiles.entries()) {assert.equal(index(c),i);assert.equal(g.cells[c.id],c)}
  const visible=sight(g,player),explored=new Set(g.players[player].seen)
  const safeName=(name:string)=>/^[\p{L}\p{N} .’'-]{1,36}$/u.test(name)?name:'Settlement'
  const progress=g.players[player]
  const data={
    version:'starwake-1',width,height,player,turn:g.turn,round:g.round,seed:g.seed>>>0,
    land:tiles.map(c=>Number(c.terrain!=='sea')),owners:tiles.map(c=>c.owner??territory(g,c)?.owner??-1),
    tileIds:tiles.map(c=>c.id),terrain:tiles.map(c=>c.terrain),
    visible:tiles.map(c=>Number(visible.has(c.id))),explored:tiles.map(c=>Number(explored.has(c.id)||visible.has(c.id))),
    improvements:tiles.filter(c=>c.district||c.work||c.built!==undefined||c.beacon||c.field!==undefined).map(c=>({id:c.id,...coord(c),...compact(c,['built','work','district','beacon','fieldOwner','field'])})),
    houses:g.players.map(p=>({id:p.id,name:p.id===player?'You':houses[p.house].name+' '+(p.id+1),color:(p.tint??houses[p.house]).color,gold:p.gold,score:score(g,p.id),out:p.out})),
    cities:tiles.filter(c=>c.city).map(c=>({id:c.id,...coord(c),name:safeName(c.city!.name),owner:c.owner??-1,hp:5+level(c)*3+(c.city?.wall?3:0),...compact(c.city!,['pop','capital','wall','factory','industry','watch','trained'])})),
    units:g.units.map(u=>{const c=g.cells[u.at];return {id:u.id,...coord(c),name:troops[u.kind].name,owner:u.p,hp:u.hp,maxHp:maxHp(g,u),domain:['plane','drone','jet','awacs'].includes(u.kind)?'air':c.terrain==='sea'?'sea':'land',type:u.kind,move:troops[u.kind].move,power:basePower(g,u.kind),range:troops[u.kind].range, ...compact(u,['moved','used','leader','manual','engagement']),...(u.p===player&&(u as {skipTurn?:number}).skipTurn===g.turn?{standDown:g.round}:{}),commander:!!u.command}}),
    era:g.units.some(u=>u.p===player&&['plane','drone','jet','awacs'].includes(u.kind))?2:g.units.some(u=>u.p===player&&['tank','battleship','artillery','breaker'].includes(u.kind))?1:0,
    progress:{tech:progress.tech,light:progress.light,mode:g.settings.mode,originalSize:g.settings.size,foundingHouse:houses[progress.house].name}
  }
  assert.equal(new Set(data.units.map(u=>u.id)).size,data.units.length)
  assert.ok(data.units.every(u=>u.owner!==player||data.visible[u.y*width+u.x]))
  assert.equal(data.cities.length,g.cells.filter(c=>c.city).length)
  assert.ok(data.units.every(u=>u.hp>0&&u.hp<=u.maxHp))
  return data
}
