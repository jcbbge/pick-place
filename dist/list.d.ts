import type { Accessor } from 'solid-js';
import type { JSX } from '@solidjs/web';
import type { GroupedPickPlace } from './groupedController.js';
import type { GroupedEntry, GroupedReorderOperation, GroupKey } from './groups.js';
import type { PickPlace, PickPlaceMessages, ReorderOperation } from './types.js';
export interface PickPlaceListLabels {
    move: string;
    place: string;
    cancel: string;
    dismiss: string;
    controls: string;
    position: (position: number, total: number) => string;
    selected: (count: number) => string;
    saveFailed: string;
    duplicateKeys: string;
}
export declare const defaultListLabels: PickPlaceListLabels;
export interface PickPlaceListProps<T, K extends string | number> {
    items: readonly T[];
    getKey: (item: T) => K;
    onReorder: (op: ReorderOperation<T, K>) => void | Promise<unknown>;
    children: (item: Accessor<T>, index: Accessor<number>) => JSX.Element;
    getLabel?: (item: T) => string;
    scrollContainer?: () => HTMLElement | null | undefined;
    orientation?: 'vertical' | 'horizontal';
    viewportBounds?: () => {
        start: number;
        end: number;
    };
    messages?: Partial<PickPlaceMessages>;
    disabled?: boolean;
    labels?: Partial<PickPlaceListLabels>;
    class?: string;
    controllerRef?: (controller: PickPlace<T, K>) => void;
}
export declare function PickPlaceList<T, K extends string | number>(props: PickPlaceListProps<T, K>): JSX.Element;
export interface GroupedPickPlaceListProps<T extends GroupedEntry<K>, K extends GroupKey> extends Omit<PickPlaceListProps<T, K>, 'items' | 'getKey' | 'onReorder' | 'controllerRef'> {
    entries: readonly T[];
    maxDepth?: 1 | 2;
    onReorder: (op: GroupedReorderOperation<T, K>) => void | Promise<unknown>;
    controllerRef?: (controller: GroupedPickPlace<T, K>) => void;
}
export declare function GroupedPickPlaceList<T extends GroupedEntry<K>, K extends GroupKey = T['id']>(props: GroupedPickPlaceListProps<T, K>): JSX.Element;
