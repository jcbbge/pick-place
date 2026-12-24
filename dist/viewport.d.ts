import { type Bounds } from './containment.js';
import { type Registry } from './geometry.js';
type Handlers = {
    container: HTMLElement | null;
    registry: Registry<unknown>;
    horizontal: boolean;
    ghost: () => HTMLElement | null;
    track: () => Bounds | undefined;
    bounds?: () => Bounds;
    onGesture: () => void;
    onScroll: () => void;
    onResize: () => void;
    interrupt: () => void;
    move: (delta: number) => void;
    place: () => void;
};
export declare function bindViewport(h: Handlers): () => void;
export declare function positionPreview(ghost: HTMLElement, rows: HTMLElement[], horizontal: boolean, container: HTMLElement | null, start: number, limit: Bounds | undefined, reveal: boolean, resize: boolean): boolean;
export {};
