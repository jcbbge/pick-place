import { settleScroll } from './momentum.js';
import { scrollBy, scrollOffset, unionRect } from './geometry.js';
export function normalizeScroller(element) {
    return element && element !== element.ownerDocument.scrollingElement ? element : null;
}
function innerBox(el, horizontal) {
    const rect = el.getBoundingClientRect();
    const start = horizontal ? rect.left + el.clientLeft : rect.top + el.clientTop;
    const size = horizontal ? el.clientWidth || rect.width : el.clientHeight || rect.height;
    return { start, end: start + size };
}
export function visibleBounds(container, horizontal, limit) {
    const viewport = window.visualViewport;
    const offset = horizontal ? viewport?.offsetLeft : viewport?.offsetTop;
    const span = (horizontal ? viewport?.width : viewport?.height) ||
        (horizontal ? window.innerWidth : window.innerHeight);
    let start = Math.max(offset ?? 0, limit?.start ?? 0);
    let end = Math.min((offset ?? 0) + span, limit?.end ?? Infinity);
    for (let node = container; node; node = node.parentElement) {
        if (node !== container) {
            const style = getComputedStyle(node);
            if ((horizontal ? style.overflowX : style.overflowY) === 'visible')
                continue;
        }
        const box = innerBox(node, horizontal);
        if (box.end <= box.start)
            continue;
        start = Math.max(start, box.start);
        end = Math.min(end, box.end);
    }
    return { start, end };
}
export function clampStart(position, size, bounds) {
    return Math.max(bounds.start, Math.min(position, bounds.end - size));
}
export function revealRows(rows, container, horizontal, limit) {
    if (!rows.length)
        return;
    const box = unionRect(rows);
    const bounds = visibleBounds(container, horizontal, limit);
    if (bounds.end <= bounds.start)
        return;
    const start = horizontal ? box.left : box.top;
    const size = horizontal ? box.width : box.height;
    const delta = start - clampStart(start, size, bounds);
    if (Math.abs(delta) > 0.5) {
        const release = container ? holdAnchors(container) : undefined;
        scrollBy(container, delta, horizontal);
        release?.();
    }
}
function temporaryStyle(el, name, value) {
    const previous = el.style.getPropertyValue(name);
    const priority = el.style.getPropertyPriority(name);
    el.style.setProperty(name, value);
    return () => {
        if (el.style.getPropertyValue(name) === value)
            el.style.setProperty(name, previous, priority);
    };
}
const anchors = new WeakMap();
function holdAnchors(container) {
    const held = [];
    const motion = [];
    for (let el = container; el; el = el.parentElement) {
        if (el !== container &&
            el !== document.scrollingElement &&
            !/(auto|scroll|hidden)/.test(getComputedStyle(el).overflowY))
            continue;
        const stop = settleScroll(el, container);
        if (stop)
            motion.push(stop);
        const state = anchors.get(el) ?? {
            restore: temporaryStyle(el, 'overflow-anchor', 'none'),
            count: 0,
        };
        state.count++;
        anchors.set(el, state);
        held.push(el);
    }
    return () => {
        motion.forEach((stop) => stop());
        requestAnimationFrame(() => {
            container.getBoundingClientRect();
            for (const el of held) {
                const state = anchors.get(el);
                if (--state.count === 0) {
                    state.restore();
                    anchors.delete(el);
                }
            }
        });
    };
}
export function containGestures(container, options) {
    const { horizontal, move, track, container: scroller, onGesture } = options;
    const reset = [
        holdAnchors(container),
        temporaryStyle(container, horizontal ? 'overscroll-behavior-x' : 'overscroll-behavior-y', 'contain'),
        temporaryStyle(container, 'scroll-behavior', 'auto'),
    ];
    let sum = 0;
    let last = 0;
    let touch;
    const range = () => horizontal
        ? container.scrollWidth - container.clientWidth
        : container.scrollHeight - container.clientHeight;
    const atEdge = (delta) => {
        const band = track();
        if (band) {
            const box = visibleBounds(scroller, horizontal, options.bounds?.());
            if (delta < 0 ? band.start >= box.start - 0.5 : band.end <= box.end + 0.5)
                return true;
        }
        if (!scroller)
            return false;
        const position = scrollOffset(scroller, horizontal);
        return delta < 0 ? position <= 0 : position >= range() - 0.5;
    };
    function step(delta, time, threshold) {
        if (time - last > 160 || sum * delta < 0)
            sum = 0;
        last = time;
        sum += delta;
        if (Math.abs(sum) < threshold)
            return;
        move(Math.sign(sum));
        sum = 0;
    }
    function onBorder(event) {
        // Hit testing can round a fractional wheel origin differently from native scrolling.
        const rect = container.getBoundingClientRect();
        const x = event.clientX - rect.left - container.clientLeft;
        const y = event.clientY - rect.top - container.clientTop;
        return x < 1 || y < 1 || x >= container.clientWidth - 1 || y >= container.clientHeight - 1;
    }
    function wheel(event) {
        if (event.ctrlKey || event.metaKey || event.altKey || event.defaultPrevented)
            return;
        const axis = horizontal && Math.abs(event.deltaX) > Math.abs(event.deltaY) ? event.deltaX : event.deltaY;
        if (!axis)
            return;
        onGesture();
        const unit = event.deltaMode === 1
            ? 16
            : event.deltaMode === 2
                ? horizontal
                    ? container.clientWidth
                    : container.clientHeight
                : 1;
        const delta = axis * unit;
        if (atEdge(delta)) {
            event.preventDefault();
            step(delta, event.timeStamp, 16);
        }
        else if ((horizontal && event.deltaY) || (scroller && onBorder(event))) {
            if (!event.cancelable)
                return;
            event.preventDefault();
            scrollBy(scroller, delta, horizontal);
        }
    }
    const coord = (event) => {
        const point = event.touches.length === 1 ? event.touches[0] : undefined;
        return horizontal ? point?.clientX : point?.clientY;
    };
    function start(event) {
        touch = coord(event);
        sum = 0;
    }
    function pan(event) {
        const current = coord(event);
        if (current !== undefined &&
            touch !== undefined &&
            current !== touch &&
            !event.defaultPrevented) {
            onGesture();
            const delta = touch - current;
            if (atEdge(delta)) {
                if (event.cancelable)
                    event.preventDefault();
                step(delta, event.timeStamp, 32);
            }
        }
        touch = current;
    }
    container.addEventListener('wheel', wheel, { passive: false });
    container.addEventListener('touchstart', start, { passive: true });
    container.addEventListener('touchmove', pan, { passive: false });
    return () => {
        container.removeEventListener('wheel', wheel);
        container.removeEventListener('touchstart', start);
        container.removeEventListener('touchmove', pan);
        reset.forEach((restore) => restore());
    };
}
