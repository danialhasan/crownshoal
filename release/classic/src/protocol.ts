import type { Action, Game, Seat, Settings } from './rules.ts'
export type View = {
  canUpgrade?: boolean
  pending?: { voters: number[]; yes: number[] }
  leader?: number
  code: string
  rev: number
  you: number
  host: number
  solo: boolean
  settings: Settings
  seats: (Seat & { away: boolean; ready: boolean })[]
  game?: Game
  scores?: number[]
  visible: number[]
  serverTime: number
  deadline: number
}
export type Reply = { room: View; key?: string; transfer?: string; expired?: boolean } | { left: true }
export type Order =
  | { op: 'vote'; vote: 'propose' | 'accept' | 'decline' }
  | { op: 'create'; name: string; house: number; solo: boolean; settings: Settings; opponents: number }
  | { op: 'join'; name: string; house: number }
  | { op: 'claim'; transfer: string }
  | { op: 'transfer' | 'ready' | 'takeover' }
  | { op: 'configure'; settings: Settings }
  | { op: 'house'; house: number }
  | { op: 'remove' | 'replace'; id: number }
  | { op: 'bot' | 'start' | 'leave' | 'rematch' | 'poll' }
  | { op: 'play'; action: Action }
export type Message = { code?: string; key?: string; rev?: number } & Order
