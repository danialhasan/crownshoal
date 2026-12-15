import type { Settings } from './rules.ts'

export const directions = { A: 'Adapt', B: 'Build', E: 'Explore' } as const
export type Direction = keyof typeof directions
export const isDirection = (v: unknown): v is Direction => v === 'A' || v === 'B' || v === 'E'
export const eraTitles = ['Settlements', 'Navigation', 'Industry', 'Flight', 'Orbit', 'New Shores']
export const renewalRounds = [30, 36] as const
export type EraPlan = {
  pref: Direction
  waiting?: { index: number; reason: 'loss' | 'study' | 'slots' | 'town' | 'factory' | 'training' | 'occupied' | 'berth' }
  next: number
  choices: (0 | 'B' | 'E')[]
  earned: number[]
  used: number[]
  first: number[]
  // First round a crew received extra movement, by project or renewal start.
  // Availability is distinct from actually moving beyond normal range.
  moveReady?: Record<number, number>
  delivered: [round: number, benefit: 'travel' | 'level', amount: number, openingRound: number][]
}

// The calendar is shared by the rules and Research. Only personal turn starts
// advance the plan. A study completed during a turn can qualify the next one.
const starts = {
  works: { conquest: [1,4,8,13,18,24], score: [1,3,5,8,12,16], beacon: [1,2,3,4,5,7] },
  ready: { conquest: [0,0,0,1,11,24], score: [0,0,0,1,7,15], beacon: [0,0,0,1,4,7] },
}
const thresholds = {
  works: { conquest: [1,2,4,7,11,15], score: [1,2,3,5,7,10], beacon: [1,1,2,2,3,3] },
  ready: { conquest: [0,0,0,13,16,18], score: [0,0,0,13,16,18], beacon: [0,0,0,13,15,17] },
}
const grace = { conquest: 3, score: 2, beacon: 1 }
export function eraGate(s: Settings, index: number) {
  const era = s.era === 'ready' ? 'ready' : 'works'
  const earliest = starts[era][s.mode][index]
  return { earliest, automatic: earliest + grace[s.mode], studies: thresholds[era][s.mode][index] }
}
export function qualifies(s: Settings, index: number, known: number, round: number) {
  if (index >= eraTitles.length) return false
  const gate = eraGate(s, index)
  return round >= gate.earliest && (known >= gate.studies || round >= gate.automatic)
}
export function lastRound(plan: EraPlan, index: number) {
  const duration = index === 0 && plan.choices[0] === 'E' ? 2 : [3,3,4,4,4,3][index]
  return plan.earned[index] + duration - 1
}
export function newEraPlan(s: Settings, pref: Direction): EraPlan {
  const empty = () => Array(eraTitles.length).fill(0)
  return { pref, next: s.era === 'ready' ? 3 : 0, choices: empty(), earned: empty(),
    first: empty(), used: empty(), delivered: [] }
}
