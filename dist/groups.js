const parentOf = (entry) => entry.kind === 'item' ? entry.groupId : entry.parentGroupId;
function indexTree(entries) {
    const byId = new Map();
    const children = new Map();
    for (const entry of entries) {
        if (byId.has(entry.id))
            throw new Error(`Duplicate grouped entry: ${entry.id}`);
        byId.set(entry.id, entry);
        const parent = parentOf(entry);
        const siblings = children.get(parent);
        if (siblings)
            siblings.push(entry);
        else
            children.set(parent, [entry]);
    }
    for (const entry of entries) {
        const parentId = parentOf(entry);
        if (parentId === null)
            continue;
        const parent = byId.get(parentId);
        if (parent?.kind !== 'group' || (entry.kind === 'group' && parent.parentGroupId !== null)) {
            throw new Error(`Invalid parent ${parentId} for grouped entry ${entry.id}`);
        }
    }
    const flat = [];
    const visit = (parent) => {
        for (const entry of children.get(parent) ?? []) {
            flat.push(entry);
            if (entry.kind === 'group')
                visit(entry.id);
        }
    };
    visit(null);
    return { byId, children, flat };
}
export function flattenGroupedEntries(entries) {
    return indexTree(entries).flat;
}
export function sameGroupedOrder(a, b) {
    return (a.length === b.length &&
        a.every((entry, i) => {
            const other = b[i];
            return (entry.id === other.id && entry.kind === other.kind && parentOf(entry) === parentOf(other));
        }));
}
export const sameDropSlot = (a, b) => a.groupId === b.groupId && a.beforeId === b.beforeId;
export function prepareGroupedMove(entries, picked, maxDepth = 2) {
    const { byId, children, flat } = indexTree(entries);
    const selected = new Set(picked);
    if (!selected.size || [...selected].some((id) => !byId.has(id)))
        return undefined;
    const roots = [];
    const fromIndexes = [];
    const sources = [];
    const removed = new Set();
    const block = [];
    const remaining = [];
    flat.forEach((entry, index) => {
        const parent = parentOf(entry);
        const covered = parent !== null && removed.has(parent);
        if (covered || selected.has(entry.id)) {
            if (!covered) {
                roots.push(entry);
                fromIndexes.push(index);
            }
            removed.add(entry.id);
            block.push(entry);
            sources.push(index);
        }
        else
            remaining.push(entry);
    });
    const movingGroup = roots.some((entry) => entry.kind === 'group');
    const movingSubtree = roots.some((entry) => entry.kind === 'group' && children.get(entry.id)?.some((child) => child.kind === 'group'));
    const targets = [];
    let index = 0;
    const visit = (groupId) => {
        const container = groupId === null ? undefined : byId.get(groupId);
        const accepts = groupId === null ||
            (!movingSubtree &&
                (!movingGroup ||
                    (maxDepth > 1 && container?.kind === 'group' && container.parentGroupId === null)));
        for (const entry of children.get(groupId) ?? []) {
            if (removed.has(entry.id))
                continue;
            if (accepts)
                targets.push({ index, slot: { groupId, beforeId: entry.id } });
            index += 1;
            if (entry.kind === 'group')
                visit(entry.id);
        }
        if (accepts)
            targets.push({ index, slot: { groupId, beforeId: null } });
    };
    visit(null);
    const findTarget = (slot) => {
        if (slot.groupId !== null && removed.has(slot.groupId))
            return -1;
        let beforeId = slot.beforeId;
        if (beforeId !== null && removed.has(beforeId)) {
            const siblings = children.get(slot.groupId) ?? [];
            const at = siblings.findIndex((entry) => entry.id === beforeId);
            if (at < 0)
                return -1;
            beforeId = siblings.slice(at + 1).find((entry) => !removed.has(entry.id))?.id ?? null;
        }
        return targets.findIndex((t) => sameDropSlot(t.slot, { groupId: slot.groupId, beforeId }));
    };
    const keysMoved = roots.map((entry) => entry.id);
    const rootIds = new Set(keysMoved);
    const first = roots[0];
    const origin = findTarget({ groupId: parentOf(first), beforeId: first.id });
    const initial = origin >= 0
        ? origin
        : targets.reduce((best, target, i) => Math.abs(target.index - sources[0]) < Math.abs(targets[best].index - sources[0])
            ? i
            : best, 0);
    const operation = (destination, current = flat) => {
        const { index: toIndex, slot } = targets[destination];
        const latest = new Map(current.map((entry) => [entry.id, entry]));
        const moved = block.map((original) => {
            const entry = latest.get(original.id) ?? original;
            if (!rootIds.has(entry.id) || parentOf(entry) === slot.groupId)
                return entry;
            return entry.kind === 'group'
                ? { ...entry, parentGroupId: slot.groupId }
                : { ...entry, groupId: slot.groupId };
        });
        const entries = [
            ...remaining.slice(0, toIndex).map((entry) => latest.get(entry.id) ?? entry),
            ...moved,
            ...remaining.slice(toIndex).map((entry) => latest.get(entry.id) ?? entry),
        ];
        return {
            key: first.id,
            fromIndex: fromIndexes[0],
            toIndex,
            keysMoved: [...keysMoved],
            fromIndexes: [...fromIndexes],
            keys: entries.map((entry) => entry.id),
            items: entries,
            entries,
            slot,
        };
    };
    return { initial, sources, targets, findTarget, operation };
}
export function groupedDropSlots(entries, picked, maxDepth = 2) {
    return prepareGroupedMove(entries, picked, maxDepth)?.targets.map(({ slot }) => slot) ?? [];
}
export function applyGroupedMove(entries, picked, slot, maxDepth = 2) {
    const move = prepareGroupedMove(entries, picked, maxDepth);
    const index = move?.findTarget(slot) ?? -1;
    return index < 0 ? undefined : move.operation(index);
}
export function computeGroupedPlaces(entries, slotLetters = ['P', 'G', 'S']) {
    const parents = new Map();
    for (const entry of entries)
        if (entry.kind === 'group')
            parents.set(entry.id, entry.parentGroupId);
    const chain = (container, seen = new Set()) => {
        if (container === null || seen.has(container))
            return [];
        seen.add(container);
        return [...chain(parents.get(container) ?? null, seen), container];
    };
    const counts = new Map();
    const places = new Map();
    entries.forEach((entry, index) => {
        const container = parentOf(entry);
        const outer = chain(container);
        const groups = entry.kind === 'group' ? [...outer, entry.id] : outer;
        const slot = (counts.get(container) ?? 0) + 1;
        counts.set(container, slot);
        const next = entries[index + 1];
        const following = next ? chain(parentOf(next)) : [];
        let shared = 0;
        while (shared < groups.length && groups[shared] === following[shared])
            shared += 1;
        places.set(entry.id, {
            groups,
            level: outer.length,
            badge: `${slotLetters[Math.min(outer.length, slotLetters.length - 1)]}${slot}`,
            opens: entry.kind === 'group',
            closes: groups.length - shared,
        });
    });
    return places;
}
export function pruneEmptySubgroups(before, after) {
    const tally = (entries) => {
        const counts = new Map();
        for (const entry of entries)
            if (entry.kind === 'item' && entry.groupId !== null)
                counts.set(entry.groupId, (counts.get(entry.groupId) ?? 0) + 1);
        return counts;
    };
    const filled = tally(before);
    const remaining = tally(after);
    const subgroups = new Set(before.flatMap((entry) => entry.kind === 'group' && entry.parentGroupId !== null ? [entry.id] : []));
    return after.filter((entry) => !(entry.kind === 'group' &&
        (subgroups.has(entry.id) || entry.parentGroupId !== null) &&
        (filled.get(entry.id) ?? 0) > 0 &&
        (remaining.get(entry.id) ?? 0) === 0));
}
