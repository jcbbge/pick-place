import { createMemo } from 'solid-js'
import { createPickPlaceController } from './controller.js'
import { flattenGroupedEntries, prepareGroupedMove, sameGroupedOrder } from './groups.js'
import type { GroupDropSlot, GroupedEntry, GroupedReorderOperation, GroupKey } from './groups.js'
import type { PickPlace, PickPlaceOptions } from './types.js'

export interface GroupedPickPlaceOptions<
  T extends GroupedEntry<K>,
  K extends GroupKey,
> extends Omit<PickPlaceOptions<T, K>, 'items' | 'getKey' | 'onReorder'> {
  entries: () => readonly T[]
  maxDepth?: 1 | 2
  onReorder: (op: GroupedReorderOperation<T, K>) => void | Promise<unknown>
}

export interface GroupedPickPlace<T extends GroupedEntry<K>, K extends GroupKey> extends PickPlace<
  T,
  K,
  GroupedReorderOperation<T, K>
> {
  ordered: () => readonly T[]
  previewEntries: () => readonly T[]
  dropSlots: () => readonly GroupDropSlot<K>[]
  destinationSlot: () => GroupDropSlot<K> | undefined
  destinationLabel: () => string | undefined
  setDropSlot: (slot: GroupDropSlot<K>) => boolean
}

export function createGroupedPickPlace<T extends GroupedEntry<K>, K extends GroupKey = T['id']>(
  options: GroupedPickPlaceOptions<T, K>
): GroupedPickPlace<T, K> {
  const ordered = createMemo(() => flattenGroupedEntries(options.entries()))
  const pp = createPickPlaceController<T, K, GroupedReorderOperation<T, K>>(
    {
      ...options,
      items: ordered,
      getKey: (entry) => entry.id,
    },
    {
      prepare: (entries, picked) => prepareGroupedMove<K, T>(entries, picked, options.maxDepth)!,
      sameOrder: sameGroupedOrder,
      depth: (entries, id) => {
        const group = entries.find((entry) => entry.id === id)
        return group?.kind === 'group' && group.parentGroupId !== null ? 2 : 1
      },
      chooseRow: (entry, targets, rank, forward) => {
        if (entry.kind === 'group') {
          const inside = targets.findIndex(({ slot }) => slot?.groupId === entry.id)
          if (inside >= 0) return inside
        }
        // Approach the clicked row from the same side as a flat move. When
        // nesting is forbidden, pass the entire group to reach a legal slot.
        if (forward) return targets.findIndex(({ index }) => index > rank)
        for (let i = targets.length - 1; i >= 0; i--) {
          if (targets[i]!.index <= rank) return i
        }
        return -1
      },
    }
  )
  return { ...pp, ordered, previewEntries: pp.previewItems }
}
