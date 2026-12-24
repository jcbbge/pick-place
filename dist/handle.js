import { createMemo, createSignal, onCleanup, untrack } from 'solid-js';
export function createHandles(host) {
    const [stop, setStop] = createSignal();
    const disabled = (key) => {
        const button = host.handles.get(key);
        return (!!button &&
            (button.hasAttribute('disabled') || button.getAttribute('aria-disabled') === 'true'));
    };
    const [revision, invalidate] = createSignal(0);
    const changed = () => invalidate((n) => n + 1);
    const attributes = typeof MutationObserver === 'undefined' ? undefined : new MutationObserver(changed);
    let queued = false;
    let disposed = false;
    const registered = () => {
        if (queued)
            return;
        queued = true;
        queueMicrotask(() => {
            queued = false;
            if (!disposed)
                changed();
        });
    };
    onCleanup(() => {
        disposed = true;
        attributes?.disconnect();
    });
    const tabStop = createMemo(() => {
        revision();
        const keys = host.keys();
        const last = stop();
        const available = (key) => (!host.handles.size || host.handles.has(key)) && !disabled(key);
        if (last && keys.includes(last.key) && available(last.key))
            return last.key;
        const candidate = keys[Math.min(last?.index ?? 0, keys.length - 1)];
        return candidate !== undefined && available(candidate) ? candidate : keys.find(available);
    });
    function moveFocus(from, delta) {
        const keys = host.keys();
        const current = keys.indexOf(from);
        if (current < 0 || !keys.length)
            return;
        let index = Math.min(keys.length - 1, Math.max(0, current + delta));
        const step = Math.abs(delta) > 1 ? -Math.sign(delta) : Math.sign(delta);
        for (; index >= 0 && index < keys.length && index !== current; index += step) {
            const key = keys[index];
            const el = host.handles.get(key);
            if (!el?.isConnected || disabled(key))
                continue;
            el.focus({ preventScroll: true });
            host.reveal(key);
            return;
        }
    }
    return (key) => ({
        onClick: (e) => {
            if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey || disabled(key))
                return;
            const status = host.status();
            if (status === 'pending')
                return;
            host.handles.get(key)?.focus({ preventScroll: true });
            if (status === 'idle')
                host.pick(key);
            else if (host.selected(key))
                host.place();
            else
                host.chooseRow(key);
        },
        onKeyDown: (event) => {
            const target = event.target;
            if (event.defaultPrevented ||
                event.isComposing ||
                disabled(key) ||
                event.altKey ||
                event.ctrlKey ||
                event.metaKey ||
                target?.closest?.('input,textarea,select,[contenteditable]:not([contenteditable="false"])'))
                return;
            const status = host.status();
            const value = event.key;
            if (value === 'Enter' || value === ' ') {
                if (event.repeat || status === 'pending') {
                    event.preventDefault();
                    return;
                }
                // Native buttons activate on Space release. A different, unselected grip
                // needs keyboard placement here because its pointer click chooses a row.
                if (value === ' ' &&
                    target?.tagName === 'BUTTON' &&
                    (status === 'idle' || host.selected(key)))
                    return;
                event.preventDefault();
                if (event.shiftKey && value === 'Enter')
                    host.togglePick(key);
                else if (status === 'idle')
                    host.pick(key);
                else
                    host.place();
                return;
            }
            if (status === 'pending')
                return;
            if (status === 'picking' && value === 'Escape') {
                event.preventDefault();
                host.cancel();
                return;
            }
            const lower = value.toLowerCase();
            let step;
            if (value === (host.horizontal ? 'ArrowLeft' : 'ArrowUp') || lower === 'k')
                step = -1;
            else if (value === (host.horizontal ? 'ArrowRight' : 'ArrowDown') || lower === 'j')
                step = 1;
            else if (value === 'Home' || value === 'End')
                step = value === 'Home' ? -Number.MAX_SAFE_INTEGER : Number.MAX_SAFE_INTEGER;
            else
                return;
            if (event.shiftKey && status === 'idle')
                return;
            event.preventDefault();
            if (status === 'picking' && !event.shiftKey)
                host.moveDestination(step);
            else
                moveFocus(key, step);
        },
        onFocus: () => {
            setStop({ key, index: untrack(host.keys).indexOf(key) });
            host.focus(key);
        },
        get tabindex() {
            return tabStop() === key ? 0 : -1;
        },
        get 'aria-pressed'() {
            return host.pressed(key) ? 'true' : 'false';
        },
        get 'data-pick-place-handle'() {
            return host.pressed(key) ? 'active' : '';
        },
        ref: (el) => {
            if (host.handles.get(key) === el)
                return;
            host.handles.set(key, el);
            attributes?.observe(el, { attributes: true, attributeFilter: ['disabled', 'aria-disabled'] });
            registered();
        },
    });
}
