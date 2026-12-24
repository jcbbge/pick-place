import { hitsGrip, syncGhost } from './ghost.js';
import { clampStart, containGestures, visibleBounds } from './containment.js';
import { observeElements } from './flatTrack.js';
import { scrollBy, unionRect } from './geometry.js';
const active = new WeakMap();
export function bindViewport(h) {
    const { container, onScroll, onResize, horizontal } = h;
    const target = container ?? window;
    const port = container ?? document.documentElement;
    active.get(document)?.();
    active.set(document, h.interrupt);
    const items = [...h.registry.values()].flatMap((rows) => [...rows]);
    let common = items[0]?.parentElement;
    while (common && items.some((el) => !common.contains(el)))
        common = common.parentElement;
    const gestures = container ?? common;
    const reset = gestures ? containGestures(gestures, h) : undefined;
    const dimensions = observeElements(container, h.registry, onResize);
    const managed = new Set(items);
    const anchor = () => {
        const frame = gestures?.getBoundingClientRect();
        return frame && [frame.left, frame.top, frame.width, frame.height];
    };
    let previous = anchor();
    const layout = typeof MutationObserver === 'undefined'
        ? undefined
        : new MutationObserver((changes) => {
            const ghost = h.ghost();
            if (!ghost)
                return;
            const relevant = changes.some((change) => {
                if (ghost.contains(change.target))
                    return false;
                if (change.type === 'attributes' &&
                    change.attributeName === 'style' &&
                    managed.has(change.target))
                    return false;
                return !change.target.closest?.('[data-pick-place-status]');
            });
            if (!relevant)
                return;
            const next = anchor();
            const moved = !next || next.some((n, i) => n !== previous?.[i]);
            previous = next;
            if (moved || changes.some((change) => gestures?.contains(change.target)))
                onResize();
        });
    layout?.observe(document.documentElement, {
        childList: true,
        subtree: true,
        attributes: true,
        attributeFilter: ['class', 'style', 'hidden'],
    });
    for (let node = gestures?.parentElement; node; node = node.parentElement)
        dimensions?.observe(node);
    const ancestor = (event) => {
        if (event.target === container || !container)
            return;
        if (event.target === document ||
            (event.target instanceof Element && event.target.contains(port)))
            onResize();
    };
    const click = (event) => {
        const ghost = h.ghost();
        if (!ghost || !hitsGrip(ghost, event))
            return;
        const hit = event.target;
        if (hit?.closest('input,textarea,select,a,[contenteditable],button:not([data-pick-place-handle])'))
            return;
        event.preventDefault();
        event.stopPropagation();
        h.place();
    };
    target.addEventListener('click', click, true);
    target.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('scroll', ancestor, true);
    window.addEventListener('resize', onResize);
    window.visualViewport?.addEventListener('resize', onResize);
    window.visualViewport?.addEventListener('scroll', onResize);
    return () => {
        if (active.get(document) === h.interrupt)
            active.delete(document);
        dimensions?.disconnect();
        layout?.disconnect();
        reset?.();
        target.removeEventListener('click', click, true);
        target.removeEventListener('scroll', onScroll);
        window.removeEventListener('scroll', ancestor, true);
        window.removeEventListener('resize', onResize);
        window.visualViewport?.removeEventListener('resize', onResize);
        window.visualViewport?.removeEventListener('scroll', onResize);
    };
}
export function positionPreview(ghost, rows, horizontal, container, start, limit, reveal, resize) {
    const bounds = visibleBounds(container, horizontal, limit);
    const span = bounds.end - bounds.start;
    if (!rows.length || span <= 0)
        return false;
    if (resize)
        syncGhost(ghost);
    const row = unionRect(rows);
    const cross = visibleBounds(container, !horizontal);
    const crossStart = horizontal ? row.top : row.left;
    const crossSize = horizontal ? row.height : row.width;
    if (cross.end <= cross.start ||
        (crossSize && (crossStart >= cross.end || crossStart + crossSize <= cross.start)))
        return false;
    const position = horizontal ? 'left' : 'top';
    const leading = Math.max(0, cross.start - crossStart);
    const trailing = Math.max(0, crossStart + crossSize - cross.end);
    ghost.style.clipPath =
        !leading && !trailing
            ? ''
            : horizontal
                ? 'inset(' + leading + 'px 0 ' + trailing + 'px 0)'
                : 'inset(0 ' + trailing + 'px 0 ' + leading + 'px)';
    ghost.style[horizontal ? 'top' : 'left'] = crossStart + 'px';
    ghost.style[horizontal ? 'maxWidth' : 'maxHeight'] = span + 'px';
    const box = ghost.getBoundingClientRect();
    const size = horizontal ? box.width : box.height;
    const visible = clampStart(start, size, bounds);
    if (reveal && Math.abs(start - visible) > 0.5)
        scrollBy(container, start - visible, horizontal);
    ghost.style[position] = visible + 'px';
    return true;
}
