import { applyMove } from './model.js';
export const INTERACTIVE = 'a,button,input,select,textarea,label,summary,[contenteditable],[tabindex]';
export const sameSequence = (a, b) => a.length === b.length && a.every((key, index) => key === b[index]);
export const isThenable = (value) => typeof value === 'object' &&
    value !== null &&
    typeof value.then === 'function';
export function nearestTargetIndex(targets, projected, current) {
    let next = current;
    for (let i = 0; i < targets.length; i++) {
        if (Math.abs(targets[i].index - projected) < Math.abs(targets[next].index - projected)) {
            next = i;
        }
    }
    return next;
}
export function nearestTargetStart(targets, startOf, position, current, forward = true) {
    let next = current;
    let best = Math.abs(startOf(targets[current].index) - position);
    for (let i = 0; i < targets.length; i++) {
        const candidate = forward ? i : targets.length - 1 - i;
        const distance = Math.abs(startOf(targets[candidate].index) - position);
        if (distance < best) {
            best = distance;
            next = candidate;
        }
    }
    return next;
}
export function resolveNextDestination(plan, previous, atOrigin, anchor) {
    const retained = previous.slot === undefined ? -1 : (plan.findTarget?.(previous.slot) ?? -1);
    if (atOrigin)
        return plan.initial;
    if (retained >= 0)
        return retained;
    const index = anchor - plan.sources.filter((i) => i < anchor).length;
    return nearestTargetIndex(plan.targets, index, 0);
}
export function bindItemElement(registry, listeners, key, el, onClick) {
    if (!registry.has(key))
        registry.set(key, new Set());
    registry.get(key).add(el);
    const previous = listeners.get(el);
    if (previous)
        el.removeEventListener('click', previous);
    listeners.set(el, onClick);
    el.addEventListener('click', onClick);
}
export function isInteractiveTarget(item, target) {
    const hit = target?.closest?.(INTERACTIVE);
    return Boolean(hit && hit !== item && item.contains(hit));
}
export function resolveItemLabel(items, getKey, getLabel, key) {
    const item = items.find((candidate) => getKey(candidate) === key);
    return item !== undefined && getLabel ? getLabel(item) : String(key);
}
export function toggleSelectionAnchor(keys, picked, sources, key, targetIndex, atOrigin) {
    const next = new Set(picked);
    if (!next.delete(key))
        next.add(key);
    if (!next.size)
        return undefined;
    const anchor = atOrigin
        ? -1
        : (keys.map((_, i) => i).filter((i) => !sources.has(i))[targetIndex] ?? keys.length);
    return { nextPicked: keys.filter((candidate) => next.has(candidate)), anchor };
}
export function clearListeners(listeners, removed) {
    if (removed) {
        for (const el of removed) {
            const listener = listeners.get(el);
            if (listener)
                el.removeEventListener('click', listener);
            listeners.delete(el);
        }
        return;
    }
    for (const [el, listener] of listeners)
        el.removeEventListener('click', listener);
    listeners.clear();
}
export function observeElements(container, registry, onResize) {
    if (typeof ResizeObserver === 'undefined')
        return undefined;
    const observer = new ResizeObserver(onResize);
    if (container)
        observer.observe(container);
    for (const elements of registry.values())
        for (const el of elements)
            observer.observe(el);
    return observer;
}
export function createFlatTrack(options) {
    const { getKey } = options;
    return {
        sameOrder: (a, b) => sameSequence(a.map(getKey), b.map(getKey)),
        prepare: (items, picked) => {
            const keys = items.map(getKey);
            const selected = new Set(picked);
            const sources = keys.flatMap((key, i) => (selected.has(key) ? [i] : []));
            const source = sources.length === 1 ? sources[0] : sources;
            return {
                sources,
                initial: sources[0],
                targets: Array.from({ length: items.length - sources.length + 1 }, (_, index) => ({
                    index,
                })),
                operation: (toIndex, current) => ({
                    key: keys[sources[0]],
                    fromIndex: sources[0],
                    toIndex,
                    keysMoved: sources.map((i) => keys[i]),
                    fromIndexes: [...sources],
                    keys: applyMove(keys, source, toIndex),
                    items: applyMove(current, source, toIndex),
                }),
            };
        },
    };
}
