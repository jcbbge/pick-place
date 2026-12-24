export interface Slot {
    top: number;
    height: number;
}
/** Each duplicated key once, in order of its first repeat. */
export declare function validateKeys<K>(keys: readonly K[]): K[];
export type PickedIndexes = number | readonly number[] | ReadonlySet<number>;
export declare function applyMove<K>(items: readonly K[], from: PickedIndexes, to: number): K[];
/** Source height plus the gap that separates it from its neighbour. */
export declare function pickedExtent(slots: readonly Slot[], source: PickedIndexes): number;
/** Where the picked item would land if it were dropped with its centre at `ghostCenter`. */
export declare function computeDestination(slots: readonly Slot[], source: PickedIndexes, ghostCenter: number): number;
/** The translateY a non-picked item takes while the source is previewed at `dest`. */
export declare function displacementFor(index: number, source: number, dest: number, extent: number): number;
export declare function displacementFor(index: number, source: PickedIndexes, dest: number, slots: readonly Slot[]): number;
/** The translateY that carries the source from its own slot to the slot at `dest`. */
export declare function sourceDisplacement(slots: readonly Slot[], source: PickedIndexes, dest: number): number;
export declare function createMoveGeometry(slots: readonly Slot[], source: PickedIndexes): {
    displacement: (i: number, dest: number) => number;
    sourceOffset: (dest: number, index?: number) => number;
};
