import type { Pigment } from './doctrine.ts'
import { aircraft } from './airModels.ts'
import { shipArt } from './shipModels.ts'
import { motor } from './landModels.ts'

// Portraits use a slight three-quarter view. On the board a unit faces its
// last observed heading. Vehicle names here refer to drawings only.
export function model(p:Pigment,kind:string,h?:number) {
  switch(kind){
    case 'jet': case 'awacs': case 'plane': case 'drone':
      return aircraft(p,kind,(h??1)*Math.PI/4)
    case 'destroyer': case 'battleship':
      return shipArt(p,kind,(h??.54)*Math.PI/4)
    case 'tank': case 'breaker': case 'artillery': case 'recovery': case 'railgun': case 'skyguard':
      return motor(p,kind,h??.32)
  }
}

// A portable look used by the map and the recruitment, encounter and
// doctrine panels. It deliberately has no dependency on a game position.
export function engineer(c:CanvasRenderingContext2D,p:Pigment) {
  const west=p.doctrine==='western', east=p.doctrine==='eastern'
  const ink='#0a2236',shadow='#394552',metal='#92aec5',white='#fbf6dc',
    bronze='#ba6928',gold='#f7b52e',fatigue=west?'#bbab87':east?'#7b936d':'#6e8881'
  function r(x:number,y:number,w:number,h:number,color:string){c.fillStyle=color;c.fillRect(x,y,w,h)}
  function oval(x:number,y:number,w:number,h:number,col:string) {
    for(let j=-h;j<=h;j++){
      const size=Math.round(w*Math.sqrt(1-(j/(h+.35))**2))
      r(x-size,y+j,2*size+1,1,col)
    }
  }
  oval(-1,17,26,6,'#0a25455c')
  // Tool roll, harness and steel work boots.
  r(-26,-17,18,30,ink);r(-23,-14,15,22,shadow);r(-23,-12,12,8,fatigue)
  r(-24,0,14,3,bronze);r(-20,-13,4,22,p.color)
  for(const x of [-14,1]){
    r(x,4,13,16,ink); r(x+2,6,9,8,fatigue);r(x+2,13,10,4,shadow)
    r(x+5,12,7,2,white);r(x+1,7,11,3,p.shadow)
  }
  r(-17,-19,34,26,ink);r(-14,-16,29,19,p.shadow);r(-12,-15,26,14,p.color)
  r(-9,-14,5,16,gold);r(6,-14,5,16,gold);r(-12,-5,26,3,white)
  r(-12,2,24,4,shadow); r(-3,2,6,4,metal)
  oval(0,-27,17,15,ink);r(-15,-29,31,15,ink);r(-12,-29,26,13,'#c57848')
  r(-8,-28,22,10,'#ffd593');r(-18,-29,5,10,shadow)
  oval(-1,-37,17,13,ink);oval(-1,-36,14,11,bronze);oval(0,-38,13,9,gold)
  r(-9,-43,7,3,white); r(-19,-34,40,6,ink);r(-16,-34,35,3,bronze)
  if(east){r(-16,-40,32,5,p.color);r(-3,-46,4,11,bronze)}
  else if(west){r(-4,-49,7,16,ink);r(-2,-48,4,15,gold);r(0,-46,2,8,white)}
  else {r(-16,-41,30,6,ink);r(-9,-42,17,6,'#42bbde');r(-6,-42,7,2,white)}
  r(-20,-33,40,3,gold);r(-17,-33,20,1,white)
  r(-10,-28,24,10,'#ffd593')
  for(const x of [-5,7])r(x,-26,3,6,ink)
  r(-17,-30,5,12,p.color);r(14,-29,4,9,p.color)
  // Spanner and gauntlet
  for(let j=0;j<30;j++)r(12+Math.floor(j*.38),-1-j,9,5,ink)
  for(let j=1;j<30;j++)r(14+Math.floor(j*.38),-1-j,5,3,metal)
  oval(28,-31,8,9,ink);oval(28,-31,6,6,metal)
  r(25,-41,6,12,ink)
  r(22,-36,3,6,white);r(30,-37,3,4,white)
  r(11,-11,12,12,ink); r(14,-9,8,7,bronze); r(15,-9,7,3,gold)
}
