// Starwake's tiny shipyard. Integer scan lines keep the edges crisp at every zoom.
import { crews, palette } from './artlib/crews.js'
const atlas = new Map()
const ink = '#0b2140', steel = '#485781', pale = '#a1c8db', white = '#fffbe1', cream = '#ffdf99',
  amber = '#ed8b2c', gold = '#ffca34', wood = '#a35235', brown = '#673046',
  glow = '#63fff1', night = '#302c63', purple = '#8b78ff', aqua = '#6bedde'

export function sprite(kind,side=-1) {
  const key = kind + '/' + side
  if (atlas.has(key)) return atlas.get(key)
  const [color, light, dark] = side === 0 ? ['#1561ea','#54bcff','#203896'] :
    side === 1 ? ['#ef384a','#ff9271','#971f48'] : ['#687a8f','#d6e0de','#3c4168']
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 48
  const c = canvas.getContext('2d')
  if (side === 1) { c.translate(48,0); c.scale(-1,1) }
  function r(col,x,y,w=1,h=1) {
    c.fillStyle = col
    c.fillRect(x,y,w,h)
  }
  function l(col,x,y,u,v,n=1) {
    const d = Math.max(Math.abs(x-u),Math.abs(y-v),1)
    for (let i=0; i<=d; i++) r(col,Math.round(x+(u-x)*i/d),Math.round(y+(v-y)*i/d),n,n)
  }
  function e(col,x,y,w,h) {
    for (let i=-h; i<=h; i++) {
      const a = Math.round(w*Math.sqrt(1-(i/(h+.5))**2))
      r(col,x-a,y+i,2*a+1)
    }
  }
  function p(col,...pts) {
    const edges = []
    for (let i=0; i<pts.length; i+=2) {
      const j=(i+2)%pts.length
      const x=pts[i],y=pts[i+1],u=pts[j],v=pts[j+1]
      l(col,x,y,u,v)
      for(let b=Math.min(y,v);b<Math.max(y,v);b++) (edges[b]??=[]).push(Math.round(x+(b-y)*(u-x)/(v-y)))
    }
    edges.forEach((xs,y)=>{
      xs.sort((a,b)=>a-b)
      for(let i=0;i<xs.length;i+=2) r(col,xs[i],y,xs[i+1]-xs[i]+1)
    })
  }
  function star(x,y,col=white,s=2) {
    r(col,x-s,y,2*s+1)
    r(col,x,y-s,1,s*2+1)
  }
  function shadow(x=24,y=37,w=18,h=4) {
    e('#03376038',x,y,w+2,h+1)
    e('#05204a55',x,y,w,h)
  }
  function wake() {
    shadow()
    for(const [x,y,w] of [[1,31,8],[4,34,12],[2,37,15],[9,39,22],[18,41,14],[33,38,7],[37,35,6]]) {
      r('#6dfbeba6',x,y,w,2); r(white,x+1,y,w-2)
    }
    r(white,3,39,2); r(white,41,32,2)
  }
  function flag(x,y) {
    r(ink,x,y,2,10); r(gold,x,y,1,6)
    p(ink,x-1,y,x-12,y+1,x-9,y+4,x-12,y+7,x-1,y+6)
    p(color,x-1,y+1,x-10,y+2,x-7,y+4,x-9,y+6,x-1,y+5)
    r(light,x-7,y+2,6); r(gold,x-5,y+3,2,2); r(gold,x,y-1,2,2)
  }
  function deck() {
    p(ink,4,25,14,27,34,26,45,23,39,33,33,38,14,38,8,35)
    p(brown,6,27,32,30,42,26,37,34,33,37,14,37,9,34)
    p(color,7,27,34,28,42,26,39,31,34,34,11,34)
    l(gold,6,27,13,30);r(gold,13,30,20);l(gold,33,30,42,26)
    l(amber,11,35,34,35)
    for(let x=13; x<35; x+=5) r(ink,x,31,3,2)
    r(white,38,29,2); r(white,40,27,2)
  }
  function sail(x,y,w,h,main=true) {
    l(ink,x,y-2,x,28,2);r(wood,x,y,h>11?1:2,h)
    p(ink,x-w,y,x+w,y-1,x+w+2,y+h-5,x+w+1,y+h,x-w,y+h+1,x-w+2,y+5)
    p(main?white:color,x-w+1,y+1,x+w-1,y,x+w+1,y+h-5,x+w,y+h-1,x-w+2,y+h)
    p(main?cream:dark,x+w-2,y+2,x+w+1,y+h-5,x+w,y+h-1,x-w+2,y+h,x-w+4,y+h-2,x+w-2,y+h-3)
    l(main?color:light,x-w+2,y+2,x+w-1,y+1,2)
    star(x+1,y+Math.floor(h/2)+1,main?color:gold,2)
  }
  function stack(x,y) {
    r(ink,x,y,7,24-y);r(color,x+1,y+1,5,22-y);r(light,x+1,y+2,2,21-y)
    r(ink,x,y+3,7,2);r(gold,x+1,y+3,5)
    for(let i=0;i<3;i++) {
      e('#c0e3ecbf',x+2-i*4,y-3-i*2,3-i,2)
      r(white,x-i*4,y-4-i*2,3-i)
    }
  }
  function bridge(x,y) {
    r(ink,x,y,13,9); r(pale,x+1,y+1,11,7);r(white,x+1,y+1,6,6)
    r(ink,x-1,y-2,15,4);r(color,x,y-1,13,2);r(light,x,y-1,9)
    for(let i=2;i<12;i+=3) r(ink,x+i,y+2,2,2)
    r(steel,x+1,y+6,11)
  }
  function steam() {
    p(ink,3,23,33,22,45,25,40,34,33,38,10,38,5,33)
    p(dark,5,26,43,26,39,33,32,36,11,36,6,32)
    p(color,5,25,43,26,39,32,9,33)
    p(pale,5,24,33,23,43,25,33,28,8,28)
    r(white,7,25,26);r(gold,8,33,29);l(gold,37,33,41,29)
    for(let x=10;x<37;x+=5) r(ink,x,29,3,2)
    r(white,8,35,4);r(white,37,34,3)
  }
  function plume(x,y) {
    p(purple,x,y-3,x,y+3,x-10,y)
    p(glow,x,y-2,x,y+2,x-7,y); r(white,x-3,y,4)
  }
  function gem(x,y,w=5,h=3) {
    e(ink,x,y,w+1,h+1); e('#146495',x,y,w,h);e(glow,x-1,y-1,w-1,h-1);r(white,x-2,y-2,3,2)
  }
  function wing(up,tip,root,top,fold) {
    const y=up?23:25, b=up?-1:1, t=y+top*b, f=y+fold*b
    p(ink,root,y,tip,t,tip+7,t,root+16,y)
    p(color,root+1,y,tip+2,t-b,tip+6,t-b,root+14,y)
    p(dark,root+1,y,tip+2,t-b,root+7,y)
    l(light,tip+6,t-b,root+14,y)
    l(gold,tip+3,f,tip+8,f,2)
  }
  function fuselage() {
    p(ink,4,19,12,19,17,21,31,18,40,20,46,24,38,28,24,29,12,26,4,28,7,24)
    p(color,7,20,15,22,31,19,39,21,44,24,37,27,24,28,12,25,6,26,9,24)
    p(white,14,23,30,19,39,21,43,24,28,23,20,24)
    r(gold,9,23,13,2); gem(31,23,5,3)
    r(light,22,26,6); r(white,38,25,3)
  }
  function beach(x,y,w,h) {
    e('#58f8e980',x,y+1,w+3,h+3); e('#a5fff1',x,y+1,w+1,h+2)
    e('#12658a',x,y+1,w,h+1);e(wood,x,y,w,h+1)
    e('#e8a34d',x,y,w,h);e(cream,x,y-2,w-1,h-1)
    e('#208c62',x,y-3,w-3,h-3);e('#84cf4b',x,y-5,w-4,h-4)
    r(white,x-w+2,y+2,3);r(white,x+w-5,y+3,3);r(white,x-5,y+h+3,7)
  }
  function palm(x,y) {
    l(brown,x+3,y,x,y-10,3); l(amber,x+3,y,x,y-10)
    y-=10
    for(const [a,b] of [[-7,4],[6,5],[1,-7],[-7,-3],[7,-3]]) {
      l('#095657',x,y,x+a,y+b,3); l('#12975d',x,y-1,x+a,y+b,2)
      l('#b6ed4b',x,y-2,x+Math.trunc(a*.8),y+b-1)
    }
    r(wood,x,y,3,2);r(gold,x,y,2)
  }
  function rock(x,y) {
    p('#214561',x-7,y,x-4,y-7,x+1,y-10,x+7,y-2,x+5,y+1,x-4,y+2)
    p('#5f888e',x-6,y,x-3,y-7,x+1,y-9,x+4,y,x,y+1)
    p('#d8e6b9',x-5,y-2,x-3,y-7,x+1,y-9,x,y-5)
    r('#a9fff4',x-4,y+2,7)
  }
  if (kind.startsWith('original-')) {
    const name = kind.slice(9)
    if (!Object.hasOwn(crews,name)) return sprite('ground',side)
    const tint = side===0 ? 0 : side===1 ? 1 : 2
    crews[name].split('|').forEach((row,y)=>{
      for(let x=0;x<row.length;x++) {
        const index=row.charCodeAt(x)-32
        if(!index) continue
        const col=palette[index]
        r(Array.isArray(col)?col[tint]:col,x+1,y)
      }
    })
    atlas.set(key,canvas)
    return canvas
  }
  switch(kind) {
    case 'atlas':
    case 'nimbus':
    case 'titan':
      // Complete piece used by the roster and by reduced-motion clients.
      c.save();c.setTransform(1,0,0,1,0,0)
      c.drawImage(sprite(kind+'-hull',side),0,0)
      c.drawImage(sprite(kind+'-turret',side),0,0)
      c.restore()
      break
    case 'atlas-hull':
    case 'nimbus-hull':
    case 'titan-hull': {
      const sky=kind==='nimbus-hull', cosmic=kind==='titan-hull'
      shadow(23,38,18,4)
      for(const y of [13,31]) {
        e(ink,23,y,21,7)
        r(ink,7,y-6,33,13);r(steel,6,y-4,34,9)
        for(const x of [9,16,23,30,37]) {
          e(ink,x,y,4,4);e(cosmic?purple:sky?glow:gold,x,y,2,2)
          r(steel,x-1,y-1,2,2)
        }
        for(let x=9;x<39;x+=5)r(pale,x,y+5,3)
      }
      p(ink,3,16,12,10,34,10,44,17,41,29,33,34,7,34,3,31)
      p(dark,5,17,12,12,33,12,42,18,39,28,32,32,8,32,5,30)
      p(color,5,18,12,12,34,12,41,18,35,27,9,27)
      l(light,7,17,14,12,2);r(light,14,12,18,2)
      r(ink,8,27,30,3);r(gold,10,28,26)
      r(white,37,17,4,3);r(amber,36,25,4,2)
      for(let y=19;y<26;y+=3)r(ink,7,y,7,2)
      if (cosmic) {
        for (const x of [6,36]) {
          e(night,x,18,5,12);e(purple,x,17,3,10)
          p(glow,x,8,x+2,16,x,24,x-2,16)
        }
        r(glow,12,28,21,2)
      } else if (sky) {
        p(ink,3,4,21,10,17,21,6,15)
        p(white,5,6,19,11,16,18,8,14)
        l(gold,7,9,15,13,2)
        r(aqua,12,28,21,2)
      }
      break
    }
    case 'atlas-turret':
    case 'nimbus-turret':
    case 'titan-turret': {
      // Pivot at frame center. Each era has a distinct animated crest.
      const sky=kind==='nimbus-turret', cosmic=kind==='titan-turret'
      const trim=cosmic?purple:sky?glow:gold
      p(ink,26,18,42,20,46,22,46,26,42,28,26,29)
      r(steel,28,21,16,6);r(white,31,21,12,2)
      r(ink,39,19,6,10);r(trim,40,20,4,8);r(white,40,20,4,2)
      e(ink,23,24,12,10);e(dark,23,23,10,9);e(color,23,21,9,7)
      l(light,16,18,22,15,2);r(light,22,15,5,2)
      if(cosmic) {
        p(ink,12,23,22,11,32,23,22,33)
        p(purple,14,23,22,13,30,23,22,31);star(22,22,glow,5);star(22,22,white,2)
      } else if(sky) gem(22,21,6,4)
      else {
        p(gold,16,18,20,21,23,17,26,21,29,18,27,25,18,25)
        r(white,19,24,8)
      }
      break
    }
    case 'survey':
      shadow(24,39,15)
      for(const y of [8,33]) {
        r(ink,10,y,26,9);r(white,12,y+1,22,6);r(gold,14,y+1,5,6)
        r(color,28,y+1,5,6);r(pale,12,y+6,22)
      }
      r(ink,17,16,10,17);r(color,19,16,6,18)
      fuselage();gem(25,22,9,7);star(22,18,white,4)
      r(ink,40,16,2,16);r(white,40,18,1,12);e(gold,41,24,3,2);break
    case 'contact':
      e('#102f53b3',24,24,19,19)
      for(const x of [6,34])for(const y of [6,34]){
        r(ink,x-2,y-2,13,13);r(gold,x,y===6?y:y+6,9,3);r(gold,x===6?x:x+6,y,3,9)
      }
      r(white,18,13,12,4);r(white,16,16,5,5);r(white,28,16,5,7)
      r(white,22,21,9,5);r(white,22,25,5,4);r(gold,22,32,5,5);break
    case 'escort':
      shadow(25,39,14)
      p(ink,8,6,40,6,45,18,38,34,24,44,10,34,3,18)
      p(color,10,8,38,8,42,18,36,32,24,41,12,32,6,18)
      p(glow,9,12,39,12,35,28,24,39,13,28)
      p(dark,13,15,35,15,32,26,24,35,16,26)
      p(gold,11,23,24,4,37,23,28,21,24,30,20,21)
      gem(24,19,5,4);break
    case 'shuttle':
      shadow()
      for(const y of [11,36]) {
        e(ink,20,y,12,6);e(color,20,y,10,4);r(white,13,y-2,12,2);plume(12,y)
      }
      e(ink,26,24,19,13);e(white,26,24,17,11);e(pale,26,28,15,6)
      e(dark,21,24,10,11);e(color,21,23,9,9)
      p(glow,14,19,18,18,21,21,24,18,28,19,28,23,21,30,14,23)
      gem(37,23,5,6);break
    case 'cruiser':
      shadow()
      p(ink,5,4,20,6,45,20,45,28,20,42,5,44,13,24)
      p(color,8,6,20,8,42,21,42,27,20,40,8,42,16,24)
      for(const b of [-1,1]) {
        l(white,11,24+b*16,36,24+b*6,2)
        l(gold,13,24+b*12,27,24+b*7,2)
        plume(12,24+b*10)
      }
      fuselage();e(ink,22,24,10,10);e(amber,22,24,8,8);e(gold,22,23,7,7)
      p(white,22,17,26,23,22,29,18,23);plume(11,24);break
    case 'market':
    case 'exchange':
    case 'pool':
    case 'gardens': {
      const lavish=kind==='exchange'||kind==='gardens'
      shadow();beach(23,33,18,8)
      if(kind==='pool'||kind==='gardens') {
        if(lavish){ palm(13,22);palm(33,24) }
        e(ink,23,30,18,9);e(color,23,29,16,8);e(white,23,27,16,7)
        e('#17b2b4',23,27,14,6);e(glow,23,26,9,4)
        for(const x of lavish?[13,32,23]:[23]) {
          const y=x===23?15:23
          e('#08745d',x,y+4,8,4);e('#85db3a',x,y+3,7,3)
          for(const b of [-1,1])e('#ea4382',x+4*b,y-2,4,5)
          p(white,x-5,y,x,y-11,x+5,y,x,y+3);e(gold,x,y,3,3)
          r(glow,x-1,y+5,3,8)
        }
        r(gold,17,34,13,2)
      } else {
        if(lavish)for(const x of [4,33]) {
          r(ink,x,10,10,24);r(white,x+1,11,8,21);r(ink,x+3,14,4,13)
          e(ink,x+5,9,6,6);e(gold,x+5,9,4,4);star(x+4,8)
        }
        r(ink,9,17,29,19);r(wood,12,23,23,10);r(cream,12,22,23,6)
        p(ink,4,22,11,10,36,10,42,22,42,24,4,24)
        for(let i=0;i<5;i++){
          const x=12+i*5
          p(i%2?white:color,x,12,x+4,12,13+i*7,22,7+i*7,22)
        }
        e(ink,23,12,8,8);e(gold,23,12,6,6);e(amber,23,12,4,4);r(white,22,9,3,6)
        for(const x of [13,21,29])r(gold,x,28,6,4)
        r(color,10,33,27,2)
      }
      break
    }
    case 'embarked':
      wake()
      // A passenger in an open launch with a life ring and twin paddles.
      e(ink,24,16,11,11); e(color,24,16,9,9);e(light,22,13,6,6)
      r(ink,11,14,26,4);r(gold,16,14,16,2)
      r(ink,16,17,17,10);r(cream,18,18,13,7);r(amber,18,24,13,2)
      r(ink,21,19,2,4);r(ink,27,19,2,4)
      p(ink,3,24,12,26,36,26,45,24,41,34,35,39,13,39,7,34)
      p(color,6,27,13,28,35,28,42,27,38,34,34,37,14,37,9,34)
      r(white,9,29,30,2);r(gold,11,34,26,2)
      for (const x of [10,36]) {
        const b=x===10?-1:1
        l(ink,x-3*b,22,x+6*b,37,3); l(cream,x-3*b,22,x+6*b,37)
        l(ink,x+3*b-1,33,x+5*b-1,37,5);l(amber,x+3*b,34,x+5*b,38,3)
      }
      e(ink,24,32,7,7);e(white,24,32,6,6);star(24,32,amber,6)
      r(amber,23,26,3,13);r(amber,18,31,13,3);e(ink,24,32,3,3)
      break
    case 'skiff':
      wake()
      l(ink,19,8,40,26); l(ink,19,8,6,26)
      p(ink,18,9,18,27,4,25,10,17)
      p(color,17,12,17,25,6,24,11,18)
      p(ink,19,6,30,13,37,20,39,25,19,28)
      p(white,20,8,29,14,36,21,37,24,20,26)
      p(cream,25,12,35,21,37,24,23,25,32,22)
      p(color,21,13,29,19,21,24)
      flag(18,4);deck();break
    case 'brig':
      wake(); l(ink,5,24,25,5); l(ink,25,5,43,23)
      sail(10,14,6,12,false); sail(36,14,5,11,false)
      sail(23,8,8,10); sail(23,18,10,9);flag(23,2);deck();break
    case 'tender':
      wake();sail(33,10,6,15,false);flag(33,5)
      r(ink,4,15,21,14);r(cream,5,16,19,12);r(wood,6,23,17,4)
      p(ink,2,19,7,11,21,11,27,19);p(color,4,18,8,12,20,12,25,18)
      for(let x=8;x<21;x+=6) r(white,x,12,3,6)
      r(ink,10,19,9,10);r(white,11,20,7,8)
      r('#13a588',12,21,2);r('#13a588',15,21,2)
      p('#13a588',12,22,16,22,16,23,14,25,12,23)
      deck();break
    case 'cutter':
      wake();stack(10,13);flag(29,7);steam();bridge(20,17)
      p(ink,5,24,1,18,9,20,16,26);p(gold,6,23,4,20,8,21,13,25)
      break
    case 'ironclad':
      wake();stack(9,10);stack(18,10);flag(36,6);steam();bridge(27,16)
      for(const x of [14,29]) {
        e(ink,x,29,7,7);e(gold,x,29,6,6);e(wood,x,29,5,5);e(dark,x,29,4,4)
        star(x,29,light,4);e(ink,x,29,2,2);r(gold,x-1,28,2,2)
      }
      break
    case 'carrier':
      wake();flag(15,5);stack(6,14);steam();bridge(12,14)
      p(ink,2,23,10,18,44,18,46,24,37,30,4,30)
      p(steel,3,24,11,19,43,19,45,23,36,29,5,29)
      r(white,10,20,33);r(white,6,28,31)
      for(let x=6;x<42;x+=6) r(gold,x,24,3)
      for(const x of [14,28]) {
        p(ink,x-4,20,x+7,24,x-4,28,x-2,24)
        p(light,x-2,21,x+5,24,x-2,27,x,24)
        r(white,x,23,4,2)
      }
      break
    case 'kite':
      shadow(24,38,14)
      p(ink,5,13,26,6,44,16,24,32);p(color,7,13,26,8,42,16,24,30)
      p(white,8,13,26,8,23,16);p(cream,25,16,41,16,24,29)
      l(gold,26,8,23,30,2);l(gold,7,13,42,16)
      l(ink,6,14,13,29);l(ink,43,16,29,32)
      p(ink,9,26,34,26,28,35,15,35);p(color,11,27,32,27,27,33,16,33)
      r(gold,13,28,17,2);gem(24,26,4,3)
      l(ink,12,30,3,34,2);l(color,12,30,3,34);break
    case 'falcon':
      shadow();wing(true,9,17,18,13);wing(false,9,17,18,13)
      fuselage();r(ink,39,17,2,15);r(white,39,17,1,6);r(white,39,26,1,6)
      e(gold,41,24,3,2);break
    case 'manta':
      shadow()
      p(ink,2,3,17,6,33,14,42,23,33,33,17,41,2,44,14,30,6,24,14,17)
      p(color,5,5,17,7,33,16,40,23,32,32,16,40,5,42,16,30,8,24,16,17)
      for(const b of [-1,1]) {
        p(light,6,24+b*18,19,24+b*15,33,24+b*7,17,24+b*12)
        p(gold,11,24+b*14,20,24+b*11,23,24+b*8,14,24+b*10)
        e(ink,20,24+b*8,8,3);e(pale,20,24+b*8,7,2);r(white,16,23+b*8,8)
      }
      fuselage(); break
    case 'comet':
      shadow(28,39,14)
      // A fast star with a long three-pronged plasma trail.
      p(night,1,24,16,18,5,7,30,14,37,24,30,34,5,41,16,30)
      p(purple,3,24,19,19,9,10,28,16,33,24,28,32,9,38,19,29)
      p(glow,5,24,21,21,14,14,29,19,32,24,29,29,14,34,21,27)
      p(white,8,24,26,21,26,27)
      p(ink,18,24,28,4,46,24,28,44)
      p(color,20,24,29,8,44,24,29,40)
      p(light,20,24,29,8,44,24,30,16)
      p(dark,20,24,29,40,44,24,30,32)
      p(gold,22,24,28,21,31,12,34,21,43,24,34,27,31,36,28,27)
      p(white,26,24,31,19,37,24,31,29)
      break
    case 'halo':
      shadow(24,39,15)
      e(ink,24,23,21,17);e(color,24,23,20,16);e(light,24,21,19,14)
      e(ink,24,22,15,11);e(glow,24,22,14,10)
      c.globalCompositeOperation='destination-out';e(ink,24,22,12,8);c.globalCompositeOperation='source-over'
      for(const [x,y] of [[24,8],[24,36],[6,22],[42,22]]) {
        e(ink,x,y,4,4);e(gold,x,y,3,3);star(x,y,white)
      }
      p(ink,13,23,24,12,35,23,24,33);p(night,15,23,24,14,33,23,24,31)
      gem(24,22,6,5);star(23,21);break
    case 'ark':
      shadow();e(ink,26,24,14,21);e(purple,26,24,13,20);e(night,26,24,11,18)
      for(const b of [-1,1]) {
        const y=24+b*13
        p(ink,9,y-5,28,y-5,40,y,28,y+5,9,y+5)
        p(color,10,y-4,27,y-4,37,y,27,y+4,10,y+4)
        r(white,12,y-3,14,2);r(gold,14,y+1,17);plume(11,y)
      }
      p(ink,7,17,29,14,46,24,29,34,7,31,12,24)
      p(white,9,18,29,15,44,24,29,33,9,30,14,24)
      p(steel,9,30,16,24,44,24,29,33)
      p(color,14,18,29,16,39,24,29,31,14,30,19,24)
      gem(28,23,7,5);star(27,22);plume(15,24);break
    case 'tower':
      shadow();beach(23,34,12,5)
      p(ink,14,36,18,14,28,14,32,36)
      p(white,16,35,19,15,27,15,30,35)
      p(pale,24,35,24,15,27,15,30,35)
      for(const [y,w] of [[19,5],[28,6]]) {r(color,23-w,y,w*2+1,5);r(dark,24,y,w-1,5)}
      r(ink,16,9,15,9);r(gold,18,10,11,6);r(white,20,10,5,6)
      p(ink,13,10,23,2,33,10);p(color,16,9,23,4,30,9);r(gold,22,2,3,3)
      r(ink,13,16,21,3);r(gold,14,16,19);r(ink,21,31,4,5)
      star(19,13,white,3); break
    case 'home':
      shadow();beach(23,34,19,7)
      r(ink,8,18,32,19);r(color,10,19,28,16);r(dark,31,19,7,16)
      for (const x of [7,32]) {
        r(ink,x,20,9,17);r(white,x+1,21,7,14);r(pale,x+6,21,2,14)
        r(ink,x+3,24,3,7);r(gold,x+1,32,7,2)
      }
      // Gold crown above a single monumental arch.
      p(ink,4,5,15,12,24,1,33,12,44,5,39,23,9,23)
      p(gold,7,9,16,15,24,4,32,15,41,9,37,21,11,21)
      p(amber,9,13,16,17,24,9,32,17,39,13,37,20,11,20)
      r(gold,10,18,28,3);r(white,10,18,28)
      for (const [x,y] of [[5,6],[24,3],[43,6]]) {
        e(ink,x,y,3,3);e(gold,x,y,2,2);r(white,x-1,y-1,2,2)
      }
      e(ink,24,15,5,5);e(color,24,15,4,4);star(23,14,white,2)
      e(ink,24,31,6,6);r(ink,18,31,13,6);r(wood,20,33,9,9)
      for(const y of [34,37,40])r(amber,20,y,9)
      break
    case 'ground':
      shadow(23,40,14,3)
      flag(14,5);r(ink,12,12,3,27);r(wood,13,12,1,25)
      for(const x of [15,27]) {
        r(ink,x,34,8,8);r(ink,x+3,38,7,4)
        r(brown,x+1,36,6,4);r(wood,x+2,38,7,2)
      }
      p(ink,12,25,20,20,31,21,39,28,35,34,32,31,34,37,13,37,16,31,10,32,9,28)
      p(color,13,26,21,21,30,22,37,28,35,32,31,29,32,35,15,35,18,28,11,30)
      r(cream,10,27,5,4);r(amber,10,30,5);r(cream,34,29,4,3)
      r(dark,17,31,14,4);r(ink,17,31,14,2);r(gold,23,31,4,2)
      l(white,19,24,26,30,2);r(gold,27,27,2,2)
      e(ink,24,18,11,9);e(wood,23,18,9,7)
      r(cream,19,16,14,7);r('#f39e62',21,23,10,2);r('#f39e62',17,19,3,4)
      for(const x of [23,30])r(ink,x,18,2,4)
      p(ink,12,17,13,10,18,5,27,4,34,9,35,14,40,16,39,18,19,18)
      p(color,14,16,15,10,19,6,27,5,33,10,34,14,19,16)
      l(light,15,11,20,6,2);r(light,20,6,7)
      r(gold,16,14,19,2);r(steel,21,16,17);star(26,10,gold,2);break
    case 'city':
      shadow(24,36,19,6)
      e('#bd9a5e',24,34,19,6);e(cream,24,32,19,6)
      flag(26,3)
      for(const [x,y] of [[18,16],[5,24],[30,22],[16,30]]) {
        r(ink,x,y,13,10);r(white,x+1,y+1,11,8);r(pale,x+8,y+1,4,8)
        p(ink,x-2,y+1,x+2,y-6,x+11,y-6,x+14,y+1)
        p(color,x,y,x+3,y-5,x+10,y-5,x+12,y)
        r(light,x+3,y-5,8);r(dark,x,y,13)
        r(ink,x+3,y+4,3,6);r(ink,x+8,y+3,2,3);r(gold,x+8,y+3,2)
      }
      break
    case 'island':
      beach(24,30,18,10);palm(30,27);palm(15,23);rock(22,34);break
    case 'island2':
      beach(21,29,16,9);rock(16,23);rock(24,20);palm(29,31);break
    case 'island3':
      e('#328555',24,30,18,8);e('#6fbf46',23,28,17,8);e('#a0d84a',18,26,10,5)
      palm(27,31);palm(15,26)
      for(const [x,y] of [[13,31],[21,36],[35,28],[37,34]]) {
        l('#327849',x,y,x-2,y-2);l('#327849',x+1,y,x+2,y-3);r('#d9ef6a',x,y-3,1,3)
      }
      break
    case 'reef':
      e('#60ebdc77',23,26,21,10);rock(12,25);rock(30,23);rock(22,31)
      r(white,26,32,9);r(white,8,30,5);break
    case 'waves':
      for(const [x,y] of [[6,25],[15,14],[26,30]]) {
        r('#cefffbad',x,y,5);r('#cefffbad',x+5,y-1,5);r('#cefffbad',x+10,y,4)
      }
      break
    case 'gulls':
      for(const [x,y] of [[3,14],[15,26],[28,11]]) {
        l(steel,x,y,x+6,y+3,2);l(steel,x+6,y+3,x+12,y-1,2)
        l(white,x,y,x+6,y+3);l(white,x+6,y+3,x+12,y-1)
      }
      break
    case 'whale':
      shadow(24,30,18)
      p('#135684',5,19,13,23,19,16,19,24,14,28,28,20,37,22,43,28,37,31,17,32,8,28)
      e('#307ea7',30,25,10,5);e(pale,31,29,9,2);e(ink,35,25,2,2);r(white,35,24)
      l(aqua,28,19,28,11);l(aqua,28,14,34,8);r(white,32,8,4);l(white,27,14,22,10)
      r(white,6,31,11);r(white,19,33,14); break
    case 'cloud':
      for(const [x,y,w,h] of [[15,23,12,6],[24,18,9,8],[35,22,10,6],[20,28,11,4]]) e('#eeffff94',x,y,w,h)
      break
    default: star(24,24,gold,8)
  }
  atlas.set(key,canvas)
  return canvas
}
