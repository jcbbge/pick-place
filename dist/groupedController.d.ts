import type { GroupDropSlot, GroupedEntry, GroupedReorderOperation, GroupKey } from './groups.js';
import type { PickPlace, PickPlaceOptions } from './types.js';
export interface GroupedPickPlaceOptions<T extends GroupedEntry<K>, K extends GroupKey> extends Omit<PickPlaceOptions<T, K>, 'items' | 'getKey' | 'onReorder'> {
    entries: () => readonly T[];
    maxDepth?: 1 | 2;
    onReorder: (op: GroupedReorderOperation<T, K>) => void | Promise<unknown>;
}
export interface GroupedPickPlace<T extends GroupedEntry<K>, K extends GroupKey> extends PickPlace<T, K, GroupedReorderOperation<T, K>> {
    ordered: () => readonly T[];
    previewEntries: () => readonly T[];
    dropSlots: () => readonly GroupDropSlot<K>[];
    destinationSlot: () => GroupDropSlot<K> | undefined;
    destinationLabel: () => string | undefined;
    setDropSlot: (slot: GroupDropSlot<K>) => boolean;
}
export declare function createGroupedPickPlace<T extends GroupedEntry<K>, K extends GroupKey = T['id']>(options: GroupedPickPlaceOptions<T, K>): GroupedPickPlace<T, K>;
