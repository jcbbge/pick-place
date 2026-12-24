import { type Registry } from './geometry.js';
import { type Key, type Target } from './flatTrack.js';
import type { Bounds } from './containment.js';
interface Layout<K extends Key> {
    horizontal: boolean;
    registry: Registry<K>;
    offsets: ReadonlyMap<K, number>;
    keys: () => readonly K[];
    sources: () => readonly number[];
    targets: () => readonly Target<K>[];
    destination: () => number;
    container: () => HTMLElement | null;
    rows: () => HTMLElement[];
    ghost: () => HTMLElement | null;
    bounds?: () => Bounds;
    prune: () => void;
    repaint: () => void;
    moved: (index: number) => void;
    interrupt: () => void;
}
export declare function createLayout<K extends Key>(host: Layout<K>): {
    prepare(): void;
    onGesture(): void;
    align: (reveal: boolean, resize?: boolean) => boolean;
    resize: () => void;
    scroll: () => void;
    track: () => Bounds | undefined;
    acknowledge: () => void;
    displacement: (index: number) => number;
    sourceOffset: (index: number) => number;
};
export {};
