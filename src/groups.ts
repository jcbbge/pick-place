import type { ReorderOperation } from './types.js'

export type GroupKey = string | number
export type GroupedEntry<K extends GroupKey = GroupKey> =
  | { readonly kind: 'item'; readonly id: K; readonly groupId: K | null }
  | { readonly kind: 'group'; readonly id: K; readonly parentGroupId: K | null }

export interface GroupDropSlot<K extends GroupKey> {
  readonly groupId: K | null
  readonly beforeId: K | null
}

export interface GroupedReorderOperation<T, K extends GroupKey> extends ReorderOperation<T, K> {
  entries: T[]
  slot: GroupDropSlot<K>
}

const parentOf = <K extends GroupKey>(entry: GroupedEntry<K>): K | null =>
  entry.kind === 'item' ? entry.groupId : entry.parentGroupId

function indexTree<K extends GroupKey, T extends GroupedEntry<K>>(entries: readonly T[]) {
  const byId = new Map<K, T>()
  const children = new Map<K | null, T[]>()
  for (const entry of entries) {
    if (byId.has(entry.id)) throw new Error(`Duplicate grouped entry: ${entry.id}`)
    byId.set(entry.id, entry)
    const parent = parentOf(entry)
    const siblings = children.get(parent)
    if (siblings) siblings.push(entry)
    else children.set(parent, [entry])
  }
  for (const entry of entries) {
    const parentId = parentOf(entry)
    if (parentId === null) continue
    const parent = byId.get(parentId)
    if (parent?.kind !== 'group' || (entry.kind === 'group' && parent.parentGroupId !== null)) {
      throw new Error(`Invalid parent ${parentId} for grouped entry ${entry.id}`)
    }
  }
  const flat: T[] = []
  const visit = (parent: K | null) => {
    for (const entry of children.get(parent) ?? []) {
      flat.push(entry)
      if (entry.kind === 'group') visit(entry.id)
    }
  }
  visit(null)
  return { byId, children, flat }
}

export function flattenGroupedEntries<T extends GroupedEntry>(entries: readonly T[]): T[] {
  return indexTree(entries).flat
}

export function sameGroupedOrder(a: readonly GroupedEntry[], b: readonly GroupedEntry[]): boolean {
  return (
    a.length === b.length &&
    a.every((entry, i) => {
      const other = b[i]!
      return (
        entry.id === other.id && entry.kind === other.kind && parentOf(entry) === parentOf(other)
      )
    })
  )
}

export const sameDropSlot = <K extends GroupKey>(
  a: GroupDropSlot<K>,
  b: GroupDropSlot<K>
): boolean => a.groupId === b.groupId && a.beforeId === b.beforeId

export function prepareGroupedMove<K extends GroupKey, T extends GroupedEntry<K>>(
  entries: readonly T[],
  picked: readonly K[] | ReadonlySet<K>,
  maxDepth: 1 | 2 = 2
) {
  const { byId, children, flat } = indexTree<K, T>(entries)
  const selected = new Set(picked)
  if (!selected.size || [...selected].some((id) => !byId.has(id))) return undefined
  const roots: T[] = []
  const fromIndexes: number[] = []
  const sources: number[] = []
  const removed = new Set<K>()
  const block: T[] = []
  const remaining: T[] = []
  flat.forEach((entry, index) => {
    const parent = parentOf(entry)
    const covered = parent !== null && removed.has(parent)
    if (covered || selected.has(entry.id)) {
      if (!covered) {
        roots.push(entry)
        fromIndexes.push(index)
      }
      removed.add(entry.id)
      block.push(entry)
      sources.push(index)
    } else remaining.push(entry)
  })
  const movingGroup = roots.some((entry) => entry.kind === 'group')
  const movingSubtree = roots.some(
    (entry) =>
      entry.kind === 'group' && children.get(entry.id)?.some((child) => child.kind === 'group')
  )

  const targets: { index: number; slot: GroupDropSlot<K> }[] = []
  let index = 0
  const visit = (groupId: K | null) => {
    const container = groupId === null ? undefined : byId.get(groupId)
    const accepts =
      groupId === null ||
      (!movingSubtree &&
        (!movingGroup ||
          (maxDepth > 1 && container?.kind === 'group' && container.parentGroupId === null)))
    for (const entry of children.get(groupId) ?? []) {
      if (removed.has(entry.id)) continue
      if (accepts) targets.push({ index, slot: { groupId, beforeId: entry.id } })
      index += 1
      if (entry.kind === 'group') visit(entry.id)
    }
    if (accepts) targets.push({ index, slot: { groupId, beforeId: null } })
  }
  visit(null)

  const findTarget = (slot: GroupDropSlot<K>): number => {
    if (slot.groupId !== null && removed.has(slot.groupId)) return -1
    let beforeId = slot.beforeId
    if (beforeId !== null && removed.has(beforeId)) {
      const siblings = children.get(slot.groupId) ?? []
      const at = siblings.findIndex((entry) => entry.id === beforeId)
      if (at < 0) return -1
      beforeId = siblings.slice(at + 1).find((entry) => !removed.has(entry.id))?.id ?? null
    }
    return targets.findIndex((t) => sameDropSlot(t.slot, { groupId: slot.groupId, beforeId }))
  }

  const keysMoved = roots.map((entry) => entry.id)
  const rootIds = new Set(keysMoved)
  const first = roots[0]!
  const origin = findTarget({ groupId: parentOf(first), beforeId: first.id })
  const initial =
    origin >= 0
      ? origin
      : targets.reduce(
          (best, target, i) =>
            Math.abs(target.index - sources[0]!) < Math.abs(targets[best]!.index - sources[0]!)
              ? i
              : best,
          0
        )
  const operation = (
    destination: number,
    current: readonly T[] = flat
  ): GroupedReorderOperation<T, K> => {
    const { index: toIndex, slot } = targets[destination]!
    const latest = new Map(current.map((entry) => [entry.id, entry]))
    const moved = block.map((original) => {
      const entry = latest.get(original.id) ?? original
      if (!rootIds.has(entry.id) || parentOf(entry) === slot.groupId) return entry
      return entry.kind === 'group'
        ? { ...entry, parentGroupId: slot.groupId }
        : { ...entry, groupId: slot.groupId }
    })
    const entries = [
      ...remaining.slice(0, toIndex).map((entry) => latest.get(entry.id) ?? entry),
      ...moved,
      ...remaining.slice(toIndex).map((entry) => latest.get(entry.id) ?? entry),
    ]
    return {
      key: first.id,
      fromIndex: fromIndexes[0]!,
      toIndex,
      keysMoved: [...keysMoved],
      fromIndexes: [...fromIndexes],
      keys: entries.map((entry) => entry.id),
      items: entries,
      entries,
      slot,
    }
  }
  return { initial, sources, targets, findTarget, operation }
}

export function groupedDropSlots<K extends GroupKey, T extends GroupedEntry<K>>(
  entries: readonly (T & GroupedEntry<K>)[],
  picked: readonly NoInfer<K>[] | ReadonlySet<NoInfer<K>>,
  maxDepth: 1 | 2 = 2
): GroupDropSlot<K>[] {
  return prepareGroupedMove<K, T>(entries, picked, maxDepth)?.targets.map(({ slot }) => slot) ?? []
}

export function applyGroupedMove<K extends GroupKey, T extends GroupedEntry<K>>(
  entries: readonly (T & GroupedEntry<K>)[],
  picked: readonly NoInfer<K>[] | ReadonlySet<NoInfer<K>>,
  slot: GroupDropSlot<NoInfer<K>>,
  maxDepth: 1 | 2 = 2
): GroupedReorderOperation<T, K> | undefined {
  const move = prepareGroupedMove<K, T>(entries, picked, maxDepth)
  const index = move?.findTarget(slot) ?? -1
  return index < 0 ? undefined : move!.operation(index)
}

export type PickPlaceSlotMeta<K extends GroupKey> = {
  groups: readonly K[]
  level: number
  badge: string
  opens: boolean
  closes: number
}

export function computeGroupedPlaces<K extends GroupKey, T extends GroupedEntry<K>>(
  entries: readonly T[],
  slotLetters: readonly [string, string, string] = ['P', 'G', 'S']
): Map<K, PickPlaceSlotMeta<K>> {
  const parents = new Map<K, K | null>()
  for (const entry of entries)
    if (entry.kind === 'group') parents.set(entry.id, entry.parentGroupId)
  const chain = (container: K | null, seen = new Set<K>()): K[] => {
    if (container === null || seen.has(container)) return []
    seen.add(container)
    return [...chain(parents.get(container) ?? null, seen), container]
  }
  const counts = new Map<K | null, number>()
  const places = new Map<K, PickPlaceSlotMeta<K>>()
  entries.forEach((entry, index) => {
    const container = parentOf(entry)
    const outer = chain(container)
    const groups = entry.kind === 'group' ? [...outer, entry.id] : outer
    const slot = (counts.get(container) ?? 0) + 1
    counts.set(container, slot)
    const next = entries[index + 1]
    const following = next ? chain(parentOf(next)) : []
    let shared = 0
    while (shared < groups.length && groups[shared] === following[shared]) shared += 1
    places.set(entry.id, {
      groups,
      level: outer.length,
      badge: `${slotLetters[Math.min(outer.length, slotLetters.length - 1)]}${slot}`,
      opens: entry.kind === 'group',
      closes: groups.length - shared,
    })
  })
  return places
}

export function pruneEmptySubgroups<K extends GroupKey, T extends GroupedEntry<K>>(
  before: readonly GroupedEntry<K>[],
  after: readonly T[]
): T[] {
  const tally = (entries: readonly GroupedEntry<K>[]) => {
    const counts = new Map<K, number>()
    for (const entry of entries)
      if (entry.kind === 'item' && entry.groupId !== null)
        counts.set(entry.groupId, (counts.get(entry.groupId) ?? 0) + 1)
    return counts
  }
  const filled = tally(before)
  const remaining = tally(after)
  const subgroups = new Set(
    before.flatMap((entry) =>
      entry.kind === 'group' && entry.parentGroupId !== null ? [entry.id] : []
    )
  )
  return after.filter(
    (entry) =>
      !(
        entry.kind === 'group' &&
        (subgroups.has(entry.id) || entry.parentGroupId !== null) &&
        (filled.get(entry.id) ?? 0) > 0 &&
        (remaining.get(entry.id) ?? 0) === 0
      )
  )
}
