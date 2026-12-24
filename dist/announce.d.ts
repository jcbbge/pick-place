import type { GroupDropSlot } from './groups.js';
import { type Key, type Target } from './flatTrack.js';
import type { MessageContext, PickPlaceMessages, PickPlaceOptions } from './types.js';
export declare const defaultMessages: PickPlaceMessages;
/** One polite live region per controller, created on first use. */
export declare function createAnnouncer<T, K extends Key>(options: Pick<PickPlaceOptions<T, K>, 'items' | 'messages' | 'getKey' | 'getLabel'>): {
    groupLabel: (slot: GroupDropSlot<K> | undefined) => string | undefined;
    context: (picked: readonly K[], targets: readonly Target<K>[], index: number) => MessageContext;
    say(kind: keyof PickPlaceMessages, context: MessageContext, debounced?: boolean): void;
    dispose(): void;
};
