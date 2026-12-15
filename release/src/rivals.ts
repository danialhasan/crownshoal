import type { Kind, Seat, Tech } from './rules.ts'

// A policy only changes priorities. All orders still go through the game rules.
export const clans = ['crown', 'kestrel', 'briar', 'rook', 'vesper', 'forge'] as const
export type Clan = (typeof clans)[number]
export type Lineup = Clan | 'mixed' | 'classic'
export type Genes = { adapt?: Adaptation } & Record<
  'town' | 'capital' | 'beacon' | 'spread' | 'frontier' | 'attack' | 'defend' | 'caution' |
  'reach' | 'recruit' | 'develop' | 'factory' | 'tower' | 'swift' | 'guard' | 'ranged' |
  'trade' | 'trails' | 'tactics' | 'sailing' | 'heal', number
>

// Every starting seat, house, fog and income rule is independent of the personality.
// Assign once when a new game starts. Never re-roll a player on reload or takeover.
export function assignLineup(players: Seat[], choice: Lineup | undefined, seed: number) {
  if (!choice || choice === 'classic') return
  const deck = [...clans]
  let state = (seed ^ 0x9e3779b9) >>> 0
  let i = deck.length
  for (const player of players) {
    if (!player.bot) continue
    if (choice !== 'mixed') {
      if (clans.includes(choice)) player.rival = choice
      continue
    }
    if (i === deck.length) {
      for (let j = deck.length-1; j > 0; j--) {
        state = (Math.imul(state,1664525)+1013904223) >>> 0
        const k = Math.floor((state/4294967296)*(j+1))
        const tmp = deck[j]
        deck[j] = deck[k]
        deck[k] = tmp
      }
      i = 0
    }
    player.rival = deck[i++]
  }
}

export function prioritizeStudies(plan: Tech[], w: Genes) {
  // Give related branches a shared value, keeping prerequisites before their children.
  const weight: Record<Tech, number> = {
    trade: w.trade, masonry: w.trade, guilds: w.trade, farms: w.develop, stores: w.heal,
    planning: w.tower, sailing: w.sailing, hulls: w.sailing, fleet: w.sailing,
    trails: w.trails, riding: w.swift, lore: w.ranged, tactics: w.tactics, drill: w.tactics,
    steel: w.recruit, raiding: w.swift, salvage: w.attack, blockade: w.attack,
  }
  const priority = new Map(plan.map((tech, i) => [tech, weight[tech] - i * 4]))
  plan.sort((a, b) => priority.get(b)! - priority.get(a)!)
}

export function preferCrew(choices: Kind[], w: Genes, roll: number) {
  // Promote only ordinary crews from the base roster. Industry stays subject to
  // the existing terrain, city, research and factory checks.
  const favorite = Math.max(w.swift, w.guard, w.ranged)
  if (roll * 100 >= favorite) return
  if (favorite === w.swift) choices.unshift('rider', 'corsair', 'scout')
  else if (favorite === w.guard) choices.unshift('guard')
  else choices.unshift('ranger', 'mage')
}

// A second set of genes controls how strongly this rival reacts to match context.
// No hidden enemy state is consulted, and first-edition policies stay unchanged.
export type Adaptation = Record<'opening'|'danger'|'late'|'race'|'seafaring'|'boom',number>
const clamp = (v: number) => Math.max(0,Math.min(100,v))
export function posture(g: import('./rules.ts').Game, base?: Genes) {
  const a = base?.adapt
  if (!base || !a) return base
  const t = g.round
  const early = t<=5 ? a.opening-50 : 0
  const hurt = g.units.some(u=>u.p===g.active && u.hp<=3) ? a.danger-50 : 0
  const race = g.settings.mode==='beacon' ? a.race-50 : 0
  const water = ['islands','fjords','caldera'].includes(g.settings.terrain) ? a.seafaring-50 : 0
  const spend = g.players[g.active].gold>=12 ? a.boom-50 : 0
  const horizon = g.settings.sandbox?.rounds ?? (g.settings.mode==='score'?20:40)
  const push = t>=horizon*0.65 ? a.late-50 : 0
  return {...base, town:clamp(base.town+early), capital:clamp(base.capital+push),
    defend:clamp(base.defend+hurt), heal:clamp(base.heal+hurt),
    develop:clamp(base.develop+early-push-spend), recruit:clamp(base.recruit+spend-early/2),
    beacon:clamp(base.beacon+race), swift:clamp(base.swift+race/2),
    sailing:clamp(base.sailing+water), factory:clamp(base.factory+spend)}
}
