import type { Beat } from './pacing.ts'
import type { Hand, Rates } from './world.ts'
import type { Action, Game, Seat, Settings } from './rules.ts'
// Online rooms count humans and computers together. Local sandbox has its own limits.
export const roomCapacity = 64
export type View = {
  eraPreference?: Settings['eraPreference']
  beat?: Beat
  sync?: string
  local?: boolean
  trialOriginal?: string
  choices?: import('./decisions.ts').Choices
  supplyOriginal?: string
  supply?: import('./supplyState.ts').SupplyStatus
  code: string
  rev: number
  you: number
  host: number
  canTakeHost?: boolean
  solo: boolean
  settings: Settings
  seats: (Seat & { away: boolean; ready: boolean; canReturn?: boolean })[]
  game?: Game
  counts?: number[]
  scores?: number[]
  contacts?: number[]
  visible: number[]
  serverTime: number
  deadline: number
  waitingForExpansion?: boolean
  expansion?: { id: number; name: string; botSeat?: number; voters: number[]; yes: number[]; joined: boolean; expires: number }
  paceVote?: { id: number; pace: Settings['pace']; voters: number[]; yes: number[] }
}
export type Reply = { room: View; key?: string; transfer?: string; expired?: boolean } | { left: true }
export type Order =
  | {
      op: 'create'
      name: string
      house: number
      solo: boolean
      settings: Settings
      opponents: number
      local?: { name: string; house: number }[]
    }
  | { op: 'join'; name: string; house: number }
  | { op: 'claim'; transfer: string }
  | { op: 'direct'; hand: Hand }
  | { op: 'tune'; rates: Rates }
  | { op: 'adoptBalance' }
  | { op: 'transfer' | 'takeover' }
  | { op: 'ready'; ready?: boolean }
  | { op: 'bot'; count?: number }
  | { op: 'eraPreference'; pref: NonNullable<Settings['eraPreference']> }
  | { op: 'configure'; settings: Settings }
  | { op: 'proposeExpansion'; name: string; botSeat?: number }
  | { op: 'renewExpansion'; proposal: number }
  | { op: 'expansionVote'; proposal: number; approve: boolean; botSeat?: number }
  | { op: 'joinExpansion'; transfer: string; botSeat?: number }
  | { op: 'proposePace'; pace: Settings['pace'] }
  | { op: 'paceVote'; proposal: number; approve: boolean }
  | { op: 'house'; house: number }
  | { op: 'remove' | 'replace' | 'inviteBack' | 'passHost'; id: number }
  | { op: 'start' | 'leave' | 'rematch' | 'poll'; batch?: number; paced?: boolean }
  | { op: 'play'; action: Action }
export type Message = {
  unitRules?: 1
  code?: string
  key?: string
  rev?: number
  sync?: string
  compact?: 1
  receipt?: string
  wait?: boolean
  batch?: number
} & Order
