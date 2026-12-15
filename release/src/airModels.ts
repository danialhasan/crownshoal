import { type Pigment } from './doctrine.ts'
import { Grid, type Point, type XY, type Color, white, amber, ink, trim, light, aqua, blue, navy, glass, mix, fade, paint, disc } from './pixelGrid.ts'

const sides = [-1,1] as const
type Side = typeof sides[number]
// Air pieces have a steeper viewing angle than surface pieces. Their wings
// remain distinct even at the smallest board zoom with full tokens enabled.
export function aircraft(p:Pigment,kind:string,angle:number) {
  const west=p.doctrine==='western', east=p.doctrine==='eastern',euro=p.doctrine==='european'
  const jet=kind==='jet', survey=kind==='awacs', drone=kind==='drone'
  const body=west ? 0xafbfc9 : east ? 0x729bcb : 0x8c9f98
  const band=paint(p.color), shade=paint(p.shadow),bright=fade(band,.43)
  const g=new Grid(angle,jet?.8:drone?.68:.62,jet?-8:drone?-8:-8.5)
  const span=(s:Side,coords:XY[],z:number,c:Color)=>{
    const a:XY[]=coords.map(([x,y])=>[x,y*s])
    g.top(a,z,c)
  }
  function fin(x:number,y:number,z:number,w:number,h:number,s:number,lean:number,sweep:number) {
    const a:Point=[x,y,z], b:Point=[x+w,y,z], c:Point=[x+w-sweep,y+lean*s,z+h],d:Point=[x-1,y+lean*s,z+h]
    const leg=(p:Point,q:Point,t:number):Point=>[p[0]+t*(q[0]-p[0]),p[1]+t*(q[1]-p[1]),p[2]+t*(q[2]-p[2])]
    g.fill([a,b,c,d],s===1?body:fade(body,-.24))
    g.fill([leg(a,d,.29),leg(b,c,.29),c,d],band)
    g.line(leg(a,d,.57),leg(b,c,.57),white,2)
    g.line(a,d,shade,2)
    g.line(d,c,bright,2)
    g.line(b,c,light,1)
  }
  function window(x:number,l:number,z:number,w:number,h:number){
    g.pod([[x-l*.52,z-.22,.35,.18],[x-l*.2,z,w,h*.78],[x+l*.12,z,w,h],[x+l*.36,z,w*.8,h*.62],[x+l*.50,z-.22,.3,.3]],0,glass)
    g.line([x-l*.18,-.25,z+h*.78],[x+l*.18,-.25,z+h],aqua,2)
    g.line([x+l*.11,0,z+h],[x+l*.26,0,z+h*.87],white,1)
    for(const s of sides)g.line([x-l*.05,0,z+h],[x-l*.18,s*w,z],navy,1)
  }
  if(jet){
    for(const s of sides){
      const wing:XY[]=euro?[[12,1],[-8,16],[-12,16],[-11,2]]:
        east?[[9,1],[3,6],[-6,16],[-11.5,16],[-8,4],[-5,1]]:
        [[7,1],[-3,14],[-5,15],[-10,15],[-7,2]]
      span(s,wing,-.9,navy)
      span(s,wing,0,body)
      const a=wing[0],b=wing[1],d=wing[wing.length-2]
      span(s,[[a[0],1],[b[0],b[1]],[d[0]+2,d[1]],[-5,3]],.06,fade(body,s<0?.18:-.1))
      if(east) {
        span(s,[[3,6],[-5,15],[-9,10],[-5,6]],.12,0x526f99)
        span(s,[[1,6],[-4,11],[-5,8],[-2,4]],.16,0xbed8df)
        span(s,[[-8,5],[-11,15],[-6,12]],.14,0x8ab7d2)
      }
      if(euro) {
        span(s,[[10,2],[6,9],[4,8],[6,2]],.55,trim)
        span(s,[[10,2],[6,9],[4,8],[6,2]],1.12,fade(body,.45))
        g.line([6,9*s,1.2],[4,8*s,1.2],band,2)
      }
      const tip=west?15:16, front=west?-3:east?-6:-8
      span(s,[[front+3,tip-4],[front,tip],[d[0],tip],[d[0]+.8,tip-4]],.2,band)
      g.line([a[0],s,.1],[front,s*tip,.1],light,1)
      g.line([d[0],s*tip,.15],[-7,s*4,.15],trim,1)
      g.line([front+1,s*tip,.26],[d[0]-1,s*tip,.26],white,2)
      if(!euro){
        span(s,[[-9,1],[-14,9],[-18,9],[-16,2]],.65,s===1?body:fade(body,-.2))
        span(s,[[-13,6],[-14,9],[-18,9],[-17,6]],.73,band)
        g.line([-10,s*2,1],[-14,s*9,1],light,1)
      }
      const y=s*(euro?1.65:east?3:2.35)
      g.pod([[-17,-.45,1.44,1.6],[-14,-.35,1.9,1.85],[-7,0,2,2],[3,0,1.45,1.56],[east?7:4,.2,.3,.65]],y,body)
      g.pod([[-18.4,-.45,1.24,1.3],[-16,-.45,1.48,1.57]],y,trim)
      g.line([-18.5,y-1,-.4],[-18.5,y+1,-.4],amber,2)
      g.line([-13,y,1.54],[-4,y,2],s<0?light:fade(body,.1),2)
      if(!euro)fin(west?-15:-15.6,y,1,west?8:6,west?7.6:5.8,s,west?.32:2.9,west?3.1:3.6)
    }
    g.pod([[-15,0,1.7,1.5],[-9,0,2.8,2.2],[3,0,2.6,2.5],[11,.15,2.1,1.8],[18,.18,1,1],[21,.12,.12,.15]],0,body)
    g.line([-10,0,2.22],[2,0,2.55],band,3)
    g.line([11,0,2.04],[19,0,.95],light,2)
    g.line([17.5,0,1],[21,0,.2],trim,2)
    window(7.5,9,1.86,1.97,1.68)
    if(euro)fin(-14.5,0,1.62,10,7.46,1,0,5.4)
    return g.canvas([26,6,80])
  }
  if(survey){
    const shell=mix(body,0xffffff,.55)
    for(const s of sides){
      const tip=euro?-5:east?-7:-8
      const wing:XY[]=[[6,1],[tip,17.4],[tip-3.2,17.4],[-3.3,1]]
      span(s,wing,-1.1,trim);span(s,wing,-.35,body)
      g.line([6,s,-.2],[tip,17.4*s,-.2],light,2)
      g.line([-3.5,s,-.2],[tip-3.2,17.4*s,-.2],trim,1)
      span(s,[[tip+2.8,14.3],[tip,17.4],[tip-3.2,17.4],[tip-2,14.3]],0,band)
      for(const off of euro?[8.5]:[6,11.3]){
        const x=7-off*.74
        g.pod([[x-3,-2,1,1],[x-.7,-1.95,1.45,1.4],[x+2.5,-1.85,1.34,1.4]],s*off,band)
        g.line([x,s*off,-.49],[x+2.4,s*off,-.39],white,1)
      }
      const ht=east?6.8:1
      span(s,[[-12,.1],[-18,8],[-20.3,7.5],[-17,.2]],ht,body)
      span(s,[[-16,5],[-18,8],[-20,7.6],[-19,5]],ht+.1,band)
    }
    g.pod([[-20,1.25,.65,.72],[-14,.35,1.92,2],[-9,0,2.35,2.4],[12,0,2.45,2.44],[16,0,2.24,2.35],[18,-.2,1.61,1.64],[20,-.68,.56,.77]],0,shell)
    for(const s of sides){
      g.line([-13,s*1.8,.2],[14,s*2.35,.2],band,2)
      for(let x=-10;x<13;x+=2)g.line([x,s*2.12,1],[x+.12,s*2.12,1.35],trim)
      g.line([15,s*1.91,1.23],[17,s*1.2,1.96],glass,2)
      g.line([17,s*1.2,1.96],[17.6,0,2],navy,2)
    }
    fin(-18,0,1.2,7.2,7.6,1,0,4.1)
    g.line([-9,0,2.48],[13,0,2.5],light,2)
    if(euro){
      for(const x of [-7,2]) g.box(x,0,2.2,1.8,1.6,3,trim)
      g.box(-2.4,0,5.2,16,2.8,2.2,navy,.65,band)
      g.line([-9,0,7.6],[4,0,7.6],white,2)
    }else{
      for(const s of sides)g.line([-4,s*1.6,2],[-3,s*3,5.8],navy,3)
      const x=east?-1.7:-3.7,r=east?7.2:7.5
      g.drum(x,0,5,r,r,1.6,trim,ink)
      g.drum(x,0,6.6,r-.35,r-.35,.62,shell,navy)
      g.top(disc(x,0,r-1,r-1),7.25,east?0x426986:0x2b4157)
      g.line([x-6.2,0,7.55],[x+6.2,0,7.55],white,4)
      g.line([x-6.2,0,7.7],[x+6.2,0,7.7],band,2)
    }
    return g.canvas([29,6,80])
  }
  if(drone){
    for(const s of sides)for(const j of sides){
      const x=(west?10:east?11:9)*j,y=(west?10:east?8:11)*s
      g.line([0,0,0],[x,y,0],navy,7)
      g.line([0,0,.6],[x,y,.6],body,4)
      g.line([x*.68,y*.68,1],[x,y,1],band,4)
      g.drum(x,y,.3,2,2,2,trim,light)
      const r=west?5:4.65
      if(!east) {
        const frame=disc(x,y,r,r)
        for(let k=0;k<frame.length;k++)g.line([...frame[k],2.3],[...frame[(k+1)%frame.length],2.3],euro?band:trim,2)
      }
      const t=j*wobble(s)
      g.line([x-4,y-t,2.6],[x+4,y+t,2.6],light,2)
      g.line([x+t,y-4,2.6],[x-t,y+4,2.6],navy,2)
      g.drum(x,y,2.5,1.5,1.5,.85,band,amber)
    }
    g.box(0,0,-2,14,8,4,band,3,body)
    g.box(.2,0,2,10,6,1.4,shade,1,band)
    g.box(-1.4,0,3.4,2.6,5,.12,white)
    g.drum(6,0,-3.1,3,3,4.8,glass,navy)
    g.line([7,-1,.55],[8.7,.85,.55],aqua,3)
    return g.canvas([19,6,79])
  }
  // Early planes keep a straight wing and propeller silhouette.
  for(const s of sides){
    const sweep=west?1:east?4:2.4
    span(s,[[8,0],[7-sweep,18],[1-sweep,18],[-2,0]],0,body)
    span(s,[[7.2-sweep,13],[7-sweep,18],[1-sweep,18],[1-sweep,13]],.2,band)
    span(s,[[7.4-sweep,11],[7.4-sweep,12],[1-sweep,12],[1-sweep,11]],.3,white)
    span(s,[[-9,0],[-14,8],[-18,7],[-15,0]],.7,band)
  }
  g.pod([[-18,0,.64,.6],[-4,.2,2.4,2.8],[10,0,3,3],[14,0,2.5,2.5]],0,body)
  fin(-16,0,1.3,7,5.5,1,0,3.8)
  window(2,9,2.5,2.4,2.5)
  g.pod([[10,0,3.1,3.1],[13.7,0,2.75,2.75],[15.7,0,1.3,1.3]],0,band)
  g.line([16,-4,4],[16,4,-4],navy,3)
  g.line([16,-4,4],[16,-3.4,3.4],white,3)
  g.line([16,0,0],[17.7,0,0],amber,4)
  return g.canvas([24,5,77])
}
function wobble(side:number){return side===1?2:-1.2}
