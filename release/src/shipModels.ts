import type { Pigment } from './doctrine.ts'
import { Grid, type XY, white, amber, ink, navy, aqua, blue, glass, trim, light, mix, fade, paint, rim } from './pixelGrid.ts'

// Sea silhouettes share a low waterline. Deck shapes and the skyline carry the
// role at map zoom, while pennants, portholes and wake read at portrait scale.
export function shipArt(p:Pigment,kind:string,angle:number){
  const west=p.doctrine==='western',east=p.doctrine==='eastern'
  const large=kind==='battleship'
  const hull=east?0x527693:west?0x98aeb6:0x687e82
  const city=mix(hull,light,.33), roof=fade(hull,.33), deck=large?0xc9ae87:fade(hull,-.19)
  const band=paint(p.color),shade=paint(p.shadow)
  const g=new Grid(angle,.5,2.4)
  const sides=[-1,1] as const
  const half=large?6.6:east?5.86:west?4.8:4.2
  const shape=(w:number,b:number,a:number):XY[]=>[
    [a+2,-w*.82],[a+7,-w],[7,-w],[13,-w*.72],[b,0],[13,w*.72],[7,w],[a+7,w],[a+2,w*.82],[a,w*.48],[a,-w*.48]]
  const bottom=shape(half-.95,19.8,-19)
  const top=shape(half,21.4,!large&&!east&&!west?-17.5:-20)
  for(const s of sides){
    // Broken foam lines stay aligned on a turn.
    for(const [x,y,l] of [[-18,1.1,8],[-11,.4,6],[2,.3,8],[-2,1.6,4],[10,-1,6],[14,-2.3,5]]){
      g.line([x,s*(half+y),0],[x+l,s*(half+y*.3-(x>7?1.6:0)),0],0x40c8de,4)
      g.line([x,s*(half+y+.25),.6],[x+l*.75,s*(half+y*.5-(x>7?.9:0)),.5],0xe4fcf8,2)
    }
  }
  g.block(bottom,.34,.96,shade,band)
  g.block(bottom,1.3,3.25,hull,deck,top)
  for(let i=0;i<top.length;i++)g.line([...top[i],4.55],[...top[(i+1)%top.length],4.55],roof,1)
  for(const s of sides){
    g.line([-14,s*half,2.25],[7,s*half,2.25],band,3)
    g.line([-14,s*half,3.8],[7,s*half,3.8],light,1)
    g.line([7,s*half,2.25],[13,s*half*.72,2.25],band,3)
    g.line([13,s*half*.72,2.25],[20.8,0,2.25],band,3)
    for(let x=-11;x<=6;x+=2.4)g.line([x,s*half,3.68],[x+.51,s*half,3.7],navy,1)
    g.line([11,s*(half*.78),3.6],[13,s*(half*.7),3.6],white,2)
  }
  const base=4.56
  function stack(x:number,z:number,w:number,h:number){
    g.box(x,0,z,w,w+1,h,trim,.91,hull)
    g.box(x,0,z+h*.45,w+.22,w+1.18,1.45,band,.91,band)
    g.box(x,0,z+h-.8,w+.22,w+1.18,1.25,trim,.92,trim)
    g.line([x,-w*.35,z+h+.56],[x,w*.35,z+h+.56],navy,2)
  }
  function bridge(x:number,z:number,w:number,h:number){
    g.block(rim(x,0,w+1.3,half*1.62,1.4),z,h,city,roof,rim(x-.35,0,w-.68,half*1.26,1.1))
    g.box(x,0,z+h-2.23,w+.5,half*1.5,1.82,glass,1,roof)
    for(const s of sides){
      g.line([x-w*.34,s*half*.75,z+h-1.6],[x+w*.34,s*half*.75,z+h-1.6],aqua,1)
      for(let i=-2;i<=2;i++)g.line([x+i,s*half*.75,z+h-2.1],[x+i,s*half*.75,z+h-.55],navy,1)
      g.line([x+w*.5+0.25,s*1.8,z+h-1.6],[x+w*.5+.25,0,z+h-1.6],aqua,1)
    }
    g.box(x-.24,0,z+h-.38,w+.54,half*1.59,.66,white,1.2,light)
    return z+h+.28
  }
  function pennant(x:number,z:number,h:number,d:number){
    const y=0
    g.line([x,y,z],[x,y,z+h],navy,3)
    g.line([x,y,z+.1],[x,y,z+h],light,1)
    g.line([x,y-2,z+h*.43],[x,y+2,z+h*.43],light,1)
    const a=z+h
    // Flags always flutter out to the side for an end-on view.
    const sy=Math.abs(Math.cos(angle))<.4?d:0
    g.fill([[x,y,a-.1],[x-d,sy,a+.42],[x-d+.35,sy,a-2.56],[x,y,a-3]],band)
    g.line([x,y,a],[x-d,sy,a+.45],white,1)
    g.line([x,y,a+.25],[x,y,a+.53],amber,2)
  }
  function detail(x:number,z:number,sign:number){
    g.box(x,0,z,4.9,5.6,2.1,hull,.88,roof)
    g.box(x-.15*sign,0,z+2.05,3.95,4.3,1.33,band,.88,band)
    for(const y of [-1,1]){
      g.line([x+sign,y,z+2.3],[x+5.2*sign,y,z+3],navy,3)
      g.line([x+sign,y,z+2.73],[x+5.2*sign,y,z+3.45],light,1)
    }
  }
  if(large){
    g.box(-2,0,base,19,8.1,2.5,hull,1,city)
    detail(12.2,base,1);detail(7,base+1.5,1);detail(-13,base,-1)
    stack(-8,base+2.5,3.8,6.5);stack(-3.3,base+2.5,3.5,6.5)
    const z=bridge(1.64,base+2.5,5.75,east?6.2:7.5)
    g.box(1.5,0,z,3.4,4.71,2.5,band,.7,light)
    pennant(1.1,z+2.5,6,5.5)
    if(!west)g.line([-8,0,12.8],[-8,0,19.75],navy,2)
  }else{
    g.top(rim(-14.8,0,8,6.35,.4),4.67,trim)
    for(const s of sides)g.line([-17.6,s*1.4,4.95],[-12.5,s*1.4,4.95],white,1)
    g.line([-15.3,-1.6,4.95],[-15.3,1.6,4.95],white,1)
    g.block(rim(-1.4,0,21,half*1.62,1),base,3,city,roof,rim(-1.4,0,18,half*1.3,.8))
    for(const s of sides){
      if (west)g.line([-9,s*half*.76,5.6],[6,s*half*.76,5.6],band,3)
      else for(let x=-9;x<5;x+=4.6)g.line([x,s*half*.82,5],[x+2.4,s*half*.75,7.32],east?band:trim,3)
      g.line([-6,s*half*.75,6.42],[-2,s*half*.75,6.42],white,1)
    }
    const z=bridge(east?1.7:3,base+3,east?5:6,west?4.9:east?6.4:5.5)
    if(east){
      stack(-6.6,base+3,4.65,7.5)
      g.drum(-1,0,z,1.64,1.64,3.35,city,white)
      for(const s of sides){
        g.box(8.5,2.35*s,base,7,2,1.8,trim,.33,city)
        for(let i=0;i<3;i++)g.line([6.5+i*1.85,1.4*s,6.5],[6.5+i*1.85,3.1*s,6.5],navy,1)
      }
      g.line([-7.8,0,13.8],[-7.8,0,21.4],navy,3)
      g.line([-7.6,0,14],[-7.6,0,21.5],roof,2)
      g.line([-7.8,-2.5,18.8],[-7.8,2.5,18.8],white,2)
      g.box(-7.7,0,20.2,1.9,5.25,1.34,trim,.2,light)
      pennant(1.4,z,8.5,5)
    }else if(west){
      stack(-7.66,base+3,3.4,4.5); stack(-2.71,base+3,3.5,5.86)
      g.box(2.85,0,z,3.5,3.8,2.27,city,.5,light)
      g.line([1,-2.75,z+4.6],[1,2.75,z+4.6],roof,2)
      pennant(1,z+2,7.5,5.6)
    }else{
      stack(-6.75,base+3,4.1,4.75)
      g.block(rim(1.42,0,5.75,5.75,.75),z,6.65,hull,band,rim(.71,0,2.7,2.75,.45))
      g.box(.65,0,z+6.6,2.9,3.1,1.6,band,.5,light)
      pennant(.62,z+7.9,3.1,4.2)
    }
    g.drum(14,0,base,2.6,2,1.5,hull,city)
    g.box(14,0,base+1.5,2.84,2.64,.8,trim,.6,light)
    if(!east)for(let i=0;i<3;i++)g.line([8+i*1.5,-2,5],[8+i*1.5,2,5],navy,2)
  }
  return g.canvas()
}
