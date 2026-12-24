// DOM measurement helpers. Nothing here touches window or document at module scope.
/** Drops elements that left the document. Returns the ones removed. */
export function pruneRegistry(registry) {
    const removed = [];
    for (const [key, elements] of registry) {
        for (const el of elements) {
            if (!el.isConnected) {
                elements.delete(el);
                removed.push(el);
            }
        }
        if (elements.size === 0)
            registry.delete(key);
    }
    return removed;
}
/** Connected elements of a key, in document order. */
export function connectedElements(registry, key) {
    const elements = [...(registry.get(key) ?? [])].filter((el) => el.isConnected);
    return elements.sort((a, b) => a === b ? 0 : a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1);
}
export function unionRect(elements) {
    let left = Infinity;
    let top = Infinity;
    let right = -Infinity;
    let bottom = -Infinity;
    for (const el of elements) {
        const rect = el.getBoundingClientRect();
        left = Math.min(left, rect.left);
        top = Math.min(top, rect.top);
        right = Math.max(right, rect.right);
        bottom = Math.max(bottom, rect.bottom);
    }
    if (!Number.isFinite(left))
        return { left: 0, top: 0, width: 0, height: 0 };
    return { left, top, width: right - left, height: bottom - top };
}
/** The content-space origin on the selected axis. */
function origin(container, horizontal) {
    if (!container)
        return -(horizontal ? window.scrollX : window.scrollY);
    const rect = container.getBoundingClientRect();
    return (horizontal ? rect.left : rect.top) - scrollOffset(container, horizontal);
}
/**
 * One-dimensional slots in content coordinates. The public model retains its
 * top/height names; horizontally those mean left/width. Subtract preview offsets
 * so transforms never need clearing to measure.
 */
export function renderedTranslate(el, horizontal, fallback) {
    if (typeof getComputedStyle !== 'function')
        return fallback;
    const transform = getComputedStyle(el).transform;
    if (!transform || transform === 'none')
        return 0;
    if (transform.startsWith('matrix3d(')) {
        const parts = transform.slice(9, -1).split(',');
        const value = Number.parseFloat(parts[horizontal ? 12 : 13] ?? '');
        return Number.isFinite(value) ? value : fallback;
    }
    if (transform.startsWith('matrix(')) {
        const parts = transform.slice(7, -1).split(',');
        const value = Number.parseFloat(parts[horizontal ? 4 : 5] ?? '');
        return Number.isFinite(value) ? value : fallback;
    }
    return fallback;
}
export function measureSlots(keys, registry, offsets, container, horizontal = false) {
    pruneRegistry(registry);
    const base = origin(container, horizontal);
    const slots = [];
    let previousBottom = 0;
    for (const key of keys) {
        const elements = connectedElements(registry, key);
        if (elements.length === 0) {
            slots.push({ top: previousBottom, height: 0 });
            continue;
        }
        const managed = offsets.has(key);
        const fallback = offsets.get(key) ?? 0;
        let start = Infinity;
        let end = -Infinity;
        for (const el of elements) {
            const rect = el.getBoundingClientRect();
            const shift = managed && el.getAttribute('data-pick-place') !== 'source'
                ? renderedTranslate(el, horizontal, fallback)
                : 0;
            const edge = (horizontal ? rect.left : rect.top) - shift - base;
            const size = horizontal ? rect.width : rect.height;
            start = Math.min(start, edge);
            end = Math.max(end, edge + size);
        }
        const top = Number.isFinite(start) ? start : previousBottom;
        const height = Number.isFinite(start) ? Math.max(0, end - start) : 0;
        slots.push({ top, height });
        previousBottom = top + height;
    }
    return slots;
}
export function toViewport(value, container, horizontal = false) {
    return value + origin(container, horizontal);
}
export function toContent(value, container, horizontal = false) {
    return value - origin(container, horizontal);
}
export function scrollOffset(container, horizontal = false) {
    if (!container)
        return horizontal ? window.scrollX : window.scrollY;
    return horizontal ? container.scrollLeft : container.scrollTop;
}
export function scrollBy(container, delta, horizontal = false) {
    if (container) {
        if (horizontal)
            container.scrollLeft += delta;
        else
            container.scrollTop += delta;
    }
    else if (horizontal)
        window.scrollTo({ left: window.scrollX + delta, behavior: 'instant' });
    else
        window.scrollTo({ top: window.scrollY + delta, behavior: 'instant' });
}
