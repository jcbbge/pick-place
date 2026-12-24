import { createEffect, createMemo, createSignal, onCleanup, untrack } from 'solid-js';
import { flattenGroupedEntries, sameGroupedOrder, } from './groups.js';
function createHold(rows, project) {
    const [held, setHeld] = createSignal();
    const [pending, setPending] = createSignal(0);
    const [failure, setFailure] = createSignal();
    let latest = 0;
    let disposed = false;
    const projection = createMemo(() => {
        const current = rows();
        const order = held();
        const projected = order && project(current, order);
        return { ordered: projected ?? current, release: projected ? undefined : order };
    });
    createEffect(() => projection().release, (order) => {
        if (order !== undefined && untrack(held) === order)
            setHeld(undefined);
    });
    onCleanup(() => {
        disposed = true;
    });
    function place(order, save) {
        if (disposed)
            return;
        const mine = ++latest;
        setHeld([...order]);
        setFailure(undefined);
        if (!save)
            return;
        setPending((n) => n + 1);
        let operation;
        try {
            operation = Promise.resolve(save());
        }
        catch (e) {
            operation = Promise.reject(e);
        }
        const finish = () => {
            if (!disposed)
                setPending((n) => n - 1);
        };
        void operation.then(finish, (cause) => {
            finish();
            if (disposed || mine !== latest)
                return;
            setHeld(undefined);
            setFailure({ cause });
        });
    }
    return {
        ordered: () => projection().ordered,
        place,
        clear: () => {
            latest++;
            setHeld(undefined);
        },
        saving: () => pending() > 0,
        error: failure,
        clearError: () => setFailure(undefined),
    };
}
export function createPlacedOrder(rows, keyOf) {
    return createHold(rows, (current, order) => {
        if (current.length !== order.length || current.every((row, i) => keyOf(row) === order[i]))
            return;
        const byKey = new Map(current.map((row) => [keyOf(row), row]));
        const projected = [];
        for (const key of order) {
            if (!byKey.has(key))
                return;
            projected.push(byKey.get(key));
            byKey.delete(key);
        }
        return projected;
    });
}
export function createGroupedPlacedOrder(entries) {
    return createHold(() => flattenGroupedEntries(entries()), (current, order) => {
        if (current.length !== order.length || sameGroupedOrder(current, order))
            return;
        const byKey = new Map(current.map((row) => [row.id, row]));
        const projected = [];
        for (const row of order) {
            const fresh = byKey.get(row.id);
            if (row.kind === 'item' && fresh?.kind === 'item')
                projected.push({ ...fresh, groupId: row.groupId });
            else if (row.kind === 'group' && fresh?.kind === 'group')
                projected.push({ ...fresh, parentGroupId: row.parentGroupId });
            else
                return;
            byKey.delete(row.id);
        }
        return projected;
    });
}
