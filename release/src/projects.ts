import { districtChoice, growthCities, nearby, freeSite, territory, type Cell, type Game } from './rules.ts'

import { workIssue } from './works.ts'

// Even a fully grown city can develop at most two rings. Use the engine’s
// spatial index, retaining all ownership, occupation and discovery checks.
export function sites(g: Game, city: Cell, p: number) {
  const district = districtChoice(g, city, 'market') || districtChoice(g, city, 'tower')
  const open = new Map<number, boolean>()
  for (const c of nearby(g, city)) {
    if (!freeSite(g, c, p) || !g.players[p].seen.includes(c.id)) continue
    const canGrow = growthCities(g, c, p).some((b) => b.id === city.id)
    const own = territory(g, c)?.id === city.id
    if (canGrow || own && (district || (g.settings.strongholds &&
        (['mill','harbor','barracks','infirmary','library'] as const).some(work => !workIssue(g,c,p,work)))))
      open.set(c.id, canGrow)
  }
  return open
}
