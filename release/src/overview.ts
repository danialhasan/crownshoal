/** A caller must filter visibility before constructing this list. No game or observer state is read here. */
export type VisibleCrew = Readonly<{ id: number; at: number; p: number; q: number; r: number }>

export type CrewCluster = Readonly<{
  id: string
  p: number
  division?: number
  bucketQ: number
  bucketR: number
  memberIds: readonly number[]
  count: number
  anchorId: number
  at: number
  q: number
  r: number
}>

export type OverviewInput = {
  visibleUnits: readonly VisibleCrew[]
  /** Positive integer tile width. Larger widths produce fewer badges. */
  bucketTiles: number
  /** Only this player's explicit membership can split a house into divisions. */
  ownPlayer?: number
  divisionByUnit?: ReadonlyMap<number, number>
}

/**
 * Each house/division is split into fixed q/r squares, bounding the distance
 * between members to 2 * (bucketTiles - 1) tile steps. Palette colors are not
 * identities. Keys survive input reordering and movement within a bucket, but
 * intentionally change with bucket size. The lowest member ID anchors each
 * badge to an actual visible crew. Cost is O(n log n), with O(n) storage.
 */
export function clusterVisibleCrews(input: OverviewInput): CrewCluster[] {
  const { visibleUnits, bucketTiles, ownPlayer, divisionByUnit } = input
  if (!Number.isSafeInteger(bucketTiles) || bucketTiles < 1) throw new RangeError('Bucket width must be a positive integer.')
  const seen = new Map<number, VisibleCrew>()
  const buckets = new Map<string, { p: number; division?: number; bucketQ: number; bucketR: number; units: VisibleCrew[] }>()
  for (const unit of visibleUnits) {
    if (![unit.id, unit.at, unit.p, unit.q, unit.r].every(Number.isSafeInteger)) throw new RangeError('Crew identifiers and coordinates must be integers.')
    const previous = seen.get(unit.id)
    if (previous) {
      if (previous.at !== unit.at || previous.p !== unit.p || previous.q !== unit.q || previous.r !== unit.r) throw new Error('Conflicting visible crew ID.')
      continue
    }
    seen.set(unit.id, unit)
    const division = unit.p === ownPlayer ? divisionByUnit?.get(unit.id) : undefined
    if (division !== undefined && !Number.isSafeInteger(division)) throw new RangeError('Division ID must be an integer.')
    const bucketQ = Math.floor(unit.q / bucketTiles)
    const bucketR = Math.floor(unit.r / bucketTiles)
    const id = `${bucketTiles}:${unit.p}:${division === undefined ? 'house' : `division-${division}`}:${bucketQ}:${bucketR}`
    let bucket = buckets.get(id)
    if (!bucket) {
      bucket = { p: unit.p, division, bucketQ, bucketR, units: [] }
      buckets.set(id, bucket)
    }
    bucket.units.push(unit)
  }
  return [...buckets].map(([id, bucket]): CrewCluster => {
    bucket.units.sort((a, b) => a.id - b.id)
    const anchor = bucket.units[0]
    return {
      id, p: bucket.p, division: bucket.division, bucketQ: bucket.bucketQ, bucketR: bucket.bucketR,
      memberIds: bucket.units.map(u => u.id), count: bucket.units.length,
      anchorId: anchor.id, at: anchor.at, q: anchor.q, r: anchor.r,
    }
  }).sort((a, b) => a.p - b.p || a.bucketQ - b.bucketQ || a.bucketR - b.bucketR || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
}

/** Re-evaluate against the current cluster on each click so vanished IDs cannot be selected. */
export function cycleClusterMember(cluster: Pick<CrewCluster, 'memberIds'>, currentId?: number, direction: 1 | -1 = 1): number | undefined {
  const ids = cluster.memberIds
  if (!ids.length) return undefined
  const current = currentId === undefined ? -1 : ids.indexOf(currentId)
  if (current < 0) return direction === 1 ? ids[0] : ids[ids.length - 1]
  return ids[(current + direction + ids.length) % ids.length]
}
