import type { Game, Doctrine } from './rules.ts'
import { labels, styles, available, look, playerTint } from './doctrine.ts'
import { hasRoster } from './unitRoles.ts'
import { model } from './models.ts'
import './doctrinePanel.css'

export function paletteLabel(g: Game,p: number) {
  return 'Doctrine · '+labels[look(g,p)]
}
export function stylePanel(g: Game,p: number,planning: boolean) {
  const selected=look(g,p), seat=g.players[p]
  const locked = g.round>5 || (g.round===5 && p<g.active) || seat.out || g.winner!==null
  const enabled = available(g,p) && !planning
  const detail = locked?'Your doctrine is locked for this match.':
    !enabled?'Choose on your turn through round 5.':
    g.round===5?'This is your last turn to change it.':'You can switch on your turn through round 5.'
  const option=(id:Doctrine)=>{
    const picked=id===selected
    return '<button type="button" class="uniform-row'+(picked?' selected':'')+'" aria-pressed="'+picked+'" '+
      'data-do="chooseLook-'+id+'" '+(picked||!enabled?'disabled':'')+'>'+
      '<span><strong>'+labels[id]+'</strong><small>'+(picked?'✓ In use':enabled?'Choose':'')+'</small></span>'+
      '<span class="uniform-art" aria-hidden="true" data-pattern="'+id+'"></span></button>'
  }
  return '<div class="uniform-book"><p>You start with a random look. Everyone sees your choice. Stats and colors stay the same.</p>'+
    '<p class="uniform-time">'+detail+'</p>'+styles.map(option).join('')+'</div>'
}
export function illustratePanel(target:HTMLElement,g:Game,p:number) {
  const samples=hasRoster(g.settings) ? ['jet','tank','destroyer'] : ['plane','tank','battleship']
  for (const row of target.querySelectorAll<HTMLElement>('.uniform-art')) {
    const doctrine=row.dataset.pattern as Doctrine
    const pigment={ ...playerTint(g,p), doctrine }
    for(const k of samples) row.append(model(pigment,k)!)
  }
}
