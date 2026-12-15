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
  import { overview, style } from './mapStyle.ts'
  Object.assign(window,{Board,overview,style})`,resolveDir:fileURLToPath(new URL('../release/src/',import.meta.url)),loader:'ts'},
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
      // Use drawImage's destination rectangle as the reference. The source
      // artwork has twice as many pixels per side as the token on the map.
      const outputs=new WeakMap(), paint=b.ctx.drawImage.bind(b.ctx)
      b.ctx.drawImage=(art,...args)=>{
        if(args.length===4)outputs.set(art,{w:args[2],h:args[3]})
        return paint(art,...args)
      }
      window.style.badges='off'
      let tiles=0,units=0,protectedSites=0,edges=0,foreground=0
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
            if(sprite.art) {
              const dest=outputs.get(sprite.art)
              if(dest?.w!==46||dest?.h!==48)throw Error('Missing unit draw bounds')
              sprite.rect=dest
            }
          }
          for(const s of picks)for(let i=0;i<24;i++){
            const cx=s.x+(s.art?(i*31)%s.rect.w+.25:(i%9)-4),cy=s.y+(s.art?(i*7)%s.rect.h+.25:2)
            const point={x:cx*z+Math.round(b.x),y:cy*z+Math.round(b.y)}
            const x=(point.x-Math.round(b.x))/z,y=(point.y-Math.round(b.y))/z
            const terrain=scan(x,y)
            const top=picks.find(u=>{
              if(u.radius!==undefined)return Math.hypot(x-u.x,y-u.y)<=u.radius
              const left=x-u.x,top=y-u.y
              if((left>=9&&left<37&&top>=43&&top<49)||
                 (u.idle&&left>=5&&left<12&&top>=42&&top<49))return true
              const dx=Math.floor(left*u.art.width/u.rect.w),dy=Math.floor(top*u.art.height/u.rect.h)
              return dx>=0&&dy>=0&&dx<u.art.width&&dy<u.art.height&&u.rgba[(dy*u.art.width+dx)*4+3]>0
            })
            if(b.hit(point,true)!==(top?.at??terrain))throw Error('Sprite hit mismatch at '+[z,x,y]+' expected '+(top?.at??terrain)+' got '+b.hit(point,true))
            units++
            if(terrain>=0&&top&&top.at!==terrain){
              b.walk.set(terrain,1)
              if(b.hit(point)!==top.at)throw Error('Move stole a visible unit click')
              b.walk.delete(terrain)
              b.hits.add(terrain)
              if(b.hit(point)!==top.at)throw Error('Attack stole a visible unit click')
              b.hits.delete(terrain)
              foreground++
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
      return {tiles,units,protectedSites,edges,foreground}
    },{view,uncovered})
    // Use the browser's real pointer events on a visible piece, including a part
    // above its diamond. Render the actual art with one output pixel per sample.
    const inputs=await page.evaluate(view=>{
      const canvas=document.querySelector('canvas')
      const results=window.results=[]
      // A crew on a low town projects up over the neighboring diamond.
      const c=view.game.cells.find(c=>c.city&&c.owner===view.you)
      c.height=0
      const u=view.game.units.find(u=>u.p===view.you)
      u.at=c.id
      u.kind='engineer'
      view.game.units=[u]
      const b=window.testBoard=new window.Board(canvas,view,(at,type)=>results.push({at,type}))
      b.z=2; b.x=b.w/2-(c.q-c.r)*80; b.y=b.h/2-(c.q+c.r)*48
      b.pan=undefined
      window.style.badges='all'
      b.draw(4200)
      const pick=b.unitPicks.find(p=>p.id===u.id)
      const box=canvas.getBoundingClientRect()
      const screen=(x,y)=>({x:box.x+(Math.round(b.x)+x*b.z)*box.width/b.w,y:box.y+(Math.round(b.y)+y*b.z)*box.height/b.h})
      const mask=document.createElement('canvas')
      mask.width=92;mask.height=96
      const ctx=mask.getContext('2d')
      ctx.drawImage(pick.art,0,0,92,96)
      const data=ctx.getImageData(0,0,92,96).data
      const points=[]
      for(let y=0;y<80&&!points.length;y++)for(let x=24;x<72;x++){
        const px=pick.x+x/2,py=pick.y+y/2
        if(b.tileAt(px,py)===u.at || ![-2,-1,0,1,2].every(dx=>
          [-2,-1,0,1,2].every(dy=>data[((y+dy)*92+x+dx)*4+3]===255))) continue
        points.push(screen(px,py))
        b.walk.set(b.tileAt(px,py),1)
        break
      }
      if(!points.length)throw Error('No raised opaque sample')
      points.push(screen(pick.x+8,pick.y+10),screen(pick.x+23,pick.y+46))
      b.box={moved:true,from:{x:Math.round(b.x)+(pick.x+21)*2,y:Math.round(b.y)+(pick.y+22)*2},
        to:{x:Math.round(b.x)+(pick.x+25)*2,y:Math.round(b.y)+(pick.y+26)*2}}
      if(!b.boxIds().includes(u.id))throw Error('Box missed visible center')
      b.box=undefined
      return {at:u.at,points}
    },view)
    for(const {x,y} of inputs.points) {
      if(phone)await page.touchscreen.tap(x,y)
      else await page.mouse.click(x,y)
    }
    const results=await page.evaluate(()=>{window.testBoard.destroy();return window.results})
    assert.deepEqual(results,inputs.points.map(()=>({at:inputs.at,type:phone?'touch':'mouse'})))
    assert.deepEqual(errors,[])
    assert(stats.tiles>10000&&stats.edges>100&&stats.units>100&&stats.protectedSites>0)
    console.log('PASS',engine.name(),'map edges, overlap, sprites and marked targets',JSON.stringify(stats))
  } finally {await browser.close()}
}
