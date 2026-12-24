import type { GroupDropSlot } from './groups.js';
import type { PickPlaceOptions, ReorderOperation } from './types.js';
export type Key = string | number;
export interface Target<K extends Key> {
    index: number;
    slot?: GroupDropSlot<K>;
}
export interface MovePlan<T, K extends Key, Op> {
    sources: readonly number[];
    targets: readonly Target<K>[];
    initial: number;
    findTarget?: (slot: GroupDropSlot<K>) => number;
    operation: (destination: number, current: readonly T[]) => Op;
}
export interface Track<T, K extends Key, Op> {
    prepare: (items: readonly T[], selected: readonly K[]) => MovePlan<T, K, Op>;
    sameOrder: (a: readonly T[], b: readonly T[]) => boolean;
    depth?: (items: readonly T[], id: K) => 1 | 2;
    chooseRow?: (item: T, targets: readonly Target<K>[], rank: number, forward: boolean) => number;
}
export declare const INTERACTIVE = "a,button,input,select,textarea,label,summary,[contenteditable],[tabindex]";
export declare const sameSequence: <K>(a: readonly K[], b: readonly K[]) => boolean;
export declare const isThenable: (value: unknown) => value is PromiseLike<unknown>;
export declare function nearestTargetIndex<K extends Key>(targets: readonly Target<K>[], projected: number, current: number): number;
export declare function nearestTargetStart<K extends Key>(targets: readonly Target<K>[], startOf: (index: number) => number, position: number, current: number, forward?: boolean): number;
export declare function resolveNextDestination<T, K extends Key, Op>(plan: MovePlan<T, K, Op>, previous: Target<K>, atOrigin: boolean, anchor: number): number;
export declare function bindItemElement<K extends Key>(registry: Map<K, Set<HTMLElement>>, listeners: Map<HTMLElement, (e: MouseEvent) => void>, key: K, el: HTMLElement, onClick: (event: MouseEvent) => void): void;
export declare function isInteractiveTarget(item: HTMLElement, target: EventTarget | null): boolean;
export declare function resolveItemLabel<T, K extends Key>(items: readonly T[], getKey: (item: T) => K, getLabel: ((item: T) => string) | undefined, key: K): string;
export declare function toggleSelectionAnchor<K extends Key>(keys: readonly K[], picked: readonly K[], sources: ReadonlySet<number>, key: K, targetIndex: number, atOrigin: boolean): {
    nextPicked: K[];
    anchor: number;
} | undefined;
export declare function clearListeners(listeners: Map<HTMLElement, (e: MouseEvent) => void>, removed?: Iterable<HTMLElement>): void;
export declare function observeElements(container: HTMLElement | null, registry: Map<unknown, Set<HTMLElement>>, onResize: () => void): ResizeObserver | undefined;
export declare function createFlatTrack<T, K extends Key>(options: PickPlaceOptions<T, K>): Track<T, K, ReorderOperation<T, K>>;
