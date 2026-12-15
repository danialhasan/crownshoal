// Only the caller owns the clock. Opening or restoring a save is always inert.
import {liveStep} from './engine.js'
import {delegate} from './campaign.js'

export const STEP=100
export const CYCLE=12000

export function begin(s) {
  if (s.winner!==null) return 'This voyage has ended.'
  if (!s.live) {
    s.live={elapsed:0,units:s.liveCarry??{}}
    delete s.liveCarry
  }
  return null
}

// Keep the sub-step fraction in the save. Each complete step sees the latest
// orders, regardless of how many animation frames supplied the elapsed time.
export function advance(s,ms) {
  if (!s.live || s.winner!==null || !Number.isFinite(ms) || ms<=0) return false
  const clock=s.live
  let at=clock.elapsed-clock.elapsed%STEP
  let remaining=clock.elapsed-at+ms
  // Repeated 1000/60 frame deltas can undershoot a boundary by a few
  // picoseconds. Snap only numerical noise, preserving actual fractions.
  const nearest=Math.round(remaining/STEP)*STEP
  if (Math.abs(remaining-nearest)<1e-7) remaining=nearest
  s.events=[]
  if (remaining<STEP) {
    clock.elapsed=at+remaining
    return false
  }
  while (remaining>=STEP && s.winner===null) {
    if (at%1000===0) {
      for (const f of s.fleets) if (f.policy) delegate(s,f.id,f.policy)
    }
    liveStep(s,at,STEP,CYCLE)
    at=(at+STEP)%CYCLE
    remaining-=STEP
  }
  clock.elapsed=s.winner===null ? at+remaining : 0
  return true
}

// Returning to orders settles only the outstanding fraction. At a clean
// boundary, including immediately after begin(), nothing is spent or earned.
export function finish(s) {
  if (!s.live) return false
  const elapsed=s.live.elapsed
  const ran=elapsed>0 && advance(s,CYCLE-elapsed)
  // Toggling straight back to live play must not reset a late attack.
  if (Object.keys(s.live.units).length) s.liveCarry=s.live.units
  delete s.live
  return ran
}
