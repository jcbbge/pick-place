import { resolveItemLabel } from './flatTrack.js';
const selection = ({ label, count }) => (count > 1 ? `${count} items` : label);
const at = ({ position, total, groupLabel }) => `position ${position} of ${total}${groupLabel === undefined ? '' : ` in ${groupLabel}`}`;
export const defaultMessages = {
    picked: (ctx) => `Picked ${selection(ctx)}, ${at(ctx)}. Scroll, use arrow keys or J and K to move, Enter to place, Escape to cancel.`,
    destination: (ctx) => `${selection(ctx)}: ${at(ctx)}.`,
    placed: (ctx) => `${selection(ctx)} placed at ${at(ctx)}.`,
    unchanged: (ctx) => `${selection(ctx)} left at ${at(ctx)}.`,
    cancelled: (ctx) => `Move of ${selection(ctx)} cancelled.`,
    interrupted: (ctx) => `Move of ${selection(ctx)} cancelled because the list changed.`,
    failed: (ctx) => `Saving the move of ${selection(ctx)} failed.`,
};
const HIDDEN = 'position:absolute;width:1px;height:1px;margin:-1px;padding:0;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap;border:0';
/** One polite live region per controller, created on first use. */
export function createAnnouncer(options) {
    const messages = { ...defaultMessages, ...options.messages };
    const labelFor = (key) => resolveItemLabel(options.items(), options.getKey, options.getLabel, key);
    const groupLabel = (slot) => slot === undefined ? undefined : slot.groupId === null ? 'top level' : labelFor(slot.groupId);
    const context = (picked, targets, index) => ({
        label: labelFor(picked[0]),
        count: picked.length,
        position: index + 1,
        total: targets.length,
        groupLabel: groupLabel(targets[index]?.slot),
    });
    let node;
    let timer;
    const region = () => {
        if (!node) {
            node = document.createElement('div');
            node.setAttribute('role', 'status');
            node.setAttribute('aria-live', 'polite');
            node.setAttribute('aria-atomic', 'true');
            node.setAttribute('data-pick-place-status', '');
            node.style.cssText = HIDDEN;
            document.body.appendChild(node);
        }
        return node;
    };
    const stopTimer = () => {
        if (timer !== undefined)
            clearTimeout(timer);
        timer = undefined;
    };
    return {
        groupLabel,
        context,
        say(kind, context, debounced = false) {
            stopTimer();
            const text = messages[kind](context);
            const deliver = () => {
                timer = undefined;
                const target = region();
                target.textContent = '';
                target.textContent = text;
            };
            if (debounced)
                timer = setTimeout(deliver, 150);
            else
                deliver();
        },
        dispose() {
            stopTimer();
            node?.remove();
            node = undefined;
        },
    };
}
