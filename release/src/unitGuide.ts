import { special, hull, sectors, surveyCost, surveyIssue } from './unitRoles.ts'
import { army, basePower, berth, canField, cities, has, maxHp, needsFactory, on, studies, trainCost, troops, type Game, type Kind, type Cell } from './rules.ts'
import { vehicleTips } from './world.ts'
import { playerTint, unitSprite } from './sprites.ts'
import {paletteLabel} from './doctrinePanel.ts'
import { ownSight } from './airCover.ts'
import './unitGuide.css'

type Button = (key:string, label:string, skin?:string, disabled?:boolean, title?:string)=>string
const tabs = {air:'Air', land:'Ground', sea:'Sea', space:'Space'}
type Branch = keyof typeof tabs
const branches:Record<Exclude<Branch,'space'>,Kind[]> = {
    air:['awacs','drone','jet','plane'],
  land:['engineer','recovery','skyguard','railgun','scout','guard','corsair','ranger','rider','mage','tank','breaker','artillery','titan'],
  sea:['destroyer','battleship'],
}
const advice = {
  air:'A ? marks a contact. Identify it with a friendly unit before using shared sight.',
  land:'Engineers can found towns on open land. Trucks help crews recover. Skyguards and Railguns need a factory.',
  sea:'Choose a factory city beside open water. A Battleship has more health. A Missile destroyer can act farther away.',
}
const fieldNotes: Record<Kind,string> = {
  scout:'Fast, low-cost explorer. Can claim a village or a beacon.',
  corsair:'A fast raider with little health.',
  guard:'Durable, inexpensive defender.',
  ranger:'Fights from two tiles away.',
  rider:'Can reach distant towns quickly.',
  titan:'A durable front-line unit with high power.',
  mage:'Move or attack from range. Star lore improves rest for all crews.',
  ...vehicleTips,
} as Record<Kind,string>

export function trainingList(g:Game,p:number,c:Cell) {
  const kinds=(Object.keys(troops) as Kind[]).filter(k=>canField(g,k))
  const gold=g.players[p].gold
  let harbor:boolean|undefined
  const rank=(k:Kind) => {
    if(!has(g,p,troops[k].tech)) return 3
    if(needsFactory(k) && !c.city?.factory || hull(k) && !(harbor ??= !!berth(g,c))) return 2
    return Number(gold<trainCost(g,p,k))
  }
  return kinds.map(k=>({k,rank:rank(k)}))
    .sort((a,b)=>a.rank-b.rank || Number(special(b.k))-Number(special(a.k)))
    .map(x=>x.k)
}
export function trainingFilters() {
  return '<div class="recruit-filters" role="group" aria-label="Filter units">'+
    Object.entries({all:'All', land:'Ground', air:'Air', sea:'Sea'}).map(([key,label]) =>
      '<button type="button" data-do="branch-'+key+'" aria-pressed="'+(key==='all')+'">'+label+'</button>').join('')+'</div>'
}
export function filterTraining(panel:HTMLElement,key:string,scrollToResults=true) {
  const selected = key==='air'||key==='sea'||key==='land' ? branches[key] : undefined
  for(const btn of panel.querySelectorAll('[data-do^="branch-"]'))
    btn.setAttribute('aria-pressed', String(btn.getAttribute('data-do')==='branch-'+key))
  for(const row of panel.querySelectorAll<HTMLElement>('.recruit,.keep-training')) {
    const art=row.querySelector<HTMLElement>('[data-kind],[data-crew-art]')
    const kind=art?.dataset.kind ?? art?.dataset.crewArt
    row.hidden=!!selected && !selected.includes(kind as Kind)
  }
  if (!scrollToResults) return
  const filters=panel.querySelector<HTMLElement>('.recruit-filters')
  if(filters && filters.getBoundingClientRect().top <= (panel.querySelector('.panel-scroll')?.getBoundingClientRect().top??0)+2)
    filters.nextElementSibling?.parentElement?.querySelector('.recruit:not([hidden]),.keep-training:not([hidden])')?.scrollIntoView({block:'start'})
}
// A queue update replaces the panel, including the pressed tab. Carry the choice
// only across consecutive recruiting views, including Train → Queue or repeat.
export function rememberTraining(panel:HTMLElement) {
  const tab=panel.querySelector<HTMLElement>('.recruit-filters [aria-pressed=true]')?.dataset.do
  if (!tab) return
  const active=document.activeElement
  const control=active instanceof HTMLButtonElement && panel.contains(active) ? active.dataset.do : undefined
  return () => {
    if (!panel.querySelector('.recruit-filters')) return
    filterTraining(panel,tab.slice('branch-'.length),false)
    if (control) {
      const match=Array.from(panel.querySelectorAll<HTMLButtonElement>('button[data-do]'))
        .find(el=>el.dataset.do===control && !el.disabled && !el.closest('[hidden]'))
      match?.focus({preventScroll:true})
    }
  }
}
export function recruitingTown(g:Game,p:number,k:Kind) {
  const places=cities(g,p).filter(c=>!c.city!.securing && (!needsFactory(k)||c.city!.factory) &&
    (!hull(k)||berth(g,c)))
  return places.find(c=>!on(g,c.id)&&!c.city!.trained) ?? places[0]
}
export function drawUnitSamples(panel:HTMLElement,g?: Game,p=0) {
  for(const span of panel.querySelectorAll<HTMLElement>('[data-sample]')){
    const kind=span.dataset.sample as Kind
    span.append(unitSprite(g?.players[p].house??0,kind,hull(kind),g?playerTint(g,p):undefined))
  }
}
// This miniature uses charted terrain and owned towns only.
function regionMap(g:Game,p:number) {
  const known=new Set(g.players[p].seen)
  let tiles='',towns=''
  const d=80/(g.radius*2+1)
  for(const c of g.cells){
    if(!known.has(c.id))continue
    const x=(90+(c.q-c.r)*d).toFixed(1), y=(85+(c.q+c.r)*d).toFixed(1)
    const fill=c.terrain==='sea'?'#469dd0':c.terrain==='wood'?'#408478':c.terrain==='hill'?'#b39d77':'#71b78b'
    tiles+='<path fill="'+fill+'" d="M'+x+' '+y+'m0 -3.5 3.5 3.5-3.5 3.5-3.5-3.5Z"/>'
    if(c.city && c.owner===p)towns+='<circle cx="'+x+'" cy="'+y+'" r="3.3" fill="#ffde73" stroke="#11294a"/>'
  }
  return '<g>'+tiles+towns+'</g>'
}
export function unitGuide(key:string,button:Button,g?:Game,p=0,sector=2,localOnly=false) {
  const tab=Object.hasOwn(tabs,key)?key as Branch:'air'
  const me=g?.players[p]
  const active=!!g && g.active===p && g.winner===null && !g.players[p].out
  const crew = new Map<Kind,Game['units'][number]>()
  if(g) for(const u of army(g,p)) if(!crew.has(u.kind))crew.set(u.kind,u)
  const header=g?(tab==='space'?'':button('doctrine',paletteLabel(g,p),'compact green')):'<div class="unit-starts">'+
    (localOnly?'<a class="btn gold" href="/?host">Host game</a>':button('host','Host game','gold'))+
    button('solo','Play solo')+'</div>'+
    '<p><b>Fully equipped</b> starts you with a Scout and all eight specialists. Choose <b>Build up</b> to start with a Scout and an Engineer. Both unlock the same 20 units.</p>'
  const nav='<nav aria-label="Unit guide">'+Object.entries(tabs).map(([k,v])=>
    button('unitBook-'+k,v,k===tab?'here':'',false,k==='space'?'Space Force':v)).join('')+'</nav>'
  const card=(k:Kind)=>{
    const t=troops[k], u=crew.get(k)
    const hp=u && g?maxHp(g,u):t.hp+(g&&has(g,p,'drill')?2:0)
    const cost=g?trainCost(g,p,k):t.cost
    const sailing=g && hull(k) && has(g,p,'sailing') ? 1 : 0
    const fleet=g && hull(k) && has(g,p,'fleet') ? 1 : 0
    const sight=g&&u?' · '+ownSight(g,u)+' sight':''
    const study=t.tech ? studies[t.tech][0] : 'Basic'
    const city=g && !u ? recruitingTown(g,p,k) : undefined
    const factory=g && active && !u && !city && needsFactory(k) ?
      cities(g,p).find(c=>!c.city!.factory && !c.city!.securing && (!hull(k)||berth(g,c))) : undefined
    const action=u?button('focus-'+u.at,'Find','compact',false,'Find '+t.name+' on the map') :
      !active?'':g&&!has(g,p,t.tech)?button('study-'+t.tech,study,'compact',false,'See research for '+t.name):
      city ? button('unitRecruit-'+k,'Recruit','compact',false,'See recruitment at '+city.city!.name):
      factory ? button('keep:build:'+factory.id,'View factory','compact',false,'View buildings at '+factory.city!.name):''
    const info=g&&u&&k==='awacs'?'Identifies rivals within '+ownSight(g,u)+' tiles for your side. Cannot attack or capture.':
      g&&u&&k==='drone'?'Sees '+ownSight(g,u)+' tiles and marks contacts out to 5. Cannot attack or capture.':
      u?.sam?'SAM active · +2 power against visible aircraft within 6 tiles. Other targets and replies stay at range 2.':
      k==='engineer' && !g?.settings.logistics ? 'Can found cities on clear land and take towns. Extends supply lines when supply is on.' : fieldNotes[k]
    return '<article class="specimen"><span data-sample="'+k+'" aria-hidden="true"></span><div>'+
      '<h3>'+t.name+'</h3><small>'+hp+' HP · '+(t.move+sailing)+' move'+(t.power?' · '+((g?basePower(g,k):t.power)+fleet)+' power · '+t.range+' range':'')+sight+'</small>'+
      '<p>'+info+'</p><footer><span>'+cost+' gold · '+study+(needsFactory(k)?(g&&!u&&!city?(hull(k)?' · Needs an open coast and factory':' · Needs a factory'):' · Factory'):'')+'</span>'+action+'</footer></div></article>'
  }
  let content=''
  if (tab!=='space') {
    content='<p>'+advice[tab]+'</p>'+branches[tab].map(card).join('')
    if(tab==='sea') content+='<aside><b>Beyond visual range (BVR)</b><p>Your unit can reach a tile beyond its own sight when your side can see the rival there. Preview an action to see who spotted it.</p>'+
      (g?'':'<p>Choose <b>Fully equipped</b> to try a Missile destroyer with AWACS on the first turn.</p>')+'</aside>'
  } else {
    const scanned=me?.survey?.turn===g?.turn ? me?.survey : undefined
    const selected=scanned?.sector??sector
    const issue=g?surveyIssue(g,p):''
    const region=sectors[selected]
    const selector=sectors.map((name,i)=>button('unitZone-'+i,name,(selected===i?'here ':'')+'z'+i,!!scanned||!g)).join('')
    const call=!g?'<b>Included in both starts</b>':scanned?
      '<b>'+region+' · '+scanned.echoes.length+' contact'+(scanned.echoes.length===1?'':'s')+' at survey time</b>':
      !has(g,p,'planning')?button('study-planning','View Planning','compact'):
      button('unitSector-'+selected,'Survey '+region+' · '+surveyCost+' gold','gold compact',!!issue)
    content='<div class="orbital"><section><h3>Space Force</h3>'+
      '<p>Choose a region to mark unseen rivals with a <b>?</b> this turn. Their identity and the terrain stay hidden.</p>'+
      (g?'<small>Gold dots show your cities.</small>':'<p>Research Planning to survey one region each turn.</p>')+'</section>'+
      '<div class="sectors quadrant-'+selected+'" aria-label="Map quarters">'+
      '<svg viewBox="0 0 180 170" aria-hidden="true"><path d="M90 5L170 85 90 165 10 85Z" fill="#163e69" stroke="#709bc2" stroke-width="3"/>'+
      (g?regionMap(g,p):'')+'<path d="M90 5L130 45 90 85 50 45Z" fill="#4bb4ae" fill-opacity=".46" stroke="#82ffe9" stroke-width="2" transform="rotate('+(selected*90)+' 90 85)"/>'+
      '<path d="M50 45L130 125M50 125L130 45" stroke="#9cbada" stroke-width="2"/></svg>'+selector+'</div>'+
      '<div class="survey-action">'+call+(issue&&!scanned?'<small>'+issue+'</small>':!scanned?'<small>Once per turn · '+surveyCost+' gold even if empty.</small>':'')+'</div></div>'
  }
  return '<div class="unit-book">'+header+nav+content+'</div>'
}

