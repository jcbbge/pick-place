import { createEffect, createMemo, createSignal, onCleanup, untrack } from 'solid-js'
import {
  flattenGroupedEntries,
  sameGroupedOrder,
  type GroupedEntry,
  type GroupKey,
} from './groups.js'

type Save = () => void | Promise<unknown>

function createHold<T, P>(
  rows: () => readonly T[],
  project: (current: readonly T[], held: readonly P[]) => T[] | undefined
) {
  const [held, setHeld] = createSignal<readonly P[]>()
  const [pending, setPending] = createSignal(0)
  const [failure, setFailure] = createSignal<{ cause: unknown }>()
  let latest = 0
  let disposed = false
  const projection = createMemo(() => {
    const current = rows()
    const order = held()
    const projected = order && project(current, order)
    return { ordered: projected ?? current, release: projected ? undefined : order }
  })
  createEffect(
    () => projection().release,
    (order) => {
      if (order !== undefined && untrack(held) === order) setHeld(undefined)
    }
  )
  onCleanup(() => {
    disposed = true
  })
  function place(order: readonly P[], save?: Save) {
    if (disposed) return
    const mine = ++latest
    setHeld([...order])
    setFailure(undefined)
    if (!save) return
    setPending((n) => n + 1)
    let operation: Promise<unknown>
    try {
      operation = Promise.resolve(save())
    } catch (e) {
      operation = Promise.reject(e)
    }
    const finish = () => {
      if (!disposed) setPending((n) => n - 1)
    }
    void operation.then(finish, (cause: unknown) => {
      finish()
      if (disposed || mine !== latest) return
      setHeld(undefined)
      setFailure({ cause })
    })
  }
  return {
    ordered: () => projection().ordered,
    place,
    clear: () => {
      latest++
      setHeld(undefined)
    },
    saving: () => pending() > 0,
    error: failure,
    clearError: () => setFailure(undefined),
  }
}

export function createPlacedOrder<T, K extends GroupKey = string>(
  rows: () => readonly T[],
  keyOf: (row: T) => K
) {
  return createHold<T, K>(rows, (current, order) => {
    if (current.length !== order.length || current.every((row, i) => keyOf(row) === order[i]))
      return
    const byKey = new Map(current.map((row) => [keyOf(row), row]))
    const projected: T[] = []
    for (const key of order) {
      if (!byKey.has(key)) return
      projected.push(byKey.get(key)!)
      byKey.delete(key)
    }
    return projected
  })
}

export function createGroupedPlacedOrder<T extends GroupedEntry<K>, K extends GroupKey = T['id']>(
  entries: () => readonly T[]
) {
  return createHold<T, T>(
    () => flattenGroupedEntries(entries()),
    (current, order) => {
      if (current.length !== order.length || sameGroupedOrder(current, order)) return
      const byKey = new Map(current.map((row) => [row.id, row]))
      const projected: T[] = []
      for (const row of order) {
        const fresh = byKey.get(row.id)
        if (row.kind === 'item' && fresh?.kind === 'item')
          projected.push({ ...fresh, groupId: row.groupId })
        else if (row.kind === 'group' && fresh?.kind === 'group')
          projected.push({ ...fresh, parentGroupId: row.parentGroupId })
        else return
        byKey.delete(row.id)
      }
      return projected
    }
  )
}
