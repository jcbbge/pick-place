import type { ReorderOperation } from './types.js';
export type GroupKey = string | number;
export type GroupedEntry<K extends GroupKey = GroupKey> = {
    readonly kind: 'item';
    readonly id: K;
    readonly groupId: K | null;
} | {
    readonly kind: 'group';
    readonly id: K;
    readonly parentGroupId: K | null;
};
export interface GroupDropSlot<K extends GroupKey> {
    readonly groupId: K | null;
    readonly beforeId: K | null;
}
export interface GroupedReorderOperation<T, K extends GroupKey> extends ReorderOperation<T, K> {
    entries: T[];
    slot: GroupDropSlot<K>;
}
export declare function flattenGroupedEntries<T extends GroupedEntry>(entries: readonly T[]): T[];
export declare function sameGroupedOrder(a: readonly GroupedEntry[], b: readonly GroupedEntry[]): boolean;
export declare const sameDropSlot: <K extends GroupKey>(a: GroupDropSlot<K>, b: GroupDropSlot<K>) => boolean;
export declare function prepareGroupedMove<K extends GroupKey, T extends GroupedEntry<K>>(entries: readonly T[], picked: readonly K[] | ReadonlySet<K>, maxDepth?: 1 | 2): {
    initial: number;
    sources: number[];
    targets: {
        index: number;
        slot: GroupDropSlot<K>;
    }[];
    findTarget: (slot: GroupDropSlot<K>) => number;
    operation: (destination: number, current?: readonly T[]) => GroupedReorderOperation<T, K>;
} | undefined;
export declare function groupedDropSlots<K extends GroupKey, T extends GroupedEntry<K>>(entries: readonly (T & GroupedEntry<K>)[], picked: readonly NoInfer<K>[] | ReadonlySet<NoInfer<K>>, maxDepth?: 1 | 2): GroupDropSlot<K>[];
export declare function applyGroupedMove<K extends GroupKey, T extends GroupedEntry<K>>(entries: readonly (T & GroupedEntry<K>)[], picked: readonly NoInfer<K>[] | ReadonlySet<NoInfer<K>>, slot: GroupDropSlot<NoInfer<K>>, maxDepth?: 1 | 2): GroupedReorderOperation<T, K> | undefined;
export type PickPlaceSlotMeta<K extends GroupKey> = {
    groups: readonly K[];
    level: number;
    badge: string;
    opens: boolean;
    closes: number;
};
export declare function computeGroupedPlaces<K extends GroupKey, T extends GroupedEntry<K>>(entries: readonly T[], slotLetters?: readonly [string, string, string]): Map<K, PickPlaceSlotMeta<K>>;
export declare function pruneEmptySubgroups<K extends GroupKey, T extends GroupedEntry<K>>(before: readonly GroupedEntry<K>[], after: readonly T[]): T[];
