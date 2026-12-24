import { renderedTranslate } from './geometry.js';
const styles = ['opacity', 'transform', 'transition'];
const markers = ['data-pick-place', 'data-pick-place-drop-group', 'data-pick-place-active'];
function remember(el) {
    const attrs = markers.map((name) => el.getAttribute(name));
    const capture = (name) => {
        const value = el.style.getPropertyValue(name);
        const priority = el.style.getPropertyPriority(name);
        return () => el.style.setProperty(name, value, priority);
    };
    const saved = styles.map(capture);
    const longhands = el.style.getPropertyValue('transition')
        ? []
        : Array.from(el.style)
            .filter((name) => name?.startsWith('transition-'))
            .map(capture);
    function restore(name) {
        saved[styles.indexOf(name)]();
        if (name === 'transition')
            for (const apply of longhands)
                apply();
    }
    return {
        restore,
        reset() {
            el.style.transition = 'none';
            restore('transform');
            restore('opacity');
            markers.forEach((name, i) => {
                const value = attrs[i];
                if (value == null)
                    el.removeAttribute(name);
                else
                    el.setAttribute(name, value);
            });
        },
    };
}
function motion() {
    return window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
        ? 'none'
        : 'transform var(--pick-place-duration, 160ms) var(--pick-place-easing, ease)';
}
export function createPreview(horizontal = false) {
    const saved = new Map();
    const offsets = new Map();
    const translate = (n) => 'translate' + (horizontal ? 'X' : 'Y') + '(' + n + 'px)';
    const target = new Map();
    function freeze() {
        for (const [el, offset] of target) {
            el.style.transition = 'none';
            el.style.transform = translate(offset);
        }
    }
    return {
        offsets,
        apply(keys, registry, sources, displacement, groupId, snap = false) {
            const next = keys.map((_, i) => displacement(i));
            const changed = keys.some((key, i) => Math.abs((offsets.get(key) ?? 0) - next[i]) > 0.001);
            const transition = motion();
            const animate = changed && !snap && transition !== 'none';
            if (animate) {
                // Give all in-flight rows a common new animation clock, including reversals.
                const current = [...target].map(([el, offset]) => [el, renderedTranslate(el, horizontal, offset)]);
                for (const [el, offset] of current) {
                    el.style.transition = 'none';
                    el.style.transform = translate(offset);
                }
                current[0]?.[0].getBoundingClientRect();
            }
            target.clear();
            keys.forEach((key, index) => {
                const picked = sources.has(index);
                const shift = next[index];
                for (const el of registry.get(key) ?? []) {
                    if (!el.isConnected)
                        continue;
                    if (!saved.has(el))
                        saved.set(el, remember(el));
                    el.toggleAttribute('data-pick-place-drop-group', key === groupId);
                    el.toggleAttribute('data-pick-place-active', picked);
                    if (picked) {
                        el.style.transition = 'none';
                        el.style.opacity = '0';
                        el.dataset.pickPlace = 'source';
                    }
                    else {
                        target.set(el, shift);
                        el.style.transition = snap ? 'none' : transition;
                        el.style.transform = translate(shift);
                        if (shift)
                            el.dataset.pickPlace = 'displaced';
                        else
                            delete el.dataset.pickPlace;
                    }
                }
                offsets.set(key, picked ? 0 : shift);
            });
        },
        freeze,
        showPlaced(elements, key, offset) {
            for (const el of elements) {
                el.style.transition = 'none';
                el.style.transform = translate(offset);
                saved.get(el)?.restore('opacity');
                delete el.dataset.pickPlace;
                delete el.dataset.pickPlaceActive;
            }
            offsets.set(key, offset);
        },
        clear() {
            for (const state of saved.values())
                state.reset();
            if (saved.size)
                saved.keys().next().value?.getBoundingClientRect();
            for (const state of saved.values())
                state.restore('transition');
            target.clear();
            offsets.clear();
            saved.clear();
        },
    };
}
