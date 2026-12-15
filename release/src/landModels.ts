import type { Pigment } from './doctrine.ts'
import { Grid, type Point, type XY, white, amber, ink, navy, aqua, blue, glass, trim, light, mix, fade, paint, rim, disc } from './pixelGrid.ts'

const faces=[-1,1]
const rubber=0x1a293a,steel=0x96a8b2
export const angleOf=(h:number)=>Math.atan2(Math.sin(h*Math.PI/4)/.58,Math.cos(h*Math.PI/4))
export const parked=(h:number)=>angleOf(h)+(h>=3&&h<=5?.2:-.2)
export const pivot = (h:number) => ({x:-1.45*Math.cos(angleOf(h)), y:-10.88-.8*Math.sin(angleOf(h))})
// The chassis, rotating top and detached top in a replay use one drawing.
// Their separable transforms let the map keep exact facing and timing.
export function motor(p:Pigment,kind:string,h:number,pose?:number,kick=0,part:'whole'|'base'|'cap'='whole') {
  const west=p.doctrine==='western',east=p.doctrine==='eastern',euro=p.doctrine==='european'
  const band=paint(p.color),shade=paint(p.shadow),bright=fade(band,.36)
  const base=west?0xc9b183:east?0x70894e:0x637c83
  const tan=mix(base,white,.3), deep=fade(base,-.48), mid=fade(base,-.22)
  const hull=kind==='tank', rail=kind==='railgun', tow=kind==='recovery', sky=kind==='skyguard'
  const gun=kind==='artillery'
  const fixed=(!hull&&!tow&&!sky)
  // Turning freely in a replay needs a few extra pixels on each side.
  const bearing=pose??parked(h)
  const angle=angleOf(h),g=new Grid(angle,.54,3.5,pose===undefined?0:6)
  const half=tow?6:sky?7.2:hull?(east?7.8:8.4):7.1
  const length=hull?(east?27.5:euro?31:32.1):tow?32:sky?29:24.5
  function wheel(x:number,y:number,z:number,r:number){
    const s=Math.sign(y)
    function wheelFace(off:number,rad:number,c:number) {
      const pts:Point[]=disc(x,z,rad,rad,12).map(([u,v])=>[u,y+s*off,v])
      g.fill(pts,c)
    }
    wheelFace(0,r,rubber)
    wheelFace(.2,r*.74,trim)
    wheelFace(.4,r*.53,base)
    wheelFace(.5,r*.27,deep)
    g.line([x-r*.44,y+s*.6,z+r*.52],[x+r*.09,y+s*.6,z+r*.62],tan,1)
  }
  function carriage(){
    const ramp=length*.5
    g.box(0,0,.65,length-3,half*1.79,5,rubber,1.5,mid)
    for(const s of faces){
      if(tow || (sky&&euro)){
        for(const x of tow?[-11,-4.25,10.35]:[-10,-3.3,3.3,10]){
          g.box(x,s*(half-1.2),0,5.2,2.44,6,rubber,.8)
          wheel(x,s*half,3.2,3.49)
        }
      }else{
        const t=half*s, rail=length/2
        const side:Point[]=[[-rail,t,5.7],[-rail+2.4,t,1.25],[-rail+4,t,.15],[rail-4,t,.15],[rail,t,4.55],[rail,t,6.25],[-rail+2,t,6.25]]
        g.fill(side,ink)
        const n=east?5:6,l=(length-8)/(n-1)
        for(let j=0;j<n;j++)wheel(-rail+4+j*l,t,3.22,Math.min(2.73,l*.52))
        g.line([-rail+4,t,.3],[rail-4,t,.3],trim,1)
        g.line([rail-4,t,.4],[rail,t,4.47],steel,1)
        g.line([-rail+1,t,6],[-rail+4,t,.4],trim,1)
      }
    }
    g.block(rim(0,0, length,half*2+.65,1.65),5.08,3.45,base,base,rim(-1.24,0,length-3.5,half*2,.89))
    for(const s of faces){
      const y=s*(half+.42)
      const x1=-ramp+.84,x2=ramp-1.48
      g.line([x1,y,5.61],[x2,y,5.61],deep,2)
      if (east) {
        g.line([x1,y,6.83],[x2-1.6,y,6.83],band,2)
        for(let x=x1+2;x<ramp-3;x+=5)g.line([x,y,5.3],[x+1.7,y,7.83],mid,3,1)
      } else if(euro){
        g.line([x1,y,7.12],[x2-1.6,y,7.12],mid,4)
        for(let x=x1+1;x<ramp-3;x+=6)g.line([x,y,5.62],[x+2.65,y,8.12],band,3,1)
      } else g.line([x1,y,7.12],[x2-1.6,y,7.12],band,4)
      g.line([x1,y,8.19],[x2-1.6,y,8.19],tan,1)
      for(let x=x1+4;x<ramp-2;x+=4.5)g.line([x,y,5.4],[x-.4,y,8.22],shade,1)
      g.line([x2-1.6,y,7.12],[x2,y-.9*s,6.72],white,3)
      g.line([x1,s*(half-.8),8.7],[x2-1.8,s*(half-.8),8.7],band,3)
      g.line([ramp-.7,s*(half-2),6.2],[ramp-.7,s*(half-3.5),6.2],white,3)
      g.line([-ramp,s*(half-3),6.5],[-ramp,s*(half-2),6.5],amber,2)
    }
    if (euro) {
      for(const s of faces){
        g.top([[7,0],[13,4*s],[9,6.2*s],[7,4*s]],8.66,deep)
        g.top([[-14,3*s],[-7,4*s],[-4,6.75*s],[-12,5*s]],8.7,0x9d9c64)
      }
    }
    const fore=ramp-5.4
    g.box(fore,0,8.56,3.5,6.3,.25,mid,.7,tan)
    g.box(fore-.3,0,8.84,1.7,4.6,.3,navy,.3,trim)
    for(let i=0;i<4;i++)g.line([-ramp+.85+i, -4.5,8.7],[-ramp+.85+i,4.5,8.7],deep,1)
  }
  if(part!=='cap')carriage()
  if(part==='base') {
    g.drum(-1.45,0,8.5,6.2,4.8,.6,trim,ink)
    g.drum(-1.45,0,9.12,4.7,3.7,.2,navy,trim)
    return g.canvas([33,7,73])
  }
  if(tow){
    // A high cab and a yellow recovery boom read independently of the wheelbase.
    const cab=west?9.9:east?6.25:9.8
    const x=west?9:east?6.6:10
    g.box(x,0,8.6,cab,11,7.2,base,1.2)
    g.box(x,0,11.21,cab+.2,11.3,4.1,glass,.9,trim)
    for(const s of faces){
      g.line([x-cab*.2,s*5.7,14.45],[x+cab*.33,s*5.7,14.45],aqua,2)
      g.line([x+cab*.5,s*4.65,14.45],[x+cab*.5,s*.4,14.45],aqua,2)
      g.line([x+cab*.32,s*5.7,15.67],[x+cab*.32,s*5.7,11.22],band,2)
      g.line([x-cab*.5,s*5.56,10],[x+cab*.39,s*5.56,10],band,3)
    }
    g.box(x,0,15.42,cab+.6,11.4,.88,base,1,band)
    g.box(x,0,16.4,1.5,6.2,1.28,trim,.2,amber)
    if(east)g.box(12,0,8.66,6,8.95,3.1,mid,.54,band)
    g.box(-3.7,0,8.4,9,10.44,4.6,base,.56)
    g.box(-3.7,0,13,6.45,6.45,.38,0x17877e,.6,0x1dd9a7)
    g.line([-3.7,-2.35,13.5],[-3.7,2.35,13.5],white,3)
    g.line([-6.2,0,13.5],[-1.2,0,13.5],white,3)
    g.box(-10,0,8.4,4,6,5,trim,.6,amber)
    g.line([-9,0,12.15],[-16.9,0,20],navy,7)
    g.line([-9,0,12.8],[-16.9,0,20.45],amber,5)
    g.line([-9,0,13.7],[-16.9,0,21.15],white,1)
    g.line([-17.4,0,20],[-17.4,0,10],trim,2)
    g.line([-17.4,0,10],[-19,0,11],steel,3)
  }else if(sky){
    g.box(-2,0,8.56,16,11,3,base,1.56,mid)
    g.drum(0,0,11.56,4.5,4.5,3.5,band,bright)
    for(const side of faces){
      for(let j=0;j<(euro?1:2);j++){
        const y=side*(3.56+j*2.95)
        g.line([-8,y,11.2],[7.44,y,20],navy,7)
        g.line([-8,y,11.85],[7.44,y,20.6],base,5,1.74)
        g.line([-8,y,12.85],[7.44,y,21.65],tan,1,2.12)
        g.line([3.5,y,18.25],[5.75,y,19.55],band,6,2.5)
        g.line([6.8,y,20],[7.86,y,20.58],white,4)
      }
    }
    g.line([-9,0,11],[-9,0,20],mid,4)
    if(east)g.drum(-9,0,19,4.56,4.56,1.44,band,light)
    else {
      g.box(-9,0,18,2.7,10,5,glass,.6,band)
      for(const x of [-10.5,-7.5])g.line([x,-4.8,21],[x,4.8,21],aqua,1)
    }
  }else if(fixed){
    const z=rail?14:gun?13.25:12
    g.block(rim(-2,0,15,11,2),8.5,z-8.5,base,tan,rim(-3,0,12,9,1.6))
    g.box(-5,0,z,7.5,9.4,1.3,band,.9,band)
    if(rail){
      g.line([-6,0,z+1.25],[19,0,z+6],navy,9)
      g.line([-6,0,z+2.15],[19,0,z+6.9],aqua,4,3)
      for(const y of [-2.7,2.7]){
        g.line([-4,y,z+1],[18,y,z+5.33],trim,5,2)
        g.line([-4,y,z+2.1],[18,y,z+6.43],light,2,3)
        g.line([-2,y,z+1.35],[3.6,y,z+2.48],band,4,3)
      }
    }else{
      const reach=gun?14.1:19.85,up=gun?9.6:4
      g.line([0,0,z-1],[reach,0,z+up],ink,gun?9:6)
      g.line([0,0,z-.2],[reach,0,z+up+.69],mid,gun?7:4,2)
      g.line([0,0,z+.97],[reach,0,z+up+1.47],tan,2,3.2)
      g.line([reach*.75,0,z+up*.75],[reach*.86,0,z+up*.86],band,gun?10:6,3.6)
      g.line([reach*.95,0,z+up*.95],[reach,0,z+up],navy,gun?8:5,3.8)
    }
  }else{
    // Pivot and recoil are determined by the existing replay clock.
    const shift=-1.45,ax=shift*Math.cos(angle-bearing),ay=shift*Math.sin(angle-bearing)
    g.turn(bearing)
    const dome=east?disc(ax,ay,8.75,6.6):west?
      rim(ax-1.15,ay,17.6,12.9,2):rim(ax,ay,17.44,13.4,3.25)
    const cap=east?disc(ax-.2,ay,4.45,3.3):west?
      rim(ax-1.9,ay,14.68,11.5,1.25):rim(ax-1,ay,12.15,10.9,1.9)
    g.drum(ax,ay,8.5,7,5,1.23,deep,trim)
    if(east) {
      const slope=disc(ax-.2,ay,7.2,5.1)
      g.block(dome,9.69,2.3,base,base,slope)
      g.block(slope,11.99,1.55,fade(base,.25),tan,cap)
      for(const s of faces)g.drum(ax-6.3,ay+s*3.45,10.54,2.56,1.8,2.8,mid,base)
    } else g.block(dome,9.69,4.45,base,base,cap)
    const top=east?13.55:14.2
    g.top(cap,top,east?tan:base)
    if(euro){
      g.top([[ax-6,ay-4],[ax+1,ay-2],[ax-3,ay+5],[ax-6,ay+2]],top+.08,0x959664)
      g.top([[ax+1,ay-4],[ax+6,ay-2],[ax+4,ay+2],[ax+2,ay+1]],top+.08,deep)
      g.box(ax-6,ay,12.46,3.34,9,2.18,mid,.5,trim)
    }
    if(west)g.box(ax-7.8,ay,11.1,4.9,11.2,3.6,mid,1.12,band)
    for(const s of faces){
      const y=ay+s*(east?5.7:6.2),dy=ay+s*(east?3.65:5)
      if(east) {
        const ring=disc(ax,ay,7.95,6)
        for(let j=0;j<ring.length;j++)g.line([...ring[j],11.55],[...ring[(j+1)%ring.length],11.55],band,3)
      } else {
        g.line([ax-5.75,y,11.33],[ax+4.8,y,11.33],shade,5)
        g.line([ax-5.75,y,11.85],[ax+4.8,y,11.85],band,3)
        g.line([ax-5.1,dy,top+.05],[ax+3.1,dy,top+.05],band,3)
      }
      g.line([ax-.8,y,11.85],[ax+1.25,y,11.85],white,3)
      if(euro)g.line([ax+4,y,11.9],[ax+8.25,ay,11.95],bright,3)
    }
    g.drum(ax-2.1,ay-1.7,top,2.9,2.8,1.2,deep,tan)
    g.drum(ax-2.1,ay-1.7,top+1.21,2.23,2.15,.45,trim,mid)
    g.box(ax+.52,ay+1.6,top,3.8,2.46,1.08,trim,.6,glass)
    g.line([ax+1.96,ay+.68,top+1.17],[ax+1.96,ay+2.52,top+1.17],aqua,2)
    if(!east)g.line([ax-5,ay-3,top-.6],[ax-5.86,ay-3,top+6.35],steel,1)
    if(east)g.drum(ax-2.45,ay+2.64,top-.6,1.87,1.84,1.64,trim,band)
    if(euro)g.line([ax-5,ay+3,top-.6],[ax-5.86,ay+3,top+5.42],steel,1)
    // A dark rim also separates overlapping surfaces from the top-down view.
    const dist=19.84-kick
    g.line([ax+4.52,ay,12.55],[ax+dist,ay,14.87],ink,8,.7)
    g.line([ax+5,ay,12.71],[ax+dist,ay,14.97],mid,5,2.9)
    g.line([ax+5,ay,13.3],[ax+dist,ay,15.64],tan,2,4.6)
    g.line([ax+dist-4.3,ay,14.34],[ax+dist-2.55,ay,14.56],band,5,6)
    g.line([ax+dist-1.81,ay,14.63],[ax+dist,ay,14.93],navy,6,7)
    g.line([ax+dist-1.71,ay,15.42],[ax+dist-.91,ay,15.54],steel,2,8)
  }
  return g.canvas(part==='cap'?undefined:[33,7,73])
}
