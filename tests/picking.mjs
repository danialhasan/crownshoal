// Compare click and touch targeting against the full painter-order scan.
// Run with Node's TypeScript support after building the local edition.
import '../app/tools/silent-test.cjs'
import { chromium, webkit } from '../app/node_modules/playwright/index.mjs'
import { build } from '../app/node_modules/esbuild/lib/main.js'
import { newGame, defaults, houses } from '../release/src/rules.ts'
import { project } from '../release/src/view.ts'
import { defaultAtlas } from '../release/src/atlas.ts'
import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
const bundle=await build({stdin:{contents:`import { Board } from './board.ts'
  import { overview } from './mapStyle.ts'
  Object.assign(window,{Board,overview})`,resolveDir:fileURLToPath(new URL('../release/src/',import.meta.url)),loader:'ts'},
  bundle:true,write:false,platform:'browser',format:'iife',loader:{'.css':'empty'},
  define:{'import.meta.env.MODE':'"portable"','import.meta.env.VITE_HOSTED':'"1"'}})
const seats=Array.from({length:8},(_,id)=>({id,name:'House '+id,house:id%houses.length,bot:false,seenAt:1000}))
const settings={...defaults,era:'ready',size:'normal',roster:true,strongholds:true,atlas:defaultAtlas}
const game=newGame(seats,settings,330179)
const view=project({code:'CEDARS',host:0,seats,rev:35,deadline:0,settings,game,solo:false},0,1000)
// An unobstructed copy lets the test include all slopes and every map edge.
const uncovered=project({code:'CEDARS',host:0,seats,rev:36,deadline:0,settings,game:{...game,winner:0},solo:false},0,1001)
for(const engine of [chromium,webkit]){
  const phone=engine===webkit
  const browser=await engine.launch(phone?{}:{channel:'chrome',args:['--disable-background-networking','--mute-audio']})
  try{
    const context=await browser.newContext({viewport:phone?{width:390,height:844}:{width:1366,height:810},
      isMobile:phone,deviceScaleFactor:phone?2:1,hasTouch:phone,reducedMotion:'reduce'})
    const page=await context.newPage(),errors=[]
    page.on('pageerror',e=>errors.push(e.message))
    await context.route('**/*',r=>r.abort())
    await page.setContent('<meta name="viewport" content="width=device-width"><canvas style="width:100vw;height:100vh"></canvas>')
    await page.addScriptTag({content:bundle.outputFiles[0].text})
    const stats=await page.evaluate(({view,uncovered})=>{
      if(!window.__silentTrial||window.AudioContext)throw Error('Testing must be silent')
      const b=new window.Board(document.querySelector('canvas'),view,()=>{})
      let tiles=0,units=0,protectedSites=0,edges=0
      const lift=c=>c.height??(c.terrain==='hill'?11:c.terrain==='sea'?0:7)
      for(const r of [view,uncovered]){
        b.update(r,-1)
        for(const z of [.115,.39,.55,1.17,3.71]){
          b.z=z;b.x+=.26;b.y-=.72;b.draw(4200)
          const flat=window.overview(z)>.5
          const centers=r.game.cells.map(c=>({id:c.id,x:(c.q-c.r)*40,y:(c.q+c.r)*24-(flat?0:lift(c))}))
          const scan=(x,y)=>centers.findLast(c=>Math.abs(c.x-x)*.6+Math.abs(c.y-y)<=24.6)?.id??-1
          for(const c of centers){
            const edge=Math.abs(r.game.cells[c.id].q)===r.game.radius||Math.abs(r.game.cells[c.id].r)===r.game.radius
            if(edge)edges++
            for(const [dx,dy] of [[0,0],[41,0],[-41.000001,0],[0,-24.60000001],[0,24.6],[-20,12.59999],[21,-12],[.9,-7.6]]){
              const x=c.x+dx,y=c.y+dy
              if(b.tileAt(x,y)!==scan(x,y))throw Error('Tile boundary mismatch')
              tiles++
            }
          }
          const picks=b.unitPicks.slice().reverse()
          for(const sprite of picks){
            const pixels=sprite.art?.getContext('2d').getImageData(0,0,sprite.art.width,sprite.art.height).data
            sprite.rgba=pixels
          }
          for(const s of picks)for(let i=0;i<24;i++){
            const cx=s.x+(s.art?(i*31)%s.art.width:(i%9)-4),cy=s.y+(s.art?(i*7)%s.art.height:2)
            const point={x:cx*z+Math.round(b.x),y:cy*z+Math.round(b.y)}
            const x=(point.x-Math.round(b.x))/z,y=(point.y-Math.round(b.y))/z
            const terrain=scan(x,y)
            const top=picks.find(u=>{
              if(u.radius!==undefined)return Math.hypot(x-u.x,y-u.y)<=u.radius
              const dx=Math.floor(x-u.x),dy=Math.floor(y-u.y)
              return dx>=0&&dy>=0&&dx<u.art.width&&dy<u.art.height&&u.rgba[(dy*u.art.width+dx)*4+3]>0
            })
            if(b.hit(point,true)!==(top?.at??terrain))throw Error('Sprite hit mismatch')
            units++
            if(terrain>=0&&top&&top.at!==terrain){
              b.sites.set(terrain,true)
              if(b.hit(point,false)!==terrain)throw Error('Marked terrain lost priority')
              b.sites.delete(terrain)
              protectedSites++
            }
          }
        }
      }
      // Imported heights outside the normal bands must still use paint order.
      const high=structuredClone(uncovered)
      const tile=high.game.cells.find(c=>c.q===0&&c.r===0)
      tile.height=95
      b.update(high,-1)
      b.z=1.5
      if(!b.highRelief||b.tileAt(0,-95)!==tile.id)throw Error('Relief fallback mismatch')
      b.destroy()
      return {tiles,units,protectedSites,edges}
    },{view,uncovered})
    assert.deepEqual(errors,[])
    assert(stats.tiles>10000&&stats.edges>100&&stats.units>100&&stats.protectedSites>0)
    console.log('PASS',engine.name(),'map edges, overlap, sprites and marked targets',JSON.stringify(stats))
  } finally {await browser.close()}
}
