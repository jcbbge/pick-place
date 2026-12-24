export type Bounds = {
    start: number;
    end: number;
};
export declare function normalizeScroller(element: HTMLElement | null | undefined): HTMLElement | null;
export declare function visibleBounds(container: HTMLElement | null, horizontal: boolean, limit?: Bounds): {
    start: number;
    end: number;
};
export declare function clampStart(position: number, size: number, bounds: Bounds): number;
export declare function revealRows(rows: HTMLElement[], container: HTMLElement | null, horizontal: boolean, limit?: Bounds): void;
export declare function containGestures(container: HTMLElement, options: {
    horizontal: boolean;
    move: (step: number) => void;
    track: () => Bounds | undefined;
    container: HTMLElement | null;
    onGesture: () => void;
    bounds?: () => Bounds;
}): () => void;
