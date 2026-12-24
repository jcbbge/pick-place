import type { PickPlaceHandleProps, PickPlaceStatus } from './types.js';
interface HandleHost<K> {
    keys: () => K[];
    status: () => PickPlaceStatus;
    selected: (key: K) => boolean;
    pressed: (key: K) => boolean;
    handles: Map<K, HTMLElement>;
    horizontal: boolean;
    pick: (key: K) => boolean;
    togglePick: (key: K) => boolean;
    place: () => void;
    cancel: () => void;
    chooseRow: (key: K) => void;
    focus: (key: K) => void;
    reveal: (key: K) => void;
    moveDestination: (delta: number) => void;
}
export declare function createHandles<K>(host: HandleHost<K>): (key: K) => PickPlaceHandleProps;
export {};
