import { type Registry } from './geometry.js';
export declare function createPreview<K>(horizontal?: boolean): {
    offsets: Map<K, number>;
    apply(keys: readonly K[], registry: Registry<K>, sources: ReadonlySet<number>, displacement: (index: number) => number, groupId?: K | null, snap?: boolean): void;
    freeze: () => void;
    showPlaced(elements: HTMLElement[], key: K, offset: number): void;
    clear(): void;
};
