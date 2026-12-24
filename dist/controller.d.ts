import type { GroupDropSlot } from './groups.js';
import { type Key, type Track } from './flatTrack.js';
import type { PickPlace, PickPlaceError, PickPlaceOptions, PickPlaceStatus, ReorderOperation } from './types.js';
export declare function createPickPlace<T, K extends Key>(options: PickPlaceOptions<T, K>): PickPlace<T, K>;
export declare function createPickPlaceController<T, K extends Key, Op extends ReorderOperation<T, K>>(options: Omit<PickPlaceOptions<T, K>, 'onReorder'> & {
    onReorder: (op: Op) => void | Promise<unknown>;
}, track: Track<T, K, Op>): {
    status: import("solid-js").SourceAccessor<PickPlaceStatus>;
    pickedKey: () => K | undefined;
    pickedKeys: () => readonly K[];
    destination: () => number | undefined;
    destinationCount: () => number;
    dropSlots: () => GroupDropSlot<K>[];
    destinationSlot: () => GroupDropSlot<K> | undefined;
    destinationLabel: () => string | undefined;
    previewKeys: import("solid-js").SourceAccessor<K[]>;
    previewItems: import("solid-js").SourceAccessor<readonly T[]>;
    error: import("solid-js").SourceAccessor<PickPlaceError<T, K, Op> | undefined>;
    pick: (key: K) => boolean;
    togglePick: (key: K) => boolean;
    place: () => void;
    cancel: () => void;
    setDestination: (index: number) => void;
    setDropSlot: (slot: GroupDropSlot<K>) => boolean;
    moveDestination: (delta: number) => void;
    clearError: () => undefined;
    item: (key: K) => (el: HTMLElement) => void;
    handle: (key: K) => import("./types.js").PickPlaceHandleProps;
};
