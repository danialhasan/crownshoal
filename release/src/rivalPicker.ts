import type { Clan, Lineup } from './rivals.ts'
import { clans } from './rivals.ts'
import { icon } from './art.ts'
import './rivalPicker.css'

const profiles: Record<Lineup, { name:string; role:string; tip:string; color:string }> = {
  mixed: { name:'Mix', role:'Mixed rivals', color:'#c2f5ff',
    tip:'Play six bots to meet all six styles. One bot gives you a surprise opponent.' },
  crown: { name:'Crown', role:'Opportunist', color:'#ffdf69',
    tip:'Changes recruits to match visible rivals and protects threatened towns.' },
  forge: { name:'Forge', role:'Industrialist', color:'#ff9790',
    tip:'Invests in growth, research and factories to afford larger armies.' },
  kestrel: { name:'Kestrel', role:'Expansionist', color:'#71eeed',
    tip:'Sends fast crews to claim towns and beacons early.' },
  briar: { name:'Briar', role:'Naval specialist', color:'#9cf37a',
    tip:'Favors coastal towns, sailing and ships. Keeps a land force inland.' },
  rook: { name:'Rook', role:'Defensive', color:'#ffb577',
    tip:'Favors Guards and watchtowers. Expect a fight over home ground.' },
  vesper: { name:'Vesper', role:'Technologist', color:'#ddaaff',
    tip:'Prioritizes scouting, advanced research and specialist units.' },
  classic: { name:'Balanced', role:'Generalist', color:'#bfd7f3',
    tip:'Uses Campaign coordination with balanced priorities.' },
}
// Pixel badges stay legible at the same scale as the house shields.
const emblems: Record<Clan,string> = {
  crown:'M1 3h2v2h2v1h1V4h1V2h2v2h1v2h1V5h2V3h2v5h-1v3H2V8H1ZM3 12h10v2H3Z',
  forge:'M2 14V8h2V6h1V1h3v5h1v2h1V6h2V4h2v10ZM4 10v2h2v-2ZM8 10v2h2v-2Z',
  kestrel:'M0 3h4v1h3v1h3V3h4v1h2v2h-3v2h-2v2H9v2H7v2H4v-2h1v-2H3V9h4V8H3V7H1V6h5V5H0ZM11 4v1h1V4Z',
  briar:'M7 15V9H4V8H2V6H1V2h4v1h2v2h1V3h2V2h2V1h3v5h-1v2h-2v1H9v2h2v-1h4v2h-2v1H9v2ZM7 12H4v-1H2v-1h4v1h1Z',
  rook:'M2 1h3v2h2V1h2v2h2V1h3v5h-1v1h-1v5h1v1h1v2H2v-2h1v-1h1V7H3V6H2ZM7 7v4h2V7Z',
  vesper:'M6 1h4v1H8v1H6v2H5v4h1v2h2v1h4v-1h2V9h1v3h-1v1h-2v1h-2v1H5v-1H3v-2H2v-2H1V6h1V4h1V3h1V2h2ZM11 2h1v2h1v1h2v1h-2v1h-1v2h-1V7h-1V6H8V5h2V4h1Z',
}
function badge(id:Lineup) {
  return id === 'mixed' || id === 'classic' ? icon(id === 'mixed' ? 'group' : 'helm') :
    `<svg viewBox="0 0 16 16" aria-hidden="true" shape-rendering="crispEdges"><path fill="currentColor" fill-rule="evenodd" d="${emblems[id]}"/></svg>`
}
export const rivalOptions = Object.fromEntries(
  Object.entries(profiles).map(([id, p]) => [id, p.name + ' · ' + p.role]),
)
const originalRoles: Record<Clan,string> = {
  crown:'League champion', forge:'Industrialist', kestrel:'Pathfinder', briar:'Builder', rook:'Warden', vesper:'Sharpshooter',
}
export function rivalLabel(id: Clan | undefined, coordinated = false) {
  if (!id || !Object.hasOwn(emblems,id)) return ''
  const p=profiles[id]
  return `<span class="rival-label" style="color:${p.color}">${badge(id)}${p.name} · ${coordinated ? p.role : originalRoles[id]}</span>`
}
export function rivalTip(id:Lineup) {
  const p = profiles[id]
  return `<strong style="color:${p.color}">${p.role}</strong> · ${p.tip}`
}
export function lineupValue(form:HTMLFormElement): Lineup {
  const id = form.querySelector<HTMLInputElement>('input[name="lineup"]:checked')?.value
  return id && Object.hasOwn(profiles,id) ? id as Lineup : 'mixed'
}
export function rivalPicker(choice?:Lineup) {
  const value = choice && Object.hasOwn(profiles,choice) ? choice : 'mixed'
  const options: Lineup[] = ['mixed',...clans,'classic']
  return `<fieldset class="rival-picker"><legend>Rival style</legend>
  <div class="rival-options">${options.map(id=>`<label style="--ink:${profiles[id].color}">
    <input type="radio" name="lineup" value="${id}" ${id===value?'checked':''} aria-describedby="rival-detail">
    <span>${badge(id)}${profiles[id].name}</span></label>`).join('')}</div>
  <small id="rival-detail" aria-live="polite">${rivalTip(value)}</small></fieldset>`
}
