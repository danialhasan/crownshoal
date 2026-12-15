import { clusterVisibleCrews, type CrewCluster, type VisibleCrew } from './overview.ts'

type Point = { x: number; y: number }
export type ProjectedCrew = VisibleCrew & Point
export type ArmyMarker = Point & {
  cluster: CrewCluster
  halfWidth: number
  halfHeight: number
  own: boolean
  at: number
  unit: number
}

// The hit rectangle and the painting share CSS pixels, including at high DPR.
// Keep at least a narrow gap so adjacent badges never compete for a tap.
export function markerAt(markers: readonly ArmyMarker[], p: Point) {
  return markers.find(m => Math.abs(m.x - p.x) <= m.halfWidth && Math.abs(m.y - p.y) <= m.halfHeight)
}

// A fixed grid can cut through a single city. Join adjacent buckets only
// when the combined visible crews still fit in one bucket-sized square.
// Keep the original anchor and never join different houses or divisions.
function joinPockets(groups: CrewCluster[], crews: Map<number, ProjectedCrew>, size: number) {
  const key = (c: CrewCluster, q = c.bucketQ, r = c.bucketR) => [c.p, c.division, q, r].join(':')
  const remaining = new Map(groups.map(c => [key(c), c]))
  const result: CrewCluster[] = []
  for (const c of groups) {
    if (!remaining.delete(key(c))) continue
    const ids = [...c.memberIds]
    let q0 = c.q, q1 = c.q, r0 = c.r, r1 = c.r
    const bounds = (members: readonly number[]) => {
      let left = q0, right = q1, top = r0, bottom = r1
      for (const id of members) {
        const u = crews.get(id)!
        left = Math.min(left, u.q)
        right = Math.max(right, u.q)
        top = Math.min(top, u.r)
        bottom = Math.max(bottom, u.r)
      }
      if (right - left >= size || bottom - top >= size) return false
      q0 = left
      q1 = right
      r0 = top
      r1 = bottom
      return true
    }
    bounds(ids)
    for (let q = c.bucketQ - 1; q <= c.bucketQ + 1; q++)
      for (let r = c.bucketR - 1; r <= c.bucketR + 1; r++) {
        const other = remaining.get(key(c, q, r))
        if (!other || !bounds(other.memberIds)) continue
        remaining.delete(key(other))
        ids.push(...other.memberIds)
      }
    result.push({ ...c, memberIds: ids, count: ids.length })
  }
  return result
}

export function layoutArmies(visibleUnits: ProjectedCrew[], zoom: number, width: number, height: number,
  ownPlayer?: number, divisionByUnit?: ReadonlyMap<number, number>) {
  const bucketTiles = Math.min(14, Math.max(2, Math.round(1.15 / zoom)))
  const crews = new Map(visibleUnits.map(u => [u.id, u]))
  const groups = clusterVisibleCrews({ visibleUnits, bucketTiles, ownPlayer, divisionByUnit })
  const clusters = joinPockets(groups, crews, bucketTiles)
    .filter(c => c.count > 1)
    .sort((a, b) => Number(b.p === ownPlayer) - Number(a.p === ownPlayer) || b.count - a.count)
  const markers: ArmyMarker[] = []
  const byMember = new Map<number, ArmyMarker>()
  const occupied = new Set<number>()
  const grid = 4
  const stride = Math.ceil(width / grid) + 2
  for (const cluster of clusters) {
    const own = cluster.p === ownPlayer
    const halfWidth = (own ? 15 : 11) + 4 * String(cluster.count).length
    const halfHeight = own ? 17 : 12
    // Prefer the stable anchor, then try other actual members. When none
    // fit, leave this pocket as individual dots instead of covering a count.
    for (const unit of cluster.memberIds) {
      const crew = crews.get(unit)!
      const x = Math.round(crew.x), y = Math.round(crew.y)
      if (x < halfWidth || x + halfWidth > width || y < halfHeight || y + halfHeight > height) continue
      const left = Math.floor((x - halfWidth) / grid), right = Math.floor((x + halfWidth) / grid)
      const top = Math.floor((y - halfHeight) / grid), bottom = Math.floor((y + halfHeight) / grid)
      let taken = false
      for (let row = top; row <= bottom && !taken; row++)
        for (let col = left; col <= right; col++) if (occupied.has(row * stride + col)) { taken = true; break }
      if (taken) continue
      for (let row = top; row <= bottom; row++)
        for (let col = left; col <= right; col++) occupied.add(row * stride + col)
      const marker = { cluster, x, y, halfWidth, halfHeight, own, at: crew.at, unit }
      markers.push(marker)
      for (const id of cluster.memberIds) byMember.set(id, marker)
      break
    }
  }
  return { markers, byMember }
}

export function paintArmy(ctx: CanvasRenderingContext2D, marker: ArmyMarker, color: string, selected: boolean) {
  const { x, y, halfWidth: w, cluster } = marker
  // Keep the player's badge distinct even when houses share a palette.
  if (marker.own) {
    ctx.fillStyle = '#051a37'
    ctx.fillRect(x - w - 1, y - 13, 2 * w + 2, 26)
    ctx.fillStyle = '#fff9d8'
    ctx.fillRect(x - w, y - 12, 2 * w, 24)
    ctx.fillStyle = '#051a37'
    ctx.fillRect(x - 5, y + 13, 10, 3)
    ctx.fillRect(x - 3, y + 16, 6, 2)
    ctx.fillStyle = '#fff9d8'
    ctx.fillRect(x - 4, y + 12, 8, 2)
    ctx.fillRect(x - 2, y + 14, 4, 2)
  }
  ctx.fillStyle = '#051a37'
  ctx.fillRect(x - w, y - 8, 2 * w, 17)
  ctx.fillRect(x - w + 2, y - 10, 2 * w - 4, 21)
  ctx.fillStyle = selected ? '#ffe687' : color
  ctx.fillRect(x - w + 2, y - 7, 2 * w - 4, 14)
  ctx.fillRect(x - w + 4, y - 9, 2 * w - 8, 18)
  ctx.fillStyle = '#092746'
  ctx.fillRect(x - w + 5, y - 6, 2 * w - 10, 12)
  ctx.fillStyle = '#fff9d8'
  ctx.font = '18px "Jersey 10", monospace'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  // The small multiplication sign distinguishes army sizes from house IDs.
  const left = x - w + 6
  for (let i = 0; i < 5; i++) {
    ctx.fillRect(left + i, y - 2 + i, 1, 1)
    ctx.fillRect(left + i, y + 2 - i, 1, 1)
  }
  ctx.fillText(String(cluster.count), x + 3, y, 2 * w - (marker.own ? 25 : 17))
}
