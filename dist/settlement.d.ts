interface Settlement {
    result: unknown;
    isActive: () => boolean;
    setStatus: (status: 'idle') => void;
    restoreFocus: () => void;
    finishPreview: () => void;
    scheduleClear: (finish: () => void) => void;
    onReject: (cause: unknown) => void;
}
export declare function settlePlacement(hooks: Settlement): void;
export {};
