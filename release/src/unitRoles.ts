// Multiplayer, solo, local play and the field guide use one catalog.
import type { Cell, Game, Kind, Settings, Unit } from './rules.ts'

// A missing rules marker means a match created before 2.7. Preserve that
// match. Previously saved exercises have their own browser-only metadata.
export const hasRoster = (s?: Settings) => s?.roster === true || s?.trial?.roster === true
export const hasPriority = (s?: Settings) => s?.roster === true || s?.trial?.priority === true
export const hasContacts = (s?: Settings) => s?.roster === true || s?.trial?.contacts === true
export const fullStart = (s: Settings) => s.roster === true && s.era === 'ready'
export const startingArmies = { works: 'Build up', ready: 'Fully equipped' }

export const additions = {
  engineer:  { name:'Engineer infantry', cost:5, hp:6, move:2, power:2, range:1, tech:'tactics' },
  recovery:  { name:'Recovery truck', cost:6, hp:6, move:3, power:0, range:0, tech:'stores' },
  skyguard:  { name:'Skyguard', cost:7, hp:6, move:3, power:2, range:2, tech:'drill' },
  railgun:   { name:'Railgun', cost:12, hp:5, move:2, power:5, range:5, tech:'steel' },
  drone:     { name:'Survey drone', cost:4, hp:2, move:4, power:0, range:0, tech:'trails' },
  awacs:     { name:'AWACS', cost:10, hp:5, move:4, power:0, range:0, tech:'lore' },
  jet:       { name:'Missile jet', cost:10, hp:5, move:4, power:3, range:6, tech:'steel' },
  destroyer: { name:'Missile destroyer', cost:12, hp:8, move:2, power:4, range:6, tech:'fleet' },
} as const
export type Specialist = keyof typeof additions
export const roster = Object.keys(additions) as Specialist[]
export const special = (k: string): k is Specialist => Object.hasOwn(additions,k)
export const unitNotes: Record<Specialist,string> = {
  engineer: 'Found a city on clear land 3+ tiles from towns. Extends land supply by up to 2 tiles.',
  recovery: 'Resting neighbors regain 1 extra HP. Two trucks give the same bonus. Cannot attack or capture.',
  skyguard: 'Reduces aircraft damage by 1 for itself and neighbors. Upgrade to SAM for 4 gold to reach visible aircraft up to 6 tiles away.',
  railgun: 'Move or attack. Reaches 5 tiles with shared sight. Replies within 1 tile.',
  drone: 'Sees 2 tiles (3 with Trailcraft) and marks contacts out to 5. Cannot attack or capture.',
  awacs: 'Identifies rivals within 6 tiles (7 with Trailcraft). Cannot attack or capture.',
  jet: 'Uses shared sight out to 6 tiles. Replies within 1 tile. SAM can match its reach. Cannot capture.',
  destroyer: 'Water only. Uses shared sight out to 6 tiles. Replies within 2 tiles.',
}
export function unitResearch(tech:string) {
  if (tech==='planning')return ' Unlocks Space Force surveys.'
  const names=roster.filter(k=>additions[k].tech===tech).map(k=>additions[k].name)
  return names.length?' New units · '+names.join(' and ')+'.':''
}
export const wing = (k:string) => k==='plane'||k==='drone'||k==='awacs'||k==='jet'
export const hull = (k:string) => k==='battleship'||k==='destroyer'
export const skipsSites = (k:string) => wing(k)||k==='recovery'
export const takesLand = (k:string) => !skipsSites(k)&&!hull(k)
export const supportOnly = (k:string) => k==='drone'||k==='awacs'||k==='recovery'
export const still = (k:string) => k==='artillery'||k==='mage'||k==='railgun'
export const landVehicle = (k:string) => k==='tank'||k==='breaker'||k==='artillery'||k==='recovery'||k==='skyguard'||k==='railgun'
export const shared = (k:string) => k==='railgun'||k==='jet'||k==='destroyer'
export const hasCoverRules = (g:Game) => !!(g.settings.trial?.airCover || hasRoster(g.settings))
export const coverUnit = (g:Game,k:Kind) => hasRoster(g.settings) ? k==='skyguard' : k==='guard'
export function eyes(u:Unit,speed:number) {
  // Extra movement alone never reveals terrain.
  const base = u.kind === 'awacs' ? 6 : u.kind === 'drone' ? 2 :
    shared(u.kind) ? 3 : Math.max(3, speed - (u.eraMove ?? 0))
  return u.eraSight ? Math.min(6, base + u.eraSight) : base
}
export const sectors = ['North','East','South','West'] as const
export const sectorOf = (c:Pick<Cell,'q'|'r'>) => c.q<=0 ? (c.r<=0?0:3) : (c.r<=0?1:2)
export const surveyCost = 3
export type Survey = { turn:number; sector:number; echoes:number[] }
export function surveyIssue(g:Game,p:number) {
  const me=g.players[p]
  if(!hasRoster(g.settings) || !me || me.out || g.active!==p || g.winner!==null)return 'Available on your turn.'
  if(!me.tech.includes('planning'))return 'Research Planning first.'
  if(me.survey?.turn===g.turn)return 'One survey each turn.'
  if(me.gold<surveyCost)return 'Save '+surveyCost+' gold to survey.'
  return ''
}
export function careBonus(g:Game,u:Unit) {
  if(!hasRoster(g.settings))return 0
  const c=g.cells[u.at]
  return Number(g.units.some(v => v.p===u.p && v.kind==='recovery' && v.id!==u.id && v.hp>0 &&
    Math.max(Math.abs(c.q-g.cells[v.at].q),Math.abs(c.r-g.cells[v.at].r))<=1))
}
