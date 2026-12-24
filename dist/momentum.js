// A compositor can still be finishing a wheel gesture when the next click picks a row.
// Track in-progress scrolls once per document so a new pick only stops existing motion.
const tracking = new WeakMap();
const moving = new WeakMap();
export function trackScrolls() {
    if (typeof document === 'undefined')
        return;
    const doc = document;
    let tracker = tracking.get(doc);
    if (!tracker) {
        const record = (event) => {
            const target = event.target;
            if (!target)
                return;
            if (event.type === 'scrollend')
                moving.delete(target);
            else
                moving.set(target, performance.now());
        };
        doc.addEventListener('scroll', record, { capture: true, passive: true });
        doc.addEventListener('scrollend', record, { capture: true, passive: true });
        tracker = {
            users: 0,
            release() {
                doc.removeEventListener('scroll', record, true);
                doc.removeEventListener('scrollend', record, true);
                tracking.delete(doc);
            },
        };
        tracking.set(doc, tracker);
    }
    const state = tracker;
    state.users++;
    return () => {
        if (--state.users === 0)
            state.release();
    };
}
export function settleScroll(el, owner) {
    const page = el === document.scrollingElement;
    const target = page ? window : el;
    const previous = moving.get(page ? document : el);
    const { scrollTop: top, scrollLeft: left } = el;
    const hold = () => target.scrollTo?.({ top, left, behavior: 'instant' });
    hold();
    if (previous === undefined || performance.now() - previous > 120)
        return;
    let frame = 0;
    const inputs = ['wheel', 'pointerdown', 'touchstart', 'keydown', 'resize'];
    const release = () => {
        cancelAnimationFrame(frame);
        window.removeEventListener('scroll', correct, true);
        for (const name of inputs)
            window.removeEventListener(name, takeOver, true);
        window.removeEventListener('click', checkPosition);
    };
    const stable = () => {
        cancelAnimationFrame(frame);
        frame = requestAnimationFrame(() => {
            frame = requestAnimationFrame(release);
        });
    };
    const takeOver = (event) => {
        // A click on nearby controls or a gesture inside a child scroller does
        // not transfer a pending compositor scroll back to an ancestor.
        if (event.type === 'pointerdown' && event.target !== el && event.button === 0)
            return;
        if (el !== owner && event.target instanceof Node && owner.contains(event.target)) {
            if (event.type !== 'keydown' ||
                !['Tab', 'PageDown', 'PageUp'].includes(event.key))
                return;
        }
        release();
    };
    const checkPosition = () => {
        queueMicrotask(() => {
            if (el.scrollTop !== top || el.scrollLeft !== left)
                release();
        });
    };
    const correct = (event) => {
        if (event.target !== (page ? document : el) || (el.scrollTop === top && el.scrollLeft === left))
            return;
        hold();
        stable();
    };
    window.addEventListener('scroll', correct, { capture: true, passive: true });
    for (const name of inputs)
        window.addEventListener(name, takeOver, { capture: true, passive: true });
    window.addEventListener('click', checkPosition, { passive: true });
    stable();
    return release;
}
