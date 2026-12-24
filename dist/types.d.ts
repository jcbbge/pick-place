export type PickPlaceStatus = 'idle' | 'picking' | 'pending';
export interface MessageContext {
    label: string;
    count: number;
    groupLabel?: string;
    /** 1-based. */
    position: number;
    total: number;
}
export interface PickPlaceMessages {
    picked: (ctx: MessageContext) => string;
    destination: (ctx: MessageContext) => string;
    placed: (ctx: MessageContext) => string;
    unchanged: (ctx: MessageContext) => string;
    cancelled: (ctx: MessageContext) => string;
    interrupted: (ctx: MessageContext) => string;
    failed: (ctx: MessageContext) => string;
}
export interface ReorderOperation<T, K> {
    key: K;
    fromIndex: number;
    toIndex: number;
    keysMoved: K[];
    fromIndexes: number[];
    /** The full key sequence after the move. */
    keys: K[];
    /** The full item sequence after the move. */
    items: T[];
}
export type PickPlaceError<T, K, Op = ReorderOperation<T, K>> = {
    kind: 'duplicate-key';
    keys: K[];
} | {
    kind: 'reorder-failed';
    cause: unknown;
    operation: Op;
};
export interface PickPlaceOptions<T, K extends string | number> {
    items: () => readonly T[];
    getKey: (item: T) => K;
    onReorder: (op: ReorderOperation<T, K>) => void | Promise<unknown>;
    scrollContainer?: () => HTMLElement | null | undefined;
    /** Vertical by default; horizontal uses Left/Right and the X scroll axis. */
    orientation?: 'vertical' | 'horizontal';
    /** Visible axis bounds, excluding overlays such as a pinned grid column. */
    viewportBounds?: () => {
        start: number;
        end: number;
    };
    getLabel?: (item: T) => string;
    messages?: Partial<PickPlaceMessages>;
    disabled?: () => boolean;
}
export interface PickPlaceHandleProps {
    onClick: (e: MouseEvent) => void;
    onKeyDown: (e: KeyboardEvent) => void;
    onFocus: (e: FocusEvent) => void;
    /** One roving tab stop per instance: 0 for the remembered handle, -1 for the rest. */
    readonly tabindex: 0 | -1;
    readonly 'aria-pressed': 'true' | 'false';
    readonly 'data-pick-place-handle': '' | 'active';
    ref: (el: HTMLElement) => void;
}
export interface PickPlace<T, K extends string | number, Op = ReorderOperation<T, K>> {
    status: () => PickPlaceStatus;
    pickedKey: () => K | undefined;
    pickedKeys: () => readonly K[];
    destinationCount: () => number;
    /** 0-based destination index while picking. */
    destination: () => number | undefined;
    previewKeys: () => K[];
    error: () => PickPlaceError<T, K, Op> | undefined;
    pick: (key: K) => boolean;
    togglePick: (key: K) => boolean;
    place: () => void;
    cancel: () => void;
    moveDestination: (delta: number) => void;
    setDestination: (index: number) => void;
    clearError: () => void;
    item: (key: K) => (el: HTMLElement) => void;
    handle: (key: K) => PickPlaceHandleProps;
}
