import {troops, houses} from '../src/rules.ts'
import {unitSprite} from '../src/sprites.ts'
import {labels,styles} from '../src/doctrine.ts'
import {hull} from '../src/unitRoles.ts'

const sections = [
 ['Highlights',['jet','awacs','tank','destroyer','drone','engineer']],
 ['Air & sea',['jet','plane','awacs','drone','destroyer','battleship']],
 ['Vehicles',['tank','breaker','artillery','railgun','skyguard','recovery']],
 ['Crews',['engineer','scout','guard','ranger','rider','titan','mage','corsair']]
] as const
const grid=document.querySelector('table')!, control=document.querySelector('#colors')!, nav=document.querySelector('nav')!
let index=0, n=0, angle=0
const headings=[7,0,1,2,3,4,5,6]
function draw(){
 const current=sections[index][1]
 document.querySelector<HTMLButtonElement>('#rotate')!.hidden=index===3
 const team=houses[n]
 grid.classList.toggle('crews',index===3)
 grid.innerHTML='<thead><tr><th scope="col">Doctrine</th>'+current.map(k=>'<th scope="col">'+troops[k].name+'</th>').join('')+'</tr></thead><tbody></tbody>'
 for (const doctrine of styles){
  const r=grid.tBodies[0].insertRow()
  r.innerHTML='<th scope="row">'+labels[doctrine]+'</th>'
  for(const kind of current){
   const td=r.insertCell()
   td.dataset.kind=troops[kind].name
   const h=headings[(angle+(kind==='destroyer'||kind==='tank'||kind==='battleship'?1:0))%8]
   const sprite=unitSprite(n,kind,hull(kind),{color:team.color,shadow:team.shadow,doctrine},h)
   sprite.setAttribute('aria-label',labels[doctrine]+' '+troops[kind].name)
   td.append(sprite)
  }
 }
 for(const [i,b] of [...nav.querySelectorAll('button')].entries())b.setAttribute('aria-pressed',String(i===index))
 for(const [i,b] of [...control.querySelectorAll('button')].entries())b.setAttribute('aria-pressed',String(i===n))
 document.querySelector('#team')!.textContent=team.name
}
sections.forEach(([s],i)=>{
 const b=document.createElement('button')
 b.textContent=s
 b.onclick=()=>{index=i;draw()}
 nav.append(b)
})
houses.forEach((t,i)=>{
 const b=document.createElement('button')
 b.title=t.name
 b.setAttribute('aria-label',t.name)
 b.style.setProperty('--color',t.color)
 b.style.setProperty('--shade',t.shadow)
 b.onclick=()=>{n=i;draw()}
 control.append(b)
})
document.querySelector<HTMLButtonElement>('#rotate')!.onclick=()=>{angle=(angle+1)%8;draw()}
draw()
