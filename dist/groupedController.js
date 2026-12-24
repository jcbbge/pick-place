import { createMemo } from 'solid-js';
import { createPickPlaceController } from './controller.js';
import { flattenGroupedEntries, prepareGroupedMove, sameGroupedOrder } from './groups.js';
export function createGroupedPickPlace(options) {
    const ordered = createMemo(() => flattenGroupedEntries(options.entries()));
    const pp = createPickPlaceController({
        ...options,
        items: ordered,
        getKey: (entry) => entry.id,
    }, {
        prepare: (entries, picked) => prepareGroupedMove(entries, picked, options.maxDepth),
        sameOrder: sameGroupedOrder,
        depth: (entries, id) => {
            const group = entries.find((entry) => entry.id === id);
            return group?.kind === 'group' && group.parentGroupId !== null ? 2 : 1;
        },
        chooseRow: (entry, targets, rank, forward) => {
            if (entry.kind === 'group') {
                const inside = targets.findIndex(({ slot }) => slot?.groupId === entry.id);
                if (inside >= 0)
                    return inside;
            }
            // Approach the clicked row from the same side as a flat move. When
            // nesting is forbidden, pass the entire group to reach a legal slot.
            if (forward)
                return targets.findIndex(({ index }) => index > rank);
            for (let i = targets.length - 1; i >= 0; i--) {
                if (targets[i].index <= rank)
                    return i;
            }
            return -1;
        },
    });
    return { ...pp, ordered, previewEntries: pp.previewItems };
}
