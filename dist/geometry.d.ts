import type { Slot } from './model.js';
export type Registry<K> = Map<K, Set<HTMLElement>>;
/** Drops elements that left the document. Returns the ones removed. */
export declare function pruneRegistry<K>(registry: Registry<K>): HTMLElement[];
/** Connected elements of a key, in document order. */
export declare function connectedElements<K>(registry: Registry<K>, key: K): HTMLElement[];
export declare function unionRect(elements: readonly HTMLElement[]): {
    left: number;
    top: number;
    width: number;
    height: number;
};
/**
 * One-dimensional slots in content coordinates. The public model retains its
 * top/height names; horizontally those mean left/width. Subtract preview offsets
 * so transforms never need clearing to measure.
 */
export declare function renderedTranslate(el: HTMLElement, horizontal: boolean, fallback: number): number;
export declare function measureSlots<K>(keys: readonly K[], registry: Registry<K>, offsets: ReadonlyMap<K, number>, container: HTMLElement | null, horizontal?: boolean): Slot[];
export declare function toViewport(value: number, container: HTMLElement | null, horizontal?: boolean): number;
export declare function toContent(value: number, container: HTMLElement | null, horizontal?: boolean): number;
export declare function scrollOffset(container: HTMLElement | null, horizontal?: boolean): number;
export declare function scrollBy(container: HTMLElement | null, delta: number, horizontal?: boolean): void;
