import { measureSlots, scrollOffset, toContent, toViewport } from './geometry.js';
import { nearestTargetStart } from './flatTrack.js';
import { createMoveGeometry } from './model.js';
import { positionPreview } from './viewport.js';
export function createLayout(host) {
    const { horizontal, registry, offsets } = host;
    const position = horizontal ? 'left' : 'top';
    const edge = () => host.container()?.getBoundingClientRect()[position] ?? 0;
    let slots = [];
    let geometry = createMoveGeometry([], []);
    let offset = 0;
    let crossOffset = 0;
    let pinned;
    let waiting;
    let gesture = false;
    const current = () => host.targets()[host.destination()].index;
    const base = () => slots[host.sources()[0]].top;
    const startOf = (index) => base() + geometry.sourceOffset(index);
    const screen = (start) => toViewport(start, host.container(), horizontal);
    const acknowledge = () => {
        offset = scrollOffset(host.container(), horizontal);
        crossOffset = scrollOffset(host.container(), !horizontal);
    };
    function measure() {
        host.prune();
        const before = slots;
        slots = measureSlots(host.keys(), registry, offsets, host.container(), horizontal);
        geometry = createMoveGeometry(slots, host.sources());
        return (slots.length !== before.length ||
            slots.some((slot, i) => Math.abs(slot.top - before[i].top) > 0.5 ||
                Math.abs(slot.height - before[i].height) > 0.5));
    }
    function track() {
        const first = slots.find((slot) => slot.height > 0);
        let last = slots[slots.length - 1];
        for (let i = slots.length - 2; i >= 0 && last && !last.height; --i)
            last = slots[i];
        if (!first || !last)
            return;
        return { start: screen(first.top), end: screen(last.top + last.height) };
    }
    function align(reveal, resize = false) {
        const ghost = host.ghost();
        if (!ghost)
            return false;
        if (reveal) {
            gesture = true;
            pinned = undefined;
        }
        const band = track();
        const bounds = host.bounds?.();
        const limit = band && bounds
            ? { start: Math.max(band.start, bounds.start), end: Math.min(band.end, bounds.end) }
            : (band ?? bounds);
        const rows = host.rows();
        if (!rows.length)
            return false;
        const start = pinned === undefined
            ? rows[0].getBoundingClientRect()[position] + geometry.sourceOffset(current())
            : edge() + pinned;
        const visible = positionPreview(ghost, rows, horizontal, host.container(), start, limit, reveal, resize);
        acknowledge();
        return visible;
    }
    function resize() {
        if (!host.ghost())
            return;
        if (measure())
            host.repaint();
        if (!align(false, true))
            host.interrupt();
    }
    function scroll() {
        const ghost = host.ghost();
        if (!ghost)
            return;
        const container = host.container();
        const actual = scrollOffset(container, horizontal);
        if (Math.abs(actual - offset) < 0.25) {
            if (crossOffset !== scrollOffset(container, !horizontal) && !align(false))
                host.interrupt();
            return;
        }
        const forward = actual > offset;
        const old = base();
        offset = actual;
        const changed = measure();
        if (changed && Math.abs(old - base()) > 0.5) {
            host.repaint();
            if (!align(false, true))
                host.interrupt();
            return;
        }
        const here = parseFloat(ghost.style[position]) - edge();
        if (!gesture) {
            // Ignore residual scroll from a previous pick until there is an intentional
            // gesture or the scrollbar has actually crossed into a new slot.
            waiting ??= here;
            const cursor = toContent(edge() + waiting, container, horizontal);
            if (nearestTargetStart(host.targets(), startOf, cursor, host.destination(), forward) ===
                host.destination()) {
                if (!align(false))
                    host.interrupt();
                return;
            }
            gesture = true;
            pinned = waiting;
        }
        else
            pinned = here;
        if (!align(false)) {
            host.interrupt();
            return;
        }
        const cursor = toContent(parseFloat(ghost.style[position]), container, horizontal);
        const next = nearestTargetStart(host.targets(), startOf, cursor, host.destination(), forward);
        if (next !== host.destination())
            host.moved(next);
    }
    return {
        prepare() {
            pinned = undefined;
            waiting = undefined;
            gesture = false;
            measure();
        },
        onGesture() {
            gesture = true;
        },
        align,
        resize,
        scroll,
        track,
        acknowledge,
        displacement: (index) => geometry.displacement(index, current()),
        sourceOffset: (index) => geometry.sourceOffset(current(), index),
    };
}
