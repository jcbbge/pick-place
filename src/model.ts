// Pure move and displacement math. No DOM, no Solid.

export interface Slot {
  top: number
  height: number
}

/** Each duplicated key once, in order of its first repeat. */
export function validateKeys<K>(keys: readonly K[]): K[] {
  const seen = new Set<K>()
  const reported = new Set<K>()
  const duplicates: K[] = []
  for (const key of keys) {
    if (!seen.has(key)) {
      seen.add(key)
    } else if (!reported.has(key)) {
      reported.add(key)
      duplicates.push(key)
    }
  }
  return duplicates
}

export type PickedIndexes = number | readonly number[] | ReadonlySet<number>

function orderedIndexes(source: PickedIndexes): number[] {
  return typeof source === 'number' ? [source] : [...new Set(source)].sort((a, b) => a - b)
}

export function applyMove<K>(items: readonly K[], from: PickedIndexes, to: number): K[] {
  if (typeof from !== 'number') {
    const indexes = orderedIndexes(from)
    if (
      !Number.isInteger(to) ||
      to < 0 ||
      to > items.length - indexes.length ||
      indexes.some((i) => !Number.isInteger(i) || i < 0 || i >= items.length)
    ) {
      throw new RangeError('applyMove selection or destination out of range')
    }
    const selected = new Set(indexes)
    const remaining = items.filter((_, i) => !selected.has(i))
    return [...remaining.slice(0, to), ...indexes.map((i) => items[i]!), ...remaining.slice(to)]
  }
  const last = items.length - 1
  if (
    !Number.isInteger(from) ||
    !Number.isInteger(to) ||
    from < 0 ||
    to < 0 ||
    from > last ||
    to > last
  ) {
    throw new RangeError(
      `applyMove indices out of range: from=${from} to=${to} length=${items.length}`
    )
  }
  const next = items.slice()
  const [moved] = next.splice(from, 1)
  next.splice(to, 0, moved as K)
  return next
}

/** Source height plus the gap that separates it from its neighbour. */
export function pickedExtent(slots: readonly Slot[], source: PickedIndexes): number {
  if (typeof source !== 'number') {
    return orderedIndexes(source).reduce((sum, i) => sum + pickedExtent(slots, i), 0)
  }
  const self = slots[source]
  if (!self) return 0
  const next = slots[source + 1]
  const previous = slots[source - 1]
  let gap = 0
  if (next) gap = Math.max(0, next.top - (self.top + self.height))
  else if (previous) gap = Math.max(0, self.top - (previous.top + previous.height))
  return self.height + gap
}

/** Where the picked item would land if it were dropped with its centre at `ghostCenter`. */
export function computeDestination(
  slots: readonly Slot[],
  source: PickedIndexes,
  ghostCenter: number
): number {
  if (typeof source !== 'number') {
    const selected = new Set(source)
    let removed = 0
    let count = 0
    slots.forEach((slot, i) => {
      if (selected.has(i)) removed += pickedExtent(slots, i)
      else if (slot.top - removed + slot.height / 2 < ghostCenter) count += 1
    })
    return count
  }
  const extent = pickedExtent(slots, source)
  let count = 0
  slots.forEach((slot, index) => {
    if (index === source) return
    const top = index > source ? slot.top - extent : slot.top
    if (top + slot.height / 2 < ghostCenter) count += 1
  })
  return count
}

/** The translateY a non-picked item takes while the source is previewed at `dest`. */
export function displacementFor(index: number, source: number, dest: number, extent: number): number
export function displacementFor(
  index: number,
  source: PickedIndexes,
  dest: number,
  slots: readonly Slot[]
): number
export function displacementFor(
  index: number,
  source: PickedIndexes,
  dest: number,
  extent: number | readonly Slot[]
): number {
  if (typeof extent !== 'number')
    return createMoveGeometry(extent, source).displacement(index, dest)
  if (typeof source !== 'number') throw new TypeError('A selection needs the measured slots')
  if (index === source) return 0
  if (source < dest && index > source && index <= dest) return -extent
  if (dest < source && index >= dest && index < source) return extent
  return 0
}

/** The translateY that carries the source from its own slot to the slot at `dest`. */
export function sourceDisplacement(
  slots: readonly Slot[],
  source: PickedIndexes,
  dest: number
): number {
  if (typeof source !== 'number') return createMoveGeometry(slots, source).sourceOffset(dest)
  const from = slots[source]
  const to = slots[dest]
  if (!from || !to || dest === source) return 0
  if (dest > source) return to.top + to.height - (from.top + from.height)
  return to.top - from.top
}

export function createMoveGeometry(slots: readonly Slot[], source: PickedIndexes) {
  const indexes = orderedIndexes(source)
  if (indexes.length === 1) {
    const first = indexes[0]!
    const extent = pickedExtent(slots, first)
    return {
      displacement: (i: number, dest: number) => displacementFor(i, first, dest, extent),
      sourceOffset: (dest: number) => sourceDisplacement(slots, first, dest),
    }
  }

  const selected = new Set(indexes)
  const removedBefore: number[] = []
  const remainingBefore: number[] = []
  const remainingStarts: number[] = []
  let removed = 0
  let end = 0
  slots.forEach((slot, i) => {
    removedBefore[i] = removed
    remainingBefore[i] = remainingStarts.length
    const extent = pickedExtent(slots, i)
    if (selected.has(i)) removed += extent
    else {
      const start = slot.top - removed
      remainingStarts.push(start)
      end = start + extent
    }
  })
  return {
    displacement: (i: number, dest: number) =>
      selected.has(i) || i < 0 || i >= slots.length
        ? 0
        : -(removedBefore[i] ?? 0) + ((remainingBefore[i] ?? 0) >= dest ? removed : 0),
    sourceOffset: (dest: number, index = indexes[0]) => {
      if (index === undefined || dest < 0 || dest > remainingStarts.length || !slots[index])
        return 0
      const start = remainingStarts[dest] ?? (remainingStarts.length ? end : slots[0]!.top)
      return start + (removedBefore[index] ?? 0) - slots[index]!.top
    },
  }
}
