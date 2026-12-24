import { type GroupedEntry, type GroupKey } from './groups.js';
type Save = () => void | Promise<unknown>;
export declare function createPlacedOrder<T, K extends GroupKey = string>(rows: () => readonly T[], keyOf: (row: T) => K): {
    ordered: () => readonly T[];
    place: (order: readonly K[], save?: Save) => void;
    clear: () => void;
    saving: () => boolean;
    error: import("solid-js").SourceAccessor<{
        cause: unknown;
    } | undefined>;
    clearError: () => undefined;
};
export declare function createGroupedPlacedOrder<T extends GroupedEntry<K>, K extends GroupKey = T['id']>(entries: () => readonly T[]): {
    ordered: () => readonly T[];
    place: (order: readonly T[], save?: Save) => void;
    clear: () => void;
    saving: () => boolean;
    error: import("solid-js").SourceAccessor<{
        cause: unknown;
    } | undefined>;
    clearError: () => undefined;
};
export {};
