import { idleRestHP, logisticsEnabled, supplyNetwork } from './supply.ts'
import { clinicBonus } from './works.ts'
import { cities, dist, maxHp, recoveryCost, recoveryHP, recoveryTargets, type Game, type Unit } from './rules.ts'

// Quote what this player can do with an injured crew. City recovery treats
// the whole eligible group and must never look like a single-unit purchase.
export function injuryOptions(g: Game, u: Unit) {
  if (u.p < 0 || u.hp >= maxHp(g, u) || g.winner !== null || g.players[u.p].out) return
  const near = cities(g, u.p).filter(c => dist(c, g.cells[u.at]) <= 1)
  const idle = g.active !== u.p || (!u.used && !u.moved)
  const missing = maxHp(g, u) - u.hp
  const clinic = Math.min(missing, clinicBonus(g, g.cells[u.at], u.p))
  const supply = idle && logisticsEnabled(g) ? supplyNetwork(g, u.p) : undefined
  const rest = idle ? Math.min(missing - clinic, idleRestHP(g, u, near.length > 0, supply)) : 0
  const sites = near.map(city => ({ city, patients: recoveryTargets(g, city, u.p) }))
    .filter(site => site.patients.includes(u))
    .sort((a, b) => a.patients.length - b.patients.length || a.city.id - b.city.id)
  const site = sites[0]
  const offer = site ? { city: site.city, cost: site.patients.length * recoveryCost,
    crews: site.patients.length, hp: recoveryHP(g, u) } : undefined
  return { idle, clinic, rest, offer, treated: u.recoveredRound === g.round }
}
