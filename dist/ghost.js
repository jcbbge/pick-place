import { unionRect } from './geometry.js';
const px = (number) => number + 'px';
const syncers = new WeakMap();
const gripMirrors = new WeakMap();
const layout = [
    'display',
    'box-sizing',
    'grid-template-columns',
    'grid-template-rows',
    'grid-auto-flow',
    'align-items',
    'justify-content',
    'align-self',
    'justify-self',
    'flex-direction',
    'flex-wrap',
    'row-gap',
    'column-gap',
    'padding-top',
    'padding-right',
    'padding-bottom',
    'padding-left',
    'font-family',
    'font-weight',
    'font-size',
    'font-style',
    'letter-spacing',
    'line-height',
    'white-space',
    'text-align',
    'direction',
    'writing-mode',
    'text-transform',
    'color',
];
function strip(root, grips) {
    for (const el of [root, ...root.querySelectorAll('*')]) {
        if (el.hasAttribute('data-pick-place-handle'))
            grips.push(el);
        for (const name of [
            'id',
            'name',
            'form',
            'for',
            'autofocus',
            'tabindex',
            'aria-pressed',
            'data-pick-place-handle',
            'data-pick-place',
            'data-pick-place-drop-group',
            'data-pick-place-active',
        ]) {
            el.removeAttribute(name);
        }
    }
}
function mirrorLayout(source, clone) {
    const style = getComputedStyle(source);
    for (const name of layout)
        clone.style.setProperty(name, style.getPropertyValue(name));
    if (source.hasAttribute('data-pick-place-handle')) {
        for (const name of [
            'width',
            'height',
            'min-width',
            'min-height',
            'max-width',
            'max-height',
            'margin-top',
            'margin-right',
            'margin-bottom',
            'margin-left',
            'border-top',
            'border-right',
            'border-bottom',
            'border-left',
            'border-radius',
            'background-color',
            'align-content',
            'justify-items',
        ])
            clone.style.setProperty(name, style.getPropertyValue(name));
    }
}
export function createGhost(elements, horizontal = false) {
    const root = document.createElement('div');
    const grips = [];
    root.dataset.pickPlace = 'ghost';
    root.dataset.pickPlaceActive = '';
    root.setAttribute('aria-hidden', 'true');
    root.setAttribute('inert', '');
    root.style.cssText =
        'position:fixed;margin:0;pointer-events:none;box-sizing:border-box;overflow:clip;z-index:var(--pick-place-z,1000)';
    if (horizontal) {
        root.style.display = 'flex';
        root.style.alignItems = 'flex-start';
    }
    const sync = [];
    let lastSection = null;
    let sectionMirror;
    for (const [index, el] of elements.entries()) {
        const clone = el.cloneNode(true);
        strip(clone, grips);
        const table = el.tagName === 'TR' ? el.closest('table') : null;
        const section = el.parentElement;
        if (section && table) {
            if (lastSection !== section) {
                const tableMirror = table.cloneNode(false);
                sectionMirror = section.cloneNode(false);
                strip(tableMirror, grips);
                strip(sectionMirror, grips);
                tableMirror.append(sectionMirror);
                root.append(tableMirror);
                lastSection = section;
                sync.push(() => {
                    const style = getComputedStyle(table);
                    tableMirror.style.tableLayout = 'fixed';
                    tableMirror.style.width = px(table.getBoundingClientRect().width);
                    tableMirror.style.borderSpacing = style.borderSpacing;
                    tableMirror.style.borderCollapse = style.borderCollapse;
                    tableMirror.style.margin = '0';
                });
            }
            sectionMirror.append(clone);
            sync.push(() => {
                for (const [i, cell] of Array.from(el.children).entries()) {
                    const copy = clone.children[i];
                    if (!copy)
                        continue;
                    copy.style.boxSizing = 'border-box';
                    copy.style.width = px(cell.getBoundingClientRect().width);
                }
            });
        }
        else {
            lastSection = null;
            root.append(clone);
            clone.style.margin = '0';
            if (horizontal)
                clone.style.flex = 'none';
        }
        const children = Array.from(el.querySelectorAll('*'));
        const mirrors = Array.from(clone.querySelectorAll('*'));
        sync.push(() => {
            const rect = el.getBoundingClientRect();
            mirrorLayout(el, clone);
            children.forEach((child, i) => {
                if (child.isConnected && mirrors[i])
                    mirrorLayout(child, mirrors[i]);
            });
            const previous = elements[index - 1];
            if (!horizontal && !table && previous && el.previousElementSibling === previous) {
                clone.style.marginTop = px(Math.max(0, rect.top - previous.getBoundingClientRect().bottom));
            }
            clone.style.boxSizing = 'border-box';
            clone.style.width = px(rect.width);
            clone.style.height = px(rect.height);
        });
    }
    gripMirrors.set(root, grips);
    const mirrored = new Map();
    syncers.set(root, () => {
        const source = elements[0];
        if (!source)
            return;
        for (const [name, value] of mirrored) {
            if (root.style.getPropertyValue(name) === value)
                root.style.removeProperty(name);
        }
        mirrored.clear();
        const style = getComputedStyle(source);
        const inherited = getComputedStyle(document.body);
        const authored = getComputedStyle(root);
        for (const name of Array.from(style)) {
            if (!name.startsWith('--'))
                continue;
            const value = style.getPropertyValue(name);
            const base = inherited.getPropertyValue(name);
            if (value !== base && authored.getPropertyValue(name) === base)
                mirrored.set(name, value);
        }
        for (const [name, value] of mirrored)
            root.style.setProperty(name, value);
        for (const run of sync)
            run();
        const width = horizontal
            ? elements.reduce((sum, el) => sum + el.getBoundingClientRect().width, 0)
            : Math.max(...elements.map((el) => el.getBoundingClientRect().width));
        root.style.width = px(width);
    });
    return root;
}
export function syncGhost(ghost) {
    syncers.get(ghost)?.();
}
export function hitsGrip(ghost, event) {
    if (event.defaultPrevented ||
        event.altKey ||
        event.ctrlKey ||
        event.metaKey ||
        event.detail < 1 ||
        event.button !== 0)
        return false;
    const hit = (el) => {
        const r = el.getBoundingClientRect();
        return (event.clientX >= r.left &&
            event.clientX <= r.right &&
            event.clientY >= r.top &&
            event.clientY <= r.bottom);
    };
    return hit(ghost) && !!gripMirrors.get(ghost)?.some(hit);
}
export function mountGhost(rows, horizontal) {
    const rect = unionRect(rows);
    const ghost = createGhost(rows, horizontal);
    ghost.style.left = px(rect.left);
    ghost.style.top = px(rect.top);
    document.body.append(ghost);
    syncGhost(ghost);
    return ghost;
}
